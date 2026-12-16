import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Package, Mail, Lock, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

import { Button } from "@/components/ui/button";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";

type Mode = "login" | "signup";

const Auth = ({ mode }: { mode: Mode }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [storeName, setStoreName] = useState("");
  const [loading, setLoading] = useState(false);
  const [signupDone, setSignupDone] = useState(false);

  useEffect(() => {
    document.title = mode === "login" ? "Entrar — conX API" : "Criar conta — conX API";
  }, [mode]);

  /** Só administradores entram; o painel administrativo recusa qualquer outra conta. */
  const goHome = async (userId: string) => {
    const { data } = await supabase
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!data) {
      await supabase.auth.signOut();
      toast({ title: "Acesso restrito à equipe", description: "Esta conta não é de administrador.", variant: "destructive" });
      return;
    }
    navigate("/paineladmin", { replace: true });
  };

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
      if (mode === "signup") {
        if (!storeName.trim()) {
          toast({ title: "Informe o nome da sua loja", variant: "destructive" });
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { store_name: storeName.trim() },
          },
        });
        if (error) throw error;
        // Com a confirmação desligada a sessão já vem pronta e o painel abre sozinho.
        if (!data.session) setSignupDone(true);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        await goHome(data.user.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro inesperado";
      toast({
        title: mode === "login" ? "Não foi possível entrar" : "Não foi possível cadastrar",
        description: msg.includes("Invalid login") ? "E-mail ou senha incorretos." : msg,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="theme-pro theme-public platform-shell min-h-screen bg-background flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2">
            <BrandMark className="h-10 w-10" />
            <BrandName className="text-2xl text-ink" />
          </Link>
        </div>

        <div className="bg-card border border-border rounded-lg p-7 shadow-paper">
          {mode === "signup" && signupDone ? (
            <div className="text-center space-y-3 py-4">
              <Mail className="h-10 w-10 text-primary mx-auto" />
              <h1 className="font-pro font-black text-xl text-ink">Confirme seu e-mail</h1>
              <p className="text-sm text-muted-foreground">
                Enviamos um link de confirmação para <strong className="text-ink">{email}</strong>.
                Clique nele para ativar sua conta e entrar no painel.
              </p>
              <Link
                to="/login"
                onClick={() => {
                  setSignupDone(false);
                  setPassword("");
                }}
                className="inline-block text-sm font-bold text-primary hover:underline"
              >
                Voltar para o login
              </Link>
            </div>
          ) : (
            <>
              <h1 className="font-pro font-black text-2xl text-ink mb-1">
                {mode === "login" ? "Entrar no painel" : "Criar sua conta"}
              </h1>
              <p className="text-sm text-muted-foreground mb-5">
                {mode === "login"
                  ? "Acesse seus rastreios, créditos e webhook."
                  : "Comece a oferecer rastreio profissional para seus clientes."}
              </p>

              <form onSubmit={onSubmit} className="space-y-3">
                {mode === "signup" && (
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-normal text-stone">Nome da loja</span>
                    <div className="relative mt-1">
                      <Store className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
                      <input
                        type="text"
                        required
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="Minha Loja"
                        className="w-full h-12 rounded-md border border-ink/15 bg-surface-warm pl-10 pr-4 text-sm font-medium text-ink placeholder:text-stone/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </div>
                  </label>
                )}
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-normal text-stone">E-mail</span>
                  <div className="relative mt-1">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@email.com"
                      className="w-full h-12 rounded-md border border-ink/15 bg-surface-warm pl-10 pr-4 text-sm font-medium text-ink placeholder:text-stone/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-normal text-stone">Senha</span>
                  <div className="relative mt-1">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="mínimo 6 caracteres"
                      className="w-full h-12 rounded-md border border-ink/15 bg-surface-warm pl-10 pr-4 text-sm font-medium text-ink placeholder:text-stone/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </label>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-md bg-primary text-primary-foreground font-pro font-bold  flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === "login" ? "Entrar" : "Criar conta"}
                </Button>
              </form>

              <p className="text-xs text-muted-foreground text-center mt-4">
                {mode === "login" ? (
                  <>Acesso restrito à equipe da plataforma.</>
                ) : (
                  <>Já tem conta? <Link to="/login" className="font-bold text-primary hover:underline">Entrar</Link></>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
