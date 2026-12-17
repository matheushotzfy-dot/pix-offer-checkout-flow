import { useEffect, useState } from "react";
import { apiOrigin } from "@/lib/host";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, Save, Lock, ShieldCheck, KeyRound, Mail,
  CheckCircle2, XCircle, Activity, Eye, EyeOff,

} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { AntiCloneTab } from "@/components/admin/AntiCloneTab";
import { PriceImpactTab } from "@/components/admin/PriceImpactTab";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import DashboardTab from "@/components/admin/DashboardTab";
import CompareTab from "@/components/admin/CompareTab";
import FunilTab from "@/components/admin/FunilTab";
import SalesTab from "@/components/admin/SalesTab";
import RefundsTab from "@/components/admin/RefundsTab";
import ErrorsTab from "@/components/admin/ErrorsTab";
import GatewayStatsTab from "@/components/admin/GatewayStatsTab";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import { useAdminTheme } from "@/hooks/useAdminTheme";
import { useAdminPersonalization } from "@/hooks/useAdminPersonalization";
import { useAdminSound } from "@/hooks/useAdminSound";
import { AdminSidebar, type AdminTab } from "@/components/admin/AdminSidebar";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { AdminFocusCommand } from "@/components/admin/AdminFocusCommand";
import { AdminFocusSettings } from "@/components/admin/AdminFocusSettings";
import { Sheet, SheetContent } from "@/components/ui/sheet";


interface Config {
  id: string;
  key: string;
  value: string;
  description: string;
}

interface TestResult {
  ok: boolean;
  stage: string;
  message: string;
}

const Admin = () => {
  const [session, setSession] = useState<unknown>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Sincronização em tempo real (vendas, status, ofertas extras, erros)
  const live = useAdminRealtime(isAdmin);

  // Tema exclusivo do painel (persistido em localStorage)
  const theme = useAdminTheme();
  const personal = useAdminPersonalization(isAdmin);
  const { play: playSound } = useAdminSound({ enabled: personal.profile?.sound_enabled ?? false, volume: personal.profile?.sound_volume ?? 35 });
  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusSettingsOpen, setFocusSettingsOpen] = useState(false);
  useEffect(() => {
    if (live.lastPaidSaleAt && personal.profile?.sale_sound_enabled) playSound("sale");
  }, [live.lastPaidSaleAt, personal.profile?.sale_sound_enabled, playSound]);



  // Login form
  const [email, setEmail] = useState("admin@admin.com");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [logging, setLogging] = useState(false);

  // Panel
  const [configs, setConfigs] = useState<Config[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [viewGateway, setViewGateway] = useState<"fruitfy" | "venopag" | "veopag" | "hotzfy" | "bspay" | "atomopay" | "mangofy" | "flow" | null>(null);

  // Auth listener
  useEffect(() => {
    document.title = "Painel · Vivenpro";
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      if (sess?.user) {
        // Nunca chamar o banco dentro do callback (trava a lib) — adiar.
        const uid = sess.user.id;
        setTimeout(() => { void checkAdmin(uid); }, 0);
      } else {
        setIsAdmin(false);
        setAuthChecked(true);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) void checkAdmin(data.session.user.id);
      else setAuthChecked(true);
    }).catch(() => setAuthChecked(true));
    // Rede lenta/erro não pode deixar o painel carregando pra sempre.
    const failSafe = setTimeout(() => setAuthChecked(true), 8000);
    return () => { clearTimeout(failSafe); sub.subscription.unsubscribe(); };
  }, []);

  const checkAdmin = async (userId: string) => {
    try {
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();
      setIsAdmin(!!data);
    } catch {
      setIsAdmin(false);
    } finally {
      setAuthChecked(true);
    }
  };


  useEffect(() => {
    if (isAdmin) fetchConfigs();
  }, [isAdmin]);

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("configurations")
        .select("*")
        .in("key", [
          "PAYMENT_GATEWAY",
          "FRUITFY_API_TOKEN", "FRUITFY_STORE_ID", "FRUITFY_PRODUCT_ID",
          
          "VENOPAG_CLIENT_ID", "VENOPAG_CLIENT_SECRET",
          "VEOPAG_CLIENT_ID", "VEOPAG_CLIENT_SECRET",
          "HOTZFY_API_KEY", "HOTZFY_WEBHOOK_SECRET",
          
          "META_PIXEL_ID", "META_CAPI_ACCESS_TOKEN",
          // Avisos operacionais no WhatsApp (queda de PIX / pedidos parados)
          "ALERT_WHATSAPP_ENABLED", "ALERT_WHATSAPP_PROVIDER", "ALERT_WHATSAPP_PHONE",
          "ALERT_WHATSAPP_APIKEY", "ALERT_WHATSAPP_WEBHOOK_URL",
          "ZAPI_INSTANCE", "ZAPI_TOKEN", "ZAPI_CLIENT_TOKEN",

        ])
        .order("key");
      if (error) throw error;
      setConfigs(data || []);
    } catch (e: unknown) {
      toast.error("Erro ao carregar configurações", { description: (e as Error).message });
    } finally { setLoading(false); }
  };

  const activeGateway = (configs.find((c) => c.key === "PAYMENT_GATEWAY")?.value || "fruitfy").toLowerCase();

  type Gateway = "fruitfy" | "venopag" | "veopag" | "hotzfy" | "bspay" | "atomopay" | "mangofy" | "flow";
  const gatewayLabel = (gw: string) =>
    gw === "venopag" ? "VenoPag" : gw === "veopag" ? "VeoPag" : gw === "hotzfy" ? "Hotzfy" : gw === "bspay" ? "BSPay" : gw === "atomopay" ? "ÁtomoPay" : gw === "mangofy" ? "Mangofy" : gw === "flow" ? "Flow" : "Fruitfy";

  const setActiveGateway = async (gw: Gateway) => {
    const row = configs.find((c) => c.key === "PAYMENT_GATEWAY");
    if (!row) return;
    const prev = row.value;
    setConfigs((cs) => cs.map((c) => c.key === "PAYMENT_GATEWAY" ? { ...c, value: gw } : c));
    const { error } = await supabase.from("configurations").update({ value: gw }).eq("id", row.id);
    if (error) {
      setConfigs((cs) => cs.map((c) => c.key === "PAYMENT_GATEWAY" ? { ...c, value: prev } : c));
      toast.error("Erro ao alternar gateway", { description: error.message });
    } else {
      toast.success(`Gateway ativa: ${gatewayLabel(gw)}`);
      setTestResult(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLogging(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Bem-vindo ao painel");
    } catch (e: unknown) {
      toast.error("Falha no login", { description: (e as Error).message });
    } finally { setLogging(false); }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
    toast.success("Sessão encerrada");
  };

  const handleUpdate = async (id: string, key: string, value: string) => {
    setSaving(id);
    try {
      const { error } = await supabase
        .from("configurations")
        .update({ value })
        .eq("id", id);
      if (error) throw error;
      toast.success(`${key} salvo`);
      setTestResult(null); // invalidate previous test
    } catch (e: unknown) {
      toast.error("Erro ao salvar", { description: (e as Error).message });
    } finally { setSaving(null); }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const fn = activeGateway === "venopag" ? "venopag-test"
        : activeGateway === "veopag" ? "veopag-test"
        : activeGateway === "hotzfy" ? "hotzfy-test"
        : activeGateway === "bspay" ? "bspay-test"
        : activeGateway === "atomopay" ? "atomopay-test"
        : activeGateway === "mangofy" ? "mangofy-test"
        : activeGateway === "flow" ? "flow-test"
        
        : "fruitfy-test";
      const { data, error } = await supabase.functions.invoke(fn, { body: {} });
      if (error) throw error;
      setTestResult(data as TestResult);
      if (data?.ok) toast.success("Conexão OK"); else toast.error("Conexão falhou", { description: data?.message });
    } catch (e: unknown) {
      const msg = (e as Error).message;
      setTestResult({ ok: false, stage: "error", message: msg });
      toast.error("Erro ao testar", { description: msg });
    } finally { setTesting(false); }
  };

  // ===== Loading =====
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-gradient-glass flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-cobalt" />
      </div>
    );
  }

  // ===== Login screen =====
  if (!session || !isAdmin) {
    return (
      <div className="admin-login min-h-screen relative overflow-hidden flex items-center justify-center px-5">
        <div className="absolute -top-20 -right-20 w-96 h-96 bg-cobalt/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-96 h-96 bg-cobalt/10 rounded-full blur-3xl" />

        <div className="relative w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex h-14 w-14 rounded-2xl bg-cobalt/10 backdrop-blur border border-cobalt/20 items-center justify-center mb-4">
              <ShieldCheck className="h-7 w-7 text-cobalt" />
            </div>
            <p className="font-display font-extrabold text-3xl text-ink tracking-tight">VIP COMMAND</p>
            <p className="text-[11px] uppercase tracking-[0.25em] text-cobalt font-bold mt-1">
              Private operations suite
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className="glass rounded-3xl p-6 shadow-floating space-y-4"
          >
            <div className="flex items-center gap-2 mb-2">
              <Lock className="h-4 w-4 text-ink" />
              <h1 className="font-sans font-bold text-lg text-ink">Acesso restrito</h1>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-ink text-xs font-bold uppercase tracking-wider">
                E-mail
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 pl-10 rounded-xl bg-card border-ink/15 text-ink"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-ink text-xs font-bold uppercase tracking-wider">
                Senha
              </Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 pl-10 pr-10 rounded-xl bg-card border-ink/15 text-ink"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone hover:text-ink"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={logging}
              className="w-full h-12 rounded-xl bg-cobalt text-primary-foreground font-sans font-bold shadow-press press flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {logging ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Entrar no painel
            </button>

            <p className="text-[11px] text-stone text-center flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-cobalt" />
              Acesso autenticado · sessão protegida
            </p>
          </form>
        </div>
      </div>
    );
  }

  const tabTitles: Record<AdminTab, string> = {
    dashboard: "Visão geral", sales: "Vendas", funil: "Funil de conversão", compare: "Comparação",
    errors: "Incidentes", gwstats: "Performance dos gateways", anticlone: "Proteção anti-clone",
    prices: "Preços & lucro", gateway: "Gateway & integrações", refunds: "Cancelamentos e reembolsos",
  };

  const navigateTo = (tab: AdminTab) => { setActiveTab(tab); setMobileMenuOpen(false); };
  const toggleSound = () => {
    if (!personal.profile) return;
    void personal.updateProfile({ sound_enabled: !personal.profile.sound_enabled });
    if (!personal.profile.sound_enabled) playSound("test");
  };

  // ===== Panel =====
  return (
    <div className={cn("admin-shell", live.lastPaidSaleAt && personal.profile?.celebrations_enabled && "admin-shell--celebrate")}>
      <div className="hidden lg:block"><AdminSidebar activeTab={activeTab} collapsed={sidebarCollapsed} soundEnabled={personal.profile?.sound_enabled ?? false} onTabChange={navigateTo} onCollapsedChange={setSidebarCollapsed} onSoundToggle={toggleSound} onLogout={handleLogout} /></div>
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}><SheetContent side="left" className="admin-mobile-sidebar w-[288px] max-w-[88vw] border-0 bg-transparent p-0"><AdminSidebar activeTab={activeTab} collapsed={false} soundEnabled={personal.profile?.sound_enabled ?? false} onTabChange={navigateTo} onCollapsedChange={() => {}} onSoundToggle={toggleSound} onLogout={handleLogout} /></SheetContent></Sheet>
      <div className={cn("admin-workspace", sidebarCollapsed && "admin-workspace--wide")}>
        <AdminTopbar title={tabTitles[activeTab]} connected={live.connected} isDark={theme.isDark} onThemeToggle={theme.toggle} onMenuOpen={() => setMobileMenuOpen(true)} />
        <main className="admin-main">
          {personal.profile && activeTab === "dashboard" && <AdminFocusCommand profile={personal.profile} messages={personal.messages} goals={personal.goals} onSettingsOpen={() => setFocusSettingsOpen(true)} />}
          <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as AdminTab)} className="space-y-6">

          <TabsContent value="dashboard" className="space-y-6">
            <DashboardTab />
          </TabsContent>

          <TabsContent value="sales" className="space-y-6">
            <SalesTab />
          </TabsContent>
          <TabsContent value="refunds" className="space-y-6">
            <RefundsTab />
          </TabsContent>

          <TabsContent value="funil" className="space-y-6">
            <FunilTab />
          </TabsContent>

          <TabsContent value="compare" className="space-y-6">
            <CompareTab />
          </TabsContent>

          <TabsContent value="errors" className="space-y-6">
            <ErrorsTab />
          </TabsContent>



          <TabsContent value="gwstats" className="space-y-6">
            <GatewayStatsTab />
          </TabsContent>

          <TabsContent value="anticlone" className="space-y-6">
            <AntiCloneTab />
          </TabsContent>

          <TabsContent value="prices" className="space-y-6">
            <PriceImpactTab />
          </TabsContent>

          <TabsContent value="gateway" className="space-y-6">
        {/* Gateway switcher */}
        <div className="admin-gateway-card bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
            Gateway de pagamento ativa
          </p>
          <h2 className="font-display text-2xl tracking-tight mt-1 mb-3">
            Escolha qual gateway processa os PIX
          </h2>
          <div className="admin-gateway-grid grid grid-cols-2 md:grid-cols-4 gap-3">
            {([
              { id: "fruitfy", label: "Fruitfy", host: "api.fruitfy.io" },
              { id: "venopag", label: "VenoPag", host: "venopagments.com" },
              { id: "veopag",  label: "VeoPag",  host: "api.veopag.com" },
              { id: "hotzfy",  label: "Hotzfy",  host: "hotzfy pix-api" },
              { id: "bspay",   label: "BSPay",   host: "api.bspay.co" },
              { id: "atomopay", label: "ÁtomoPay", host: "appv2.atomopay.com.br" },
              { id: "mangofy", label: "Mangofy", host: "checkout.mangofy.com.br" },
              { id: "flow", label: "Flow", host: "api.payflows-oficial.online" },
            ] as const).map((gw) => {
              const active = activeGateway === gw.id;
              return (
                <button
                  key={gw.id}
                  type="button"
                  onClick={() => setActiveGateway(gw.id)}
                  className={cn(
                    "text-left rounded-2xl border p-4 transition-all",
                    active
                      ? "border-cobalt bg-cobalt-soft shadow-press-sm"
                      : "border-ink/10 bg-card hover:border-ink/30",
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-sans font-bold text-ink">{gw.label}</p>
                    {active && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cobalt-shadow bg-cobalt/15 px-2 py-0.5 rounded-full">
                        Ativa
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-stone">{gw.host}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status / test card */}
        <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
          <div className="admin-gateway-heading flex items-start justify-between gap-3 mb-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone">
                Integração de pagamento
              </p>
              <h2 className="font-display text-3xl tracking-tight mt-1">
                Gateway {gatewayLabel(activeGateway)}
              </h2>
              <p className="text-sm text-stone mt-1">
                {activeGateway === "venopag" ? (
                  <>Configure o Client ID/Secret da VenoPag (<span className="font-mono text-ink">venopagments.com</span>) e teste a conexão.</>
                ) : activeGateway === "veopag" ? (
                  <>Configure o Client ID/Secret da VeoPag (<span className="font-mono text-ink">api.veopag.com</span>) e teste a conexão.</>
                ) : activeGateway === "atomopay" ? (
                  <>A chave da ÁtomoPay e o segredo do webhook já estão salvos com segurança. Clique em testar conexão.</>
                ) : activeGateway === "mangofy" ? (
                  <>Configure a API Key e o Store Code da Mangofy (<span className="font-mono text-ink">checkout.mangofy.com.br</span>) e teste a conexão.</>
                ) : activeGateway === "flow" ? (
                  <>Configure a chave pública da Flow (<span className="font-mono text-ink">api.payflows-oficial.online</span>) e teste a conexão. A chave secreta já está guardada; preencha o campo só para trocar.</>
                ) : activeGateway === "hotzfy" ? (
                  <>Configure a API Key da Hotzfy (<span className="font-mono text-ink">sk_live_…</span>) e teste a conexão.</>
                ) : (
                  <>Configure as credenciais da sua conta em <span className="font-mono text-ink">api.fruitfy.io</span> e teste a conexão.</>
                )}
              </p>
            </div>
            <button
              onClick={handleTestConnection}
              disabled={testing}
              className="shrink-0 flex items-center gap-2 px-4 h-11 rounded-xl bg-cobalt text-primary-foreground font-sans font-bold text-sm shadow-press-sm press-sm disabled:opacity-60"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
              Testar conexão
            </button>
          </div>

          {testResult && (
            <div className={cn(
              "rounded-2xl p-4 flex items-start gap-3 border",
              testResult.ok
                ? "bg-cobalt-soft border-cobalt/30 text-cobalt-shadow"
                : "bg-destructive/10 border-destructive/30 text-destructive",
            )}>
              {testResult.ok
                ? <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                : <XCircle className="h-5 w-5 shrink-0 mt-0.5" />}
              <div>
                <p className="font-bold text-sm">
                  {testResult.ok ? "Tudo certo!" : "Falha na conexão"}
                </p>
                <p className="text-xs opacity-90 mt-0.5">{testResult.message}</p>
                <p className="text-[10px] mt-1 font-mono opacity-60">stage: {testResult.stage}</p>
              </div>
            </div>
          )}
        </div>

        {/* Config gateway selector — decoupled from active gateway so you can edit any credentials at any time */}
        <div className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone mb-2">
            Editar credenciais de
          </p>
          <div className="flex flex-wrap gap-2">
            {(["fruitfy","venopag","veopag","hotzfy","bspay","atomopay","mangofy","flow"] as const).map((gw) => {
              const active = (viewGateway ?? activeGateway) === gw;
              return (
                <button
                  key={gw}
                  type="button"
                  onClick={() => setViewGateway(gw)}
                  className={cn(
                    "px-4 h-10 rounded-xl border text-sm font-sans font-bold transition-all",
                    active
                      ? "border-cobalt bg-cobalt text-primary-foreground shadow-press-sm"
                      : "border-ink/10 bg-card text-ink hover:border-ink/30",
                  )}
                >
                  {gatewayLabel(gw)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Configs */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-cobalt" />
          </div>
        ) : (
          <div className="space-y-4">
            {configs
              .filter((c) => {
                if (c.key === "PAYMENT_GATEWAY") return false; // controlled by switcher above
                const gw = viewGateway ?? activeGateway;
                if (c.key.startsWith("FRUITFY_")) return gw === "fruitfy";
                
                if (c.key.startsWith("VENOPAG_")) return gw === "venopag";
                if (c.key.startsWith("VEOPAG_"))  return gw === "veopag";
                if (c.key.startsWith("HOTZFY_"))  return gw === "hotzfy";
                if (c.key.startsWith("BSPAY_"))   return gw === "bspay";
                if (c.key.startsWith("ATOMOPAY_")) return gw === "atomopay";
                if (c.key.startsWith("MANGOFY_")) return gw === "mangofy";
                if (c.key.startsWith("FLOW_")) return gw === "flow";
                
                return true;
              })
              .map((config) => (
              <div key={config.id} className="bg-card border border-ink/10 rounded-3xl p-5 shadow-paper">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-cobalt uppercase tracking-wider">
                      {config.key}
                    </p>
                    <p className="text-xs text-stone mt-0.5">{config.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReveal((r) => ({ ...r, [config.id]: !r[config.id] }))}
                    className="text-stone hover:text-ink text-xs flex items-center gap-1"
                  >
                    {reveal[config.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {reveal[config.id] ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
                <div className="admin-secret-controls flex gap-2">
                  <Input
                    type={reveal[config.id] ? "text" : "password"}
                    defaultValue={config.value}
                    placeholder={`Cole o valor de ${config.key}`}
                    onChange={(e) => {
                      const next = [...configs];
                      const idx = next.findIndex((c) => c.id === config.id);
                      next[idx].value = e.target.value;
                      setConfigs(next);
                    }}
                    className="font-mono text-sm h-12 rounded-xl"
                  />
                  <Button
                    onClick={() => handleUpdate(config.id, config.key, config.value)}
                    disabled={saving === config.id}
                    className="h-12 px-4 rounded-xl bg-ink text-background hover:bg-ink/90"
                  >
                    {saving === config.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    Salvar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Help */}
        {activeGateway === "fruitfy" && (
          <div className="bg-cobalt-soft border border-cobalt/20 rounded-3xl p-5">
            <p className="font-sans font-bold text-sm text-cobalt-shadow mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Como obter as credenciais Fruitfy
            </p>
            <ol className="text-sm text-foreground/80 space-y-1 list-decimal pl-4">
              <li>Acesse <span className="font-mono">dash.fruitfy.io</span> &rarr; <strong>Integrações &gt; API Tokens</strong> e crie um novo token.</li>
              <li>Cole o token em <strong>FRUITFY_API_TOKEN</strong> e o UUID da loja em <strong>FRUITFY_STORE_ID</strong>.</li>
              <li>Em <strong>Produtos &gt; Visualizar &gt; Configurações</strong>, copie o ID do produto e cole em <strong>FRUITFY_PRODUCT_ID</strong>.</li>
              <li>Salve cada campo e clique em <strong>Testar conexão</strong>. Configure também o webhook da Fruitfy apontando para a função <span className="font-mono">fruitfy-webhook</span>.</li>
            </ol>
          </div>
        )}

        {activeGateway === "venopag" && (
          <div className="bg-cobalt-soft border border-cobalt/20 rounded-3xl p-5">
            <p className="font-sans font-bold text-sm text-cobalt-shadow mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Como obter as credenciais VenoPag
            </p>
            <ol className="text-sm text-foreground/80 space-y-1 list-decimal pl-4">
              <li>Acesse <span className="font-mono">venopagments.com</span> &rarr; <strong>Dashboard &gt; API</strong> e gere uma chave com as permissões <span className="font-mono">cashin</span> e <span className="font-mono">balance</span>.</li>
              <li>Cole o Client ID em <strong>VENOPAG_CLIENT_ID</strong> e o Client Secret em <strong>VENOPAG_CLIENT_SECRET</strong>.</li>
              <li>Não precisa configurar webhook no dashboard — a URL de retorno é enviada em cada cobrança e a VenoPag notifica automaticamente esta função <span className="font-mono">venopag-webhook</span>.</li>
              <li>Salve tudo e clique em <strong>Testar conexão</strong>. Só o valor e os dados do pagador são enviados — nome do produto nunca sai daqui.</li>
            </ol>
          </div>
        )}

        {activeGateway === "veopag" && (
          <div className="bg-cobalt-soft border border-cobalt/20 rounded-3xl p-5">
            <p className="font-sans font-bold text-sm text-cobalt-shadow mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Como obter as credenciais VeoPag
            </p>
            <ol className="text-sm text-foreground/80 space-y-1 list-decimal pl-4">
              <li>Acesse <span className="font-mono">veopag.com</span> &rarr; <strong>Dashboard &gt; API</strong> e gere um par <span className="font-mono">client_id</span> / <span className="font-mono">client_secret</span>.</li>
              <li>Cole em <strong>VEOPAG_CLIENT_ID</strong> e <strong>VEOPAG_CLIENT_SECRET</strong>.</li>
              <li>Não precisa configurar webhook no dashboard — enviamos o <span className="font-mono">clientCallbackUrl</span> em cada cobrança apontando para <span className="font-mono">veopag-webhook</span>.</li>
              <li>Salve tudo e clique em <strong>Testar conexão</strong>. Só o valor e os dados do pagador são enviados — nome do produto nunca sai daqui.</li>
            </ol>
          </div>
        )}

        {activeGateway === "hotzfy" && (
          <div className="bg-cobalt-soft border border-cobalt/20 rounded-3xl p-5">
            <p className="font-sans font-bold text-sm text-cobalt-shadow mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Como obter as credenciais Hotzfy
            </p>
            <ol className="text-sm text-foreground/80 space-y-1 list-decimal pl-4">
              <li>No painel Hotzfy, acesse <strong>Vendas &gt; Chaves de API</strong> e gere uma chave <span className="font-mono">sk_live_…</span>. Ela é exibida uma única vez — copie e cole em <strong>HOTZFY_API_KEY</strong>.</li>
              <li>Em <strong>Vendas &gt; Webhooks</strong>, adicione a URL:<br />
                <span className="font-mono text-[11px] break-all">{`${apiOrigin()}/functions/v1/hotzfy-webhook`}</span>
              </li>
              <li>Selecione o evento <span className="font-mono">payment.completed</span> (e opcionalmente <span className="font-mono">payment.refunded</span>) e copie o <strong>Secret</strong> gerado para <strong>HOTZFY_WEBHOOK_SECRET</strong> — ele valida a assinatura HMAC de cada webhook.</li>
              <li>Salve os dois campos e clique em <strong>Testar conexão</strong>. Só o valor e os dados do pagador são enviados — nome do produto nunca sai daqui.</li>
            </ol>
          </div>
        )}


        <div className="bg-lilac/10 border border-lilac/30 rounded-3xl p-5">
          <p className="font-sans font-bold text-sm text-ink mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4 text-lilac" />
            Meta Pixel + Conversions API
          </p>
          <ol className="text-sm text-foreground/80 space-y-1 list-decimal pl-4">
            <li>No <strong>Gerenciador de Eventos da Meta</strong>, selecione o Pixel da loja.</li>
            <li>Em <strong>Configurações &gt; Detalhes do dataset</strong>, copie o <strong>ID do dataset/pixel</strong> e cole em <strong>META_PIXEL_ID</strong>.</li>
            <li>Ainda em <strong>Configurações &gt; API de Conversões</strong>, clique em <strong>Gerar token de acesso</strong> e cole em <strong>META_CAPI_ACCESS_TOKEN</strong>.</li>
            <li>Salve os dois campos. O site dispara <span className="font-mono">PageView</span> e <span className="font-mono">InitiateCheckout</span> automaticamente; <span className="font-mono">Purchase</span> é enviado pelo webhook da Fruitfy quando o pagamento é confirmado.</li>
            <li>Verifique no <strong>Testar Eventos</strong> da Meta usando o navegador ou o parâmetro <span className="font-mono">test_event_code</span>.</li>
          </ol>
        </div>

          </TabsContent>
          </Tabs>
        </main>
      </div>
      {personal.profile && <AdminFocusSettings open={focusSettingsOpen} profile={personal.profile} messages={personal.messages} goals={personal.goals} onOpenChange={setFocusSettingsOpen} onProfileChange={personal.updateProfile} onSaveMessage={personal.saveMessage} onArchiveMessage={personal.archiveMessage} onSaveGoal={personal.saveGoal} onArchiveGoal={personal.archiveGoal} onTestSound={() => playSound("test")} />}
    </div>
  );
};

export default Admin;
