import { useState } from "react";
import { ArrowLeft, CalendarDays, Mail, Pencil, Phone, UserRound } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBRL, formatDateTime, formatInt, formatPhone, useClientSummary, type AdminData, type AdminStore, type ShipmentState } from "@/lib/adminData";
import { Panel } from "./KpiCard";
import { ClientLogs, StoreOrders } from "./ListSections";
import { UserAvatar } from "./UserAvatar";
import { UserCredentials } from "./UserCredentials";
import { UserFormDialog } from "./UserFormDialog";
import { UserInsights } from "./UserInsights";
import { UserKeyActions } from "./UserKeyActions";

export interface UserDetailProps { data: AdminData; store: AdminStore; onBack: () => void }

const Tile = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-2xl border border-border bg-card p-4 shadow-paper">
    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
    <p className="mt-1.5 break-words font-pro text-[17px] font-extrabold tabular-nums sm:text-xl">{value}</p>
    {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
  </div>
);
const Contact = ({ Icon, children }: { Icon: typeof Mail; children: React.ReactNode }) => (
  <span className="flex min-w-0 items-center gap-1.5"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="min-w-0 break-all">{children}</span></span>
);
const FILTERS: [ShipmentState | "", string][] = [["", "Todos"], ["in_transit", "Em trânsito"], ["delivered", "Entregues"], ["returned", "Reembolsados"]];

/** Ficha do usuário: cadastro, números, produtos, envios com foto, chave de API e requisições. */
export const UserDetail = ({ data, store, onBack }: UserDetailProps) => {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<ShipmentState | "">("");
  const summary = useClientSummary(store.id);
  const basic = data.storeStats.find((x) => x.store_id === store.id);
  const s = summary.data;
  const num = (value: number | undefined, fallback?: number) => (value ?? fallback) === undefined ? "…" : formatInt((value ?? fallback)!);
  const requests = s ? s.requests_ok + s.requests_error : 0;

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2"><ArrowLeft />Todos os usuários</Button>

      <section aria-label={`Cadastro de ${store.name}`} className="rounded-2xl border border-border bg-card p-5 shadow-paper sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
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
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil />Editar dados</Button>
            <UserKeyActions store={store} />
          </div>
        </div>
      </section>

      {summary.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os números deste usuário. Tente atualizar.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Rastreios" value={num(s?.total, basic?.total)} hint={s ? `${formatInt(s.units)} unidades enviadas` : undefined} />
        <Tile label="Valor dos pedidos" value={s ? formatBRL(s.amount_cents) : "…"} hint="soma informada pela loja" />
        <Tile label="Em trânsito" value={num(s?.in_transit)} />
        <Tile label="Entregues" value={num(s?.delivered, basic?.delivered)} />
        <Tile label="Reembolsados" value={num(s?.refunded, basic?.cancelled)} />
        <Tile label="Hoje" value={num(s?.today, basic?.today)} />
        <Tile label="7 dias" value={num(s?.last_7_days, basic?.last_7_days)} />
        <Tile label="30 dias" value={num(s?.last_30_days, basic?.last_30_days)} />
      </div>

      {s && <UserInsights summary={s} />}

      <Panel title="Atividade">
        <dl className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Primeiro envio</dt><dd className="mt-1">{s?.first_order_at ? formatDateTime(s.first_order_at) : "—"}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Último envio</dt><dd className="mt-1">{s?.last_order_at ? formatDateTime(s.last_order_at) : "—"}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Requisições aceitas</dt><dd className="mt-1 font-mono">{s ? `${formatInt(s.requests_ok)} de ${formatInt(requests)}` : "…"}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Requisições recusadas</dt><dd className={cn("mt-1 font-mono", s && s.requests_error > 0 && "font-bold text-destructive")}>{s ? formatInt(s.requests_error) : "…"}</dd></div>
        </dl>
      </Panel>

      <Tabs defaultValue="shipments">
        <TabsList className="h-auto w-full justify-start overflow-x-auto">
          <TabsTrigger value="shipments">Envios</TabsTrigger>
          <TabsTrigger value="key">Chave de API</TabsTrigger>
          <TabsTrigger value="logs">Requisições</TabsTrigger>
        </TabsList>
        <TabsContent value="shipments" className="rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5">
          <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar envios">
            {FILTERS.map(([value, label]) => (
              <button key={value} type="button" onClick={() => setStatus(value)} aria-pressed={status === value}
                className={cn("min-h-9 rounded-full border px-3 text-xs font-bold", status === value ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{label}</button>
            ))}
          </div>
          <StoreOrders storeId={store.id} status={status || null} emptyText={status ? "Nenhum envio nesta situação." : "Este usuário ainda não enviou pedidos."} />
        </TabsContent>
        <TabsContent value="key" className="rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5"><UserCredentials name={store.name} apiKey={store.api_key} /></TabsContent>
        <TabsContent value="logs" className="rounded-2xl border border-border bg-card p-4 shadow-paper sm:p-5"><ClientLogs storeId={store.id} /></TabsContent>
      </Tabs>
      <UserFormDialog open={editing} store={store} onClose={() => setEditing(false)} />
    </div>
  );
};
