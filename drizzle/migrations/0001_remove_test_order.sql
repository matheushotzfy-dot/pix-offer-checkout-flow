CREATE FUNCTION public.remove_test_order(p_store_id uuid, p_order_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid; v_bal integer;
BEGIN
  PERFORM 1 FROM public.credit_wallets WHERE store_id = p_store_id FOR UPDATE;
  DELETE FROM public.orders
   WHERE id = p_order_id AND store_id = p_store_id AND customer_email LIKE '%.invalid'
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'test_order_not_found'; END IF;
  UPDATE public.credit_wallets SET balance = balance + 1, updated_at = now() WHERE store_id = p_store_id RETURNING balance INTO v_bal;
  INSERT INTO public.credit_transactions(store_id, kind, amount, note)
  VALUES (p_store_id, 'adjust', 1, 'Estorno teste ' || upper(left(v_id::text, 8)));
  RETURN v_bal;
END $$;
REVOKE ALL ON FUNCTION public.remove_test_order(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_test_order(uuid, uuid) TO service_role;