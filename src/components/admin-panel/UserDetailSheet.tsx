import { useState } from "react";
import { Pencil } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatInt, formatPhone, type AdminData, type AdminStore } from "@/lib/adminData";
import { LogsList, StoreOrders } from "./ListSections";
import { UserCredentials } from "./UserCredentials";
import { UserFormDialog } from "./UserFormDialog";
import { UserKeyActions } from "./UserKeyActions";

export interface UserDetailSheetProps { data: AdminData; store: AdminStore | null; onClose: () => void }

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="py-3"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
    <p className="mt-1 font-pro text-lg font-bold tabular-nums">{value}</p></div>
);

/** Ficha do usuário: cadastro, chave de API, contagens e os envios com as ações. */
export const UserDetailSheet = ({ data, store, onClose }: UserDetailSheetProps) => {
  const [editing, setEditing] = useState(false);
  const st = store ? data.storeStats.find((x) => x.store_id === store.id) : undefined;
  return (
    <Sheet open={!!store} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="theme-pro platform-shell w-full overflow-y-auto border-border sm:max-w-4xl">
        {store && (<>
          <SheetHeader className="text-left">
            <SheetTitle className="font-pro text-xl">{store.name}{store.deleted_at ? " · desativado" : ""}</SheetTitle>
            <SheetDescription>
              {store.contact_name ?? "Sem nome pessoal"} · {store.contact_email ?? "sem e-mail"} · {formatPhone(store.phone)} · cadastrado em {formatDateTime(store.created_at)}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil />Editar dados</Button>
            <UserKeyActions store={store} />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-x-6 border-y border-border sm:grid-cols-4">
            <Stat label="Rastreios" value={formatInt(st?.total ?? 0)} />
            <Stat label="Hoje" value={formatInt(st?.today ?? 0)} />
            <Stat label="7 dias" value={formatInt(st?.last_7_days ?? 0)} />
            <Stat label="30 dias" value={formatInt(st?.last_30_days ?? 0)} />
            <Stat label="Entregues" value={formatInt(st?.delivered ?? 0)} />
            <Stat label="Reembolsados" value={formatInt(st?.cancelled ?? 0)} />
            <Stat label="Último envio" value={st?.last_order_at ? formatDateTime(st.last_order_at) : "—"} />
          </div>

          <Tabs defaultValue="shipments" className="mt-5">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="shipments">Envios</TabsTrigger>
              <TabsTrigger value="key">Chave de API</TabsTrigger>
              <TabsTrigger value="logs">Requisições</TabsTrigger>
            </TabsList>
            <TabsContent value="shipments" className="px-5"><StoreOrders storeId={store.id} status={null} emptyText="Este usuário ainda não enviou pedidos." /></TabsContent>
            <TabsContent value="key" className="pt-2"><UserCredentials name={store.name} apiKey={store.api_key} /></TabsContent>
            <TabsContent value="logs"><LogsList data={data} storeId={store.id} /></TabsContent>
          </Tabs>
          <UserFormDialog open={editing} store={store} onClose={() => setEditing(false)} />
        </>)}
      </SheetContent>
    </Sheet>
  );
};
