import { Bell, Menu, Moon, Radio, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AdminTopbarProps {
  title: string;
  connected: boolean;
  isDark: boolean;
  onThemeToggle: () => void;
  onMenuOpen: () => void;
}

export function AdminTopbar({ title, connected, isDark, onThemeToggle, onMenuOpen }: AdminTopbarProps) {
  const date = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date());
  return (
    <header className="admin-topbar">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenuOpen} aria-label="Abrir menu"><Menu /></Button>
        <div className="min-w-0">
          <p className="admin-eyebrow">Central de operações</p>
          <h1>{title}</h1>
          <p className="admin-topbar__date">{date}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className={cn("admin-live", connected && "is-connected")}><Radio className="h-3.5 w-3.5" /><span>{connected ? "Ao vivo" : "Conectando"}</span></div>
        <Button variant="ghost" size="icon" title="Notificações" aria-label="Notificações" className="admin-topbar__notifications"><Bell /></Button>
        <Button variant="ghost" size="icon" onClick={onThemeToggle} title={isDark ? "Modo claro" : "Modo escuro"}>{isDark ? <Sun /> : <Moon />}</Button>
      </div>
    </header>
  );
}