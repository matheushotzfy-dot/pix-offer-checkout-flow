import { CalendarClock, Home, Keyboard, type LucideIcon, Mail, MapPinned, PackageSearch, Route, Wallet } from "lucide-react";
import { Reveal } from "./Reveal";

interface Item { Icon: LucideIcon; title: string; text: string }

const STEPS: readonly Item[] = [
  { Icon: Keyboard, title: "Digite o CPF ou o código", text: "Use o CPF informado na compra ou o código de 8 letras e números que a loja enviou." },
  { Icon: Route, title: "Veja o trajeto do pacote", text: "O rastreio mostra o mapa da rota, a previsão de chegada e cada etapa já concluída." },
  { Icon: Home, title: "Receba em casa", text: "O entregador leva o pacote ao endereço da compra. Deixe alguém avisado para receber." },
];

const DETAILS: readonly Item[] = [
  { Icon: PackageSearch, title: "O que você comprou", text: "Foto, nome e quantidade de cada produto que está no pacote." },
  { Icon: MapPinned, title: "Para onde vai", text: "O endereço de entrega informado na compra e o mapa da rota." },
  { Icon: CalendarClock, title: "Quando chega", text: "A previsão de chegada e cada etapa concluída, com data e hora." },
  { Icon: Mail, title: "Avisos por e-mail", text: "Você é avisado quando o pedido é criado, quando entra em trânsito e se não houver ninguém para receber." },
  { Icon: Wallet, title: "Reembolso, se precisar", text: "O andamento da devolução do valor aparece na mesma tela." },
];

export const consumerHeading = "font-pro text-2xl font-extrabold text-foreground sm:text-3xl";

export function HowItWorks() {
  return (
    <section id="como-funciona" aria-labelledby="como-funciona-titulo" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 lg:py-20">
      <p className="text-xs font-bold text-primary">RASTREIO</p>
      <h2 id="como-funciona-titulo" className={consumerHeading}>Rastrear leva menos de um minuto</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">Três passos, sem criar conta e sem instalar nada.</p>
      <Reveal>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ Icon, title, text }, index) => (
            <li key={title} className="rounded-2xl border border-border bg-card p-5 shadow-paper sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
                <span className="font-pro text-xs font-bold text-primary">PASSO {index + 1}</span>
              </div>
              <h3 className="mt-4 font-pro text-lg font-bold text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}

export function TrackingDetails() {
  return (
    <section aria-labelledby="detalhes-titulo" className="border-y border-border bg-card">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 id="detalhes-titulo" className={consumerHeading}>O que aparece no seu rastreio</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">Tudo sobre a sua compra em uma única tela, feita para abrir bem no celular.</p>
        <Reveal>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {DETAILS.map(({ Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-border bg-background p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-cobalt-soft text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                <h3 className="mt-4 font-pro text-base font-bold text-foreground">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
