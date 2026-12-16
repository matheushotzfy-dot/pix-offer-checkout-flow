import { BookOpen, KeyRound } from "lucide-react";
import { CopyButton } from "@/components/docs/DocsWidgets";

export interface UserCredentialsProps { name: string; apiKey: string }

/** Texto pronto para enviar ao seller: só a chave de API e a documentação. */
export function credentialsMessage(name: string, apiKey: string, origin: string): string {
  return [
    `Acesso de ${name} ao rastreio conX API`,
    "",
    `Chave de API: ${apiKey}`,
    `Documentação: ${origin}/docs`,
    "",
    "Guarde a chave como uma senha e use-a somente no servidor do seu site de vendas.",
  ].join("\n");
}

const Line = ({ label, value, Icon }: { label: string; value: string; Icon: typeof KeyRound }) => (
  <div className="rounded-xl border border-border bg-muted/40 p-3">
    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</p>
    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{value}</code>
      <CopyButton value={value} label={`Copiar ${label.toLowerCase()}`} />
    </div>
  </div>
);

export const UserCredentials = ({ name, apiKey }: UserCredentialsProps) => {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <div className="space-y-3">
      <Line label="Chave de API" value={apiKey} Icon={KeyRound} />
      <Line label="Documentação" value={`${origin}/docs`} Icon={BookOpen} />
      <div className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Mensagem pronta para mandar ao seller, com a chave e a documentação.</p>
        <CopyButton value={credentialsMessage(name, apiKey, origin)} label="Copiar tudo" />
      </div>
    </div>
  );
};
