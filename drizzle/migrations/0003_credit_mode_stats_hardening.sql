-- 1. Rotinas internas: só o serviço chama.
REVOKE EXECUTE ON FUNCTION public.purge_unpaid_order_pii(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_decoy_stats(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_decoy_timeseries(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_funnel_report(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_gateway_stats(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_kit_bump_funnel(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_upsell_stage_counts(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_unpaid_order_pii(integer), public.enqueue_email(text, jsonb), public.read_email_batch(text, integer, integer),
  public.delete_email(text, bigint), public.move_to_dlq(text, text, bigint, jsonb), public.email_queue_dispatch(),
  public.admin_decoy_stats(timestamptz, timestamptz), public.admin_decoy_timeseries(timestamptz, timestamptz), public.admin_funnel_report(timestamptz, timestamptz),
  public.admin_gateway_stats(timestamptz, timestamptz), public.admin_kit_bump_funnel(timestamptz, timestamptz), public.admin_upsell_stage_counts(timestamptz, timestamptz)
  TO service_role;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- 2. Modo créditos.
ALTER TABLE public.orders ADD COLUMN billing_mode text NOT NULL DEFAULT 'credit' CHECK (billing_mode IN ('credit', 'external'));

CREATE TABLE public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  action text NOT NULL,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_logs_created_idx ON public.admin_audit_logs (created_at DESC);
GRANT SELECT ON public.admin_audit_logs TO authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read audit logs" ON public.admin_audit_logs FOR SELECT TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE FUNCTION public.credit_mode_enabled() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce((SELECT lower(btrim(c.value)) NOT IN ('false', '0', 'off') FROM public.configurations c WHERE c.key = 'CREDIT_MODE_ENABLED' LIMIT 1), true);
$$;
REVOKE EXECUTE ON FUNCTION public.credit_mode_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.credit_mode_enabled() TO anon, authenticated, service_role;

CREATE FUNCTION public.admin_set_credit_mode(p_enabled boolean) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  IF p_enabled IS NULL THEN RAISE EXCEPTION 'Valor inválido'; END IF;
  -- Serializa a troca com ela mesma; pedidos em andamento leem o valor já confirmado.
  PERFORM pg_advisory_xact_lock(7700000000000042);
  UPDATE public.configurations SET value = CASE WHEN p_enabled THEN 'true' ELSE 'false' END WHERE key = 'CREDIT_MODE_ENABLED';
  IF NOT FOUND THEN
    INSERT INTO public.configurations(key, value, description)
    VALUES ('CREDIT_MODE_ENABLED', CASE WHEN p_enabled THEN 'true' ELSE 'false' END, 'Cobrança por créditos: true cobra 1 crédito por pedido; false aceita pedidos sem crédito');
  END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'credit_mode', jsonb_build_object('enabled', p_enabled));
  RETURN p_enabled;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_credit_mode(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_credit_mode(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.ingest_credit_available(p_store_id uuid)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_balance integer; v_notified boolean;
BEGIN
  SELECT balance, empty_notice_recorded INTO v_balance, v_notified
    FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT public.credit_mode_enabled() THEN RETURN true; END IF;
  IF v_balance > 0 THEN RETURN true; END IF;
  IF NOT v_notified THEN
    UPDATE public.credit_wallets SET empty_notice_recorded = true WHERE store_id = p_store_id;
    INSERT INTO public.webhook_logs(store_id, status, payload, error_message)
      VALUES (p_store_id, 'error', NULL, 'saldo de créditos insuficiente');
  END IF;
  RETURN false;
END $function$;

CREATE OR REPLACE FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_bal integer; v_id uuid; v_ref text; v_existing_id uuid; v_existing_payload jsonb; v_existing_mode text; v_qty integer; v_credit boolean;
BEGIN
  v_ref := nullif(p->>'external_reference', '');
  PERFORM 1 FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'store_wallet_missing'; END IF;
  IF v_ref IS NOT NULL THEN
    SELECT id, request_payload, billing_mode INTO v_existing_id, v_existing_payload, v_existing_mode
      FROM public.orders WHERE store_id = p_store_id AND external_reference = v_ref;
  ELSE
    SELECT id, request_payload, billing_mode INTO v_existing_id, v_existing_payload, v_existing_mode
      FROM public.orders WHERE store_id = p_store_id AND external_reference IS NULL
       AND created_at > now() - interval '10 minutes' AND request_payload = p
      ORDER BY created_at DESC LIMIT 1;
  END IF;
  IF v_existing_id IS NOT NULL THEN
    IF v_existing_payload IS DISTINCT FROM p THEN RETURN jsonb_build_object('error', 'reference_conflict'); END IF;
    SELECT balance INTO v_bal FROM public.credit_wallets WHERE store_id = p_store_id;
    RETURN jsonb_build_object('id', v_existing_id, 'balance', coalesce(v_bal, 0), 'replayed', true, 'billing_mode', v_existing_mode);
  END IF;

  SELECT coalesce(sum((i->>'quantity')::int), 0) INTO v_qty FROM jsonb_array_elements(p->'items') i;
  IF v_qty < 1 THEN RAISE EXCEPTION 'items_required'; END IF;

  v_credit := public.credit_mode_enabled();
  IF v_credit THEN
    UPDATE public.credit_wallets SET balance = balance - 1, updated_at = now()
     WHERE store_id = p_store_id AND balance >= 1 RETURNING balance INTO v_bal;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'insufficient_credits'); END IF;
  ELSE
    SELECT balance INTO v_bal FROM public.credit_wallets WHERE store_id = p_store_id;
  END IF;

  INSERT INTO public.orders(store_id, external_reference, items, request_payload, offer_type, quantity, amount_cents,
    customer_name, customer_email, customer_cpf, customer_phone, cep, address_street, address_number, address_complement,
    address_neighborhood, address_city, address_state, status, purchase_event_sent_at, utmify_purchase_sent_at, utmify_waiting_sent_at, billing_mode)
  VALUES (p_store_id, v_ref, p->'items', p, 'seller', v_qty, (p->>'amount_cents')::int,
    p->>'customer_name', p->>'customer_email', p->>'customer_cpf', p->>'customer_phone', p->>'cep', p->>'address_street',
    p->>'address_number', nullif(p->>'address_complement', ''), p->>'address_neighborhood', p->>'address_city', p->>'address_state',
    'paid', now(), now(), now(), CASE WHEN v_credit THEN 'credit' ELSE 'external' END)
  RETURNING id INTO v_id;

  IF v_credit THEN
    INSERT INTO public.credit_transactions(store_id, kind, amount, note)
    VALUES (p_store_id, 'consume', -1, 'Rastreio ' || upper(left(v_id::text, 8)));
  END IF;
  RETURN jsonb_build_object('id', v_id, 'balance', coalesce(v_bal, 0), 'replayed', false, 'billing_mode', CASE WHEN v_credit THEN 'credit' ELSE 'external' END);
END $function$;

-- Pedido de teste só devolve crédito quando consumiu um.
CREATE OR REPLACE FUNCTION public.remove_test_order(p_store_id uuid, p_order_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_id uuid; v_bal integer; v_mode text;
BEGIN
  PERFORM 1 FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  DELETE FROM public.orders
   WHERE id = p_order_id AND store_id = p_store_id AND customer_email LIKE '%.invalid'
  RETURNING id, billing_mode INTO v_id, v_mode;
  IF v_id IS NULL THEN RAISE EXCEPTION 'test_order_not_found'; END IF;
  IF v_mode = 'credit' THEN
    UPDATE public.credit_wallets SET balance = balance + 1, updated_at = now() WHERE store_id = p_store_id RETURNING balance INTO v_bal;
    INSERT INTO public.credit_transactions(store_id, kind, amount, note)
    VALUES (p_store_id, 'adjust', 1, 'Estorno teste ' || upper(left(v_id::text, 8)));
  ELSE
    SELECT balance INTO v_bal FROM public.credit_wallets WHERE store_id = p_store_id;
  END IF;
  RETURN coalesce(v_bal, 0);
END $function$;

-- 3. Contagem de rastreios.
CREATE FUNCTION public.admin_store_stats()
 RETURNS TABLE(store_id uuid, total bigint, today bigint, last_7_days bigint, last_30_days bigint, delivered bigint, cancelled bigint,
               credit_orders bigint, external_orders bigint, last_order_at timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT o.store_id, count(*),
         count(*) FILTER (WHERE (o.created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
         count(*) FILTER (WHERE o.created_at > now() - interval '7 days'),
         count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL),
         count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded')),
         count(*) FILTER (WHERE o.billing_mode = 'credit'),
         count(*) FILTER (WHERE o.billing_mode = 'external'),
         max(o.created_at)
    FROM public.orders o
   WHERE o.store_id IS NOT NULL AND private.has_role(auth.uid(), 'admin'::public.app_role)
   GROUP BY o.store_id;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_store_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_store_stats() TO authenticated;

CREATE FUNCTION public.admin_daily_trackings(p_days integer DEFAULT 30)
 RETURNS TABLE(day text, credit_orders bigint, external_orders bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT to_char((o.created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD'),
         count(*) FILTER (WHERE o.billing_mode = 'credit'), count(*) FILTER (WHERE o.billing_mode = 'external')
    FROM public.orders o
   WHERE o.store_id IS NOT NULL AND private.has_role(auth.uid(), 'admin'::public.app_role)
     AND o.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366))
   GROUP BY 1 ORDER BY 1;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_daily_trackings(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_daily_trackings(integer) TO authenticated;

CREATE FUNCTION public.store_order_summary()
 RETURNS TABLE(total bigint, today bigint, last_7_days bigint, last_30_days bigint, delivered bigint, cancelled bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT count(*),
         count(*) FILTER (WHERE (o.created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
         count(*) FILTER (WHERE o.created_at > now() - interval '7 days'),
         count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL),
         count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded'))
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.store_order_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_order_summary() TO authenticated;
COMMENT ON FUNCTION public.store_order_stats() IS 'DEPRECATED: replaced by store_order_summary()';

-- 4. Lojas: o dono só altera o nome; a chave nasce e gira no servidor.
REVOKE INSERT, UPDATE ON public.stores FROM authenticated, anon;
GRANT INSERT (user_id, name), UPDATE (name) ON public.stores TO authenticated;
ALTER TABLE public.stores ADD CONSTRAINT stores_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 80) NOT VALID;

CREATE FUNCTION public.rotate_store_api_key() RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions', 'pg_temp' AS $$
DECLARE v_key text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.stores SET api_key = encode(gen_random_bytes(32), 'hex'), updated_at = now()
   WHERE user_id = auth.uid() AND deleted_at IS NULL RETURNING api_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'store not found'; END IF;
  RETURN v_key;
END $$;
REVOKE EXECUTE ON FUNCTION public.rotate_store_api_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_store_api_key() TO authenticated;