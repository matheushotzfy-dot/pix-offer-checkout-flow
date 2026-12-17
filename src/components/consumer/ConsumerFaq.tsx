import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export const CONSUMER_FAQ: readonly { question: string; answer: string }[] = [
  { question: "Onde encontro o código de rastreio?", answer: "O código tem 8 letras e números e é informado pela loja onde você comprou. Se você não tiver o código, use o CPF informado na compra: ele encontra o pedido do mesmo jeito." },
  { question: "Digitei o CPF e o pedido não apareceu. E agora?", answer: "O rastreio só mostra compras com o pagamento já confirmado. Se você acabou de pagar, aguarde alguns minutos e tente de novo. Confira também se o CPF é o mesmo usado na compra." },
  { question: "Não tinha ninguém em casa na hora da entrega. O que acontece?", answer: "O entregador volta ao endereço em novas tentativas, e cada uma delas aparece no rastreio com data e hora. Deixe alguém avisado para receber o pacote." },
  { question: "Como peço o reembolso da minha compra?", answer: "Abra a página de reembolso, informe o CPF da compra e confirme o pedido. O prazo para o valor voltar é de até 10 dias úteis, e o andamento fica visível no rastreio." },
  { question: "Meus dados ficam protegidos?", answer: "Sim. O CPF é usado só para localizar o pedido e aparece sempre escondido na tela. O endereço de entrega só é mostrado a quem informa o CPF ou o código da compra." },
];

export function ConsumerFaq() {
  return (
    <section id="duvidas" aria-labelledby="duvidas-titulo" className="scroll-mt-20 border-t border-border bg-card">
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 id="duvidas-titulo" className="font-pro text-2xl font-extrabold text-foreground sm:text-3xl">Dúvidas frequentes</h2>
        <Accordion type="single" collapsible className="mt-6">
          {CONSUMER_FAQ.map(({ question, answer }) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger className="text-left font-pro text-base font-bold text-foreground">{question}</AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
