import { DOCS_URL } from "@/lib/docsHost";
import { forwardRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BookOpen, ChevronRight, Code2, CreditCard, LifeBuoy, Coins, LayoutDashboard, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, Truck, UserRound, Webhook, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";

export interface PlatformNavItem { key: string; title: string; to: string; Icon: LucideIcon; description?: string; badge?: number }
export interface PlatformShellProps {
  children: ReactNode; active?: string; accountName?: string; onSignOut?: () => void;
  storeId?: string; admin?: boolean; items?: PlatformNavItem[];
  /** Falso quando o administrador desligou a cobrança por créditos: some com saldo e compra. */
  creditMode?: boolean;
}
const LINKS: PlatformNavItem[] = [
  { key: "overview", title: "Visão geral", to: "/app", Icon: LayoutDashboard, description: "Acompanhe sua operação" },
  { key: "shipments", title: "Meus rastreios", to: "/app?tab=shipments", Icon: Truck, description: "Pedidos e links de acompanhamento" },
  { key: "webhook", title: "Webhooks", to: "/app?tab=webhook", Icon: Webhook, description: "Integração e requisições" },
  { key: "credits", title: "Créditos", to: "/app?tab=credits", Icon: CreditCard, description: "Saldo e histórico de compras" },
  { key: "support", title: "Suporte", to: "/app?tab=support", Icon: LifeBuoy, description: "Chamados com nossa equipe" },
  { key: "docs", title: "Documentação", to: DOCS_URL, Icon: Code2, description: "Guia de integração da API" },
];

type NavAnchorProps = Omit<ComponentPropsWithoutRef<"a">, "href"> & { to: string };
/**
 * Internal paths use client-side navigation (no full page reload, so session,
 * store and cached data survive); external URLs such as the docs host stay plain links.
 */
const NavAnchor = forwardRef<HTMLAnchorElement, NavAnchorProps>(({ to, ...props }, ref) =>
  to.startsWith("/") ? <Link ref={ref} to={to} {...props} /> : <a ref={ref} href={to} {...props} />);
NavAnchor.displayName = "NavAnchor";
export function PlatformShell({ children, active = "overview", accountName, onSignOut, storeId, admin = false, items: itemsProp, creditMode = true }: PlatformShellProps) {
  const items = itemsProp ?? (creditMode ? LINKS : LINKS.filter((l) => l.key !== "credits"));
  const showCredits = Boolean(storeId) && creditMode;
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const wallet = useQuery({ queryKey: ["shell-wallet", storeId], enabled: showCredits, staleTime: 15000, refetchInterval: 30000,
    queryFn: async () => { if (!storeId) return 0; const { data, error } = await supabase.from("credit_wallets").select("balance").eq("store_id", storeId).maybeSingle(); if (error) throw error; return data?.balance ?? 0; } });
  return (
    <div className="theme-pro platform-shell min-h-screen font-pro-body">
      <header className="platform-topbar sticky top-0 z-40 flex h-16 items-center justify-between gap-3 px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={menuOpen} onClick={() => { setCollapsed(false); setMenuOpen(!menuOpen); }}>{menuOpen ? <X /> : <Menu />}</Button>
          <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? "Expandir menu" : "Recolher menu"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
          <Link to="/" className="flex items-center gap-2.5"><BrandMark /><BrandName className="text-xl" /></Link>
          {admin && <span className="hidden border-l border-border pl-4 text-xs font-semibold text-muted-foreground sm:block">ADMINISTRADOR</span>}
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <span className="hidden max-w-48 items-center gap-2 truncate text-xs sm:flex"><UserRound className="h-4 w-4 shrink-0" /><span className="truncate">{accountName ?? "Minha conta"}</span></span>
          {onSignOut && <Button variant="ghost" size="sm" onClick={onSignOut} aria-label="Sair da conta"><LogOut /><span className="hidden sm:inline">Sair</span></Button>}
        </div>
      </header>
      <div className="flex">
        {menuOpen && <div className="platform-menu-backdrop fixed inset-0 top-16 z-20 lg:hidden" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <aside aria-label="Navegação do painel" className={cn("platform-sidebar fixed bottom-0 left-0 top-16 z-30 overflow-y-auto bg-card lg:sticky lg:top-16 lg:h-[calc(100dvh-64px)] lg:shrink-0", collapsed ? "is-collapsed w-20" : "w-[264px]", !menuOpen && "hidden lg:flex", menuOpen && "flex")}>
          {collapsed && <div className="flex w-full justify-center pb-5 pt-6"><Tooltip><TooltipTrigger asChild><span tabIndex={0} className="flex h-10 w-10 items-center justify-center rounded-full bg-cobalt-soft font-pro text-xs font-bold text-primary" aria-label={accountName ?? "Minha conta"}>{(accountName ?? "RP").slice(0, 2).toUpperCase()}</span></TooltipTrigger><TooltipContent side="right">{accountName ?? "Minha conta"}</TooltipContent></Tooltip></div>}
          {!collapsed && <div className="px-6 pb-7 pt-8">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cobalt-soft font-pro text-sm font-bold text-primary">{(accountName ?? "RP").slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0"><p className="truncate text-sm font-bold">{accountName ?? "Minha conta"}</p><p className="mt-1 text-[11px] text-muted-foreground">{admin ? "Administrador" : "Conta do lojista"}</p></div>
            </div>
          </div>}
          {!collapsed && <p className="px-6 pb-3 text-[10px] font-bold text-muted-foreground">{admin ? "ADMINISTRAÇÃO" : "PRINCIPAL"}</p>}
          <nav aria-label="Menu principal" className={cn("w-full space-y-1", collapsed ? "px-4" : "px-3")}>
            {items.map(({ key, title, to, Icon, badge }) => <Tooltip key={key}><TooltipTrigger asChild><NavAnchor to={to} aria-label={title} aria-current={active === key ? "page" : undefined} onClick={() => setMenuOpen(false)} className={cn("platform-nav-item group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary", collapsed && "h-12 w-12 justify-center p-0", active === key && "is-active")}>
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {collapsed && !!badge && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />}
              {!collapsed && <><span className="min-w-0 flex-1 text-[13px] font-semibold">{title}</span>{!!badge && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground tabular-nums">{badge > 99 ? "99+" : badge}</span>}{active === key && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}</>}
            </NavAnchor></TooltipTrigger>{collapsed && <TooltipContent side="right" sideOffset={12}>{title}</TooltipContent>}</Tooltip>)}
          </nav>
          {collapsed && <nav aria-label="Acessos rápidos" className="mt-auto flex w-full flex-col items-center gap-2 pb-5 pt-6">
            {(showCredits ? [{ to: "/app?tab=credits", title: "Gerenciar créditos", Icon: Coins }] : [{ to: "/rastreio", title: "Consultar rastreio", Icon: ArrowUpRight }]).map(({ to, title, Icon }) => <Tooltip key={to}><TooltipTrigger asChild><Button asChild variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground"><Link to={to} aria-label={title}><Icon className="h-[18px] w-[18px]" /></Link></Button></TooltipTrigger><TooltipContent side="right">{title}</TooltipContent></Tooltip>)}
          </nav>}
          {!collapsed && <div className="mt-auto px-6 pb-6 pt-10">
            {showCredits && <div className="mb-7 border-t border-border/70 pt-5"><p className="flex items-center gap-2 text-[11px] text-muted-foreground"><Coins className="h-3.5 w-3.5" /> Créditos disponíveis</p><p className="mt-2 font-pro text-2xl font-bold tabular-nums">{wallet.isError ? "—" : wallet.isPending ? "…" : wallet.data?.toLocaleString("pt-BR")}</p><Link to="/app?tab=credits" className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary">Gerenciar saldo <ArrowUpRight className="h-3.5 w-3.5" /></Link></div>}
            {!storeId && <Link to="/rastreio" className="mb-4 flex items-center justify-between text-xs text-muted-foreground hover:text-primary">Consultar um rastreio <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
            <a href={DOCS_URL} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary"><BookOpen className="h-3.5 w-3.5" /> Central de integração</a>
          </div>}
        </aside>
        <div className="platform-workspace min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-9">{children}</div>
      </div>
    </div>
  );
}
