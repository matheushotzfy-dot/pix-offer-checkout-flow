import { CheckCircle2, MapPin, Package, Truck } from "lucide-react";

const STEPS = [
  { label: "Pedido recebido", place: "São Paulo · SP", done: true },
  { label: "Em trânsito para o centro de distribuição", place: "Cajamar · SP", done: true },
  { label: "Saiu para entrega", place: "Belo Horizonte · MG", done: false },
];

/** Ilustração do produto: requisição do webhook + página de rastreio gerada. */
export const HeroMock = () => (
  <div className="relative mx-auto w-full max-w-xl">
    <div className="relative overflow-hidden rounded-lg border border-border bg-card shadow-paper">
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-muted" />
        <span className="h-2.5 w-2.5 rounded-full bg-muted" />
        <span className="h-2.5 w-2.5 rounded-full bg-muted" />
        <span className="ml-3 font-mono text-[11px] text-muted-foreground">POST /track-ingest</span>
        <span className="ml-auto rounded-md bg-signal-soft px-2 py-0.5 font-mono text-[10px] font-bold text-signal">201 CREATED</span>
      </div>
      <pre className="overflow-x-auto px-4 pb-12 pt-4 font-mono text-[11.5px] leading-relaxed text-muted-foreground">
{`{
  "product_name": `}<span className="text-accent">"Tênis Runner Pro"</span>{`,
  "customer_name": `}<span className="text-accent">"Ana Souza"</span>{`,
  "cep": `}<span className="text-accent">"30140-071"</span>{`,
  "amount_cents": `}<span className="text-warn">18990</span>{`
}
→ tracking_code: `}<span className="text-primary">"RP8K2Q7X"</span>
      </pre>
    </div>

    <div className="relative -mt-6 ml-auto w-[94%] rounded-lg border border-border bg-surface-warm p-5 shadow-paper sm:w-[90%]">
      <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
        <span className="font-pro text-xs font-bold text-foreground">RUNNER STORE</span>
        <span className="font-mono text-[10px] text-muted-foreground">RP8K2Q7X</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
          <Package className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-pro text-sm font-bold text-foreground">Tênis Runner Pro</p>
          <p className="text-xs text-muted-foreground">Previsão de entrega: 16 de outubro</p>
        </div>
        <Truck className="ml-auto h-5 w-5 text-accent" aria-hidden="true" />
      </div>
      <ol className="mt-4 space-y-3">
        {STEPS.map((s) => (
          <li key={s.label} className="flex items-start gap-3">
            {s.done ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            ) : (
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            )}
            <div>
              <p className="text-xs font-bold text-foreground">{s.label}</p>
              <p className="text-[11px] text-muted-foreground">{s.place}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  </div>
);
