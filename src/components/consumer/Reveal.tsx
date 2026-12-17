import { useEffect, useRef, useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Entrada suave ao rolar: só desloca, nunca esconde, para o conteúdo estar sempre legível. */
export function Reveal({ className, children, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setShown(true); observer.disconnect(); }
    }, { rootMargin: "0px 0px -8% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={cn("transition-transform duration-500 ease-out motion-reduce:transition-none", shown ? "translate-y-0" : "translate-y-3 motion-reduce:translate-y-0", className)} {...props}>
      {children}
    </div>
  );
}
