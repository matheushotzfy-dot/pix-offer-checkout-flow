-- Eventos enviados ao sistema de vendas do sócio (split de R$ 1 por rastreio).
-- Um evento por pedido e tipo: reenvio do mesmo pedido nunca gera segunda cobrança.
-- Guarda o corpo exato enviado para conferência; não tem FK para orders para o
-- histórico de cobrança sobreviver à exclusão de um pedido.
CREATE TABLE IF NOT EXISTS public.partner_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event text NOT NULL,
  order_id uuid NOT NULL,
  store_id uuid,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  last_http_status integer,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, event)
);
CREATE INDEX IF NOT EXISTS partner_events_due_idx ON public.partner_events (next_attempt_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS partner_events_store_idx ON public.partner_events (store_id, created_at DESC);

ALTER TABLE public.partner_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.partner_events FROM anon, authenticated;
GRANT SELECT ON public.partner_events TO authenticated;
GRANT ALL ON public.partner_events TO service_role;
DROP POLICY IF EXISTS "Admin reads partner events" ON public.partner_events;
CREATE POLICY "Admin reads partner events" ON public.partner_events FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
