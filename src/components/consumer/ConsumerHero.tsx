import { Link } from "react-router-dom";
import { CheckCircle2, RotateCcw, Search, ShieldCheck } from "lucide-react";
import truck from "@/assets/conx/conx-caminhao.webp.asset.json";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CONSUMER_TRACK_INPUT_ID } from "./ConsumerBrand";
import { TrackSearchForm } from "./TrackSearchForm";

const PROMISES = ["Coleta no centro de distribuição", "Transferência entre unidades", "Entrega no endereço da compra"] as const;
const REFUND_POINTS = ["Sem senha e sem ligação", "Pode pedir em qualquer etapa da entrega", "Valor devolvido em até 10 dias úteis"] as const;
const tab = "h-11 gap-2 font-pro text-sm font-bold";

/** Topo da página do consumidor: o caminhão ConX em tela cheia e o painel de rastreio e reembolso. */
export function ConsumerHero() {
  return (
    <section id="rastrear" aria-labelledby="consumidor-titulo" className="public-hero relative isolate scroll-mt-20 overflow-hidden">
      <img src={truck.url} alt="Caminhão azul e branco com a marca ConX Brasil Express na lateral, em uma rodovia ao pôr do sol" width={1536} height={1024} decoding="async" className="h-52 w-full object-cover object-[70%_center] sm:h-72 lg:absolute lg:inset-0 lg:-z-20 lg:h-full" />
      <div className="public-hero-shade absolute inset-0 -z-10 hidden lg:block" aria-hidden />
      <div className="mx-auto w-full max-w-6xl px-4 pb-12 pt-8 sm:px-6 lg:py-20">
        <div className="min-w-0 lg:max-w-[34rem]">
          <p className="text-xs font-bold text-primary">TRANSPORTADORA CONX BRASIL EXPRESS</p>
          <h1 id="consumidor-titulo" className="mt-3 break-words font-pro text-[2.1rem] font-extrabold leading-[1.08] sm:text-5xl">
            Sua compra está a caminho. <span className="text-primary">Veja onde ela está agora.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Rastreie pelo CPF usado na compra ou pelo código de rastreio e acompanhe o pacote do centro de distribuição até a sua porta.
          </p>
          <div className="consumer-panel mt-6 rounded-2xl border border-border bg-card p-4 shadow-paper-lg sm:p-5">
            <Tabs defaultValue="rastrear">
              <TabsList className="grid h-auto w-full grid-cols-2 p-1">
                <TabsTrigger value="rastrear" className={tab}><Search className="h-4 w-4 shrink-0 max-[379px]:hidden" aria-hidden />Rastrear compra</TabsTrigger>
                <TabsTrigger value="reembolso" className={tab}><RotateCcw className="h-4 w-4 shrink-0 max-[379px]:hidden" aria-hidden />Reembolso</TabsTrigger>
              </TabsList>
              <TabsContent value="rastrear" className="mt-4">
                <TrackSearchForm inputId={CONSUMER_TRACK_INPUT_ID} cta="Rastrear" />
                <p className="mt-3 flex items-start gap-1.5 border-t border-border pt-3 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />Consulta gratuita, sem cadastro e sem senha.</p>
              </TabsContent>
              <TabsContent value="reembolso" className="mt-4">
                <p className="text-sm font-bold text-foreground">Cancelamento e devolução do valor</p>
                <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
                  {REFUND_POINTS.map((text) => <li key={text} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />{text}</li>)}
                </ul>
                <Button asChild className="mt-4 h-14 w-full font-pro text-base font-bold"><Link to="/reembolso"><RotateCcw aria-hidden />Pedir reembolso</Link></Button>
              </TabsContent>
            </Tabs>
          </div>
          <ul className="mt-6 grid gap-2 text-sm font-semibold sm:grid-cols-3 sm:gap-4">
            {PROMISES.map((text) => <li key={text} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />{text}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
