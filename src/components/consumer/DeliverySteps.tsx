import { BellRing, CircleCheckBig, type LucideIcon, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { consumerHeading } from "./ConsumerSections";
import { Reveal } from "./Reveal";

const STAGES: readonly { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: PackageCheck, title: "Pedido criado", text: "A loja registra a compra e ela ganha um código de rastreio." },
  { Icon: Truck, title: "Em trânsito", text: "O pacote sai do centro de distribuição e segue pelas unidades da rota." },
  { Icon: PackageOpen, title: "Saiu para entrega", text: "O pacote chegou à sua cidade e está com o entregador." },
  { Icon: CircleCheckBig, title: "Entregue", text: "A entrega é confirmada e o rastreio é encerrado." },
];

export function DeliverySteps() {
  return (
    <section id="etapas" aria-labelledby="etapas-titulo" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 lg:py-20">
      <h2 id="etapas-titulo" className={consumerHeading}>As etapas da sua entrega</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">Cada etapa aparece no rastreio com data e hora assim que acontece.</p>
      <Reveal>
        <ol className="mt-8 grid gap-0 md:grid-cols-4 md:gap-4">
          {STAGES.map(({ Icon, title, text }, index) => (
            <li key={title} className="relative flex gap-4 pb-7 last:pb-0 md:block md:pb-0">
              {index < STAGES.length - 1 && <span aria-hidden className="absolute left-6 top-12 h-[calc(100%-3rem)] w-px bg-border md:left-12 md:top-6 md:h-px md:w-[calc(100%-2rem)]" />}
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-0 md:mt-4 md:pr-4">
                <h3 className="font-pro text-lg font-bold text-foreground">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Reveal>
      <div className="mt-8 flex gap-4 rounded-2xl border border-border bg-cobalt-soft p-5 sm:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary"><BellRing className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0">
          <h3 className="font-pro text-base font-bold text-foreground">Não tinha ninguém em casa?</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">O entregador volta em novas tentativas, e cada uma aparece no rastreio. Se mesmo assim a entrega não acontecer, o reembolso é emitido e você é avisado por e-mail.</p>
        </div>
      </div>
    </section>
  );
}
