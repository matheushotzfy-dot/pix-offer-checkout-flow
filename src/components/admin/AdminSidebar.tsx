import {
  Activity, BarChart3, Bug, ChevronLeft, ChevronRight, Filter, GitCompareArrows,
  LogOut, Settings, ShieldAlert, ShoppingBag, Tags, Target, Volume2, VolumeX, RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AdminTab = "dashboard" | "sales" | "refunds" | "funil" | "compare" | "errors" | "gwstats" | "anticlone" | "prices" | "gateway";

interface AdminSidebarProps {
  activeTab: AdminTab;
  collapsed: boolean;
  soundEnabled: boolean;
  onTabChange: (tab: AdminTab) => void;
  onCollapsedChange: (collapsed: boolean) => void;
  onSoundToggle: () => void;
  onLogout: () => void;
}

const groups = [
  { label: "Comando", items: [
    { id: "dashboard" as const, label: "Visão geral", icon: BarChart3 },
    { id: "sales" as const, label: "Vendas", icon: ShoppingBag },
    { id: "refunds" as const, label: "Reembolsos", icon: RotateCcw },
    { id: "funil" as const, label: "Funil", icon: Filter },
    { id: "compare" as const, label: "Comparação", icon: GitCompareArrows },
  ] },
  { label: "Inteligência", items: [
    { id: "gwstats" as const, label: "Gateways", icon: Activity },
    { id: "prices" as const, label: "Preços & lucro", icon: Tags },
    { id: "errors" as const, label: "Incidentes", icon: Bug },
  ] },
  { label: "Proteção", items: [
    { id: "anticlone" as const, label: "Anti-clone", icon: ShieldAlert },
    { id: "gateway" as const, label: "Integrações", icon: Settings },
  ] },
];

export function AdminSidebar(props: AdminSidebarProps) {
  return (
    <aside className={cn("admin-sidebar", props.collapsed && "admin-sidebar--collapsed")}>
      <div className="admin-brand">
        <div className="admin-brand__mark"><Target className="h-5 w-5" /></div>
        {!props.collapsed && <div><strong>VIVENPRO</strong><span>Painel da operação</span></div>}
      </div>

      <nav className="admin-nav" aria-label="Navegação do painel">
        {groups.map((group) => (
          <div key={group.label} className="admin-nav__group">
            {!props.collapsed && <p>{group.label}</p>}
            {group.items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={props.collapsed ? label : undefined}
                aria-current={props.activeTab === id ? "page" : undefined}
                className={cn("admin-nav__item", props.activeTab === id && "is-active")}
                onClick={() => props.onTabChange(id)}
              >
                <Icon className="h-[18px] w-[18px]" />
                {!props.collapsed && <span>{label}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="admin-sidebar__footer">
        <Button variant="ghost" size="icon" onClick={props.onSoundToggle} title={props.soundEnabled ? "Desativar sons" : "Ativar sons"}>
          {props.soundEnabled ? <Volume2 /> : <VolumeX />}
        </Button>
        <Button variant="ghost" size="icon" onClick={props.onLogout} title="Sair"><LogOut /></Button>
        <Button variant="ghost" size="icon" onClick={() => props.onCollapsedChange(!props.collapsed)} title="Recolher menu" className="hidden lg:inline-flex">
          {props.collapsed ? <ChevronRight /> : <ChevronLeft />}
        </Button>
      </div>
    </aside>
  );
}