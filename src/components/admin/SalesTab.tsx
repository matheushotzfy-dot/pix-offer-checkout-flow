import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, RefreshCw, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { brl, brtDateTime } from "@/lib/admin/format";
import { shippingFromOrder, UPSELL_BOTTLE_CENTS, POSTSELL_SPRAY_CENTS as POSTSELL_KIT_CENTS } from "@/lib/admin/orderExtras";
import SalesRow, { type SalesOrder, type KitInfo } from "@/components/admin/SalesRow";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { hasFiveBump, umbrellaBumpPriceCents, umbrella5PriceCents } from "@/data/product";


// O gateway grava "waiting_payment" para PIX gerado e não pago — "pending" nunca
// aparece no banco, então o filtro precisa usar o valor real.
type StatusFilter = "all" | "waiting_payment" | "paid" | "refunded" | "expired" | "failed";
type Period = "today" | "yesterday" | "7d" | "30d" | "90d" | "all";
type ExtraFilter = "all" | "with" | "without" | "kitflash" | "spray" | "kitbump" | "kit5bump" | "kit5flash" | "kit" | "no_kit";
type ShipFilter = "all" | "sedex" | "pac" | "free";
type PageSize = 25 | 50 | 100 | -1; // -1 = all

type Order = SalesOrder;


const brtDayStartUtcIso = (offsetDays: number) => {
  const now = new Date();
  const brt = new Date(now.getTime() - 3 * 3600_000);
  const startUtcMs = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() + offsetDays) + 3 * 3600_000;
  return new Date(startUtcMs).toISOString();
};

const periodRange = (p: Period): { from: string | null; to: string | null } => {
  const now = new Date();
  if (p === "all") return { from: null, to: null };
  if (p === "today") return { from: brtDayStartUtcIso(0), to: now.toISOString() };
  if (p === "yesterday") return { from: brtDayStartUtcIso(-1), to: brtDayStartUtcIso(0) };
  const days = p === "7d" ? 7 : p === "30d" ? 30 : 90;
  return { from: new Date(now.getTime() - days * 86_400_000).toISOString(), to: now.toISOString() };
};


const SalesTab = () => {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [extra, setExtra] = useState<ExtraFilter>("all");
  const [ship, setShip] = useState<ShipFilter>("all");
  const [period, setPeriod] = useState<Period>("7d");
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(0); }, [status, period, pageSize, debounced, extra, ship]);

  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ["admin-sales", { status, period, pageSize, page, debounced, extra, ship }],
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { from, to } = periodRange(period);

      // 1) A oferta pós-PIX (Spray Firminha) NÃO é uma venda separada na visão do
      // operador: é um adicional no pedido de quem já comprou. Buscamos os filhos
      // e anexamos ao pai — assim a lista mostra sempre a pessoa real.
      // Sem teto: paginamos em blocos de 1000 (limite do PostgREST) até acabar.
      const PAGE = 1000;
      const kitRaw: { id: string; parent_order_id: string | null; status: string; amount_cents: number; created_at: string }[] = [];
      for (let page = 0; page < 500; page++) {
        let kitQ = supabase
          .from("orders")
          .select("id,parent_order_id,status,amount_cents,created_at")
          .or("postsell_kit.eq.true,postsell_spray.eq.true")
          .order("created_at", { ascending: false })
          .range(page * PAGE, page * PAGE + PAGE - 1);
        if (from) kitQ = kitQ.gte("created_at", from);
        if (to) kitQ = kitQ.lte("created_at", to);
        const { data: chunk, error: kitError } = await kitQ;
        if (kitError) throw kitError;
        const got = chunk ?? [];
        kitRaw.push(...(got as typeof kitRaw));
        if (got.length < PAGE) break;
      }

      const kits: Record<string, KitInfo> = {};
      // Kit gerado e não pago em até 10 min é considerado desistência: some da
      // lista para o painel não ficar poluído com PIX que nunca serão pagos.
      const STALE_MS = 10 * 60 * 1000;
      for (const k of kitRaw || []) {
        const parentId = k.parent_order_id;
        if (!parentId) continue;
        const paid = k.status === "paid";
        if (!paid && Date.now() - new Date(k.created_at).getTime() > STALE_MS) continue;
        const prev = kits[parentId];
        // Se houver mais de uma tentativa, o pago sempre prevalece.
        if (!prev || (paid && !prev.paid)) {
          kits[parentId] = {
            generated: true,
            paid,
            cents: k.amount_cents || POSTSELL_KIT_CENTS,
            at: k.created_at,
            kitOrderId: k.id,
          };
        }
      }

      const kitParentIds = Object.keys(kits);

      // 2) Lista principal: apenas pedidos "de verdade" (sem os filhos do kit).
      const buildQuery = () => {
        let q = supabase
          .from("orders")
          .select(
            "id,created_at,status,delivered_at,offer_type,quantity,amount_cents,customer_name,customer_email,customer_phone,customer_cpf,address_city,address_state,utm_source,utm_campaign,provider_order_id,upsell_bottle,upsell_clarinha,upsell_kit,upsell_kit_flash,upsell_kit5,upsell_kit5_flash,upsell_spray,brush_units,brush_cents,brush_mode,colors,postsell_kit,postsell_spray,parent_order_id,shipping_method",
            { count: "exact" },
          )
          .is("parent_order_id", null)
          // Pedidos de teste internos nunca aparecem no painel.
          .neq("is_test", true)
          .order("created_at", { ascending: false });

        if (status !== "all") q = q.eq("status", status);
        if (extra === "with") q = q.or("upsell_bottle.eq.true,upsell_kit.eq.true,upsell_kit5.eq.true,upsell_spray.eq.true,brush_units.gt.0");
        if (extra === "without") q = q.eq("upsell_bottle", false).eq("upsell_kit", false).eq("upsell_kit5", false).eq("upsell_spray", false).eq("brush_units", 0);
        if (extra === "kitflash") q = q.eq("upsell_kit_flash", true);
        if (extra === "spray") q = q.eq("upsell_spray", true);
        if (extra === "kit5bump") q = q.eq("upsell_kit5", true).eq("upsell_kit5_flash", false);
        if (extra === "kit5flash") q = q.eq("upsell_kit5_flash", true);
        if (extra === "kitbump") q = q.eq("upsell_kit", true).neq("upsell_kit_flash", true);
        if (extra === "kit") q = q.in("id", kitParentIds.length ? kitParentIds : ["00000000-0000-0000-0000-000000000000"]);
        if (extra === "no_kit" && kitParentIds.length) q = q.not("id", "in", `(${kitParentIds.join(",")})`);
        if (ship !== "all") q = q.eq("shipping_method", ship);
        if (from) q = q.gte("created_at", from);
        if (to) q = q.lte("created_at", to);
        if (debounced) {
          const s = debounced.replace(/[,%]/g, "");
          q = q.or(
            `customer_name.ilike.%${s}%,customer_email.ilike.%${s}%,customer_cpf.ilike.%${s}%,customer_phone.ilike.%${s}%,provider_order_id.ilike.%${s}%,id.ilike.%${s}%`,
          );
        }
        return q;
      };

      if (pageSize !== -1) {
        const start = page * pageSize;
        const { data, error, count } = await buildQuery().range(start, start + pageSize - 1);
        if (error) throw error;
        return { rows: (data || []) as Order[], count: count ?? 0, kits };
      }

      // "Todos": sem teto — páginas de 1000 até esgotar a lista inteira.
      const allRows: Order[] = [];
      let total = 0;
      for (let p2 = 0; p2 < 500; p2++) {
        const { data, error, count } = await buildQuery().range(p2 * PAGE, p2 * PAGE + PAGE - 1);
        if (error) throw error;
        total = count ?? total;
        const got = (data || []) as Order[];
        allRows.push(...got);
        if (got.length < PAGE) break;
      }
      return { rows: allRows, count: total || allRows.length, kits };

    },
  });


  const rows = data?.rows || [];
  const kits = data?.kits || {};
  const total = data?.count || 0;
  /** Receita paga: pedido do cliente + kit pós-PIX pago (que não é linha separada). */
  const totalRevenueCents = useMemo(
    () =>
      rows
        .filter((r) => r.status === "paid")
        .reduce((s, r) => s + (r.amount_cents || 0) + (kits[r.id]?.paid ? kits[r.id].cents : 0), 0),
    [rows, kits],
  );

  const paidCount = useMemo(() => rows.filter((r) => r.status === "paid").length, [rows]);
  const withExtraCount = useMemo(() => rows.filter((r) => r.upsell_bottle === true).length, [rows]);
  const withBananaCount = useMemo(() => rows.filter((r) => r.upsell_kit === true).length, [rows]);
  /** Somente pedidos PAGOS com o Kit Ritual — é o que realmente entrou no caixa. */
  const clarinhaPaid = useMemo(
    () => rows.filter((r) => r.upsell_kit === true && r.status === "paid"),
    [rows],
  );
  const clarinhaRevenueCents = useMemo(
    () =>
      clarinhaPaid.reduce(
        (s, r) => s + umbrellaBumpPriceCents(r),
        0,
      ),
    [clarinhaPaid],
  );
  const fiveOrders = useMemo(() => rows.filter(hasFiveBump), [rows]);
  const fivePaid = useMemo(() => fiveOrders.filter(r => r.status === "paid"), [fiveOrders]);
  const fiveRevenueCents = useMemo(() => fivePaid.reduce((sum, r) => sum + umbrella5PriceCents(r), 0), [fivePaid]);
  const bottleRevenueCents = useMemo(
    () => rows.filter((r) => r.upsell_bottle === true && r.status === "paid").length * UPSELL_BOTTLE_CENTS,
    [rows],
  );
  /** Spray Firminha (oferta pós-PIX) — agregado a partir dos pedidos filhos. */
  const kitList = useMemo(() => Object.values(kits), [kits]);
  const kitPaidList = useMemo(() => kitList.filter((k) => k.paid), [kitList]);
  const kitRevenueCents = useMemo(() => kitPaidList.reduce((s, k) => s + k.cents, 0), [kitPaidList]);
  const kitLastAt = kitPaidList[0]?.at ?? kitList[0]?.at ?? null;


  const sedexCount = useMemo(
    () => rows.filter((r) => shippingFromOrder(r).kind === "sedex").length,
    [rows],
  );
  const freeShipCount = useMemo(
    () => rows.filter((r) => shippingFromOrder(r).kind === "free").length,
    [rows],
  );


  const totalPages = pageSize === -1 ? 1 : Math.max(1, Math.ceil(total / pageSize));

  const copy = (text: string, label = "Valor") => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copiado`));
  };


  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-card border border-ink/10 rounded-3xl p-4 shadow-paper">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Status</p>
            <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="paid">Pago</SelectItem>
                <SelectItem value="waiting_payment">Pendente (PIX gerado)</SelectItem>
                <SelectItem value="refunded">Reembolsado</SelectItem>
                <SelectItem value="expired">Expirado</SelectItem>
                <SelectItem value="failed">Falhou</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Período</p>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Hoje</SelectItem>
                <SelectItem value="yesterday">Ontem</SelectItem>
                <SelectItem value="7d">7 dias</SelectItem>
                <SelectItem value="30d">30 dias</SelectItem>
                <SelectItem value="90d">90 dias</SelectItem>
                <SelectItem value="all">Tudo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Por página</p>
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v) as PageSize)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="-1">Todos</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Ofertas extras</p>
            <Select value={extra} onValueChange={(v) => setExtra(v as ExtraFilter)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="with">Com extras</SelectItem>
                <SelectItem value="without">Sem extras</SelectItem>
                <SelectItem value="kitflash">3 estampados · Relâmpago R$ 19,99</SelectItem>
                <SelectItem value="kit5flash">5 estampados · Relâmpago R$ 29,99</SelectItem>
                <SelectItem value="kit5bump">5 estampados · Checkout R$ 49,99</SelectItem>
                <SelectItem value="spray">Spray (histórico)</SelectItem>
                <SelectItem value="kitbump">3 estampados · Checkout R$ 39,99</SelectItem>
                <SelectItem value="kit">Com oferta pós-PIX</SelectItem>
                <SelectItem value="no_kit">Sem oferta pós-PIX</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Frete</p>
            <Select value={ship} onValueChange={(v) => setShip(v as ShipFilter)}>
              <SelectTrigger className="h-10 bg-card border-ink/15"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="sedex">SEDEX (R$ 12,90)</SelectItem>
                <SelectItem value="pac">PAC (R$ 3,99)</SelectItem>
                <SelectItem value="free">Grátis</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone mb-1">Buscar</p>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nome, e-mail, CPF, telefone, ID"
                className="h-10 pl-9 bg-card border-ink/15"
              />
            </div>
          </div>
          <button
            onClick={() => refetch()}
            className="h-10 mt-auto rounded-xl bg-ink text-background font-sans font-bold text-sm flex items-center justify-center gap-2 hover:bg-ink/90 transition"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">Total encontrado</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">{total.toLocaleString("pt-BR")}</p>
          <p className="text-[11px] text-stone mt-1">{paidCount.toLocaleString("pt-BR")} pagos nesta página</p>
        </div>
        <div className="bg-card border border-emerald-500/25 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
            Receita (pagos exibidos)
          </p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">{brl(totalRevenueCents)}</p>
          <p className="text-[11px] text-stone mt-1">Ticket médio {paidCount > 0 ? brl(Math.round(totalRevenueCents / paidCount)) : "—"}</p>
        </div>
        <div className="bg-card border border-ink/10 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">Conversão (exibidos)</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">
            {rows.length > 0 ? `${((paidCount / rows.length) * 100).toFixed(1)}%` : "—"}
          </p>
          <p className="text-[11px] text-stone mt-1">
            {rows.length.toLocaleString("pt-BR")} de {total.toLocaleString("pt-BR")} exibidos
          </p>
        </div>
        {withExtraCount > 0 && <div className="bg-card border border-cobalt/25 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cobalt">Com item extra</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">
            {withExtraCount.toLocaleString("pt-BR")}
            <span className="text-sm text-stone font-sans font-normal ml-2">
              {rows.length > 0 ? `${((withExtraCount / rows.length) * 100).toFixed(1)}%` : "—"}
            </span>
          </p>
          <p className="text-[11px] text-stone mt-1">+{brl(bottleRevenueCents)} em itens extras pagos (histórico)</p>
        </div>}
        <div className="bg-card border border-primary/25 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">3 guarda-chuvas estampados</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">
            {withBananaCount.toLocaleString("pt-BR")}
            <span className="text-sm text-stone font-sans font-normal ml-2">
              {rows.length > 0 ? `${((withBananaCount / rows.length) * 100).toFixed(1)}%` : "—"}
            </span>
          </p>
          <p className="text-[11px] text-stone mt-1">
            {clarinhaPaid.length.toLocaleString("pt-BR")} pagos · +{brl(clarinhaRevenueCents)}
          </p>
        </div>
        <div className="bg-card border border-primary/25 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">5 guarda-chuvas estampados</p>
          <p className="font-display text-2xl text-ink mt-1">{fiveOrders.length.toLocaleString("pt-BR")}</p>
          <p className="text-[11px] text-stone mt-1">{fivePaid.length.toLocaleString("pt-BR")} pagos · +{brl(fiveRevenueCents)}</p>
        </div>
        {kitList.length > 0 && <div className="bg-card border border-honey/45 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">Pós-PIX (histórico)</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">
            {kitPaidList.length.toLocaleString("pt-BR")}
            <span className="text-sm text-stone font-sans font-normal ml-2">
              de {kitList.length.toLocaleString("pt-BR")} gerados

            </span>
          </p>
          <p className="text-[11px] text-stone mt-1">
            +{brl(kitRevenueCents)}
            {kitLastAt ? ` · último ${brtDateTime(kitLastAt)}` : " · nenhum ainda"}
          </p>
        </div>}
        <div className="bg-card border border-honey/30 rounded-2xl p-4 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-stone">SEDEX · frete caro</p>
          <p className="font-display text-2xl tracking-tight text-ink mt-1">
            {sedexCount.toLocaleString("pt-BR")}
            <span className="text-sm text-stone font-sans font-normal ml-2">
              {rows.length > 0 ? `${((sedexCount / rows.length) * 100).toFixed(1)}%` : "—"}
            </span>
          </p>
          <p className="text-[11px] text-stone mt-1">{freeShipCount.toLocaleString("pt-BR")} com frete grátis</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-card border border-ink/10 rounded-3xl shadow-paper overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-ink/10 bg-gradient-glass">
          <div>
            <p className="font-display text-lg tracking-tight text-ink leading-none">Vendas</p>
            <p className="text-[11px] text-stone mt-1">Clique em uma linha para ver todos os detalhes do pedido</p>
          </div>
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-cobalt" />}
        </div>
        {error ? (
          <div className="p-6 text-destructive text-sm">Erro: {(error as Error).message}</div>
        ) : isLoading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-lg text-ink">Nenhuma venda encontrada</p>
            <p className="text-sm text-stone mt-1">Tente ampliar o período ou limpar os filtros.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-soft/80 backdrop-blur sticky top-0 z-10">
                <tr className="text-left text-[10px] uppercase tracking-wider text-stone">
                  <th className="py-3 px-3 font-bold">Data (BRT)</th>
                  <th className="py-3 px-3 font-bold">Status</th>
                  <th className="py-3 px-3 font-bold">Cliente</th>
                  <th className="py-3 px-3 font-bold">Oferta</th>
                  <th className="py-3 px-3 font-bold">Extras</th>
                  <th className="py-3 px-3 font-bold">Frete</th>
                  <th className="py-3 px-3 font-bold text-right">Valor</th>
                  <th className="py-3 px-3 font-bold">Localização</th>
                  <th className="py-3 px-3 font-bold">UTM</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <SalesRow key={r.id} order={r} kit={kits[r.id]} onCopy={copy} />
                ))}
              </tbody>
            </table>
          </div>
        )}


        {/* Pagination */}
        {pageSize !== -1 && total > pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-ink/10 bg-surface-soft/40">
            <p className="text-xs text-stone">
              Página <span className="font-bold text-ink">{page + 1}</span> de <span className="font-bold text-ink">{totalPages}</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0 || isFetching}
                className="h-9 px-3 rounded-lg border border-ink/15 bg-card text-sm font-bold flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Anterior
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1 || isFetching}
                className="h-9 px-3 rounded-lg border border-ink/15 bg-card text-sm font-bold flex items-center gap-1 disabled:opacity-40"
              >
                Próxima <ChevronRight className="h-4 w-4" />
              </button>
              {isFetching && <Loader2 className="h-4 w-4 animate-spin text-stone" />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SalesTab;
