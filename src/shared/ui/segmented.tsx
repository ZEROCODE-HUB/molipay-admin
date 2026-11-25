import type { LucideIcon } from "lucide-react";

/**
 * Selector de vistas dentro de una seccion (segundo nivel, debajo de las pestañas).
 * Se distingue de las pestañas para que no haya dos filas de subrayados.
 */
export function Segmented<K extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: K;
  onChange: (key: K) => void;
  options: { key: K; label: string; icon?: LucideIcon; count?: number }[];
  className?: string;
}) {
  return (
    <div
      className={`inline-flex max-w-full overflow-x-auto rounded-md border border-border bg-muted/50 p-0.5 ${className}`}
      role="group"
    >
      {options.map((o) => {
        const active = o.key === value;
        const Icon = o.icon;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.key)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-3 text-xs font-medium transition-colors ${
              active
                ? "bg-card text-foreground shadow-[0_0_0_1px_var(--color-border)]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {Icon && <Icon size={13} />}
            {o.label}
            {o.count !== undefined && (
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
