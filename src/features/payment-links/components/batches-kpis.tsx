import { formatMoney } from "@/shared/lib/format";
import { StatItem, StatStrip } from "@/shared/ui/stat-strip";

import type { BatchesPageVm } from "./use-batches-page";

const dot = (c: string) => <span className={`h-1.5 w-1.5 rounded-full ${c}`} aria-hidden />;

export function BatchesKpis({ summary }: Pick<BatchesPageVm, "summary">) {
  return (
    <StatStrip>
      <StatItem
        icon={dot("bg-slate-400")}
        label="Programados (estimado)"
        value={summary?.programados.cantidad ?? 0}
        sub={<span className="font-mono">{formatMoney(summary?.programados.monto ?? 0)}</span>}
      />
      <StatItem
        icon={dot("bg-amber-500")}
        label="Pendientes"
        value={summary?.pendientes.cantidad ?? 0}
        sub={<span className="font-mono">{formatMoney(summary?.pendientes.monto ?? 0)}</span>}
      />
      <StatItem
        icon={dot("bg-emerald-500")}
        label="Acreditados del mes"
        value={summary?.acreditados.cantidad ?? 0}
        sub={<span className="font-mono">{formatMoney(summary?.acreditados.monto ?? 0)}</span>}
      />
      <StatItem
        icon={dot("bg-red-500")}
        label="Con contracargo"
        value={summary?.contracargo.cantidad ?? 0}
        sub={<span className="font-mono">{formatMoney(summary?.contracargo.monto ?? 0)}</span>}
      />
    </StatStrip>
  );
}
