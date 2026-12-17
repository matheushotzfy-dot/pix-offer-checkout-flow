import { Link } from "react-router-dom";
import { CalendarClock, Home, type LucideIcon, MapPinned, PackageCheck, PackageSearch, RotateCcw, Truck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Item { Icon: LucideIcon; title: string; text: string }

const STEPS: readonly Item[] = [
  { Icon: PackageCheck, title: "Compra confirmada", text: "Assim que o pagamento é aprovado, a loja registra o pedido e ele ganha um código de rastreio." },
  { Icon: Truck, title: "Em viagem", text: "O pacote sai do centro de distribuição e passa pelas unidades da rota até chegar à sua cidade." },
  { Icon: Home, title: "Entrega na sua porta", text: "O entregador leva o pacote ao endereço da compra. Se não houver ninguém, ele volta em novas tentativas." },
];

const DETAILS: readonly Item[] = [
  { Icon: PackageSearch, title: "O que você comprou", text: "Foto, nome e quantidade de cada produto que está no pacote." },
  { Icon: MapPinned, title: "Para onde vai", text: "O endereço de entrega informado na compra e o mapa da rota." },
  { Icon: CalendarClock, title: "Quando chega", text: "A previsão de chegada e cada etapa já concluída, com data e hora." },
  { Icon: Wallet, title: "Reembolso, se precisar", text: "O andamento do seu pedido de devolução do valor, na mesma tela." },
];

const heading = "font-pro text-2xl font-extrabold text-foreground sm:text-3xl";

export function HowItWorks() {
  return (
    <section id="como-funciona" aria-labelledby="como-funciona-titulo" className="scroll-mt-20 border-y border-border bg-card">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 id="como-funciona-titulo" className={heading}>Como a sua entrega acontece</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">Três etapas, todas visíveis no rastreio.</p>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ Icon, title, text }, index) => (
            <li key={title} className="rounded-2xl border border-border bg-background p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
                <span className="font-pro text-xs font-bold text-muted-foreground">ETAPA {index + 1}</span>
              </div>
              <h3 className="mt-4 font-pro text-lg font-bold text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function TrackingDetails() {
  return (
    <section aria-labelledby="detalhes-titulo" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <h2 id="detalhes-titulo" className={heading}>O que aparece no seu rastreio</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DETAILS.map(({ Icon, title, text }) => (
          <li key={title} className="rounded-2xl border border-border bg-card p-5 shadow-paper">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-cobalt-soft text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-4 font-pro text-base font-bold text-foreground">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RefundBand() {
  return (
    <section aria-labelledby="reembolso-titulo" className="public-dark">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between lg:py-16">
        <div className="min-w-0 max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><RotateCcw className="h-4 w-4" aria-hidden />CANCELAMENTO E REEMBOLSO</p>
          <h2 id="reembolso-titulo" className="mt-3 font-pro text-2xl font-extrabold sm:text-3xl">Precisa cancelar? O valor volta em até 10 dias úteis.</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">Peça o reembolso com o CPF da compra e acompanhe o pagamento pela mesma página.</p>
        </div>
        <Button asChild variant="secondary" className="h-12 shrink-0 px-6 font-pro font-bold"><Link to="/reembolso">Pedir ou acompanhar reembolso</Link></Button>
      </div>
    </section>
  );
}
