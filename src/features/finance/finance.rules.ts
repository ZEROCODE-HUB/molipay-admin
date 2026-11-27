import { MONTHS } from "@/shared/lib/months";
import type { FinanceMonth, FinanceRow, Segment, Totals } from "./finance.types";

/** Desvio tolerado entre la comision cobrada y la esperada por tarifa. */
export const FEE_TOLERANCE = 0.05;

/** Colores de la propuesta (Dashboards_Comisiones_Impuestos_Octubre2026.html), en orden fijo. */
export const SERIES = {
  inflow: "#1d4ed8",
  outflow: "#0f766e",
  commissions: "#1d4ed8",
  taxes: "#c8921e",
  expected: "#1d4ed8",
  collected: "#059669",
  expenses: "#c8921e",
} as const;

/** Clientes por puesto de volumen: los 5 primeros con color propio, el resto "Otros". */
export const CLIENT_COLORS = ["#1d4ed8", "#0f766e", "#c8921e", "#059669", "#64748b"] as const;
export const OTHERS_COLOR = "#94a3b8";

/** Top N con color y el resto agrupado en "Otros" (nunca se generan colores nuevos). */
export function topWithOthers<T>(
  items: T[],
  value: (t: T) => number,
  name: (t: T) => string,
): { name: string; value: number; color: string }[] {
  const sorted = [...items].sort((a, b) => value(b) - value(a));
  const top = sorted.slice(0, CLIENT_COLORS.length).map((t, i) => ({
    name: name(t),
    value: value(t),
    color: CLIENT_COLORS[i]!,
  }));
  const rest = sorted.slice(CLIENT_COLORS.length).reduce((s, t) => s + value(t), 0);
  return rest > 0 ? [...top, { name: "Otros", value: rest, color: OTHERS_COLOR }] : top;
}

export const EMPTY_TOTALS: Totals = {
  inflow: 0,
  outflow: 0,
  inflowOps: 0,
  outflowOps: 0,
  commissions: 0,
  interest: 0,
  vat: 0,
  dyc: 0,
  iibb: 0,
  otherTaxes: 0,
  dycInflowBase: 0,
  dycOutflowBase: 0,
  expectedFee: 0,
  chargedFee: 0,
};

const KEYS = Object.keys(EMPTY_TOTALS) as (keyof Totals)[];

export function addTotals(a: Totals, b: Totals | FinanceRow): Totals {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + b[k];
  return out;
}

export const volume = (t: Totals) => t.inflow + t.outflow;
export const operations = (t: Totals) => t.inflowOps + t.outflowOps;
export const taxesCollected = (t: Totals) => t.dyc + t.iibb + t.otherTaxes;
/** Lo que recauda MoliPay: comisiones + impuestos cobrados. */
export const collected = (t: Totals) => t.commissions + taxesCollected(t);

export const ratio = (part: number, total: number) => (total ? part / total : 0);

/** Periodo elegido: el mes entero (0) o un tramo. */
export type PeriodFilter = { segment: number };

export function dayFilter(segments: Segment[], segment: number): (day: number) => boolean {
  if (!segment) return () => true;
  const s = segments.find((x) => x.number === segment);
  if (!s) return () => true;
  const from = Number(s.from.slice(8, 10));
  const to = Number(s.to.slice(8, 10));
  return (d) => d >= from && d <= to;
}

export function totalsOf(rows: FinanceRow[], inPeriod: (d: number) => boolean, legajo?: string) {
  return rows
    .filter((r) => inPeriod(r.day) && (!legajo || r.legajo === legajo))
    .reduce(addTotals, EMPTY_TOTALS);
}

export function totalsByClient(rows: FinanceRow[], inPeriod: (d: number) => boolean) {
  const map = new Map<string, Totals>();
  for (const r of rows) {
    if (!inPeriod(r.day)) continue;
    map.set(r.legajo, addTotals(map.get(r.legajo) ?? EMPTY_TOTALS, r));
  }
  return map;
}

/** Totales por dia del mes (dias sin movimiento en cero). */
export function dailyTotals(
  month: FinanceMonth,
  inPeriod: (d: number) => boolean,
  legajo?: string,
): { day: number; label: string; totals: Totals }[] {
  const last = Number(month.to.slice(8, 10));
  const mm = month.period.slice(5, 7);
  const byDay = new Map<number, Totals>();
  for (const r of month.rows) {
    if (legajo && r.legajo !== legajo) continue;
    byDay.set(r.day, addTotals(byDay.get(r.day) ?? EMPTY_TOTALS, r));
  }
  const out = [];
  for (let d = 1; d <= last; d++) {
    if (!inPeriod(d)) continue;
    out.push({
      day: d,
      label: `${String(d).padStart(2, "0")}/${mm}`,
      totals: byDay.get(d) ?? EMPTY_TOTALS,
    });
  }
  return out;
}

export type FeeCheck = "ok" | "review" | "none";

/** Comision cobrada contra la esperada por tarifa (solo depositos y retiros). */
export function feeDeviation(t: Totals): { deviation: number | null; check: FeeCheck } {
  if (t.expectedFee <= 0) {
    return { deviation: null, check: t.chargedFee > 0 ? "review" : "none" };
  }
  const deviation = (t.chargedFee - t.expectedFee) / t.expectedFee;
  return { deviation, check: Math.abs(deviation) <= FEE_TOLERANCE ? "ok" : "review" };
}

/** DyC esperado: base de ingresos y egresos alcanzados por la alicuota de cada lado (%). */
export const dycExpected = (t: Totals, inRatePct: number, outRatePct: number) =>
  (t.dycInflowBase * inRatePct + t.dycOutflowBase * outRatePct) / 100;

export const periodLabel = (period: string) =>
  `${MONTHS[Number(period.slice(5, 7)) - 1] ?? period} ${period.slice(0, 4)}`;

export const shortPeriodLabel = (period: string) =>
  `${(MONTHS[Number(period.slice(5, 7)) - 1] ?? period).slice(0, 3)} ${period.slice(2, 4)}`;

export const currentPeriod = () =>
  new Date()
    .toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })
    .slice(0, 7);

/** Semanas con actividad: crecimiento de la ultima contra la primera. */
export function weeklyGrowth(weekVolumes: number[]): number | null {
  const first = weekVolumes.findIndex((v) => v > 0);
  const last = weekVolumes.length - 1 - [...weekVolumes].reverse().findIndex((v) => v > 0);
  if (first < 0 || last <= first || !weekVolumes[first]) return null;
  return (weekVolumes[last]! - weekVolumes[first]!) / weekVolumes[first]!;
}

/** Resultado del mes: comisiones (e intereses) menos gastos. */
export function monthResult(m: { commissions: number; interest: number; expenses: number }) {
  const income = m.commissions + m.interest;
  const result = income - m.expenses;
  return { income, result, margin: income ? result / income : null };
}

/** CSV con separador ";" y montos con coma decimal (lo abre bien Excel en es-AR). */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v == null) return "";
    if (typeof v === "number") return v.toFixed(2).replace(".", ",");
    return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}
