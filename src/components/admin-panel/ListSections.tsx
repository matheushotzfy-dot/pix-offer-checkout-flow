import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { RECENT_SHIPMENTS, formatBRL, formatDateTime, formatInt, useAdminOrderSearch, type AdminData } from "@/lib/adminData";
import { Empty, Panel, StatusPill } from "./KpiCard";
import { ConfirmPurchaseButton } from "./ConfirmPurchaseButton";
import { DeliveryConfirmation } from "@/components/admin/DeliveryConfirmation";

const PAGE = 50;
const th = "px-3 py-2 first:pl-5 last:pr-5";
const td = "px-3 py-3 first:pl-5 last:pr-5";

const useStoreName = (data: AdminData) =>
  useMemo(() => {
    const m = new Map(data.stores.map((s) => [s.id, s.name]));
    return (id: string | null) => (id ? m.get(id) ?? "—" : "—");
  }, [data.stores]);

const Filter = <T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) => (
  <div className="flex rounded-lg border border-border p-0.5">
    {options.map(([v, l]) => (
      <button key={v} onClick={() => onChange(v)} className={cn("rounded-md px-2.5 py-1 text-xs font-bold", value === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{l}</button>
    ))}
  </div>
);

const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="-mx-5 overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-border">{children}</tbody>
    </table>
  </div>
);

export const PurchasesSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  const [f, setF] = useState<"all" | "paid" | "pending">("all");
  const rows = data.purchases.filter((p) => f === "all" || p.status === f).slice(0, PAGE * 4);
  return (
    <Panel title="Vendas de créditos" action={<Filter<"all" | "paid" | "pending"> value={f} onChange={setF} options={[["all", "Todas"], ["paid", "Pagas"], ["pending", "Pendentes"]]} />}>
      {rows.length === 0 ? <Empty text="Nenhuma venda ainda." /> : (
        <Table head={["Data", "Conta", "Pacote", "Créditos", "Valor", "Status", "Ação"]}>
          {rows.map((p) => (
            <tr key={p.id} className="hover:bg-muted/40">
              <td className={cn(td, "text-muted-foreground")}>{formatDateTime(p.created_at)}</td>
              <td className={cn(td, "font-bold")}>{name(p.store_id)}</td>
              <td className={cn(td, "font-mono text-xs")}>{p.package_key}</td>
              <td className={cn(td, "font-mono")}>{formatInt(p.credits)}</td>
              <td className={cn(td, "font-mono")}>{formatBRL(p.amount_cents)}</td>
              <td className={td}><StatusPill status={p.status} /></td>
              <td className={td}>{p.status !== "paid" ? (
                <ConfirmPurchaseButton purchaseId={p.id} storeName={name(p.store_id)} credits={p.credits} amountLabel={formatBRL(p.amount_cents)} />
              ) : <span className="text-xs text-muted-foreground">—</span>}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};

export const ShipmentsSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  // Com 3 ou mais caracteres a busca roda no servidor e alcança qualquer pedido, mesmo antigo.
  const search = useAdminOrderSearch(term);
  const searching = term.length >= 3;
  const rows = searching ? (search.data ?? [])
    : data.shipments.filter((s) => !term || s.tracking_code.toLowerCase().includes(term) || s.customer_name.toLowerCase().includes(term) || s.product_name.toLowerCase().includes(term)).slice(0, PAGE * 4);
  return (
    <Panel title={`Rastreios (${formatInt(data.storeStats.reduce((a, s) => a + s.total, 0))} no total · lista com os ${formatInt(RECENT_SHIPMENTS)} mais recentes)`} action={
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, cliente, pedido ou CPF"
        className="h-8 w-56 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
    }>
      {searching && search.isError ? <p className="text-sm text-destructive">Não foi possível buscar. Tente de novo.</p>
        : searching && search.isPending ? <div className="h-24 animate-pulse rounded-xl bg-muted" />
        : rows.length === 0 ? <Empty text="Nenhum rastreio encontrado." /> : (
        <Table head={["Data", "Código", "Conta", "Produto", "Cliente", "Destino", "Valor", "Status", "Entrega"]}>
          {rows.map((s) => (
            <tr key={s.id} className="hover:bg-muted/40">
              <td className={cn(td, "text-muted-foreground")}>{formatDateTime(s.created_at)}</td>
              <td className={td}><a href={`/rastreio/${s.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono font-bold text-primary hover:underline">{s.tracking_code}</a></td>
              <td className={td}>{name(s.store_id)}</td>
              <td className={cn(td, "max-w-[180px] truncate")}>{s.product_name}</td>
              <td className={td}>{s.customer_name}</td>
              <td className={cn(td, "text-muted-foreground")}>{s.address_city}/{s.address_state}</td>
              <td className={cn(td, "font-mono")}>{s.amount_cents != null ? formatBRL(s.amount_cents) : "—"}</td>
              <td className={td}><StatusPill status={s.status} /></td>
              <td className={td}><DeliveryConfirmation orderId={s.id} status={s.status === "returned" ? "canceled" : "paid"} deliveredAt={s.delivered_at} /></td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};

export const LogsSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  const [f, setF] = useState<"all" | "success" | "error">("all");
  const rows = data.logs.filter((l) => f === "all" || l.status === f).slice(0, PAGE * 4);
  return (
    <Panel title="Requisições de webhook" action={<Filter<"all" | "success" | "error"> value={f} onChange={setF} options={[["all", "Todas"], ["success", "Sucesso"], ["error", "Erros"]]} />}>
      {rows.length === 0 ? <Empty text="Nenhuma requisição registrada." /> : (
        <Table head={["Data", "Conta", "Status", "Detalhe"]}>
          {rows.map((l) => (
            <tr key={l.id} className="hover:bg-muted/40">
              <td className={cn(td, "text-muted-foreground")}>{formatDateTime(l.created_at)}</td>
              <td className={cn(td, "font-bold")}>{name(l.store_id)}</td>
              <td className={td}><StatusPill status={l.status} /></td>
              <td className={cn(td, "max-w-[360px] truncate text-muted-foreground")}>{l.error_message ?? "Rastreio criado"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};

export const LedgerSection = ({ data }: { data: AdminData }) => {
  const name = useStoreName(data);
  const label: Record<string, string> = { purchase: "Compra", consume: "Consumo", adjust: "Ajuste" };
  const rows = data.transactions.slice(0, PAGE * 4);
  return (
    <Panel title="Movimentações de créditos">
      {rows.length === 0 ? <Empty text="Nenhuma movimentação." /> : (
        <Table head={["Data", "Conta", "Tipo", "Quantidade", "Observação"]}>
          {rows.map((t) => (
            <tr key={t.id} className="hover:bg-muted/40">
              <td className={cn(td, "text-muted-foreground")}>{formatDateTime(t.created_at)}</td>
              <td className={cn(td, "font-bold")}>{name(t.store_id)}</td>
              <td className={td}>{label[t.kind] ?? t.kind}</td>
              <td className={cn(td, "font-mono", t.amount >= 0 ? "text-primary" : "text-destructive")}>{t.amount > 0 ? "+" : ""}{formatInt(t.amount)}</td>
              <td className={cn(td, "max-w-[280px] truncate text-muted-foreground")}>{t.note ?? "—"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};
