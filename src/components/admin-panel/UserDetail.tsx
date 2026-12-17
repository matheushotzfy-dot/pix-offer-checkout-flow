import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CheckCircle2, Mail, Package, Pencil, Phone, RotateCcw, Truck, UserRound } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBRL, formatDateTime, formatInt, formatPhone, useClientSummary, type AdminData, type AdminStore, type ShipmentState } from "@/lib/adminData";
import { KpiCard } from "./KpiCard";
import { ClientLogs, StoreOrders } from "./ListSections";
import { UserAvatar } from "./UserAvatar";
import { UserCredentials } from "./UserCredentials";
import { UserFormDialog } from "./UserFormDialog";
import { UserInsights } from "./UserInsights";
import { UserKeyActions } from "./UserKeyActions";

export interface UserDetailProps { data: AdminData; store: AdminStore; onBack: () => void }

const Contact = ({ Icon, children }: { Icon: typeof Mail; children: React.ReactNode }) => (
  <span className="flex min-w-0 items-center gap-1.5"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="min-w-0 break-all">{children}</span></span>
);
const Cell = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 bg-card px-4 py-3">
    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
    <p className="mt-0.5 break-words font-pro text-base font-extrabold tabular-nums">{value}</p>
  </div>
);
const FILTERS: [ShipmentState | "", string][] = [["", "Todos"], ["in_transit", "Em trânsito"], ["delivered", "Entregues"], ["returned", "Reembolsados"]];
const TABS = ["shipments", "summary", "key", "logs"] as const;
const tabBox = "rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5";

/** Ficha do usuário: cadastro, números, envios com foto, resumo, chave de API e requisições. */
export const UserDetail = ({ data, store, onBack }: UserDetailProps) => {
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<ShipmentState | "">("");
  const summary = useClientSummary(store.id);
  const basic = data.storeStats.find((x) => x.store_id === store.id);
  const s = summary.data;
  const tab = TABS.find((t) => t === params.get("t")) ?? "shipments";
  const setTab = (value: string) => setParams((prev) => { const next = new URLSearchParams(prev); if (value === "shipments") next.delete("t"); else next.set("t", value); return next; }, { replace: true });
  const num = (value: number | undefined, fallback?: number) => (value ?? fallback) === undefined ? "…" : formatInt((value ?? fallback)!);
  const pct = (part: number | undefined) => s && s.total > 0 && part !== undefined ? `${Math.round((part / s.total) * 100)}% dos rastreios` : undefined;

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2"><ArrowLeft />Todos os usuários</Button>

      <section aria-label={`Cadastro de ${store.name}`} className="overflow-hidden rounded-2xl border border-border bg-card shadow-paper">
        <div className="h-2 bg-gradient-to-r from-primary to-accent" aria-hidden />
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <UserAvatar name={store.name} inactive={Boolean(store.deleted_at)} className="h-14 w-14 text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-words font-pro text-xl font-extrabold">{store.name}</h2>
                <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", store.deleted_at ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}>{store.deleted_at ? "Desativado" : "Ativo"}</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-xs text-muted-foreground sm:grid-cols-2">
                <Contact Icon={UserRound}>{store.contact_name ?? "Sem nome pessoal"}</Contact>
                <Contact Icon={Mail}>{store.contact_email ?? "sem e-mail"}</Contact>
                <Contact Icon={Phone}>{formatPhone(store.phone)}</Contact>
                <Contact Icon={CalendarDays}>Cadastrado em {formatDateTime(store.created_at)}</Contact>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 [&_button]:flex-1 sm:[&_button]:flex-none lg:justify-end">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil />Editar dados</Button>
            <UserKeyActions store={store} />
          </div>
        </div>
      </section>

      {summary.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os números deste usuário. Tente atualizar.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Rastreios" value={num(s?.total, basic?.total)} hint={s ? `${formatInt(s.units)} unidades enviadas` : undefined} Icon={Package} />
        <KpiCard label="Em trânsito" value={num(s?.in_transit)} hint={pct(s?.in_transit)} Icon={Truck} tone="accent" />
        <KpiCard label="Entregues" value={num(s?.delivered, basic?.delivered)} hint={pct(s?.delivered)} Icon={CheckCircle2} />
        <KpiCard label="Reembolsados" value={num(s?.refunded, basic?.cancelled)} hint={pct(s?.refunded)} Icon={RotateCcw} tone="warn" />
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-paper sm:grid-cols-4">
        <Cell label="Hoje" value={num(s?.today, basic?.today)} />
        <Cell label="7 dias" value={num(s?.last_7_days, basic?.last_7_days)} />
        <Cell label="30 dias" value={num(s?.last_30_days, basic?.last_30_days)} />
        <Cell label="Valor dos pedidos" value={s ? formatBRL(s.amount_cents) : "…"} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto w-full justify-start overflow-x-auto">
          <TabsTrigger value="shipments" className="min-h-10">Envios</TabsTrigger>
          <TabsTrigger value="summary" className="min-h-10">Resumo</TabsTrigger>
          <TabsTrigger value="key" className="min-h-10">Chave de API</TabsTrigger>
          <TabsTrigger value="logs" className="min-h-10">Requisições</TabsTrigger>
        </TabsList>
        <TabsContent value="shipments" className={tabBox}>
          <div className="mb-4 flex gap-1.5 overflow-x-auto" role="group" aria-label="Filtrar envios">
            {FILTERS.map(([value, label]) => (
              <button key={value} type="button" onClick={() => setStatus(value)} aria-pressed={status === value}
                className={cn("min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-bold", status === value ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{label}</button>
            ))}
          </div>
          <StoreOrders storeId={store.id} status={status || null} emptyText={status ? "Nenhum envio nesta situação." : "Este usuário ainda não enviou pedidos."} />
        </TabsContent>
        <TabsContent value="summary">
          {s ? <UserInsights summary={s} /> : <div className="h-40 animate-pulse rounded-2xl bg-muted" />}
        </TabsContent>
        <TabsContent value="key" className={tabBox}><UserCredentials name={store.name} apiKey={store.api_key} /></TabsContent>
        <TabsContent value="logs" className={tabBox}><ClientLogs storeId={store.id} /></TabsContent>
      </Tabs>
      <UserFormDialog open={editing} store={store} onClose={() => setEditing(false)} />
    </div>
  );
};
