import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { consumerHeading } from "./ConsumerSections";

export const CONSUMER_FAQ: readonly { question: string; answer: string }[] = [
  { question: "Onde encontro o código de rastreio?", answer: "O código tem 8 letras e números e é informado pela loja onde você comprou, no e-mail de confirmação do pedido. Se você não tiver o código, use o CPF informado na compra: ele encontra o pedido do mesmo jeito." },
  { question: "Digitei o CPF e o pedido não apareceu. E agora?", answer: "Confira se o CPF é o mesmo usado na compra. Se a compra acabou de ser feita, aguarde alguns minutos e tente de novo: o pedido aparece assim que a loja o registra." },
  { question: "Não recebi o e-mail com o rastreio. O que eu faço?", answer: "Veja a caixa de spam e a aba de promoções. Mesmo sem o e-mail, você consegue rastrear aqui com o CPF da compra." },
  { question: "Não tinha ninguém em casa na hora da entrega. O que acontece?", answer: "O entregador volta ao endereço em novas tentativas, e cada uma delas aparece no rastreio com data e hora. Se a entrega não acontecer depois das tentativas, o reembolso é emitido." },
  { question: "Como peço o reembolso da minha compra?", answer: "Abra a página de reembolso, informe o CPF da compra ou o código e confirme o pedido. O prazo para o valor voltar é de até 10 dias úteis, e o andamento fica visível no rastreio." },
  { question: "Quanto tempo leva para o reembolso cair?", answer: "O prazo é de até 10 dias úteis depois que o reembolso é emitido. Se o pagamento não puder ser concluído, o rastreio mostra o motivo e pede uma nova chave PIX para receber." },
  { question: "Meus dados ficam protegidos?", answer: "O CPF é usado só para localizar o pedido e aparece sempre escondido na tela. O endereço de entrega é mostrado a quem informa o CPF ou o código da compra, por isso não compartilhe o código com desconhecidos." },
];

export function ConsumerFaq() {
  return (
    <section id="duvidas" aria-labelledby="duvidas-titulo" className="scroll-mt-20">
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 id="duvidas-titulo" className={consumerHeading}>Dúvidas frequentes</h2>
        <Accordion type="single" collapsible className="mt-6">
          {CONSUMER_FAQ.map(({ question, answer }) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger className="min-h-14 text-left font-pro text-base font-bold text-foreground">{question}</AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
