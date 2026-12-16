import { RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
export interface RefundLinkProps { code?: string; token?: string; className?: string; compact?: boolean }
export function RefundLink({ code, token, className, compact = false }: RefundLinkProps) {
  return <Button asChild variant="outline" size={compact ? "sm" : "default"} className={cn("text-foreground", compact && "px-2 text-[10px]", className)}>
    <Link to={code ? `/reembolso/${encodeURIComponent(code)}${token ? `?t=${encodeURIComponent(token)}` : ""}` : "/reembolso"}><RotateCcw aria-hidden="true" />Reembolso</Link>
  </Button>;
}