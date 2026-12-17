import { Link } from "react-router-dom";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConsumerBrand, focusTrackSearch } from "./ConsumerBrand";

const link = "rounded-md py-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ConsumerHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/consumidor" aria-label="ConX Brasil, início" className="min-w-0"><ConsumerBrand /></Link>
        <nav aria-label="Seções da página" className="hidden items-center gap-7 text-sm font-semibold text-muted-foreground lg:flex">
          <a href="#como-funciona" className={link}>Como funciona</a>
          <a href="#etapas" className={link}>Etapas da entrega</a>
          <a href="#duvidas" className={link}>Dúvidas</a>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Button asChild variant="outline" className="hidden h-11 px-4 font-pro font-bold sm:inline-flex"><Link to="/reembolso"><RotateCcw aria-hidden />Reembolso</Link></Button>
          <Button type="button" onClick={focusTrackSearch} className="h-11 px-4 font-pro font-bold"><Search aria-hidden />Rastrear<span className="max-[419px]:hidden">compra</span></Button>
        </div>
      </div>
    </header>
  );
}
