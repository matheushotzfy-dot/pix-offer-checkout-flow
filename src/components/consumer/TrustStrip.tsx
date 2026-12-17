import { EyeOff, type LucideIcon, Search, UserRoundX } from "lucide-react";

const ITEMS: readonly { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: Search, title: "Consulta gratuita", text: "Rastreie quantas vezes quiser." },
  { Icon: UserRoundX, title: "Sem cadastro", text: "Só o CPF da compra ou o código." },
  { Icon: EyeOff, title: "CPF sempre escondido", text: "Ele nunca aparece inteiro na tela." },
];

export function TrustStrip() {
  return (
    <section aria-label="Garantias da consulta" className="border-y border-border bg-card">
      <ul className="mx-auto grid w-full max-w-6xl gap-x-6 gap-y-4 px-4 py-6 sm:grid-cols-3 sm:px-6">
        {ITEMS.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cobalt-soft text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 text-sm leading-snug text-muted-foreground"><strong className="block font-pro text-base text-foreground">{title}</strong>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
