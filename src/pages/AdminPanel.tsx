import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LayoutDashboard, Loader2, Package, RefreshCw, ShieldAlert, Truck, Users, Webhook } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PlatformShell } from "@/components/platform/PlatformShell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { adminPath } from "@/lib/host";
import { useAdminData } from "@/lib/adminData";
import { OverviewSection } from "@/components/admin-panel/OverviewSection";
import { RefundsSection } from "@/components/admin-panel/RefundsSection";
import { UsersSection } from "@/components/admin-panel/UsersSection";
import { LogsSection, ShipmentsSection } from "@/components/admin-panel/ListSections";

const NAV = [
  { key: "overview", label: "Visão geral", Icon: LayoutDashboard },
  { key: "users", label: "Usuários", Icon: Users },
  { key: "shipments", label: "Rastreios", Icon: Truck },
  { key: "refunds", label: "Reembolsos", Icon: Package },
  { key: "logs", label: "Webhooks", Icon: Webhook },
] as const;
type Key = (typeof NAV)[number]["key"];

type Gate = { state: "loading" } | { state: "denied" } | { state: "ok"; email: string; userId: string };

export interface AdminPanelProps {
  /** No subdomínio do painel o login aparece na mesma URL: avisa em vez de navegar. */
  onSignedOut?: () => void;
}

const AdminPanel = ({ onSignedOut }: AdminPanelProps) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (NAV.find((n) => n.key === params.get("s"))?.key ?? "overview") as Key;
  const [gate, setGate] = useState<Gate>({ state: "loading" });
  const queryClient = useQueryClient();
  const query = useAdminData(gate.state === "ok" ? gate.userId : null);

  useEffect(() => { document.title = "Admin — conX API"; }, []);

  /** Sem sessão: volta para a tela de entrar (mesma URL no subdomínio do painel). */
  const leave = () => { if (onSignedOut) onSignedOut(); else navigate("/", { replace: true }); };

  // Guarda: precisa de sessão e papel admin (verificado no banco).
  useEffect(() => {
    let alive = true;
    let generation = 0;
    const check = async () => {
      const current = ++generation;
      setGate({ state: "loading" });
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!alive || current !== generation) return;
      if (!user) {
        void queryClient.cancelQueries({ queryKey: ["admin-data"] });
        queryClient.removeQueries({ queryKey: ["admin-data"] });
        leave(); return;
      }
      const { data: role, error } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
      if (alive && current === generation) setGate(role && !error ? { state: "ok", email: user.email ?? "", userId: user.id } : { state: "denied" });
    };
    void check();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "TOKEN_REFRESHED") return;
      // Do not await backend calls inside the auth callback.
      setGate({ state: "loading" });
      setTimeout(() => { if (alive) void check(); }, 0);
    });
    return () => { alive = false; generation++; subscription.unsubscribe(); };
  }, [navigate, queryClient]);

  const signOut = async () => { await supabase.auth.signOut(); leave(); };

  if (gate.state !== "ok") {
    return (
      <div className="theme-pro flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
        {gate.state === "loading" ? <Loader2 className="h-6 w-6 animate-spin text-primary" /> : (
          <>
            <ShieldAlert className="h-10 w-10 text-destructive" />
            <p className="font-pro text-lg font-bold">Acesso restrito a administradores</p>
            {onSignedOut
              ? <button type="button" onClick={() => void signOut()} className="text-sm font-bold text-primary hover:underline">Voltar para a entrada</button>
              : <Link to="/" className="text-sm font-bold text-primary hover:underline">Voltar para a entrada</Link>}
          </>
        )}
      </div>
    );
  }

  const current = NAV.find((n) => n.key === tab) ?? NAV[0];
  const d = query.data;

  return (
    <PlatformShell admin active={tab} accountName={gate.email} onSignOut={signOut} items={NAV.map((n) => ({key: n.key, title: n.label, to: `${adminPath()}?s=${n.key}`, Icon: n.Icon}))}>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-border pb-5">
          <div>
            <h1 className="font-pro text-xl font-extrabold tracking-normal">{current.label}</h1>
            <p className="text-xs text-muted-foreground">
              {query.dataUpdatedAt ? `Atualizado às ${new Date(query.dataUpdatedAt).toLocaleTimeString("pt-BR")}` : "Carregando…"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => query.refetch()} aria-label="Atualizar">
              <RefreshCw className={cn("h-4 w-4", query.isFetching && "animate-spin")} />
            </Button>
          </div>
        </header>

        <main className="py-6">
          {query.isError ? (
            <p className="text-sm text-destructive">Não foi possível carregar os dados. Tente atualizar.</p>
          ) : !d ? (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-card" />)}
            </div>
          ) : tab === "overview" ? <OverviewSection data={d} />
            : tab === "users" ? <UsersSection data={d} />
            : tab === "shipments" ? <ShipmentsSection data={d} />
            : tab === "refunds" ? <RefundsSection data={d} />
            : <LogsSection data={d} />}
        </main>
      </div>
    </PlatformShell>
  );
};

export default AdminPanel;
