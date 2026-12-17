import { Price } from "@/components/ui/price";
import { RefundLink } from "@/components/RefundLink";
import {
  Star, ShieldCheck, Truck, Sparkles, ArrowRight, Check,
  MessageCircleHeart, Award, Package, Lock, Umbrella, CloudRain, Link2, Zap, Feather,
} from "lucide-react";
import { useMemo, useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ProductGallery } from "@/components/checkout/ProductGallery";
import { ClientAvatar } from "@/components/ClientAvatar";
import { OfferCard } from "@/components/checkout/OfferCard";
import { StickyBuyBar } from "@/components/checkout/StickyBuyBar";
import { ColorShowcase } from "@/components/home/ColorShowcase";
import {
  offers, productGallery, productImages, formatBRL, OfferType, PRODUCT,
  activeItems, howToUse,
} from "@/data/product";
import { saveSelection } from "@/lib/checkoutStore";
import { utmQueryString } from "@/lib/utmStore";

import { capiTrack, sessionEventSuffix } from "@/lib/pixel";
import { cn } from "@/lib/utils";
import { trackStayedVisit } from "@/lib/decoyTracking";
import { trackFunnel, watchScrollDepth } from "@/lib/funnel";

const Index = () => {
  const navigate = useNavigate();
  // Nenhum combo vem marcado: a pessoa escolhe. O botão de compra sempre diz
  // "Comprar agora" e, sem escolha, leva direto para a lista de ofertas.
  const [selected, setSelected] = useState<OfferType | null>(null);
  const offer = useMemo(() => offers.find((o) => o.id === selected) ?? null, [selected]);
  const singleOffer = useMemo(() => offers.find((o) => o.id === "single")!, []);
  const bestOffer = useMemo(() => offers.find((o) => o.id === "mega")!, []);

  const offersListRef = useRef<HTMLDivElement>(null);
  const goToOffers = () => {
    const el = offersListRef.current;
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 8;
    window.scrollTo({ top: y, behavior: "smooth" });
  };

  const goToCheckout = (origin: string = "principal") => {
    if (!offer) {
      trackFunnel({ step: "cta_click", props: { origin, state: "sem_combo" } });
      goToOffers();
      return;
    }
    trackFunnel({ step: "cta_click", offerType: offer.id, valueCents: offer.priceCents, props: { origin } });
    saveSelection({ offerId: offer.id });
    // Repassa as UTMs na URL: em webviews onde cookie/storage falham, a query
    // string é a única forma de a atribuição chegar ao create-order.
    navigate(`/checkout${utmQueryString()}`);
  };


  const maxDiscount = Math.round((1 - bestOffer.priceCents / bestOffer.oldPriceCents!) * 100);

  // ViewContent (server-side CAPI) — uma vez por sessão de página.
  useEffect(() => {
    trackStayedVisit();
  }, []);

  // Funil detalhado: entrada no site + profundidade de rolagem + saída.
  useEffect(() => {
    trackFunnel({ step: "site_view", props: { page: "home" } });
    return watchScrollDepth("home");
  }, []);

  // Funil: momento em que a lista de combos aparece de fato na tela.
  useEffect(() => {
    const el = offersListRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackFunnel({ step: "offer_view" });
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    capiTrack(
      "ViewContent",
      {
        currency: "BRL",
        value: Number((singleOffer.priceCents / 100).toFixed(2)),
        content_type: "product",
        content_name: PRODUCT.name,
        content_ids: offers.map((o) => o.id),
      },
      { eventId: `vc_home_${sessionEventSuffix()}` },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AddToCart quando o cliente escolhe um combo.
  const selectOffer = (id: OfferType) => {
    // Reclicar no combo já selecionado (comum no mobile) não pode disparar
    // outro AddToCart: inflava o funil e o Meta não deduplica IDs diferentes.
    const alreadySelected = selected === id;
    setSelected(id);
    const o = offers.find((x) => x.id === id);
    if (!o || alreadySelected) return;
    trackFunnel({ step: "offer_select", offerType: o.id, valueCents: o.priceCents });
    capiTrack(
      "AddToCart",
      {
        currency: "BRL",
        value: Number((o.priceCents / 100).toFixed(2)),
        content_type: "product",
        content_name: o.title,
        content_ids: [o.id],
        contents: [{ id: o.id, quantity: o.quantity, item_price: Number((o.priceCents / 100).toFixed(2)) }],
        num_items: o.quantity,
      },
      { eventId: `atc_${o.id}_${Date.now()}` },
    );
  };


  // Contador de estoque (visual, marketing)
  const [stockLeft, setStockLeft] = useState(38);
  useEffect(() => {
    const id = setInterval(() => {
      setStockLeft((s) => Math.max(9, s - (Math.random() > 0.6 ? 1 : 0)));
    }, 8000);
    return () => clearInterval(id);
  }, []);


  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen relative shadow-paper-lg">
        {/* ====== TOP BAR ====== */}
        <div className="bg-gradient-night text-background text-center text-[11px] font-bold uppercase tracking-[0.2em] py-2 px-3 flex items-center justify-center gap-2">
          <Sparkles className="h-3 w-3 text-aqua" />
          Oferta de lançamento · até <span className="text-aqua">{maxDiscount}% OFF</span>
        </div>

        {/* ====== NAV ====== */}
        <nav className="flex items-center justify-between px-5 pt-5 pb-4 bg-gradient-glass border-b border-ink/10">
          <div className="leading-none">
            <p className="font-display font-extrabold text-[23px] text-ink tracking-[-0.01em]">
              Viven<span className="text-cobalt">pro</span>
            </p>
            <p className="text-[9px] uppercase tracking-[0.36em] text-stone font-bold mt-1">
              chuva com estilo
            </p>
          </div>
          <div className="flex items-center gap-2">
          <RefundLink compact />
          <button
            onClick={() => navigate("/rastreio")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-ink/15 shadow-soft press-sm hover:border-cobalt/40 transition-colors"
          >
            <Package className="h-3.5 w-3.5 text-cobalt" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Rastrear</span>
          </button>
          </div>
        </nav>

        {/* ====== PRODUTO (topo focado em conversão) ====== */}
        <header className="px-5 pt-4 pb-8 relative overflow-hidden">
          <ProductGallery images={productGallery} className="relative" />

          <div className="mt-4 flex items-center gap-1.5">
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3.5 w-3.5 fill-copper text-copper" />
              ))}
            </div>
            <span className="text-[11px] font-bold text-ink">4.9</span>
            <span className="text-[11px] text-stone">· +18 mil vendidos</span>
          </div>
          <h1 className="mt-1.5 font-display font-extrabold text-[26px] leading-[1.05] tracking-tight text-ink">
            Guarda-chuva Dobrável Vivenpro com Cabo Gancho e Abertura Automática
          </h1>
          <p className="mt-2 text-[14px] text-foreground/75 leading-relaxed">
            Leve, compacto e impermeável. Pendura na mochila e abre num clique. Disponível em <strong className="text-ink">5 cores</strong>.
          </p>

          {/* ===== PRICE / HERO CTA ===== */}
          <div className="mt-6 bg-card border-2 border-cobalt/15 rounded-3xl p-5 shadow-paper-lg relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-36 h-36 bg-lilac/40 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-36 h-36 bg-copper/15 rounded-full blur-3xl pointer-events-none" />

            <div className="relative">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone mb-1.5">
                Guarda-chuva Vivenpro · oferta de hoje
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <Price cents={singleOffer.priceCents} size="2xl" className="text-ink" />
              </div>
              {singleOffer.oldPriceCents && (
                <p className="text-sm font-medium text-stone line-through mt-1.5 tabular-nums">
                  de {formatBRL(singleOffer.oldPriceCents)}
                </p>
              )}
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="bg-gradient-cobalt text-primary-foreground px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  até −{maxDiscount}% no kit
                </span>
                <span className="bg-lilac-soft text-ink border border-lilac px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  5 un. por {formatBRL(bestOffer.priceCents)}
                </span>
              </div>

              <button
                onClick={goToOffers}
                className="mt-5 w-full bg-cobalt text-primary-foreground py-5 rounded-2xl font-sans font-bold text-lg shadow-press press flex items-center justify-center gap-2"
              >
                <Umbrella className="h-5 w-5" />
                Quero o meu Vivenpro
              </button>

              <div className="mt-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-stone">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-cobalt animate-pulse" />
                  Apenas <span className="text-cobalt tabular-nums">{stockLeft}</span> no lote
                </span>
                <span>Envio em 24h</span>
              </div>
            </div>
          </div>

          {/* benefits chips */}
          <div className="mt-5 grid grid-cols-4 gap-2">
            {[
              { Icon: CloudRain, label: "Impermeável" },
              { Icon: Link2, label: "Cabo gancho" },
              { Icon: Zap, label: "Abre no botão" },
              { Icon: Feather, label: "Leve e compacto" },
            ].map(({ Icon, label }) => (
              <div key={label} className="bg-surface-soft border border-ink/10 rounded-2xl p-2.5 text-center hover:border-cobalt/30 transition-colors">
                <Icon className="h-4 w-4 text-cobalt mx-auto mb-1" strokeWidth={2.2} />
                <p className="text-[10px] font-bold leading-tight">{label}</p>
              </div>
            ))}
          </div>
        </header>

        {/* ====== SOCIAL PROOF ====== */}
        <section className="px-5 py-6 border-y border-ink/10 bg-gradient-glass">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex -space-x-2">
                {["Juliana S.", "Fernanda L.", "Marcos V.", "Aline T."].map((n) => (
                  <ClientAvatar key={n} name={n} className="h-8 w-8 text-[10px]" />
                ))}
              </div>
              <div>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3 w-3 fill-copper text-copper" />
                  ))}
                </div>
                <p className="text-[11px] font-bold text-ink leading-none mt-0.5">
                  4.9 · +18mil avaliações
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-display font-bold text-cobalt text-xl leading-none tracking-tight">Aprovado</p>
              <p className="text-[9px] uppercase tracking-[0.2em] text-stone font-bold mt-1">por quem já usa</p>
            </div>
          </div>
        </section>

        {/* ====== CORES ====== */}
        <section className="px-5 pt-8">
          <p className="eyebrow text-cobalt mb-2">escolha a sua</p>
          <h2 className="font-display font-bold text-[32px] leading-[1] tracking-tight mb-2">
            5 cores para <span className="text-cobalt">combinar com você</span>.
          </h2>
          <p className="text-sm text-foreground/70 mb-4">
            Preto, branco, rosa claro, azul claro e azul escuro. No kit, você escolhe a cor de cada guarda-chuva.
          </p>
          <ColorShowcase />
        </section>

        {/* ====== O PROBLEMA ====== */}
        <section className="px-5 pt-10">
          <div className="rounded-3xl bg-card border border-ink/10 p-5 shadow-paper">
            <p className="eyebrow text-cobalt mb-3">já passou por isso?</p>
            <p className="font-display font-bold text-[22px] leading-tight tracking-tight text-ink">
              A chuva <span className="text-cobalt">nunca avisa</span> — e o guarda-chuva grande ficou em casa.
            </p>
            <ul className="mt-4 grid grid-cols-2 gap-2">
              {["Chegar encharcado", "Guarda-chuva pesado", "Não cabe na bolsa", "Molhado no colo"].map((t) => (
                <li key={t} className="flex items-center gap-2 rounded-2xl bg-surface-soft border border-ink/10 px-3 py-2.5 text-[12px] font-bold text-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-cobalt shrink-0" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ====== RECURSOS ====== */}
        <section className="px-5 py-10">
          <p className="eyebrow text-cobalt mb-2">por que vivenpro</p>
          <h2 className="font-display font-bold text-[32px] leading-[1] tracking-tight mb-4">
            Pensado para <span className="text-cobalt">ir com você</span>.
          </h2>

          <div className="space-y-4">
            {activeItems.map((item) => (
              <article key={item.id} className="bg-card border border-ink/10 rounded-3xl overflow-hidden shadow-paper">
                <img src={item.image} alt={item.name} loading="lazy" decoding="async" className="w-full block aspect-square object-cover" width={900} height={900} />
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={cn(
                      "h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-black",
                      item.tone === "cobalt" && "bg-cobalt text-primary-foreground",
                      item.tone === "lilac" && "bg-lilac text-ink",
                      item.tone === "copper" && "bg-copper text-ink",
                    )}>
                      {item.step}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">
                      {item.role} · {item.dose}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-2xl leading-tight tracking-tight text-ink">
                    {item.name}
                  </h3>
                  <p className="text-sm text-foreground/75 leading-relaxed mt-1.5">{item.claim}</p>
                  <ul className="mt-4 space-y-1.5">
                    {item.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-[13px] text-foreground/80">
                        <Check className="mt-0.5 h-3.5 w-3.5 text-cobalt shrink-0" strokeWidth={3.5} />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ====== PROTEÇÃO ====== */}
        <section className="px-5 pb-10">
          <div className="bg-card border border-ink/10 rounded-3xl overflow-hidden shadow-paper">
            <img src={productImages.chuva}
              alt="Guarda-chuva Vivenpro aberto em dia de chuva"
              loading="lazy" decoding="async" className="w-full block" width={800} height={1000} />
            <div className="p-6">
              <p className="eyebrow text-cobalt mb-3">feito para durar</p>
              <h3 className="font-display font-bold text-[28px] leading-[1] tracking-tight mb-5">
                Proteção de verdade <span className="text-cobalt">em todos os climas</span>.
              </h3>
              <ul className="space-y-4">
                {[
                  { t: "Tecido impermeável", d: "Material de alta qualidade, com toque macio — a água escorre e não passa." },
                  { t: "Estrutura reforçada", d: "Varetas em metal resistente para mais firmeza contra o vento." },
                  { t: "Costuras reforçadas", d: "Acabamento caprichado para durar muito mais que os comuns." },
                  { t: "Fechamento com velcro", d: "A tira de fixação deixa ele compacto e organizado na bolsa." },
                  { t: "Abertura ampla", d: "Cobre bem você e as suas coisas, mesmo sendo dobrável." },
                  { t: "Leve e compacto", d: "Fechado, cabe na mochila, na bolsa e no porta-luvas do carro." },
                ].map((it) => (
                  <li key={it.t} className="flex gap-3">
                    <div className="h-7 w-7 shrink-0 rounded-full bg-cobalt-soft border border-cobalt/30 flex items-center justify-center mt-0.5">
                      <Check className="h-3.5 w-3.5 text-cobalt" strokeWidth={3.5} />
                    </div>
                    <div>
                      <p className="font-sans font-bold text-sm text-ink">{it.t}</p>
                      <p className="text-xs text-foreground/70 leading-relaxed">{it.d}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ====== MODO DE USAR ====== */}
        <section className="px-5 pb-10">
          <div className="rounded-3xl bg-gradient-night text-background p-6 shadow-paper-lg relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-lilac/30 rounded-full blur-3xl" />
            <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-aqua/20 rounded-full blur-3xl" />
            <div className="relative">
              <p className="eyebrow text-aqua mb-3">como usar</p>
              <h3 className="font-display font-bold text-[28px] leading-[1] tracking-tight mb-5 text-background">
                Abre em <span className="text-aqua">1 segundo</span>.
              </h3>
              <ol className="space-y-4">
                {howToUse.map((s) => (
                  <li key={s.step} className="flex gap-3 items-start">
                    <div className="h-11 w-11 shrink-0 rounded-2xl bg-background/10 backdrop-blur border border-background/20 flex items-center justify-center text-aqua font-display font-extrabold text-lg">
                      {s.step}
                    </div>
                    <div>
                      <p className="font-sans font-bold text-base text-background leading-tight">{s.title}</p>
                      <p className="text-sm text-background/70 leading-relaxed mt-0.5">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2 bg-background/10 border border-background/20 rounded-2xl px-3 py-2.5 backdrop-blur">
                  <Zap className="h-4 w-4 text-aqua shrink-0" />
                  <p className="text-xs text-background/80"><strong className="text-background">1 clique:</strong> abre sozinho</p>
                </div>
                <div className="flex items-center gap-2 bg-background/10 border border-background/20 rounded-2xl px-3 py-2.5 backdrop-blur">
                  <Link2 className="h-4 w-4 text-aqua shrink-0" />
                  <p className="text-xs text-background/80"><strong className="text-background">Gancho:</strong> mãos livres</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ====== DIA A DIA ====== */}
        <section className="px-5 pb-10 space-y-3">
          <div className="rounded-3xl overflow-hidden border border-ink/10 shadow-paper">
            <img src={productImages.conforto} alt="Guarda-chuva Vivenpro: conforto para usar todos os dias"
              loading="lazy" decoding="async" className="w-full block" width={800} height={1000} />
          </div>
          <p className="text-[11px] text-stone text-center italic">
            Perfeito para levar no carro, em casa ou no trabalho.
          </p>
        </section>

        {/* ====== O QUE VEM NA CAIXA ====== */}
        <section className="px-5 pb-10">
          <div className="rounded-3xl border border-ink/10 bg-card p-6 shadow-paper">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-2xl bg-cobalt-soft border border-cobalt/20 text-cobalt flex items-center justify-center shrink-0">
                <Package className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="flex-1">
                <p className="eyebrow text-cobalt mb-2">no seu pedido</p>
                <h3 className="font-display font-bold text-2xl leading-tight tracking-tight mb-3">
                  O que você recebe
                </h3>
                <ul className="space-y-1.5 text-sm text-foreground/85">
                  {[
                    "Guarda-chuva dobrável Vivenpro com cabo gancho",
                    "Abertura automática no botão do cabo",
                    "Quantidade da oferta escolhida (1, 2, 3 ou 5)",
                    "A cor que você escolher para cada unidade",
                    "Código de rastreio enviado no seu e-mail",
                  ].map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-cobalt shrink-0" strokeWidth={3.5} />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ====== OFFERS ====== */}
        <section className="px-5 py-10 bg-gradient-glass border-y-4 border-cobalt/15">
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ink text-background px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] mb-3">
              <Sparkles className="h-3 w-3 text-aqua" /> Oferta de lançamento
            </span>
            <p className="eyebrow text-cobalt mb-2">escolha seu</p>
            <h2 className="font-display font-bold text-[44px] leading-[0.95] tracking-tight">
              kit Vivenpro
            </h2>
            <p className="text-sm text-stone mt-3 max-w-[34ch] mx-auto">
              Leve <strong className="text-ink">1, 2, 3 ou 5 guarda-chuvas</strong> — quanto mais, menor o preço de cada um. As cores você escolhe no próximo passo.
            </p>
          </div>

          <div ref={offersListRef} className="space-y-4 pt-4">
            {[...offers].reverse().map((o, i) => (
              <div key={o.id} className="scroll-mt-20">
                <OfferCard
                  offer={o}
                  index={i}
                  selected={selected === o.id}
                  onSelect={() => selectOffer(o.id)}
                />
              </div>
            ))}
          </div>

          <button
            onClick={() => goToCheckout("lista_combos")}
            disabled={!offer}
            className={cn(
              "mt-6 w-full py-5 rounded-2xl font-sans font-bold text-base flex items-center justify-center gap-3 shadow-paper-lg transition-all",
              offer ? "bg-ink text-background press" : "bg-ink/30 text-background/70 cursor-not-allowed",
            )}
          >
            {offer
              ? (<>Escolher as cores — {formatBRL(offer.priceCents)} <ArrowRight className="h-5 w-5" /></>)
              : (<>Selecione uma oferta acima ↑</>)}
          </button>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-stone">
            <Lock className="h-3.5 w-3.5 text-cobalt" />
            Checkout 100% seguro · Pagamento via PIX
          </div>
        </section>

        {/* ====== TRUST GRID ====== */}
        <section className="px-5 py-10 space-y-3">
          {[
            { Icon: Truck, t: "Envio em 24h", d: "Pedidos pagos até 16h saem no mesmo dia útil, com código de rastreio." },
            { Icon: Award, t: "Produto original", d: "Guarda-chuva Vivenpro novo, na embalagem original." },
            { Icon: MessageCircleHeart, t: "Suporte humano", d: "Atendimento real por e-mail, antes e depois da compra." },
            { Icon: ShieldCheck, t: "Garantia de 7 dias", d: "Não gostou? Devolvemos 100% do valor pago, sem perguntas." },
          ].map(({ Icon, t, d }) => (
            <div key={t} className="flex gap-4 items-start bg-card border border-ink/10 rounded-2xl p-4 shadow-soft">
              <div className="h-12 w-12 shrink-0 rounded-2xl bg-gradient-cobalt text-primary-foreground flex items-center justify-center">
                <Icon className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div>
                <p className="font-sans font-black text-base tracking-tight">{t}</p>
                <p className="text-xs text-foreground/70 leading-relaxed mt-0.5">{d}</p>
              </div>
            </div>
          ))}
        </section>

        {/* ====== TESTIMONIALS ====== */}
        <section className="px-5 py-10 space-y-4">
          <div className="mb-2">
            <p className="eyebrow text-cobalt leading-none">o que dizem</p>
            <h2 className="font-display font-bold text-[32px] leading-tight tracking-tight">
              Nunca mais <span className="text-cobalt">pega de surpresa</span>.
            </h2>
          </div>

          {[
            { n: "Juliana S.", c: "São Paulo · SP", t: "Fica pendurado na alça da mochila o dia todo e nem lembro que está ali. Quando começa a chover é só apertar o botão." },
            { n: "Fernanda L.", c: "Curitiba · PR", t: "Comprei o kit de 5 e escolhi uma cor para cada pessoa da casa. O rosa claro é lindo pessoalmente!" },
            { n: "Marcos V.", c: "Belo Horizonte · MG", t: "Deixo um no carro e outro no trabalho. É leve, firme e o gancho ajuda demais no ônibus." },
            { n: "Aline T.", c: "Rio de Janeiro · RJ", t: "Aguentou um temporal com vento sem virar. Chegou rápido e bem embalado." },
          ].map((t) => (
            <div key={t.n} className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper hover:border-cobalt/30 transition-colors">
              <div className="flex items-center gap-0.5 mb-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-copper text-copper" />
                ))}
                <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-cobalt bg-cobalt-soft px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                  <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                  Compra verificada
                </span>
              </div>
              <p className="font-display font-semibold text-lg leading-snug text-ink mb-3">"{t.t}"</p>
              <div className="flex items-center gap-3">
                <ClientAvatar name={t.n} className="h-10 w-10 text-xs" />
                <div>
                  <p className="font-sans font-bold text-sm">{t.n}</p>
                  <p className="text-xs text-stone">{t.c}</p>
                </div>
              </div>
            </div>
          ))}
        </section>

        {/* ====== FAQ ====== */}
        <section className="px-5 py-10">
          <p className="eyebrow text-cobalt mb-2">dúvidas comuns</p>
          <h2 className="font-display font-bold text-[32px] leading-tight tracking-tight mb-5">
            Perguntas <span className="text-cobalt">frequentes</span>.
          </h2>
          <div className="space-y-2">
            {[
              { q: "Quais cores estão disponíveis?", a: "São 5 cores: preto, branco, rosa claro, azul claro e azul escuro. No checkout você escolhe a cor de cada guarda-chuva do seu kit." },
              { q: "Qual a diferença entre as ofertas?", a: "Você escolhe 1, 2, 3 ou 5 guarda-chuvas Vivenpro — quanto mais unidades, menor o preço de cada um. No kit de 5 cada um sai por só R$ 10,00." },
              { q: "Ele abre sozinho?", a: "Sim. Tem um botão no cabo: um toque e ele abre na hora. Para guardar, feche e prenda o tecido com a tira de velcro." },
              { q: "O gancho aguenta peso?", a: "O cabo em formato de mosquetão tem trava com mola e foi feito para pendurar o próprio guarda-chuva na mochila, na bolsa, no carrinho ou em suportes." },
              { q: "Aguenta vento?", a: "Tem varetas em metal reforçado e costuras reforçadas, para mais firmeza e estabilidade no dia a dia." },
              { q: "Cabe na bolsa?", a: "Sim. Dobrado ele fica compacto e leve — cabe na bolsa, na mochila e no porta-luvas do carro." },
              { q: "Como funciona a garantia?", a: "Você tem 7 dias para testar. Não gostou? Devolvemos 100% do valor pago, sem perguntas." },
              { q: "Em quanto tempo chega?", a: "Pedidos pagos até 16h são enviados no mesmo dia útil. Capitais: 1-3 dias úteis. Demais regiões: 3-7 dias úteis, sempre com código de rastreio." },
            ].map((f) => (
              <details key={f.q} className="group bg-card border border-ink/10 rounded-2xl px-4 py-3 shadow-soft">
                <summary className="font-sans font-bold text-sm cursor-pointer flex items-center justify-between gap-2 list-none">
                  <span>{f.q}</span>
                  <span className="text-cobalt transition-transform group-open:rotate-180">▾</span>
                </summary>
                <p className="text-sm text-foreground/75 leading-relaxed mt-2">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ====== FINAL CTA ====== */}
        <section className="px-5 py-10">
          <div className="bg-gradient-night text-background rounded-3xl p-8 text-center relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-lilac/30 blur-3xl" />
            <div className="absolute -bottom-12 -left-12 w-48 h-48 rounded-full bg-aqua/20 blur-3xl" />
            <div className="relative">
              <Umbrella className="h-10 w-10 text-aqua mx-auto mb-3" strokeWidth={1.8} />
              <p className="eyebrow text-aqua mb-3">chuva com estilo</p>
              <h2 className="font-display font-bold text-[32px] leading-tight tracking-tight mb-3">
                Sempre à mão. <span className="text-aqua">Sempre seco</span>.
              </h2>
              <p className="text-sm text-background/70 mb-5 max-w-[34ch] mx-auto">
                Lote limitado · até <strong className="text-aqua">{maxDiscount}% OFF</strong> · garantia de 7 dias.
              </p>
              <button
                onClick={goToOffers}
                className="w-full bg-aqua text-ink py-5 rounded-2xl font-sans font-bold text-base shadow-press press flex items-center justify-center gap-2"
              >
                Quero o meu por {formatBRL(singleOffer.priceCents)}
                <ArrowRight className="h-5 w-5" />
              </button>
              <p className="text-[11px] text-background/60 mt-3 flex items-center justify-center gap-1.5">
                <Lock className="h-3 w-3" /> Pagamento 100% seguro · Envio para todo Brasil
              </p>
            </div>
          </div>
        </section>

        <footer className="px-5 py-8 border-t border-ink/10 text-center space-y-1">
          <p className="font-display font-extrabold text-xl tracking-[0.02em] text-cobalt">Vivenpro</p>
          <p className="text-[11px] text-stone">© {PRODUCT.line} · Todos os direitos reservados</p>
          <p className="text-[11px] text-stone">
            Atendimento: rastreio@conxrastreiosbrasil.com
          </p>
        </footer>
      </div>

      <StickyBuyBar
        priceCents={offer?.priceCents ?? singleOffer.priceCents}
        oldPriceCents={offer?.oldPriceCents ?? singleOffer.oldPriceCents}
        onClick={() => goToCheckout("barra_fixa")}
        label="Comprar agora"
        visible={true}
      />
    </div>
  );
};

export default Index;
