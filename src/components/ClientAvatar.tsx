import { cn } from "@/lib/utils";

export interface ClientAvatarProps {
  /** Nome da cliente — usado para as iniciais e para a cor determinística. */
  name: string;
  className?: string;
}

const TONES = [
  "bg-cobalt text-primary-foreground",
  "bg-copper text-ink",
  "bg-cobalt-soft text-cobalt-shadow",
  "bg-ink text-background",
];

/** Avatar local (sem requisição externa) com iniciais e cor determinística. */
export const ClientAvatar = ({ name, className }: ClientAvatarProps) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  const tone = TONES[hash % TONES.length];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border-2 border-background font-sans font-bold shadow-soft select-none",
        tone,
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
};
