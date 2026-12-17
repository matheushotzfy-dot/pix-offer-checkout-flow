import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Price } from "@/components/ui/price";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ShieldCheck, Lock, Truck } from "lucide-react";
import { offers, formatBRL, OfferType, UPSELL_BOTTLE, UPSELL_KIT, UPSELL_SPRAY, ORDER_BUMPS_ENABLED, KIT_BUMP_ENABLED, PRODUCT, BRUSH_OFFERS_ENABLED, BRUSH_BUMP_CENTS, BRUSH_SINGLE_CENTS, BRUSH_OLD_UNIT_CENTS, brushImage, brushLine, flashFor, type BrushMode, normalizeColors, colorsSummary, umbrellaOrderColors, UMBRELLA_BUMP_ID, type ColorId } from "@/data/product";
import { flashKitsFor, UPSELL_KIT5, type FlashKitId } from "@/data/product";
import { FlashKitsOffer } from "@/components/checkout/FlashKitsOffer";
import { ColorPicker } from "@/components/checkout/ColorPicker";
import { BrushBump } from "@/components/checkout/BrushBump";
import { UpsellBottle } from "@/components/checkout/UpsellBottle";
import { UpsellKitRitual } from "@/components/checkout/UpsellKitRitual";
import { FlashOffer, FlashOfferContent } from "@/components/checkout/FlashOffer";

import { readSelection, saveSelection } from "@/lib/checkoutStore";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { CheckoutFormValues, cleanDigits, getShipping, maskPhone } from "@/lib/checkout";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { capiTrack, getFbCookies, sessionEventSuffix } from "@/lib/pixel";
import { readUtms } from "@/lib/utmStore";
import { logUpsellEvent } from "@/lib/upsellTracking";
import { trackFunnel, watchScrollDepth } from "@/lib/funnel";
import { logClientError } from "@/lib/errorLog";
import { savePixHandoff, warmOrderFunctions } from "@/lib/pixHandoff";
import { getVisitorId, saveIdentity } from "@/lib/identity";
import { isTestMode } from "@/lib/testMode";


const Checkout = () => {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<OfferType>(() => {
    // Links de anúncio podem abrir direto o combo (?offer=trio). O que veio na
    // URL tem prioridade sobre a última escolha salva no navegador.
    if (typeof window !== "undefined") {
      const fromUrl = new URLSearchParams(window.location.search).get("offer");
      if (fromUrl && offers.some((o) => o.id === fromUrl)) return fromUrl as OfferType;
    }
    const stored = readSelection();
    return stored?.offerId ?? "single";
  });
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);
  const [upsell, setUpsell] = useState(false);
  /** Trio estampado por R$ 39,99 na tela de dados. */
  const [kit, setKit] = useState(false);
  /** Order bump 3: 5 estampados por R$ 49,99 na tela de dados. */
  const [kit5, setKit5] = useState(false);
  /** Relâmpago oferece somente o trio, quando ainda não foi adicionado. */
  const [flashKits, setFlashKits] = useState<FlashKitId[] | null>(null);
  /**
   * Oferta única exibida depois de "Gerar PIX":
   *  - quem ADICIONOU o kit vê a Oferta Dois (Spray Firminha R$ 19,99);
   *  - quem NÃO adicionou vê o mesmo kit como relâmpago por R$ 19,99.
   */
  const [flashKind, setFlashKind] = useState<"kit" | "spray" | null>(null);
  const [pendingValues, setPendingValues] = useState<CheckoutFormValues | null>(null);

  const offer = useMemo(() => (offers.find((o) => o.id === selected) ?? offers[0]), [selected]);

  /** Cor de cada guarda-chuva. Estado derivado: sempre 1 cor por unidade da oferta. */
  const [colorsRaw, setColors] = useState<ColorId[]>([]);
  const colors = useMemo(() => normalizeColors(colorsRaw, offer.quantity), [colorsRaw, offer.quantity]);

  /**
   * Escova lingual: "bump" (N escovas = N géis) ou "single" (só 1 escova, a
   * partir de 2 géis). Excludentes. A relâmpago depois de "Gerar PIX" segue
   * `flashFor`: nunca aparece para quem marcou o item extra.
   */
  const [brushChoiceRaw, setBrushChoice] = useState<"none" | "bump" | "single">("none");
  // Estado derivado: "só 1 escova" não existe no kit de 1 gel.
  const brushChoice = brushChoiceRaw === "single" && offer.quantity < 2 ? "none" : brushChoiceRaw;
  const brushChoiceLine = BRUSH_OFFERS_ENABLED ? brushLine(offer.quantity, brushChoice) : null;
  const [brushFlash, setBrushFlash] = useState<ReturnType<typeof flashFor>>(null);

  /** Total do carrinho sem frete (combo base + frasco extra + kit). */
  const cartCents =
    offer.priceCents +
    (upsell ? UPSELL_BOTTLE.priceCents : 0) +
    (kit ? UPSELL_KIT.priceCents : 0) +
    (kit5 ? UPSELL_KIT5.priceCents : 0) +
    (brushChoiceLine?.cents ?? 0);

  const flashContent: FlashOfferContent | null = useMemo(() => {
    if (brushFlash) {
      const units = brushFlash.units;
      const isSingleFlash = brushFlash.kind === "single_flash";
      return {
        kicker: "Oferta relâmpago",
        title: isSingleFlash ? `+ ${units} escovas linguais` : units === 1 ? "Escova lingual dupla face" : `${units} escovas linguais`,
        description: isSingleFlash
          ? "Leve mais 3 escovas para a família inteira com desconto."
          : units === 1 ? "A escova certa para usar com o seu gel." : `Uma escova para cada gel do seu pedido.`,
        image: brushImage(units),
        imageAlt: `${units} escova(s) lingual(is)`,
        priceCents: brushFlash.cents,
        oldPriceCents: BRUSH_OLD_UNIT_CENTS * units,
        items: ["Dupla face: escova + raspador", "Silicone macio, sem ânsia", "Vai junto no mesmo frete"],
      };
    }
    if (flashKind === "kit") {
      return {
        kicker: "Oferta relâmpago",
        title: UPSELL_KIT.shortLabel,
        description: UPSELL_KIT.description,
        image: UPSELL_KIT.image,
        imageAlt: UPSELL_KIT.shortLabel,
        priceCents: UPSELL_KIT.flashPriceCents,
        oldPriceCents: UPSELL_KIT.oldPriceCents,
        items: UPSELL_KIT.items,
      };
    }
    if (flashKind === "spray") {
      return {
        kicker: "Oferta especial",
        title: UPSELL_SPRAY.shortLabel,
        description: UPSELL_SPRAY.description,
        image: UPSELL_SPRAY.image,
        imageAlt: UPSELL_SPRAY.shortLabel,
        priceCents: UPSELL_SPRAY.priceCents,
        oldPriceCents: UPSELL_SPRAY.oldPriceCents,
        items: [...UPSELL_SPRAY.items, "Vai junto no mesmo frete"],
      };
    }
    return null;
  }, [flashKind, brushFlash]);


  useEffect(() => {
    saveSelection({ offerId: selected });
  }, [selected]);

  useEffect(() => {
    document.title = `Finalizar compra · ${offer.title} — ${PRODUCT.name}`;
  }, [offer]);

  // Funil: abertura da tela de dados + rolagem/saída desta etapa.
  useEffect(() => {
    trackFunnel({ step: "checkout_view", offerType: offer.id, valueCents: offer.priceCents });
    return watchScrollDepth("checkout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ViewContent do checkout: sinaliza intenção real de compra (Pixel + CAPI,
  // mesmo event_id, contado uma única vez pelo Meta). Uma vez por sessão.
  useEffect(() => {
    void capiTrack(
      "ViewContent",
      {
        currency: "BRL",
        value: Number((offer.priceCents / 100).toFixed(2)),
        content_type: "product",
        content_name: `Checkout · ${offer.title}`,
        content_ids: [offer.id],
        contents: [{ id: offer.id, quantity: offer.quantity, item_price: Number((offer.unitCents / 100).toFixed(2)) }],
        num_items: offer.quantity,
      },
      { eventId: `vc_checkout_${offer.id}_${sessionEventSuffix()}` },
    );
    // InitiateCheckout ao abrir o checkout (Pixel + CAPI, mesmo event_id).
    void capiTrack(
      "InitiateCheckout",
      {
        currency: "BRL",
        value: Number((offer.priceCents / 100).toFixed(2)),
        content_type: "product",
        content_ids: [offer.id],
        contents: [{ id: offer.id, quantity: offer.quantity, item_price: Number((offer.unitCents / 100).toFixed(2)) }],
        num_items: offer.quantity,
      },
      { eventId: `ic_checkout_${offer.id}_${sessionEventSuffix()}` },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.id]);


  interface Extras {
    /** Kit Ritual aceito na oferta relâmpago (R$ 19,99) depois de "Gerar PIX". */
    kitFlash: boolean;
    /** Kit de 5 estampados aceito na relâmpago (R$ 29,99). */
    kit5Flash?: boolean;
    /** Oferta Dois — Spray Firminha (R$ 19,99) aceita depois de "Gerar PIX". */
    spray: boolean;
  }

  const createOrder = async (
    values: CheckoutFormValues,
    extras: Extras = { kitFlash: false, spray: false },
    brushFlashAccepted = false,
  ) => {
    if (submissionLock.current) return;
    submissionLock.current = true;
    setSubmitting(true);
    try {
      const brushMode: BrushMode = !BRUSH_OFFERS_ENABLED
        ? "none"
        : brushChoice === "bump"
          ? "bump"
          : brushChoice === "single"
            ? (brushFlashAccepted ? "single_flash" : "single")
            : (brushFlashAccepted ? "bump_flash" : "none");
      const brush = brushLine(offer.quantity, brushMode) ?? { mode: "none" as const, units: 0, cents: 0 };
      const shipping = getShipping(values.shipping_method);
      const upsellCents = upsell ? UPSELL_BOTTLE.priceCents : 0;
      const kitCents = kit ? UPSELL_KIT.priceCents : extras.kitFlash ? UPSELL_KIT.flashPriceCents : 0;
      const hasKit5 = kit5 || extras.kit5Flash === true;
      const kit5Cents = kit5 ? UPSELL_KIT5.priceCents : extras.kit5Flash ? UPSELL_KIT5.flashPriceCents : 0;
      const sprayCents = extras.spray ? UPSELL_SPRAY.priceCents : 0;
      const totalCents = offer.priceCents + upsellCents + kitCents + kit5Cents + sprayCents + brush.cents + shipping.priceCents;

      const { fbp, fbc } = getFbCookies();
      const utms = readUtms();

      const hasExtra = kit || extras.kitFlash;
      const purchasedColors = umbrellaOrderColors(colors, offer.quantity, hasExtra, UMBRELLA_BUMP_ID, hasKit5);
      const purchasedQuantity = offer.quantity + (upsell ? 1 : 0) + (hasExtra ? 3 : 0) + (hasKit5 ? UPSELL_KIT5.quantity : 0);
      const payload = {
        offer_type: offer.id,
        quantity: purchasedQuantity,
        upsell_bottle: upsell,
        upsell_clarinha: false,
        upsell_kit: kit || extras.kitFlash,
        upsell_kit_flash: extras.kitFlash,
        upsell_kit5: hasKit5,
        upsell_kit5_flash: !kit5 && extras.kit5Flash === true,
        upsell_spray: extras.spray,
        brush_mode: brush.mode,
        colors: purchasedColors,
        kit_offer_id: UMBRELLA_BUMP_ID,
        amount_cents: totalCents,


        customer_name: values.customer_name.trim(),
        customer_email: values.customer_email.trim().toLowerCase(),
        customer_cpf: cleanDigits(values.customer_cpf),
        customer_phone: cleanDigits(maskPhone(values.customer_phone)),
        cep: cleanDigits(values.cep),
        address_street: values.address_street.trim(),
        address_number: (values.address_number || "").trim() || "S/N",
        address_complement: values.address_complement?.trim() || null,
        address_neighborhood: values.address_neighborhood.trim(),
        address_city: values.address_city.trim(),
        address_state: values.address_state.trim().toUpperCase(),
        fbp: fbp ?? null,
        fbc: fbc ?? null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        source_url: typeof window !== "undefined" ? window.location.href : null,
        // Liga o pedido à sessão do navegador (external_id unificado no Meta)
        // e marca compras de teste (`?test=1`) para ficarem fora da UTMify.
        visitor_id: getVisitorId(),
        is_test: isTestMode(),
        ...utms,
      };

      // Guarda a identidade localmente para que os próximos eventos client-side
      // (AddToCart do upsell, PageView do PIX/obrigado) também levem
      // email/telefone/CPF/nome/CEP e subam a match quality no Meta.
      saveIdentity({
        name: payload.customer_name,
        email: payload.customer_email,
        phone: payload.customer_phone,
        cpf: payload.customer_cpf,
        city: payload.address_city,
        state: payload.address_state,
        cep: payload.cep,
      });

      // AddPaymentInfo sai do servidor quando o PIX é gerado (id `api_<pedido>`).

      // O banco/gateway pode dar timeout momentâneo (522/500). Em vez de devolver
      // o erro para o cliente — que perderia o formulário preenchido — tentamos

      // até 3 vezes com backoff curto antes de desistir.
      
      type CreateOrderResult = {
        order_id?: string;
        access_token?: string;
        pix_code?: string | null;
        pix_qr_image?: string | null;
        amount_cents?: number;
        error?: string;
      };
      let data: CreateOrderResult | null = null;
      let lastError: unknown = null;

      for (let attempt = 1; attempt <= 3; attempt++) {
        const res = await supabase.functions.invoke("create-order", { body: payload, timeout: 55_000 });
        let resData = res.data as CreateOrderResult | null;
        // Older deployed functions can return a saved order inside an HTTP error.
        if (!resData && res.error?.context instanceof Response) {
          try { resData = await res.error.context.clone().json() as CreateOrderResult; } catch { /* network error */ }
        }
        if (resData?.order_id && resData.access_token) {
          data = resData;
          lastError = null;
          break;
        }
        lastError = new Error(resData?.error || "Não conseguimos conectar agora. Seus dados continuam preenchidos; tente novamente.");
        // Cada tentativa falha é registrada: mostra no painel se estamos
        // perdendo venda por erro do gateway/rede antes do PIX aparecer.
        logClientError({
          scope: "create_order",
          severity: attempt < 3 ? "warn" : "error",
          message: (lastError as Error)?.message || "Falha ao criar pedido",
          details: { attempt, offer: offer.id, upsell, amount_cents: totalCents, shipping: values.shipping_method },
        });
        // Validation does not improve with retry; 5xx and rate limits can recover.
        const status = res.error?.context instanceof Response ? res.error.context.status : null;
        if (resData?.error && (!res.error || (status !== null && status >= 400 && status < 500 && status !== 429))) break;
        if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 1200));
      }

      if (!data?.order_id) throw lastError ?? new Error("Falha ao criar pedido");

      // Fecha o micro-funil do order bump: com ou sem frasco extra, com o
      // pedido vinculado — permite medir take rate, ticket médio e conversão.
      trackFunnel({
        step: "checkout_submit",
        offerType: offer.id,
        valueCents: totalCents,
        orderId: data.order_id,
        props: {
          upsell_bottle: upsell,
          upsell_clarinha: false,
          upsell_kit: kit || extras.kitFlash,
          upsell_kit_flash: extras.kitFlash,
        upsell_kit5: hasKit5,
        upsell_kit5_flash: !kit5 && extras.kit5Flash === true,
          upsell_spray: extras.spray,
          brush_mode: brush.mode,
          brush_units: brush.units,
          colors: colorsSummary(purchasedColors),
          bump_offer_id: UMBRELLA_BUMP_ID,
          shipping: values.shipping_method,
        },
      });

      logUpsellEvent({
        stage: "checkout_submit",
        offerType: offer.id,
        upsellActive: upsell,
        clarinhaActive: false,
        amountCents: totalCents,
        orderId: data.order_id,
      });

      if (data.access_token) {
        try { sessionStorage.setItem(`order_token:${data.order_id}`, data.access_token); } catch {}
        try { localStorage.setItem(`order_token:${data.order_id}`, data.access_token); } catch {}
      }

      // O PIX já veio nessa resposta: guardamos o snapshot para a página /pix
      // renderizar na hora, sem esperar get-order/generate-pix de novo.
      if (data.pix_code) {
        savePixHandoff({
          id: data.order_id,
          amount_cents: data.amount_cents ?? totalCents,
          quantity: purchasedQuantity,
          offer_type: offer.id,
          upsell_bottle: upsell,
          upsell_clarinha: false,
          upsell_kit: kit || extras.kitFlash,
          upsell_kit_flash: extras.kitFlash,
        upsell_kit5: hasKit5,
        upsell_kit5_flash: !kit5 && extras.kit5Flash === true,
          upsell_spray: extras.spray,
          brush_units: brush.units,
          brush_cents: brush.cents,
          brush_mode: brush.mode,
          colors: purchasedColors,

          customer_name: payload.customer_name,
          customer_email: payload.customer_email,
          address_street: payload.address_street,
          address_number: payload.address_number,
          address_neighborhood: payload.address_neighborhood,
          address_city: payload.address_city,
          address_state: payload.address_state,
          cep: payload.cep,
          pix_code: data.pix_code,
          pix_qr_image: data.pix_qr_image ?? null,
          status: "pending",
          created_at: new Date().toISOString(),
        });
      }

      navigate(`/pix/${data.order_id}?t=${encodeURIComponent(data.access_token ?? "")}`, { replace: false });
    } catch (e: unknown) {
      console.error(e);
      const msg = e instanceof Error ? e.message : "Tente novamente em instantes";
      trackFunnel({ step: "order_error", offerType: offer.id, valueCents: cartCents, props: { message: msg.slice(0, 200) } });
      toast.error("Erro ao processar pedido", { description: msg });
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };

  /**
   * "Gerar PIX" abre SEMPRE uma oferta única antes do pagamento:
   *  - com o Kit no carrinho  -> Oferta Dois (Spray Firminha por R$ 19,99);
   *  - sem o Kit no carrinho  -> Kit Ritual relâmpago por R$ 19,99.
   * Qualquer resposta (aceitar/recusar) segue direto para o PIX.
   */
  const handleSubmit = useCallback((values: CheckoutFormValues) => {
    if (submissionLock.current || flashKits || flashKind || brushFlash) return;
    warmOrderFunctions();
    if (BRUSH_OFFERS_ENABLED) {
      const flash = flashFor(offer.quantity, brushChoice);
      if (!flash) {
        void createOrder(values);
        return;
      }
      setPendingValues(values);
      setBrushFlash(flash);
      logUpsellEvent({
        stage: flash.kind === "single_flash" ? "brush_single_flash_impression" : "brush_flash_impression",
        offerType: offer.id,
        upsellActive: brushChoice !== "none",
        amountCents: cartCents,
      });
      return;
    }
    // Order bumps desligados: segue direto para o PIX, sem oferta intermediária.
    if (!ORDER_BUMPS_ENABLED) {
      // O quinteto continua no checkout, mas nunca aparece na relâmpago.
      // Quem marcou o trio segue direto ao PIX, independentemente do quinteto.
      const remaining = flashKitsFor(KIT_BUMP_ENABLED, kit, kit5);
      if (remaining.length === 0) {
        void createOrder(values);
        return;
      }
      setPendingValues(values);
      setFlashKits(remaining);
      for (const id of remaining) {
        logUpsellEvent({ stage: id === "five" ? "kit5flash_impression" : "kitflash_impression", offerType: offer.id, upsellActive: upsell, amountCents: cartCents });
      }
      return;
    }
    const kind = kit ? "spray" : "kit";
    setPendingValues(values);
    setFlashKind(kind);
    logUpsellEvent({
      stage: kind === "spray" ? "spray_impression" : "kitflash_impression",
      offerType: offer.id,
      upsellActive: upsell,
      amountCents: cartCents,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer, upsell, kit, kit5, cartCents, brushChoice, colors, flashKits, flashKind, brushFlash]);

  const finishWithKits = (accepted: FlashKitId[]) => {
    const values = pendingValues;
    const shown = flashKits ?? [];
    if (!values || submissionLock.current) return;
    setPendingValues(null);
    for (const id of shown) {
      const yes = accepted.includes(id);
      logUpsellEvent({
        stage: id === "five" ? (yes ? "kit5flash_added" : "kit5flash_declined") : (yes ? "kitflash_added" : "kitflash_declined"),
        offerType: offer.id,
        upsellActive: upsell,
        amountCents: cartCents,
      });
    }
    setFlashKits(null);
    void createOrder(values, { kitFlash: accepted.includes("trio"), kit5Flash: accepted.includes("five"), spray: false });
  };

  const finishWithFlash = (accepted: boolean) => {
    const values = pendingValues;
    if (brushFlash) {
      if (!values) return;
      const single = brushFlash.kind === "single_flash";
      logUpsellEvent({
        stage: single
          ? (accepted ? "brush_single_flash_added" : "brush_single_flash_declined")
          : (accepted ? "brush_flash_added" : "brush_flash_declined"),
        offerType: offer.id,
        upsellActive: brushChoice !== "none",
        amountCents: cartCents + (accepted ? brushFlash.cents : 0),
      });
      setBrushFlash(null);
      void createOrder(values, undefined, accepted);
      return;
    }
    const kind = flashKind;
    if (!values || !kind) return;
    logUpsellEvent({
      stage: kind === "spray"
        ? (accepted ? "spray_added" : "spray_declined")
        : (accepted ? "kitflash_added" : "kitflash_declined"),
      offerType: offer.id,
      upsellActive: upsell,
      amountCents: cartCents,
    });
    setFlashKind(null);
    void createOrder(values, {
      kitFlash: kind === "kit" && accepted,
      spray: kind === "spray" && accepted,
    });
  };

  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen relative shadow-paper-lg">
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-xl border-b border-ink/10 px-5 py-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-1.5 text-sm font-medium text-foreground/80 hover:text-ink transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-moss-soft border border-moss/20">
              <Lock className="h-3 w-3 text-moss" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-moss">
                Checkout seguro
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {[
              { done: true },
              { done: false, active: true },
              { done: false },
            ].map((s, i) => (
              <div key={i} className="flex-1 flex items-center gap-2">
                <div className={`h-1.5 flex-1 rounded-full ${
                  s.done ? "bg-moss" : s.active ? "bg-terracotta" : "bg-ink/10"
                }`} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-stone">
            <span>Oferta ✓</span>
            <span className="text-terracotta">Dados</span>
            <span>Pagamento</span>
          </div>
        </header>

        <main className="px-5 py-6 pb-20 space-y-6">
          <div>
            <p className="eyebrow text-terracotta mb-2">você está</p>
            <h1 className="font-display font-bold text-[34px] leading-[1] tracking-tight">
              Quase lá<span className="text-terracotta">.</span>
            </h1>
            <p className="text-sm text-stone mt-2">
              Preencha seus dados e gere o PIX em segundos.
            </p>
          </div>

          {/* Order summary card */}
          <div className="bg-card border-2 border-ink rounded-[1.75rem] p-5 shadow-paper-lg relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-lilac-soft rounded-bl-full -mr-6 -mt-6 opacity-80" />

            <div className="relative flex items-center gap-4">
              <div className="h-20 w-20 rounded-2xl bg-gradient-glass flex items-center justify-center overflow-hidden border border-ink/10 shrink-0">
                <img loading="lazy" decoding="async" src={offer.image} alt={offer.title} className="h-full w-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.14em] text-cobalt/80">
                  {offer.kicker ?? PRODUCT.line}
                </p>
                <p className="font-display font-black text-lg leading-tight tracking-tight mt-0.5">
                  {offer.title}
                </p>
                <p className="text-xs text-stone leading-snug mt-0.5">
                  {colorsSummary(colors)}
                </p>
              </div>
              <div className="text-right">
                {offer.oldPriceCents && (
                  <p className="text-[11px] text-stone line-through">
                    {formatBRL(offer.oldPriceCents)}
                  </p>
                )}
                <Price cents={offer.priceCents} size="lg" className="text-terracotta" />
              </div>
            </div>

            {brushChoiceLine && brushChoiceLine.units > 0 && (
              <div className="relative mt-3 flex items-center gap-2.5 rounded-xl bg-lilac-soft px-2.5 py-2">
                <img src={brushImage(brushChoiceLine.units)} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 truncate text-xs font-bold text-ink">
                  + {brushChoiceLine.units === 1 ? "1 escova lingual" : `${brushChoiceLine.units} escovas linguais`}
                </p>
                <span className="shrink-0 font-display text-sm font-black text-primary">{formatBRL(brushChoiceLine.cents)}</span>
              </div>
            )}

            {offer.bonusImage && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-honey/60 bg-card/50 py-2 px-2.5">
                <div className="h-7 w-7 rounded-full overflow-hidden shrink-0 border border-honey/60 bg-background">
                  <img loading="lazy" decoding="async" src={offer.bonusImage} alt={offer.bonusLabel ?? "Brinde"} className="h-full w-full object-cover" />
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-honey shrink-0"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg>
                <p className="flex-1 min-w-0 truncate text-[11px] sm:text-xs font-bold text-foreground/80">
                  {offer.bonusLabel ?? "Brinde"}
                </p>
                <span className="shrink-0 rounded-full bg-honey px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-ink">
                  Grátis
                </span>
              </div>
            )}

            {/* offer switcher */}
            <details className="mt-4 group">
              <summary className="text-xs font-bold text-terracotta cursor-pointer list-none flex items-center gap-1 hover:underline">
                Trocar oferta
                <span className="transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3 space-y-2">
                {offers.filter(o => o.id !== selected).map(o => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelected(o.id)}
                    className="w-full text-left p-3 rounded-xl border border-ink/10 hover:border-terracotta hover:bg-terracotta-soft transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="font-display font-bold text-sm">{o.title}</span>
                    <span className="font-display font-bold text-sm text-terracotta">{formatBRL(o.priceCents)}</span>
                  </button>
                ))}
              </div>
            </details>
          </div>

          <ColorPicker colors={colors} onChange={setColors} />

          {BRUSH_OFFERS_ENABLED && (
            <section aria-label="Adicione a escova lingual" className="space-y-2.5">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-stone">Complete seu pedido</p>
              <BrushBump
                key={`bump-${offer.id}`}
                trackingId="brush_bump"
                units={offer.quantity}
                priceCents={BRUSH_BUMP_CENTS[offer.quantity]}
                kicker={offer.quantity === 1 ? "Combina com seu gel" : "1 escova por gel"}
                title={offer.quantity === 1 ? "Escova lingual dupla face" : `${offer.quantity} escovas linguais`}
                subtitle="Escova + raspador de silicone macio"
                active={brushChoice === "bump"}
                onToggle={(next) => setBrushChoice(next ? "bump" : "none")}
                offerType={offer.id}
                totalCents={cartCents}
              />
              {offer.quantity >= 2 && (
                <BrushBump
                  key={`single-${offer.id}`}
                  trackingId="brush_single"
                  units={1}
                  priceCents={BRUSH_SINGLE_CENTS}
                  kicker="Só para você"
                  title="Apenas 1 escova"
                  subtitle="Para quem não quer o kit completo"
                  active={brushChoice === "single"}
                  onToggle={(next) => setBrushChoice(next ? "single" : "none")}
                  offerType={offer.id}
                  totalCents={cartCents}
                  compact
                />
              )}
            </section>
          )}

          {!ORDER_BUMPS_ENABLED && KIT_BUMP_ENABLED && (
            <section aria-label="Adicione guarda-chuvas estampados" className="space-y-2.5">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-stone">Complete seu pedido</p>
              <UpsellKitRitual active={kit} onToggle={setKit} offerType={offer.id} totalCents={cartCents} />
              <UpsellKitRitual variant="five" active={kit5} onToggle={setKit5} offerType={offer.id} totalCents={cartCents} />
            </section>
          )}

          {ORDER_BUMPS_ENABLED && (
          <div className="space-y-3">
            <UpsellBottle
              active={upsell}
              onToggle={setUpsell}
              offerType={offer.id}
              totalCents={offer.priceCents + (upsell ? UPSELL_BOTTLE.priceCents : 0)}
            />

            <UpsellKitRitual
              active={kit}
              onToggle={setKit}
              offerType={offer.id}
              totalCents={cartCents}
            />
          </div>
          )}


          <div className="grid grid-cols-3 gap-2 text-center">

            {[
              { Icon: ShieldCheck, label: "Garantia 7 dias" },
              { Icon: Truck, label: "Envio em 24h" },
              { Icon: Lock, label: "100% seguro" },
            ].map(({ Icon, label }) => (
              <div key={label} className="bg-surface-warm border border-ink/10 rounded-xl py-2.5 px-2">
                <Icon className="h-4 w-4 text-moss mx-auto mb-1" />
                <p className="text-[10px] font-bold leading-tight">{label}</p>
              </div>
            ))}
          </div>

          <CheckoutForm
            amountCents={cartCents}
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </main>

        <footer className="px-5 py-6 border-t border-ink/10 text-center">
          <p className="text-[11px] text-stone">
            Dúvidas? <a href="mailto:rastreio@conxrastreiosbrasil.com" className="text-terracotta hover:underline">rastreio@conxrastreiosbrasil.com</a>
          </p>
        </footer>
      </div>

      <FlashKitsOffer open={flashKits !== null} submitting={submitting} kits={flashKits ?? []} onConfirm={finishWithKits} />

      {(ORDER_BUMPS_ENABLED || KIT_BUMP_ENABLED || brushFlash) && flashContent && (
        <FlashOffer
          open={flashKind !== null || brushFlash !== null}
          submitting={submitting}
          offer={flashContent}
          onAccept={() => finishWithFlash(true)}
          onDecline={() => finishWithFlash(false)}
        />
      )}
    </div>
  );
};

export default Checkout;
