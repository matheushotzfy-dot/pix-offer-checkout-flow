import { Link } from "react-router-dom";
import { MapPin, RotateCcw, ShieldCheck } from "lucide-react";
import truck from "@/assets/conx/conx-caminhao.webp.asset.json";
import { Button } from "@/components/ui/button";
import { CONSUMER_TRACK_INPUT_ID } from "./ConsumerBrand";
import { TrackSearchForm } from "./TrackSearchForm";

const STAGES = ["Pedido criado", "Em trânsito", "Saiu para entrega"] as const;

/** Topo da página do consumidor: a busca vem primeiro, o caminhão ConX ao lado. */
export function ConsumerHero() {
  return (
    <section id="rastrear" aria-labelledby="consumidor-titulo" className="scroll-mt-20 bg-gradient-to-b from-cobalt-soft to-background">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-20 lg:pt-16">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-card px-3 py-1 text-xs font-bold text-primary"><MapPin className="h-3.5 w-3.5" aria-hidden />Rastreio oficial ConX Brasil</p>
          <h1 id="consumidor-titulo" className="mt-4 break-words font-pro text-[2.1rem] font-extrabold leading-[1.08] text-foreground sm:text-5xl">
            Sua compra está a caminho. <span className="text-primary">Veja onde ela está agora.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Digite o CPF usado na compra ou o código de rastreio e acompanhe cada etapa, da saída do centro de distribuição até a entrega na sua porta.
          </p>
          <div className="mt-6 rounded-2xl border border-border bg-card p-4 shadow-paper-lg sm:p-5">
            <TrackSearchForm inputId={CONSUMER_TRACK_INPUT_ID} cta="Rastrear minha compra" />
            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />Consulta gratuita, sem cadastro e sem senha.</p>
              <Button asChild variant="outline" className="h-12 shrink-0 px-5 font-pro font-bold"><Link to="/reembolso"><RotateCcw aria-hidden />Pedir reembolso</Link></Button>
            </div>
          </div>
        </div>
        <figure className="relative min-w-0">
          <img src={truck.url} alt="Caminhão azul e branco com a marca ConX Brasil Express na lateral, em uma rodovia ao pôr do sol" width={1536} height={1024} decoding="async" className="aspect-[3/2] w-full rounded-2xl object-cover shadow-paper-lg" />
          <figcaption className="mt-3 rounded-xl border border-border bg-card p-3 shadow-paper sm:absolute sm:-bottom-5 sm:left-4 sm:right-4 sm:mt-0 lg:left-6 lg:right-6">
            <span className="block text-xs font-bold text-muted-foreground">CADA ETAPA APARECE NO SEU RASTREIO</span>
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-bold text-foreground">
              {STAGES.map((stage) => <li key={stage} className="flex items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />{stage}</li>)}
            </ol>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
