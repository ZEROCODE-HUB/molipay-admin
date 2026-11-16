import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import type { Segment } from "@/features/taxes/iibb-reports.supabase";
import {
  SEGMENT_STATE,
  date,
  todayAr,
  type SegmentState,
} from "@/features/taxes/tax-reports.rules";

const monthName = (period: string) =>
  new Date(`${period}-15T12:00:00`).toLocaleDateString("es-AR", { month: "long", year: "numeric" });

/** Dias entre hoy y el vencimiento (negativo = vencido). */
const daysTo = (iso: string) =>
  Math.round(
    (new Date(`${iso}T12:00:00`).getTime() - new Date(`${todayAr()}T12:00:00`).getTime()) /
      86_400_000,
  );

function dueText(iso: string) {
  const d = daysTo(iso);
  if (d < 0) return `venció hace ${-d} día${d === -1 ? "" : "s"}`;
  if (d === 0) return "vence hoy";
  return `vence en ${d} día${d === 1 ? "" : "s"}`;
}

const ACTION: Partial<Record<SegmentState, string>> = {
  vencido: "Presentar",
  sin_generar: "Preparar",
  generado: "Registrar presentación",
  presentado: "Registrar pago",
};

/** Una linea: el tramo de IIBB a resolver primero, que falta, cuando vence y el boton. */
export function IibbNextAction({
  item,
  others,
  onOpen,
  onShowPending,
}: {
  item: { s: Segment; st: SegmentState } | undefined;
  others: number;
  onOpen: (periodo: string, tramo: 1 | 2 | 3) => void;
  onShowPending: () => void;
}) {
  if (!item)
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-sm text-emerald-800">
        <CheckCircle2 size={15} className="shrink-0" />
        <span className="font-medium">Todo al día</span>
        <span className="text-emerald-800/70">· no hay tramos pendientes</span>
      </div>
    );

  const { s, st } = item;
  const urgent = SEGMENT_STATE[st].tone === "danger";
  const Icon = urgent ? AlertTriangle : CalendarClock;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 text-sm ${
        urgent ? "border-red-200 bg-red-50/70" : "border-amber-200 bg-amber-50/70"
      }`}
    >
      <Icon size={15} className={`shrink-0 ${urgent ? "text-red-600" : "text-amber-600"}`} />
      <span className="min-w-0 flex-1">
        <span className="font-medium">
          Tramo {s.tramo} de {monthName(s.periodo)}
        </span>
        <span className="text-muted-foreground">
          {" "}
          · {SEGMENT_STATE[st].next.toLowerCase()} ·{" "}
          <span
            className={daysTo(s.vencimiento) < 0 ? "font-medium text-red-700" : ""}
            title={`Vencimiento: ${date(s.vencimiento)}`}
          >
            {dueText(s.vencimiento)}
          </span>
        </span>
        {others > 0 && (
          <button
            type="button"
            onClick={onShowPending}
            className="ml-2 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            +{others} pendiente{others === 1 ? "" : "s"}
          </button>
        )}
      </span>
      <button
        type="button"
        onClick={() => onOpen(s.periodo, s.tramo)}
        className={`inline-flex items-center gap-1 text-sm font-semibold hover:underline ${
          urgent ? "text-red-700" : "text-amber-800"
        }`}
      >
        {ACTION[st] ?? "Resolver"} <ArrowRight size={14} />
      </button>
    </div>
  );
}
