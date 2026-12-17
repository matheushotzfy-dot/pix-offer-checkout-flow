import { useEffect, useState } from "react";
import { Price } from "@/components/ui/price";
import { RefundLink } from "@/components/RefundLink";
import { trackFunnel } from "@/lib/funnel";
import { mirrorServerEvent } from "@/lib/pixel";
import { netValueFromCents } from "@/lib/netValue";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, Truck, MapPin, Package, ShieldCheck, Sparkles, Loader2, Copy, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, offers, UPSELL_BOTTLE, UPSELL_KIT, UPSELL_SPRAY, brushImage, colorsSummary, baseOrderColors, kitOrderLabel, UPSELL_KIT5, fiveOrderLabel } from "@/data/product";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface OrderRow {
  id: string;
  amount_cents: number;
  quantity: number;
  offer_type: string;
  upsell_bottle?: boolean;
  upsell_clarinha?: boolean;
  upsell_kit?: boolean;
  upsell_kit_flash?: boolean;
  upsell_kit5?: boolean;
  upsell_kit5_flash?: boolean;
  upsell_spray?: boolean;
  brush_units?: number;
  brush_cents?: number;
  colors?: string[] | null;
  /** Este pedido É o spray pós-pagamento. */
  postsell_spray?: boolean;
  /** Este pedido É o kit pós-pagamento (chegou aqui pelo link do e-mail). */
  postsell_kit?: boolean;
  parent_order_id?: string | null;
  /** Kit pós-pagamento vinculado a este pedido, quando existir. */
  kit?: { id: string; status: string; amount_cents: number } | null;
  customer_name: string;
  address_street: string;
  address_number: string;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
  cep: string;
  status: string;
  created_at: string;
}

const Obrigado = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = "Pedido confirmado — Vivenpro";
  }, []);

  useEffect(() => {
    if (!orderId) return;
    trackFunnel({ step: "thankyou_view", orderId });
  }, [orderId]);

  // Espelho do Purchase que o webhook do gateway já enviou pela CAPI
  // (event_id `purchase_<pedido>`). Só dispara com o pedido PAGO — nunca cria
  // venda: o Meta deduplica pelos dois lados e conta uma única compra.
  useEffect(() => {
    if (!order || order.status !== "paid") return;
    void mirrorServerEvent(
      "Purchase",
      {
        currency: "BRL",
        value: netValueFromCents(order.amount_cents),
        content_type: "product",
        content_ids: [order.offer_type],
        num_items: order.quantity,
        order_id: order.id,
      },
      `purchase_${order.id}`,
    );
  }, [order]);

  useEffect(() => {
    if (!orderId) return;
    const resolveToken = () => {
      const fromUrl = searchParams.get("t");
      if (fromUrl) {
        try { sessionStorage.setItem(`order_token:${orderId}`, fromUrl); } catch { /* storage unavailable */ }
        try { localStorage.setItem(`order_token:${orderId}`, fromUrl); } catch { /* storage unavailable */ }
        return fromUrl;
      }
      try { const s = sessionStorage.getItem(`order_token:${orderId}`); if (s) return s; } catch { /* storage unavailable */ }
      try { return localStorage.getItem(`order_token:${orderId}`); } catch { /* storage unavailable */ }
      return null;
    };
    const token = resolveToken();
    let canceled = false;
    (async () => {
      try {
        if (!token) { setLoading(false); return; }
        for (let attempt = 0; attempt < 2; attempt++) {
          const { data, error } = await supabase.functions.invoke("get-order", {
            body: { order_id: orderId, access_token: token }, timeout: 12_000,
          });
          if (canceled) return;
          if (!error && data && !data.error) { setOrder(data as OrderRow); return; }
          if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 600));
        }
      } catch { /* retain a recovery action instead of claiming an unverified payment */ }
      finally { if (!canceled) setLoading(false); }
    })();
    return () => { canceled = true; };
  }, [orderId, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-soft flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-terracotta" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-surface-soft flex items-center justify-center px-5">
        <div className="text-center max-w-sm space-y-4">
          <div className="h-16 w-16 rounded-full bg-moss text-primary-foreground flex items-center justify-center mx-auto shadow-paper-lg">
            <CheckCircle2 className="h-10 w-10" strokeWidth={2.5} />
          </div>
          <h1 className="font-display font-black text-3xl">Vamos consultar seu pedido</h1>
          <p className="text-stone">
            Não conseguimos verificar o pagamento agora. Use seu <strong className="text-ink">CPF</strong> para consultar o status ou tente abrir este link novamente.
          </p>
          <Button variant="outline" onClick={() => window.location.reload()} className="w-full">Tentar novamente</Button>
          <Link to="/rastreio" className="inline-block bg-terracotta text-primary-foreground px-6 py-3 rounded-2xl font-display font-bold shadow-press press">
            Rastrear meu pedido
          </Link>
          <RefundLink code={orderId?.slice(0, 8)} token={searchParams.get("t") ?? undefined} className="w-full" />
          <p className="text-[11px] text-stone">
            Dúvidas? <a href="mailto:rastreio@conxrastreiosbrasil.com" className="text-terracotta hover:underline">rastreio@conxrastreiosbrasil.com</a>
          </p>
        </div>
      </div>
    );
  }

  if (["canceled", "cancelled", "refunded"].includes(order.status)) {
    return <div className="flex min-h-screen items-center justify-center bg-background px-5"><main className="max-w-sm space-y-5 text-center"><h1 className="font-display text-3xl font-bold">{order.status === "refunded" ? "Pedido reembolsado" : "Pedido cancelado"}</h1><p className="text-sm text-muted-foreground">Consulte o andamento do cancelamento e da devolução do valor.</p><RefundLink code={order.id.slice(0, 8)} className="w-full" /><Link to="/" className="block text-sm text-primary">Voltar ao início</Link></main></div>;
  }

  const isChildOrder = order.postsell_kit === true || order.postsell_spray === true;
  const isSprayChild = order.postsell_spray === true || order.offer_type === "spray";
  const isLegacyOrder = isChildOrder || order.offer_type === "kit" || order.offer_type === "spray";
  const offer = offers.find(o => o.id === order.offer_type) ?? offers.find(o => o.quantity === order.quantity);
  const firstName = order.customer_name.split(" ")[0];
  // Só chamamos de "confirmado" quando o pagamento realmente entrou.
  const isPaid = order.status === "paid";
  const pixToken = (() => {
    const fromUrl = searchParams.get("t");
    if (fromUrl) return fromUrl;
    try { return sessionStorage.getItem(`order_token:${order.id}`) ?? localStorage.getItem(`order_token:${order.id}`) ?? ""; }
    catch { return ""; }
  })();
  // O kit viaja na remessa do pedido original: o rastreio é o do pedido pai.
  const shipmentId = isLegacyOrder && order.parent_order_id ? order.parent_order_id : order.id;
  const code = shipmentId.slice(0, 8).toUpperCase();


  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Código copiado!");
      setTimeout(() => setCopied(false), 2000);
    } catch { toast.error("Não foi possível copiar"); }
  };

  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen relative shadow-paper-lg pb-12">
        {/* Confetti header */}
        <header className="relative overflow-hidden bg-gradient-to-br from-moss-soft via-honey-soft to-terracotta-soft px-5 pt-10 pb-8">
          <div className="absolute -top-6 -right-6 h-24 w-24 rounded-full bg-honey/40 blur-2xl" />
          <div className="absolute -bottom-8 -left-8 h-32 w-32 rounded-full bg-terracotta/30 blur-2xl" />

          <div className="relative flex flex-col items-center text-center">
            <div className="h-20 w-20 rounded-full bg-moss text-primary-foreground flex items-center justify-center shadow-paper-lg animate-pop-in">
              <CheckCircle2 className="h-12 w-12" strokeWidth={2.5} />
            </div>
            <p className="eyebrow text-terracotta leading-none mt-4">
              {isPaid ? `obrigado, ${firstName}!` : `quase lá, ${firstName}!`}
            </p>
            <h1 className="font-display font-bold text-[32px] leading-[1] tracking-tight mt-1">
              {isPaid ? (
                <>Pagamento <span className="italic text-moss">confirmado</span></>
              ) : (
                <>Pagamento <span className="italic text-terracotta">pendente</span></>
              )}
            </h1>
            <p className="text-sm text-foreground/75 mt-3 max-w-[34ch]">
              {isPaid
                ? "Recebemos seu PIX. Já estamos preparando seu pedido com muito carinho."
                : "Ainda não identificamos seu PIX. Finalize o pagamento para garantir seu pedido."}
            </p>
            {!isPaid && (
              <Link
                to={`/pix/${order.id}${pixToken ? `?t=${encodeURIComponent(pixToken)}` : ""}`}
                className="mt-4 inline-flex items-center justify-center rounded-2xl bg-terracotta text-primary-foreground px-6 py-3 font-display font-bold shadow-press press"
              >
                Pagar meu PIX agora
              </Link>
            )}
          </div>
        </header>


        <main className="px-5 py-6 space-y-5">
          {/* Tracking code card */}
          <div className="bg-card border-2 border-ink rounded-[2rem] p-5 shadow-paper-lg">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone text-center mb-2">
              Código de rastreio
            </p>
            <div className="flex items-center justify-center gap-2 mb-4">
              <span className="font-mono font-black text-3xl tracking-widest text-ink">{code}</span>
              <button onClick={copyCode} className="h-9 w-9 rounded-xl bg-honey-soft border border-ink/10 flex items-center justify-center press-sm">
                {copied ? <Check className="h-4 w-4 text-moss" /> : <Copy className="h-4 w-4 text-stone" />}
              </button>
            </div>

            <button
              onClick={() => navigate(`/rastreio/${shipmentId.slice(0, 8)}`)}
              className="w-full h-13 py-4 rounded-2xl bg-terracotta text-primary-foreground font-display font-bold shadow-press press flex items-center justify-center gap-2"
            >
              <Truck className="h-5 w-5" />
              Rastrear meu pedido
            </button>
            <RefundLink code={order.id.slice(0, 8)} token={pixToken || undefined} className="mt-3 w-full" />

            <p className="text-[11px] text-stone text-center mt-3">
              Use seu CPF ou o código <strong className="text-ink">{code}</strong> a qualquer momento na página de rastreio.
            </p>
          </div>

          {/* Order summary */}
          <div className="bg-card border border-ink/10 rounded-2xl p-5 space-y-3">
            <p className="eyebrow text-terracotta leading-none">seu pedido</p>
            <div className="flex items-center gap-3">
              <div className="h-16 w-16 rounded-xl bg-honey-soft flex items-center justify-center overflow-hidden border border-ink/10">
                <img loading="lazy" decoding="async"
                  src={isLegacyOrder ? (isSprayChild ? UPSELL_SPRAY.image : UPSELL_KIT.image) : offer?.image ?? offers[0].image}
                  alt={offer?.title ?? "Produto comprado"}
                  className="h-full w-full object-contain p-1"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-display font-bold text-sm leading-tight">
                  {isLegacyOrder ? (isSprayChild ? UPSELL_SPRAY.shortLabel : UPSELL_KIT.shortLabel) : offer?.title ?? "Pedido"}
                </p>
                <p className="text-xs text-stone">
                  {isLegacyOrder ? "Vai junto na mesma remessa do seu pedido" : (colorsSummary(baseOrderColors(order)) || `Vivenpro · ${offer?.volumeLabel ?? "1 unidade"}`)}
                </p>
              </div>
              <Price cents={isLegacyOrder ? order.amount_cents : offer?.priceCents ?? order.amount_cents} size="md" className="text-terracotta" />
            </div>

            {order.upsell_bottle && (
              <div className="flex items-center gap-2 rounded-xl border border-lilac/40 bg-lilac/10 px-3 py-2">
                <span className="text-sm">✨</span>
                <p className="flex-1 text-[11px] font-bold text-ink">{UPSELL_BOTTLE.label}</p>
                <p className="text-[11px] font-bold text-terracotta">{formatBRL(UPSELL_BOTTLE.priceCents)}</p>
              </div>
            )}

            {order.upsell_kit && (
              <div className="flex items-center gap-2 rounded-xl border border-terracotta/35 bg-terracotta-soft px-3 py-2">
                <span className="text-sm">🎁</span>
                <p className="flex-1 text-[11px] font-bold text-ink">{kitOrderLabel(order)}</p>
                <p className="text-[11px] font-bold text-terracotta">
                  {formatBRL(order.upsell_kit_flash ? UPSELL_KIT.flashPriceCents : UPSELL_KIT.priceCents)}
                </p>
              </div>
            )}

            {order.upsell_kit5 && (
              <div className="flex items-center gap-2 rounded-xl border border-terracotta/35 bg-terracotta-soft px-3 py-2">
                <span className="text-sm">🎁</span>
                <p className="flex-1 text-[11px] font-bold text-ink">{fiveOrderLabel(order)}</p>
                <p className="text-[11px] font-bold text-terracotta">
                  {formatBRL(order.upsell_kit5_flash ? UPSELL_KIT5.flashPriceCents : UPSELL_KIT5.priceCents)}
                </p>
              </div>
            )}

            {order.upsell_spray && (
              <div className="flex items-center gap-2 rounded-xl border border-terracotta/35 bg-terracotta-soft px-3 py-2">
                <span className="text-sm">💧</span>
                <p className="flex-1 text-[11px] font-bold text-ink">+ {UPSELL_SPRAY.shortLabel}</p>
                <p className="text-[11px] font-bold text-terracotta">{formatBRL(UPSELL_SPRAY.priceCents)}</p>
              </div>
            )}

            {(order.brush_units ?? 0) > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-lilac-soft px-2.5 py-2">
                <img src={brushImage(order.brush_units!)} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink">
                  + {order.brush_units === 1 ? "1 escova lingual" : `${order.brush_units} escovas linguais`}
                </p>
                {order.brush_cents ? <p className="text-[11px] font-bold text-primary">{formatBRL(order.brush_cents)}</p> : null}
              </div>
            )}

            {isChildOrder && (
              <div className="rounded-xl border border-moss/25 bg-moss-soft px-3 py-2.5 text-[11px] font-bold text-ink">
                Este item segue na mesma remessa do seu pedido principal, sem frete extra.
              </div>
            )}

            {/* Total efetivamente pago no PIX deste pedido. */}
            <div className="border-t border-ink/10 pt-3 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone">Total pago</p>
              <p className="font-display font-black text-lg text-terracotta">{formatBRL(order.amount_cents)}</p>
            </div>

            <div className="border-t border-ink/10 pt-3 flex items-start gap-2 text-xs text-stone">
              <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-moss" />
              <p>
                Entrega em <strong className="text-ink">{order.address_street}, {order.address_number}</strong>
                {" — "}{order.address_neighborhood}, {order.address_city}/{order.address_state}
              </p>
            </div>
          </div>

          {/* Next steps */}
          <div className="bg-moss-soft border border-moss/20 rounded-2xl p-5">
            <p className="font-display font-bold text-sm mb-3 text-moss flex items-center gap-2">
              <Package className="h-4 w-4" />
              Próximos passos
            </p>
            <ol className="space-y-2.5 text-sm text-foreground/85">
              {[
                "Seu pedido está sendo preparado em Florianópolis/SC",
                "Em até 24h enviaremos seu código de postagem por e-mail",
                "Acompanhe a entrega na página de rastreio com seu CPF",
              ].map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="h-5 w-5 rounded-full bg-moss text-primary-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Trust */}
          <div className="flex flex-col items-center gap-2 text-[11px] text-stone pt-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-moss" />
              Pedido <span className="font-mono">#{code}</span> · pagamento processado com segurança
            </div>
            <Link to="/" className="inline-flex items-center gap-1.5 text-stone hover:text-ink transition-colors mt-1">
              <Sparkles className="h-3.5 w-3.5" />
              Voltar para o início
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Obrigado;