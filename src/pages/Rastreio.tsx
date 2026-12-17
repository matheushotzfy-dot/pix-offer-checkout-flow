import { deliveryTimeline, deliveryDateLabel } from "../../supabase/functions/_shared/delivery-state";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { trackFunnel } from "@/lib/funnel";
import { RefundLink } from "@/components/RefundLink";
import { RefundStatus } from "@/components/refund/RefundStatus";
import type { RefundRequest } from "@/lib/refund";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { parseTrackQuery } from "@/lib/trackQuery";
import { consumerHomePath } from "@/lib/host";
import {
  ArrowLeft, Search, Loader2, Package, Truck, MapPin, CheckCircle2,
  AlertCircle, RotateCcw, Wallet, Building2, Clock, ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import RouteMap from "@/components/RouteMap";
import { getHubsForState } from "@/data/logisticsHubs";
import { formatBRL, offers, UPSELL_BOTTLE, UPSELL_KIT, UPSELL_KIT5, UPSELL_SPRAY, brushImage, colorsSummary, legacyKitImage } from "@/data/product";
import {
  buildTimeline as buildSharedTimeline,
  toBrasilia,
  type StepKind,
  type TimelineStep as SharedStep,
} from "@/lib/trackingTimeline";

/** Item consolidado da remessa, calculado no servidor (track-order). */
interface ShipmentItem {
  kind: "kit" | "bump" | "clarinha" | "kit_cronograma" | "postsell_kit" | string;
  offer_id: string | null;
  title: string;
  quantity: number;
  amount_cents: number | null;
  /** Foto enviada pela loja (pedidos de vendedores). */
  image_url?: string;
  /** Preço de uma unidade e descrição, quando a loja informou. */
  unit_amount_cents?: number | null;
  description?: string | null;
}

interface TrackData {
  refund_request?: RefundRequest;
  /** Prova de 30 minutos que prende o cadastro da chave PIX a este pedido. */
  refund_proof?: string;
  id: string;
  code: string;
  customer_first_name: string;
  customer_cpf_masked: string;
  address_street: string;
  address_number: string;
  address_neighborhood: string;
  address_city: string;
  address_state: string;
  cep: string;
  paid_at: string;
  delivered_at?: string | null;
  amount_cents: number;
  offer_type: string;
  upsell_bottle?: boolean;
  upsell_clarinha?: boolean;
  upsell_kit?: boolean;
  postsell_kit?: boolean;
  upsell_spray?: boolean;
  brush_units?: number;
  brush_cents?: number;
  colors?: string[] | null;
  postsell_spray?: boolean;
  kit_amount_cents?: number | null;
  quantity: number;
  /** Remessa consolidada — tudo o que viaja na mesma caixa. */
  items?: ShipmentItem[];
  shipment_total_cents?: number;
  shipment_pots?: number;
  extra_orders?: number;
}

type StepState = "done" | "current" | "pending";

interface TimelineStep extends SharedStep {
  state: StepState;
  Icon: typeof Package;
}

const fmtDate = (date: Date) => deliveryDateLabel({ key: "event", date });

const ICON_BY_KEY: Record<string, typeof Package> = {
  paid: CheckCircle2,
  delivered: CheckCircle2,
  separation: Package,
  posted: Building2,
  arrival: MapPin,
  returned: RotateCcw,
  refund: Wallet,
};

const iconFor = (step: SharedStep): typeof Package => {
  if (ICON_BY_KEY[step.key]) return ICON_BY_KEY[step.key];
  if (step.key.startsWith("hub")) return Truck;
  if (step.key.startsWith("out")) return Truck;
  return AlertCircle;
};

const buildTimeline = (paidAt: Date, city: string, state: string): TimelineStep[] => {
  const now = toBrasilia(new Date());
  return buildSharedTimeline(paidAt, city, state)
    .map((s) => ({
      ...s,
      Icon: iconFor(s),
      state: (s.date <= now ? "done" : "pending") as StepState,
    }))
    .map((s, i, arr) => {
      if (s.state === "pending" && (i === 0 || arr[i - 1].state === "done")) {
        return { ...s, state: "current" as StepState };
      }
      return s;
    });
};


const Rastreio = () => {
  const { code: urlCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  // Consulta vinda da página do consumidor: chega pelo estado da navegação, fora da URL.
  const handoff = (useLocation().state as { query?: unknown } | null)?.query;
  const handoffQuery = typeof handoff === "string" ? handoff.slice(0, 20) : "";
  const [query, setQuery] = useState(urlCode ?? handoffQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TrackData | null>(null);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 60_000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (!data || data.refund_request || data.delivered_at) return;
    const timer = window.setInterval(async () => {
      const { data: fresh, error: failure } = await supabase.functions.invoke("track-order", { body: { query: data.code } });
      if (!failure && fresh && !fresh.error) setData(fresh as TrackData);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [data?.code, data?.delivered_at, data?.refund_request]);

  useEffect(() => {
    trackFunnel({ step: "tracking_view" });
  }, []);

  useEffect(() => {
    document.title = "Rastreio do pedido — ConX Brasil Express";
  }, []);

  const search = async (q: string) => {
    if (!q.trim()) { setError("Informe seu CPF ou código do pedido"); return; }
    setLoading(true); setError(null); setData(null);
    try {
      const { data: res, error: err } = await supabase.functions.invoke("track-order", { body: { query: q } });
      if (err || !res || res.error) {
        // Em respostas 404 o invoke devolve `res` nulo; a mensagem do servidor
        // ("não encontrado ou ainda não foi pago") vem no corpo do erro.
        let serverMsg: string | undefined = res?.error;
        const ctx = (err as { context?: Response } | null)?.context;
        if (!serverMsg && ctx && typeof ctx.json === "function") {
          try { serverMsg = (await ctx.json())?.error; } catch { /* corpo não-JSON */ }
        }
        setError(
          serverMsg
            ? `${serverMsg}. Se você acabou de pagar o PIX, aguarde alguns minutos e tente de novo.`
            : "Não foi possível localizar seu pedido",
        );
      } else {
        setData(res as TrackData);
      }
    } catch {
      setError("Erro ao buscar pedido. Tente novamente.");
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (urlCode) search(urlCode);
    else if (handoffQuery) search(handoffQuery);
  }, [urlCode, handoffQuery]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Mesma leitura da página do consumidor: aceita espaços, minúsculas e CPF só com números.
    const parsed = parseTrackQuery(query);
    search(parsed.kind === "invalid" ? query : parsed.value);
  };

  const fullTimeline = useMemo(() => {
    if (!data || data.refund_request) return [];
    return buildTimeline(toBrasilia(new Date(data.paid_at)), data.address_city, data.address_state);
  }, [data, clock]);

  // REGRA ANTI-SPOILER: o cliente só enxerga o que JÁ aconteceu.
  // Nenhum evento futuro (nem título, nem data) é exibido na linha do tempo.
  const timeline = useMemo(
    () => data && !data.refund_request ? deliveryTimeline(data.paid_at, data.address_city, data.address_state, data.delivered_at, clock).map(step => ({ ...step, Icon: iconFor(step), state: "done" as StepState })) : [],
    [data, clock],
  );

  /** Previsão de chegada — único dado futuro permitido (evento positivo). */
  const arrivalForecast = useMemo(() => {
    const arrival = fullTimeline.find((s) => s.key === "arrival");
    if (data?.delivered_at || !arrival || arrival.state === "done") return null;
    return arrival.date;
  }, [fullTimeline, data?.delivered_at]);

  const journeyFinished = useMemo(
    () => Boolean(data?.delivered_at) || (timeline.length > 0 && timeline[timeline.length - 1].key === "fail3"),
    [timeline, data?.delivered_at],
  );

  // Posição do caminhão: salta de parada em parada (origem -> hubs -> destino).
  // Só avança quando o evento daquela parada já ocorreu — nada de interpolação contínua.
  const truckStopIndex = useMemo(() => {
    if (data?.delivered_at) return getHubsForState(data.address_state).length + 1;
    if (!fullTimeline.length) return 0;
    const arrivedIdx = fullTimeline.findIndex(s => s.title === "Chegou na cidade de destino");
    const hubsDone = fullTimeline.filter(
      s => s.state === "done" && (s.title === "Em trânsito" || s.title === "Transferência entre hubs"),
    ).length;
    const cityDone = arrivedIdx >= 0 && fullTimeline[arrivedIdx].state === "done";
    const totalHubs = getHubsForState(data?.address_state ?? "").length;
    if (cityDone) return totalHubs + 1;
    return Math.min(hubsDone, totalHubs);
  }, [fullTimeline, data?.address_state, data?.delivered_at]);

  // O status em destaque é sempre o último evento JÁ ocorrido (nunca um horário futuro).
  const headline = timeline.length ? timeline[timeline.length - 1] : fullTimeline[0];

  // A coluna quantity inclui o frasco do order bump — descontamos para achar o combo.
  const baseQuantity = data ? Math.max(1, data.quantity - (data.upsell_bottle ? 1 : 0)) : 1;

  /**
   * Itens da remessa. O servidor já consolida tudo (kit + extras + compras do
   * mesmo dia). O fallback cobre respostas antigas em cache do navegador.
   */
  const shipmentItems: ShipmentItem[] = useMemo(() => {
    if (!data) return [];
    if (data.items?.length) return data.items;
    const offerId = offers.find((o) => o.id === data.offer_type)?.id
      ?? offers.find((o) => o.quantity === baseQuantity)?.id
      ?? "single";
    const list: ShipmentItem[] = [{
      kind: "kit",
      offer_id: offerId,
      title: `Vivenpro · ${offers.find((o) => o.id === offerId)?.title ?? "Guarda-chuva"}${colorsSummary(data.colors) ? ` (${colorsSummary(data.colors)})` : ""}`,
      quantity: baseQuantity,
      amount_cents: data.amount_cents,
    }];
    if (data.upsell_bottle) list.push({ kind: "bump", offer_id: null, title: UPSELL_BOTTLE.label.replace(/^\+\s*/, ""), quantity: 1, amount_cents: UPSELL_BOTTLE.priceCents });
    if (data.upsell_kit || data.postsell_kit) list.push({ kind: "kit-ritual", offer_id: null, title: UPSELL_KIT.label, quantity: 1, amount_cents: data.kit_amount_cents ?? null });
    if (data.upsell_spray || data.postsell_spray) list.push({ kind: "spray", offer_id: null, title: UPSELL_SPRAY.label, quantity: 1, amount_cents: 1999 });
    if ((data.brush_units ?? 0) > 0) list.push({ kind: "brush", offer_id: "brush", title: data.brush_units === 1 ? "Escova lingual dupla face" : `${data.brush_units} escovas linguais dupla face`, quantity: data.brush_units ?? 0, amount_cents: data.brush_cents ?? null });
    return list;
  }, [data, baseQuantity]);

  // Fotos que não carregaram dão lugar a um ícone neutro de pacote.
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());
  const imageForItem = (item: ShipmentItem): string => {
    // Pedido de vendedor: a foto é a que a loja enviou (somente https).
    if (item.image_url && /^https:\/\//i.test(item.image_url)) return item.image_url;
    // Kit Ritual e Spray têm fotos próprias — o servidor devolve offer_id "kit"/"spray",
    // que não existem na lista de combos, então resolvemos antes do fallback.
    if (item.kind === "brush" || item.offer_id === "brush") return brushImage(item.quantity);
    if (item.kind === "umbrella_printed") return item.offer_id === "five" ? UPSELL_KIT5.image : UPSELL_KIT.image;
    if (item.kind === "kit_ritual" || item.kind === "kit-ritual" || item.offer_id === "kit") return legacyKitImage;
    if (item.kind === "spray_firminha" || item.kind === "spray" || item.offer_id === "spray") return UPSELL_SPRAY.image;
    if (item.offer_id) return offers.find((o) => o.id === item.offer_id)?.image ?? offers[0].image;
    return offers[0].image;
  };



  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="mx-auto max-w-[480px] bg-background min-h-screen relative shadow-paper-lg pb-12">
        {/* Header */}
        <header className="bg-background border-b border-ink/10 px-4 py-3 sm:px-5 sm:py-4 flex items-center justify-between gap-2">
          <Link to={consumerHomePath()} className="flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-foreground/80 hover:text-ink transition-colors">
            <ArrowLeft className="h-4 w-4" />
            Início
          </Link>
          <div className="flex min-w-0 items-center gap-2">
          <RefundLink compact code={data?.code ?? urlCode} />
          <div className="flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full bg-moss-soft border border-moss/20">
            <ShieldCheck className="h-3 w-3 text-moss" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-moss"><span className="max-[359px]:hidden">Rastreio </span>oficial</span>
          </div>
          </div>
        </header>

        <main className="px-5 py-6 space-y-5">
          {/* Title */}
          <div className="text-center">
            <p className="eyebrow text-terracotta mb-2">
              acompanhe sua
            </p>
            <h1 className="font-display font-bold text-[34px] leading-[1] tracking-tight">
              Encomenda <span className="italic text-moss">em tempo real</span>
            </h1>
          </div>

          {/* Search form */}
          <form onSubmit={onSubmit} className="bg-card border-2 border-ink rounded-[2rem] p-5 shadow-paper-lg space-y-3">
            <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-stone">
              CPF ou código do pedido
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="text"
                aria-label="CPF ou código do pedido"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="000.000.000-00 ou ABC12345"
                className="flex-1 min-w-0 h-12 rounded-xl border border-ink/15 bg-surface-warm px-4 text-base font-medium text-ink placeholder:text-stone/60 focus:outline-none focus:ring-2 focus:ring-terracotta/40"
              />
              <Button
                type="submit"
                disabled={loading}
                className="h-12 px-4 shrink-0 rounded-xl bg-terracotta text-primary-foreground font-display font-bold shadow-press-sm press-sm flex items-center gap-2 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Buscar
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-destructive flex items-start gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
              </p>
            )}
            {!data && !error && !loading && (
              <p className="text-[11px] text-stone">
                Digite seu CPF (apenas pedidos pagos) ou o código de 8 dígitos enviado após a confirmação do pagamento.
              </p>
            )}
          </form>

          {/* Result */}
          {data?.refund_request && <><RefundStatus key={data.refund_request.id} request={data.refund_request} orderId={data.id} proof={data.refund_proof} /><RefundLink code={data.code} className="w-full" /></>}
          {data && !data.refund_request && (
            <>
              {/* Status hero */}
              <div className="bg-gradient-to-br from-moss-soft via-honey-soft to-terracotta-soft border-2 border-ink rounded-[2rem] p-5 shadow-paper-lg relative overflow-hidden">
                <div className="absolute -top-8 -right-8 h-32 w-32 rounded-full bg-honey/30 blur-2xl" />
                <div className="relative">
                  <div className="flex items-center gap-2 mb-3">
                    <span className={cn(
                      "h-2 w-2 rounded-full animate-pulse",
                      headline?.kind === "fail" ? "bg-destructive" : headline?.kind === "alert" ? "bg-honey" : "bg-moss"
                    )} />
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">
                      Status atual · {headline ? deliveryDateLabel(headline) : fmtDate(toBrasilia(clock))} (horário de Brasília)
                    </span>
                  </div>
                  <h2 className="font-display font-black text-2xl leading-tight tracking-tight text-ink">
                    {headline?.title}
                  </h2>
                  <p className="text-sm text-foreground/75 mt-1.5">{headline?.detail}</p>
                  {arrivalForecast ? (
                    <p className="text-xs text-stone mt-2">
                      Previsão de chegada em <strong className="text-ink">{data.address_city}/{data.address_state}</strong> · {fmtDate(arrivalForecast)}
                    </p>
                  ) : !journeyFinished ? (
                    <p className="text-xs text-stone mt-2">
                      Aguardando próxima etapa do cronograma.
                    </p>
                  ) : null}


                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone">Código</p>
                      <p className="font-mono font-black text-base text-ink">{data.code}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone">Destinatário</p>
                      <p className="font-display font-bold text-sm text-ink truncate">{data.customer_first_name}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone">CPF</p>
                      <p className="font-mono text-xs text-ink">{data.customer_cpf_masked}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone">Transportadora</p>
                      <p className="font-display font-bold text-sm text-ink">ConX Brasil Express</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Route map */}
              <div className="bg-card border border-ink/10 rounded-2xl overflow-hidden shadow-paper">
                <div className="px-5 py-4 border-b border-ink/10">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">
                      Itens da remessa {shipmentItems.length > 1 ? `(${shipmentItems.length})` : ""}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">
                      Total {formatBRL(data.shipment_total_cents ?? data.amount_cents)}
                    </p>
                  </div>
                  <ul className="space-y-2.5">
                    {shipmentItems.map((item, i) => (
                      <li key={`${item.kind}-${i}`} className="flex items-center gap-3">
                        <div className="h-14 w-14 rounded-xl bg-honey-soft border border-ink/10 flex items-center justify-center overflow-hidden shrink-0">
                          {brokenImages.has(imageForItem(item)) ? (
                            <Package className="h-6 w-6 text-stone" aria-label="Foto indisponível" />
                          ) : (
                            <img
                              loading="lazy"
                              decoding="async"
                              src={imageForItem(item)}
                              alt={item.title}
                              onError={() => setBrokenImages((prev) => new Set(prev).add(imageForItem(item)))}
                              className="h-full w-full object-contain p-1"
                            />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-display font-bold text-sm leading-tight text-ink break-words">{item.title}</p>
                          <p className="text-xs text-stone mt-0.5">
                            {item.quantity}× unidade{item.quantity > 1 ? "s" : ""}
                            {typeof item.amount_cents === "number" ? ` · ${formatBRL(item.amount_cents)}` : ""}
                            {typeof item.unit_amount_cents === "number" ? ` · ${formatBRL(item.unit_amount_cents)} cada` : ""}
                          </p>
                          {item.description && <p className="text-xs text-stone mt-0.5 leading-snug break-words">{item.description}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {(data.extra_orders ?? 0) > 0 && (
                    <p className="mt-3 text-[11px] text-stone">
                      Você fez mais de uma compra no mesmo dia — tudo foi consolidado em <strong className="text-ink">uma única remessa</strong>, com um único código de rastreio.
                    </p>
                  )}
                </div>

                <div className="px-5 pt-4 pb-3">
                  <p className="eyebrow text-terracotta mb-2">trajeto</p>
                  <h3 className="font-display font-bold text-base">Florianópolis/SC → {data.address_city}/{data.address_state}</h3>
                </div>

                {/* Stylized route */}
                <div className="px-5 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col items-center">
                      <div className="h-8 w-8 rounded-full bg-moss text-primary-foreground flex items-center justify-center shadow-paper">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <p className="text-[10px] font-bold text-stone mt-1">Origem</p>
                    </div>
                    <div className="flex-1 relative h-1">
                      <div className="absolute inset-0 border-t-2 border-dashed border-terracotta/50" />
                      <Truck className="h-4 w-4 text-terracotta absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-0.5" />
                    </div>
                    <div className="flex flex-col items-center">
                      <div className="h-8 w-8 rounded-full bg-terracotta text-primary-foreground flex items-center justify-center shadow-paper">
                        <MapPin className="h-4 w-4" />
                      </div>
                      <p className="text-[10px] font-bold text-stone mt-1">Destino</p>
                    </div>
                  </div>
                  <div className="flex justify-between text-[11px] mt-2">
                    <span className="font-display font-bold text-ink">Florianópolis/SC</span>
                    <span className="font-display font-bold text-ink">{data.address_city}/{data.address_state}</span>
                  </div>
                </div>

                {/* Interactive Leaflet route map */}
                <RouteMap
                  address={{
                    street: data.address_street,
                    number: data.address_number,
                    neighborhood: data.address_neighborhood,
                    city: data.address_city,
                    state: data.address_state,
                    cep: data.cep,
                  }}
                  stopIndex={truckStopIndex}
                />


                <div className="px-5 py-3 border-t border-ink/10 flex items-start gap-2 text-xs text-stone">
                  <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-moss" />
                  <p>
                    <strong className="text-ink">{data.address_street}, {data.address_number}</strong>
                    {" — "}{data.address_neighborhood}, {data.address_city}/{data.address_state} · CEP {data.cep}
                  </p>
                </div>
              </div>

              {/* Timeline */}
              <div className="bg-card border border-ink/10 rounded-2xl p-5 shadow-paper">
                <p className="eyebrow text-terracotta mb-2">histórico</p>
                <h3 className="font-display font-bold text-base mb-4">Linha do tempo da entrega</h3>

                <ol className="relative">
                  {timeline.map((step, i) => {
                    const isLast = i === timeline.length - 1;
                    const dotColor =
                      step.state === "current"
                        ? step.kind === "fail" ? "bg-destructive" : step.kind === "alert" ? "bg-honey" : "bg-terracotta"
                        : step.state === "done"
                          ? step.kind === "fail" ? "bg-destructive" : step.kind === "alert" ? "bg-honey" : "bg-moss"
                          : "bg-stone/30";
                    const textOpacity = step.state === "pending" ? "opacity-40" : "opacity-100";
                    return (
                      <li key={i} className={cn("relative pl-8 pb-5", isLast && "pb-0")}>
                        {!isLast && (
                          <span className={cn(
                            "absolute left-[11px] top-5 bottom-0 w-px",
                            step.state === "done" ? "bg-ink/15" : "bg-ink/8 border-l border-dashed border-ink/15"
                          )} />
                        )}
                        <span className={cn(
                          "absolute left-0 top-1 h-6 w-6 rounded-full flex items-center justify-center shadow-soft",
                          dotColor,
                          step.state === "current" && "ring-4 ring-terracotta/15 animate-pulse"
                        )}>
                          <step.Icon className="h-3 w-3 text-primary-foreground" strokeWidth={2.6} />
                        </span>
                        <div className={textOpacity}>
                          <p className="font-display font-bold text-sm text-ink leading-tight">{step.title}</p>
                          <p className="text-xs text-foreground/70 mt-0.5">{step.detail}</p>
                          <p className="text-[10px] text-stone mt-1 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {deliveryDateLabel(step)}
                          </p>

                        </div>
                      </li>
                    );
                  })}
                  {!journeyFinished && (
                    <li className="relative pl-8 pt-5">
                      <span className="absolute left-[11px] top-0 h-5 w-px border-l border-dashed border-ink/15" />
                      <span className="absolute left-0 top-[1.3rem] h-6 w-6 rounded-full flex items-center justify-center bg-stone/30">
                        <Clock className="h-3 w-3 text-primary-foreground" strokeWidth={2.6} />
                      </span>
                      <div className="opacity-60">
                        <p className="font-display font-bold text-sm text-ink leading-tight">Aguardando próxima movimentação</p>
                        <p className="text-xs text-foreground/70 mt-0.5">
                          Aguardando próxima etapa do cronograma.
                        </p>
                      </div>
                    </li>
                  )}
                </ol>
              </div>

              <div className="flex items-center justify-center gap-2 text-[11px] text-stone pt-2">
                <ShieldCheck className="h-3.5 w-3.5 text-moss" />
                Trajeto planejado · Entrega confirmada pela equipe
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default Rastreio;