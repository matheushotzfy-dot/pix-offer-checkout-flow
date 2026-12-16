CREATE FUNCTION public.admin_search_orders(p_term text)
 RETURNS TABLE(id uuid, store_id uuid, items jsonb, customer_name text, address_city text, address_state text,
               amount_cents integer, status text, created_at timestamptz, delivered_at timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH t AS (
    SELECT replace(replace(replace(left(btrim(coalesce(p_term, '')), 80), '\', '\\'), '%', '\%'), '_', '\_') AS term,
           regexp_replace(coalesce(p_term, ''), '\D', '', 'g') AS digits
  )
  SELECT o.id, o.store_id, o.items, o.customer_name, o.address_city, o.address_state, o.amount_cents, o.status, o.created_at, o.delivered_at
    FROM public.orders o, t
   WHERE o.store_id IS NOT NULL
     AND private.has_role(auth.uid(), 'admin'::public.app_role)
     AND char_length(t.term) >= 3
     AND (o.id::text ILIKE t.term || '%'
       OR o.customer_name ILIKE '%' || t.term || '%'
       OR o.external_reference ILIKE t.term || '%'
       OR (char_length(t.digits) = 11 AND o.customer_cpf = t.digits))
   ORDER BY o.created_at DESC, o.id DESC
   LIMIT 100;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_search_orders(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_orders(text) TO authenticated;