import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Package, LayoutDashboard, Webhook, Truck, CreditCard, LogOut, Loader2, FileText, LifeBuoy,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PlatformShell } from "@/components/platform/PlatformShell";
import { Button } from "@/components/ui/button";

import type { Session } from "@supabase/supabase-js";
import OverviewTab from "@/components/app/OverviewTab";
import WebhookTab from "@/components/app/WebhookTab";
import ShipmentsTab from "@/components/app/ShipmentsTab";
import CreditsTab from "@/components/app/CreditsTab";
import { useCreditMode } from "@/hooks/useCreditMode";
import SupportTab from "@/components/app/SupportTab";

export interface Store {
  id: string;
  user_id: string;
  name: string;
  api_key: string;
}

const TABS = [
  { key: "overview", label: "Visão geral", Icon: LayoutDashboard },
  { key: "webhook", label: "Webhook", Icon: Webhook },
  { key: "shipments", label: "Envios", Icon: Truck },
  { key: "credits", label: "Créditos", Icon: CreditCard },
  { key: "support", label: "Suporte", Icon: LifeBuoy },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const Dashboard = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab");
  // Com o modo créditos desligado pelo administrador, a aba de créditos some do painel.
  const creditMode = useCreditMode();
  const tabs = creditMode.enabled ? TABS : TABS.filter((t) => t.key !== "credits");
  const tab: TabKey = tabs.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "overview";

  const [session, setSession] = useState<Session | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  // Registro das abas já abertas (atualizado durante o render, sem efeito extra).
  const [visited, setVisited] = useState<Set<TabKey>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set(visited).add(tab));

  useEffect(() => {
    document.title = "Painel — conX API";
  }, []);

  // Sessão + guarda de rota.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (!s) navigate("/login", { replace: true });
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) navigate("/login", { replace: true });
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  // Busca ou cria a loja do usuário (nome vem do cadastro).
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
      const { data: existing, error: lookupError } = await supabase
        .from("stores")
        .select("id, user_id, name, api_key")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (cancelled) return;
      if (lookupError) {
        // Falha de leitura não significa "loja inexistente": não cria outra loja.
        setStore(null);
      } else if (existing) {
        setStore(existing as Store);
      } else {
        const name =
          (session.user.user_metadata?.store_name as string | undefined)?.trim() ||
          session.user.email?.split("@")[0] ||
          "Minha Loja";
        const { data: created } = await supabase
          .from("stores")
          .insert({ user_id: session.user.id, name })
          .select("id, user_id, name, api_key")
          .single();
        if (!cancelled && created) setStore(created as Store);
      }
      } catch {
        if (!cancelled) setStore(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [session]);

  const setTab = (t: TabKey) => setParams({ tab: t }, { replace: true });

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/", { replace: true });
  };

  if (loading || !session) {
    return (
      <div className="theme-pro min-h-screen bg-surface-soft flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PlatformShell active={tab} accountName={store?.name ?? "Minha conta"} onSignOut={signOut} storeId={store?.id} creditMode={creditMode.enabled}>
      <main className="mx-auto max-w-7xl">
        <div className="mb-9 flex flex-wrap items-center justify-between gap-3"><div><p className="mb-1 text-xs text-muted-foreground">Meu painel / {TABS.find((item) => item.key === tab)?.label ?? "Visão geral"}</p><h1 className="font-pro text-2xl font-bold">{tab === "overview" ? `Visão geral` : TABS.find((item) => item.key === tab)?.label}</h1></div><span className="flex items-center gap-2 px-1 py-2 text-[11px] font-semibold text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Conta ativa</span></div>

        {!store ? (
          <p className="text-sm text-muted-foreground">Não foi possível carregar sua loja. Recarregue a página.</p>
        ) : (
          // Abas já visitadas ficam montadas (apenas ocultas) para reabrirem instantaneamente com os dados.
          tabs.filter((t) => visited.has(t.key)).map(({ key }) => (
            <div key={key} hidden={key !== tab}>
              {key === "overview" ? <OverviewTab store={store} creditMode={creditMode.enabled} />
                : key === "webhook" ? <WebhookTab store={store} />
                : key === "shipments" ? <ShipmentsTab store={store} />
                : key === "support" ? <SupportTab store={store} />
                : <CreditsTab store={store} />}
            </div>
          ))
        )}
      </main>
    </PlatformShell>
  );
};

export default Dashboard;
