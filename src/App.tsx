import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import ScrollToTop from "./components/ScrollToTop";
import { AppErrorBoundary } from "./components/AppErrorBoundary";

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
const AppRoutes = () => (
  <Suspense fallback={<RouteFallback />}>
    <Routes>
      {/* Sem página de apresentação: o site abre direto na tela de entrar da equipe. */}
      <Route path="/" element={<Auth />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      {/* Sem cadastro público nem painel do seller: as contas são emitidas pelo administrador. */}
      <Route path="/cadastro" element={<Navigate to="/" replace />} />
      <Route path="/app" element={<Navigate to="/" replace />} />
      <Route path="/paineladmin" element={<AdminPanel />} />
      <Route path="/painel" element={<Navigate to="/paineladmin" replace />} />
      {/* Página dos consumidores: apresentação da ConX e entrada do rastreio. */}
      <Route path="/consumidor" element={<Consumidor />} />
      <Route path="/docs" element={<Docs />} />
      <Route path="/rastreio" element={<Rastreio />} />
      <Route path="/rastreio/:code" element={<Rastreio />} />
      <Route path="/reembolso" element={<Reembolso />} />
      <Route path="/reembolso/:code" element={<Reembolso />} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Routes>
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
