-- Descrição do reembolso opcional (sem mínimo de caracteres); o motivo continua obrigatório pela lista.
ALTER TABLE public.refund_requests DROP CONSTRAINT IF EXISTS refund_requests_details_check;
ALTER TABLE public.refund_requests ADD CONSTRAINT refund_requests_details_check CHECK (char_length(details) <= 2000);
ALTER TABLE public.refund_intakes DROP CONSTRAINT IF EXISTS refund_intakes_details_check;
ALTER TABLE public.refund_intakes ADD CONSTRAINT refund_intakes_details_check CHECK (char_length(details) <= 2000);
