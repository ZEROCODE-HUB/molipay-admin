import { formatMoney } from "@/shared/lib/format";
import { StatItem, StatStrip } from "@/shared/ui/stat-strip";

import type { AdvancesPageVm } from "./use-advances-page";

export function AdvancesKpis({ poolCabecera }: Pick<AdvancesPageVm, "poolCabecera">) {
  const cupo = poolCabecera?.cupoDisponiblePool ?? 0;
  const tone = cupo <= 0 ? "danger" : cupo < 10000 ? "warn" : "ok";
  const DOT = { danger: "bg-red-500", warn: "bg-amber-500", ok: "bg-emerald-500" } as const;
  const TEXT = { danger: "Sin liquidez", warn: "Cupo bajo", ok: "Con liquidez" } as const;
  return (
    <StatStrip cols={3}>
      <StatItem
        label="Pendiente de acreditar (recaudadora Payway)"
        value={poolCabecera ? formatMoney(poolCabecera.poolRecaudacionTotal) : "—"}
        sub="Lo que Payway ya depositó y todavía no es saldo de ningún comercio. Es la única fuente de fondeo para los adelantos."
      />
      <StatItem
        label="Adelantos en curso"
        value={poolCabecera ? formatMoney(poolCabecera.adelantosEnCurso) : "—"}
        sub="Adelantos acreditados que todavía no se compensaron con los lotes del comercio."
      />
      <StatItem
        label="Cupo disponible del pool"
        icon={
          poolCabecera ? (
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} aria-hidden />
          ) : undefined
        }
        value={
          <span className="flex items-baseline gap-2">
            {poolCabecera ? formatMoney(cupo) : "—"}
            {poolCabecera && tone !== "ok" && (
              <span
                className={`text-xs font-medium ${tone === "danger" ? "text-red-700" : "text-amber-700"}`}
              >
                {TEXT[tone]}
              </span>
            )}
          </span>
        }
        sub="Pendiente de acreditar − adelantos sin compensar. Define si se puede seguir acreditando adelantos."
      />
    </StatStrip>
  );
}
