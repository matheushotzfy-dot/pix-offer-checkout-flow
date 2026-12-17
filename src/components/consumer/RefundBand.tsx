import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEPS = [
  "Informe o CPF da compra ou o código de rastreio.",
  "Escolha a compra, conte o motivo e confirme o pedido.",
  "O valor é devolvido em até 10 dias úteis, e você acompanha o andamento no rastreio.",
] as const;

export function RefundBand() {
  return (
    <section id="reembolso" aria-labelledby="reembolso-titulo" className="public-dark scroll-mt-16">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14 lg:py-20">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><RotateCcw className="h-4 w-4" aria-hidden />CANCELAMENTO E REEMBOLSO</p>
          <h2 id="reembolso-titulo" className="mt-3 font-pro text-2xl font-extrabold sm:text-4xl">Precisa cancelar? O valor volta em até 10 dias úteis.</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">O pedido de reembolso é feito aqui mesmo, sem senha e sem ligação. Você pode pedir em qualquer etapa da entrega.</p>
          <Button asChild className="mt-6 h-14 w-full px-6 font-pro text-base font-bold sm:w-auto"><Link to="/reembolso"><RotateCcw aria-hidden />Pedir reembolso</Link></Button>
        </div>
        <ol className="grid gap-3">
          {STEPS.map((text, index) => (
            <li key={text} className="flex items-start gap-4 rounded-2xl border border-border bg-secondary p-4 sm:p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground font-pro text-sm font-extrabold text-background">{index + 1}</span>
              <p className="min-w-0 pt-1.5 text-sm leading-relaxed text-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
