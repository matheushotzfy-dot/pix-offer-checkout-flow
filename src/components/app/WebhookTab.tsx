import { DOCS_URL } from "@/lib/docsHost";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { Copy, Check, RefreshCw, Eye, EyeOff, CheckCircle2, XCircle, FileText, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { Store } from "@/pages/Dashboard";
import { ENDPOINT } from "@/components/docs/docsData";

interface LogRow {
  id: string;
  status: "success" | "error";
  error_message: string | null;
  payload: unknown;
  created_at: string;
}

interface TestResult {
  ok: boolean;
  error?: string;
  tracking_code?: string;
  duplicate_blocked?: boolean;
  refunded?: boolean;
}

const WebhookTab = ({ store }: { store: Store }) => {
  const { toast } = useToast();
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState<"key" | "url" | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logsError, setLogsError] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [apiKey, setApiKey] = useState(store.api_key);
  const webhookUrl = `${ENDPOINT}?key=${encodeURIComponent(apiKey)}`;
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  const [openLog, setOpenLog] = useState<string | null>(null);

  const runTest = async () => {
    if (testing) return;
    setTesting(true);
    setTest(null);
    try {
      const { data, error } = await supabase.functions.invoke<TestResult>("test-webhook", { body: {}, signal: AbortSignal.timeout(45000) });
      if (error) {
        let message = "Não foi possível falar com o servidor. Tente de novo.";
        if (error instanceof FunctionsHttpError) {
          const details = await error.context.json().catch(() => null);
          if (typeof details?.error === "string") message = details.error;
        }
        setTest({ ok: false, error: message });
      } else setTest(data ?? { ok: false, error: "Resposta indisponível. Tente novamente." });
    } catch {
      setTest({ ok: false, error: "O teste demorou demais. Confira as requisições e tente novamente." });
    } finally {
      setTesting(false);
      void loadLogs();
    }
  };

  const loadLogs = async () => {
    setLoadingLogs(true);
    setLogsError(false);
    const { data, error } = await supabase
      .from("webhook_logs")
      .select("id, status, error_message, payload, created_at")
      .eq("store_id", store.id)
      .order("created_at", { ascending: false })
      .limit(20);
    setLogs((data ?? []) as LogRow[]);
    setLogsError(Boolean(error));
    setLoadingLogs(false);
  };

  useEffect(() => { void loadLogs(); }, [store.id]);

  // Sempre lê a chave atual do banco (a chave pode ter sido trocada nesta sessão).
  useEffect(() => {
    let active = true;
    void supabase.from("stores").select("api_key").eq("id", store.id).maybeSingle()
      .then(({ data }) => { if (active && data?.api_key) setApiKey(data.api_key); });
    return () => { active = false; };
  }, [store.id]);

  const copy = async (text: string, which: "key" | "url") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast({ title: "Não foi possível copiar", description: "Copie manualmente.", variant: "destructive" });
      return;
    }
    setCopied(which);
    setTimeout(() => setCopied(null), 1500);
  };

  const regenerate = async () => {
    if (regenerating) return;
    if (!window.confirm("Gerar um novo link? O link atual para de funcionar imediatamente e você precisará colar o novo no gateway.")) return;
    setRegenerating(true);
    const newKey = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const { error } = await supabase
      .from("stores")
      .update({ api_key: newKey })
      .eq("id", store.id);
    setRegenerating(false);
    if (error) {
      toast({ title: "Não foi possível gerar novo link", variant: "destructive" });
      return;
    }
    setApiKey(newKey);
    toast({ title: "Novo link gerado", description: "Cole o novo link no seu gateway." });
  };

  return (
    <div className="space-y-5">
      {/* Credenciais */}
      <div className="operation-section space-y-5">
        <div>
          <h2 className="font-display font-bold text-base text-ink">Seu link de webhook</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Copie e cole no campo de webhook do seu gateway. É só isso — a identificação da sua loja já vai dentro do link.
          </p>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 bg-surface-warm rounded-md px-3 py-2.5 font-mono text-xs text-ink break-all">
              {showKey ? webhookUrl : `${ENDPOINT}?key=${"•".repeat(16)}`}
            </code>
            <Button variant="outline" size="icon"
              onClick={() => setShowKey((v) => !v)}
              className="h-9 w-9 rounded-md border border-ink/15 bg-card flex items-center justify-center text-foreground/70 hover:text-ink shrink-0"
              aria-label={showKey ? "Ocultar link completo" : "Mostrar link completo"}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button size="sm"
              onClick={() => copy(webhookUrl, "url")}
              className="h-9 px-3 rounded-md font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
              aria-label="Copiar link do webhook"
            >
              {copied === "url" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === "url" ? "Copiado" : "Copiar link"}
            </Button>
          </div>
          <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
            <li>• Método: <strong className="text-ink">POST</strong> · Formato: <strong className="text-ink">JSON</strong></li>
            <li>• Use sempre o link copiado aqui. A identificação da loja já está nele.</li>
            <li>• Trate este link como senha. Se vazar, clique em "Gerar novo link" e o antigo para de funcionar na hora.</li>
          </ul>
        </div>

        <div>
          <h3 className="font-display font-bold text-sm text-ink">Chave de API</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Use se a integração pedir a chave separada. Envie no header <code className="font-mono">X-Api-Key</code> para o endereço <code className="font-mono break-all">{ENDPOINT}</code>.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 bg-surface-warm rounded-md px-3 py-2.5 font-mono text-xs text-ink break-all">
              {showKey ? apiKey : "•".repeat(24)}
            </code>
            <Button variant="outline" size="icon"
              onClick={() => setShowKey((v) => !v)}
              className="h-9 w-9 rounded-md border border-ink/15 bg-card shrink-0"
              aria-label={showKey ? "Ocultar chave" : "Mostrar chave"}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button size="sm"
              onClick={() => copy(apiKey, "key")}
              className="h-9 px-3 rounded-md font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
              aria-label="Copiar chave de API"
            >
              {copied === "key" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === "key" ? "Copiada" : "Copiar chave"}
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">• É a mesma chave do link. "Gerar novo link" também troca a chave. Use só no servidor do site, nunca no navegador.</p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="secondary"
            onClick={regenerate}
            disabled={regenerating}
            className="h-10 px-4 rounded-md bg-secondary text-secondary-foreground font-display font-bold text-sm shadow-paper inline-flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={regenerating ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            Gerar novo link
          </Button>
          <Button onClick={runTest} disabled={testing} className="h-10 px-4 rounded-md font-display font-bold text-sm inline-flex items-center gap-2">
            <Send className="h-4 w-4" /> {testing ? "Testando…" : "Enviar pedido de teste"}
          </Button>
          <a href={DOCS_URL} className="h-10 px-4 rounded-md border border-ink/15 bg-card font-display font-bold text-sm text-ink inline-flex items-center gap-2">
            <FileText className="h-4 w-4" /> Ver documentação
          </a>
        </div>
        {test && (
          <div role="status" className={cn("rounded-md border px-4 py-3 text-sm", test.ok ? "border-primary/30 bg-primary/5" : "border-destructive/30 bg-destructive/5")}>
            {test.ok ? (
              <>
                <p className="font-bold text-ink">Webhook funcionando. Rastreio {test.tracking_code} criado.</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {test.duplicate_blocked ? "Reenvio do mesmo pedido não gerou duplicata. " : "Atenção: verificação de duplicata não confirmada. "}
                  {test.refunded ? "Rastreio de teste removido e crédito devolvido." : "Não foi possível devolver o crédito do teste."}
                </p>
              </>
            ) : (
              <p className="font-bold text-destructive">Teste falhou: {test.error}</p>
            )}
          </div>
        )}
      </div>

      {/* Log de requisições */}
      <div className="operation-section">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-ink">Últimas requisições</h2>
          <Button variant="ghost" size="sm"
            onClick={loadLogs}
            className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Atualizar
          </Button>
        </div>
        {loadingLogs ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : logsError ? (
          <p role="alert" className="text-sm text-destructive">Não foi possível carregar as requisições. Clique em Atualizar para tentar novamente.</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma requisição recebida ainda. Quando sua loja começar a enviar, tudo aparece aqui.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((l) => (
              <li key={l.id} className="py-2.5">
                <button type="button" onClick={() => setOpenLog(openLog === l.id ? null : l.id)}
                  className="flex w-full items-center gap-3 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-expanded={openLog === l.id}>
                  {l.status === "success" ? (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 text-destructive shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink">
                      {l.status === "success" ? "Rastreio criado" : (l.error_message ?? "Erro")}
                    </p>
                    <p className="text-[10px] text-stone">
                      {new Date(l.created_at).toLocaleString("pt-BR")} · {openLog === l.id ? "ocultar dados" : "ver o que foi enviado"}
                    </p>
                  </div>
                </button>
                {openLog === l.id && (
                  <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-surface-warm p-3 font-mono text-[11px] text-ink">
                    {l.payload ? JSON.stringify(l.payload, null, 2) : "Nada legível foi enviado."}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default WebhookTab;
