import { useEffect } from "react";
import { consumerHomePath } from "@/lib/host";
import { ConsumerFaq, CONSUMER_FAQ } from "@/components/consumer/ConsumerFaq";
import { ConsumerFooter, FinalCta } from "@/components/consumer/ConsumerFooter";
import { ConsumerHeader } from "@/components/consumer/ConsumerHeader";
import { ConsumerHero } from "@/components/consumer/ConsumerHero";
import { HowItWorks, TrackingDetails } from "@/components/consumer/ConsumerSections";
import { DeliverySteps } from "@/components/consumer/DeliverySteps";
import { Operation } from "@/components/consumer/Operation";
import { MobileActionBar } from "@/components/consumer/MobileActionBar";
import { RefundBand } from "@/components/consumer/RefundBand";
import { TrustStrip } from "@/components/consumer/TrustStrip";

const TITLE = "Rastrear compra por CPF ou código — ConX Brasil";
const DESCRIPTION = "Rastreie sua compra com o CPF ou o código de rastreio: produto, endereço, mapa da rota e etapas da entrega. Peça reembolso em poucos passos.";

/** Perguntas e respostas como dados estruturados; só texto fixo da própria página. */
const FAQ_JSON_LD = JSON.stringify({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: CONSUMER_FAQ.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
});

/** Página do consumidor: apresentação da ConX Brasil, rastreio por CPF ou código e reembolso. */
const Consumidor = () => {
  useEffect(() => {
    document.title = TITLE;
    const meta = document.querySelector('meta[name="description"]');
    const previous = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", DESCRIPTION);
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = FAQ_JSON_LD;
    const canonical = document.createElement("link");
    canonical.rel = "canonical";
    canonical.href = `${window.location.origin}${consumerHomePath()}`;
    document.head.append(script, canonical);
    return () => { script.remove(); canonical.remove(); if (previous !== null) meta?.setAttribute("content", previous); };
  }, []);

  return (
    <div className="theme-pro platform-shell consumer-site flex min-h-[100dvh] flex-col bg-background font-pro-body">
      <a href="#rastrear" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-bold">Ir para o rastreio</a>
      <ConsumerHeader />
      <main className="flex-1">
        <ConsumerHero />
        <TrustStrip />
        <HowItWorks />
        <Operation />
        <TrackingDetails />
        <DeliverySteps />
        <RefundBand />
        <ConsumerFaq />
        <FinalCta />
      </main>
      <ConsumerFooter />
      <MobileActionBar />
    </div>
  );
};

export default Consumidor;
