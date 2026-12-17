import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { teamAreaHref } from "@/lib/host";
import { ConsumerBrand } from "./ConsumerBrand";
import { consumerHeading } from "./ConsumerSections";
import { TrackSearchForm } from "./TrackSearchForm";

const col = "flex min-h-11 items-center hover:text-foreground";

export function FinalCta() {
  return (
    <section aria-labelledby="final-titulo" className="border-t border-border bg-cobalt-soft">
      <div className="mx-auto w-full max-w-3xl px-4 py-14 text-center sm:px-6 lg:py-20">
        <h2 id="final-titulo" className={consumerHeading}>Pronto para ver onde está a sua compra?</h2>
        <div className="mt-6 rounded-2xl border border-border bg-card p-4 text-left shadow-paper-lg sm:p-5"><TrackSearchForm /></div>
        <Button asChild variant="outline" className="mt-4 h-12 w-full bg-card px-5 font-pro font-bold sm:w-auto"><Link to="/reembolso"><RotateCcw aria-hidden />Quero pedir reembolso</Link></Button>
      </div>
    </section>
  );
}

export function ConsumerFooter() {
  const team = teamAreaHref();
  return (
    <footer className="public-dark pb-24 md:pb-0">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="min-w-0">
          <ConsumerBrand />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">Transporte e entrega de compras feitas em lojas online, com rastreio de cada trecho da viagem.</p>
        </div>
        <nav aria-label="Para você" className="text-sm font-semibold text-muted-foreground">
          <h2 className="mb-1 font-pro text-xs font-bold text-foreground">PARA VOCÊ</h2>
          <Link to="/rastreio" className={col}>Rastrear compra</Link>
          <Link to="/reembolso" className={col}>Pedir reembolso</Link>
          <a href="#duvidas" className={col}>Dúvidas frequentes</a>
        </nav>
        <nav aria-label="ConX Brasil Express" className="text-sm font-semibold text-muted-foreground">
          <h2 className="mb-1 font-pro text-xs font-bold text-foreground">CONX BRASIL EXPRESS</h2>
          <a href="#operacao" className={col}>Nossa operação</a>
          <a href="#etapas" className={col}>Etapas da entrega</a>
          {team.external ? <a href={team.href} className={col}>Área da equipe</a> : <Link to={team.href} className={col}>Área da equipe</Link>}
        </nav>
      </div>
      <p className="border-t border-border px-4 py-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} ConX Brasil Express. Rastreio de compras e reembolsos.</p>
    </footer>
  );
}
