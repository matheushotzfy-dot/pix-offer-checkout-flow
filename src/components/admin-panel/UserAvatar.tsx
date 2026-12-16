import { cn } from "@/lib/utils";

export interface UserAvatarProps { name: string; inactive?: boolean; className?: string }
const TONES = ["bg-primary/15 text-primary", "bg-accent/15 text-accent", "bg-warn/15 text-warn", "bg-foreground/10 text-foreground"];

/** Iniciais do usuário com cor fixa por nome. */
export const UserAvatar = ({ name, inactive, className }: UserAvatarProps) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  return (
    <span aria-hidden className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-pro text-sm font-extrabold", inactive ? "bg-muted text-muted-foreground" : TONES[hash % TONES.length], className)}>
      {initials}
    </span>
  );
};
