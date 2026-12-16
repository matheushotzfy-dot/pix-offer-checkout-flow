import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Loader2, PackageCheck, ReceiptText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useCreditMode } from "@/hooks/useCreditMode";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDateTime, formatInt, type AdminData } from "@/lib/adminData";
import { Empty, KpiCard, Panel } from "./KpiCard";

interface AuditRow { id: string; created_at: string; details: { enabled?: boolean } | null }

/** Interruptor geral do modo créditos, com histórico das trocas. */
export const BillingSection = ({ data }: { data: AdminData }) => {
  const mode = useCreditMode();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pending, setPending] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const audit = useQuery<AuditRow[]>({
    queryKey: ["admin-credit-mode-audit"],
    staleTime: 15_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("admin_audit_logs").select("id, created_at, details")
        .eq("action", "credit_mode").order("created_at", { ascending: false }).limit(20);
      if (error) throw new Error(error.message);
      return (rows ?? []) as AuditRow[];
    },
  });

  const totals = data.storeStats.reduce(
    (acc, s) => ({ credit: acc.credit + s.credit_orders, external: acc.external + s.external_orders }),
    { credit: 0, external: 0 },
  );

  const confirm = async () => {
    if (pending === null || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_credit_mode", { p_enabled: pending });
    setBusy(false);
    if (error) {
      toast({ title: "Não foi possível trocar o modo", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: pending ? "Modo créditos ligado" : "Modo créditos desligado" });
    setPending(null);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["credit-mode"] }),
      qc.invalidateQueries({ queryKey: ["admin-credit-mode-audit"] }),
    ]);
  };

  return (
    <div className="space-y-6">
      <Panel title="Modo créditos">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="font-pro text-lg font-bold">
              {mode.isLoading ? "Carregando…" : mode.enabled ? "Ligado — cada rastreio consome 1 crédito" : "Desligado — rastreios entram sem crédito"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode.enabled
                ? "Lojas sem saldo têm o pedido recusado até comprarem créditos."
                : "Nenhuma loja precisa de saldo. O saldo que cada loja já tem fica guardado, intacto, até o modo voltar a ser ligado."}
              {" "}Vale para todas as lojas.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-3 text-sm font-bold">
            <Switch
              checked={mode.enabled}
              disabled={mode.isLoading || busy}
              onCheckedChange={(next) => setPending(next)}
              aria-label="Modo créditos"
            />
            {mode.enabled ? "Ligado" : "Desligado"}
          </label>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Rastreios cobrados por crédito" value={formatInt(totals.credit)} hint="desde o início" Icon={Coins} />
        <KpiCard label="Rastreios sem crédito" value={formatInt(totals.external)} hint="recebidos com o modo desligado" Icon={ReceiptText} tone="accent" />
        <KpiCard label="Total de rastreios" value={formatInt(totals.credit + totals.external)} Icon={PackageCheck} tone="warn" />
      </div>

      <Panel title="Histórico de trocas">
        {audit.isError ? <p className="text-sm text-destructive">Não foi possível carregar o histórico.</p>
          : audit.isPending ? <div className="h-16 animate-pulse rounded-xl bg-muted" />
          : audit.data.length === 0 ? <Empty text="O modo ainda não foi trocado. Ele começa ligado." />
          : (
            <ul className="-my-3 divide-y divide-border">
              {audit.data.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="font-semibold">{row.details?.enabled ? "Ligado" : "Desligado"}</span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(row.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
      </Panel>

      <AlertDialog open={pending !== null} onOpenChange={(open) => { if (!open && !busy) setPending(null); }}>
        <AlertDialogContent className="theme-pro border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-pro">{pending ? "Ligar o modo créditos?" : "Desligar o modo créditos?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending
                ? "A partir de agora cada pedido enviado consome 1 crédito, e lojas sem saldo passam a ter o pedido recusado."
                : "A partir de agora todas as lojas enviam pedidos sem consumir crédito e sem precisar de saldo."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void confirm(); }}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
