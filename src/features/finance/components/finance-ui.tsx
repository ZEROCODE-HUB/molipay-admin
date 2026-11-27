import type { ReactNode } from "react";
import { periodLabel } from "../finance.rules";
import type { Segment } from "../finance.types";

/** Titulo, periodo (pill), mes y tramos (mismos cortes que las presentaciones de DyC). */
export function FinHeader({
  title,
  sub,
  period,
  onPeriod,
  segment = 0,
  onSegment,
  segments,
  actions,
}: {
  title: ReactNode;
  sub: string;
  period?: string;
  onPeriod?: (p: string) => void;
  segment?: number;
  onSegment?: (s: number) => void;
  segments?: Segment[];
  actions?: ReactNode;
}) {
  return (
    <header className="fin-top">
      <div>
        <h1>{title}</h1>
        <div className="fin-sub">{sub}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {period && <span className="fin-pill">● {periodLabel(period)}</span>}
        {period && onPeriod && (
          <input
            type="month"
            aria-label="Mes"
            className="fin-input"
            value={period}
            onChange={(e) => e.target.value && onPeriod(e.target.value)}
          />
        )}
        {onSegment && segments && segments.length > 0 && (
          <div className="fin-seg" role="group" aria-label="Período">
            {[
              { k: 0, l: "Mes completo", t: undefined as string | undefined },
              ...segments.map((s) => ({
                k: s.number,
                l: `Sem ${s.number}`,
                t: `Del ${Number(s.from.slice(8, 10))} al ${Number(s.to.slice(8, 10))}`,
              })),
            ].map((o) => (
              <button
                key={o.k}
                type="button"
                className={segment === o.k ? "on" : ""}
                aria-pressed={segment === o.k}
                title={o.t}
                onClick={() => onSegment(o.k)}
              >
                {o.l}
              </button>
            ))}
          </div>
        )}
        {actions}
      </div>
    </header>
  );
}
