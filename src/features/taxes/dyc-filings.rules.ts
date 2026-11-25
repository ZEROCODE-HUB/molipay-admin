import type {
  DycFiling,
  DycItem,
  DycReconcile,
  DycRow,
  DycStatus,
} from "@/features/taxes/dyc-filings.supabase";

/**
 * Debitos y Creditos: nombres, estados y archivos para ARCA.
 *
 * Archivo mensual (monthly_taxes_report_AAAA-MM.txt), ASCII, CRLF, 75 caracteres,
 * una linea por regimen, CUIT y CVU (tomado del informe de octubre 2026):
 *   1-3   Regimen: 416 ingresos (creditos) / 417 egresos (debitos)
 *   4     "8"   (fijo en el modelo; a confirmar)
 *   5-7   "000" (fijo en el modelo; a confirmar)
 *   8-18  CUIT (11)
 *   19-40 CVU (22)
 *   41-56 Impuesto (16, con punto decimal)
 *   57-72 Base (16, con punto decimal): neta del impuesto, como en el modelo
 *   73-75 "031" (fijo en el modelo; a confirmar)
 *
 * Ajustes (monthly_taxes_report_AAAA-MM-ajustes.txt), 97 caracteres:
 *   fecha desde y hasta (DD/MM/AAAA, ultimo dia del mes) + los 40 primeros caracteres
 *   de la linea + impuesto en cero (17) + base (16) + "0300".
 */

export const DYC_STATUS: Record<
  DycStatus,
  { label: string; tone: "neutral" | "warn" | "success" }
> = {
  generada: { label: "Generada", tone: "neutral" },
  presentada: { label: "Presentada", tone: "warn" },
  pagada: { label: "Pagada", tone: "success" },
};

export const REGIME_LABEL = { "416": "Ingresos (416)", "417": "Egresos (417)" } as const;

/** "2026-11-03" -> "03/11" */
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "Tramo 2 (8-15)" */
export const dycTierLabel = (segment: number, from: string, to: string) =>
  `Tramo ${segment} (${Number(from.slice(8, 10))}-${Number(to.slice(8, 10))})`;
export const noFile = (f: Pick<DycFiling, "records">) => f.records === 0;

export const dycNameBase = (f: Pick<DycFiling, "period" | "segment">) =>
  `dyc-${f.period}-tramo-${f.segment}`;
export const monthlyName = (period: string, adjustments = false) =>
  `monthly_taxes_report_${period}${adjustments ? "-ajustes" : ""}`;

const MODEL_FIELD_4 = "8";
const MODEL_FIELD_5 = "000";
const MODEL_TRAILER = "031";
const ADJUSTMENT_TRAILER = "0300";

const pad = (v: string | number, len: number) => String(v).padStart(len, "0").slice(-len);
const num = (v: number, len: number) => pad(Number(v).toFixed(2), len);

/** Base informada: neta del impuesto (en el modelo, impuesto = 0,6% del bruto y base = bruto - impuesto). */
const netBase = (r: DycRow) => Number(r.base) - Number(r.monto);

const lineKey = (r: DycRow) =>
  `${r.regime}${MODEL_FIELD_4}${MODEL_FIELD_5}${pad(r.cuit, 11)}${pad(r.cvu, 22)}`;

export const dycContentTxt = (rows: DycRow[]) =>
  rows
    .map((r) => `${lineKey(r)}${num(r.monto, 16)}${num(netBase(r), 16)}${MODEL_TRAILER}\r\n`)
    .join("");

export function dycContentAdjustments(period: string, rows: DycRow[]) {
  const last = new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0);
  const d = `${pad(last.getDate(), 2)}/${period.slice(5, 7)}/${period.slice(0, 4)}`;
  return rows
    .map((r) => `${d}${d}${lineKey(r)}${num(0, 17)}${num(netBase(r), 16)}${ADJUSTMENT_TRAILER}\r\n`)
    .join("");
}

export function dycMissing(rows: DycRow[]): string[] {
  const n = (fn: (r: DycRow) => boolean, label: string) => {
    const c = rows.filter(fn).length;
    return c > 0 ? [`${c} ${label}`] : [];
  };
  return [...n((r) => r.cuit.length !== 11, "sin CUIT válido"), ...n((r) => !r.cvu, "sin CVU")];
}

/** Lineas del TXT de un solo tramo, a partir de sus renglones. */
export function rowsFromItems(items: DycItem[]): DycRow[] {
  const map = new Map<string, DycRow>();
  for (const i of items) {
    const k = `${i.regime}|${i.cuit ?? ""}|${i.cvu ?? ""}`;
    const r = map.get(k) ?? {
      regime: i.regime,
      cuit: i.cuit ?? "",
      cvu: i.cvu ?? "",
      base: 0,
      monto: 0,
      movimientos: 0,
    };
    r.base += Number(i.base);
    r.monto += Number(i.monto);
    r.movimientos += 1;
    map.set(k, r);
  }
  return [...map.values()].sort((a, b) =>
    `${a.regime}${a.cuit}`.localeCompare(`${b.regime}${b.cuit}`),
  );
}

const csvLine = (cells: (string | number)[]) =>
  cells.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";");

export function dycContentCsv(f: DycFiling, items: DycItem[]) {
  const head = ["Régimen", "Fecha", "CUIT", "CVU", "Legajo", "Base", "Alícuota %", "Monto", "TXID"];
  const rows = items.map((i) =>
    csvLine([
      i.regime,
      i.fecha.split("-").reverse().join("/"),
      i.cuit ?? "",
      i.cvu ?? "",
      i.legajo,
      Number(i.base).toFixed(2),
      String(i.alicuota),
      Number(i.monto).toFixed(2),
      i.id_txn,
    ]),
  );
  const summary = csvLine([
    `DyC ${f.period} ${dycTierLabel(f.segment, f.date_from, f.date_to)}`,
    `Registros: ${f.records}`,
    `Total: ${Number(f.amount).toFixed(2)}`,
  ]);
  return "﻿" + [summary, csvLine(head), ...rows].join("\n") + "\n";
}

/** Conciliacion del mes como la hoja del informe: cuadro por cliente y tramo. */
export function reconcileCsv(r: DycReconcile) {
  const head = [
    "Cliente",
    "CUIT",
    "Tramo",
    "Base ingresos",
    "Base egresos",
    "Imp. s/ ingresos",
    "Imp. s/ egresos",
    "Impuesto a pagar",
    "Impuesto cobrado",
    "Diferencia",
  ];
  const lines: string[] = [];
  for (const c of r.customers) {
    for (const s of r.segments) {
      const x = c.segments[String(s.segment)];
      if (!x) continue;
      lines.push(
        csvLine([
          c.nombre ?? c.legajo,
          c.cuit ?? "",
          dycTierLabel(s.segment, s.date_from, s.date_to),
          x.in_base.toFixed(2),
          x.out_base.toFixed(2),
          x.in_expected.toFixed(2),
          x.out_expected.toFixed(2),
          x.expected.toFixed(2),
          x.collected.toFixed(2),
          (x.collected - x.expected).toFixed(2),
        ]),
      );
    }
  }
  const rates = csvLine([
    `Débitos y Créditos ${r.period}`,
    `Alícuota ingresos ${r.rate_in}%`,
    `Alícuota egresos ${r.rate_out}%`,
  ]);
  return "﻿" + [rates, csvLine(head), ...lines].join("\n") + "\n";
}
