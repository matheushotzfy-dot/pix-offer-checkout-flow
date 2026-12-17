import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, RotateCcw, Search, Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { consumerHomePath } from "@/lib/host";
import { refundCall, validRefundQuery, type RefundPurchase, type RefundRequest } from "@/lib/refund";
import { RefundProducts } from "@/components/refund/RefundProducts";
import { RefundForm } from "@/components/refund/RefundForm";
import { RefundStatus } from "@/components/refund/RefundStatus";
import { browserPurchaseToken } from "@/lib/refund-access";
import { formatBRL } from "@/data/product";
export default function Reembolso() {
  const navigate = useNavigate();
  const { code } = useParams<{ code?: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("t") ?? "";
  const [input, setInput] = useState(code ?? ""), [query, setQuery] = useState(code ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<{ request: RefundRequest; email_sent: boolean } | null>(null);
  const [validation, setValidation] = useState("");
  useEffect(() => { document.title = "Cancelamento e reembolso — ConX Brasil Express"; }, []);
  // Voltar devolve a pessoa à tela de onde ela veio; quem abriu o link direto vai para a página inicial do cliente.
  const location = useLocation();
  const goBack = () => { if (location.key !== "default") navigate(-1); else navigate(consumerHomePath(), { replace: true }); };
  const lookup = useQuery({ queryKey: ["refund-purchases", query, token], queryFn: async () => {
    const found = await refundCall<{ purchases: RefundPurchase[] }>({ action: "lookup", query, access_token: token || undefined });
    const purchases = await Promise.all(found.purchases.map(async purchase => {
      if (purchase.verified) return { ...purchase, accessToken: token };
      const saved = browserPurchaseToken(purchase.id);
      if (!saved) return purchase;
      const verified = await refundCall<{ purchases: RefundPurchase[] }>({ action: "lookup", query: purchase.id, access_token: saved });
      const match = verified.purchases.find(item => item.id === purchase.id && item.verified);
      return match ? { ...match, accessToken: saved } : purchase;
    }));
    return { purchases };
  }, enabled: validRefundQuery(query), staleTime: 0, retry: false, gcTime: 0, refetchOnWindowFocus: false });
  const purchases = lookup.data?.purchases ?? [];
  const selected = purchases.find(p => p.id === selectedId) ?? (purchases.length === 1 ? purchases[0] : null);
  const request = result?.request ?? selected?.request;
  return <div className="min-h-screen bg-surface-soft"><div className="mx-auto min-h-screen max-w-[520px] bg-background pb-10 shadow-paper-lg">
    <header className="flex items-center justify-between border-b border-border px-5 py-4"><Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={goBack}><ArrowLeft aria-hidden />Voltar</Button><Link to={consumerHomePath()} className="whitespace-nowrap font-display text-base font-extrabold text-ink">ConX <span className="text-primary">Brasil Express</span></Link></header>
    <main className="px-5 sm:px-7">
      <div className="py-8"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-lilac-soft"><RotateCcw className="h-6 w-6 text-primary" /></div><p className="text-xs font-bold uppercase text-primary">Atendimento ConX Brasil Express</p><h1 className="mt-2 font-display text-3xl font-bold leading-tight text-ink">Cancelamento<br />e reembolso</h1><p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">Sua compra, com tranquilidade. Encontre seu pedido para solicitar o cancelamento ou a devolução do valor.</p></div>
      <form className="space-y-3 pb-6" onSubmit={e => { e.preventDefault(); if (!validRefundQuery(input.trim())) { setValidation("Informe seu CPF completo ou o código de compra de 8 caracteres."); return; } setValidation(""); setSelectedId(null); setResult(null); if (query === input.trim()) void lookup.refetch(); else setQuery(input.trim()); }}>
        <Label htmlFor="refund-query">CPF ou código de compra</Label><div className="flex gap-2"><Input id="refund-query" autoComplete="off" maxLength={36} value={input} onChange={e => setInput(e.target.value)} placeholder="000.000.000-00 ou ABC12345" className="h-12 min-w-0" /><Button type="submit" disabled={lookup.isFetching} className="h-12 shrink-0">{lookup.isFetching ? <Loader2 className="animate-spin" /> : <Search />}Buscar</Button></div>
        {(validation || lookup.error) && <p role="alert" className="text-sm text-destructive">{validation || lookup.error?.message}</p>}
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" />Não pedimos senha nem dados bancários.</p>
      </form>
      {lookup.isFetching && <div role="status" className="flex items-center gap-2 py-5 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Localizando sua compra…</div>}
      {!lookup.isFetching && purchases.length > 1 && <section className="space-y-3 border-t border-border py-5"><h2 className="font-display font-bold">Selecione a compra</h2>{purchases.map(p => <Button key={p.id} variant="outline" onClick={() => { setSelectedId(p.id); setResult(null); }} className={cn("h-auto w-full justify-between gap-3 whitespace-normal p-4 text-left", selected?.id === p.id && "border-primary bg-cobalt-soft")}><span><span className="block font-mono">#{p.code}</span><span className="mt-1 block text-xs text-muted-foreground">{new Date(p.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span></span><span>{formatBRL(p.amount_cents)}</span></Button>)}</section>}
      {selected && !lookup.isFetching && <><RefundProducts purchase={selected} />{request ? <RefundStatus key={request.id} request={request} emailSent={result?.email_sent} orderId={selected.id} proof={selected.proof} /> : selected.eligible ? <RefundForm key={selected.id} purchase={selected} accessToken={selected.accessToken ?? ""} onSaved={saved => { setResult(saved); navigate(`/reembolso/${selected.code}`, { replace: true }); }} /> : <p role="status" className="py-6 text-sm text-muted-foreground">{selected.status === "refunded" ? "Esta compra já foi reembolsada." : selected.blocked_reason ?? "Esta compra já está cancelada ou encerrada."}</p>}</>}
    </main>
    <footer className="mt-8 border-t border-border px-5 pt-5 text-center text-xs text-muted-foreground">ConX Brasil Express · Rastreio de entregas</footer>
  </div></div>;
}