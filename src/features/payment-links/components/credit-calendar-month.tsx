import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { QK_ACRED, calendarioV3 } from "@/features/payment-links/credits.supabase";
import { date } from "@/features/payment-links/components/credits-common";
import { type Capa } from "@/features/payment-links/credit-calendar.types";
import { CAPAS, CAPA_COLOR, DAYS, iso } from "@/features/payment-links/credit-calendar.rules";
import { compactMoney } from "@/shared/lib/compact";
import { downloadXlsx } from "@/shared/lib/download";
import { userMessage } from "@/shared/lib/errors";
import { MONTHS } from "@/shared/lib/months";
import { Kpi, KpiGrid } from "@/shared/ui/dashboard-kit";
import { Celda } from "./credit-calendar-parts";

const label = "mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]";

/** Calendario mensual: grilla de lunes a domingo con un renglon por estado en cada dia. */
export function CreditCalendarMonth({
  merchant,
  merchantFilter,
  day,
  onSelectDay,
}: {
  merchant: string;
  merchantFilter: ReactNode;
  day: string | null;
  onSelectDay: (date: string) => void;
}) {
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [capas, setCapas] = useState<Record<Capa, boolean>>({
    programado: true,
    pendiente: true,
    acreditado: true,
    contracargo: true,
  });

  const from = iso(month);
  const to = iso(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const q = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...QK_ACRED, "calendario", from, to, merchant],
    queryFn: () => calendarioV3(from, to, merchant || null),
  });
  const byDate = useMemo(() => new Map((q.data?.dias ?? []).map((d) => [d.fecha, d])), [q.data]);
  const todayIso = iso(today);
  const todayData = byDate.get(todayIso);
  const totals = (q.data?.dias ?? []).reduce(
    (a, d) => ({
      programado: a.programado + Number(d.programado),
      pendiente: a.pendiente + Number(d.pendiente),
      acreditado: a.acreditado + Number(d.acreditado),
      contracargo: a.contracargo + Number(d.contracargo),
    }),
    { programado: 0, pendiente: 0, acreditado: 0, contracargo: 0 },
  );

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let i = 1; i <= days; i++)
      out.push(iso(new Date(month.getFullYear(), month.getMonth(), i)));
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const isCurrent =
    month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();

  const exportMonth = () =>
    downloadXlsx(
      `calendario_acreditaciones_${from.slice(0, 7)}.xlsx`,
      (q.data?.dias ?? []).map((d) => ({
        Fecha: date(d.fecha),
        "No hábil": d.no_habil ? "Sí" : "",
        Programado: Number(d.programado),
        Pendiente: Number(d.pendiente),
        Acreditado: Number(d.acreditado),
        Contracargo: Number(d.contracargo),
        Total: Number(d.total),
      })),
      { sheetName: "Calendario" },
    );

  const navBtn =
    "grid h-10 w-10 place-items-center rounded-xl border border-[color:var(--fin-line)] bg-[color:var(--fin-card)] transition hover:bg-[color:var(--fin-hover)]";

  return (
    <>
      <div className="fin-card mb-4 flex flex-wrap items-end gap-3 !py-3">
        <div>
          <div className={label}>Mes</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className={navBtn}
              onClick={() => move(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="min-w-[150px] text-center text-[15px] font-bold">
              {MONTHS[month.getMonth()]} {month.getFullYear()}
            </div>
            <button
              type="button"
              className={navBtn}
              onClick={() => move(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight size={16} />
            </button>
            {!isCurrent && (
              <button
                type="button"
                className="fin-btn ghost ml-1"
                onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
              >
                Hoy
              </button>
            )}
          </div>
        </div>
        <div className="min-w-[260px] flex-1 sm:max-w-[420px]">
          <div className={label}>Comercio</div>
          {merchantFilter}
        </div>
        <div>
          <div className={label}>Mostrar</div>
          <div className="flex flex-wrap gap-1.5">
            {CAPAS.map((c) => (
              <button
                key={c.k}
                type="button"
                title={c.ayuda}
                aria-pressed={capas[c.k]}
                onClick={() => setCapas({ ...capas, [c.k]: !capas[c.k] })}
                className={`fin-chip !py-2 transition ${capas[c.k] ? "" : "opacity-45"}`}
              >
                <i style={{ background: CAPA_COLOR[c.k] }} />
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="fin-btn ghost ml-auto"
          onClick={exportMonth}
          disabled={!q.data}
        >
          <Download size={14} /> Exportar el mes
        </button>
      </div>

      <KpiGrid cols={4}>
        {CAPAS.map((c) => (
          <Kpi
            key={c.k}
            label={`${c.titulo} del mes`}
            value={compactMoney(totals[c.k])}
            sub={
              isCurrent ? `Hoy ${compactMoney(todayData ? Number(todayData[c.k]) : 0)}` : c.ayuda
            }
            tone={c.k === "contracargo" && totals.contracargo > 0 ? "dn" : undefined}
          />
        ))}
      </KpiGrid>

      {q.isError ? (
        <div className="fin-note !text-red-700">{userMessage(q.error)}</div>
      ) : (
        <section className="fin-card">
          <div className="mb-2 grid grid-cols-7 gap-2">
            {DAYS.map((d) => (
              <div
                key={d}
                className="px-1 text-center text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]"
              >
                {d}
              </div>
            ))}
          </div>
          <div
            key={from}
            className={`fin-view grid grid-cols-7 gap-2 transition-opacity ${q.isFetching ? "opacity-60" : ""}`}
          >
            {cells.map((f, i) =>
              f ? (
                <Celda
                  key={f}
                  f={f}
                  d={byDate.get(f)}
                  capas={capas}
                  activo={day === f}
                  esHoy={f === todayIso}
                  onClick={() => onSelectDay(f)}
                />
              ) : (
                <div key={`v${i}`} />
              ),
            )}
          </div>
          <div className="fin-legend !mt-4">
            {CAPAS.map((c) => (
              <span key={c.k}>
                <i style={{ background: CAPA_COLOR[c.k] }} />
                {c.label}: {c.ayuda}
              </span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
