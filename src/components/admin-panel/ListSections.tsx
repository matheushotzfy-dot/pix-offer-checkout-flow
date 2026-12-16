import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { RECENT_LOGS, formatDateTime, formatInt, useAdminOrderSearch, useAdminOrders, useClientLogs, type AdminData, type AdminLog, type ShipmentState } from "@/lib/adminData";
import { Empty, Panel, StatusPill } from "./KpiCard";
import { OrdersTable } from "./OrdersTable";

const select = "h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const STATES: [ShipmentState | "", string][] = [["", "Todas as situações"], ["in_transit", "Em trânsito"], ["delivered", "Entregues"], ["returned", "Reembolsados"]];

const useStoreName = (data: AdminData) =>
  useMemo(() => {
    const m = new Map(data.stores.map((s) => [s.id, s.name]));
    return (id: string | null) => (id ? m.get(id) ?? "—" : "—");
  }, [data.stores]);

export interface StoreOrdersProps { storeId: string | null; status: ShipmentState | null; storeName?: (id: string) => string; emptyText?: string }

/** Lista paginada de envios, vinda do servidor, com as ações de entrega e reembolso. */
export const StoreOrders = ({ storeId, status, storeName, emptyText = "Nenhum envio encontrado." }: StoreOrdersProps) => {
  const orders = useAdminOrders({ storeId, status });
  const rows = orders.data?.pages.flat() ?? [];
  if (orders.isError) return <p className="text-sm text-destructive">Não foi possível carregar os envios. Tente atualizar.</p>;
  if (orders.isPending) return <div className="h-24 animate-pulse rounded-xl bg-muted" />;
  if (rows.length === 0) return <Empty text={emptyText} />;
  return (
    <>
      <OrdersTable rows={rows} storeName={storeName} />
      {orders.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" size="sm" disabled={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
            {orders.isFetchingNextPage && <Loader2 className="animate-spin" />}Carregar mais envios
          </Button>
        </div>
      )}
    </>
  );
};

export const ShipmentsSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("");
  const [status, setStatus] = useState<ShipmentState | "">("");
  const term = q.trim().toLowerCase();
  // Com 3 ou mais caracteres a busca roda no servidor e alcança qualquer pedido, mesmo antigo.
  const searching = term.length >= 3;
  const search = useAdminOrderSearch(term);
  const total = data.storeStats.reduce((a, s) => a + s.total, 0);
  return (
    <Panel title={`Rastreios (${formatInt(total)} no total)`} action={
      <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3 lg:w-auto">
        <select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="Filtrar por usuário" className={select} disabled={searching}>
          <option value="">Todos os usuários</option>
          {data.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as ShipmentState | "")} aria-label="Filtrar por situação" className={select} disabled={searching}>
          {STATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, cliente, pedido ou CPF" aria-label="Buscar rastreio"
          className="h-11 min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-60" />
      </div>
    }>
      {!searching ? <StoreOrders storeId={storeId || null} status={status || null} storeName={name} emptyText="Nenhum rastreio encontrado." />
        : search.isError ? <p className="text-sm text-destructive">Não foi possível buscar. Tente de novo.</p>
        : search.isPending ? <div className="h-24 animate-pulse rounded-xl bg-muted" />
        : search.data.length === 0 ? <Empty text="Nenhum rastreio encontrado." />
        : <OrdersTable rows={search.data} storeName={name} />}
    </Panel>
  );
};

const LOG_FILTERS = [["all", "Todas"], ["success", "Sucesso"], ["error", "Erros"]] as const;

const LogRows = ({ rows, name }: { rows: AdminLog[]; name?: (id: string | null) => string }) => {
  const [f, setF] = useState<"all" | "success" | "error">("all");
  const shown = rows.filter((l) => f === "all" || l.status === f);
  return (
    <div className="space-y-3">
      <div className="flex w-fit rounded-lg border border-border p-0.5" role="group" aria-label="Filtrar requisições">
        {LOG_FILTERS.map(([v, l]) => (
          <button key={v} type="button" onClick={() => setF(v)} aria-pressed={f === v} className={cn("min-h-9 rounded-md px-3 text-xs font-bold", f === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{l}</button>
        ))}
      </div>
      {shown.length === 0 ? <Empty text="Nenhuma requisição registrada." /> : (
        <ul className="divide-y divide-border">
          {shown.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
              <span className="shrink-0 text-xs text-muted-foreground sm:w-24">{formatDateTime(l.created_at)}</span>
              <StatusPill status={l.status} />
              {name && <span className="min-w-0 truncate font-bold sm:w-40 sm:shrink-0">{name(l.store_id)}</span>}
              <span className="w-full min-w-0 break-words text-muted-foreground sm:w-auto sm:flex-1">{l.error_message ?? "Rastreio criado"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** As 200 requisições mais recentes de um usuário, buscadas só para ele. */
export const ClientLogs = ({ storeId }: { storeId: string }) => {
  const logs = useClientLogs(storeId);
  if (logs.isError) return <p role="alert" className="text-sm text-destructive">Não foi possível carregar as requisições. Tente atualizar.</p>;
  if (logs.isPending) return <div className="h-24 animate-pulse rounded-xl bg-muted" />;
  return <LogRows rows={logs.data} />;
};

export const LogsSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  return <Panel title={`Requisições recebidas (as ${formatInt(RECENT_LOGS)} mais recentes)`}><LogRows rows={data.logs} name={name} /></Panel>;
};
