import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import type { DateRange as PickedRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { PERIODS, formatRange, type DateRange, type Period } from "@/lib/adminPeriod";

export interface PeriodPickerProps { period: Period | null; range: DateRange; onPeriod: (p: Period) => void; onRange: (r: DateRange) => void }
const toDate = (day: string) => new Date(`${day}T12:00:00`);
const toDay = (date: Date) => format(date, "yyyy-MM-dd");

/** Períodos prontos e um calendário para escolher qualquer intervalo de datas. */
export const PeriodPicker = ({ period, range, onPeriod, onRange }: PeriodPickerProps) => {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<PickedRange | undefined>();
  const custom = period === null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Período">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" onClick={() => onPeriod(p.key)} aria-pressed={period === p.key}
            className={cn("min-h-9 rounded-md px-2.5 text-xs font-bold sm:px-3", period === p.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {p.label}
          </button>
        ))}
      </div>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setPicked(custom ? { from: toDate(range.from), to: toDate(range.to) } : undefined); }}>
        <PopoverTrigger asChild>
          <Button variant={custom ? "default" : "outline"} size={custom ? "sm" : "icon"} aria-label="Escolher datas" className="h-10 shrink-0">
            <CalendarDays />{custom && <span>{formatRange(range)}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="theme-pro platform-shell w-auto p-0">
          <Calendar mode="range" locale={ptBR} numberOfMonths={1} selected={picked} defaultMonth={picked?.from ?? toDate(range.to)}
            disabled={{ after: new Date() }} onSelect={setPicked} initialFocus className="pointer-events-auto p-3" />
          <div className="flex items-center justify-between gap-3 border-t border-border p-3">
            <p className="text-xs text-muted-foreground">{picked?.from ? formatRange({ from: toDay(picked.from), to: toDay(picked.to ?? picked.from) }) : "Toque no primeiro e no último dia"}</p>
            <Button size="sm" disabled={!picked?.from} onClick={() => { if (!picked?.from) return; onRange({ from: toDay(picked.from), to: toDay(picked.to ?? picked.from) }); setOpen(false); }}>Aplicar</Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
