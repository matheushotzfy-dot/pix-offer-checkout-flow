import center from "@/assets/conx/conx-centro.webp.asset.json";
import dock from "@/assets/conx/conx-doca.webp.asset.json";
import delivery from "@/assets/conx/conx-entrega.webp.asset.json";
import { consumerHeading } from "./ConsumerSections";
import { Reveal } from "./Reveal";

const LEGS: readonly { image: string; alt: string; title: string; text: string }[] = [
  { image: center.url, alt: "Funcionária de colete conferindo um pacote na esteira de um centro de distribuição", title: "Centro de distribuição", text: "O pacote é conferido, etiquetado e separado conforme o destino." },
  { image: dock.url, alt: "Caminhões azuis e brancos sendo carregados nas docas de um armazém", title: "Transferência entre unidades", text: "Ele segue de caminhão pelas unidades da rota até chegar à sua região." },
  { image: delivery.url, alt: "Entregador de uniforme azul entregando uma caixa a uma cliente no portão de casa", title: "Entrega na sua porta", text: "O entregador leva o pacote ao endereço informado na compra." },
];

/** O caminho físico do pacote, com fotos da operação. */
export function Operation() {
  return (
    <section id="operacao" aria-labelledby="operacao-titulo" className="scroll-mt-20 mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <p className="text-xs font-bold text-primary">NOSSA OPERAÇÃO</p>
      <h2 id="operacao-titulo" className={`mt-2 ${consumerHeading}`}>O caminho da sua compra até você</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">Do centro de distribuição à sua porta, cada trecho da viagem é registrado e aparece no seu rastreio.</p>
      <Reveal>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {LEGS.map(({ image, alt, title, text }, index) => (
            <li key={title} className="overflow-hidden rounded-2xl border border-border bg-card shadow-paper">
              <img src={image} alt={alt} width={1200} height={800} loading="lazy" decoding="async" className="aspect-[3/2] w-full object-cover" />
              <div className="p-5">
                <span className="font-pro text-xs font-bold text-primary">TRECHO {index + 1}</span>
                <h3 className="mt-1 font-pro text-lg font-bold text-foreground">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}
