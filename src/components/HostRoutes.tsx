import { useEffect, useState, type ComponentType } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

/** Redireciona mantendo os parâmetros (?s=usuarios etc.) e a âncora. */
export function RedirectKeepingQuery({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: to, search, hash }} replace />;
}

export interface PanelHomeProps {
  Login: ComponentType<{ onSignedIn?: () => void }>;
  Panel: ComponentType<{ onSignedOut?: () => void }>;
  fallback: JSX.Element;
}

/**
 * "/" do subdomínio do painel: mostra o login ou o painel no mesmo endereço,
 * sem trocar a URL. A conferência de administrador continua dentro das telas.
 */
export function PanelHome({ Login, Panel, fallback }: PanelHomeProps) {
  const [view, setView] = useState<"loading" | "login" | "panel">("loading");

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => { if (alive) setView(data.session ? "panel" : "login"); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive && !session) setView("login"); });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  if (view === "loading") return fallback;
  return view === "panel" ? <Panel onSignedOut={() => setView("login")} /> : <Login onSignedIn={() => setView("panel")} />;
}

/** Sai para outro endereço (subdomínio), trocando a página inteira. */
export function ExternalRedirect({ to }: { to: string }) {
  useEffect(() => { window.location.replace(to); }, [to]);
  return null;
}
