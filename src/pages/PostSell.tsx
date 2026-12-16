import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Lock,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, POSTSELL_SPRAY, ORDER_BUMPS_ENABLED } from "@/data/product";
import { logUpsellEvent, logUpsellEventBeacon } from "@/lib/upsellTracking";
import { trackFunnel } from "@/lib/funnel";
import { capiTrack } from "@/lib/pixel";
import { logClientError } from "@/lib/errorLog";

/**
 * Oferta pós-pagamento (post-purchase upsell).
 *
 * Regras de negócio:
 *  - só aparece depois de o PIX do pedido original estar pago;
 *  - só aparece para quem levou o Kit Ritual na oferta relâmpago de R$ 19,99;
 *  - decisão binária: levar o Spray Corporal Firminha 250 ml (R$ 19,99, mesmo frete) ou
 *    seguir direto para a página de obrigado;
 *  - se aceitar, o PIX do spray é gerado na própria tela (nada de nova jornada);
 *  - ao pagar, redireciona para /obrigado do pedido ORIGINAL, que já sabe
 *    exibir o spray (rastreio e e-mail seguem o mesmo pedido/remessa).
 */
type Phase = "offer" | "generating" | "pix" | "paid";

const PostSell = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>("offer");
  const [kitOrderId, setKitOrderId] = useState<string | null>(null);
  const [pixCode, setPixCode] = useState<string | null>(null);
  const [pixImage, setPixImage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /** Contagem regressiva visual do PIX (10 min) — cria urgência sem bloquear nada. */
  const [secondsLeft, setSecondsLeft] = useState(600);
  const decidedRef = useRef(false);

  useEffect(() => {
    if (phase !== "pix") return;
    const t = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const clock = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;


  const token = useMemo(() => {
    const fromUrl = searchParams.get("t");
    if (fromUrl) {
      try { sessionStorage.setItem(`order_token:${orderId}`, fromUrl); } catch { /* storage unavailable */ }
      try { localStorage.setItem(`order_token:${orderId}`, fromUrl); } catch { /* storage unavailable */ }
      return fromUrl;
    }
    try { const s = sessionStorage.getItem(`order_token:${orderId}`); if (s) return s; } catch { /* storage unavailable */ }
    try { return localStorage.getItem(`order_token:${orderId}`); } catch { /* storage unavailable */ }
    return null;
  }, [orderId, searchParams]);

  const goToThanks = useCallback(() => {
    decidedRef.current = true;
    const suffix = token ? `?t=${encodeURIComponent(token)}` : "";
    navigate(`/obrigado/${orderId}${suffix}`, { replace: true });
  }, [navigate, orderId, token]);

  useEffect(() => {
    document.title = "Oferta relâmpago — Vivenpro";
  }, []);

  // Oferta pós-venda desligada junto com os order bumps: quem cair aqui
  // (link antigo, histórico do navegador) segue direto para o obrigado.
  useEffect(() => {
    if (!ORDER_BUMPS_ENABLED) goToThanks();
  }, [goToThanks]);

  useEffect(() => {
    if (!orderId) return;
    logUpsellEvent({ stage: "postsell_impression", upsellActive: false, orderId, amountCents: POSTSELL_SPRAY.priceCents });
    trackFunnel({ step: "postsell_view", orderId, valueCents: POSTSELL_SPRAY.priceCents });
    // A oferta pós-PIX é uma vitrine real: o Meta precisa vê-la para aprender
    // quem aceita upgrade (antes esta etapa não gerava nenhum evento).
    void capiTrack("ViewContent", {
      currency: "BRL",
      value: Number((POSTSELL_SPRAY.priceCents / 100).toFixed(2)),
      content_type: "product",
      content_ids: ["postsell-spray"],
      content_name: "Spray Firminha (pos-pix)",
    }, { eventId: `psview_${orderId}`, orderId: orderId ?? undefined });
  }, [orderId]);

  // Abandono: sai da aba sem aceitar nem recusar. Mede o custo real da oferta.
  useEffect(() => {
    const onLeave = () => {
      if (decidedRef.current) return;
      decidedRef.current = true;
      logUpsellEventBeacon({ stage: "postsell_abandoned", upsellActive: false, orderId: orderId ?? null });
    };
    window.addEventListener("pagehide", onLeave);
    return () => window.removeEventListener("pagehide", onLeave);
  }, [orderId]);

  const accept = async () => {
    if (!orderId || !token) {
      toast.error("Link sem chave de acesso");
      goToThanks();
      return;
    }
    decidedRef.current = true;
    setPhase("generating");
    logUpsellEvent({ stage: "postsell_added", upsellActive: false, orderId, amountCents: POSTSELL_SPRAY.priceCents });
    trackFunnel({ step: "postsell_accept", orderId, valueCents: POSTSELL_SPRAY.priceCents });
    void capiTrack("AddToCart", {
      currency: "BRL",
      value: Number((POSTSELL_SPRAY.priceCents / 100).toFixed(2)),
      content_type: "product",
      content_ids: ["postsell-spray"],
      contents: [{ id: "postsell-spray", quantity: 1, item_price: Number((POSTSELL_SPRAY.priceCents / 100).toFixed(2)) }],
      num_items: 1,
    }, { eventId: `psadd_${orderId}`, orderId: orderId ?? undefined });
    try {
      const { data, error } = await supabase.functions.invoke("create-postsell", {
        body: { order_id: orderId, access_token: token },
      });
      if (error || !data?.pix_code) {
        logClientError({
          scope: "postsell_pix",
          message: error?.message || (data as { error?: string } | null)?.error || "PIX do spray não gerado",
          orderId,
        });
        toast.error("Não conseguimos gerar o PIX do spray", { description: "Seu pedido principal está garantido." });
        setPhase("offer");
        decidedRef.current = false;
        return;
      }
      setKitOrderId(data.order_id as string);
      setPixCode(data.pix_code as string);
      setPixImage((data.pix_qr_image as string) ?? null);
      setPhase("pix");
      try { sessionStorage.setItem(`order_token:${data.order_id}`, data.access_token as string); } catch { /* storage unavailable */ }
    } catch (e) {
      logClientError({ scope: "postsell_pix", message: (e as Error)?.message ?? "falha", orderId });
      toast.error("Falha ao gerar o PIX do spray");
      setPhase("offer");
      decidedRef.current = false;
    }
  };

  const decline = () => {
    logUpsellEvent({ stage: "postsell_declined", upsellActive: false, orderId: orderId ?? null });
    trackFunnel({ step: "postsell_decline", orderId: orderId ?? null });
    goToThanks();
  };

  /**
   * Saída de emergência: a pessoa gerou o PIX do spray sem querer (ou mudou de ideia)
   * e quer só acompanhar a entrega. Registra a desistência e vai direto ao rastreio
   * do pedido original — o PIX do spray simplesmente expira sem pagamento.
   */
  const abandonPixAndTrack = () => {
    decidedRef.current = true;
    logUpsellEvent({ stage: "postsell_declined", upsellActive: false, orderId: orderId ?? null });
    trackFunnel({ step: "postsell_decline", orderId: orderId ?? null });
    const code = (orderId ?? "").slice(0, 8);
    navigate(code ? `/rastreio/${code}` : "/rastreio", { replace: true });
  };


  // Confirmação do PIX do spray
  useEffect(() => {
    if (phase !== "pix" || !kitOrderId) return;
    let kitToken: string | null = null;
    try { kitToken = sessionStorage.getItem(`order_token:${kitOrderId}`); } catch { /* storage unavailable */ }
    if (!kitToken) return;
    const interval = setInterval(async () => {
      const { data } = await supabase.functions.invoke("get-order", {
        body: { order_id: kitOrderId, access_token: kitToken },
      });
      if (data?.status === "paid") {
        clearInterval(interval);
        setPhase("paid");
        setTimeout(goToThanks, 900);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [phase, kitOrderId, goToThanks]);

  const copyPix = async () => {
    if (!pixCode) return;
    try {
      await navigator.clipboard.writeText(pixCode);
      setCopied(true);
      toast.success("Código PIX copiado!");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Não foi possível copiar — selecione o código manualmente");
    }
  };




  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen shadow-paper-lg pb-12">
        {/* Confirmação do pagamento anterior: reduz ansiedade antes de qualquer oferta */}
        <header className="bg-moss px-5 py-4 flex items-center gap-3">
          <CheckCircle2 className="h-6 w-6 text-primary-foreground shrink-0" strokeWidth={2.5} />
          <div className="min-w-0">
            <p className="font-display font-black text-[15px] leading-tight text-primary-foreground">
              Seu pagamento foi efetuado!
            </p>
            <p className="text-[11.5px] text-primary-foreground/85 leading-tight">
              Pedido confirmado e em separação. Falta só uma coisa 👇
            </p>
          </div>
        </header>

        {phase === "paid" ? (
          <main className="px-6 py-20 flex flex-col items-center text-center gap-4">
            <div className="h-20 w-20 rounded-full bg-moss text-primary-foreground flex items-center justify-center shadow-paper-lg">
              <CheckCircle2 className="h-12 w-12" strokeWidth={2.5} />
            </div>
            <h1 className="font-display font-black text-3xl tracking-tight">Spray confirmado!</h1>
            <p className="text-sm text-stone max-w-[30ch]">
              Tudo vai junto na mesma remessa. Levando você para o resumo do pedido…
            </p>
            <Loader2 className="h-5 w-5 animate-spin text-terracotta" />
          </main>
        ) : phase === "pix" ? (
          <main className="px-5 py-6 space-y-5">
            {/* Cabeçalho vivo: valor em destaque + relógio da reserva */}
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-night px-5 py-6 text-center shadow-paper-lg animate-pop-in">
              <span className="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-honey/20 blur-2xl" />
              <span className="pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-primary/30 blur-2xl" />
              <p className="relative text-[10px] font-black uppercase tracking-[0.22em] text-primary-foreground/80">
                Spray Firminha 250 ml · reservado para você
              </p>
              <p className="relative font-display font-black text-[46px] leading-none tracking-tight text-primary-foreground mt-2">
                {formatBRL(POSTSELL_SPRAY.priceCents)}
              </p>
              <div className="relative mt-3 inline-flex items-center gap-2 rounded-full bg-primary-foreground/15 px-3.5 py-1.5 backdrop-blur">
                <Clock className="h-3.5 w-3.5 text-primary-foreground" />
                <span className="font-mono font-black text-[13px] text-primary-foreground tabular-nums">{clock}</span>
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-primary-foreground/80">
                  para pagar
                </span>
              </div>
              <p className="relative text-[11.5px] text-primary-foreground/85 mt-3 max-w-[30ch] mx-auto leading-snug">
                Pague o PIX e o spray entra na <strong className="text-primary-foreground">mesma caixa</strong> do seu
                pedido — sem frete extra.
              </p>
            </div>

            {/* Passo a passo curto: reduz dúvida na hora do pagamento */}
            <ol className="grid grid-cols-3 gap-2">
              {["Copie o código", "Cole no seu banco", "Pronto, confirmado"].map((step, i) => (
                <li
                  key={step}
                  className="rounded-2xl border border-ink/10 bg-card px-2.5 py-3 text-center shadow-paper"
                >
                  <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-black text-primary-foreground">
                    {i + 1}
                  </span>
                  <p className="mt-1.5 text-[11px] font-bold leading-tight text-ink">{step}</p>
                </li>
              ))}
            </ol>

            {pixImage && (
              <div className="relative rounded-[2rem] border-2 border-ink bg-card p-5 shadow-paper-lg animate-slide-up">
                <span className="absolute left-4 top-4 h-5 w-5 rounded-tl-lg border-l-[3px] border-t-[3px] border-honey" />
                <span className="absolute right-4 top-4 h-5 w-5 rounded-tr-lg border-r-[3px] border-t-[3px] border-honey" />
                <span className="absolute left-4 bottom-4 h-5 w-5 rounded-bl-lg border-l-[3px] border-b-[3px] border-honey" />
                <span className="absolute right-4 bottom-4 h-5 w-5 rounded-br-lg border-r-[3px] border-b-[3px] border-honey" />
                <img loading="lazy" decoding="async"
                  src={pixImage.startsWith("data:") ? pixImage : `data:image/png;base64,${pixImage}`}
                  alt="QR Code do PIX do Spray Corporal Firminha"
                  className="mx-auto h-52 w-52 object-contain"
                />
                <p className="mt-2 text-center text-[11px] font-bold uppercase tracking-[0.16em] text-stone">
                  Aponte a câmera do seu banco
                </p>
              </div>
            )}

            <button
              onClick={copyPix}
              className="w-full h-16 rounded-2xl bg-primary text-primary-foreground font-display font-black text-[17px] shadow-paper-lg press-sm flex items-center justify-center gap-2"
            >
              {copied ? <Check className="h-5 w-5" strokeWidth={3} /> : <Copy className="h-5 w-5" />}
              {copied ? "Código copiado!" : "Copiar código PIX"}
            </button>

            {pixCode && (
              <p className="break-all rounded-2xl bg-secondary/60 border border-ink/[0.07] px-4 py-3 text-[11px] font-mono text-stone">
                {pixCode}
              </p>
            )}

            {/* O que vem no spray: mantém o valor percebido na frente do cliente */}
            <div className="rounded-[1.75rem] border border-ink/10 bg-card px-4 py-4 shadow-paper">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-stone">Vai junto na sua remessa</p>
              <ul className="mt-2.5 space-y-2">
                {POSTSELL_SPRAY.items.map((item) => (
                  <li key={item.name} className="flex items-center gap-2.5">
                    <span className="h-5 w-5 rounded-full bg-moss text-primary-foreground flex items-center justify-center shrink-0">
                      <Check className="h-3 w-3" strokeWidth={3.5} />
                    </span>
                    <p className="text-[13px] font-bold text-ink leading-tight">{item.name}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 grid grid-cols-2 gap-y-2 text-[11.5px] font-semibold text-ink/80">
                <span className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-moss shrink-0" /> Mesmo frete</span>
                <span className="flex items-center gap-1.5"><Package className="h-4 w-4 text-moss shrink-0" /> Mesma caixa</span>
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-moss shrink-0" /> Garantia 7 dias</span>
                <span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-moss shrink-0" /> PIX seguro</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 rounded-2xl border border-honey/45 bg-honey/15 px-4 py-3 text-[12px] font-bold text-ink">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full rounded-full bg-moss animate-ping opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-moss" />
              </span>
              Confirmação automática — esta tela avança sozinha
            </div>

            <button
              onClick={goToThanks}
              className="w-full h-11 rounded-2xl text-[13px] font-bold text-stone hover:text-ink transition-colors"
            >
              Ver o resumo do meu pedido
            </button>

            <button
              onClick={abandonPixAndTrack}
              className="w-full h-12 rounded-2xl border-2 border-ink/15 bg-card text-[13px] font-bold text-stone hover:text-ink hover:border-ink/30 transition-colors"
            >
              Desistir da oferta e ir ao rastreio
            </button>
            <p className="text-center text-[11px] text-stone/80 -mt-2">
              Gerou sem querer? Ignore este PIX — ele expira sozinho e seu pedido original segue confirmado.
            </p>
          </main>


        ) : (
          <main className="px-5 py-7 space-y-6">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-[10.5px] font-black uppercase tracking-[0.18em] text-primary-foreground shadow-paper">
                Oferta exclusiva desta tela
              </span>
              <h1 className="font-display font-black text-[36px] leading-[0.95] tracking-tight mt-3.5 text-ink">
                Spray Corporal <span className="italic text-primary">Firminha</span>
              </h1>
              <p className="text-[14px] text-foreground/80 mt-2.5 max-w-[32ch] mx-auto leading-snug">
                Spray hidratante de 250 ml rico em <strong className="text-ink">colágeno</strong>, para firmeza
                e elasticidade — enviado no mesmo frete e na mesma caixa do seu pedido.
              </p>
            </div>

            <div className="rounded-[2rem] overflow-hidden border-2 border-ink bg-card shadow-paper-lg">
              <img decoding="async" {...({ fetchpriority: "high" } as Record<string, string>)}
                src={POSTSELL_SPRAY.image}
                alt={POSTSELL_SPRAY.items[0]?.name ?? "Oferta complementar"}
                className="w-full aspect-square object-contain bg-card"
              />
              <div className="p-5 space-y-3.5">
                {POSTSELL_SPRAY.items.map((item) => (
                  <div key={item.name} className="flex items-start gap-3">
                    <span className="mt-0.5 h-6 w-6 rounded-full bg-moss text-primary-foreground flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-black text-[15px] leading-tight text-ink">{item.name}</p>
                      <p className="text-[12.5px] text-stone leading-snug mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[1.75rem] border-2 border-ink bg-card px-5 py-5 shadow-paper">
              <p className="text-[10.5px] font-black uppercase tracking-[0.16em] text-stone text-center">
                O spray de 250 ml por apenas
              </p>
              <p className="text-center text-[13px] font-bold text-stone line-through opacity-70 mt-1">
                {formatBRL(POSTSELL_SPRAY.oldPriceCents)}
              </p>
              <p className="font-display font-black text-[52px] leading-none tracking-tight text-primary text-center mt-1.5">
                {formatBRL(POSTSELL_SPRAY.priceCents)}
              </p>
              <p className="text-[12.5px] font-bold text-moss text-center mt-1.5">
                Pagamento único · sem frete adicional
              </p>
              <div className="mt-4 grid grid-cols-2 gap-y-2.5 gap-x-3 text-[12px] font-semibold text-ink/80">
                <span className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-moss shrink-0" /> Mesmo frete</span>
                <span className="flex items-center gap-1.5"><Package className="h-4 w-4 text-moss shrink-0" /> Mesma remessa</span>
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-moss shrink-0" /> Garantia 7 dias</span>
                <span className="flex items-center gap-1.5"><Check className="h-4 w-4 text-moss shrink-0" /> Produto original</span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={accept}
                disabled={phase === "generating"}
                className="w-full h-16 rounded-2xl bg-primary text-primary-foreground font-display font-black text-[18px] tracking-tight shadow-paper-lg press-sm flex items-center justify-center gap-2 disabled:opacity-70"
              >
                {phase === "generating" ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Gerando seu PIX…
                  </>
                ) : (
                  <>
                    Sim, quero — gerar meu PIX
                    <ArrowRight className="h-[19px] w-[19px]" strokeWidth={3} />
                  </>
                )}
              </button>
              <p className="text-center text-[12px] font-semibold text-stone">
                O PIX do spray aparece nesta mesma tela, na hora.
              </p>
              <button
                type="button"
                onClick={decline}
                disabled={phase === "generating"}
                className="w-full h-12 rounded-2xl border border-ink/15 text-[13.5px] font-bold text-stone hover:text-ink hover:border-ink/30 transition-colors disabled:opacity-60"
              >
                Não, obrigado — seguir para o meu pedido
              </button>
              <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-stone/80 pt-0.5">
                <Lock className="h-3 w-3" />
                Seu pedido anterior já está garantido
              </p>
            </div>
          </main>
        )}

      </div>
    </div>
  );
};

export default PostSell;
