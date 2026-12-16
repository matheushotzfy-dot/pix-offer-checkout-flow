export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          id?: string
        }
        Relationships: []
      }
      admin_focus_messages: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          is_active: boolean
          is_featured: boolean
          message: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_featured?: boolean
          message: string
          position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_featured?: boolean
          message?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_goals: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_primary: boolean
          metric: string
          period: string
          position: number
          target_value: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          metric: string
          period: string
          position?: number
          target_value: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          metric?: string
          period?: string
          position?: number
          target_value?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_profiles: {
        Row: {
          celebrations_enabled: boolean
          created_at: string
          display_name: string
          focus_mode_enabled: boolean
          goal_sound_enabled: boolean
          id: string
          personal_title: string
          sale_sound_enabled: boolean
          sound_enabled: boolean
          sound_volume: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          celebrations_enabled?: boolean
          created_at?: string
          display_name?: string
          focus_mode_enabled?: boolean
          goal_sound_enabled?: boolean
          id?: string
          personal_title?: string
          sale_sound_enabled?: boolean
          sound_enabled?: boolean
          sound_volume?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          celebrations_enabled?: boolean
          created_at?: string
          display_name?: string
          focus_mode_enabled?: boolean
          goal_sound_enabled?: boolean
          id?: string
          personal_title?: string
          sale_sound_enabled?: boolean
          sound_enabled?: boolean
          sound_volume?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      capi_event_logs: {
        Row: {
          attempt_status: string
          created_at: string
          error_message: string | null
          event_id: string
          event_name: string
          http_status: number | null
          id: string
          order_id: string | null
          response_body: Json | null
          source: string
        }
        ComputedFields: never
        Insert: {
          attempt_status: string
          created_at?: string
          error_message?: string | null
          event_id: string
          event_name: string
          http_status?: number | null
          id?: string
          order_id?: string | null
          response_body?: Json | null
          source: string
        }
        Update: {
          attempt_status?: string
          created_at?: string
          error_message?: string | null
          event_id?: string
          event_name?: string
          http_status?: number | null
          id?: string
          order_id?: string | null
          response_body?: Json | null
          source?: string
        }
        Relationships: []
      }
      configurations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      credit_purchases: {
        Row: {
          amount_cents: number
          created_at: string
          credits: number
          id: string
          package_key: string
          pix_code: string | null
          pix_qr_image: string | null
          provider_order_id: string | null
          status: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          credits: number
          id?: string
          package_key: string
          pix_code?: string | null
          pix_qr_image?: string | null
          provider_order_id?: string | null
          status?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          credits?: number
          id?: string
          package_key?: string
          pix_code?: string | null
          pix_qr_image?: string | null
          provider_order_id?: string | null
          status?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_purchases_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          note: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          store_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_wallets: {
        Row: {
          balance: number
          created_at: string
          empty_notice_recorded: boolean
          id: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          empty_notice_recorded?: boolean
          id?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          empty_notice_recorded?: boolean
          id?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_wallets_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      decoy_visits: {
        Row: {
          client_ip: string | null
          created_at: string
          device: string
          event: string
          host: string | null
          id: string
          path: string | null
          referrer: string | null
          screen_w: number | null
          session_id: string
          user_agent: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          client_ip?: string | null
          created_at?: string
          device: string
          event: string
          host?: string | null
          id?: string
          path?: string | null
          referrer?: string | null
          screen_w?: number | null
          session_id: string
          user_agent?: string | null
          utm_source?: string | null
        }
        Update: {
          client_ip?: string | null
          created_at?: string
          device?: string
          event?: string
          host?: string | null
          id?: string
          path?: string | null
          referrer?: string | null
          screen_w?: number | null
          session_id?: string
          user_agent?: string | null
          utm_source?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      error_logs: {
        Row: {
          created_at: string
          details: Json | null
          gateway: string | null
          id: string
          message: string
          order_id: string | null
          route: string | null
          scope: string
          severity: string
          source: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: Json | null
          gateway?: string | null
          id?: string
          message: string
          order_id?: string | null
          route?: string | null
          scope: string
          severity?: string
          source: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          details?: Json | null
          gateway?: string | null
          id?: string
          message?: string
          order_id?: string | null
          route?: string | null
          scope?: string
          severity?: string
          source?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      funnel_events: {
        Row: {
          browser: string | null
          created_at: string
          device: string | null
          id: string
          ms_since_start: number | null
          offer_type: string | null
          order_id: string | null
          os: string | null
          page: string | null
          props: Json | null
          referrer: string | null
          session_id: string
          step: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          value_cents: number | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          created_at?: string
          device?: string | null
          id?: string
          ms_since_start?: number | null
          offer_type?: string | null
          order_id?: string | null
          os?: string | null
          page?: string | null
          props?: Json | null
          referrer?: string | null
          session_id: string
          step: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          value_cents?: number | null
          visitor_id?: string | null
        }
        Update: {
          browser?: string | null
          created_at?: string
          device?: string | null
          id?: string
          ms_since_start?: number | null
          offer_type?: string | null
          order_id?: string | null
          os?: string | null
          page?: string | null
          props?: Json | null
          referrer?: string | null
          session_id?: string
          step?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          value_cents?: number | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      orders: {
        Row: {
          access_token: string
          address_city: string
          address_complement: string | null
          address_neighborhood: string
          address_number: string
          address_state: string
          address_street: string
          amount_cents: number
          billing_mode: string
          brush_cents: number
          brush_mode: string
          brush_units: number
          cep: string
          client_ip: string | null
          colors: string[] | null
          confirmation_email_sent_at: string | null
          created_at: string
          customer_cpf: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivered_by: string | null
          delivery_arrival_email_sent_at: string | null
          delivery_failed_email_sent_at: string | null
          delivery_refund_email_sent_at: string | null
          delivery_second_failed_email_sent_at: string | null
          external_reference: string | null
          fbc: string | null
          fbp: string | null
          gateway: string | null
          id: string
          idempotency_key: string | null
          is_test: boolean
          items: Json | null
          offer_type: string
          parent_order_id: string | null
          pii_purged_at: string | null
          pix_code: string | null
          pix_email_claim_at: string | null
          pix_generated_at: string | null
          pix_generated_email_sent_at: string | null
          pix_lastcall_email_sent_at: string | null
          pix_lock_at: string | null
          pix_qr_image: string | null
          pix_recovery_email_sent_at: string | null
          postsell_kit: boolean
          postsell_spray: boolean
          provider_order_id: string | null
          purchase_event_sent_at: string | null
          quantity: number
          request_payload: Json | null
          sck: string | null
          shipping_method: string | null
          source_url: string | null
          src: string | null
          status: string
          status_broadcast_claim_at: string | null
          status_broadcast_sent_at: string | null
          store_id: string | null
          tracking_email_claim_at: string | null
          tracking_status_email_key: string | null
          tracking_status_email_sent_at: string | null
          updated_at: string
          upsell_bottle: boolean
          upsell_clarinha: boolean
          upsell_kit: boolean
          upsell_kit_flash: boolean
          upsell_kit5: boolean
          upsell_kit5_flash: boolean
          upsell_spray: boolean
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          utmify_purchase_sent_at: string | null
          utmify_waiting_sent_at: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          address_city: string
          address_complement?: string | null
          address_neighborhood: string
          address_number: string
          address_state: string
          address_street: string
          amount_cents: number
          billing_mode?: string
          brush_cents?: number
          brush_mode?: string
          brush_units?: number
          cep: string
          client_ip?: string | null
          colors?: string[] | null
          confirmation_email_sent_at?: string | null
          created_at?: string
          customer_cpf: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_arrival_email_sent_at?: string | null
          delivery_failed_email_sent_at?: string | null
          delivery_refund_email_sent_at?: string | null
          delivery_second_failed_email_sent_at?: string | null
          external_reference?: string | null
          fbc?: string | null
          fbp?: string | null
          gateway?: string | null
          id?: string
          idempotency_key?: string | null
          is_test?: boolean
          items?: Json | null
          offer_type: string
          parent_order_id?: string | null
          pii_purged_at?: string | null
          pix_code?: string | null
          pix_email_claim_at?: string | null
          pix_generated_at?: string | null
          pix_generated_email_sent_at?: string | null
          pix_lastcall_email_sent_at?: string | null
          pix_lock_at?: string | null
          pix_qr_image?: string | null
          pix_recovery_email_sent_at?: string | null
          postsell_kit?: boolean
          postsell_spray?: boolean
          provider_order_id?: string | null
          purchase_event_sent_at?: string | null
          quantity: number
          request_payload?: Json | null
          sck?: string | null
          shipping_method?: string | null
          source_url?: string | null
          src?: string | null
          status?: string
          status_broadcast_claim_at?: string | null
          status_broadcast_sent_at?: string | null
          store_id?: string | null
          tracking_email_claim_at?: string | null
          tracking_status_email_key?: string | null
          tracking_status_email_sent_at?: string | null
          updated_at?: string
          upsell_bottle?: boolean
          upsell_clarinha?: boolean
          upsell_kit?: boolean
          upsell_kit_flash?: boolean
          upsell_kit5?: boolean
          upsell_kit5_flash?: boolean
          upsell_spray?: boolean
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          utmify_purchase_sent_at?: string | null
          utmify_waiting_sent_at?: string | null
          visitor_id?: string | null
        }
        Update: {
          access_token?: string
          address_city?: string
          address_complement?: string | null
          address_neighborhood?: string
          address_number?: string
          address_state?: string
          address_street?: string
          amount_cents?: number
          billing_mode?: string
          brush_cents?: number
          brush_mode?: string
          brush_units?: number
          cep?: string
          client_ip?: string | null
          colors?: string[] | null
          confirmation_email_sent_at?: string | null
          created_at?: string
          customer_cpf?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_arrival_email_sent_at?: string | null
          delivery_failed_email_sent_at?: string | null
          delivery_refund_email_sent_at?: string | null
          delivery_second_failed_email_sent_at?: string | null
          external_reference?: string | null
          fbc?: string | null
          fbp?: string | null
          gateway?: string | null
          id?: string
          idempotency_key?: string | null
          is_test?: boolean
          items?: Json | null
          offer_type?: string
          parent_order_id?: string | null
          pii_purged_at?: string | null
          pix_code?: string | null
          pix_email_claim_at?: string | null
          pix_generated_at?: string | null
          pix_generated_email_sent_at?: string | null
          pix_lastcall_email_sent_at?: string | null
          pix_lock_at?: string | null
          pix_qr_image?: string | null
          pix_recovery_email_sent_at?: string | null
          postsell_kit?: boolean
          postsell_spray?: boolean
          provider_order_id?: string | null
          purchase_event_sent_at?: string | null
          quantity?: number
          request_payload?: Json | null
          sck?: string | null
          shipping_method?: string | null
          source_url?: string | null
          src?: string | null
          status?: string
          status_broadcast_claim_at?: string | null
          status_broadcast_sent_at?: string | null
          store_id?: string | null
          tracking_email_claim_at?: string | null
          tracking_status_email_key?: string | null
          tracking_status_email_sent_at?: string | null
          updated_at?: string
          upsell_bottle?: boolean
          upsell_clarinha?: boolean
          upsell_kit?: boolean
          upsell_kit_flash?: boolean
          upsell_kit5?: boolean
          upsell_kit5_flash?: boolean
          upsell_spray?: boolean
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          utmify_purchase_sent_at?: string | null
          utmify_waiting_sent_at?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      price_experiments: {
        Row: {
          baseline: NonNullable<Json>
          changed_at: string
          created_at: string
          id: string
          label: string
          new_prices: NonNullable<Json>
          notes: string | null
          old_prices: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          baseline: NonNullable<Json>
          changed_at?: string
          created_at?: string
          id?: string
          label: string
          new_prices: NonNullable<Json>
          notes?: string | null
          old_prices: NonNullable<Json>
        }
        Update: {
          baseline?: NonNullable<Json>
          changed_at?: string
          created_at?: string
          id?: string
          label?: string
          new_prices?: NonNullable<Json>
          notes?: string | null
          old_prices?: NonNullable<Json>
        }
        Relationships: []
      }
      refund_intakes: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          deadline_at: string
          details: string
          id: string
          order_id: string
          previous_status: string
          reason: string
          refund_request_id: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          deadline_at: string
          details: string
          id?: string
          order_id: string
          previous_status: string
          reason: string
          refund_request_id?: string | null
          request_type: string
          status?: string
          terms_accepted_at?: string
          terms_version: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          deadline_at?: string
          details?: string
          id?: string
          order_id?: string
          previous_status?: string
          reason?: string
          refund_request_id?: string | null
          request_type?: string
          status?: string
          terms_accepted_at?: string
          terms_version?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_intakes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_intakes_refund_request_id_fkey"
            columns: ["refund_request_id"]
            isOneToOne: false
            referencedRelation: "refund_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_requests: {
        Row: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
          refund_stage: string | null
        }
        ComputedFields: "refund_stage"
        Insert: {
          auto_complete_at?: string | null
          auto_complete_hold?: boolean
          completed_at?: string | null
          completed_auto?: boolean
          completed_by?: string | null
          created_at?: string
          deadline_at: string
          details: string
          email_sent_at?: string | null
          first_attempt_due_at?: string | null
          id?: string
          order_id: string
          pix_key?: string | null
          pix_key_submitted_at?: string | null
          pix_key_type?: string | null
          previous_status?: string
          reason: string
          refund_reference?: string | null
          request_type: string
          status?: string
          terms_accepted_at?: string
          terms_version: string
          updated_at?: string
        }
        Update: {
          auto_complete_at?: string | null
          auto_complete_hold?: boolean
          completed_at?: string | null
          completed_auto?: boolean
          completed_by?: string | null
          created_at?: string
          deadline_at?: string
          details?: string
          email_sent_at?: string | null
          first_attempt_due_at?: string | null
          id?: string
          order_id?: string
          pix_key?: string | null
          pix_key_submitted_at?: string | null
          pix_key_type?: string | null
          previous_status?: string
          reason?: string
          refund_reference?: string | null
          request_type?: string
          status?: string
          terms_accepted_at?: string
          terms_version?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          api_key: string
          contact_email: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          name: string
          phone: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          api_key?: string
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          author: string
          author_user_id: string | null
          body: string
          created_at: string
          id: string
          image_path: string | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author: string
          author_user_id?: string | null
          body: string
          created_at?: string
          id?: string
          image_path?: string | null
          ticket_id: string
        }
        Update: {
          author?: string
          author_user_id?: string | null
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          status: string
          store_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          store_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          store_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      upsell_events: {
        Row: {
          amount_cents: number | null
          clarinha_active: boolean | null
          created_at: string
          id: string
          offer_type: string | null
          order_id: string | null
          session_id: string
          source_url: string | null
          stage: string
          upsell_active: boolean
          user_agent: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          clarinha_active?: boolean | null
          created_at?: string
          id?: string
          offer_type?: string | null
          order_id?: string | null
          session_id: string
          source_url?: string | null
          stage: string
          upsell_active?: boolean
          user_agent?: string | null
          utm_source?: string | null
        }
        Update: {
          amount_cents?: number | null
          clarinha_active?: boolean | null
          created_at?: string
          id?: string
          offer_type?: string | null
          order_id?: string | null
          session_id?: string
          source_url?: string | null
          stage?: string
          upsell_active?: boolean
          user_agent?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "upsell_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      utmify_dispatch: {
        Row: {
          created_at: string
          key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
        }
        Update: {
          created_at?: string
          key?: string
        }
        Relationships: []
      }
      webhook_logs: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          payload: Json | null
          status: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          payload?: Json | null
          status: string
          store_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          payload?: Json | null
          status?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_adjust_credits: {
        Args: { p_amount: number; p_note: string; p_store_id: string }
        Returns: number
      }
      admin_client_fields: {
        Args: {
          p_contact_name: string
          p_email: string
          p_name: string
          p_phone: string
        }
        Returns: Json
      }
      admin_client_orders: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_limit?: number
          p_status?: string
          p_store_id?: string
        }
        Returns: {
          address_city: string
          address_state: string
          amount_cents: number
          created_at: string
          customer_name: string
          delivered_at: string
          external_reference: string
          id: string
          items: Json
          quantity: number
          refund_status: string
          status: string
          store_id: string
          tracking_code: string
        }[]
      }
      admin_client_summary: { Args: { p_store_id: string }; Returns: Json }
      admin_create_client: {
        Args: {
          p_contact_name: string
          p_email: string
          p_name: string
          p_phone?: string
        }
        Returns: Json
      }
      admin_daily_trackings: {
        Args: { p_days?: number }
        Returns: {
          credit_orders: number
          day: string
          external_orders: number
        }[]
      }
      admin_decoy_stats: {
        Args: { p_from: string; p_to: string }
        Returns: {
          converted_sessions: number
          device: string
          event: string
          revenue_cents: number
          sessions: number
          visits: number
        }[]
      }
      admin_decoy_timeseries: {
        Args: { p_from: string; p_to: string }
        Returns: {
          day: string
          decoy_hit: number
          redirected: number
          stayed: number
        }[]
      }
      admin_funnel_report: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      admin_gateway_stats: {
        Args: { p_from: string; p_to: string }
        Returns: {
          failed: number
          first_order_at: string
          gateway: string
          last_order_at: string
          paid: number
          pending: number
          pix_generated: number
          revenue_cents: number
        }[]
      }
      admin_issue_refund: {
        Args: {
          p_admin_id: string
          p_deadline: string
          p_order_id: string
          p_reason: string
        }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_kit_bump_funnel: {
        Args: { p_from: string; p_to: string }
        Returns: {
          abandon_total: number
          abandon_with_kit: number
          abandon_without_kit: number
          data_sessions: number
          kit_added: number
          kit_removed: number
          kit_seen: number
          submit_total: number
          submit_with_kit: number
          submit_without_kit: number
        }[]
      }
      admin_mark_refund_paid: {
        Args: { p_reference?: string; p_request_id: string }
        Returns: boolean
      }
      admin_overview: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_refund_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempt_failed: number
          awaiting_payment: number
          due_today: number
          key_received: number
          paid: number
        }[]
      }
      admin_refund_hold: {
        Args: { p_hold: boolean; p_request_id: string }
        Returns: boolean
      }
      admin_refunds: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_limit?: number
          p_stage?: string
          p_store_id?: string
          p_term?: string
        }
        Returns: {
          amount_cents: number
          auto_complete_at: string
          auto_complete_hold: boolean
          completed_at: string
          completed_auto: boolean
          created_at: string
          customer_cpf: string
          customer_name: string
          deadline_at: string
          delivered_at: string
          details: string
          first_attempt_due_at: string
          id: string
          order_id: string
          pix_key: string
          pix_key_submitted_at: string
          pix_key_type: string
          refund_reference: string
          stage: string
          store_id: string
          tracking_code: string
        }[]
      }
      admin_reset_refund_pix_key: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      admin_rotate_client_api_key: {
        Args: { p_store_id: string }
        Returns: string
      }
      admin_search_orders: {
        Args: { p_term: string }
        Returns: {
          address_city: string
          address_state: string
          amount_cents: number
          created_at: string
          customer_name: string
          delivered_at: string
          id: string
          items: Json
          status: string
          store_id: string
        }[]
      }
      admin_set_client_active: {
        Args: { p_active: boolean; p_store_id: string }
        Returns: boolean
      }
      admin_set_credit_mode: { Args: { p_enabled: boolean }; Returns: boolean }
      admin_store_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancelled: number
          credit_orders: number
          delivered: number
          external_orders: number
          last_30_days: number
          last_7_days: number
          last_order_at: string
          store_id: string
          today: number
          total: number
        }[]
      }
      admin_update_client: {
        Args: {
          p_contact_name: string
          p_email: string
          p_name: string
          p_phone?: string
          p_store_id: string
        }
        Returns: boolean
      }
      admin_upsell_stage_counts: {
        Args: { p_from: string; p_to: string }
        Returns: {
          sessions: number
          stage: string
        }[]
      }
      approve_refund_intake: {
        Args: { p_admin_id: string; p_intake_id: string }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      br_is_business_day: { Args: { p_day: string }; Returns: boolean }
      close_own_support_ticket: {
        Args: { p_ticket_id: string }
        Returns: boolean
      }
      complete_refund_request: {
        Args: { p_admin_id: string; p_reference: string; p_request_id: string }
        Returns: undefined
      }
      consume_credit_and_create_order: {
        Args: { p: Json; p_store_id: string }
        Returns: Json
      }
      credit_mode_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      credit_purchase_paid: {
        Args: { p_purchase_id: string }
        Returns: boolean
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ingest_credit_available: {
        Args: { p_store_id: string }
        Returns: boolean
      }
      issue_absence_refund: {
        Args: {
          p_deadline: string
          p_due_at: string
          p_order_id: string
          p_payment_reference: string
        }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_order_delivered: {
        Args: { p_admin_id: string; p_order_id: string }
        Returns: string
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      open_support_ticket: {
        Args: { p_body: string; p_image_path?: string; p_title: string }
        Returns: string
      }
      purge_unpaid_order_pii: {
        Args: { older_than_hours?: number }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      refund_business_day_end: {
        Args: { p_days: number; p_from: string }
        Returns: string
      }
      refund_stage: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["refund_requests"]["Row"],
            Database["public"]["Tables"]["refund_requests"]["ComputedFields"]
          >
        }
        Returns: string
      }
      remove_test_order: {
        Args: { p_order_id: string; p_store_id: string }
        Returns: number
      }
      request_refund_review: {
        Args: {
          p_deadline: string
          p_details: string
          p_order_id: string
          p_reason: string
          p_terms: string
          p_type: string
        }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          deadline_at: string
          details: string
          id: string
          order_id: string
          previous_status: string
          reason: string
          refund_request_id: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_intakes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rotate_store_api_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      settle_due_refunds: { Args: Record<PropertyKey, never>; Returns: number }
      store_order_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancelled: number
          delivered: number
          last_30_days: number
          total: number
        }[]
      }
      store_order_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancelled: number
          delivered: number
          last_30_days: number
          last_7_days: number
          today: number
          total: number
        }[]
      }
      store_orders: {
        Args: { p_before?: string; p_limit?: number }
        Returns: {
          address_city: string
          address_state: string
          amount_cents: number
          created_at: string
          customer_name: string
          delivered_at: string
          external_reference: string
          id: string
          items: Json
          quantity: number
          status: string
          tracking_code: string
        }[]
      }
      submit_refund_before_absence_return: {
        Args: {
          p_absence_refund_at: string
          p_deadline: string
          p_details: string
          p_order_id: string
          p_payment_reference: string
          p_reason: string
          p_terms: string
          p_type: string
        }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_refund_pix_key: {
        Args: {
          p_cpf: string
          p_deadline: string
          p_key: string
          p_order_id: string
          p_type: string
        }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_refund_request: {
        Args: {
          p_deadline: string
          p_details: string
          p_order_id: string
          p_reason: string
          p_terms: string
          p_type: string
        }
        Returns: {
          auto_complete_at: string | null
          auto_complete_hold: boolean
          completed_at: string | null
          completed_auto: boolean
          completed_by: string | null
          created_at: string
          deadline_at: string
          details: string
          email_sent_at: string | null
          first_attempt_due_at: string | null
          id: string
          order_id: string
          pix_key: string | null
          pix_key_submitted_at: string | null
          pix_key_type: string | null
          previous_status: string
          reason: string
          refund_reference: string | null
          request_type: string
          status: string
          terms_accepted_at: string
          terms_version: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "refund_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
