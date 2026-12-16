import { DOCS_URL } from "@/lib/docsHost";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Code2, Package, Link2, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicHeader } from "@/components/landing/PublicHeader";
import { ProductPreview } from "@/components/landing/ProductPreview";
import { LandingSections } from "@/components/landing/LandingSections";
import { InteractiveParcel } from "@/components/landing/InteractiveParcel";
import { BrandMark, BrandName } from "@/components/brand/BrandLogo";

export default function Landing() {
  useEffect(() => {
   document.title = "conX API · Infraestrutura de rastreio para lojas online";
   document.querySelector('meta[name="description"]')?.setAttribute("content", "Conecte os pedidos do seu site de vendas ao conX API. Integração por webhook, links de acompanhamento e controle da operação em uma única plataforma.");
  }, []);
 return <div className="theme-pro theme-public landing-site landing-home landing-refined min-h-screen font-pro-body">
  <PublicHeader />
  <main>
   <section className="landing-hero relative isolate overflow-hidden">
    <InteractiveParcel />
    <div className="landing-hero-shade absolute inset-0 -z-10" />
    <div className="landing-hero-content mx-auto w-full max-w-7xl px-6 lg:px-12">
      <div className="landing-hero-copy">
       <a href={DOCS_URL} className="landing-kicker inline-flex items-center gap-3 text-[11px] font-medium"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Infraestrutura para lojas online <ArrowRight className="h-3 w-3" /></a>
       <h1 className="landing-hero-brand font-pro">conX <span className="text-primary">API</span><span className="landing-hero-tagline">Cada pedido.<br /><span className="text-primary">Uma conexão.</span></span></h1>
       <p className="landing-hero-description text-muted-foreground">O próximo passo depois do pagamento. Conecte seu site de vendas a uma experiência de rastreio feita para seus clientes.</p>
       <div className="landing-hero-actions flex flex-wrap items-center gap-5"><Button asChild size="lg" className="landing-primary"><a href={DOCS_URL}>Ver documentação <ArrowUpRight /></a></Button><Button asChild size="lg" variant="ghost" className="landing-hero-secondary"><Link to="/rastreio">Rastrear um pedido <ArrowRight /></Link></Button></div>
       <div className="landing-hero-signals flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-muted-foreground"><span className="flex items-center gap-2"><Webhook className="h-3.5 w-3.5" />Integração por webhook</span><span className="flex items-center gap-2"><Link2 className="h-3.5 w-3.5" />Links individuais</span><span className="flex items-center gap-2"><Package className="h-3.5 w-3.5" />Código único por pedido</span></div>
      </div>
    </div>
   </section>
    <section className="landing-capabilities"><div className="mx-auto grid max-w-7xl gap-6 px-6 py-7 sm:grid-cols-[1.2fr_2fr] sm:items-center lg:px-12"><p className="text-xs leading-relaxed text-muted-foreground">Uma única conexão.<br /><strong className="font-semibold text-foreground">Do seu site ao comprador.</strong></p><div className="flex flex-wrap items-center justify-between gap-5 text-xs font-semibold">{[{Icon:Webhook,t:'Integração por webhook'},{Icon:Link2,t:'Um link para cada pedido'},{Icon:Code2,t:'API documentada'}].map(({Icon,t})=><span key={t} className="landing-capability flex items-center gap-2.5"><Icon className="h-4 w-4 text-primary" />{t}</span>)}</div></div></section>
   <ProductPreview />
   <LandingSections />
  </main>
  <footer className="landing-footer border-t border-border"><div className="mx-auto max-w-7xl px-6 py-12 lg:px-12"><div className="grid gap-10 sm:grid-cols-[1.5fr_1fr_1fr]"><div><Link to="/" className="flex items-center gap-2 font-pro text-xl font-bold"><BrandMark /><BrandName /></Link><p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">O próximo passo entre o pagamento e a experiência do seu cliente.</p></div><div><p className="text-xs font-semibold">Plataforma</p><div className="mt-4 flex flex-col items-start gap-3 text-xs text-muted-foreground"><a href="#recursos" className="hover:text-primary">A operação</a><a href="#como-funciona" className="hover:text-primary">Integração</a><a href={DOCS_URL} className="hover:text-primary">Documentação</a></div></div><div><p className="text-xs font-semibold">Acessos</p><div className="mt-4 flex flex-col items-start gap-3 text-xs text-muted-foreground"><Link to="/rastreio" className="hover:text-primary">Rastrear um pedido</Link><Link to="/login" className="hover:text-primary">Acesso da equipe</Link></div></div></div><div className="mt-10 flex flex-wrap justify-between gap-3 border-t border-border pt-6 text-[11px] text-muted-foreground"><p>© {new Date().getFullYear()} conX API</p><p>Infraestrutura de rastreio para lojas online.</p></div></div></footer>
 </div>;
}
