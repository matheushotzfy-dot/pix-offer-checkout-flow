DROP POLICY IF EXISTS "Public can create valid orders" ON public.orders;
CREATE POLICY "No public order inserts" ON public.orders FOR INSERT TO anon, authenticated WITH CHECK (false);