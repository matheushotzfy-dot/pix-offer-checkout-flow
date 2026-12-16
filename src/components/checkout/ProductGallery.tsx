import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface Image { src: string; alt: string }
interface Props {
  images: Image[];
  className?: string;
}

export const ProductGallery = ({ images, className }: Props) => {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onScroll = () => {
      const idx = Math.round(el.scrollLeft / el.clientWidth);
      setActive(idx);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (paused) return;
    const el = trackRef.current;
    if (!el) return;
    const id = window.setInterval(() => {
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % images.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 5000);
    return () => window.clearInterval(id);
  }, [paused, images.length]);

  const goTo = (i: number) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div
      className={cn("relative", className)}
      onPointerDown={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative rounded-3xl overflow-hidden bg-gradient-glass border-2 border-cobalt/15 shadow-floating">
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory overflow-x-auto scrollbar-hide"
        >
          {images.map((img, i) => (
            <div
              key={img.src}
              className="relative shrink-0 snap-center w-full aspect-[4/5] flex items-center justify-center overflow-hidden bg-card"
            >
              {/* Fundo desfocado da própria foto: preenche as sobras quando a
                  foto é quadrada, sem cortar texto nem bordas da imagem. */}
              <img
                src={img.src}
                alt=""
                aria-hidden="true"
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover scale-110 blur-2xl opacity-60"
              />
              <img
                src={img.src}
                alt={img.alt}
                loading={i === 0 ? "eager" : "lazy"}
                {...(i === 0 ? { fetchpriority: "high" } : {})}
                decoding="async"
                width={800}
                height={1000}
                className="relative w-full h-full object-contain"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          aria-label="Anterior"
          onClick={() => goTo(Math.max(0, active - 1))}
          className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-card/95 shadow-soft border border-border hover:scale-105 transition-transform"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Próxima"
          onClick={() => goTo(Math.min(images.length - 1, active + 1))}
          className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-card/95 shadow-soft border border-border hover:scale-105 transition-transform"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1">
          {images.map((img, i) => (
          <button
              key={img.src}
            type="button"
            onClick={() => goTo(i)}
            className={cn(
              "shrink-0 h-16 w-16 rounded-2xl overflow-hidden border-2 bg-card transition-all",
              i === active ? "border-cobalt shadow-paper" : "border-ink/10 opacity-60 hover:opacity-100",
            )}
          >
            <img loading="lazy" decoding="async" src={img.src} alt="" width={64} height={64} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
};
