import { useState } from "react";
import { Plus, Save, Trash2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { AdminGoal, AdminProfile, FocusMessage, GoalMetric, GoalPeriod } from "@/hooks/useAdminPersonalization";

interface AdminFocusSettingsProps {
  open: boolean;
  profile: AdminProfile;
  messages: FocusMessage[];
  goals: AdminGoal[];
  onOpenChange: (open: boolean) => void;
  onProfileChange: (patch: Partial<AdminProfile>) => Promise<boolean>;
  onSaveMessage: (message: string, id?: string) => Promise<boolean>;
  onArchiveMessage: (id: string) => Promise<boolean>;
  onSaveGoal: (goal: Omit<AdminGoal, "id" | "position" | "is_active">, id?: string) => Promise<boolean>;
  onArchiveGoal: (id: string) => Promise<boolean>;
  onTestSound: () => void;
}

export function AdminFocusSettings(props: AdminFocusSettingsProps) {
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [metric, setMetric] = useState<GoalMetric>("revenue");
  const [period, setPeriod] = useState<GoalPeriod>("daily");
  const [target, setTarget] = useState("");

  const addGoal = async () => {
    const numericTarget = Number(target.replace(",", "."));
    if (!title.trim() || !Number.isFinite(numericTarget) || numericTarget <= 0) return;
    if (await props.onSaveGoal({ title: title.trim(), metric, period, target_value: numericTarget, is_primary: props.goals.length === 0 })) {
      setTitle(""); setTarget("");
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="admin-dialog max-h-[88dvh] max-w-2xl overflow-y-auto overscroll-contain">
        <DialogHeader><DialogTitle>Seu comando pessoal</DialogTitle><DialogDescription>Configure o que deseja ver e ouvir todos os dias.</DialogDescription></DialogHeader>
        <section className="admin-settings-section">
          <h3>Identidade</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Como quer ser chamado</Label><Input value={props.profile.display_name} onChange={(e) => void props.onProfileChange({ display_name: e.target.value })} /></div>
            <div><Label>Seu lema atual</Label><Input value={props.profile.personal_title} onChange={(e) => void props.onProfileChange({ personal_title: e.target.value })} /></div>
          </div>
        </section>
        <section className="admin-settings-section">
          <div className="flex items-center justify-between"><h3>Som e celebrações</h3><Switch checked={props.profile.sound_enabled} onCheckedChange={(value) => void props.onProfileChange({ sound_enabled: value })} /></div>
          <div className="admin-sound-controls flex items-center gap-4"><Volume2 className="h-4 w-4 shrink-0 text-primary" /><Slider value={[props.profile.sound_volume]} max={100} step={5} onValueChange={([value]) => void props.onProfileChange({ sound_volume: value })} /><Button variant="outline" size="sm" onClick={props.onTestSound}>Testar</Button></div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="admin-toggle-row">Som em venda paga <Switch checked={props.profile.sale_sound_enabled} onCheckedChange={(value) => void props.onProfileChange({ sale_sound_enabled: value })} /></label>
            <label className="admin-toggle-row">Efeitos de conquista <Switch checked={props.profile.celebrations_enabled} onCheckedChange={(value) => void props.onProfileChange({ celebrations_enabled: value })} /></label>
          </div>
        </section>
        <section className="admin-settings-section">
          <h3>Mensagens de foco</h3>
          <div className="flex items-stretch gap-2"><Textarea maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Escreva uma mensagem que relembre sua ambição..." /><Button size="icon" className="h-auto min-h-11 shrink-0" onClick={async () => { if (await props.onSaveMessage(message)) setMessage(""); }} aria-label="Adicionar mensagem"><Plus /></Button></div>
          <div className="space-y-2">{props.messages.map((item) => <div className="admin-list-row" key={item.id}><span>{item.message}</span><Button variant="ghost" size="icon" onClick={() => void props.onArchiveMessage(item.id)} aria-label="Arquivar mensagem"><Trash2 /></Button></div>)}</div>
        </section>
        <section className="admin-settings-section">
          <h3>Metas reais</h3>
          <div className="grid gap-2 sm:grid-cols-2"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nome da meta" /><Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Valor alvo" /></div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Select value={metric} onValueChange={(v) => setMetric(v as GoalMetric)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="revenue">Receita (R$)</SelectItem><SelectItem value="orders">Vendas</SelectItem><SelectItem value="ticket">Ticket médio (R$)</SelectItem><SelectItem value="conversion">Conversão (%)</SelectItem></SelectContent></Select>
            <Select value={period} onValueChange={(v) => setPeriod(v as GoalPeriod)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="daily">Diária</SelectItem><SelectItem value="weekly">Semanal</SelectItem><SelectItem value="monthly">Mensal</SelectItem></SelectContent></Select>
            <Button onClick={() => void addGoal()}><Save className="mr-2 h-4 w-4" />Salvar</Button>
          </div>
          <div className="space-y-2">{props.goals.map((goal) => <div className="admin-list-row" key={goal.id}><span><strong>{goal.title}</strong><small>{goal.period} · {goal.target_value.toLocaleString("pt-BR")}</small></span><Button variant="ghost" size="icon" onClick={() => void props.onArchiveGoal(goal.id)} aria-label="Arquivar meta"><Trash2 /></Button></div>)}</div>
        </section>
      </DialogContent>
    </Dialog>
  );
}