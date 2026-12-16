import { CopyButton } from "@/components/docs/DocsWidgets";
import { webhookUrl } from "@/lib/serviceUrls";

export interface UserCredentialsProps { name: string; apiKey: string }

/** Texto pronto para enviar ao seller: só a chave, o endereço de envio e a documentação. */
export function credentialsMessage(name: string, apiKey: string, origin: string): string {
  return [
    `Acesso de ${name} ao rastreio conX API`,
    "",
    `Chave de API: ${apiKey}`,
    `Endereço para enviar os pedidos (POST, JSON): ${webhookUrl(apiKey)}`,
    `Documentação: ${origin}/docs`,
    "",
    "Guarde a chave como uma senha e use-a somente no servidor do seu site de vendas.",
  ].join("\n");
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
    <div className="mt-1 flex items-center gap-2">
      <code className="min-w-0 flex-1 break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs text-foreground">{value}</code>
      <CopyButton value={value} label={`Copiar ${label.toLowerCase()}`} />
    </div>
  </div>
);

export const UserCredentials = ({ name, apiKey }: UserCredentialsProps) => {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <div className="space-y-4">
      <Line label="Chave de API" value={apiKey} />
      <Line label="Endereço de envio" value={webhookUrl(apiKey)} />
      <Line label="Documentação" value={`${origin}/docs`} />
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
        <p className="text-xs text-muted-foreground">Mensagem pronta com a chave, o endereço e a documentação.</p>
        <CopyButton value={credentialsMessage(name, apiKey, origin)} label="Copiar tudo" />
      </div>
    </div>
  );
};
