import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { formatBRL, formatDateTime, formatInt, type AdminData, type AdminStore } from "@/lib/adminData";
import { storeSummary } from "@/lib/storeSummary";
import { CreditsTab, LogsList, PixTab, ShipmentsList } from "./StoreDetailTabs";

interface Props { data: AdminData; store: AdminStore | null; onClose: () => void; onAdjust: (s: AdminStore) => void }

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="py-3"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
    <p className="mt-1 font-pro text-lg font-bold tabular-nums">{value}</p></div>
);

export const StoreDetailSheet = ({ data, store, onClose, onAdjust }: Props) => {
  const owner = useQuery({
    queryKey: ["admin-store-owner", store?.id],
    enabled: Boolean(store),
    staleTime: 300_000,
    queryFn: async () => {
      const { data: r, error } = await supabase.functions.invoke<{ email: string | null; last_sign_in_at: string | null }>("admin-credits", { body: { action: "owner_email", store_id: store!.id } });
      if (error) throw error;
      return r;
    },
  });
  const s = store ? storeSummary(data, store.id) : null;
  const st = store ? data.storeStats.find((x) => x.store_id === store.id) : undefined;

  return (
    <Sheet open={!!store} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="theme-pro platform-shell w-full overflow-y-auto border-border sm:max-w-2xl">
        {store && s && (<>
          <SheetHeader className="text-left">
            <SheetTitle className="font-pro text-xl">{store.name}</SheetTitle>
            <SheetDescription>
              {owner.isLoading ? "Carregando e-mail…" : owner.data?.email ?? "E-mail indisponível"} · cadastro em {formatDateTime(store.created_at)}
              {owner.data?.last_sign_in_at ? ` · último acesso ${formatDateTime(owner.data.last_sign_in_at)}` : ""}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-6 flex items-end justify-between gap-4 border-b border-border pb-5">
            <div><p className="text-xs font-semibold text-muted-foreground">Saldo atual</p>
              <p className="font-pro text-4xl font-extrabold tabular-nums text-primary">{formatInt(s.balance)}</p></div>
            <Button variant="outline" size="sm" onClick={() => onAdjust(store)}><SlidersHorizontal /> Ajustar créditos</Button>
          </div>

          <div className="grid grid-cols-2 gap-x-6 border-b border-border sm:grid-cols-4">
            <Stat label="Total comprado" value={formatBRL(s.paidCents)} />
            <Stat label="Créditos comprados" value={formatInt(s.creditsPurchased)} />
            <Stat label="Consumidos" value={formatInt(s.creditsConsumed)} />
            <Stat label="Devolvidos" value={formatInt(s.creditsRefunded)} />
            <Stat label="Ajustes do admin" value={`${s.manualAdjust > 0 ? "+" : ""}${formatInt(s.manualAdjust)}`} />
            <Stat label="Rastreios" value={formatInt(s.shipments)} />
            <Stat label="Hoje" value={formatInt(st?.today ?? 0)} />
            <Stat label="7 dias" value={formatInt(st?.last_7_days ?? 0)} />
            <Stat label="30 dias" value={formatInt(st?.last_30_days ?? 0)} />
            <Stat label="Entregues" value={formatInt(st?.delivered ?? 0)} />
            <Stat label="Cancelados" value={formatInt(st?.cancelled ?? 0)} />
            <Stat label="Sem crédito" value={formatInt(st?.external_orders ?? 0)} />
            <Stat label="Sucesso" value={s.successRate === null ? "—" : `${s.successRate}%`} />
            <Stat label="Último pedido" value={s.lastShipmentAt ? formatDateTime(s.lastShipmentAt) : "—"} />
          </div>

          <Tabs defaultValue="pix" className="mt-5">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="pix">PIX</TabsTrigger>
              <TabsTrigger value="credits">Créditos</TabsTrigger>
              <TabsTrigger value="shipments">Rastreios</TabsTrigger>
              <TabsTrigger value="logs">Requisições</TabsTrigger>
            </TabsList>
            <TabsContent value="pix"><PixTab data={data} storeId={store.id} /></TabsContent>
            <TabsContent value="credits"><CreditsTab data={data} storeId={store.id} /></TabsContent>
            <TabsContent value="shipments"><ShipmentsList data={data} storeId={store.id} /></TabsContent>
            <TabsContent value="logs"><LogsList data={data} storeId={store.id} /></TabsContent>
          </Tabs>
        </>)}
      </SheetContent>
    </Sheet>
  );
};
