import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { focusTrackSearch } from "./ConsumerBrand";

/**
 * No celular, rastrear e reembolso ficam à mão no rodapé da tela depois que a
 * pessoa rola para além do topo, onde o painel já oferece os dois.
 */
export function MobileActionBar() {
  const [pastHero, setPastHero] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("rastrear");
    if (!hero || typeof IntersectionObserver === "undefined") { setPastHero(true); return; }
    const observer = new IntersectionObserver(([entry]) => setPastHero(!entry.isIntersecting));
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    <nav aria-label="Ações rápidas" aria-hidden={!pastHero} className={cn("fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-300 motion-reduce:transition-none md:hidden", pastHero ? "translate-y-0" : "invisible translate-y-full")}>
      <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
        <Button type="button" onClick={focusTrackSearch} className="h-12 font-pro text-base font-bold"><Search aria-hidden />Rastrear</Button>
        <Button asChild variant="outline" className="h-12 font-pro text-base font-bold"><Link to="/reembolso"><RotateCcw aria-hidden />Reembolso</Link></Button>
      </div>
    </nav>
  );
}
