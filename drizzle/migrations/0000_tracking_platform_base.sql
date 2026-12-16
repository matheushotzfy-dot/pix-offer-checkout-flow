CREATE TABLE public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  api_key text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX stores_user_id_uidx ON public.stores (user_id);
GRANT SELECT, INSERT, UPDATE ON public.stores TO authenticated;
GRANT ALL ON public.stores TO service_role;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or admin reads stores" ON public.stores FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Owner creates own store" ON public.stores FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owner updates own store" ON public.stores FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.credit_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL UNIQUE REFERENCES public.stores(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  empty_notice_recorded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.credit_wallets TO authenticated;
GRANT ALL ON public.credit_wallets TO service_role;
ALTER TABLE public.credit_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or admin reads wallets" ON public.credit_wallets FOR SELECT TO authenticated
  USING (store_id IN (SELECT id FROM public.stores WHERE user_id = (select auth.uid())) OR (select private.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.credit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('purchase','consume','adjust')),
  amount integer NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_transactions_store_idx ON public.credit_transactions (store_id, created_at DESC);
GRANT SELECT ON public.credit_transactions TO authenticated;
GRANT ALL ON public.credit_transactions TO service_role;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or admin reads transactions" ON public.credit_transactions FOR SELECT TO authenticated
  USING (store_id IN (SELECT id FROM public.stores WHERE user_id = (select auth.uid())) OR (select private.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.credit_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  package_key text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled')),
  pix_code text,
  pix_qr_image text,
  provider_order_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_purchases_store_idx ON public.credit_purchases (store_id, created_at DESC);
GRANT SELECT ON public.credit_purchases TO authenticated;
GRANT ALL ON public.credit_purchases TO service_role;
ALTER TABLE public.credit_purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or admin reads purchases" ON public.credit_purchases FOR SELECT TO authenticated
  USING (store_id IN (SELECT id FROM public.stores WHERE user_id = (select auth.uid())) OR (select private.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('success','error')),
  payload jsonb,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX webhook_logs_store_idx ON public.webhook_logs (store_id, created_at DESC);
GRANT SELECT ON public.webhook_logs TO authenticated;
GRANT ALL ON public.webhook_logs TO service_role;
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or admin reads webhook logs" ON public.webhook_logs FOR SELECT TO authenticated
  USING (store_id IN (SELECT id FROM public.stores WHERE user_id = (select auth.uid())) OR (select private.has_role((select auth.uid()), 'admin')));

-- Cada loja nasce com carteira zerada.
CREATE FUNCTION public.create_store_wallet() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.credit_wallets(store_id, balance) VALUES (NEW.id, 0) ON CONFLICT (store_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.create_store_wallet() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER create_store_wallet AFTER INSERT ON public.stores FOR EACH ROW EXECUTE FUNCTION public.create_store_wallet();

CREATE FUNCTION public.reset_empty_credit_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.balance > 0 THEN NEW.empty_notice_recorded := false; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reset_empty_credit_notice() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER reset_empty_credit_notice BEFORE INSERT OR UPDATE OF balance ON public.credit_wallets FOR EACH ROW EXECUTE FUNCTION public.reset_empty_credit_notice();

-- Pedidos passam a pertencer a uma loja e a carregar os produtos enviados por ela.
ALTER TABLE public.orders ADD COLUMN store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE;
ALTER TABLE public.orders ADD COLUMN external_reference text;
ALTER TABLE public.orders ADD COLUMN items jsonb;
ALTER TABLE public.orders ADD COLUMN request_payload jsonb;
CREATE INDEX orders_store_created_idx ON public.orders (store_id, created_at DESC) WHERE store_id IS NOT NULL;
CREATE UNIQUE INDEX orders_store_reference_uidx ON public.orders (store_id, external_reference) WHERE store_id IS NOT NULL AND external_reference IS NOT NULL;

CREATE FUNCTION public.ingest_credit_available(p_store_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_balance integer; v_notified boolean;
BEGIN
  SELECT balance, empty_notice_recorded INTO v_balance, v_notified
    FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_balance > 0 THEN RETURN true; END IF;
  IF NOT v_notified THEN
    UPDATE public.credit_wallets SET empty_notice_recorded = true WHERE store_id = p_store_id;
    INSERT INTO public.webhook_logs(store_id, status, payload, error_message)
      VALUES (p_store_id, 'error', NULL, 'saldo de créditos insuficiente');
  END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.ingest_credit_available(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_credit_available(uuid) TO service_role;

-- Debita 1 crédito e grava o pedido do vendedor numa transação só.
-- O pedido entra como pago, com os marcadores de Meta/UTMify já preenchidos
-- para que nenhuma rotina de marketing da loja antiga o envie.
CREATE FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_bal integer; v_id uuid; v_ref text; v_existing_id uuid; v_existing_payload jsonb; v_qty integer;
BEGIN
  v_ref := nullif(p->>'external_reference', '');
  PERFORM 1 FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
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
    SELECT balance INTO v_bal FROM public.credit_wallets WHERE store_id = p_store_id;
    RETURN jsonb_build_object('id', v_existing_id, 'balance', coalesce(v_bal, 0), 'replayed', true);
  END IF;

  UPDATE public.credit_wallets SET balance = balance - 1, updated_at = now()
   WHERE store_id = p_store_id AND balance >= 1 RETURNING balance INTO v_bal;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'insufficient_credits'); END IF;

  SELECT coalesce(sum((i->>'quantity')::int), 0) INTO v_qty FROM jsonb_array_elements(p->'items') i;
  IF v_qty < 1 THEN RAISE EXCEPTION 'items_required'; END IF;

  INSERT INTO public.orders(store_id, external_reference, items, request_payload, offer_type, quantity, amount_cents,
    customer_name, customer_email, customer_cpf, customer_phone, cep, address_street, address_number, address_complement,
    address_neighborhood, address_city, address_state, status, purchase_event_sent_at, utmify_purchase_sent_at, utmify_waiting_sent_at)
  VALUES (p_store_id, v_ref, p->'items', p, 'seller', v_qty, (p->>'amount_cents')::int,
    p->>'customer_name', p->>'customer_email', p->>'customer_cpf', p->>'customer_phone', p->>'cep', p->>'address_street',
    p->>'address_number', nullif(p->>'address_complement', ''), p->>'address_neighborhood', p->>'address_city', p->>'address_state',
    'paid', now(), now(), now())
  RETURNING id INTO v_id;

  INSERT INTO public.credit_transactions(store_id, kind, amount, note)
  VALUES (p_store_id, 'consume', -1, 'Rastreio ' || upper(left(v_id::text, 8)));
  RETURN jsonb_build_object('id', v_id, 'balance', v_bal, 'replayed', false);
END $$;
REVOKE ALL ON FUNCTION public.consume_credit_and_create_order(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_credit_and_create_order(uuid, jsonb) TO service_role;

CREATE FUNCTION public.credit_purchase_paid(p_purchase_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_store uuid; v_credits integer;
BEGIN
  UPDATE public.credit_purchases SET status = 'paid', updated_at = now()
   WHERE id = p_purchase_id AND status <> 'paid' RETURNING store_id, credits INTO v_store, v_credits;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.credit_wallets(store_id, balance) VALUES (v_store, v_credits)
  ON CONFLICT (store_id) DO UPDATE SET balance = credit_wallets.balance + EXCLUDED.balance, updated_at = now();
  INSERT INTO public.credit_transactions(store_id, kind, amount, note)
  VALUES (v_store, 'purchase', v_credits, 'Compra de ' || v_credits || ' créditos');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.credit_purchase_paid(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_purchase_paid(uuid) TO service_role;

CREATE FUNCTION public.admin_adjust_credits(p_store_id uuid, p_amount integer, p_note text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_balance integer;
BEGIN
  IF p_amount = 0 OR abs(p_amount) > 1000000 THEN RAISE EXCEPTION 'invalid amount'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id) THEN RAISE EXCEPTION 'store not found'; END IF;
  INSERT INTO public.credit_wallets(store_id, balance) VALUES (p_store_id, 0) ON CONFLICT (store_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  IF v_balance + p_amount < 0 THEN RAISE EXCEPTION 'insufficient balance'; END IF;
  UPDATE public.credit_wallets SET balance = v_balance + p_amount, updated_at = now() WHERE store_id = p_store_id;
  INSERT INTO public.credit_transactions(store_id, kind, amount, note)
  VALUES (p_store_id, 'adjust', p_amount, coalesce(nullif(left(p_note, 200), ''), 'Ajuste manual do administrador'));
  RETURN v_balance + p_amount;
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_credits(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_credits(uuid, integer, text) TO service_role;

-- Pedidos da loja de quem está logado, sem colunas sensíveis (token de acesso, IP etc.).
CREATE FUNCTION public.store_orders(p_limit integer DEFAULT 50, p_before timestamptz DEFAULT NULL)
RETURNS TABLE (id uuid, tracking_code text, external_reference text, items jsonb, quantity integer, amount_cents integer,
  customer_name text, address_city text, address_state text, status text, delivered_at timestamptz, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT o.id, upper(left(o.id::text, 8)), o.external_reference, o.items, o.quantity, o.amount_cents,
         o.customer_name, o.address_city, o.address_state, o.status, o.delivered_at, o.created_at
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid())
     AND (p_before IS NULL OR o.created_at < p_before)
   ORDER BY o.created_at DESC, o.id DESC
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
$$;
REVOKE ALL ON FUNCTION public.store_orders(integer, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_orders(integer, timestamptz) TO authenticated, service_role;

CREATE FUNCTION public.store_order_stats()
RETURNS TABLE (total bigint, last_30_days bigint, delivered bigint, cancelled bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT count(*), count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL), count(*) FILTER (WHERE o.status = 'cancelled')
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.store_order_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_order_stats() TO authenticated, service_role;

-- Suporte
CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_tickets_user_idx ON public.support_tickets(user_id, last_message_at DESC);
CREATE INDEX support_tickets_status_idx ON public.support_tickets(status, last_message_at DESC);
CREATE INDEX support_tickets_store_idx ON public.support_tickets(store_id);

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author text NOT NULL CHECK (author IN ('customer','agent_ai','admin')),
  author_user_id uuid,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  image_path text CHECK (image_path IS NULL OR char_length(image_path) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_messages_ticket_idx ON public.support_messages(ticket_id, created_at);

GRANT SELECT ON public.support_tickets TO authenticated;
GRANT UPDATE (status, updated_at) ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
GRANT SELECT, INSERT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner or admin reads tickets" ON public.support_tickets FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admin updates tickets" ON public.support_tickets FOR UPDATE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Owner or admin reads messages" ON public.support_messages FOR SELECT TO authenticated
  USING (ticket_id IN (SELECT t.id FROM public.support_tickets t WHERE t.user_id = (select auth.uid()))
     OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Customer or admin writes messages" ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK (author_user_id = (select auth.uid()) AND (
    (author = 'customer'
      AND (image_path IS NULL OR image_path LIKE (select auth.uid())::text || '/%')
      AND ticket_id IN (SELECT t.id FROM public.support_tickets t WHERE t.user_id = (select auth.uid()) AND t.status <> 'closed'))
    OR (author = 'admin' AND (select private.has_role((select auth.uid()), 'admin')))));

CREATE FUNCTION public.open_support_ticket(p_title text, p_body text, p_image_path text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_store uuid; v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT id INTO v_store FROM public.stores WHERE user_id = v_uid LIMIT 1;
  IF v_store IS NULL THEN RAISE EXCEPTION 'store not found'; END IF;
  IF p_image_path IS NOT NULL AND p_image_path NOT LIKE v_uid::text || '/%' THEN RAISE EXCEPTION 'invalid image'; END IF;
  INSERT INTO public.support_tickets(store_id, user_id, title) VALUES (v_store, v_uid, btrim(p_title)) RETURNING id INTO v_id;
  INSERT INTO public.support_messages(ticket_id, author, author_user_id, body, image_path, created_at)
    VALUES (v_id, 'customer', v_uid, btrim(p_body), p_image_path, now());
  INSERT INTO public.support_messages(ticket_id, author, body, created_at)
    VALUES (v_id, 'agent_ai', 'Recebemos seu chamado! Ele será atendido em breve por um de nossos agentes humanos.', now() + interval '1 millisecond');
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.open_support_ticket(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_support_ticket(text, text, text) TO authenticated;

CREATE FUNCTION public.close_own_support_ticket(p_ticket_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.support_tickets SET status = 'closed', updated_at = now()
   WHERE id = p_ticket_id AND user_id = auth.uid() AND status <> 'closed';
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.close_own_support_ticket(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_own_support_ticket(uuid) TO authenticated;

CREATE FUNCTION public.support_message_touch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.support_tickets SET last_message_at = NEW.created_at, updated_at = now(),
    status = CASE WHEN NEW.author = 'admin' THEN 'answered'
                  WHEN NEW.author = 'customer' AND status <> 'closed' THEN 'open' ELSE status END
  WHERE id = NEW.ticket_id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.support_message_touch() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER support_message_touch AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_message_touch();

CREATE POLICY "Support upload own folder or admin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select private.has_role((select auth.uid()), 'admin'))));
CREATE POLICY "Support read own or admin" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'support-attachments' AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select private.has_role((select auth.uid()), 'admin'))));

ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets, public.support_messages;