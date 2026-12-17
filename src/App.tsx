import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import ScrollToTop from "./components/ScrollToTop";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { ExternalRedirect, PanelHome, RedirectKeepingQuery } from "./components/HostRoutes";
import { DOCS_SITE_URL, hostKind, PUBLIC_SITE_URL, type HostKind } from "./lib/host";

// A home é a única página carregada de imediato: é a que o anúncio abre e a
// que define a primeira impressão no celular. Todas as outras viram pedaços
// separados, baixados só quando necessário — o pacote inicial cai muito.
/**
 * Em 4G instável o download de um pedaço da página pode falhar e a tela fica
 * branca (cliente perdido). Aqui tentamos de novo duas vezes; se ainda assim
 * falhar — quase sempre porque o site foi republicado e o arquivo antigo não
 * existe mais — recarregamos a página uma única vez para pegar a versão nova.
 */
const RELOAD_FLAG = "chunk-reload-once";
function lazyRetry<P extends object>(
  factory: () => Promise<{ default: React.ComponentType<P> }>,
) {
  return lazy(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const mod = await factory();
        try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* private browser */ }
        return mod;
      } catch (error) {
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        let canReload = false;
        try {
          canReload = !sessionStorage.getItem(RELOAD_FLAG);
          if (canReload) sessionStorage.setItem(RELOAD_FLAG, "1");
        } catch { /* render the recovery screen instead of looping */ }
        if (typeof window !== "undefined" && canReload) {
          window.location.reload();
          await new Promise(() => {});
        }
        throw error;
      }
    }
    throw new Error("unreachable");
  });
}

const Auth = lazyRetry(() => import("./pages/Auth.tsx"));
const AdminPanel = lazyRetry(() => import("./pages/AdminPanel.tsx"));
const Consumidor = lazyRetry(() => import("./pages/Consumidor.tsx"));
const Docs = lazyRetry(() => import("./pages/Docs.tsx"));
const Rastreio = lazyRetry(() => import("./pages/Rastreio.tsx"));
const Reembolso = lazyRetry(() => import("./pages/Reembolso.tsx"));
const NotFound = lazyRetry(() => import("./pages/NotFound.tsx"));

const queryClient = new QueryClient();

/** Placeholder neutro: nunca pisca branco puro entre uma tela e outra. */
const RouteFallback = () => <div className="min-h-screen bg-background" aria-busy="true" />;

// A loja de guarda-chuva saiu do ar: este projeto é a plataforma de rastreio.
// As telas antigas (checkout, PIX, obrigado, painel de vendas) permanecem no
// código, sem rota.
const home = <Navigate to="/" replace />;

/** Rotas públicas iguais em todos os endereços. */
const sharedRoutes = (
  <>
    <Route path="/rastreio" element={<Rastreio />} />
    <Route path="/rastreio/:code" element={<Rastreio />} />
    <Route path="/reembolso" element={<Reembolso />} />
    <Route path="/reembolso/:code" element={<Reembolso />} />
    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
    <Route path="*" element={<NotFound />} />
  </>
);

/** Rotas por domínio; quem decide o tipo do endereço é só src/lib/host.ts. */
export const AppRoutes = ({ host = hostKind() }: { host?: HostKind }) => (
  <Suspense fallback={<RouteFallback />}>
    {host === "docs" ? (
      <Routes>
        {/* docs.<domínio>: a documentação da API na própria "/". */}
        <Route path="/" element={<Docs />} />
        <Route path="/docs" element={<RedirectKeepingQuery to="/" />} />
        <Route path="*" element={<ExternalRedirect to={PUBLIC_SITE_URL} />} />
      </Routes>
    ) : host === "panel" ? (
      <Routes>
        {/* painel.<domínio>: login e painel na própria "/", sem trocar a URL. */}
        <Route path="/" element={<PanelHome Login={Auth} Panel={AdminPanel} fallback={<RouteFallback />} />} />
        <Route path="/paineladmin" element={<RedirectKeepingQuery to="/" />} />
        <Route path="/painel" element={<RedirectKeepingQuery to="/" />} />
        {["/login", "/cadastro", "/app", "/consumidor"].map((path) => <Route key={path} path={path} element={home} />)}
        <Route path="/docs" element={<ExternalRedirect to={DOCS_SITE_URL} />} />
        {sharedRoutes}
      </Routes>
    ) : host === "consumer" ? (
      <Routes>
        {/* Domínio principal: "/" é a página do consumidor; login e painel não existem aqui. */}
        <Route path="/" element={<Consumidor />} />
        <Route path="/consumidor" element={<RedirectKeepingQuery to="/" />} />
        {["/login", "/cadastro", "/app", "/paineladmin", "/painel"].map((path) => <Route key={path} path={path} element={home} />)}
        <Route path="/docs" element={<ExternalRedirect to={DOCS_SITE_URL} />} />
        {sharedRoutes}
      </Routes>
    ) : (
      <Routes>
        {/* localhost: comportamento de teste, com a tela de entrar em "/". */}
        <Route path="/" element={<Auth />} />
        {["/login", "/cadastro", "/app"].map((path) => <Route key={path} path={path} element={home} />)}
        <Route path="/paineladmin" element={<AdminPanel />} />
        <Route path="/painel" element={<Navigate to="/paineladmin" replace />} />
        <Route path="/consumidor" element={<Consumidor />} />
        <Route path="/docs" element={<Docs />} />
        {sharedRoutes}
      </Routes>
    )}
  </Suspense>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <AppErrorBoundary><div translate="no"><AppRoutes /></div></AppErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
