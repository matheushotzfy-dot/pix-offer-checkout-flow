import { lazy, Suspense, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import ScrollToTop from "./components/ScrollToTop";
import MetaPixelTracker from "./components/MetaPixelTracker";
import { PurchaseErrorBoundary } from "./components/PurchaseErrorBoundary";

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
function lazyRetry<T extends { default: React.ComponentType }>(
  factory: () => Promise<T>,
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

const importCheckout = () => import("./pages/Checkout.tsx");
const importPix = () => import("./pages/Pix.tsx");

const Checkout = lazyRetry(importCheckout);
const Pix = lazyRetry(importPix);
const PostSell = lazyRetry(() => import("./pages/PostSell"));
const Obrigado = lazyRetry(() => import("./pages/Obrigado.tsx"));
const Rastreio = lazyRetry(() => import("./pages/Rastreio.tsx"));
const Reembolso = lazyRetry(() => import("./pages/Reembolso.tsx"));
const Admin = lazyRetry(() => import("./pages/Admin.tsx"));
const NotFound = lazyRetry(() => import("./pages/NotFound.tsx"));

const queryClient = new QueryClient();

/**
 * Baixa checkout e PIX em segundo plano assim que o celular fica ocioso.
 * Quando o cliente clicar em comprar, o arquivo já está no cache: a troca de
 * tela é instantânea, sem tela em branco em conexão fraca.
 */
const usePrefetchFunnel = () => {
  useEffect(() => {
    const run = () => {
      void importCheckout().catch(() => {});
      void importPix().catch(() => {});
    };
    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (typeof ric === "function") {
      ric(run, { timeout: 4000 });
      return;
    }
    const id = window.setTimeout(run, 2500);
    return () => window.clearTimeout(id);
  }, []);
};

/** Placeholder neutro: nunca pisca branco puro entre uma tela e outra. */
const RouteFallback = () => <div className="min-h-screen bg-background" aria-busy="true" />;

const AppRoutes = () => {
  usePrefetchFunnel();
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pix/:orderId" element={<Pix />} />
        <Route path="/pos-venda/:orderId" element={<PostSell />} />
        <Route path="/obrigado/:orderId" element={<Obrigado />} />
        <Route path="/rastreio" element={<Rastreio />} />
        <Route path="/rastreio/:code" element={<Rastreio />} />
        <Route path="/reembolso" element={<Reembolso />} />
        <Route path="/reembolso/:code" element={<Reembolso />} />
        <Route path="/painel" element={<Admin />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <MetaPixelTracker />
        <PurchaseErrorBoundary><div translate="no"><AppRoutes /></div></PurchaseErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
