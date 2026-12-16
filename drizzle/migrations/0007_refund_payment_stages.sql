-- Dias úteis no Brasil: sem fim de semana, feriados nacionais fixos e Sexta-feira Santa (espelha _shared/refund-deadline.ts).
CREATE OR REPLACE FUNCTION public.br_is_business_day(p_day date)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE y int := extract(year FROM p_day)::int; a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; easter date;
BEGIN
  IF extract(dow FROM p_day) IN (0, 6) THEN RETURN false; END IF;
  IF to_char(p_day, 'MM-DD') IN ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25') THEN RETURN false; END IF;
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  easter := make_date(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  RETURN p_day <> easter - 2;
END $$;

-- Instante em que termina o N-ésimo dia útil depois de p_from (meia-noite de Brasília do dia seguinte).
CREATE OR REPLACE FUNCTION public.refund_business_day_end(p_from timestamptz, p_days integer)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_day date := (p_from AT TIME ZONE 'America/Sao_Paulo')::date; v_count int := 0;
BEGIN
  IF p_from IS NULL OR p_days IS NULL OR p_days < 1 OR p_days > 60 THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
  WHILE v_count < p_days LOOP
    v_day := v_day + 1;
    IF public.br_is_business_day(v_day) THEN v_count := v_count + 1; END IF;
  END LOOP;
  RETURN ((v_day + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo');
END $$;
REVOKE EXECUTE ON FUNCTION public.br_is_business_day(date), public.refund_business_day_end(timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.br_is_business_day(date), public.refund_business_day_end(timestamptz, integer) TO service_role;

ALTER TABLE public.refund_requests
  ADD COLUMN first_attempt_due_at timestamptz,
  ADD COLUMN auto_complete_at timestamptz,
  ADD COLUMN pix_key text,
  ADD COLUMN pix_key_type text,
  ADD COLUMN pix_key_submitted_at timestamptz,
  ADD COLUMN auto_complete_hold boolean NOT NULL DEFAULT false,
  ADD COLUMN completed_auto boolean NOT NULL DEFAULT false;
UPDATE public.refund_requests SET first_attempt_due_at = public.refund_business_day_end(created_at, 5), auto_complete_at = public.refund_business_day_end(created_at, 7)
 WHERE previous_status = 'paid' AND first_attempt_due_at IS NULL;
ALTER TABLE public.refund_requests
  ADD CONSTRAINT refund_requests_pix_key_type_chk CHECK (pix_key_type IS NULL OR pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  ADD CONSTRAINT refund_requests_pix_key_chk CHECK ((pix_key IS NULL AND pix_key_type IS NULL AND pix_key_submitted_at IS NULL)
    OR (pix_key IS NOT NULL AND pix_key_type IS NOT NULL AND pix_key_submitted_at IS NOT NULL AND char_length(pix_key) BETWEEN 5 AND 140));
CREATE INDEX IF NOT EXISTS refund_requests_created_idx ON public.refund_requests (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS refund_requests_open_idx ON public.refund_requests (auto_complete_at) WHERE status <> 'completed';

CREATE OR REPLACE FUNCTION public.refund_request_set_due_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NEW.previous_status = 'paid' THEN
    NEW.first_attempt_due_at := coalesce(NEW.first_attempt_due_at, public.refund_business_day_end(coalesce(NEW.created_at, now()), 5));
    NEW.auto_complete_at := coalesce(NEW.auto_complete_at, public.refund_business_day_end(coalesce(NEW.created_at, now()), 7));
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.refund_request_set_due_dates() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS refund_request_set_due_dates ON public.refund_requests;
CREATE TRIGGER refund_request_set_due_dates BEFORE INSERT ON public.refund_requests FOR EACH ROW EXECUTE FUNCTION public.refund_request_set_due_dates();

-- Etapa do pagamento; espelha refundStage() em _shared/refund-stage.ts.
CREATE OR REPLACE FUNCTION public.refund_stage(r public.refund_requests)
RETURNS text LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT CASE
    WHEN r.status = 'completed' THEN 'paid'
    WHEN r.previous_status <> 'paid' THEN 'awaiting_payment'
    WHEN r.pix_key_submitted_at IS NOT NULL THEN
      CASE WHEN NOT r.auto_complete_hold AND r.auto_complete_at IS NOT NULL AND r.auto_complete_at <= now() THEN 'paid' ELSE 'key_received' END
    WHEN r.first_attempt_due_at IS NOT NULL AND r.first_attempt_due_at <= now() THEN 'attempt_failed'
    ELSE 'awaiting_payment' END;
$$;
REVOKE EXECUTE ON FUNCTION public.refund_stage(public.refund_requests) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_stage(public.refund_requests) TO service_role;

-- Cliente cadastra a nova chave PIX: só depois da tentativa falha, com o CPF da compra, uma única vez.
CREATE OR REPLACE FUNCTION public.submit_refund_pix_key(p_order_id uuid, p_cpf text, p_type text, p_key text, p_deadline timestamptz)
RETURNS public.refund_requests LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
DECLARE o public.orders; r public.refund_requests; v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  SELECT * INTO r FROM public.refund_requests WHERE order_id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reembolso não encontrado'; END IF;
  IF char_length(v_cpf) <> 11 OR v_cpf <> regexp_replace(o.customer_cpf, '\D', '', 'g') THEN RAISE EXCEPTION 'CPF não confere'; END IF;
  IF r.pix_key IS NOT NULL THEN RAISE EXCEPTION 'Chave já cadastrada'; END IF;
  IF public.refund_stage(r) <> 'attempt_failed' THEN RAISE EXCEPTION 'Chave não solicitada'; END IF;
  IF p_type IS NULL OR p_type NOT IN ('cpf', 'cnpj', 'email', 'phone', 'random') OR char_length(coalesce(p_key, '')) NOT BETWEEN 5 AND 140 THEN RAISE EXCEPTION 'Chave inválida'; END IF;
  IF p_deadline IS NULL OR p_deadline <= clock_timestamp() THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
  UPDATE public.refund_requests SET pix_key = p_key, pix_key_type = p_type, pix_key_submitted_at = clock_timestamp(), deadline_at = p_deadline,
    auto_complete_hold = false,
    -- Chave cadastrada depois do 7º dia útil: a equipe ganha 2 dias úteis para pagar.
    auto_complete_at = CASE WHEN auto_complete_at IS NULL OR auto_complete_at <= clock_timestamp() THEN public.refund_business_day_end(clock_timestamp(), 2) ELSE auto_complete_at END,
    updated_at = now()
   WHERE id = r.id RETURNING * INTO r;
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.submit_refund_pix_key(uuid, text, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_refund_pix_key(uuid, text, text, text, timestamptz) TO service_role;

-- Administrador registra que pagou (em qualquer etapa).
CREATE OR REPLACE FUNCTION public.admin_mark_refund_paid(p_request_id uuid, p_reference text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); r public.refund_requests; v_order uuid; v_ref text := nullif(btrim(left(coalesce(p_reference, ''), 200)), '');
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  SELECT order_id INTO v_order FROM public.refund_requests WHERE id = p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reembolso não encontrado'; END IF;
  PERFORM 1 FROM public.orders WHERE id = v_order FOR UPDATE;
  SELECT * INTO r FROM public.refund_requests WHERE id = p_request_id FOR UPDATE;
  IF r.status = 'completed' THEN RETURN false; END IF;
  UPDATE public.refund_requests SET status = 'completed', completed_at = now(), completed_by = v_uid, completed_auto = false,
    refund_reference = coalesce(v_ref, 'Pago pela equipe'), updated_at = now() WHERE id = r.id;
  IF r.previous_status = 'paid' THEN UPDATE public.orders SET status = 'refunded', updated_at = now() WHERE id = r.order_id; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'refund_paid', jsonb_build_object('refund_request_id', r.id, 'order_id', r.order_id));
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.admin_refund_hold(p_request_id uuid, p_hold boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); r public.refund_requests;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  IF p_hold IS NULL THEN RAISE EXCEPTION 'Valor inválido'; END IF;
  SELECT * INTO r FROM public.refund_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reembolso não encontrado'; END IF;
  IF r.status = 'completed' THEN RAISE EXCEPTION 'Reembolso já concluído'; END IF;
  UPDATE public.refund_requests SET auto_complete_hold = p_hold,
    -- Ao soltar, a conclusão automática nunca acontece no mesmo instante: a equipe tem 2 dias úteis.
    auto_complete_at = CASE WHEN NOT p_hold AND (auto_complete_at IS NULL OR auto_complete_at <= clock_timestamp()) THEN public.refund_business_day_end(clock_timestamp(), 2) ELSE auto_complete_at END,
    updated_at = now() WHERE id = r.id;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'refund_hold', jsonb_build_object('refund_request_id', r.id, 'hold', p_hold));
  RETURN p_hold;
END $$;

CREATE OR REPLACE FUNCTION public.admin_reset_refund_pix_key(p_request_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); r public.refund_requests;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  SELECT * INTO r FROM public.refund_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reembolso não encontrado'; END IF;
  IF r.status = 'completed' THEN RAISE EXCEPTION 'Reembolso já concluído'; END IF;
  IF r.pix_key IS NULL THEN RETURN false; END IF;
  UPDATE public.refund_requests SET pix_key = NULL, pix_key_type = NULL, pix_key_submitted_at = NULL, auto_complete_hold = false, updated_at = now() WHERE id = r.id;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'refund_pix_key_reset', jsonb_build_object('refund_request_id', r.id));
  RETURN true;
END $$;

-- Conclusão automática: 7º dia útil, só com chave cadastrada e sem estar segurado.
CREATE OR REPLACE FUNCTION public.settle_due_refunds()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); c record; r public.refund_requests; v_done integer := 0;
BEGIN
  -- O agendamento interno roda sem usuário; pela API só administradores.
  IF v_uid IS NOT NULL AND NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  FOR c IN SELECT id, order_id FROM public.refund_requests
            WHERE status <> 'completed' AND previous_status = 'paid' AND pix_key_submitted_at IS NOT NULL
              AND NOT auto_complete_hold AND auto_complete_at <= now()
            ORDER BY auto_complete_at LIMIT 500 LOOP
    PERFORM 1 FROM public.orders WHERE id = c.order_id FOR UPDATE;
    SELECT * INTO r FROM public.refund_requests WHERE id = c.id FOR UPDATE;
    CONTINUE WHEN r.status = 'completed' OR r.pix_key_submitted_at IS NULL OR r.auto_complete_hold OR r.auto_complete_at > now();
    UPDATE public.refund_requests SET status = 'completed', completed_at = now(), completed_auto = true,
      refund_reference = 'Conclusão automática no prazo da nova chave PIX', updated_at = now() WHERE id = r.id;
    UPDATE public.orders SET status = 'refunded', updated_at = now() WHERE id = r.order_id;
    v_done := v_done + 1;
  END LOOP;
  RETURN v_done;
END $$;

CREATE OR REPLACE FUNCTION public.admin_refunds(p_stage text DEFAULT NULL, p_store_id uuid DEFAULT NULL, p_term text DEFAULT NULL,
  p_before timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL, p_limit integer DEFAULT 50)
RETURNS TABLE(id uuid, order_id uuid, tracking_code text, store_id uuid, customer_name text, customer_cpf text, amount_cents integer,
  details text, stage text, created_at timestamptz, deadline_at timestamptz, first_attempt_due_at timestamptz, auto_complete_at timestamptz,
  pix_key text, pix_key_type text, pix_key_submitted_at timestamptz, auto_complete_hold boolean, completed_at timestamptz, completed_auto boolean,
  refund_reference text, delivered_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH t AS (
    SELECT replace(replace(replace(left(btrim(coalesce(p_term, '')), 80), '\', '\\'), '%', '\%'), '_', '\_') AS term,
           regexp_replace(coalesce(p_term, ''), '\D', '', 'g') AS digits
  )
  SELECT r.id, r.order_id, upper(left(o.id::text, 8)), o.store_id, o.customer_name, o.customer_cpf, o.amount_cents,
         r.details, public.refund_stage(r), r.created_at, r.deadline_at, r.first_attempt_due_at, r.auto_complete_at,
         r.pix_key, r.pix_key_type, r.pix_key_submitted_at, r.auto_complete_hold, r.completed_at, r.completed_auto, r.refund_reference, o.delivered_at
    FROM public.refund_requests r JOIN public.orders o ON o.id = r.order_id, t
   WHERE private.has_role(auth.uid(), 'admin'::public.app_role)
     AND (p_stage IS NULL OR public.refund_stage(r) = p_stage)
     AND (p_store_id IS NULL OR o.store_id = p_store_id)
     AND (char_length(t.term) < 3
       OR o.id::text ILIKE t.term || '%'
       OR o.customer_name ILIKE '%' || t.term || '%'
       OR (char_length(t.digits) = 11 AND regexp_replace(o.customer_cpf, '\D', '', 'g') = t.digits))
     AND (p_before IS NULL OR (r.created_at, r.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
   ORDER BY r.created_at DESC, r.id DESC
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

CREATE OR REPLACE FUNCTION public.admin_refund_counts()
RETURNS TABLE(awaiting_payment bigint, due_today bigint, attempt_failed bigint, key_received bigint, paid bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT count(*) FILTER (WHERE s.stage = 'awaiting_payment'),
         count(*) FILTER (WHERE s.stage = 'awaiting_payment' AND s.first_attempt_due_at IS NOT NULL
           AND s.first_attempt_due_at <= (((now() AT TIME ZONE 'America/Sao_Paulo')::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')),
         count(*) FILTER (WHERE s.stage = 'attempt_failed'),
         count(*) FILTER (WHERE s.stage = 'key_received'),
         count(*) FILTER (WHERE s.stage = 'paid')
    FROM (SELECT public.refund_stage(r) AS stage, r.first_attempt_due_at FROM public.refund_requests r
           WHERE private.has_role(auth.uid(), 'admin'::public.app_role)) s;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_mark_refund_paid(uuid, text), public.admin_refund_hold(uuid, boolean), public.admin_reset_refund_pix_key(uuid),
  public.settle_due_refunds(), public.admin_refunds(text, uuid, text, timestamptz, uuid, integer), public.admin_refund_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_mark_refund_paid(uuid, text), public.admin_refund_hold(uuid, boolean), public.admin_reset_refund_pix_key(uuid),
  public.settle_due_refunds(), public.admin_refunds(text, uuid, text, timestamptz, uuid, integer), public.admin_refund_counts() TO authenticated, service_role;

-- Botão de reembolso sempre ativo no painel: entrega registrada não impede mais o reembolso.
CREATE OR REPLACE FUNCTION public.admin_issue_refund(p_order_id uuid, p_reason text, p_admin_id uuid, p_deadline timestamptz)
RETURNS public.refund_requests LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE o public.orders; r public.refund_requests; v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
BEGIN
  IF NOT public.has_role(p_admin_id, 'admin') THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  IF char_length(v_reason) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Informe o motivo do reembolso'; END IF;
  IF p_deadline IS NULL OR p_deadline <= clock_timestamp() THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  IF EXISTS (SELECT 1 FROM public.refund_requests WHERE order_id = p_order_id) THEN RAISE EXCEPTION 'Reembolso já emitido'; END IF;
  IF o.status <> 'paid' THEN RAISE EXCEPTION 'Pedido não disponível para reembolso'; END IF;
  r := public.submit_refund_request(p_order_id, 'reembolso', 'outro', 'Reembolso emitido pelo administrador: ' || v_reason, 'admin-issued-v1', p_deadline);
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (p_admin_id, 'refund_issued', jsonb_build_object('order_id', p_order_id, 'refund_request_id', r.id, 'reason', v_reason, 'after_delivery', o.delivered_at IS NOT NULL));
  RETURN r;
END $$;

-- Envio com reembolso conta como reembolsado, mesmo que a entrega tenha sido registrada antes.
CREATE OR REPLACE FUNCTION public.admin_client_orders(p_store_id uuid DEFAULT NULL, p_status text DEFAULT NULL, p_before timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL, p_limit integer DEFAULT 50)
RETURNS TABLE(id uuid, store_id uuid, tracking_code text, external_reference text, items jsonb, quantity integer, amount_cents integer,
  customer_name text, address_city text, address_state text, status text, delivered_at timestamptz, created_at timestamptz, refund_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT o.id, o.store_id, upper(left(o.id::text, 8)), o.external_reference, o.items, o.quantity, o.amount_cents,
         o.customer_name, o.address_city, o.address_state, o.status, o.delivered_at, o.created_at, r.status
    FROM public.orders o LEFT JOIN public.refund_requests r ON r.order_id = o.id
   WHERE o.store_id IS NOT NULL AND private.has_role(auth.uid(), 'admin'::public.app_role)
     AND (p_store_id IS NULL OR o.store_id = p_store_id)
     AND (p_status IS NULL
       OR (p_status = 'returned' AND o.status IN ('canceled', 'cancelled', 'refunded'))
       OR (p_status = 'delivered' AND o.delivered_at IS NOT NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded'))
       OR (p_status = 'in_transit' AND o.delivered_at IS NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')))
     AND (p_before IS NULL OR (o.created_at, o.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
   ORDER BY o.created_at DESC, o.id DESC
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

CREATE OR REPLACE FUNCTION public.admin_store_stats()
 RETURNS TABLE(store_id uuid, total bigint, today bigint, last_7_days bigint, last_30_days bigint, delivered bigint, cancelled bigint, credit_orders bigint, external_orders bigint, last_order_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT o.store_id, count(*),
         count(*) FILTER (WHERE (o.created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
         count(*) FILTER (WHERE o.created_at > now() - interval '7 days'),
         count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')),
         count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded')),
         count(*) FILTER (WHERE o.billing_mode = 'credit'),
         count(*) FILTER (WHERE o.billing_mode = 'external'),
         max(o.created_at)
    FROM public.orders o
   WHERE o.store_id IS NOT NULL AND private.has_role(auth.uid(), 'admin'::public.app_role)
   GROUP BY o.store_id;
$function$;