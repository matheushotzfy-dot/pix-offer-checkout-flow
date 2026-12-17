import { Link } from "react-router-dom";
import { RotateCcw, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { consumerHomePath } from "@/lib/host";
import { ConsumerBrand, focusTrackSearch } from "./ConsumerBrand";

const link = "rounded-md py-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ConsumerHeader() {
  return (
    <>
      <div className="public-dark">
        <div className="mx-auto flex h-9 w-full max-w-6xl items-center justify-between gap-3 px-4 text-xs font-semibold text-muted-foreground sm:px-6">
          <p className="flex min-w-0 items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="truncate">Site oficial de rastreio da ConX Brasil Express</span></p>
          <p className="hidden shrink-0 sm:block">Consulta gratuita, 24 horas por dia</p>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to={consumerHomePath()} aria-label="ConX Brasil, início" className="min-w-0"><ConsumerBrand /></Link>
          <nav aria-label="Seções da página" className="hidden items-center gap-7 text-sm font-semibold text-muted-foreground lg:flex">
            <a href="#como-funciona" className={link}>Como rastrear</a>
            <a href="#operacao" className={link}>Nossa operação</a>
            <a href="#etapas" className={link}>Etapas da entrega</a>
            <a href="#duvidas" className={link}>Dúvidas</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="outline" className="hidden h-11 px-4 font-pro font-bold sm:inline-flex"><Link to="/reembolso"><RotateCcw aria-hidden />Reembolso</Link></Button>
            <Button type="button" onClick={focusTrackSearch} className="h-11 px-4 font-pro font-bold"><Search aria-hidden /><span>Rastrear<span className="max-[419px]:hidden"> compra</span></span></Button>
          </div>
        </div>
      </header>
    </>
  );
}
