import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logClientError } from "@/lib/errorLog";

export class PurchaseErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logClientError({ scope: "checkout_other", message: error.message, details: { stack: info.componentStack } });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <div className="max-w-sm space-y-4 text-center">
        <h1 className="font-display text-2xl font-bold">Vamos retomar sua compra</h1>
        <p className="text-sm text-muted-foreground">Não foi possível carregar esta página. Se você já gerou um pedido, ele continua salvo.</p>
        <Button onClick={() => window.location.reload()} className="w-full"><RefreshCw className="mr-2 h-4 w-4" />Tentar novamente</Button>
        <a href="/rastreio" className="block text-sm font-semibold text-primary underline">Consultar meu pedido</a>
      </div>
    </main>;
  }
}