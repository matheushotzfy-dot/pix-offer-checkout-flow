-- =====================================================================
-- ConX Brasil Express — estrutura completa do banco (sem dados, sem segredos)
-- Gerado a partir do catálogo do Postgres do banco em produção.
-- Destino: Supabase novo e vazio, com os schemas padrão (auth, storage) já criados.
-- Rode com um papel administrador (postgres / supabase_admin).
-- Pode ser executado mais de uma vez.
-- =====================================================================

SET check_function_bodies = false;
SET client_min_messages = warning;

-- ---------------------------------------------------------------------
-- 1. Extensões e schemas
-- ---------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;
-- Usadas pelas rotinas da fila de e-mail (enqueue_email, email_queue_*). Opcionais: sem elas o restante funciona.
DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS pgmq; EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pgmq indisponível: %', SQLERRM; END $$;
DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS supabase_vault; EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'supabase_vault indisponível: %', SQLERRM; END $$;

-- Schema interno: guarda private.has_role, usada pelas policies e pelas rotinas admin_*.
CREATE SCHEMA IF NOT EXISTS private;

-- ---------------------------------------------------------------------
-- 2. Tipos
-- ---------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. Tabelas (colunas, defaults, NOT NULL, PK, UNIQUE e CHECK)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  admin_id uuid NOT NULL,
  action text NOT NULL,
  details jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.admin_focus_messages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  message text NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  is_featured boolean DEFAULT false NOT NULL,
  archived_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_focus_messages_pkey PRIMARY KEY (id),
  CONSTRAINT admin_focus_messages_message_check CHECK (((char_length(message) >= 1) AND (char_length(message) <= 280)))
);

CREATE TABLE IF NOT EXISTS public.admin_goals (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  title text NOT NULL,
  metric text NOT NULL,
  period text NOT NULL,
  target_value numeric NOT NULL,
  is_primary boolean DEFAULT false NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_goals_pkey PRIMARY KEY (id),
  CONSTRAINT admin_goals_metric_check CHECK ((metric = ANY (ARRAY['revenue'::text, 'orders'::text, 'ticket'::text, 'conversion'::text]))),
  CONSTRAINT admin_goals_period_check CHECK ((period = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text]))),
  CONSTRAINT admin_goals_target_value_check CHECK ((target_value > (0)::numeric)),
  CONSTRAINT admin_goals_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80)))
);

CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  display_name text DEFAULT 'Chefe'::text NOT NULL,
  personal_title text DEFAULT 'Construindo o próximo nível'::text NOT NULL,
  sound_enabled boolean DEFAULT false NOT NULL,
  sound_volume integer DEFAULT 35 NOT NULL,
  sale_sound_enabled boolean DEFAULT true NOT NULL,
  goal_sound_enabled boolean DEFAULT true NOT NULL,
  celebrations_enabled boolean DEFAULT true NOT NULL,
  focus_mode_enabled boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_profiles_pkey PRIMARY KEY (id),
  CONSTRAINT admin_profiles_user_id_key UNIQUE (user_id),
  CONSTRAINT admin_profiles_sound_volume_check CHECK (((sound_volume >= 0) AND (sound_volume <= 100)))
);

CREATE TABLE IF NOT EXISTS public.capi_event_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id uuid,
  event_name text NOT NULL,
  event_id text NOT NULL,
  source text NOT NULL,
  attempt_status text NOT NULL,
  http_status integer,
  response_body jsonb,
  error_message text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT capi_event_logs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.configurations (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  key text NOT NULL,
  value text NOT NULL,
  description text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT configurations_pkey PRIMARY KEY (id),
  CONSTRAINT configurations_key_key UNIQUE (key)
);

CREATE TABLE IF NOT EXISTS public.credit_purchases (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid NOT NULL,
  package_key text NOT NULL,
  credits integer NOT NULL,
  amount_cents integer NOT NULL,
  status text DEFAULT 'pending'::text NOT NULL,
  pix_code text,
  pix_qr_image text,
  provider_order_id text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT credit_purchases_pkey PRIMARY KEY (id),
  CONSTRAINT credit_purchases_amount_cents_check CHECK ((amount_cents > 0)),
  CONSTRAINT credit_purchases_credits_check CHECK ((credits > 0)),
  CONSTRAINT credit_purchases_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'failed'::text, 'cancelled'::text])))
);

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid NOT NULL,
  kind text NOT NULL,
  amount integer NOT NULL,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT credit_transactions_pkey PRIMARY KEY (id),
  CONSTRAINT credit_transactions_kind_check CHECK ((kind = ANY (ARRAY['purchase'::text, 'consume'::text, 'adjust'::text])))
);

CREATE TABLE IF NOT EXISTS public.credit_wallets (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid NOT NULL,
  balance integer DEFAULT 0 NOT NULL,
  empty_notice_recorded boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT credit_wallets_pkey PRIMARY KEY (id),
  CONSTRAINT credit_wallets_store_id_key UNIQUE (store_id),
  CONSTRAINT credit_wallets_balance_check CHECK ((balance >= 0))
);

CREATE TABLE IF NOT EXISTS public.decoy_visits (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  session_id text NOT NULL,
  event text NOT NULL,
  device text NOT NULL,
  host text,
  path text,
  referrer text,
  user_agent text,
  client_ip text,
  screen_w integer,
  utm_source text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT decoy_visits_pkey PRIMARY KEY (id),
  CONSTRAINT decoy_visits_device_check CHECK ((device = ANY (ARRAY['desktop'::text, 'mobile'::text, 'tablet'::text, 'bot'::text, 'unknown'::text]))),
  CONSTRAINT decoy_visits_event_check CHECK ((event = ANY (ARRAY['redirected'::text, 'stayed'::text, 'decoy_hit'::text])))
);

CREATE TABLE IF NOT EXISTS public.email_send_log (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  message_id text,
  template_name text NOT NULL,
  recipient_email text NOT NULL,
  status text NOT NULL,
  error_message text,
  metadata jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT email_send_log_pkey PRIMARY KEY (id),
  CONSTRAINT email_send_log_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'suppressed'::text, 'failed'::text, 'bounced'::text, 'complained'::text, 'dlq'::text])))
);

CREATE TABLE IF NOT EXISTS public.email_send_state (
  id integer DEFAULT 1 NOT NULL,
  retry_after_until timestamp with time zone,
  batch_size integer DEFAULT 10 NOT NULL,
  send_delay_ms integer DEFAULT 200 NOT NULL,
  auth_email_ttl_minutes integer DEFAULT 15 NOT NULL,
  transactional_email_ttl_minutes integer DEFAULT 60 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT email_send_state_pkey PRIMARY KEY (id),
  CONSTRAINT email_send_state_id_check CHECK ((id = 1))
);

CREATE TABLE IF NOT EXISTS public.email_unsubscribe_tokens (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  token text NOT NULL,
  email text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  used_at timestamp with time zone,
  CONSTRAINT email_unsubscribe_tokens_pkey PRIMARY KEY (id),
  CONSTRAINT email_unsubscribe_tokens_email_key UNIQUE (email),
  CONSTRAINT email_unsubscribe_tokens_token_key UNIQUE (token)
);

CREATE TABLE IF NOT EXISTS public.error_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  source text NOT NULL,
  scope text NOT NULL,
  severity text DEFAULT 'error'::text NOT NULL,
  message text NOT NULL,
  details jsonb,
  order_id uuid,
  route text,
  user_agent text,
  gateway text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT error_logs_pkey PRIMARY KEY (id),
  CONSTRAINT error_logs_message_chk CHECK (((length(message) >= 1) AND (length(message) <= 2000))),
  CONSTRAINT error_logs_scope_chk CHECK (((length(scope) >= 1) AND (length(scope) <= 80))),
  CONSTRAINT error_logs_severity_chk CHECK ((severity = ANY (ARRAY['error'::text, 'warn'::text, 'info'::text]))),
  CONSTRAINT error_logs_source_chk CHECK (((length(source) >= 1) AND (length(source) <= 40)))
);

CREATE TABLE IF NOT EXISTS public.funnel_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  visitor_id text,
  session_id text NOT NULL,
  step text NOT NULL,
  page text,
  device text,
  os text,
  browser text,
  offer_type text,
  value_cents integer,
  order_id uuid,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  ms_since_start integer,
  props jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT funnel_events_pkey PRIMARY KEY (id),
  CONSTRAINT funnel_events_session_chk CHECK (((length(session_id) >= 4) AND (length(session_id) <= 80))),
  CONSTRAINT funnel_events_step_chk CHECK ((step ~ '^[a-z0-9_]{3,40}$'::text)),
  CONSTRAINT funnel_events_value_chk CHECK (((value_cents IS NULL) OR ((value_cents >= 0) AND (value_cents < 10000000))))
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  offer_type text NOT NULL,
  quantity integer NOT NULL,
  amount_cents integer NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_cpf text NOT NULL,
  customer_phone text NOT NULL,
  cep text NOT NULL,
  address_street text NOT NULL,
  address_number text NOT NULL,
  address_complement text,
  address_neighborhood text NOT NULL,
  address_city text NOT NULL,
  address_state text NOT NULL,
  pix_code text,
  pix_qr_image text,
  status text DEFAULT 'pending'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  fbp text,
  fbc text,
  client_ip text,
  user_agent text,
  source_url text,
  provider_order_id text,
  purchase_event_sent_at timestamp with time zone,
  access_token text DEFAULT encode(extensions.gen_random_bytes(32), 'hex'::text) NOT NULL,
  utmify_purchase_sent_at timestamp with time zone,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  src text,
  sck text,
  utmify_waiting_sent_at timestamp with time zone,
  confirmation_email_sent_at timestamp with time zone,
  pix_recovery_email_sent_at timestamp with time zone,
  delivery_arrival_email_sent_at timestamp with time zone,
  delivery_failed_email_sent_at timestamp with time zone,
  delivery_refund_email_sent_at timestamp with time zone,
  upsell_bottle boolean DEFAULT false NOT NULL,
  shipping_method text,
  idempotency_key text,
  pii_purged_at timestamp with time zone,
  pix_lock_at timestamp with time zone,
  upsell_clarinha boolean DEFAULT false NOT NULL,
  postsell_kit boolean DEFAULT false NOT NULL,
  parent_order_id uuid,
  pix_lastcall_email_sent_at timestamp with time zone,
  tracking_status_email_sent_at timestamp with time zone,
  gateway text,
  upsell_kit boolean DEFAULT false NOT NULL,
  visitor_id text,
  is_test boolean DEFAULT false NOT NULL,
  upsell_kit_flash boolean DEFAULT false NOT NULL,
  upsell_spray boolean DEFAULT false NOT NULL,
  postsell_spray boolean DEFAULT false NOT NULL,
  brush_units integer DEFAULT 0 NOT NULL,
  brush_cents integer DEFAULT 0 NOT NULL,
  brush_mode text DEFAULT 'none'::text NOT NULL,
  colors text[],
  delivered_at timestamp with time zone,
  delivered_by uuid,
  delivery_second_failed_email_sent_at timestamp with time zone,
  pix_generated_at timestamp with time zone,
  pix_generated_email_sent_at timestamp with time zone,
  pix_email_claim_at timestamp with time zone,
  tracking_status_email_key text,
  tracking_email_claim_at timestamp with time zone,
  status_broadcast_sent_at timestamp with time zone,
  status_broadcast_claim_at timestamp with time zone,
  upsell_kit5 boolean DEFAULT false NOT NULL,
  upsell_kit5_flash boolean DEFAULT false NOT NULL,
  store_id uuid,
  external_reference text,
  items jsonb,
  request_payload jsonb,
  billing_mode text DEFAULT 'external'::text NOT NULL,
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_billing_mode_check CHECK ((billing_mode = ANY (ARRAY['credit'::text, 'external'::text]))),
  CONSTRAINT orders_brush_cents_check CHECK ((brush_cents >= 0)),
  CONSTRAINT orders_brush_mode_check CHECK ((brush_mode = ANY (ARRAY['none'::text, 'bump'::text, 'bump_flash'::text, 'single'::text, 'single_flash'::text]))),
  CONSTRAINT orders_brush_units_check CHECK (((brush_units >= 0) AND (brush_units <= 10))),
  CONSTRAINT orders_shipping_method_check CHECK (((shipping_method IS NULL) OR (shipping_method = ANY (ARRAY['free'::text, 'pac'::text, 'sedex'::text]))))
);

CREATE TABLE IF NOT EXISTS public.price_experiments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  changed_at timestamp with time zone DEFAULT now() NOT NULL,
  label text NOT NULL,
  old_prices jsonb NOT NULL,
  new_prices jsonb NOT NULL,
  baseline jsonb NOT NULL,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT price_experiments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.refund_intakes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id uuid NOT NULL,
  request_type text NOT NULL,
  reason text NOT NULL,
  details text NOT NULL,
  terms_version text NOT NULL,
  terms_accepted_at timestamp with time zone DEFAULT now() NOT NULL,
  status text DEFAULT 'requested'::text NOT NULL,
  previous_status text NOT NULL,
  deadline_at timestamp with time zone NOT NULL,
  refund_request_id uuid,
  approved_by uuid,
  approved_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT refund_intakes_pkey PRIMARY KEY (id),
  CONSTRAINT refund_intakes_order_id_key UNIQUE (order_id),
  CONSTRAINT refund_intakes_details_check CHECK (((char_length(details) >= 10) AND (char_length(details) <= 2000))),
  CONSTRAINT refund_intakes_reason_check CHECK ((reason = ANY (ARRAY['arrependimento'::text, 'compra_duplicada'::text, 'prazo_entrega'::text, 'produto_defeituoso'::text, 'produto_diferente'::text, 'outro'::text]))),
  CONSTRAINT refund_intakes_request_type_check CHECK ((request_type = ANY (ARRAY['cancelamento'::text, 'reembolso'::text]))),
  CONSTRAINT refund_intakes_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'approved'::text])))
);

CREATE TABLE IF NOT EXISTS public.refund_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id uuid NOT NULL,
  request_type text NOT NULL,
  reason text NOT NULL,
  details text NOT NULL,
  terms_version text NOT NULL,
  terms_accepted_at timestamp with time zone DEFAULT now() NOT NULL,
  status text DEFAULT 'requested'::text NOT NULL,
  deadline_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  previous_status text DEFAULT 'paid'::text NOT NULL,
  email_sent_at timestamp with time zone,
  refund_reference text,
  completed_at timestamp with time zone,
  completed_by uuid,
  first_attempt_due_at timestamp with time zone,
  auto_complete_at timestamp with time zone,
  pix_key text,
  pix_key_type text,
  pix_key_submitted_at timestamp with time zone,
  auto_complete_hold boolean DEFAULT false NOT NULL,
  completed_auto boolean DEFAULT false NOT NULL,
  CONSTRAINT refund_requests_pkey PRIMARY KEY (id),
  CONSTRAINT refund_requests_order_id_key UNIQUE (order_id),
  CONSTRAINT refund_requests_details_check CHECK (((char_length(details) >= 10) AND (char_length(details) <= 2000))),
  CONSTRAINT refund_requests_pix_key_chk CHECK ((((pix_key IS NULL) AND (pix_key_type IS NULL) AND (pix_key_submitted_at IS NULL)) OR ((pix_key IS NOT NULL) AND (pix_key_type IS NOT NULL) AND (pix_key_submitted_at IS NOT NULL) AND ((char_length(pix_key) >= 5) AND (char_length(pix_key) <= 140))))),
  CONSTRAINT refund_requests_pix_key_type_chk CHECK (((pix_key_type IS NULL) OR (pix_key_type = ANY (ARRAY['cpf'::text, 'cnpj'::text, 'email'::text, 'phone'::text, 'random'::text])))),
  CONSTRAINT refund_requests_reason_check CHECK ((reason = ANY (ARRAY['arrependimento'::text, 'compra_duplicada'::text, 'prazo_entrega'::text, 'produto_defeituoso'::text, 'produto_diferente'::text, 'outro'::text]))),
  CONSTRAINT refund_requests_request_type_check CHECK ((request_type = ANY (ARRAY['cancelamento'::text, 'reembolso'::text]))),
  CONSTRAINT refund_requests_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'processing'::text, 'completed'::text])))
);

CREATE TABLE IF NOT EXISTS public.stores (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid,
  name text NOT NULL,
  api_key text DEFAULT encode(extensions.gen_random_bytes(32), 'hex'::text) NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  deleted_at timestamp with time zone,
  contact_name text,
  contact_email text,
  phone text,
  created_by uuid,
  CONSTRAINT stores_pkey PRIMARY KEY (id),
  CONSTRAINT stores_api_key_key UNIQUE (api_key),
  CONSTRAINT stores_contact_email_fmt CHECK (((contact_email IS NULL) OR ((contact_email = lower(btrim(contact_email))) AND (char_length(contact_email) <= 254) AND (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)))),
  CONSTRAINT stores_contact_name_len CHECK (((contact_name IS NULL) OR ((char_length(btrim(contact_name)) >= 2) AND (char_length(btrim(contact_name)) <= 80)))),
  CONSTRAINT stores_name_check CHECK (((char_length(btrim(name)) >= 2) AND (char_length(btrim(name)) <= 80))),
  CONSTRAINT stores_name_length CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 80))) NOT VALID,
  CONSTRAINT stores_phone_fmt CHECK (((phone IS NULL) OR (phone ~ '^[0-9]{10,13}$'::text)))
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  ticket_id uuid NOT NULL,
  author text NOT NULL,
  author_user_id uuid,
  body text NOT NULL,
  image_path text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT support_messages_pkey PRIMARY KEY (id),
  CONSTRAINT support_messages_author_check CHECK ((author = ANY (ARRAY['customer'::text, 'agent_ai'::text, 'admin'::text]))),
  CONSTRAINT support_messages_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 2000))),
  CONSTRAINT support_messages_image_path_check CHECK (((image_path IS NULL) OR (char_length(image_path) <= 300)))
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid NOT NULL,
  user_id uuid NOT NULL,
  title text NOT NULL,
  status text DEFAULT 'open'::text NOT NULL,
  last_message_at timestamp with time zone DEFAULT now() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT support_tickets_pkey PRIMARY KEY (id),
  CONSTRAINT support_tickets_status_check CHECK ((status = ANY (ARRAY['open'::text, 'answered'::text, 'closed'::text]))),
  CONSTRAINT support_tickets_title_check CHECK (((char_length(btrim(title)) >= 3) AND (char_length(btrim(title)) <= 120)))
);

CREATE TABLE IF NOT EXISTS public.suppressed_emails (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  email text NOT NULL,
  reason text NOT NULL,
  metadata jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT suppressed_emails_pkey PRIMARY KEY (id),
  CONSTRAINT suppressed_emails_email_key UNIQUE (email),
  CONSTRAINT suppressed_emails_reason_check CHECK ((reason = ANY (ARRAY['unsubscribe'::text, 'bounce'::text, 'complaint'::text])))
);

CREATE TABLE IF NOT EXISTS public.upsell_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  session_id text NOT NULL,
  stage text NOT NULL,
  offer_type text,
  upsell_active boolean DEFAULT false NOT NULL,
  amount_cents integer,
  order_id uuid,
  source_url text,
  user_agent text,
  utm_source text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  clarinha_active boolean,
  CONSTRAINT upsell_events_pkey PRIMARY KEY (id),
  CONSTRAINT upsell_events_stage_check CHECK ((stage = ANY (ARRAY['impression'::text, 'added'::text, 'removed'::text, 'checkout_submit'::text, 'clarinha_impression'::text, 'clarinha_added'::text, 'clarinha_declined'::text, 'clarinha_abandoned'::text, 'postsell_impression'::text, 'postsell_added'::text, 'postsell_declined'::text, 'postsell_abandoned'::text, 'kit_impression'::text, 'kit_added'::text, 'kit_removed'::text, 'kitflash_impression'::text, 'kitflash_added'::text, 'kitflash_declined'::text, 'spray_impression'::text, 'spray_added'::text, 'spray_declined'::text, 'spray_abandoned'::text, 'brush_bump_impression'::text, 'brush_bump_added'::text, 'brush_bump_removed'::text, 'brush_single_impression'::text, 'brush_single_added'::text, 'brush_single_removed'::text, 'brush_flash_impression'::text, 'brush_flash_added'::text, 'brush_flash_declined'::text, 'brush_single_flash_impression'::text, 'brush_single_flash_added'::text, 'brush_single_flash_declined'::text, 'kit5_impression'::text, 'kit5_added'::text, 'kit5_removed'::text, 'kit5flash_impression'::text, 'kit5flash_added'::text, 'kit5flash_declined'::text])))
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT user_roles_pkey PRIMARY KEY (id),
  CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.utmify_dispatch (
  key text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT utmify_dispatch_pkey PRIMARY KEY (key)
);

CREATE TABLE IF NOT EXISTS public.webhook_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid NOT NULL,
  status text NOT NULL,
  payload jsonb,
  error_message text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT webhook_logs_pkey PRIMARY KEY (id),
  CONSTRAINT webhook_logs_status_check CHECK ((status = ANY (ARRAY['success'::text, 'error'::text])))
);

-- ---------------------------------------------------------------------
-- 4. Funções (private e public), como estão no banco
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$function$;

CREATE OR REPLACE FUNCTION public.admin_adjust_credits(p_store_id uuid, p_amount integer, p_note text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_client_fields(p_name text, p_contact_name text, p_email text, p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_client_orders(p_store_id uuid DEFAULT NULL::uuid, p_status text DEFAULT NULL::text, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, store_id uuid, tracking_code text, external_reference text, items jsonb, quantity integer, amount_cents integer, customer_name text, address_city text, address_state text, status text, delivered_at timestamp with time zone, created_at timestamp with time zone, refund_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_client_summary(p_store_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_client(p_name text, p_contact_name text, p_email text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_daily_trackings(p_days integer DEFAULT 30)
 RETURNS TABLE(day text, credit_orders bigint, external_orders bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT to_char((o.created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD'),
         count(*) FILTER (WHERE o.billing_mode = 'credit'), count(*) FILTER (WHERE o.billing_mode = 'external')
    FROM public.orders o
   WHERE o.store_id IS NOT NULL AND private.has_role(auth.uid(), 'admin'::public.app_role)
     AND o.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366))
   GROUP BY 1 ORDER BY 1;
$function$;

CREATE OR REPLACE FUNCTION public.admin_decoy_stats(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(event text, device text, visits bigint, sessions bigint, converted_sessions bigint, revenue_cents bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH v AS (
    SELECT d.event, d.device, d.session_id, d.client_ip
    FROM public.decoy_visits d
    WHERE d.created_at >= p_from AND d.created_at <= p_to
  ),
  sess AS (
    SELECT v.event, v.device, v.session_id,
           count(*)::bigint AS visits,
           max(v.client_ip) AS ip
    FROM v
    GROUP BY 1, 2, 3
  ),
  conv AS (
    SELECT s.event, s.device, s.session_id, s.visits,
           COALESCE((
             SELECT sum(o.amount_cents)
             FROM public.orders o
             WHERE o.status = 'paid'
               AND s.ip IS NOT NULL
               AND o.client_ip = s.ip
               AND o.created_at >= p_from
               AND o.created_at <= p_to + interval '1 day'
           ), 0)::bigint AS rev
    FROM sess s
  )
  SELECT c.event,
         c.device,
         sum(c.visits)::bigint,
         count(*)::bigint,
         count(*) FILTER (WHERE c.rev > 0)::bigint,
         sum(c.rev)::bigint
  FROM conv c
  GROUP BY 1, 2
$function$;

CREATE OR REPLACE FUNCTION public.admin_decoy_timeseries(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(day text, redirected bigint, stayed bigint, decoy_hit bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT to_char((d.created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day,
         count(DISTINCT d.session_id) FILTER (WHERE d.event = 'redirected')::bigint,
         count(DISTINCT d.session_id) FILTER (WHERE d.event = 'stayed')::bigint,
         count(DISTINCT d.session_id) FILTER (WHERE d.event = 'decoy_hit')::bigint
  FROM public.decoy_visits d
  WHERE d.created_at >= p_from AND d.created_at <= p_to
  GROUP BY 1
  ORDER BY 1
$function$;

CREATE OR REPLACE FUNCTION public.admin_funnel_report(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
WITH ev AS (
  SELECT * FROM public.funnel_events
  WHERE created_at >= p_from AND created_at <= p_to
),
steps_def AS (
  SELECT * FROM unnest(ARRAY[
    'site_view','offer_view','offer_select','checkout_view','checkout_start',
    'address_ok','checkout_submit','pix_view','pix_copy','paid'
  ]) WITH ORDINALITY AS t(step, ord)
),
sess AS (
  SELECT e.session_id,
         min(e.created_at) AS started,
         max(e.created_at) AS ended,
         coalesce(max(e.device), 'Desconhecido') AS device,
         coalesce(max(e.browser), 'Desconhecido') AS browser,
         coalesce(max(e.utm_source), 'direto') AS utm,
         max(e.offer_type) AS offer,
         (array_agg(e.order_id) FILTER (WHERE e.order_id IS NOT NULL))[1] AS order_id,
         array_agg(DISTINCT e.step) AS steps,
         min(e.created_at) FILTER (WHERE e.step = 'checkout_view') AS t_checkout,
         min(e.created_at) FILTER (WHERE e.step = 'checkout_submit') AS t_submit,
         max((e.props->>'scroll')::int) AS max_scroll
  FROM ev e
  GROUP BY 1
),
s AS (
  SELECT sess.*, o.status,
         coalesce(o.amount_cents, 0) AS amount_cents,
         coalesce(o.status = 'paid', false) AS paid
  FROM sess LEFT JOIN public.orders o ON o.id = sess.order_id
),
reached AS (
  SELECT s.session_id, d.step, d.ord,
         CASE WHEN d.step = 'paid' THEN s.paid ELSE d.step = ANY(s.steps) END AS hit
  FROM s CROSS JOIN steps_def d
),
step_counts AS (
  SELECT r.step, r.ord, count(*) FILTER (WHERE r.hit)::bigint AS sessions
  FROM reached r GROUP BY 1, 2
),
last_step AS (
  SELECT r.session_id, max(r.ord) FILTER (WHERE r.hit) AS ord
  FROM reached r GROUP BY 1
),
dropoff AS (
  SELECT d.step, d.ord, count(*)::bigint AS sessions
  FROM last_step l JOIN steps_def d ON d.ord = l.ord
  GROUP BY 1, 2
),
seg AS (
  SELECT 'device' AS dim, s.device AS key, s.* FROM s
  UNION ALL SELECT 'utm', s.utm, s.* FROM s
  UNION ALL SELECT 'offer', coalesce(s.offer, 'sem escolha'), s.* FROM s
  UNION ALL SELECT 'browser', s.browser, s.* FROM s
),
segments AS (
  SELECT dim, key,
         count(*)::bigint AS sessions,
         count(*) FILTER (WHERE 'checkout_view' = ANY(steps))::bigint AS checkouts,
         count(*) FILTER (WHERE 'checkout_submit' = ANY(steps))::bigint AS submits,
         count(*) FILTER (WHERE 'pix_view' = ANY(steps))::bigint AS pix,
         count(*) FILTER (WHERE paid)::bigint AS paid,
         coalesce(sum(amount_cents) FILTER (WHERE paid), 0)::bigint AS revenue
  FROM seg GROUP BY 1, 2
),
ts AS (
  SELECT to_char((s.started AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day,
         count(*)::bigint AS sessions,
         count(*) FILTER (WHERE 'checkout_view' = ANY(s.steps))::bigint AS checkouts,
         count(*) FILTER (WHERE 'checkout_submit' = ANY(s.steps))::bigint AS submits,
         count(*) FILTER (WHERE s.paid)::bigint AS paid,
         coalesce(sum(s.amount_cents) FILTER (WHERE s.paid), 0)::bigint AS revenue
  FROM s GROUP BY 1
),
hours AS (
  SELECT extract(hour FROM (s.started AT TIME ZONE 'America/Sao_Paulo'))::int AS hour,
         count(*)::bigint AS sessions,
         count(*) FILTER (WHERE s.paid)::bigint AS paid,
         coalesce(sum(s.amount_cents) FILTER (WHERE s.paid), 0)::bigint AS revenue
  FROM s GROUP BY 1
),
timing AS (
  SELECT
    coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (t_submit - started))) FILTER (WHERE t_submit IS NOT NULL), 0) AS median_to_submit,
    coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (t_submit - t_checkout))) FILTER (WHERE t_submit IS NOT NULL AND t_checkout IS NOT NULL), 0) AS median_form,
    coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (ended - started))), 0) AS median_session,
    coalesce(avg(max_scroll) FILTER (WHERE max_scroll IS NOT NULL), 0) AS avg_scroll
  FROM s
),
totals AS (
  SELECT count(*)::bigint AS sessions,
         count(*) FILTER (WHERE paid)::bigint AS paid,
         coalesce(sum(amount_cents) FILTER (WHERE paid), 0)::bigint AS revenue,
         count(DISTINCT order_id) FILTER (WHERE order_id IS NOT NULL)::bigint AS orders
  FROM s
)
SELECT jsonb_build_object(
  'totals', (SELECT to_jsonb(t) FROM totals t),
  'steps', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.ord) FROM step_counts x), '[]'::jsonb),
  'dropoff', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.ord) FROM dropoff x), '[]'::jsonb),
  'segments', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM segments x), '[]'::jsonb),
  'timeseries', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.day) FROM ts x), '[]'::jsonb),
  'hours', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.hour) FROM hours x), '[]'::jsonb),
  'timing', (SELECT to_jsonb(t) FROM timing t)
)
$function$;

CREATE OR REPLACE FUNCTION public.admin_gateway_stats(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(gateway text, pix_generated bigint, paid bigint, revenue_cents bigint, pending bigint, failed bigint, first_order_at timestamp with time zone, last_order_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    COALESCE(o.gateway, 'não identificado') AS gateway,
    count(*)::bigint AS pix_generated,
    count(*) FILTER (WHERE o.status = 'paid')::bigint AS paid,
    COALESCE(sum(o.amount_cents) FILTER (WHERE o.status = 'paid'), 0)::bigint AS revenue_cents,
    count(*) FILTER (WHERE o.status IN ('pending', 'waiting_payment'))::bigint AS pending,
    count(*) FILTER (WHERE o.status IN ('failed', 'cancelled', 'refunded'))::bigint AS failed,
    min(o.created_at) AS first_order_at,
    max(o.created_at) AS last_order_at
  FROM public.orders o
  WHERE o.created_at >= p_from
    AND o.created_at <= p_to
    AND o.postsell_kit IS NOT TRUE
  GROUP BY 1
$function$;

CREATE OR REPLACE FUNCTION public.admin_issue_refund(p_order_id uuid, p_reason text, p_admin_id uuid, p_deadline timestamp with time zone)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_kit_bump_funnel(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(data_sessions bigint, kit_seen bigint, kit_added bigint, kit_removed bigint, submit_total bigint, submit_with_kit bigint, submit_without_kit bigint, abandon_total bigint, abandon_with_kit bigint, abandon_without_kit bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH s AS (
    SELECT ue.session_id,
           bool_or(ue.stage = 'impression') AS saw_form,
           bool_or(ue.stage = 'kit_impression') AS saw_kit,
           bool_or(ue.stage = 'kit_added') AS added,
           bool_or(ue.stage = 'kit_removed') AS removed,
           bool_or(ue.stage = 'checkout_submit') AS submitted
    FROM public.upsell_events ue
    WHERE ue.created_at >= p_from AND ue.created_at <= p_to
      AND ue.stage IN ('impression','kit_impression','kit_added','kit_removed','checkout_submit')
    GROUP BY ue.session_id
  ),
  f AS (
    SELECT *,
           (added AND NOT removed) AS kept_kit
    FROM s
    WHERE saw_form OR saw_kit
  )
  SELECT
    count(*)::bigint,
    count(*) FILTER (WHERE saw_kit)::bigint,
    count(*) FILTER (WHERE added)::bigint,
    count(*) FILTER (WHERE removed)::bigint,
    count(*) FILTER (WHERE submitted)::bigint,
    count(*) FILTER (WHERE submitted AND kept_kit)::bigint,
    count(*) FILTER (WHERE submitted AND NOT kept_kit)::bigint,
    count(*) FILTER (WHERE NOT submitted)::bigint,
    count(*) FILTER (WHERE NOT submitted AND kept_kit)::bigint,
    count(*) FILTER (WHERE NOT submitted AND NOT kept_kit)::bigint
  FROM f
$function$;

CREATE OR REPLACE FUNCTION public.admin_mark_refund_paid(p_request_id uuid, p_reference text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_overview(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_refund_counts()
 RETURNS TABLE(awaiting_payment bigint, due_today bigint, attempt_failed bigint, key_received bigint, paid bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT count(*) FILTER (WHERE s.stage = 'awaiting_payment'),
         count(*) FILTER (WHERE s.stage = 'awaiting_payment' AND s.first_attempt_due_at IS NOT NULL
           AND s.first_attempt_due_at <= (((now() AT TIME ZONE 'America/Sao_Paulo')::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')),
         count(*) FILTER (WHERE s.stage = 'attempt_failed'),
         count(*) FILTER (WHERE s.stage = 'key_received'),
         count(*) FILTER (WHERE s.stage = 'paid')
    FROM (SELECT public.refund_stage(r) AS stage, r.first_attempt_due_at FROM public.refund_requests r
           WHERE private.has_role(auth.uid(), 'admin'::public.app_role)) s;
$function$;

CREATE OR REPLACE FUNCTION public.admin_refund_hold(p_request_id uuid, p_hold boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_refunds(p_stage text DEFAULT NULL::text, p_store_id uuid DEFAULT NULL::uuid, p_term text DEFAULT NULL::text, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, order_id uuid, tracking_code text, store_id uuid, customer_name text, customer_cpf text, amount_cents integer, details text, stage text, created_at timestamp with time zone, deadline_at timestamp with time zone, first_attempt_due_at timestamp with time zone, auto_complete_at timestamp with time zone, pix_key text, pix_key_type text, pix_key_submitted_at timestamp with time zone, auto_complete_hold boolean, completed_at timestamp with time zone, completed_auto boolean, refund_reference text, delivered_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_reset_refund_pix_key(p_request_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_rotate_client_api_key(p_store_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_key text;
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  UPDATE public.stores SET api_key = encode(gen_random_bytes(32), 'hex'), updated_at = now() WHERE id = p_store_id RETURNING api_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_key_rotated', jsonb_build_object('store_id', p_store_id));
  RETURN v_key;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_search_orders(p_term text)
 RETURNS TABLE(id uuid, store_id uuid, items jsonb, customer_name text, address_city text, address_state text, amount_cents integer, status text, created_at timestamp with time zone, delivered_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_client_active(p_store_id uuid, p_active boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  IF p_active IS NULL THEN RAISE EXCEPTION 'Valor inválido'; END IF;
  UPDATE public.stores SET deleted_at = CASE WHEN p_active THEN NULL ELSE coalesce(deleted_at, now()) END, updated_at = now() WHERE id = p_store_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  INSERT INTO public.admin_audit_logs(admin_id, action, details) VALUES (v_uid, 'client_active', jsonb_build_object('store_id', p_store_id, 'active', p_active));
  RETURN p_active;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_set_credit_mode(p_enabled boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_store_stats()
 RETURNS TABLE(store_id uuid, total bigint, today bigint, last_7_days bigint, last_30_days bigint, delivered bigint, cancelled bigint, credit_orders bigint, external_orders bigint, last_order_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

CREATE OR REPLACE FUNCTION public.admin_update_client(p_store_id uuid, p_name text, p_contact_name text, p_email text, p_phone text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.admin_upsell_stage_counts(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS TABLE(stage text, sessions bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT ue.stage, count(DISTINCT ue.session_id)::bigint
  FROM public.upsell_events ue
  WHERE ue.created_at >= p_from AND ue.created_at <= p_to
  GROUP BY ue.stage
$function$;

CREATE OR REPLACE FUNCTION public.approve_refund_intake(p_intake_id uuid, p_admin_id uuid)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE i public.refund_intakes; r public.refund_requests; oid uuid;
BEGIN
 IF NOT public.has_role(p_admin_id,'admin') THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 SELECT order_id INTO oid FROM public.refund_intakes WHERE id=p_intake_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
 PERFORM 1 FROM public.orders WHERE id=oid FOR UPDATE;
 SELECT * INTO i FROM public.refund_intakes WHERE id=p_intake_id FOR UPDATE;
 IF i.refund_request_id IS NOT NULL THEN SELECT * INTO r FROM public.refund_requests WHERE id=i.refund_request_id; RETURN r; END IF;
 r := public.submit_refund_request(i.order_id,i.request_type,i.reason,i.details,i.terms_version,i.deadline_at);
 UPDATE public.refund_intakes SET status='approved',approved_by=p_admin_id,approved_at=now(),refund_request_id=r.id,updated_at=now() WHERE id=i.id;
 RETURN r;
END; $function$;

CREATE OR REPLACE FUNCTION public.br_is_business_day(p_day date)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE y int := extract(year FROM p_day)::int; a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; easter date;
BEGIN
  IF extract(dow FROM p_day) IN (0, 6) THEN RETURN false; END IF;
  IF to_char(p_day, 'MM-DD') IN ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25') THEN RETURN false; END IF;
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  easter := make_date(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  RETURN p_day <> easter - 2;
END $function$;

CREATE OR REPLACE FUNCTION public.close_own_support_ticket(p_ticket_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.support_tickets SET status = 'closed', updated_at = now()
   WHERE id = p_ticket_id AND user_id = auth.uid() AND status <> 'closed';
  RETURN FOUND;
END $function$;

CREATE OR REPLACE FUNCTION public.complete_refund_request(p_request_id uuid, p_reference text, p_admin_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE r public.refund_requests;
BEGIN
 IF NOT public.has_role(p_admin_id,'admin') THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 IF char_length(trim(p_reference)) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Informe a referência da devolução'; END IF;
 SELECT * INTO r FROM public.refund_requests WHERE id=p_request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação não encontrada'; END IF;
 IF r.status='completed' THEN RETURN; END IF;
 UPDATE public.refund_requests SET status='completed',refund_reference=trim(p_reference),completed_at=now(),completed_by=p_admin_id,updated_at=now() WHERE id=p_request_id;
 IF r.previous_status='paid' THEN UPDATE public.orders SET status='refunded',updated_at=now() WHERE id=r.order_id; END IF;
END; $function$;

CREATE OR REPLACE FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

CREATE OR REPLACE FUNCTION public.create_store_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  INSERT INTO public.credit_wallets(store_id, balance) VALUES (NEW.id, 0) ON CONFLICT (store_id) DO NOTHING;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.credit_mode_enabled()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce((SELECT lower(btrim(c.value)) NOT IN ('false', '0', 'off') FROM public.configurations c WHERE c.key = 'CREDIT_MODE_ENABLED' LIMIT 1), true);
$function$;

CREATE OR REPLACE FUNCTION public.credit_purchase_paid(p_purchase_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.delete_email(queue_name text, message_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN pgmq.delete(queue_name, message_id);
EXCEPTION WHEN undefined_table THEN
  RETURN FALSE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.email_queue_dispatch()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pgmq.q_auth_emails)
     AND NOT EXISTS (SELECT 1 FROM pgmq.q_transactional_emails) THEN
    BEGIN
      -- Serialize disarm against email_queue_wake on a shared advisory lock, then
      -- re-read under it: an enqueue racing the unschedule either committed (we
      -- see its row and leave the cron) or waits and re-arms after we commit.
      PERFORM pg_catalog.pg_advisory_xact_lock(7700000000000001);
      IF EXISTS (SELECT 1 FROM pgmq.q_auth_emails)
         OR EXISTS (SELECT 1 FROM pgmq.q_transactional_emails) THEN
        RETURN;
      END IF;
      PERFORM cron.unschedule('process-email-queue');
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'email_queue_dispatch: cron unschedule failed: %', SQLERRM;
    END;
    RETURN;
  END IF;

  IF (SELECT retry_after_until FROM public.email_send_state WHERE id = 1) > now() THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := 'https://vybkoimmweholkssstij.supabase.co/functions/v1/process-email-queue',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Lovable-Context', 'cron',
      'Authorization', 'Bearer ' || (
        SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'email_queue_service_role_key'
      )
    ),
    body := '{}'::jsonb
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.email_queue_wake()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  -- Runs inside the enqueue transaction; the outer handler guarantees nothing
  -- below can roll back the customer's email. Shared advisory lock serializes
  -- arming against email_queue_dispatch's disarm.
  PERFORM pg_catalog.pg_advisory_xact_lock(7700000000000001);
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'process-email-queue') THEN
    BEGIN
      PERFORM cron.schedule('process-email-queue', '5 seconds', $cron$ SELECT public.email_queue_dispatch(); $cron$);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'email_queue_wake: cron schedule failed: %', SQLERRM;
    END;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := 'https://vybkoimmweholkssstij.supabase.co/functions/v1/process-email-queue',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Lovable-Context', 'cron',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'email_queue_service_role_key'
        )
      ),
      body := '{}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'email_queue_wake failed (enqueue preserved): %', SQLERRM;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enqueue_email(queue_name text, payload jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN pgmq.send(queue_name, payload);
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN pgmq.send(queue_name, payload);
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (_user_id = (SELECT auth.uid()) OR coalesce((SELECT auth.role()), '') NOT IN ('authenticated', 'anon'))
     AND EXISTS (
       SELECT 1 FROM public.user_roles
       WHERE user_id = _user_id AND role = _role
     )
$function$;

CREATE OR REPLACE FUNCTION public.ingest_credit_available(p_store_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

CREATE OR REPLACE FUNCTION public.issue_absence_refund(p_order_id uuid, p_due_at timestamp with time zone, p_payment_reference timestamp with time zone, p_deadline timestamp with time zone)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE o public.orders; r public.refund_requests;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.refund_requests WHERE order_id=p_order_id;
 IF FOUND THEN RETURN r; END IF;
 IF o.status <> 'paid' OR o.delivered_at IS NOT NULL THEN RETURN NULL; END IF;
 IF p_due_at IS NULL OR clock_timestamp() < p_due_at THEN RETURN NULL; END IF;
 IF p_payment_reference IS DISTINCT FROM COALESCE(o.purchase_event_sent_at,o.created_at) THEN RAISE EXCEPTION 'Referência de pagamento mudou'; END IF;
 IF p_deadline IS NULL OR p_deadline <= clock_timestamp() THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
 RETURN public.submit_refund_request(p_order_id,'reembolso','outro','Emissão automática por destinatário ausente após três dias previstos sem confirmação de entrega.','automatic-absence-v1',p_deadline);
END; $function$;

CREATE OR REPLACE FUNCTION public.mark_order_delivered(p_order_id uuid, p_admin_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o public.orders;
BEGIN
 IF NOT public.has_role(p_admin_id,'admin') THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR o.status <> 'paid' THEN RAISE EXCEPTION 'Somente pedidos pagos podem ser entregues'; END IF;
 IF EXISTS(SELECT 1 FROM public.refund_requests WHERE order_id=p_order_id) THEN RAISE EXCEPTION 'Pedido com reembolso emitido'; END IF;
 IF o.delivered_at IS NOT NULL THEN RETURN o.delivered_at; END IF;
 UPDATE public.orders SET delivered_at=clock_timestamp(), delivered_by=p_admin_id WHERE id=p_order_id RETURNING delivered_at INTO o.delivered_at;
 RETURN o.delivered_at;
END; $function$;

CREATE OR REPLACE FUNCTION public.move_to_dlq(source_queue text, dlq_name text, message_id bigint, payload jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE new_id BIGINT;
BEGIN
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  PERFORM pgmq.delete(source_queue, message_id);
  RETURN new_id;
EXCEPTION WHEN undefined_table THEN
  BEGIN
    PERFORM pgmq.create(dlq_name);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  BEGIN
    PERFORM pgmq.delete(source_queue, message_id);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;
  RETURN new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.open_support_ticket(p_title text, p_body text, p_image_path text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.preserve_refund_cancellation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.refund_requests;
BEGIN
 SELECT * INTO r FROM public.refund_requests WHERE order_id=NEW.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.status='refunded' THEN
  UPDATE public.refund_requests SET status='completed',completed_at=coalesce(completed_at,now()),updated_at=now() WHERE id=r.id;
 ELSIF NEW.status='paid' THEN
  UPDATE public.refund_requests SET previous_status='paid',updated_at=now() WHERE id=r.id;
  NEW.status := CASE WHEN r.status='completed' AND r.previous_status='paid' THEN 'refunded' ELSE 'canceled' END;
 ELSIF r.status<>'completed' THEN
  NEW.status := 'canceled';
 END IF;
 RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.purge_unpaid_order_pii(older_than_hours integer DEFAULT 12)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  affected integer;
BEGIN
  IF older_than_hours IS NULL OR older_than_hours < 1 THEN
    older_than_hours := 12;
  END IF;

  UPDATE public.orders
  SET
    customer_name = 'Dados removidos',
    customer_email = 'purged+' || id::text || '@invalid.local',
    customer_cpf = '00000000000',
    customer_phone = '0000000000',
    cep = '00000000',
    address_street = '-',
    address_number = '-',
    address_complement = NULL,
    address_neighborhood = '-',
    pix_code = NULL,
    pix_qr_image = NULL,
    client_ip = NULL,
    fbp = NULL,
    fbc = NULL,
    access_token = encode(extensions.gen_random_bytes(32), 'hex'),
    pii_purged_at = now()
  WHERE pii_purged_at IS NULL
    AND status <> 'paid'
    AND created_at < now() - make_interval(hours => older_than_hours);

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$function$;

CREATE OR REPLACE FUNCTION public.read_email_batch(queue_name text, batch_size integer, vt integer)
 RETURNS TABLE(msg_id bigint, read_ct integer, message jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY SELECT r.msg_id, r.read_ct, r.message FROM pgmq.read(queue_name, vt, batch_size) r;
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refund_business_day_end(p_from timestamp with time zone, p_days integer)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_day date := (p_from AT TIME ZONE 'America/Sao_Paulo')::date; v_count int := 0;
BEGIN
  IF p_from IS NULL OR p_days IS NULL OR p_days < 1 OR p_days > 60 THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
  WHILE v_count < p_days LOOP
    v_day := v_day + 1;
    IF public.br_is_business_day(v_day) THEN v_count := v_count + 1; END IF;
  END LOOP;
  RETURN ((v_day + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo');
END $function$;

CREATE OR REPLACE FUNCTION public.refund_request_set_due_dates()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.previous_status = 'paid' THEN
    NEW.first_attempt_due_at := coalesce(NEW.first_attempt_due_at, public.refund_business_day_end(coalesce(NEW.created_at, now()), 5));
    NEW.auto_complete_at := coalesce(NEW.auto_complete_at, public.refund_business_day_end(coalesce(NEW.created_at, now()), 7));
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.refund_stage(r public.refund_requests)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN r.status = 'completed' THEN 'paid'
    WHEN r.previous_status <> 'paid' THEN 'awaiting_payment'
    WHEN r.pix_key_submitted_at IS NOT NULL THEN
      CASE WHEN NOT r.auto_complete_hold AND r.auto_complete_at IS NOT NULL AND r.auto_complete_at <= now() THEN 'paid' ELSE 'key_received' END
    WHEN r.first_attempt_due_at IS NOT NULL AND r.first_attempt_due_at <= now() THEN 'attempt_failed'
    ELSE 'awaiting_payment' END;
$function$;

CREATE OR REPLACE FUNCTION public.remove_test_order(p_store_id uuid, p_order_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

CREATE OR REPLACE FUNCTION public.request_refund_review(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone)
 RETURNS public.refund_intakes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE o public.orders; i public.refund_intakes;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 SELECT * INTO i FROM public.refund_intakes WHERE order_id=p_order_id;
 IF FOUND THEN RETURN i; END IF;
 IF EXISTS(SELECT 1 FROM public.refund_requests WHERE order_id=p_order_id) OR o.status NOT IN ('paid','waiting_payment','pending') THEN RAISE EXCEPTION 'Solicitação já emitida ou pedido encerrado'; END IF;
 IF p_deadline IS NULL OR p_deadline <= clock_timestamp() THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
 INSERT INTO public.refund_intakes(order_id,request_type,reason,details,terms_version,deadline_at,previous_status) VALUES(p_order_id,p_type,p_reason,p_details,p_terms,p_deadline,o.status) RETURNING * INTO i;
 RETURN i;
END; $function$;

CREATE OR REPLACE FUNCTION public.reset_empty_credit_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.balance > 0 THEN NEW.empty_notice_recorded := false; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.rotate_store_api_key()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE v_key text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.stores SET api_key = encode(gen_random_bytes(32), 'hex'), updated_at = now()
   WHERE user_id = auth.uid() AND deleted_at IS NULL RETURNING api_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'store not found'; END IF;
  RETURN v_key;
END $function$;

CREATE OR REPLACE FUNCTION public.set_admin_personal_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.settle_due_refunds()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.store_order_stats()
 RETURNS TABLE(total bigint, last_30_days bigint, delivered bigint, cancelled bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT count(*), count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL), count(*) FILTER (WHERE o.status = 'cancelled')
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.store_order_summary()
 RETURNS TABLE(total bigint, today bigint, last_7_days bigint, last_30_days bigint, delivered bigint, cancelled bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT count(*),
         count(*) FILTER (WHERE (o.created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
         count(*) FILTER (WHERE o.created_at > now() - interval '7 days'),
         count(*) FILTER (WHERE o.created_at > now() - interval '30 days'),
         count(*) FILTER (WHERE o.delivered_at IS NOT NULL),
         count(*) FILTER (WHERE o.status IN ('canceled', 'cancelled', 'refunded'))
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.store_orders(p_limit integer DEFAULT 50, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, tracking_code text, external_reference text, items jsonb, quantity integer, amount_cents integer, customer_name text, address_city text, address_state text, status text, delivered_at timestamp with time zone, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT o.id, upper(left(o.id::text, 8)), o.external_reference, o.items, o.quantity, o.amount_cents,
         o.customer_name, o.address_city, o.address_state, o.status, o.delivered_at, o.created_at
    FROM public.orders o
   WHERE o.store_id IN (SELECT s.id FROM public.stores s WHERE s.user_id = auth.uid())
     AND (p_before IS NULL OR o.created_at < p_before)
   ORDER BY o.created_at DESC, o.id DESC
   LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
$function$;

CREATE OR REPLACE FUNCTION public.submit_refund_before_absence_return(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone, p_absence_refund_at timestamp with time zone, p_payment_reference timestamp with time zone)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE o public.orders; r public.refund_requests;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 SELECT * INTO r FROM public.refund_requests WHERE order_id=p_order_id;
 IF FOUND THEN RETURN r; END IF;
 IF o.status='paid' AND p_payment_reference IS DISTINCT FROM COALESCE(o.purchase_event_sent_at,o.created_at) THEN RAISE EXCEPTION 'Busque novamente para conferir o rastreio'; END IF;
 RETURN public.submit_refund_request(p_order_id,p_type,p_reason,p_details,p_terms,p_deadline);
END; $function$;

CREATE OR REPLACE FUNCTION public.submit_refund_pix_key(p_order_id uuid, p_cpf text, p_type text, p_key text, p_deadline timestamp with time zone)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.submit_refund_request(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone)
 RETURNS public.refund_requests
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE o public.orders; r public.refund_requests;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 SELECT * INTO r FROM public.refund_requests WHERE order_id = p_order_id;
 IF FOUND THEN RETURN r; END IF;
 IF o.status NOT IN ('paid','waiting_payment','pending') THEN RAISE EXCEPTION 'Pedido não disponível para cancelamento'; END IF;
 INSERT INTO public.refund_requests(order_id,request_type,reason,details,terms_version,deadline_at,previous_status) VALUES(p_order_id,p_type,p_reason,p_details,p_terms,p_deadline,o.status) RETURNING * INTO r;
 UPDATE public.orders SET status='canceled', updated_at=now() WHERE id=p_order_id;
 RETURN r;
END; $function$;

CREATE OR REPLACE FUNCTION public.support_message_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  UPDATE public.support_tickets SET last_message_at = NEW.created_at, updated_at = now(),
    status = CASE WHEN NEW.author = 'admin' THEN 'answered'
                  WHEN NEW.author = 'customer' AND status <> 'closed' THEN 'open' ELSE status END
  WHERE id = NEW.ticket_id;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.update_configurations_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------
-- 5. Chaves estrangeiras
-- ---------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refund_requests_order_id_fkey' AND conrelid = 'public.refund_requests'::regclass) THEN
    ALTER TABLE public.refund_requests ADD CONSTRAINT refund_requests_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refund_intakes_order_id_fkey' AND conrelid = 'public.refund_intakes'::regclass) THEN
    ALTER TABLE public.refund_intakes ADD CONSTRAINT refund_intakes_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refund_intakes_refund_request_id_fkey' AND conrelid = 'public.refund_intakes'::regclass) THEN
    ALTER TABLE public.refund_intakes ADD CONSTRAINT refund_intakes_refund_request_id_fkey FOREIGN KEY (refund_request_id) REFERENCES public.refund_requests(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_parent_order_id_fkey' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_parent_order_id_fkey FOREIGN KEY (parent_order_id) REFERENCES public.orders(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_store_id_fkey' AND conrelid = 'public.orders'::regclass) THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'upsell_events_order_id_fkey' AND conrelid = 'public.upsell_events'::regclass) THEN
    ALTER TABLE public.upsell_events ADD CONSTRAINT upsell_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_user_id_fkey' AND conrelid = 'public.user_roles'::regclass) THEN
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credit_wallets_store_id_fkey' AND conrelid = 'public.credit_wallets'::regclass) THEN
    ALTER TABLE public.credit_wallets ADD CONSTRAINT credit_wallets_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credit_transactions_store_id_fkey' AND conrelid = 'public.credit_transactions'::regclass) THEN
    ALTER TABLE public.credit_transactions ADD CONSTRAINT credit_transactions_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credit_purchases_store_id_fkey' AND conrelid = 'public.credit_purchases'::regclass) THEN
    ALTER TABLE public.credit_purchases ADD CONSTRAINT credit_purchases_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'webhook_logs_store_id_fkey' AND conrelid = 'public.webhook_logs'::regclass) THEN
    ALTER TABLE public.webhook_logs ADD CONSTRAINT webhook_logs_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_store_id_fkey' AND conrelid = 'public.support_tickets'::regclass) THEN
    ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_ticket_id_fkey' AND conrelid = 'public.support_messages'::regclass) THEN
    ALTER TABLE public.support_messages ADD CONSTRAINT support_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.support_tickets(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 6. Índices (fora os de PK/UNIQUE)
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON public.admin_audit_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_focus_messages_user_position_idx ON public.admin_focus_messages USING btree (user_id, "position") WHERE (archived_at IS NULL);
CREATE INDEX IF NOT EXISTS admin_goals_user_position_idx ON public.admin_goals USING btree (user_id, "position") WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_capi_event_logs_created_at ON public.capi_event_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_capi_event_logs_event_id ON public.capi_event_logs USING btree (event_id);
CREATE INDEX IF NOT EXISTS idx_capi_event_logs_order_id ON public.capi_event_logs USING btree (order_id);
CREATE INDEX IF NOT EXISTS credit_purchases_store_idx ON public.credit_purchases USING btree (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS credit_transactions_store_idx ON public.credit_transactions USING btree (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS decoy_visits_created_at_idx ON public.decoy_visits USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS decoy_visits_event_idx ON public.decoy_visits USING btree (event, created_at DESC);
CREATE INDEX IF NOT EXISTS decoy_visits_session_idx ON public.decoy_visits USING btree (session_id);
CREATE INDEX IF NOT EXISTS idx_email_send_log_created ON public.email_send_log USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_send_log_message ON public.email_send_log USING btree (message_id);
CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient ON public.email_send_log USING btree (recipient_email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_send_log_message_sent_unique ON public.email_send_log USING btree (message_id) WHERE (status = 'sent'::text);
CREATE INDEX IF NOT EXISTS idx_unsubscribe_tokens_token ON public.email_unsubscribe_tokens USING btree (token);
CREATE INDEX IF NOT EXISTS error_logs_created_at_idx ON public.error_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS error_logs_scope_idx ON public.error_logs USING btree (scope, created_at DESC);
CREATE INDEX IF NOT EXISTS funnel_events_created_at_idx ON public.funnel_events USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS funnel_events_order_idx ON public.funnel_events USING btree (order_id) WHERE (order_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS funnel_events_session_idx ON public.funnel_events USING btree (session_id);
CREATE INDEX IF NOT EXISTS funnel_events_step_created_idx ON public.funnel_events USING btree (step, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at_status ON public.orders USING btree (created_at DESC, status);
CREATE INDEX IF NOT EXISTS idx_orders_gateway_created_at ON public.orders USING btree (gateway, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_delivery_pending_idx ON public.orders USING btree (created_at) WHERE ((status = 'paid'::text) AND (delivered_at IS NULL) AND (is_test = false));
CREATE INDEX IF NOT EXISTS orders_idempotency_key_created_idx ON public.orders USING btree (idempotency_key, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_is_test_idx ON public.orders USING btree (is_test) WHERE is_test;
CREATE INDEX IF NOT EXISTS orders_parent_order_id_idx ON public.orders USING btree (parent_order_id);
CREATE INDEX IF NOT EXISTS orders_pii_purge_idx ON public.orders USING btree (created_at) WHERE (pii_purged_at IS NULL);
CREATE INDEX IF NOT EXISTS orders_pix_email_pending_idx ON public.orders USING btree (created_at) WHERE ((status = ANY (ARRAY['pending'::text, 'waiting_payment'::text])) AND (is_test = false) AND (pix_recovery_email_sent_at IS NULL));
CREATE INDEX IF NOT EXISTS orders_provider_order_id_idx ON public.orders USING btree (provider_order_id);
CREATE INDEX IF NOT EXISTS orders_shipping_method_idx ON public.orders USING btree (shipping_method);
CREATE INDEX IF NOT EXISTS orders_store_created_idx ON public.orders USING btree (store_id, created_at DESC) WHERE (store_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS orders_updated_at_paid_idx ON public.orders USING btree (updated_at DESC) WHERE (status = 'paid'::text);
CREATE INDEX IF NOT EXISTS orders_upsell_bottle_idx ON public.orders USING btree (upsell_bottle);
CREATE INDEX IF NOT EXISTS orders_visitor_id_idx ON public.orders USING btree (visitor_id);
CREATE UNIQUE INDEX IF NOT EXISTS orders_access_token_idx ON public.orders USING btree (access_token);
CREATE UNIQUE INDEX IF NOT EXISTS orders_store_reference_uidx ON public.orders USING btree (store_id, external_reference) WHERE ((store_id IS NOT NULL) AND (external_reference IS NOT NULL));
CREATE INDEX IF NOT EXISTS refund_intakes_created_at_idx ON public.refund_intakes USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS refund_intakes_refund_request_idx ON public.refund_intakes USING btree (refund_request_id);
CREATE INDEX IF NOT EXISTS refund_requests_created_at_idx ON public.refund_requests USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS refund_requests_created_idx ON public.refund_requests USING btree (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS refund_requests_open_idx ON public.refund_requests USING btree (auto_complete_at) WHERE (status <> 'completed'::text);
CREATE UNIQUE INDEX IF NOT EXISTS stores_contact_email_uidx ON public.stores USING btree (contact_email) WHERE (contact_email IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS stores_user_id_uidx ON public.stores USING btree (user_id);
CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON public.support_messages USING btree (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets USING btree (status, last_message_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_store_idx ON public.support_tickets USING btree (store_id);
CREATE INDEX IF NOT EXISTS support_tickets_user_idx ON public.support_tickets USING btree (user_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_suppressed_emails_email ON public.suppressed_emails USING btree (email);
CREATE INDEX IF NOT EXISTS idx_upsell_events_created_at ON public.upsell_events USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_upsell_events_order_id ON public.upsell_events USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_upsell_events_session ON public.upsell_events USING btree (session_id);
CREATE INDEX IF NOT EXISTS idx_upsell_events_stage ON public.upsell_events USING btree (stage);
CREATE INDEX IF NOT EXISTS upsell_events_created_stage_idx ON public.upsell_events USING btree (created_at DESC, stage);
CREATE INDEX IF NOT EXISTS webhook_logs_store_idx ON public.webhook_logs USING btree (store_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 7. Triggers
-- (não há triggers em auth.users chamando funções do public)
-- ---------------------------------------------------------------------
CREATE OR REPLACE TRIGGER set_admin_focus_messages_updated_at BEFORE UPDATE ON public.admin_focus_messages FOR EACH ROW EXECUTE FUNCTION public.set_admin_personal_updated_at();
CREATE OR REPLACE TRIGGER set_admin_goals_updated_at BEFORE UPDATE ON public.admin_goals FOR EACH ROW EXECUTE FUNCTION public.set_admin_personal_updated_at();
CREATE OR REPLACE TRIGGER set_admin_profiles_updated_at BEFORE UPDATE ON public.admin_profiles FOR EACH ROW EXECUTE FUNCTION public.set_admin_personal_updated_at();
CREATE OR REPLACE TRIGGER trigger_update_configurations_updated_at BEFORE UPDATE ON public.configurations FOR EACH ROW EXECUTE FUNCTION public.update_configurations_updated_at();
CREATE OR REPLACE TRIGGER reset_empty_credit_notice BEFORE INSERT OR UPDATE OF balance ON public.credit_wallets FOR EACH ROW EXECUTE FUNCTION public.reset_empty_credit_notice();
CREATE OR REPLACE TRIGGER preserve_refund_cancellation BEFORE UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.preserve_refund_cancellation();
CREATE OR REPLACE TRIGGER refund_request_set_due_dates BEFORE INSERT ON public.refund_requests FOR EACH ROW EXECUTE FUNCTION public.refund_request_set_due_dates();
CREATE OR REPLACE TRIGGER create_store_wallet AFTER INSERT ON public.stores FOR EACH ROW EXECUTE FUNCTION public.create_store_wallet();
CREATE OR REPLACE TRIGGER support_message_touch AFTER INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.support_message_touch();

-- ---------------------------------------------------------------------
-- 8. Row Level Security e policies
-- ---------------------------------------------------------------------
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_focus_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capi_event_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decoy_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_send_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_intakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppressed_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upsell_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.utmify_dispatch ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins read audit logs" ON public.admin_audit_logs
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role));

DROP POLICY IF EXISTS "Admins manage own focus messages" ON public.admin_focus_messages;
CREATE POLICY "Admins manage own focus messages" ON public.admin_focus_messages
  AS PERMISSIVE FOR ALL TO authenticated
  USING (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)))
  WITH CHECK (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Admins manage own goals" ON public.admin_goals;
CREATE POLICY "Admins manage own goals" ON public.admin_goals
  AS PERMISSIVE FOR ALL TO authenticated
  USING (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)))
  WITH CHECK (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Admins manage own profile" ON public.admin_profiles;
CREATE POLICY "Admins manage own profile" ON public.admin_profiles
  AS PERMISSIVE FOR ALL TO authenticated
  USING (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)))
  WITH CHECK (((auth.uid() = user_id) AND private.has_role(auth.uid(), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Admins can read capi logs" ON public.capi_event_logs;
CREATE POLICY "Admins can read capi logs" ON public.capi_event_logs
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "no public read" ON public.capi_event_logs;
CREATE POLICY "no public read" ON public.capi_event_logs
  AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "no public write" ON public.capi_event_logs;
CREATE POLICY "no public write" ON public.capi_event_logs
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Admins manage configurations" ON public.configurations;
CREATE POLICY "Admins manage configurations" ON public.configurations
  AS PERMISSIVE FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "No public configurations access" ON public.configurations;
CREATE POLICY "No public configurations access" ON public.configurations
  AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public configurations delete" ON public.configurations;
CREATE POLICY "No public configurations delete" ON public.configurations
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public configurations update" ON public.configurations;
CREATE POLICY "No public configurations update" ON public.configurations
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public configurations write" ON public.configurations;
CREATE POLICY "No public configurations write" ON public.configurations
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Owner or admin reads purchases" ON public.credit_purchases;
CREATE POLICY "Owner or admin reads purchases" ON public.credit_purchases
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "Owner or admin reads transactions" ON public.credit_transactions;
CREATE POLICY "Owner or admin reads transactions" ON public.credit_transactions
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "Owner or admin reads wallets" ON public.credit_wallets;
CREATE POLICY "Owner or admin reads wallets" ON public.credit_wallets
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "No public decoy deletes" ON public.decoy_visits;
CREATE POLICY "No public decoy deletes" ON public.decoy_visits
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public decoy reads" ON public.decoy_visits;
CREATE POLICY "No public decoy reads" ON public.decoy_visits
  AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public decoy updates" ON public.decoy_visits;
CREATE POLICY "No public decoy updates" ON public.decoy_visits
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "No public decoy writes" ON public.decoy_visits;
CREATE POLICY "No public decoy writes" ON public.decoy_visits
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS email_send_log_service_role_all ON public.email_send_log;
CREATE POLICY email_send_log_service_role_all ON public.email_send_log
  AS PERMISSIVE FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS email_send_state_service_role_all ON public.email_send_state;
CREATE POLICY email_send_state_service_role_all ON public.email_send_state
  AS PERMISSIVE FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS email_unsubscribe_tokens_service_role_all ON public.email_unsubscribe_tokens;
CREATE POLICY email_unsubscribe_tokens_service_role_all ON public.email_unsubscribe_tokens
  AS PERMISSIVE FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins read error logs" ON public.error_logs;
CREATE POLICY "Admins read error logs" ON public.error_logs
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "No public error log deletes" ON public.error_logs;
CREATE POLICY "No public error log deletes" ON public.error_logs
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public error log updates" ON public.error_logs;
CREATE POLICY "No public error log updates" ON public.error_logs
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Public can log client errors" ON public.error_logs;
CREATE POLICY "Public can log client errors" ON public.error_logs
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (((source = 'client'::text) AND (severity = ANY (ARRAY['error'::text, 'warn'::text])) AND (length(message) <= 2000)));

DROP POLICY IF EXISTS "No public funnel deletes" ON public.funnel_events;
CREATE POLICY "No public funnel deletes" ON public.funnel_events
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public funnel reads" ON public.funnel_events;
CREATE POLICY "No public funnel reads" ON public.funnel_events
  AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public funnel updates" ON public.funnel_events;
CREATE POLICY "No public funnel updates" ON public.funnel_events
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Public can log funnel events" ON public.funnel_events;
CREATE POLICY "Public can log funnel events" ON public.funnel_events
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (((step = ANY (ARRAY['site_view'::text, 'offer_view'::text, 'offer_select'::text, 'checkout_view'::text, 'checkout_start'::text, 'address_ok'::text, 'checkout_submit'::text, 'pix_view'::text, 'pix_copy'::text, 'scroll_depth'::text, 'cta_click'::text, 'offer_details'::text, 'form_error'::text, 'order_error'::text, 'postsell_view'::text, 'postsell_accept'::text, 'postsell_decline'::text, 'thankyou_view'::text, 'tracking_view'::text, 'exit'::text])) AND ((length(session_id) >= 4) AND (length(session_id) <= 80)) AND ((visitor_id IS NULL) OR (length(visitor_id) <= 80)) AND ((page IS NULL) OR (length(page) <= 120)) AND ((device IS NULL) OR (length(device) <= 40)) AND ((os IS NULL) OR (length(os) <= 40)) AND ((browser IS NULL) OR (length(browser) <= 40)) AND ((offer_type IS NULL) OR (length(offer_type) <= 60)) AND ((referrer IS NULL) OR (length(referrer) <= 300)) AND ((utm_source IS NULL) OR (length(utm_source) <= 200)) AND ((utm_medium IS NULL) OR (length(utm_medium) <= 200)) AND ((utm_campaign IS NULL) OR (length(utm_campaign) <= 200)) AND ((utm_content IS NULL) OR (length(utm_content) <= 200)) AND ((utm_term IS NULL) OR (length(utm_term) <= 200)) AND ((value_cents IS NULL) OR ((value_cents >= 0) AND (value_cents < 10000000))) AND ((ms_since_start IS NULL) OR ((ms_since_start >= 0) AND (ms_since_start <= 86400000))) AND ((props IS NULL) OR ((jsonb_typeof(props) = 'object'::text) AND (length((props)::text) <= 2000))) AND (created_at >= (now() - '00:10:00'::interval)) AND (created_at <= (now() + '00:10:00'::interval))));

DROP POLICY IF EXISTS "Admins can read all orders" ON public.orders;
CREATE POLICY "Admins can read all orders" ON public.orders
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "No public order deletes" ON public.orders;
CREATE POLICY "No public order deletes" ON public.orders
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public order inserts" ON public.orders;
CREATE POLICY "No public order inserts" ON public.orders
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "No public order reads" ON public.orders;
CREATE POLICY "No public order reads" ON public.orders
  AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public order updates" ON public.orders;
CREATE POLICY "No public order updates" ON public.orders
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Admins read price experiments" ON public.price_experiments;
CREATE POLICY "Admins read price experiments" ON public.price_experiments
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "No public price experiment deletes" ON public.price_experiments;
CREATE POLICY "No public price experiment deletes" ON public.price_experiments
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public price experiment updates" ON public.price_experiments;
CREATE POLICY "No public price experiment updates" ON public.price_experiments
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "No public price experiment writes" ON public.price_experiments;
CREATE POLICY "No public price experiment writes" ON public.price_experiments
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Admins read refund intakes" ON public.refund_intakes;
CREATE POLICY "Admins read refund intakes" ON public.refund_intakes
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (( SELECT public.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role));

DROP POLICY IF EXISTS "Admins read refund requests" ON public.refund_requests;
CREATE POLICY "Admins read refund requests" ON public.refund_requests
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (( SELECT public.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role));

DROP POLICY IF EXISTS "Owner or admin reads stores" ON public.stores;
CREATE POLICY "Owner or admin reads stores" ON public.stores
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "Customer or admin writes messages" ON public.support_messages;
CREATE POLICY "Customer or admin writes messages" ON public.support_messages
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((author_user_id = ( SELECT auth.uid() AS uid)) AND (((author = 'customer'::text) AND ((image_path IS NULL) OR (image_path ~~ ((( SELECT auth.uid() AS uid))::text || '/%'::text))) AND (ticket_id IN ( SELECT t.id
   FROM public.support_tickets t
  WHERE ((t.user_id = ( SELECT auth.uid() AS uid)) AND (t.status <> 'closed'::text))))) OR ((author = 'admin'::text) AND ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)))));

DROP POLICY IF EXISTS "Owner or admin reads messages" ON public.support_messages;
CREATE POLICY "Owner or admin reads messages" ON public.support_messages
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((ticket_id IN ( SELECT t.id
   FROM public.support_tickets t
  WHERE (t.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "Admin updates tickets" ON public.support_tickets;
CREATE POLICY "Admin updates tickets" ON public.support_tickets
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role))
  WITH CHECK (( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role));

DROP POLICY IF EXISTS "Owner or admin reads tickets" ON public.support_tickets;
CREATE POLICY "Owner or admin reads tickets" ON public.support_tickets
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS suppressed_emails_service_role_all ON public.suppressed_emails;
CREATE POLICY suppressed_emails_service_role_all ON public.suppressed_emails
  AS PERMISSIVE FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins read upsell events" ON public.upsell_events;
CREATE POLICY "Admins read upsell events" ON public.upsell_events
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "No public upsell event deletes" ON public.upsell_events;
CREATE POLICY "No public upsell event deletes" ON public.upsell_events
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public upsell event updates" ON public.upsell_events;
CREATE POLICY "No public upsell event updates" ON public.upsell_events
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "Public can log upsell events" ON public.upsell_events;
CREATE POLICY "Public can log upsell events" ON public.upsell_events
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (((length(session_id) >= 6) AND (length(session_id) <= 80) AND ((amount_cents IS NULL) OR ((amount_cents >= 0) AND (amount_cents < 1000000)))));

DROP POLICY IF EXISTS "No public role deletes" ON public.user_roles;
CREATE POLICY "No public role deletes" ON public.user_roles
  AS PERMISSIVE FOR DELETE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "No public role inserts" ON public.user_roles;
CREATE POLICY "No public role inserts" ON public.user_roles
  AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "No public role updates" ON public.user_roles;
CREATE POLICY "No public role updates" ON public.user_roles
  AS PERMISSIVE FOR UPDATE TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "users read own roles" ON public.user_roles;
CREATE POLICY "users read own roles" ON public.user_roles
  AS PERMISSIVE FOR SELECT TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS utmify_dispatch_service_role_all ON public.utmify_dispatch;
CREATE POLICY utmify_dispatch_service_role_all ON public.utmify_dispatch
  AS PERMISSIVE FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Owner or admin reads webhook logs" ON public.webhook_logs;
CREATE POLICY "Owner or admin reads webhook logs" ON public.webhook_logs
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role)));

DROP POLICY IF EXISTS "Support read own or admin" ON storage.objects;
CREATE POLICY "Support read own or admin" ON storage.objects
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (((bucket_id = 'support-attachments'::text) AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role))));

DROP POLICY IF EXISTS "Support upload own folder or admin" ON storage.objects;
CREATE POLICY "Support upload own folder or admin" ON storage.objects
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((bucket_id = 'support-attachments'::text) AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR ( SELECT private.has_role(( SELECT auth.uid() AS uid), 'admin'::public.app_role) AS has_role))));

-- ---------------------------------------------------------------------
-- 9. Privilégios (anon, authenticated, service_role e PUBLIC), como estão hoje
-- ---------------------------------------------------------------------
-- O schema private não concede acesso a anon/authenticated/service_role.
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO PUBLIC;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;

-- Tabelas (o privilégio MAINTAIN do Postgres 17 foi omitido para o arquivo rodar também no Postgres 15/16)
REVOKE ALL ON TABLE public.admin_audit_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_audit_logs TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_audit_logs TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_audit_logs TO service_role;
REVOKE ALL ON TABLE public.admin_focus_messages FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_focus_messages TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_focus_messages TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_focus_messages TO service_role;
REVOKE ALL ON TABLE public.admin_goals FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_goals TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_goals TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_goals TO service_role;
REVOKE ALL ON TABLE public.admin_profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_profiles TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_profiles TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.admin_profiles TO service_role;
REVOKE ALL ON TABLE public.capi_event_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.capi_event_logs TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.capi_event_logs TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.capi_event_logs TO service_role;
REVOKE ALL ON TABLE public.configurations FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.configurations TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.configurations TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.configurations TO service_role;
REVOKE ALL ON TABLE public.credit_purchases FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_purchases TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_purchases TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_purchases TO service_role;
REVOKE ALL ON TABLE public.credit_transactions FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_transactions TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_transactions TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_transactions TO service_role;
REVOKE ALL ON TABLE public.credit_wallets FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_wallets TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_wallets TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.credit_wallets TO service_role;
REVOKE ALL ON TABLE public.decoy_visits FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.decoy_visits TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.decoy_visits TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.decoy_visits TO service_role;
REVOKE ALL ON TABLE public.email_send_log FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_log TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_log TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_log TO service_role;
REVOKE ALL ON TABLE public.email_send_state FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_state TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_state TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_send_state TO service_role;
REVOKE ALL ON TABLE public.email_unsubscribe_tokens FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_unsubscribe_tokens TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_unsubscribe_tokens TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.email_unsubscribe_tokens TO service_role;
REVOKE ALL ON TABLE public.error_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.error_logs TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.error_logs TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.error_logs TO service_role;
REVOKE ALL ON TABLE public.funnel_events FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.funnel_events TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.funnel_events TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.funnel_events TO service_role;
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.orders TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.orders TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.orders TO service_role;
REVOKE ALL ON TABLE public.price_experiments FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.price_experiments TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.price_experiments TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.price_experiments TO service_role;
REVOKE ALL ON TABLE public.refund_intakes FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_intakes TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_intakes TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_intakes TO service_role;
REVOKE ALL ON TABLE public.refund_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_requests TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_requests TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.refund_requests TO service_role;
REVOKE ALL ON TABLE public.stores FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.stores TO anon;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.stores TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.stores TO service_role;
REVOKE ALL ON TABLE public.support_messages FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_messages TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_messages TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_messages TO service_role;
REVOKE ALL ON TABLE public.support_tickets FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_tickets TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_tickets TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.support_tickets TO service_role;
REVOKE ALL ON TABLE public.suppressed_emails FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.suppressed_emails TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.suppressed_emails TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.suppressed_emails TO service_role;
REVOKE ALL ON TABLE public.upsell_events FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.upsell_events TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.upsell_events TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.upsell_events TO service_role;
REVOKE ALL ON TABLE public.user_roles FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.user_roles TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.user_roles TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.user_roles TO service_role;
REVOKE ALL ON TABLE public.utmify_dispatch FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.utmify_dispatch TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.utmify_dispatch TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.utmify_dispatch TO service_role;
REVOKE ALL ON TABLE public.webhook_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.webhook_logs TO anon;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.webhook_logs TO authenticated;
GRANT INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.webhook_logs TO service_role;

-- Colunas
GRANT UPDATE (status) ON TABLE public.support_tickets TO authenticated;
GRANT UPDATE (updated_at) ON TABLE public.support_tickets TO authenticated;

-- Funções (EXECUTE)
-- private.has_role(_user_id uuid, _role public.app_role): privilégios padrão (sem alteração)
REVOKE ALL ON FUNCTION public.admin_adjust_credits(p_store_id uuid, p_amount integer, p_note text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_adjust_credits(p_store_id uuid, p_amount integer, p_note text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_client_fields(p_name text, p_contact_name text, p_email text, p_phone text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_fields(p_name text, p_contact_name text, p_email text, p_phone text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_client_orders(p_store_id uuid, p_status text, p_before timestamp with time zone, p_before_id uuid, p_limit integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_orders(p_store_id uuid, p_status text, p_before timestamp with time zone, p_before_id uuid, p_limit integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_client_summary(p_store_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_summary(p_store_id uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_create_client(p_name text, p_contact_name text, p_email text, p_phone text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_create_client(p_name text, p_contact_name text, p_email text, p_phone text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_daily_trackings(p_days integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_daily_trackings(p_days integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_decoy_stats(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_decoy_stats(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_decoy_timeseries(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_decoy_timeseries(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_funnel_report(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_funnel_report(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_gateway_stats(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_gateway_stats(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_issue_refund(p_order_id uuid, p_reason text, p_admin_id uuid, p_deadline timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_issue_refund(p_order_id uuid, p_reason text, p_admin_id uuid, p_deadline timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_kit_bump_funnel(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_kit_bump_funnel(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.admin_mark_refund_paid(p_request_id uuid, p_reference text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_mark_refund_paid(p_request_id uuid, p_reference text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_overview(p_from date, p_to date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_overview(p_from date, p_to date) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_refund_counts() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_refund_counts() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_refund_hold(p_request_id uuid, p_hold boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_refund_hold(p_request_id uuid, p_hold boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_refunds(p_stage text, p_store_id uuid, p_term text, p_before timestamp with time zone, p_before_id uuid, p_limit integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_refunds(p_stage text, p_store_id uuid, p_term text, p_before timestamp with time zone, p_before_id uuid, p_limit integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_reset_refund_pix_key(p_request_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_refund_pix_key(p_request_id uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_rotate_client_api_key(p_store_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_rotate_client_api_key(p_store_id uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_search_orders(p_term text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_search_orders(p_term text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_set_client_active(p_store_id uuid, p_active boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_client_active(p_store_id uuid, p_active boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_set_credit_mode(p_enabled boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_credit_mode(p_enabled boolean) TO service_role;
REVOKE ALL ON FUNCTION public.admin_store_stats() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_store_stats() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_update_client(p_store_id uuid, p_name text, p_contact_name text, p_email text, p_phone text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_client(p_store_id uuid, p_name text, p_contact_name text, p_email text, p_phone text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_upsell_stage_counts(p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_upsell_stage_counts(p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.approve_refund_intake(p_intake_id uuid, p_admin_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_refund_intake(p_intake_id uuid, p_admin_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.br_is_business_day(p_day date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.br_is_business_day(p_day date) TO service_role;
REVOKE ALL ON FUNCTION public.close_own_support_ticket(p_ticket_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.close_own_support_ticket(p_ticket_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.complete_refund_request(p_request_id uuid, p_reference text, p_admin_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_refund_request(p_request_id uuid, p_reference text, p_admin_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_credit_and_create_order(p_store_id uuid, p jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.create_store_wallet() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_store_wallet() TO service_role;
REVOKE ALL ON FUNCTION public.credit_mode_enabled() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.credit_mode_enabled() TO service_role;
REVOKE ALL ON FUNCTION public.credit_purchase_paid(p_purchase_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.credit_purchase_paid(p_purchase_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.delete_email(queue_name text, message_id bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(queue_name text, message_id bigint) TO service_role;
REVOKE ALL ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.email_queue_dispatch() TO service_role;
REVOKE ALL ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.email_queue_wake() TO service_role;
REVOKE ALL ON FUNCTION public.enqueue_email(queue_name text, payload jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(queue_name text, payload jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.ingest_credit_available(p_store_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ingest_credit_available(p_store_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.issue_absence_refund(p_order_id uuid, p_due_at timestamp with time zone, p_payment_reference timestamp with time zone, p_deadline timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_absence_refund(p_order_id uuid, p_due_at timestamp with time zone, p_payment_reference timestamp with time zone, p_deadline timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.mark_order_delivered(p_order_id uuid, p_admin_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_order_delivered(p_order_id uuid, p_admin_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.move_to_dlq(source_queue text, dlq_name text, message_id bigint, payload jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(source_queue text, dlq_name text, message_id bigint, payload jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.open_support_ticket(p_title text, p_body text, p_image_path text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_support_ticket(p_title text, p_body text, p_image_path text) TO service_role;
REVOKE ALL ON FUNCTION public.preserve_refund_cancellation() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.preserve_refund_cancellation() TO service_role;
REVOKE ALL ON FUNCTION public.purge_unpaid_order_pii(older_than_hours integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.purge_unpaid_order_pii(older_than_hours integer) TO service_role;
REVOKE ALL ON FUNCTION public.read_email_batch(queue_name text, batch_size integer, vt integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(queue_name text, batch_size integer, vt integer) TO service_role;
REVOKE ALL ON FUNCTION public.refund_business_day_end(p_from timestamp with time zone, p_days integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.refund_business_day_end(p_from timestamp with time zone, p_days integer) TO service_role;
REVOKE ALL ON FUNCTION public.refund_request_set_due_dates() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.refund_request_set_due_dates() TO service_role;
REVOKE ALL ON FUNCTION public.refund_stage(r public.refund_requests) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.refund_stage(r public.refund_requests) TO service_role;
REVOKE ALL ON FUNCTION public.remove_test_order(p_store_id uuid, p_order_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_test_order(p_store_id uuid, p_order_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.request_refund_review(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_refund_review(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.reset_empty_credit_notice() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reset_empty_credit_notice() TO service_role;
REVOKE ALL ON FUNCTION public.rotate_store_api_key() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rotate_store_api_key() TO service_role;
REVOKE ALL ON FUNCTION public.set_admin_personal_updated_at() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_admin_personal_updated_at() TO PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.settle_due_refunds() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.settle_due_refunds() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.store_order_stats() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_order_stats() TO service_role;
REVOKE ALL ON FUNCTION public.store_order_summary() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_order_summary() TO service_role;
REVOKE ALL ON FUNCTION public.store_orders(p_limit integer, p_before timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_orders(p_limit integer, p_before timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.submit_refund_before_absence_return(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone, p_absence_refund_at timestamp with time zone, p_payment_reference timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_refund_before_absence_return(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone, p_absence_refund_at timestamp with time zone, p_payment_reference timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.submit_refund_pix_key(p_order_id uuid, p_cpf text, p_type text, p_key text, p_deadline timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_refund_pix_key(p_order_id uuid, p_cpf text, p_type text, p_key text, p_deadline timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.submit_refund_request(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_refund_request(p_order_id uuid, p_type text, p_reason text, p_details text, p_terms text, p_deadline timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.support_message_touch() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.support_message_touch() TO service_role;
REVOKE ALL ON FUNCTION public.update_configurations_updated_at() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_configurations_updated_at() TO PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 10. Storage: bucket
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support-attachments', 'support-attachments', false, 5242880, ARRAY['image/*']::text[])
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- Tempo real: tabelas publicadas para atualização ao vivo
-- ---------------------------------------------------------------------
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'support_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'support_tickets') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 11. Tarefas agendadas (pg_cron)
-- Antes de rodar, troque __SERVICE_ROLE_KEY__ pela chave service_role do Supabase novo
-- (nunca grave a chave neste arquivo versionado). As funções também aceitam o valor
-- do segredo LOVABLE_CRON_SECRET, se ele for configurado no novo ambiente.
-- cron.schedule com o mesmo nome substitui a tarefa existente.
-- ---------------------------------------------------------------------
SELECT cron.schedule('settle-due-refunds', '34 3 * * *', $cron$SELECT public.settle_due_refunds();$cron$);

SELECT cron.schedule('tracking-transit-notices', '7 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://api.conxrastreiosbrasil.com/functions/v1/tracking-status-update',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer __SERVICE_ROLE_KEY__'),
    body := '{}'::jsonb
  );
$cron$);

SELECT cron.schedule('delivery-absence-and-refund-notices', '37 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://api.conxrastreiosbrasil.com/functions/v1/delivery-simulation-cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer __SERVICE_ROLE_KEY__'),
    body := '{}'::jsonb
  );
$cron$);

RESET check_function_bodies;
RESET client_min_messages;
