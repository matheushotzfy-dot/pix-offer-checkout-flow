import { cn } from "@/lib/utils";
import { TRACKING_ORIGIN } from "@/lib/serviceUrls";
import { CopyButton } from "@/components/docs/DocsWidgets";
import { formatBRL, formatDateTime } from "@/lib/adminData";
import { refundStageLabel, type AdminRefund } from "@/lib/adminRefunds";
import { PIX_KEY_LABELS, type PixKeyType } from "@/lib/refund";
import { RefundActions } from "./RefundActions";

export interface RefundRowProps { refund: AdminRefund; storeName: string }
const TONE: Record<AdminRefund["stage"], string> = {
  awaiting_payment: "bg-accent/10 text-accent", attempt_failed: "bg-destructive/10 text-destructive",
  key_received: "bg-warn/10 text-warn", paid: "bg-primary/10 text-primary",
};
const cpf = (value: string) => value.replace(/\D/g, "").replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm">{children}</dd></div>
);

/** Um reembolso com o código de rastreio, a etapa, a chave PIX e as ações da equipe. */
export const RefundRow = ({ refund: r, storeName }: RefundRowProps) => (
  <article aria-label={`Reembolso do envio ${r.tracking_code}`} className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-paper">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <a href={`${TRACKING_ORIGIN}/rastreio/${r.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono text-base font-bold text-primary hover:underline">{r.tracking_code}</a>
        <CopyButton value={r.tracking_code} label={`Copiar código ${r.tracking_code}`} />
        <span className="text-sm text-muted-foreground">· {storeName}</span>
      </div>
      <span className={cn("rounded-md px-2.5 py-1 text-xs font-bold", TONE[r.stage])}>{refundStageLabel(r)}</span>
    </header>
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <Field label="Cliente">{r.customer_name}</Field>
      <Field label="CPF"><span className="font-mono">{cpf(r.customer_cpf)}</span></Field>
      <Field label="Valor"><span className="font-mono font-bold">{formatBRL(r.amount_cents)}</span></Field>
      <Field label="Emitido em">{formatDateTime(r.created_at)}</Field>
      <Field label="Entrega">{r.delivered_at ? `Entregue em ${formatDateTime(r.delivered_at)}` : "Não entregue"}</Field>
    </dl>
    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{r.details}</p>
    {r.pix_key && (
      <div className="rounded-xl border border-border bg-muted/50 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Nova chave PIX ({PIX_KEY_LABELS[r.pix_key_type as PixKeyType] ?? r.pix_key_type}) · cadastrada em {r.pix_key_submitted_at ? formatDateTime(r.pix_key_submitted_at) : "—"}</p>
        <div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 break-all font-mono text-sm">{r.pix_key}</code><CopyButton value={r.pix_key} label={`Copiar chave PIX do envio ${r.tracking_code}`} /></div>
        <p className="mt-2 text-xs text-muted-foreground">Antes de pagar, confira se o recebedor que o banco mostra é {r.customer_name}, CPF {cpf(r.customer_cpf)}.</p>
      </div>
    )}
    {r.stage === "paid" && r.refund_reference && <p className="text-xs text-muted-foreground">Registro: {r.refund_reference}</p>}
    <RefundActions refund={r} />
  </article>
);
