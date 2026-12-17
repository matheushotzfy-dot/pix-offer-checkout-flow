import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand/BrandLogo";
import { ConsumerHero } from "@/components/consumer/ConsumerHero";
import { HowItWorks, RefundBand, TrackingDetails } from "@/components/consumer/ConsumerSections";
import { CONSUMER_FAQ, ConsumerFaq } from "@/components/consumer/ConsumerFaq";
import { TrackSearchForm } from "@/components/consumer/TrackSearchForm";

const TITLE = "Rastrear compra — ConX Brasil Express";
const DESCRIPTION = "Acompanhe sua compra com o CPF ou o código de rastreio: produto, endereço, etapas da entrega e reembolso em um só lugar.";

/** Perguntas e respostas como dados estruturados; só texto fixo da própria página. */
const FAQ_JSON_LD = JSON.stringify({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: CONSUMER_FAQ.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
});

const Brand = () => (
  <span className="flex items-center gap-2.5"><BrandMark className="h-8 w-8" /><span className="font-pro text-lg font-extrabold leading-none text-foreground">ConX <span className="block text-[10px] font-bold text-muted-foreground">BRASIL EXPRESS</span></span></span>
);

/** Página do consumidor: apresentação da ConX e entrada do rastreio de compras. */
const Consumidor = () => {
  useEffect(() => {
    document.title = TITLE;
    const meta = document.querySelector('meta[name="description"]');
    const previous = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", DESCRIPTION);
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = FAQ_JSON_LD;
    document.head.appendChild(script);
    return () => { script.remove(); if (previous !== null) meta?.setAttribute("content", previous); };
  }, []);

  return (
    <div className="theme-pro platform-shell flex min-h-[100dvh] flex-col bg-background font-pro-body">
      <a href="#rastrear" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-bold">Ir para o rastreio</a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/consumidor" aria-label="ConX Brasil Express, início"><Brand /></Link>
          <nav aria-label="Seções da página" className="hidden items-center gap-7 text-sm font-semibold text-muted-foreground md:flex">
            <a href="#como-funciona" className="hover:text-foreground">Como funciona</a>
            <a href="#duvidas" className="hover:text-foreground">Dúvidas</a>
            <Link to="/reembolso" className="hover:text-foreground">Reembolso</Link>
          </nav>
          <Button asChild className="h-10 px-4 font-pro font-bold"><a href="#rastrear"><Search aria-hidden />Rastrear compra</a></Button>
        </div>
      </header>

      <main className="flex-1">
        <ConsumerHero />
        <HowItWorks />
        <TrackingDetails />
        <RefundBand />
        <ConsumerFaq />
        <section aria-labelledby="final-titulo" className="mx-auto w-full max-w-3xl px-4 py-14 text-center sm:px-6 lg:py-20">
          <h2 id="final-titulo" className="font-pro text-2xl font-extrabold text-foreground sm:text-3xl">Pronto para ver onde está a sua compra?</h2>
          <div className="mt-6 rounded-2xl border border-border bg-card p-4 text-left shadow-paper-lg sm:p-5"><TrackSearchForm /></div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div><Brand /><p className="mt-3 text-xs text-muted-foreground">© {new Date().getFullYear()} ConX Brasil Express. Rastreio de compras.</p></div>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted-foreground">
            <Link to="/rastreio" className="hover:text-foreground">Rastrear compra</Link>
            <Link to="/reembolso" className="hover:text-foreground">Reembolso</Link>
            <Link to="/" className="hover:text-foreground">Área da equipe</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Consumidor;
