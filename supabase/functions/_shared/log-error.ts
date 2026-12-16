// Telemetria de erros server-side gravada em public.error_logs.
// Usada pelas edge functions com service role. Nunca lança: se a telemetria
// falhar, o fluxo de pagamento continua normalmente.
type SBLike = {
  from: (table: string) => {
    insert: (rows: unknown) => Promise<{ error: unknown }> | PromiseLike<{ error: unknown }>;
  };
};

export interface ServerErrorLog {
  source: string;
  scope: string;
  message: string;
  severity?: "error" | "warn" | "info";
  details?: unknown;
  order_id?: string | null;
  gateway?: string | null;
}

export async function logServerError(supabase: SBLike, entry: ServerErrorLog): Promise<void> {
  try {
    await supabase.from("error_logs").insert([{
      source: entry.source,
      scope: entry.scope,
      severity: entry.severity ?? "error",
      message: String(entry.message ?? "erro desconhecido").slice(0, 2000),
      details: entry.details === undefined ? null : JSON.parse(JSON.stringify(entry.details)),
      order_id: entry.order_id ?? null,
      gateway: entry.gateway ?? null,
    }]);
  } catch (_e) {
    // silencioso por design
  }
}
