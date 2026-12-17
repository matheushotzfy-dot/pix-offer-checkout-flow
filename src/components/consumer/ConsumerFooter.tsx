import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConsumerBrand } from "./ConsumerBrand";
import { consumerHeading } from "./ConsumerSections";
import { TrackSearchForm } from "./TrackSearchForm";

const link = "inline-flex min-h-11 items-center hover:text-foreground";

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
  return (
    <footer className="border-t border-border bg-card pb-24 md:pb-0">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div><ConsumerBrand /><p className="mt-3 text-xs text-muted-foreground">© {new Date().getFullYear()} ConX Brasil Express. Rastreio de compras e reembolsos.</p></div>
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-6 text-sm font-semibold text-muted-foreground">
          <Link to="/rastreio" className={link}>Rastrear compra</Link>
          <Link to="/reembolso" className={link}>Reembolso</Link>
          <a href="#duvidas" className={link}>Dúvidas</a>
          <Link to="/" className={link}>Área da equipe</Link>
        </nav>
      </div>
    </footer>
  );
}
