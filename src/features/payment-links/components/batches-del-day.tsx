import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, FileWarning, Send, X } from "lucide-react";
import {
  QK_ACRED,
  calendarioDayDetail,
  type BatchDelDay,
} from "@/features/payment-links/credits.supabase";
import { errMsg } from "@/features/payment-links/components/credits-common";
import { SimulateChargebacksModal } from "@/features/payment-links/components/simulate-chargebacks-modal";
import { type StatusDay } from "@/features/payment-links/credit-calendar.types";
import { CAPA_COLOR, STATUSES_DAY, iso } from "@/features/payment-links/credit-calendar.rules";
import { formatMoney } from "@/shared/lib/format";
import { LoadingLines } from "@/shared/ui/table-skeleton";
import { RowBatch } from "./row-batch";

/**
 * Detalle de un dia del calendario (backoffice): que paso o que tiene que pasar ese
 * dia, explicado en una lista de pasos (que se puede acreditar ya, que no y por que,
 * que espera el archivo de Payway y que ya se acredito), y los lotes por comercio.
 */
export function BatchesDelDay({
  f,
  comercio: merchant,
  onClose,
  onApertura: onBreakdown,
  onEjecutar: onRun,
}: {
  f: string;
  comercio: string;
  onClose: () => void;
  onApertura: (id: string) => void;
  onEjecutar: (ids: string[]) => void;
}) {
  const [brand, setBrand] = useState("");
  const [filter, setFilter] = useState<StatusDay | "todos">("todos");
  const [open, setOpen] = useState<string | null>(null);
  const [simulate, setSimulate] = useState(false);
  const q = useQuery({
    queryKey: [...QK_ACRED, "calendario-dia-detalle", f, merchant],
    queryFn: () => calendarioDayDetail(f, merchant || null),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const all = useMemo(() => q.data?.lotes ?? [], [q.data]);
  const brands = Array.from(new Set(all.map((l) => l.bandera))).sort();
  const ofBrand = useMemo(() => all.filter((l) => !brand || l.bandera === brand), [all, brand]);

  const summary = useMemo(() => {
    const r: Record<StatusDay, { n: number; amount: number }> = {
      acreditado: { n: 0, amount: 0 },
      pendiente: { n: 0, amount: 0 },
      programado: { n: 0, amount: 0 },
      vencido: { n: 0, amount: 0 },
    };
    for (const l of ofBrand) {
      r[l.estado_dia].n++;
      r[l.estado_dia].amount += Number(l.neto);
    }
    return r;
  }, [ofBrand]);

  const ready = ofBrand.filter((l) => l.elegible);
  const blocked = ofBrand.filter(
    (l) => !l.elegible && (l.estado_dia === "pendiente" || l.estado_dia === "vencido"),
  );
  const reasons = useMemo(() => {
    const m = new Map<string, { n: number; amount: number }>();
    for (const l of blocked) {
      const k =
        l.motivo ||
        (l.estado === "Programado"
          ? "Todavía no llegó en el archivo de Payway"
          : "Sin motivo informado");
      const v = m.get(k) ?? { n: 0, amount: 0 };
      m.set(k, { n: v.n + 1, amount: v.amount + Number(l.neto) });
    }
    return [...m.entries()].sort((a, b) => b[1].amount - a[1].amount);
  }, [blocked]);

  const batches = ofBrand.filter((l) => filter === "todos" || l.estado_dia === filter);
  const groups = useMemo(() => {
    const m = new Map<string, BatchDelDay[]>();
    for (const l of batches) m.set(l.comercio_id, [...(m.get(l.comercio_id) ?? []), l]);
    return [...m.values()].sort(
      (a, b) =>
        b.reduce((s, l) => s + Number(l.neto), 0) - a.reduce((s, l) => s + Number(l.neto), 0),
    );
  }, [batches]);

  const total = ofBrand.reduce((a, l) => a + Number(l.neto), 0);
  const merchants = new Set(ofBrand.map((l) => l.comercio_id)).size;
  const sum = (ls: BatchDelDay[]) => ls.reduce((a, l) => a + Number(l.neto), 0);
  const act = q.data?.actividad;
  const hasActivity =
    !!act &&
    (act.acreditaciones.length > 0 || act.adelantos.length > 0 || act.importaciones.length > 0);

  const today = q.data?.hoy ?? iso(new Date());
  const diff = Math.round(
    (new Date(`${f}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000,
  );
  const relative =
    diff === 0
      ? "Hoy"
      : diff === 1
        ? "Mañana"
        : diff === -1
          ? "Ayer"
          : diff > 0
            ? `En ${diff} días`
            : `Hace ${-diff} días`;
  const longDate = new Date(`${f}T12:00:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 animate-in fade-in-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Acreditaciones del ${longDate}`}
        className="fin relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-[color:var(--fin-card)] shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200"
      >
        {/* Encabezado */}
        <div className="sticky top-0 z-10 flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--fin-line)] bg-[color:var(--fin-card)] px-6 py-4">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
              Acreditaciones del día · {merchant ? "comercio filtrado" : "todos los comercios"}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold capitalize">{longDate}</h2>
              <span className="fin-pill">{relative}</span>
            </div>
            <p className="mt-1 text-[13px] text-[color:var(--fin-mut)]">
              <b className="text-[color:var(--fin-ink)]">{formatMoney(total)}</b> en{" "}
              {ofBrand.length} lote{ofBrand.length === 1 ? "" : "s"} de {merchants} comercio
              {merchants === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {brands.length > 1 && (
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="fin-input"
                aria-label="Bandera"
              >
                <option value="">Todas las banderas</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              className="grid h-10 w-10 place-items-center rounded-xl border border-[color:var(--fin-line)] hover:bg-[color:var(--fin-hover)]"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {q.isLoading ? (
            <LoadingLines label="Cargando…" />
          ) : q.isError ? (
            <p className="text-sm text-red-700">{errMsg(q.error)}</p>
          ) : ofBrand.length === 0 ? (
            <div className="fin-note py-8 text-center">No hay lotes con fecha de este día.</div>
          ) : (
            <>
              {/* Que hay que hacer: en lenguaje claro */}
              <section className="fin-card !p-0">
                <div className="border-b border-[color:var(--fin-row)] px-5 py-3">
                  <h3>¿Qué pasa este día?</h3>
                </div>
                <ul className="divide-y divide-[color:var(--fin-row)]">
                  {ready.length > 0 && (
                    <Step
                      icon={<Send size={16} />}
                      color="#1d4ed8"
                      title={`${ready.length} lote${ready.length === 1 ? "" : "s"} listo${ready.length === 1 ? "" : "s"} para acreditar · ${formatMoney(sum(ready))}`}
                      text="Llegaron en el archivo de Payway y pasaron los controles. Al acreditarlos pasan a ser saldo disponible del comercio."
                      action={
                        <button
                          type="button"
                          className="fin-btn"
                          onClick={() => onRun(ready.map((l) => l.id))}
                        >
                          <Send size={14} /> Acreditar {ready.length}
                        </button>
                      }
                    />
                  )}
                  {blocked.length > 0 && (
                    <Step
                      icon={<FileWarning size={16} />}
                      color="#dc2626"
                      title={`${blocked.length} no se puede${blocked.length === 1 ? "" : "n"} acreditar todavía · ${formatMoney(sum(blocked))}`}
                      text={
                        <ul className="mt-1 space-y-0.5">
                          {reasons.map(([why, v]) => (
                            <li key={why}>
                              • {why}{" "}
                              <span className="text-[color:var(--fin-mut)]">
                                ({v.n} lote{v.n === 1 ? "" : "s"}, {formatMoney(v.amount)})
                              </span>
                            </li>
                          ))}
                        </ul>
                      }
                    />
                  )}
                  {summary.programado.n > 0 && (
                    <Step
                      icon={<Clock size={16} />}
                      color={CAPA_COLOR.programado}
                      title={`${summary.programado.n} programado${summary.programado.n === 1 ? "" : "s"} · ${formatMoney(summary.programado.amount)}`}
                      text="Ventas con fecha estimada para este día. Se pueden acreditar cuando Payway las pague y llegue su archivo (pasan a Pendiente)."
                    />
                  )}
                  {summary.acreditado.n > 0 && (
                    <Step
                      icon={<CheckCircle2 size={16} />}
                      color={CAPA_COLOR.acreditado}
                      title={`${summary.acreditado.n} ya acreditado${summary.acreditado.n === 1 ? "" : "s"} · ${formatMoney(summary.acreditado.amount)}`}
                      text="Ya son saldo disponible de los comercios. No hay que hacer nada."
                    />
                  )}
                  {ready.length === 0 && blocked.length === 0 && summary.programado.n === 0 && (
                    <Step
                      icon={<CheckCircle2 size={16} />}
                      color={CAPA_COLOR.acreditado}
                      title="Nada pendiente"
                      text="Todo lo de este día ya está acreditado."
                    />
                  )}
                </ul>
              </section>

              {/* Filtro por estado */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="fin-seg" role="group" aria-label="Estado">
                  {(["todos", ...STATUSES_DAY.map((e) => e.k)] as const).map((k) => {
                    const def = STATUSES_DAY.find((e) => e.k === k);
                    const n = k === "todos" ? ofBrand.length : summary[k].n;
                    if (k !== "todos" && n === 0) return null;
                    return (
                      <button
                        key={k}
                        type="button"
                        className={filter === k ? "on" : ""}
                        aria-pressed={filter === k}
                        onClick={() => setFilter(k)}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {def && (
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: CAPA_COLOR[def.k] }}
                            />
                          )}
                          {def ? def.titulo : "Todos"} ({n})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="fin-btn ghost"
                  disabled={
                    !batches.some((l) => l.estado === "Programado" || l.estado === "Pendiente")
                  }
                  onClick={() => setSimulate(true)}
                  title="CSV de prueba de contracargos con ventas de estos lotes"
                >
                  Simular contracargos
                </button>
              </div>

              {/* Lotes por comercio */}
              {groups.length === 0 ? (
                <div className="fin-note">No hay lotes en este estado.</div>
              ) : (
                groups.map((ls) => (
                  <section key={ls[0]!.comercio_id} className="fin-card !p-0 overflow-hidden">
                    <div className="flex items-center justify-between gap-3 border-b border-[color:var(--fin-row)] px-5 py-3">
                      <div className="min-w-0">
                        <b className="text-[14px]">{ls[0]!.comercio}</b>{" "}
                        <span className="font-mono text-[11px] text-[color:var(--fin-mut)]">
                          Cliente {ls[0]!.legajo}
                        </span>
                      </div>
                      <b className="tabular-nums">{formatMoney(sum(ls))}</b>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="fin-table">
                        <thead>
                          <tr>
                            <th>Bandera</th>
                            <th className="left">Lote</th>
                            <th>Ops</th>
                            <th>Bruto</th>
                            <th>Neto a acreditar</th>
                            <th className="left">Estado</th>
                            <th className="left">¿Se puede acreditar?</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {ls.map((l) => (
                            <RowBatch
                              key={l.id}
                              l={l}
                              abierto={open === l.id}
                              onToggle={() => setOpen(open === l.id ? null : l.id)}
                              onApertura={() => onBreakdown(l.id)}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))
              )}
            </>
          )}

          {/* Actividad registrada ese dia */}
          {!q.isLoading && !q.isError && (
            <section>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
                Lo que se hizo este día
              </h3>
              {!hasActivity ? (
                <div className="fin-note">
                  No se registraron acreditaciones, adelantos ni archivos de Payway este día.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  <ActivityList
                    color={CAPA_COLOR.acreditado}
                    title="Acreditaciones ejecutadas"
                    items={act!.acreditaciones.map((a) => ({
                      id: a.id,
                      left: `${a.comercio} · ${a.bandera}`,
                      right: formatMoney(a.neto),
                    }))}
                  />
                  <ActivityList
                    color="#6250d6"
                    title="Adelantos acreditados"
                    items={act!.adelantos.map((a) => ({
                      id: a.id,
                      left: a.comercio,
                      right: formatMoney(a.neto ?? a.monto),
                    }))}
                  />
                  <ActivityList
                    color={CAPA_COLOR.pendiente}
                    title="Archivos de Payway importados"
                    items={act!.importaciones.map((i) => ({
                      id: i.id,
                      left: i.archivo,
                      right: `${i.lotes ?? 0} lote(s)${(i.excepciones ?? 0) > 0 ? ` · ${i.excepciones} exc.` : ""}`,
                    }))}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </div>
      {simulate && (
        <SimulateChargebacksModal
          loteIds={batches
            .filter((l) => l.estado === "Programado" || l.estado === "Pendiente")
            .map((l) => l.id)}
          onClose={() => setSimulate(false)}
        />
      )}
    </div>
  );
}

function Step({
  icon,
  color,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  color: string;
  title: string;
  text: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-start gap-3 px-5 py-3.5">
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-xl"
        style={{ color, background: `color-mix(in oklab, ${color} 13%, transparent)` }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-bold">{title}</div>
        <div className="text-[12.5px] leading-relaxed text-[color:var(--fin-mut)]">{text}</div>
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </li>
  );
}

function ActivityList({
  color,
  title,
  items,
}: {
  color: string;
  title: string;
  items: { id: string; left: string; right: string }[];
}) {
  return (
    <div className="fin-card !p-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold">
        <span className="h-2 w-2 rounded-full" style={{ background: color }} /> {title} (
        {items.length})
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-[color:var(--fin-mut)]">Ninguno</p>
      ) : (
        <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span className="truncate">{i.left}</span>
              <span className="whitespace-nowrap font-semibold tabular-nums">{i.right}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
