import { Button } from "@/components/ui/button";
import { formatCpfInput } from "@/lib/cpfMask";
import { useEffect, useRef, useState } from "react";
import { Coins, Loader2, Copy, Check, X, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useToast } from "@/hooks/use-toast";
import { CREDIT_PLANS, CUSTOM_MIN_CREDITS, CUSTOM_RATE_CENTS, formatBRL } from "@/lib/creditPlans";
import type { Store } from "@/pages/Dashboard";

interface TxRow {
  id: string;
  kind: "purchase" | "consume" | "adjust";
  amount: number;
  note: string | null;
  created_at: string;
}

interface ActivePix {
  purchaseId: string;
  pixCode: string;
  pixQrImage: string;
  amountCents: number;
  credits: number;
}

const CreditsTab = ({ store }: { store: Store }) => {
  const { toast } = useToast();
  const [balance, setBalance] = useState<number | null>(null);
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [customCredits, setCustomCredits] = useState("");
  const [buying, setBuying] = useState<string | null>(null);
  const [pix, setPix] = useState<ActivePix | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [payerName, setPayerName] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [pendingPlan, setPendingPlan] = useState<{ key: string; credits: number; amountCents: number } | null>(null);
  const pollRef = useRef<number | null>(null);

  const load = async () => {
    const [w, t] = await Promise.all([
      supabase.from("credit_wallets").select("balance").eq("store_id", store.id).maybeSingle(),
      supabase
        .from("credit_transactions")
        .select("id, kind, amount, note, created_at")
        .eq("store_id", store.id)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    setLoadError(Boolean(w.error || t.error));
    setBalance(w.error ? null : w.data?.balance ?? 0);
    setTxs((t.data ?? []) as TxRow[]);
  };

  useEffect(() => { void load(); }, [store.id]);

  // Rede de segurança: se o cliente pagou e fechou a janela antes do aviso da VeoPag,
  // reconsulta (no servidor) as compras pendentes das últimas 24h ao abrir a aba.
  useEffect(() => {
    let active = true;
    (async () => {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data } = await supabase.from("credit_purchases").select("id")
        .eq("store_id", store.id).eq("status", "pending").gte("created_at", since)
        .order("created_at", { ascending: false }).limit(5);
      if (!active || !data?.length) return;
      const results = await Promise.all(data.map((p) =>
        supabase.functions.invoke<{ result?: string }>("credits-purchase", { body: { action: "check", purchase_id: p.id } })
          .then((r) => r.data?.result).catch(() => null)));
      if (!active) return;
      if (results.includes("paid")) {
        toast({ title: "Pagamento confirmado!", description: "Seus créditos foram adicionados." });
        void load();
      }
    })();
    return () => { active = false; };
  }, [store.id]);

  // Enquanto o PIX está aberto, verifica a cada 5s se o pagamento confirmou.
  useEffect(() => {
    if (!pix) return;
    let active = true;
    let inFlight = false;
    let tick = 0;
    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
      // A cada 10s pede ao servidor para reconsultar a VeoPag (caso o aviso atrase).
      if (++tick % 2 === 0) {
        await supabase.functions.invoke("credits-purchase", { body: { action: "check", purchase_id: pix.purchaseId } }).catch(() => null);
      }
      const { data } = await supabase
        .from("credit_purchases")
        .select("status")
        .eq("id", pix.purchaseId)
        .maybeSingle();
      if (!active) return;
      if (data?.status === "failed" || data?.status === "expired") {
        toast({ title: "Pagamento não concluído", description: "Gere um novo PIX para tentar de novo.", variant: "destructive" });
        setPix(null);
      } else if (data?.status === "paid") {
        toast({ title: "Pagamento confirmado!", description: `${pix.credits} créditos adicionados à sua conta.` });
        setPix(null);
        void load();
      }
      } finally { inFlight = false; }
    };
    pollRef.current = window.setInterval(check, 5000);
    return () => { active = false; if (pollRef.current) window.clearInterval(pollRef.current); };
  }, [pix, store.id]);

  const startBuy = (key: string, credits: number, amountCents: number) => {
    setPendingPlan({ key, credits, amountCents });
  };

  const confirmBuy = async () => {
    if (!pendingPlan || buying) return;
    const cpf = payerCpf.replace(/\D/g, "");
    if (!payerName.trim() || cpf.length !== 11) {
      toast({ title: "Informe nome completo e CPF válido para o PIX", variant: "destructive" });
      return;
    }
    setBuying(pendingPlan.key);
    try {
      const { data, error } = await supabase.functions.invoke("credits-purchase", {
        body: {
          package_key: pendingPlan.key,
          credits: pendingPlan.key === "custom" ? pendingPlan.credits : undefined,
          customer_name: payerName.trim(),
          customer_cpf: cpf,
        },
      });
      if (error || !data?.ok) {
        const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new Error(details?.error ?? data?.error ?? "Falha ao gerar o PIX");
      }
      setPix({
        purchaseId: data.purchase_id,
        pixCode: data.pix_code,
        pixQrImage: data.pix_qr_image,
        amountCents: data.amount_cents,
        credits: data.credits,
      });
      setPendingPlan(null);
    } catch (e) {
      toast({
        title: "Não foi possível gerar o PIX",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBuying(null);
    }
  };

  const customAmount = Math.max(0, Math.floor(Number(customCredits) || 0)) * CUSTOM_RATE_CENTS;
  const customValid = Number(customCredits) >= CUSTOM_MIN_CREDITS;

  return (
    <div className="space-y-5">
      {loadError && <p role="alert" className="text-sm text-destructive">Não foi possível consultar saldo ou histórico. Recarregue a página para tentar novamente.</p>}
      {/* Saldo */}
      <div className="credit-balance flex items-center gap-4 py-5">
        <span className="h-11 w-11 rounded-md bg-cobalt-soft text-primary flex items-center justify-center shrink-0">
          <Coins className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-normal text-stone">Saldo atual</p>
          <p className="font-display font-black text-2xl text-ink">
            {balance === null ? "…" : `${balance} crédito${balance === 1 ? "" : "s"}`}
          </p>
        </div>
      </div>

      {/* Pacotes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {CREDIT_PLANS.map((p) => (
          <div key={p.key} className="bg-card border border-border rounded-lg p-5 shadow-paper flex flex-col">
            <p className="font-display font-bold text-ink">{p.label}</p>
            <p className="font-display font-black text-2xl text-primary mt-1">{formatBRL(p.amountCents)}</p>
            <p className="text-[11px] text-muted-foreground">{formatBRL(Math.round(p.amountCents / p.credits))}/requisição</p>
            <Button
              onClick={() => startBuy(p.key, p.credits, p.amountCents)}
              disabled={buying !== null}
              className="mt-4 h-10 rounded-md bg-primary text-primary-foreground font-display font-bold text-sm  disabled:opacity-60"
            >
              {buying === p.key ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : "Comprar"}
            </Button>
          </div>
        ))}
      </div>

      {/* Personalizado — temporariamente desabilitado */}
      {false && <div className="operation-section">
        <p className="font-display font-bold text-ink mb-1">Pacote personalizado</p>
        <p className="text-xs text-muted-foreground mb-3">
          A partir de {CUSTOM_MIN_CREDITS.toLocaleString("pt-BR")} requisições · {formatBRL(CUSTOM_RATE_CENTS)} por requisição
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="number"
            min={CUSTOM_MIN_CREDITS}
            value={customCredits}
            onChange={(e) => setCustomCredits(e.target.value)}
            placeholder={`mín. ${CUSTOM_MIN_CREDITS}`}
            className="h-11 w-40 rounded-md border border-ink/15 bg-surface-warm px-4 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <span className="font-display font-bold text-ink text-sm">
            {customValid ? formatBRL(customAmount) : "—"}
          </span>
          <Button
            onClick={() => startBuy("custom", Math.floor(Number(customCredits)), customAmount)}
            disabled={!customValid || buying !== null}
            className="h-11 px-5 rounded-md bg-primary text-primary-foreground font-display font-bold text-sm  disabled:opacity-60"
          >
            {buying === "custom" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Comprar"}
          </Button>
        </div>
      </div>}

      {/* Extrato */}
      <div className="operation-section">
        <h2 className="font-display font-bold text-base text-ink mb-3">Histórico</h2>
        {txs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma movimentação ainda.</p>
        ) : (
          <ul className="divide-y divide-border">
            {txs.map((t) => (
              <li key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink truncate">{t.note ?? t.kind}</p>
                  <p className="text-[10px] text-stone">{new Date(t.created_at).toLocaleString("pt-BR")}</p>
                </div>
                <span className={t.amount > 0 ? "font-display font-bold text-sm text-primary" : "font-display font-bold text-sm text-destructive"}>
                  {t.amount > 0 ? `+${t.amount}` : t.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Modal: dados para o PIX */}
      {pendingPlan && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center px-4">
          <div className="bg-card border border-border rounded-lg p-6 shadow-paper-lg w-full max-w-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink">Dados para o PIX</h3>
              <Button variant="ghost" size="icon" onClick={() => setPendingPlan(null)} className="text-stone hover:text-ink" aria-label="Fechar">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mb-4">
              {pendingPlan.credits.toLocaleString("pt-BR")} créditos por <strong className="text-ink">{formatBRL(pendingPlan.amountCents)}</strong>
            </p>
            <div className="space-y-3">
              <input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="Nome completo"
                className="w-full h-11 rounded-md border border-ink/15 bg-surface-warm px-4 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={14}
                value={payerCpf}
                onChange={(e) => setPayerCpf(formatCpfInput(e.target.value))}
                placeholder="CPF 000.000.000-00"
                className="w-full h-11 rounded-md border border-ink/15 bg-surface-warm px-4 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <Button
                onClick={confirmBuy}
                disabled={buying !== null}
                className="w-full h-11 rounded-md bg-primary text-primary-foreground font-display font-bold text-sm  flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {buying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Gerar PIX
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: PIX gerado */}
      {pix && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-labelledby="pix-title" className="relative bg-card border border-border rounded-xl shadow-paper-lg w-full max-w-sm overflow-hidden">
            <Button variant="ghost" size="icon" onClick={() => setPix(null)} className="absolute right-3 top-3 h-8 w-8 text-stone hover:text-ink" aria-label="Fechar">
              <X className="h-4 w-4" />
            </Button>
            <div className="px-6 pt-6 pb-4 text-center border-b border-border">
              <h3 id="pix-title" className="font-display font-bold text-lg text-ink">Pague com PIX</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {pix.credits.toLocaleString("pt-BR")} créditos
              </p>
              <p className="font-display font-black text-3xl text-primary mt-1">{formatBRL(pix.amountCents)}</p>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div className="mx-auto w-fit rounded-lg border border-border bg-card p-2">
                <img src={pix.pixQrImage} alt="QR Code PIX" width={176} height={176} className="h-44 w-44 block" />
              </div>
              <p className="text-xs text-muted-foreground text-center">Abra o app do seu banco e escaneie o QR Code, ou copie o código abaixo.</p>
              <div className="rounded-md border border-border bg-muted px-3 py-2">
                <p className="font-mono text-[11px] text-foreground/70 truncate" title={pix.pixCode}>{pix.pixCode}</p>
              </div>
              <Button
                onClick={async () => {
                  try { await navigator.clipboard.writeText(pix.pixCode); } catch { return; }
                  setCopiedPix(true);
                  setTimeout(() => setCopiedPix(false), 2000);
                }}
                className="w-full h-11 rounded-md bg-primary text-primary-foreground font-display font-bold text-sm gap-2"
              >
                {copiedPix ? <><Check className="h-4 w-4" /> Código copiado</> : <><Copy className="h-4 w-4" /> Copiar código PIX</>}
              </Button>
              <div className="flex items-center justify-center gap-2 rounded-md bg-cobalt-soft px-3 py-2.5 text-xs font-medium text-primary">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Aguardando pagamento · créditos entram automaticamente
              </div>
            </div>
          </div>
        </div>
      )}

      {balance === 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5 justify-center">
          <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
          Sem créditos, o webhook retorna erro 402 e nenhum rastreio é criado.
        </p>
      )}
    </div>
  );
};

export default CreditsTab;
