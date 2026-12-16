CREATE OR REPLACE FUNCTION public.admin_overview(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_from date := least(p_from, p_to);
  v_to date := greatest(p_from, p_to);
  t_from timestamptz;
  t_to timestamptz;
  v jsonb;
BEGIN
  IF NOT private.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_from IS NULL OR v_to IS NULL THEN
    RAISE EXCEPTION 'invalid period' USING ERRCODE = '22023';
  END IF;
  IF v_to - v_from > 731 THEN v_from := v_to - 731; END IF;
  t_from := v_from::timestamp AT TIME ZONE 'America/Sao_Paulo';
  t_to := (v_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';

  SELECT jsonb_build_object(
    'from', to_char(v_from, 'YYYY-MM-DD'), 'to', to_char(v_to, 'YYYY-MM-DD'),
    'shipments', count(*),
    'units', coalesce(sum(o.quantity), 0),
    'amount_cents', coalesce(sum(o.amount_cents), 0),
    'refunded', count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded')),
    'delivered', count(*) FILTER (WHERE o.delivered_at IS NOT NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')),
    'in_transit', count(*) FILTER (WHERE o.delivered_at IS NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')))
    INTO v
    FROM public.orders o
   WHERE o.store_id IS NOT NULL AND o.created_at >= t_from AND o.created_at < t_to;

  RETURN v || jsonb_build_object(
    'errors', (SELECT count(*) FROM public.webhook_logs l WHERE l.status = 'error' AND l.created_at >= t_from AND l.created_at < t_to),
    'requests', (SELECT count(*) FROM public.webhook_logs l WHERE l.created_at >= t_from AND l.created_at < t_to),
    'new_users', (SELECT count(*) FROM public.stores s WHERE s.created_at >= t_from AND s.created_at < t_to),
    'daily', coalesce((SELECT jsonb_agg(jsonb_build_object('day', d.day, 'total', d.total) ORDER BY d.day)
        FROM (SELECT to_char((o.created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day, count(*) AS total
                FROM public.orders o
               WHERE o.store_id IS NOT NULL AND o.created_at >= t_from AND o.created_at < t_to GROUP BY 1) d), '[]'::jsonb),
    'top', coalesce((SELECT jsonb_agg(jsonb_build_object('store_id', x.store_id, 'total', x.total) ORDER BY x.total DESC, x.store_id)
        FROM (SELECT o.store_id, count(*) AS total FROM public.orders o
               WHERE o.store_id IS NOT NULL AND o.created_at >= t_from AND o.created_at < t_to
               GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6) x), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_client_summary(p_store_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT private.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'total', count(*),
    'units', coalesce(sum(o.quantity), 0),
    'amount_cents', coalesce(sum(o.amount_cents), 0),
    'today', count(*) FILTER (WHERE (o.created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
    'last_7_days', count(*) FILTER (WHERE o.created_at > now() - interval '7 days'),
    'last_30_days', count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
    'refunded', count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded')),
    'delivered', count(*) FILTER (WHERE o.delivered_at IS NOT NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')),
    'in_transit', count(*) FILTER (WHERE o.delivered_at IS NULL AND o.status NOT IN ('canceled', 'cancelled', 'refunded')),
    'first_order_at', min(o.created_at),
    'last_order_at', max(o.created_at))
    INTO v
    FROM public.orders o WHERE o.store_id = p_store_id;

  RETURN v || jsonb_build_object(
    'requests_ok', (SELECT count(*) FROM public.webhook_logs l WHERE l.store_id = p_store_id AND l.status = 'success'),
    'requests_error', (SELECT count(*) FROM public.webhook_logs l WHERE l.store_id = p_store_id AND l.status = 'error'),
    'last_request_at', (SELECT max(l.created_at) FROM public.webhook_logs l WHERE l.store_id = p_store_id),
    'daily', coalesce((SELECT jsonb_agg(jsonb_build_object('day', d.day, 'total', d.total) ORDER BY d.day)
        FROM (SELECT to_char((o.created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day, count(*) AS total
                FROM public.orders o
               WHERE o.store_id = p_store_id AND o.created_at > now() - interval '14 days' GROUP BY 1) d), '[]'::jsonb),
    'products', coalesce((SELECT jsonb_agg(jsonb_build_object('name', p.name, 'image_url', p.image_url, 'units', p.units, 'orders', p.orders) ORDER BY p.units DESC, p.name)
        FROM (SELECT i.item->>'name' AS name, max(i.item->>'image_url') AS image_url,
                     sum(CASE WHEN i.item->>'quantity' ~ '^[0-9]{1,6}$' THEN (i.item->>'quantity')::int ELSE 1 END) AS units,
                     count(DISTINCT o.id) AS orders
                FROM public.orders o
                CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) AS i(item)
               WHERE o.store_id = p_store_id AND coalesce(i.item->>'name', '') <> ''
               GROUP BY 1 ORDER BY 3 DESC, 1 LIMIT 8) p), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_overview(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_client_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_client_summary(uuid) TO authenticated;