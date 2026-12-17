import { Link } from "react-router-dom";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { focusTrackSearch } from "./ConsumerBrand";

/** No celular, rastrear e reembolso ficam sempre à mão no rodapé da tela. */
export function MobileActionBar() {
  return (
    <nav aria-label="Ações rápidas" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
        <Button type="button" onClick={focusTrackSearch} className="h-12 font-pro text-base font-bold"><Search aria-hidden />Rastrear</Button>
        <Button asChild variant="outline" className="h-12 font-pro text-base font-bold"><Link to="/reembolso"><RotateCcw aria-hidden />Reembolso</Link></Button>
      </div>
    </nav>
  );
}
