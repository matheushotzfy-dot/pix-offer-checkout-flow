import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Menu, Package, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOCS_URL } from "@/lib/docsHost";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";
export function PublicHeader() {
  const [open, setOpen] = useState(false);
  return <header className="landing-header sticky top-0 z-40 bg-background/95 backdrop-blur-md">
    <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-12">
      <Link to="/" className="flex items-center gap-1.5 font-pro text-sm sm:text-xl font-extrabold"><BrandMark className="h-6 w-6 sm:h-8 sm:w-8" /><BrandName /></Link>
      <nav aria-label="Navegação da plataforma" className="hidden items-center gap-8 text-[13px] font-medium text-muted-foreground md:flex"><a href="#recursos" className="hover:text-primary">A plataforma</a><a href="#como-funciona" className="hover:text-primary">Integração</a><a href={DOCS_URL} className="hover:text-primary">Documentação</a></nav>
      <div className="flex items-center gap-2"><Button asChild variant="ghost" className="hidden sm:inline-flex"><Link to="/login">Entrar</Link></Button><Button asChild className="landing-primary px-2.5 text-xs sm:px-4 sm:text-sm"><Link to="/cadastro">Criar conta <ArrowUpRight /></Link></Button><Button variant="ghost" size="icon" className="md:hidden" aria-label={open ? "Fechar navegação" : "Abrir navegação"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</Button></div>
    </div>
    {open && <nav aria-label="Navegação pública" className="flex flex-col gap-5 border-t border-border px-5 py-6 text-sm md:hidden"><a onClick={() => setOpen(false)} href="#recursos">A plataforma</a><a onClick={() => setOpen(false)} href="#como-funciona">Integração</a><a href={DOCS_URL}>Documentação</a><Link to="/login">Entrar na minha conta</Link></nav>}
  </header>;
}
