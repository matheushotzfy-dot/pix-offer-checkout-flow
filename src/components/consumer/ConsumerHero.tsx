import { CheckCircle2, MapPin, ShieldCheck } from "lucide-react";
import truck from "@/assets/conx/conx-caminhao.webp.asset.json";
import { TrackSearchForm } from "./TrackSearchForm";

const PROMISES = ["Consulta gratuita, sem cadastro", "Produto, endereço e etapas da entrega", "Atualizado a cada trecho da viagem"] as const;

/** Topo da página do consumidor: a busca vem primeiro, o caminhão ao lado. */
export function ConsumerHero() {
  return (
    <section id="rastrear" aria-labelledby="consumidor-titulo" className="mx-auto grid w-full max-w-6xl scroll-mt-20 items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-20 lg:pt-20">
      <div className="min-w-0">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-cobalt-soft px-3 py-1 text-xs font-bold text-primary"><MapPin className="h-3.5 w-3.5" aria-hidden />Rastreio oficial ConX Brasil Express</p>
        <h1 id="consumidor-titulo" className="mt-4 font-pro text-4xl font-extrabold leading-[1.08] text-foreground sm:text-5xl lg:text-[3.4rem]">
          Sua compra está a caminho. <span className="text-primary">Veja onde ela está agora.</span>
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Digite o CPF usado na compra ou o código de rastreio e acompanhe cada etapa, da saída do centro de distribuição até a entrega na sua porta.
        </p>
        <div className="mt-7 rounded-2xl border border-border bg-card p-4 shadow-paper-lg sm:p-5">
          <TrackSearchForm />
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />Seus dados são usados só para localizar o pedido. O CPF aparece sempre escondido na tela.</p>
        </div>
        <ul className="mt-6 grid gap-2 text-sm font-semibold text-foreground sm:grid-cols-1">
          {PROMISES.map((text) => <li key={text} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />{text}</li>)}
        </ul>
      </div>
      <figure className="relative min-w-0">
        <div className="absolute -inset-3 -z-10 rounded-[2rem] bg-cobalt-soft sm:-inset-4" aria-hidden />
        <img src={truck.url} alt="Caminhão azul e branco da ConX Brasil Express em uma rodovia ao pôr do sol" width={1536} height={1024} decoding="async" className="aspect-[3/2] w-full rounded-2xl object-cover shadow-paper-lg" />
        <figcaption className="absolute bottom-3 left-3 right-3 flex items-center gap-3 rounded-xl border border-border bg-card/95 p-3 shadow-paper sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-xs">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><MapPin className="h-4 w-4" aria-hidden /></span>
          <span className="min-w-0 text-xs leading-snug text-muted-foreground"><strong className="block text-sm text-foreground">Em rota de entrega</strong>Cada parada da viagem aparece no seu rastreio.</span>
        </figcaption>
      </figure>
    </section>
  );
}
