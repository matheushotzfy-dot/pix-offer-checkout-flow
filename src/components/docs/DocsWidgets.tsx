import { useState } from "react";
import { useCreditMode } from "@/hooks/useCreditMode";
import { Check, Copy, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ENDPOINT, PAYLOAD } from "./docsData";
import { resolveWebhookInput } from "@/lib/serviceUrls";

export function CopyButton({ value }: { value: string }) {
  const [ok, setOk] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" aria-label={failed ? "Cópia indisponível; selecione o texto" : "Copiar"} onClick={async () => { try { await navigator.clipboard.writeText(value); setFailed(false); setOk(true); setTimeout(() => setOk(false), 1500); } catch { setOk(false); setFailed(true); } }}
      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-3 py-1 text-[11px] font-semibold text-muted-foreground hover:text-primary">
      {ok ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {failed ? "Selecione o texto" : ok ? "Copiado" : "Copiar"}
    </Button>
  );
}

export function Code({ title, code }: { title: string; code: string }) {
  return (
    <div className="overflow-hidden docs-code rounded-lg border border-border bg-muted/60">
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <span className="text-[11px] font-semibold text-muted-foreground">{title}</span>
        <CopyButton value={code} />
      </div>
      <pre className="overflow-x-auto p-5 text-xs leading-loose text-foreground"><code>{code}</code></pre>
    </div>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4 docs-section">
      <h2 className="font-pro text-xl font-medium text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function LiveTest() {
  const { enabled: credit } = useCreditMode();
  const [key, setKey] = useState("");
  const [body, setBody] = useState(PAYLOAD);
  const [loading, setLoading] = useState(false);
  const [out, setOut] = useState<{ status: number; text: string } | null>(null);

  const send = async () => {
    if (loading || !key.trim()) return;
    setLoading(true); setOut(null);
    try {
      JSON.parse(body);
      const url = resolveWebhookInput(key);
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(30000) });
      const responseText = await res.text();
      let text = responseText || "Resposta sem conteúdo.";
      try { text = JSON.stringify(JSON.parse(responseText), null, 2); } catch { /* Preserve non-JSON server errors for diagnosis. */ }
      setOut({ status: res.status, text });
    } catch (e) {
      setOut({ status: 0, text: e instanceof SyntaxError ? "JSON inválido no corpo." : e instanceof DOMException && e.name === "TimeoutError" ? "A requisição demorou demais. Repita com a mesma referência do pedido." : e instanceof Error && !(e instanceof TypeError) ? e.message : "Falha de rede. Verifique sua conexão e repita com a mesma referência do pedido." });
    } finally { setLoading(false); }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Envia uma requisição real. Se der certo, cria um rastreio de verdade{credit ? <> e <strong className="text-foreground">consome 1 crédito</strong></> : null}. Substitua foto e destinatário; endereços .invalid não recebem e-mails. Mantenha a mesma client_reference_id ao repetir o mesmo pedido.</p>
      <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Cole seu link completo (Painel → Webhook)" aria-label="Link do webhook"
        className="w-full rounded-lg border border-input bg-background px-4 py-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} aria-label="Corpo JSON" spellCheck={false}
        className="w-full rounded-lg border border-input bg-background p-4 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <Button onClick={send} disabled={!key.trim() || loading} className="rounded-md">
        {loading ? <Loader2 className="animate-spin" /> : <Play />} Enviar requisição
      </Button>
      {out && (
        <div role="status" aria-live="polite" className={cn("rounded-lg border p-4", out.status >= 200 && out.status < 300 ? "border-primary/40 bg-primary/5" : "border-destructive/40 bg-destructive/5")}>
          <p className="mb-2 text-xs font-bold text-foreground">Status {out.status || "—"}</p>
          <pre className="overflow-x-auto text-xs text-foreground">{out.text}</pre>
        </div>
      )}
    </div>
  );
}

