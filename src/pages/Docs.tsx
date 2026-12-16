import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PLATFORM_URL, DOCS_URL } from "@/lib/docsHost";
import { TRACKING_ORIGIN } from "@/lib/serviceUrls";
import { DocsNavigation } from "@/components/docs/DocsNavigation";
import { Code, CopyButton, LiveTest, Section } from "@/components/docs/DocsWidgets";
import { ENDPOINT, ERRORS, FIELDS, PAYLOAD, SNIPPETS } from "@/components/docs/docsData";
import { useCreditMode } from "@/hooks/useCreditMode";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";

export default function Docs() {
  const { enabled: credit } = useCreditMode();
  const [lang, setLang] = useState("Só o link");
  useEffect(() => {
    document.title = "Documentação da API — conX API | ConX Brasil";
    const description = document.querySelector('meta[name="description"]');
    const previous = description?.getAttribute("content");
    description?.setAttribute("content", "Documentação conX API: autenticação, criação de rastreios, campos obrigatórios, exemplos de integração e e-mails da ConX Brasil Express.");
    return () => { if (previous) description?.setAttribute("content", previous); };
  }, []);
  return (
    <div className="theme-pro theme-public docs-site min-h-screen bg-background font-pro-body text-foreground">
      <header className="docs-header sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 lg:px-8">
          <a href={DOCS_URL} className="flex items-center gap-3 font-pro text-base font-extrabold"><BrandMark className="h-7 w-7" /><span>conX <span className="text-primary">API</span></span><span className="hidden border-l border-border pl-3 font-pro-body text-xs font-medium text-muted-foreground sm:block">Documentação</span></a>
          <Button asChild variant="outline" size="sm" className="rounded-lg"><a href={`${PLATFORM_URL}/login`}>Acessar painel <ArrowUpRight className="h-4 w-4" /></a></Button>
        </div>
      </header>
      <div className="docs-layout mx-auto max-w-[1200px] lg:px-8">
        <DocsNavigation />
        <main className="min-w-0 px-5 pb-12 pt-8 sm:px-8 lg:px-10">
          <div id="introducao" className="docs-introduction scroll-mt-24 border-b border-border pb-6">
            <h1 className="font-pro text-2xl font-medium leading-tight sm:text-3xl">Documentação da API</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Envie os dados do pedido em JSON para criar um rastreio e receber o código e o link do cliente. {credit ? "Cada criação bem-sucedida consome 1 crédito; repetir o mesmo pedido com a mesma referência não consome outro." : "Repetir o mesmo pedido com a mesma referência devolve o mesmo rastreio, sem duplicar."}</p>
          </div>
          <Section id="inicio" title="Início rápido">
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
              <li>{credit ? "Crie sua conta na plataforma e compre créditos (1 rastreio criado = 1 crédito)." : "Crie sua conta na plataforma."}</li>
              <li>Em <strong className="text-foreground">Painel → Webhook</strong>, copie o seu link completo (ele já termina com <code className="font-mono text-xs text-foreground">?key=…</code>).</li>
              <li>No servidor do seu site de vendas, logo após a confirmação do pagamento, envie o pedido para esse link com método <strong className="text-foreground">POST</strong> e formato <strong className="text-foreground">JSON</strong>.</li>
              <li>Configure o envio para os campos com os <strong className="text-foreground">nomes exatos</strong> da tabela abaixo. Campos com outros nomes são recusados com erro 400 informando qual falta.</li>
              <li>Use <strong className="text-foreground">Painel → Webhook → Enviar pedido de teste</strong> e confira em "Últimas requisições" se o resultado foi sucesso.</li>
            </ol>
          </Section>

          <Section id="auth" title="Autenticação">
            <p className="text-sm leading-6 text-muted-foreground">Copie o link completo em Painel → Webhook e use-o no servidor do seu site de vendas (nunca no código que roda no navegador). A identificação da loja já está no parâmetro <code className="rounded bg-muted px-1.5 font-mono text-xs text-foreground">?key=</code>; não precisa cadastrar uma chave separada. Para integrações por código, o header X-Api-Key também é aceito. Trate o link como senha e nunca o exponha no navegador do cliente.</p>
          </Section>

          <Section id="endpoint" title="Criar rastreio">
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-3">
              <span className="rounded-md bg-primary px-2.5 py-0.5 text-[10px] font-bold text-primary-foreground">POST</span>
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{ENDPOINT}</code>
              <CopyButton value={ENDPOINT} />
            </div>
            <Code title="Corpo JSON" code={PAYLOAD} />
          </Section>

          <Section id="campos" title="Campos">
            <div className="overflow-x-auto">
              <table className="min-w-[640px] w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr><th className="py-2 pr-3">Campo</th><th className="py-2 pr-3">Tipo</th><th className="py-2 pr-3">Obrigatório</th><th className="py-2">Regra</th></tr>
                </thead>
                <tbody>
                  {FIELDS.map(([f, t, r, d]) => (
                    <tr key={`${f}-${d}`} className="border-t border-border">
                      <td className="py-2 pr-3 font-mono text-foreground">{f}</td>
                      <td className="py-2 pr-3 text-muted-foreground">{t}</td>
                      <td className="py-2 pr-3"><span className={cn("rounded-md px-2 py-0.5 text-[10px] font-bold", r ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{r ? "Sim" : "Não"}</span></td>
                      <td className="py-2 text-muted-foreground">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="exemplos" title="Exemplos de código">
            <div className="flex flex-wrap gap-2">
              {Object.keys(SNIPPETS).map((l) => (
                <Button key={l} type="button" size="sm" variant={lang === l ? "default" : "secondary"} onClick={() => setLang(l)}>{l}</Button>
              ))}
            </div>
            <Code title={lang} code={SNIPPETS[lang]} />
          </Section>

          <Section id="emails" title="E-mails da ConX Brasil Express">
            <p className="text-sm text-muted-foreground">Assim que o pedido é recebido, o cliente recebe um e-mail de confirmação com os produtos, a foto, a quantidade, o endereço e o botão que abre o tracking_url desse pedido. Remetente: rastreio@guardachuvavip.com.</p>
            <p className="text-sm text-muted-foreground">Depois, o cliente é avisado a cada etapa do rastreio: coleta, trânsito, saída para entrega, tentativas de entrega e, quando houver, reembolso. Falhas de envio de e-mail não geram outro pedido nem outro débito.</p>
            <p className="text-sm text-muted-foreground">Reenvios com a mesma referência retornam 200 e replayed: true, sem novo e-mail e sem novo débito; dados diferentes na mesma referência retornam 409.</p>
          </Section>

          <Section id="teste" title="Testar agora"><LiveTest /></Section>

          <Section id="respostas" title="Respostas">
            <Code title="201 — Criado" code={`{\n  "ok": true,\n  "tracking_code": "A7KQ2M9X",\n  "tracking_url": "${TRACKING_ORIGIN}/rastreio/A7KQ2M9X",\n  "shipment_id": "7f3a…",\n  "credits_remaining": ${credit ? 49 : "null"},\n  "billing_mode": "${credit ? "credit" : "external"}",\n  "replayed": false\n}`} />
            <ul className="space-y-2 text-sm">
              {ERRORS.filter(([c]) => credit || c !== "402").map(([c, d]) => (
                <li key={`${c}-${d}`} className="flex gap-3"><span className="w-10 shrink-0 font-mono font-bold text-destructive">{c}</span><span className="text-muted-foreground">{d}</span></li>
              ))}
            </ul>
            <Code title="400 — exemplo" code={`{\n  "error": "Corrija: CPF inválido (CPF inválido); Telefone ausente",\n  "invalid_fields": ["customer_cpf", "customer_phone"]\n}`} />
            <p className="text-sm text-muted-foreground">Reenvio do mesmo pedido (mesma referência e mesmos dados) retorna <strong className="text-foreground">200</strong> com o mesmo <code className="font-mono text-xs">tracking_code</code>, <code className="font-mono text-xs">"replayed": true</code>{credit ? " e nenhum crédito debitado." : "."} Sem <code className="font-mono text-xs">client_reference_id</code>, o mesmo conteúdo reenviado em até 10 minutos também é tratado como reenvio. Todas as respostas são JSON; erros sempre trazem o campo <code className="font-mono text-xs">error</code> em português.</p>
          </Section>

          <Section id="limites" title="Limites e segurança">
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>Corpo de até 20 KB por pedido.</li>
              <li>Cada rastreio pertence só à sua loja; nenhuma outra conta vê seus pedidos.</li>
              {credit && <li>O crédito só é debitado quando o rastreio é criado com sucesso.</li>}
              <li>O CEP precisa pertencer ao estado informado em <code className="font-mono text-xs">address_state</code>; caso contrário o pedido é recusado com erro 400.</li>
              <li>O cliente acompanha pelo <code className="font-mono text-xs">tracking_url</code> ou pelo CPF na página pública, que mostra só o primeiro nome e o CPF mascarado.</li>
            </ul>
          </Section>
          <Section id="checklist" title="Checklist antes de ativar">
            <ul className="space-y-2 text-sm text-muted-foreground">
              {[
                "Link completo do painel colado, incluindo ?key= (ou header X-Api-Key em integrações por código).",
                "Método POST e header Content-Type: application/json.",
                "Nomes dos campos exatamente como na tabela (minúsculas, com _).",
                "amount_cents em centavos inteiros: R$ 299,90 → 29990 (nunca 299.90).",
                "address_state com a sigla de 2 letras (SP, RJ…).",
                "product_image_url pública, abrindo direto no navegador sem login.",
                "client_reference_id com o número do pedido, para reenvios nunca duplicarem nem cobrarem duas vezes.",
                credit ? "Envie o webhook só quando o pagamento estiver aprovado — cada rastreio criado consome 1 crédito." : "Envie o webhook só quando o pagamento estiver aprovado.",
                ...(credit ? ["Saldo de créditos disponível; com saldo zero a resposta é 402 e nenhum rastreio é criado."] : []),
                "CEP do mesmo estado informado em address_state.",
                "Pedido de teste enviado pelo painel com resultado de sucesso em Últimas requisições.",
              ].map((item) => <li key={item} className="flex gap-2"><span className="text-primary">✓</span><span>{item}</span></li>)}
            </ul>
          </Section>
        <footer className="mt-12 flex flex-wrap justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground"><span>conX API · ConX Brasil Express</span><a href={PLATFORM_URL || "/"} className="hover:text-primary">Ir para a plataforma ↗</a></footer>
        </main>
      </div>
    </div>
  );
}
