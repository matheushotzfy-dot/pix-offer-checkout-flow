import { useState } from "react";
import { BookOpen, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SECTIONS } from "./docsData";

export function DocsNavigation() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const sections = [["introducao", "Visão geral"], ...SECTIONS];
  const results = sections.filter(([, label]) => label.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")));
  return <aside className="docs-sidebar border-b border-border lg:border-b-0 lg:border-r">
    <Button variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full justify-between rounded-none px-5 py-6 lg:hidden"><span className="flex items-center gap-2"><BookOpen className="h-4 w-4" /> Documentação da API</span><ChevronDown className="h-4 w-4" /></Button>
    <nav aria-label="Seções da documentação" className={cn("docs-nav lg:block", open ? "block" : "hidden")}>
      <label className="mb-4 flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-muted-foreground"><Search className="h-4 w-4 shrink-0" /><input aria-label="Buscar seção" placeholder="Buscar seção" value={query} onChange={e => setQuery(e.target.value)} className="min-w-0 w-full bg-transparent text-xs text-foreground outline-none" /></label>
      <ul className="space-y-1">{results.map(([id, label]) => <li key={id}><a href={`#${id}`} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2.5 text-[13px] text-muted-foreground hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a></li>)}</ul>
      {results.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma seção encontrada.</p>}
    </nav>
  </aside>;
}