import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatTrackInput, parseTrackQuery, TRACK_QUERY_MAX } from "@/lib/trackQuery";

export interface TrackSearchFormProps {
  className?: string;
  /** Rótulo do botão. */
  cta?: string;
  /** Id fixo do campo, para outros botões da página levarem o foco até ele. */
  inputId?: string;
}

/**
 * Busca do consumidor. O código abre o endereço do próprio rastreio; o CPF segue
 * pelo estado da navegação, e não pela URL, para não ficar no histórico do navegador.
 */
export function TrackSearchForm({ className, cta = "Rastrear compra", inputId }: TrackSearchFormProps) {
  const navigate = useNavigate();
  const generatedId = useId();
  const fieldId = inputId ?? generatedId;
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseTrackQuery(query);
    if (parsed.kind === "invalid") { setError(parsed.message); return; }
    setError(null);
    if (parsed.kind === "code") navigate(`/rastreio/${parsed.value}`);
    else navigate("/rastreio", { state: { query: parsed.value } });
  };

  return (
    <form onSubmit={onSubmit} noValidate className={cn("w-full", className)}>
      <label htmlFor={fieldId} className="mb-2 block text-sm font-bold text-foreground">CPF da compra ou código de rastreio</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={fieldId} type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          enterKeyHint="search" maxLength={TRACK_QUERY_MAX} value={query}
          onChange={(e) => { setQuery(formatTrackInput(e.target.value)); if (error) setError(null); }}
          placeholder="CPF ou código"
          aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : `${fieldId}-hint`}
          className="h-14 w-full min-w-0 shrink-0 rounded-xl border border-input bg-background px-4 text-base font-semibold text-foreground outline-none placeholder:font-medium placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring sm:w-auto sm:flex-1 sm:shrink"
        />
        <Button type="submit" className="h-14 shrink-0 px-6 font-pro text-base font-bold"><Search aria-hidden />{cta}</Button>
      </div>
      {error
        ? <p id={`${fieldId}-error`} role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{error}</p>
        : <p id={`${fieldId}-hint`} className="mt-2 text-xs text-muted-foreground">Pode digitar só os números do CPF. O código tem 8 letras e números.</p>}
    </form>
  );
}
