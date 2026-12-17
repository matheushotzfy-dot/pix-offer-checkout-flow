import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface TrackSearchFormProps { className?: string; /** Rótulo do botão. */ cta?: string }

/** Só letras, números e a pontuação de um CPF; nunca mais que o necessário. */
export const cleanTrackQuery = (value: string): string => value.replace(/[^0-9A-Za-z.\- ]/g, "").trim().slice(0, 20);

/** Um CPF tem 11 dígitos; um código de rastreio tem 8 letras e números. */
export const isTrackQuery = (value: string): boolean => {
  const compact = cleanTrackQuery(value).replace(/[.\- ]/g, "");
  return /^\d{11}$/.test(compact) || /^[0-9A-Za-z]{6,12}$/.test(compact);
};

/**
 * Busca do consumidor. A consulta segue para a página de rastreio pelo estado
 * da navegação, e não pela URL, para o CPF não ficar no histórico do navegador.
 */
export function TrackSearchForm({ className, cta = "Rastrear compra" }: TrackSearchFormProps) {
  const navigate = useNavigate();
  const fieldId = useId();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = cleanTrackQuery(query);
    if (!isTrackQuery(value)) { setError("Digite o CPF da compra (11 números) ou o código de rastreio."); return; }
    setError(null);
    navigate("/rastreio", { state: { query: value } });
  };

  return (
    <form onSubmit={onSubmit} noValidate className={cn("w-full", className)}>
      <label htmlFor={fieldId} className="mb-2 block text-xs font-bold text-foreground">CPF da compra ou código de rastreio</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={fieldId} type="text" inputMode="text" autoComplete="off" maxLength={20} value={query}
          onChange={(e) => { setQuery(e.target.value); if (error) setError(null); }}
          placeholder="000.000.000-00 ou ABC12345"
          aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : undefined}
          className="h-14 w-full min-w-0 shrink-0 rounded-xl sm:w-auto sm:flex-1 sm:shrink border border-input bg-background px-4 text-base font-semibold text-foreground outline-none placeholder:font-medium placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" className="h-14 shrink-0 px-6 font-pro text-base font-bold"><Search aria-hidden />{cta}</Button>
      </div>
      {error && <p id={`${fieldId}-error`} role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-destructive"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />{error}</p>}
    </form>
  );
}
