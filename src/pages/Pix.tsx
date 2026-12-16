import { useEffect, useMemo, useState } from "react";
import { Price } from "@/components/ui/price";
import { RefundLink } from "@/components/RefundLink";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, Clock, ShieldCheck, MapPin, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, offers, UPSELL_BOTTLE, UPSELL_KIT, ORDER_BUMPS_ENABLED, brushImage, colorsSummary, baseOrderColors, kitOrderLabel, UPSELL_KIT5, fiveOrderLabel } from "@/data/product";
import { toast } from "sonner";
import { clearSelection } from "@/lib/checkoutStore";
import { logClientError } from "@/lib/errorLog";
import { readPixHandoff, clearPixHandoff } from "@/lib/pixHandoff";
import { saveIdentity } from "@/lib/identity";
import { trackFunnel } from "@/lib/funnel";
import { mirrorServerEvent } from "@/lib/pixel";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";

// Purchase e AddPaymentInfo NASCEM no servidor (generate-pix / webhook do
// gateway). Aqui o navegador apenas ESPELHA o AddPaymentInfo com o mesmo
// event_id — o Meta deduplica e fica com o sinal de melhor qualidade.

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
  customer_name: string;
  customer_email: string;
  address_street: string;
  address_number: string;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
  cep: string;
  pix_code: string | null;
  pix_qr_image: string | null;
  status: string;
  created_at: string;
}

const Pix = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [seconds, setSeconds] = useState(15 * 60);
  const [paid, setPaid] = useState(false);
  // Quando o gateway não devolve o PIX, o cliente ficava olhando um spinner
  // infinito e um botão de copiar que não fazia nada — perda de venda silenciosa.
  const [pixFailed, setPixFailed] = useState(false);
  const [pixRetrying, setPixRetrying] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [localQr, setLocalQr] = useState<string | null>(null);

  useEffect(() => {
    let canceled = false;
    setLocalQr(null);
    if (order?.pix_code) {
      void QRCode.toDataURL(order.pix_code, { width: 256, margin: 1, errorCorrectionLevel: "M" })
        .then(image => { if (!canceled) { setLocalQr(image); setQrFailed(false); } })
        .catch(() => { /* the copy-and-paste code remains available */ });
    }
    return () => { canceled = true; };
  }, [order?.pix_code]);

  const getToken = useMemo(() => () => {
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

  useEffect(() => {
    document.title = "Pagamento PIX — Vivenpro";
    clearSelection();
  }, []);

  // Funil: chegada na tela do PIX (liga a sessão ao pedido, o que permite
  // medir a conversão real visitante -> pago).
  useEffect(() => {
    if (!orderId) return;
    trackFunnel({ step: "pix_view", orderId });
  }, [orderId]);

  // Espelho do AddPaymentInfo enviado pelo generate-pix (event_id `api_<pedido>`).
  useEffect(() => {
    if (!order?.id) return;
    void mirrorServerEvent(
      "AddPaymentInfo",
      {
        currency: "BRL",
        value: Number((order.amount_cents / 100).toFixed(2)),
        content_type: "product",
        content_ids: [order.offer_type],
        num_items: order.quantity,
        order_id: order.id,
      },
      `api_${order.id}`,
    );
  }, [order?.id, order?.amount_cents, order?.offer_type, order?.quantity]);

  // AddPaymentInfo is fired server-side by generate-pix (CAPI) and mirrored above.

  // Poll for payment confirmation; Purchase is fired server-side by fruitfy-webhook/veopag-webhook (CAPI).
  useEffect(() => {
    if (!orderId || paid) return;
    const token = getToken();
    if (!token) return;
    let inFlight = false;
    let stopped = false;
    const interval = setInterval(async () => {
      if (inFlight || stopped) return;
      inFlight = true;
      try {
        const { data, error } = await supabase.functions.invoke("get-order", {
          body: { order_id: orderId, access_token: token }, timeout: 12_000,
        });
        if (stopped || error || !data || data.error) return;
        setOrder(data as OrderRow);
        if (data.pix_code) setPixFailed(false);
        if (["canceled", "cancelled", "refunded"].includes(data.status)) {
          clearInterval(interval);
          clearPixHandoff(orderId);
          return;
        }
        if (data.status === "paid") {
          clearInterval(interval);
          setPaid(true);
          clearPixHandoff(orderId);
          const showPostSell = ORDER_BUMPS_ENABLED && data.upsell_kit_flash === true && data.upsell_spray !== true;
          const dest = showPostSell ? "/pos-venda" : "/obrigado";
          navigate(`${dest}/${data.id}?t=${encodeURIComponent(token)}`, { replace: true });
        }
      } catch { /* next poll recovers a transient network failure */ }
      finally { inFlight = false; }
    }, 5000);
    return () => { stopped = true; clearInterval(interval); };
  }, [orderId, paid, navigate, getToken]);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    const token = getToken();

    // Caminho rápido: o checkout já recebeu o PIX na resposta de create-order.
    // Mostramos imediatamente e revalidamos com get-order em background.
    const handoff = readPixHandoff(orderId);
    if (handoff) {
      setOrder(handoff as unknown as OrderRow);
      setLoading(false);
    }

    (async () => {
      try {
        if (!token) {
          if (!handoff) {
            toast.error("Link sem chave de acesso", {
              description: "Use o link enviado no seu e-mail ou consulte pelo CPF em Rastreio.",
            });
            setLoading(false);
          }
          return;
        }
        // Falha de rede na primeira chamada era o motivo do "Pedido não
        // encontrado" aparecer para cliente com pedido válido. Tentamos duas
        // vezes antes de desistir.
        let data: unknown = null;
        let error: { message?: string } | null = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await supabase.functions.invoke("get-order", {
            body: { order_id: orderId, access_token: token }, timeout: 12_000,
          });
          if (cancelled) return;
          data = res.data;
          error = res.error;
          const failed = !!res.error || !res.data || (res.data as { error?: string }).error;
          if (!failed) break;
          if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
        }
        if (cancelled) return;
        if (error || !data || (data as { error?: string }).error) {
          logClientError({
            scope: "order_lookup",
            severity: "warn",
            message: error?.message || (data as { error?: string } | null)?.error || "Pedido não encontrado",
            orderId: orderId ?? null,
          });
          if (!handoff) {
            toast.error("Não conseguimos consultar seu pedido agora", { description: "Seu pedido continua salvo. Tente abrir o link novamente." });
            setLoading(false);
          }
          return;
        }
        let row = data as OrderRow;
        if (row.status === "paid") {
          setPaid(true);
          clearPixHandoff(orderId);
          const showPostSell = ORDER_BUMPS_ENABLED && row.upsell_kit_flash === true && row.upsell_spray !== true;
          navigate(`${showPostSell ? "/pos-venda" : "/obrigado"}/${row.id}?t=${encodeURIComponent(token)}`, { replace: true });
          return;
        }
        if (["canceled", "cancelled", "refunded"].includes(row.status)) {
          clearPixHandoff(orderId);
          setOrder(row);
          return;
        }
        if (!row.pix_code && handoff?.pix_code) {
          row = { ...row, pix_code: handoff.pix_code, pix_qr_image: handoff.pix_qr_image };
        }

        if (!row.pix_code) {
          const { data: pixData, error: pixErr } = await supabase.functions.invoke("generate-pix", {
            body: { order_id: orderId }, timeout: 50_000,
          });
          if (!pixErr && pixData?.pix_code) {
            row = { ...row, pix_code: pixData.pix_code, pix_qr_image: pixData.pix_qr_image };
          } else if (pixData?.pix_pending) {
            // An overlapping request owns generation; polling will read its saved code.
            setPixFailed(true);
          } else {
            // PIX não gerou: é a perda de venda mais grave do funil.
            // Além de registrar, avisamos o cliente e oferecemos "tentar de novo".
            setPixFailed(true);
            toast.error("Não conseguimos gerar seu PIX agora", {
              description: "Toque em \"Gerar PIX novamente\" — leva alguns segundos.",
            });
            logClientError({
              scope: "pix_generate",
              message: pixErr?.message || (pixData as { error?: string } | null)?.error || "PIX não gerado",
              details: { details: (pixData as { details?: unknown } | null)?.details ?? null },
              orderId: orderId ?? null,
            });
          }
        }
        // Reabrir o link do PIX em outro navegador/aba é comum (cliente volta
        // pelo e-mail). Repopular a identidade aqui garante match quality alta
        // também nesses eventos.
        saveIdentity({
          name: row.customer_name,
          email: row.customer_email,
          city: row.address_city,
          state: row.address_state,
          cep: row.cep,
        });
        if (!cancelled) setOrder(row);

      } catch (error) {
        if (!cancelled) {
          setPixFailed(true);
          logClientError({ scope: "order_lookup", message: error instanceof Error ? error.message : "Falha de conexão", orderId });
          toast.error("Não conseguimos conectar agora", { description: "Seu pedido continua salvo. Tente novamente." });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [orderId, getToken, navigate]);

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  // Navegadores internos (Instagram/Facebook) e contextos não seguros bloqueiam
  // navigator.clipboard. Sem plano B o cliente não consegue copiar o PIX e a venda
  // se perde, então caímos para o textarea + execCommand e, em último caso,
  // selecionamos o código na tela para o cliente copiar manualmente.
  const legacyCopy = (text: string) => {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "0";
      ta.style.left = "0";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const selectCodeOnScreen = () => {
    try {
      const el = document.getElementById("pix-code-text");
      if (!el) return false;
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      return true;
    } catch {
      return false;
    }
  };

  /** Nova tentativa manual de gerar o PIX quando o gateway falhou. */
  const retryPix = async () => {
    if (!orderId || pixRetrying) return;
    setPixRetrying(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-pix", {
        body: { order_id: orderId }, timeout: 50_000,
      });
      if (!error && data?.pix_code) {
        setOrder((prev) => (prev ? { ...prev, pix_code: data.pix_code, pix_qr_image: data.pix_qr_image } : prev));
        setPixFailed(false);
        toast.success("PIX gerado!");
        return;
      }
      if (data?.pix_pending) {
        toast.info("Seu PIX está sendo preparado", { description: "Aguarde alguns segundos; o código aparecerá aqui." });
        return;
      }
      logClientError({
        scope: "pix_generate",
        message: error?.message || (data as { error?: string } | null)?.error || "PIX nao gerado (nova tentativa manual)",
        orderId: orderId ?? null,
      });
      toast.error("Ainda não foi possível gerar o PIX", {
        description: "Tente novamente em instantes ou responda ao e-mail do pedido.",
      });
    } catch {
      toast.error("Não conseguimos conectar agora", { description: "Seu pedido continua salvo. Tente novamente." });
    } finally {
      setPixRetrying(false);
    }
  };

  const copy = async () => {
    if (!order?.pix_code) {
      void retryPix();
      return;
    }
    const code = order.pix_code;
    trackFunnel({ step: "pix_copy", orderId: order.id, valueCents: order.amount_cents, offerType: order.offer_type });

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        toast.success("Código PIX copiado!");
        setTimeout(() => setCopied(false), 2000);
        return;
      }
    } catch {
      /* segue para o fallback abaixo */
    }

    if (legacyCopy(code)) {
      setCopied(true);
      toast.success("Código PIX copiado!");
      setTimeout(() => setCopied(false), 2000);
      return;
    }

    if (selectCodeOnScreen()) {
      toast.info("Código selecionado", {
        description: "Toque e segure sobre o código e escolha \"Copiar\".",
      });
      return;
    }

    logClientError({
      scope: "pix_copy",
      severity: "warn",
      message: "Cliente não conseguiu copiar o código PIX (clipboard bloqueado)",
      orderId: order?.id ?? null,
    });
    toast.error("Não foi possível copiar automaticamente", {
      description: "Selecione o código PIX na tela e copie manualmente.",
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-soft flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-stone">
          <Loader2 className="h-8 w-8 animate-spin text-terracotta" />
          <p className="text-sm font-medium">Preparando seu PIX...</p>
        </div>
      </div>
    );
  }

  // Sem token válido (link reaberto em navegador que apagou o storage) o pedido
  // continua existindo — direcionamos para o e-mail e para o rastreio em vez de
  // deixar o cliente numa tela sem saída.
  if (!order) {
    return (
      <div className="min-h-screen bg-surface-soft flex items-center justify-center px-5">
        <div className="text-center max-w-sm space-y-4">
          <h1 className="font-display font-black text-3xl">Não conseguimos abrir este link</h1>
          <p className="text-stone text-sm">
            Se você já finalizou o pedido, ele está salvo. Enviamos o código PIX e o link de
            pagamento para o seu e-mail — confira também a caixa de spam.
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="outline" onClick={() => window.location.reload()}>Tentar abrir novamente</Button>
            <Link
              to="/rastreio"
              className="inline-block bg-terracotta text-primary-foreground px-6 py-3 rounded-2xl font-display font-bold shadow-press press"
            >
              Consultar meu pedido pelo CPF
            </Link>
            <Link to="/" className="text-sm font-bold text-cobalt underline">
              Voltar para o início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (["canceled", "cancelled", "refunded"].includes(order.status)) {
    return <div className="flex min-h-screen items-center justify-center bg-background px-5"><main className="max-w-sm space-y-5 text-center"><h1 className="font-display text-3xl font-bold">{order.status === "refunded" ? "Pedido reembolsado" : "Pedido cancelado"}</h1><p className="text-sm text-muted-foreground">Não efetue o pagamento deste pedido. Acompanhe sua solicitação de cancelamento e reembolso.</p><RefundLink code={order.id.slice(0, 8)} token={getToken() ?? undefined} className="w-full" /></main></div>;
  }

  const offer = offers.find(o => o.id === order.offer_type) ?? offers.find(o => o.quantity === order.quantity);
  const firstName = order.customer_name.split(" ")[0];

  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen relative shadow-paper-lg pb-12">
        {/* Header */}
        <header className="bg-background border-b border-ink/10 px-5 py-4 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-1.5 text-sm font-medium text-foreground/80 hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Início
          </Link>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-pix/10 border border-pix/20">
            <span className="h-1.5 w-1.5 rounded-full bg-pix animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-pix">
              Aguardando pagamento
            </span>
          </div>
        </header>

        <main className="px-5 py-6 space-y-5">
          {/* Title */}
          <div className="text-center animate-pop-in">
            <p className="eyebrow text-terracotta mb-3">
              quase lá, {firstName}!
            </p>
            <h1 className="font-display font-bold text-[36px] leading-[1] tracking-tight">
              Pague seu <span className="italic text-moss">PIX</span>
            </h1>
            <p className="text-sm text-stone mt-3">
              Pague <strong className="text-ink">{formatBRL(order.amount_cents)}</strong> e receba seu Vivenpro em casa.
            </p>
          </div>

          {/* PIX Card */}
          <div className="bg-card border-2 border-ink rounded-[2rem] p-6 shadow-paper-lg relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-honey-soft rounded-bl-full -mr-8 -mt-8 opacity-60" />

            <div className="relative space-y-5">
              {/* timer */}
              <div className="flex items-center justify-center gap-2 text-sm">
                <Clock className="h-4 w-4 text-stone" />
                <span className="text-stone">Expira em</span>
                <span className="font-mono font-black text-ink">{mm}:{ss}</span>
              </div>

              {/* QR */}
              <div className="flex justify-center">
                <div className="rounded-2xl bg-background p-4 shadow-paper border-2 border-ink/10">
                  {(localQr || order.pix_qr_image) && !qrFailed ? (
                    <img loading="lazy" decoding="async"
                      src={localQr ?? order.pix_qr_image ?? ""}
                      onError={() => setQrFailed(true)}
                      alt="QR Code PIX"
                      width={232}
                      height={232}
                      className="h-[232px] w-[232px] max-w-full object-contain"
                    />
                  ) : (
                    <div className="h-[232px] w-[232px] max-w-full flex flex-col items-center justify-center gap-2 text-stone text-center px-3">
                      {order.pix_code ? <p className="text-xs font-medium">Você pode pagar usando o código PIX abaixo.</p> : pixFailed && !pixRetrying ? (
                        <p className="text-xs font-medium">
                          O QR Code não carregou. Toque no botão abaixo para gerar de novo.
                        </p>
                      ) : (
                        <Loader2 className="h-8 w-8 animate-spin" />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* PIX code */}
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone text-center">
                  Ou copie o código PIX
                </p>
                <div
                  id="pix-code-text"
                  className="rounded-xl bg-surface-warm border border-ink/10 px-3 py-2.5 text-[11px] font-mono break-all max-h-20 overflow-hidden select-all"
                >
                  {order.pix_code ?? "Gerando seu código PIX..."}
                </div>
                <button
                  type="button"
                  onClick={order.pix_code ? copy : retryPix}
                  disabled={pixRetrying}
                  className="w-full h-13 py-4 rounded-2xl bg-pix text-pix-foreground font-display font-bold shadow-paper press-sm flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {pixRetrying ? (
                    <><Loader2 className="h-5 w-5 animate-spin" /> Gerando PIX...</>
                  ) : !order.pix_code ? (
                    <><RefreshCw className="h-5 w-5" /> Gerar PIX novamente</>
                  ) : (
                    <>{copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}{copied ? "Copiado!" : "Copiar código PIX"}</>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Steps */}
          <div className="bg-moss-soft border border-moss/20 rounded-2xl p-5">
            <p className="font-display font-bold text-sm mb-3 text-moss">Como pagar</p>
            <ol className="space-y-2.5 text-sm text-foreground/85">
              {[
                "Abra o app do seu banco",
                "Escolha pagar via PIX (QR Code ou copia e cola)",
                "Confirme o valor e finalize. Pronto!",
              ].map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="h-5 w-5 rounded-full bg-moss text-primary-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Order details */}
          <div className="bg-card border border-ink/10 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 rounded-xl bg-honey-soft flex items-center justify-center overflow-hidden border border-ink/10">
                <img loading="lazy" decoding="async" src={offer?.image ?? offers[0].image} alt={offer?.title ?? "Produto comprado"} className="h-full w-full object-contain p-1" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-display font-bold text-sm leading-tight">
                  {offer?.title ?? "Pedido"}
                </p>
                <p className="text-xs text-stone">
                  {colorsSummary(baseOrderColors(order)) || offer?.subtitle || "Guarda-chuva dobrável Vivenpro"}
                </p>
              </div>
              <Price cents={order.amount_cents} size="md" className="text-terracotta" />
            </div>

            {(order.brush_units ?? 0) > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-lilac-soft px-2.5 py-2">
                <img src={brushImage(order.brush_units!)} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink">
                  + {order.brush_units === 1 ? "1 escova lingual" : `${order.brush_units} escovas linguais`}
                </p>
                {order.brush_cents ? <p className="text-[11px] font-bold text-primary">{formatBRL(order.brush_cents)}</p> : null}
              </div>
            )}

            {order.upsell_kit && (
              <div className="flex items-center gap-2 border-t border-border pt-3">
                <p className="min-w-0 flex-1 text-xs font-bold text-foreground">{kitOrderLabel(order)}</p>
                <p className="shrink-0 text-xs font-bold text-primary">{formatBRL(order.upsell_kit_flash ? UPSELL_KIT.flashPriceCents : UPSELL_KIT.priceCents)}</p>
              </div>
            )}

            {order.upsell_kit5 && (
              <div className="flex items-center gap-2 border-t border-border pt-3">
                <p className="min-w-0 flex-1 text-xs font-bold text-foreground">{fiveOrderLabel(order)}</p>
                <p className="shrink-0 text-xs font-bold text-primary">{formatBRL(order.upsell_kit5_flash ? UPSELL_KIT5.flashPriceCents : UPSELL_KIT5.priceCents)}</p>
              </div>
            )}

            {order.upsell_bottle && (
              <div className="flex items-center gap-2 rounded-xl border border-lilac/40 bg-lilac/10 px-3 py-2">
                <span className="text-sm">✨</span>
                <p className="flex-1 text-[11px] font-bold text-ink">{UPSELL_BOTTLE.label.replace(/^\+\s*/, "+ ")}</p>
                <p className="text-[11px] font-bold text-terracotta">{formatBRL(UPSELL_BOTTLE.priceCents)}</p>
              </div>
            )}

            <div className="border-t border-ink/10 pt-3 flex items-start gap-2 text-xs text-stone">
              <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <p>
                Entrega em <strong className="text-ink">{order.address_street}, {order.address_number}</strong>
                {" — "}{order.address_neighborhood}, {order.address_city}/{order.address_state}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-[11px] text-stone">
            <ShieldCheck className="h-3.5 w-3.5 text-moss" />
            Pedido <span className="font-mono">#{order.id.slice(0, 8)}</span> · pagamento processado com segurança
          </div>
        </main>
      </div>
    </div>
  );
};

export default Pix;
