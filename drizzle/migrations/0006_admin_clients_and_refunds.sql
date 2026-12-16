ALTER TABLE public.stores
  ADD COLUMN contact_name text,
  ADD COLUMN contact_email text,
  ADD COLUMN phone text,
  ADD COLUMN created_by uuid;

ALTER TABLE public.stores
  ADD CONSTRAINT stores_contact_name_len CHECK (contact_name IS NULL OR char_length(btrim(contact_name)) BETWEEN 2 AND 80),
  ADD CONSTRAINT stores_contact_email_fmt CHECK (contact_email IS NULL OR (contact_email = lower(btrim(contact_email)) AND char_length(contact_email) <= 254 AND contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  ADD CONSTRAINT stores_phone_fmt CHECK (phone IS NULL OR phone ~ '^[0-9]{10,13}$');
CREATE UNIQUE INDEX stores_contact_email_uidx ON public.stores (contact_email) WHERE contact_email IS NOT NULL;

-- Só administradores gravam em stores, sempre pelas rotinas abaixo.
DROP POLICY IF EXISTS "Owner creates own store" ON public.stores;
DROP POLICY IF EXISTS "Owner updates own store" ON public.stores;
REVOKE INSERT, UPDATE, DELETE ON public.stores FROM authenticated, anon;
REVOKE INSERT (user_id, name), UPDATE (name) ON public.stores FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.rotate_store_api_key() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.rotate_store_api_key() IS 'DEPRECATED: chaves são trocadas só pelo administrador (admin_rotate_client_api_key)';

CREATE OR REPLACE FUNCTION public.admin_client_fields(p_name text, p_contact_name text, p_email text, p_phone text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        v_contact text := btrim(regexp_replace(coalesce(p_contact_name, ''), '\s+', ' ', 'g'));
        v_email text := lower(btrim(coalesce(p_email, '')));
        v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
BEGIN
  IF char_length(v_name) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o nome do usuário (2 a 80 letras)'; END IF;
  IF char_length(v_contact) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o nome pessoal (2 a 80 letras)'; END IF;
  IF char_length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Informe um e-mail válido'; END IF;
  IF v_phone IS NOT NULL AND v_phone !~ '^[0-9]{10,13}$' THEN RAISE EXCEPTION 'Telefone inválido: use DDD e número'; END IF;
  RETURN jsonb_build_object('name', v_name, 'contact_name', v_contact, 'email', v_email, 'phone', v_phone);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_client_fields(text, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_client(p_name text, p_contact_name text, p_email text, p_phone text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); f jsonb; v_id uuid; v_key text;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  f := public.admin_client_fields(p_name, p_contact_name, p_email, p_phone);
  IF EXISTS (SELECT 1 FROM public.stores WHERE contact_email = f->>'email') THEN RAISE EXCEPTION 'Já existe um usuário com este e-mail'; END IF;
  INSERT INTO public.stores(user_id, name, contact_name, contact_email, phone, created_by, api_key)
  VALUES (NULL, f->>'name', f->>'contact_name', f->>'email', f->>'phone', v_uid, encode(gen_random_bytes(32), 'hex'))
  RETURNING id, api_key INTO v_id, v_key;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_created', jsonb_build_object('store_id', v_id, 'email', f->>'email'));
  RETURN jsonb_build_object('id', v_id, 'api_key', v_key);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Já existe um usuário com este e-mail';
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_client(p_store_id uuid, p_name text, p_contact_name text, p_email text, p_phone text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); f jsonb;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  f := public.admin_client_fields(p_name, p_contact_name, p_email, p_phone);
  IF EXISTS (SELECT 1 FROM public.stores WHERE contact_email = f->>'email' AND id <> p_store_id) THEN RAISE EXCEPTION 'Já existe um usuário com este e-mail'; END IF;
  UPDATE public.stores SET name = f->>'name', contact_name = f->>'contact_name', contact_email = f->>'email', phone = f->>'phone', updated_at = now()
   WHERE id = p_store_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_updated', jsonb_build_object('store_id', p_store_id));
  RETURN true;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Já existe um usuário com este e-mail';
END $$;

CREATE OR REPLACE FUNCTION public.admin_rotate_client_api_key(p_store_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid(); v_key text;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  UPDATE public.stores SET api_key = encode(gen_random_bytes(32), 'hex'), updated_at = now() WHERE id = p_store_id RETURNING api_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_key_rotated', jsonb_build_object('store_id', p_store_id));
  RETURN v_key;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_client_active(p_store_id uuid, p_active boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  IF p_active IS NULL THEN RAISE EXCEPTION 'Valor inválido'; END IF;
  UPDATE public.stores SET deleted_at = CASE WHEN p_active THEN NULL ELSE coalesce(deleted_at, now()) END, updated_at = now() WHERE id = p_store_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_active', jsonb_build_object('store_id', p_store_id, 'active', p_active));
  RETURN p_active;
END $$;

-- Envios de um usuário (ou de todos), paginados pelo par (created_at, id).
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
       OR (p_status = 'delivered' AND o.delivered_at IS NOT NULL)
       OR (p_status = 'returned' AND o.delivered_at IS NULL AND o.status IN ('canceled', 'cancelled', 'refunded'))
       OR (p_status = 'in_transit' AND o.delivered_at IS NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')))
     AND (p_before IS NULL OR (o.created_at, o.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
   ORDER BY o.created_at DESC, o.id DESC
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
$$;
CREATE INDEX IF NOT EXISTS orders_store_created_idx ON public.orders (store_id, created_at DESC, id DESC) WHERE store_id IS NOT NULL;

REVOKE EXECUTE ON FUNCTION public.admin_create_client(text, text, text, text), public.admin_update_client(uuid, text, text, text, text),
  public.admin_rotate_client_api_key(uuid), public.admin_set_client_active(uuid, boolean),
  public.admin_client_orders(uuid, text, timestamptz, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_client(text, text, text, text), public.admin_update_client(uuid, text, text, text, text),
  public.admin_rotate_client_api_key(uuid), public.admin_set_client_active(uuid, boolean),
  public.admin_client_orders(uuid, text, timestamptz, uuid, integer) TO authenticated, service_role;

-- Reembolso emitido pelo administrador: mesma trava de pedido usada pela entrega e pela ausência.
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
  IF o.delivered_at IS NOT NULL THEN RAISE EXCEPTION 'Pedido já entregue'; END IF;
  IF o.status <> 'paid' THEN RAISE EXCEPTION 'Pedido não disponível para reembolso'; END IF;
  r := public.submit_refund_request(p_order_id, 'reembolso', 'outro', 'Reembolso emitido pelo administrador: ' || v_reason, 'admin-issued-v1', p_deadline);
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (p_admin_id, 'refund_issued', jsonb_build_object('order_id', p_order_id, 'refund_request_id', r.id, 'reason', v_reason));
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_issue_refund(uuid, text, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_issue_refund(uuid, text, uuid, timestamptz) TO service_role;

-- Sem créditos: o pedido entra sempre como 'external'. A trava passa a ser a linha do usuário.
CREATE OR REPLACE FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_id uuid; v_ref text; v_existing_id uuid; v_existing_payload jsonb; v_qty integer;
BEGIN
  v_ref := nullif(p->>'external_reference', '');
  PERFORM 1 FROM public.stores WHERE id = p_store_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'store_inactive'); END IF;
  IF v_ref IS NOT NULL THEN
    SELECT id, request_payload INTO v_existing_id, v_existing_payload
      FROM public.orders WHERE store_id = p_store_id AND external_reference = v_ref;
  ELSE
    SELECT id, request_payload INTO v_existing_id, v_existing_payload
      FROM public.orders WHERE store_id = p_store_id AND external_reference IS NULL
       AND created_at > now() - interval '10 minutes' AND request_payload = p
      ORDER BY created_at DESC LIMIT 1;
  END IF;
  IF v_existing_id IS NOT NULL THEN
    IF v_existing_payload IS DISTINCT FROM p THEN RETURN jsonb_build_object('error', 'reference_conflict'); END IF;
    RETURN jsonb_build_object('id', v_existing_id, 'balance', 0, 'replayed', true, 'billing_mode', 'external');
  END IF;

  SELECT coalesce(sum((i->>'quantity')::int), 0) INTO v_qty FROM jsonb_array_elements(p->'items') i;
  IF v_qty < 1 THEN RAISE EXCEPTION 'items_required'; END IF;

  INSERT INTO public.orders(store_id, external_reference, items, request_payload, offer_type, quantity, amount_cents,
    customer_name, customer_email, customer_cpf, customer_phone, cep, address_street, address_number, address_complement,
    address_neighborhood, address_city, address_state, status, purchase_event_sent_at, utmify_purchase_sent_at, utmify_waiting_sent_at, billing_mode)
  VALUES (p_store_id, v_ref, p->'items', p, 'seller', v_qty, (p->>'amount_cents')::int,
    p->>'customer_name', p->>'customer_email', p->>'customer_cpf', p->>'customer_phone', p->>'cep', p->>'address_street',
    p->>'address_number', nullif(p->>'address_complement', ''), p->>'address_neighborhood', p->>'address_city', p->>'address_state',
    'paid', now(), now(), now(), 'external')
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'balance', 0, 'replayed', false, 'billing_mode', 'external');
END $function$;

ALTER TABLE public.orders ALTER COLUMN billing_mode SET DEFAULT 'external';
COMMENT ON FUNCTION public.ingest_credit_available(uuid) IS 'DEPRECATED: créditos desativados; a cobrança é por split fora da plataforma';
COMMENT ON FUNCTION public.admin_set_credit_mode(boolean) IS 'DEPRECATED: créditos desativados';
COMMENT ON FUNCTION public.credit_mode_enabled() IS 'DEPRECATED: créditos desativados';
COMMENT ON TABLE public.credit_wallets IS 'DEPRECATED: créditos desativados em 16/12/2026; dados antigos preservados';
COMMENT ON TABLE public.credit_transactions IS 'DEPRECATED: créditos desativados em 16/12/2026; dados antigos preservados';
COMMENT ON TABLE public.credit_purchases IS 'DEPRECATED: créditos desativados em 16/12/2026; dados antigos preservados';
COMMENT ON TABLE public.support_tickets IS 'DEPRECATED: o painel do seller saiu do ar em 16/12/2026; chamados antigos preservados';
REVOKE EXECUTE ON FUNCTION public.admin_set_credit_mode(boolean) FROM PUBLIC, anon, authenticated;

-- A conta de teste criada no cadastro antigo vira um usuário comum da lista.
UPDATE public.stores s SET contact_email = lower(u.email), contact_name = coalesce(s.contact_name, s.name)
  FROM auth.users u WHERE u.id = s.user_id AND s.contact_email IS NULL;