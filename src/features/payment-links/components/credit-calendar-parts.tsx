import { type DayCalendario } from "@/features/payment-links/credits.supabase";
import { type Capa } from "@/features/payment-links/credit-calendar.types";
import { CAPA_COLOR, CAPA_ORDER } from "@/features/payment-links/credit-calendar.rules";
import { compactMoney } from "@/shared/lib/compact";
import { formatMoney } from "@/shared/lib/format";

/** Celda del calendario mensual: numero del dia, total y un renglon por estado. */
export function Celda({
  f,
  d,
  capas,
  activo: active,
  esHoy: isToday,
  onClick,
}: {
  f: string;
  d?: DayCalendario;
  capas: Record<Capa, boolean>;
  activo: boolean;
  esHoy: boolean;
  onClick: () => void;
}) {
  const noHabil = d?.no_habil ?? [0, 6].includes(new Date(`${f}T12:00:00`).getDay());
  const items = d ? CAPA_ORDER.filter((k) => capas[k] && Number(d[k]) !== 0) : [];
  // El contracargo no se acredita: se ve en su renglon pero no suma al total.
  const total = items.reduce((s, k) => (k === "contracargo" ? s : s + Number(d![k])), 0);
  const chargeback = !!d && capas.contracargo && Number(d.contracargo) > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={items.map((k) => `${k}: ${formatMoney(Number(d![k]))}`).join("\n") || undefined}
      className={`group relative flex min-h-[112px] flex-col rounded-xl border p-2 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        noHabil
          ? "border-transparent bg-[color:var(--fin-hover)]"
          : "border-[color:var(--fin-line)] bg-[color:var(--fin-card)]"
      } ${active ? "ring-2 ring-[#1d4ed8]" : ""} ${isToday ? "border-[#1d4ed8]" : ""} ${
        chargeback ? "border-red-300 dark:border-red-900/60" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold ${
            isToday ? "bg-[#1d4ed8] text-white" : noHabil ? "text-[color:var(--fin-mut)]" : ""
          }`}
        >
          {Number(f.slice(8))}
        </span>
        {total !== 0 && (
          <span className="text-[11px] font-bold tabular-nums">{compactMoney(total)}</span>
        )}
      </div>
      <div className="mt-1.5 space-y-1">
        {items.map((k) => (
          <div
            key={k}
            className="flex items-center justify-between gap-1 rounded-md px-1.5 py-0.5 text-[10.5px]"
            style={{ background: `color-mix(in oklab, ${CAPA_COLOR[k]} 11%, transparent)` }}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: CAPA_COLOR[k] }}
            />
            <span className="truncate font-semibold tabular-nums">
              {compactMoney(Number(d![k]))}
            </span>
          </div>
        ))}
      </div>
      {noHabil && items.length > 0 && (
        <div className="mt-auto pt-1 text-[9.5px] font-semibold text-amber-700">Día no hábil</div>
      )}
    </button>
  );
}
