import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { adminPath } from "@/lib/host";
import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";

export interface AuthProps {
  /** Mantido por compatibilidade: só existe a tela de entrar. */
  mode?: "login";
  /** No subdomínio do painel o login e o painel dividem a mesma URL: avisa em vez de navegar. */
  onSignedIn?: () => void;
}

const input = "h-12 w-full rounded-xl border border-input bg-background pl-10 text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";

/** Tela de entrada da equipe: é a página inicial do site. */
const Auth = ({ onSignedIn }: AuthProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => { document.title = "Entrar — conX API"; }, []);

  /** Só administradores entram; o painel administrativo recusa qualquer outra conta. */
  const goHome = async (userId: string) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!data) {
      await supabase.auth.signOut();
      toast({ title: "Acesso restrito à equipe", description: "Esta conta não é de administrador.", variant: "destructive" });
      return;
    }
    if (onSignedIn) onSignedIn(); else navigate(adminPath(), { replace: true });
  };

  // Quem já está conectado vai direto ao painel.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) setTimeout(() => void goHome(session.user.id), 0);
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await goHome(data.user.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro inesperado";
      toast({ title: "Não foi possível entrar", description: msg.includes("Invalid login") ? "E-mail ou senha incorretos." : msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="theme-pro platform-shell flex min-h-[100dvh] flex-col items-center justify-center bg-background px-4 py-10">
      <main className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark className="h-16 w-16" />
          <BrandName className="mt-3 text-3xl text-foreground" />
          <p className="mt-1 text-xs text-muted-foreground">Rastreio de pedidos · ConX Brasil Express</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-paper sm:p-7">
          <h1 className="font-pro text-xl font-extrabold text-foreground">Entrar no painel</h1>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Acesso da equipe.</p>

          <form onSubmit={onSubmit} className="space-y-4">
            <label className="block text-xs font-bold text-foreground">E-mail
              <span className="relative mt-1.5 block">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" className={`${input} pr-3`} />
              </span>
            </label>
            <label className="block text-xs font-bold text-foreground">Senha
              <span className="relative mt-1.5 block">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input type={visible ? "text" : "password"} required minLength={6} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" className={`${input} pr-12`} />
                <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Ocultar senha" : "Mostrar senha"} aria-pressed={visible}
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            <Button type="submit" disabled={loading} className="h-12 w-full font-pro font-bold">
              {loading && <Loader2 className="animate-spin" />}Entrar
            </Button>
          </form>
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Acesso restrito à equipe da plataforma.</p>
        </div>

        <Link to="/rastreio" className="mx-auto mt-6 flex w-fit items-center gap-1.5 text-sm font-semibold text-primary hover:underline">Rastrear um pedido <ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
      </main>
    </div>
  );
};

export default Auth;
