import {
  type Filing,
  type ItemFiling,
  type Segment,
  type SircupaRow,
} from "@/features/taxes/iibb-reports.supabase";

/**
 * Reportes de IIBB: registro de presentaciones por periodo y tramo.
 *
 * - Tramos: 1 (dias 1-10), 2 (11-20), 3 (21-fin). Vencen al 3er dia habil
 *   posterior al cierre.
 * - Cada generacion es una version: la ultima queda vigente y las anteriores
 *   reemplazadas. Si el contenido no cambio, no se crea version nueva.
 * - Un tramo sin operaciones queda "Sin archivo" (no tiene pago: N/A).
 * - Presentado y pagado se registran en la version vigente; el pago requiere
 *   que este presentada.
 */

/** Configuracion de tramos vigente desde un periodo (la define la base: iibb_segment_configs). */
export type SegmentConfig = {
  id: string;
  validFrom: string;
  /** Dia de fin de cada tramo salvo el ultimo (que llega a fin de mes). [10, 20] = decenal. */
  ends: number[];
  dueBusinessDays: number;
  note: string | null;
  createdAt: string;
  createdBy: string | null;
  /** false si ya hay reportes generados desde su vigencia. */
  editable: boolean;
};

export const DEFAULT_ENDS = [10, 20];

/** La configuracion que rige para un periodo (la mas nueva con vigencia <= periodo). */
export function configFor(configs: SegmentConfig[] | undefined, period: string) {
  return (configs ?? [])
    .filter((c) => c.validFrom <= period)
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0];
}

/** Tramos a partir de los dias de fin: [10, 20] -> 1 (1-10), 2 (11-20), 3 (21-fin). */
export function tiersFor(
  ends: number[] = DEFAULT_ENDS,
): { n: number; label: string; range: string }[] {
  const out: { n: number; label: string; range: string }[] = [];
  let from = 1;
  ends.forEach((end, i) => {
    out.push({ n: i + 1, range: `${from}-${end}`, label: `Tramo ${i + 1} (${from}-${end})` });
    from = end + 1;
  });
  out.push({
    n: ends.length + 1,
    range: `${from}-fin`,
    label: `Tramo ${ends.length + 1} (${from}-fin)`,
  });
  return out;
}

/** Tramos decenales (los de siempre); se usan si todavia no cargo la configuracion. */
export const TIERS = tiersFor(DEFAULT_ENDS);

/** "Tramo 2 (11-20)": con las fechas del reporte si se conocen, si no solo el numero. */
export const tierLabel = (n: number, from?: string, to?: string) =>
  from && to
    ? `Tramo ${n} (${Number(from.slice(8, 10))}-${Number(to.slice(8, 10))})`
    : `Tramo ${n}`;

export const fmtCreacion = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
export const date = (iso: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";

export const monthEnCurso = () =>
  new Date()
    .toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })
    .slice(0, 7);

/** "2026-09" -> "Septiembre 2026". */
export const periodLabel = (period: string) => {
  const s = new Date(`${period}-15T12:00:00`).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1).replace(" de ", " ");
};

export const todayAr = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

export const versionTxt = (r: Filing) => `v${r.version} ${r.vigente ? "vigente" : "reemplazada"}`;
export const filedTxt = (r: Filing) => (r.presentadoAt ? "Sí" : "No");
export const paidTxt = (r: Filing) =>
  r.archivo === "Sin archivo" ? "N/A" : r.pagadoAt ? "Sí" : "No";

export const nameBase = (r: Filing) =>
  `${r.impuestoCodigo.toLowerCase()}-${r.periodo}-tramo-${r.tramo}-v${r.version}`;

// ---------------------------------------------------------------------------
// TXT de SIRCUPA (ISO-8859-1): una linea por CUIT y cuenta, separada por comas, CRLF
// ---------------------------------------------------------------------------
//   1 Anio (4)              2 Mes (2)                 3 Tramo (1)
//   4 CUIT (11)             5 CBU/CVU (22)            6 Base acumulada (15, 2 dec.)
//   7 Retenido (15, 2 dec.) 8 Tipo de cuenta (1)      9 Moneda (1 = ARS)
//  10 Movimientos (6)      11 CRC del padron (2)     12 ID de devolucion (8)
//  13 Tipo de registro (1 = retencion)               14 Codigo de excepcion (2)

/** Cuenta de pago (CVU). */
export const SIRCUPA_ACCOUNT_TYPE = "1";

const pad = (v: string | number, len: number) => String(v).padStart(len, "0");
const amount = (v: number) => pad(v.toFixed(2), 15);

export function lineSircupa(r: Pick<Filing, "periodo" | "tramo">, row: SircupaRow): string {
  const [year, month] = r.periodo.split("-");
  return [
    year,
    pad(month, 2),
    r.tramo,
    row.cuit,
    row.cvu ? pad(row.cvu, 22) : "",
    amount(row.base),
    amount(row.monto),
    SIRCUPA_ACCOUNT_TYPE,
    1,
    pad(row.movimientos, 6),
    row.crc ? pad(row.crc, 2) : "",
    pad(0, 8),
    1,
    "00",
  ].join(",");
}

export const contentTxt = (r: Pick<Filing, "periodo" | "tramo">, rows: SircupaRow[]) =>
  rows.map((row) => lineSircupa(r, row) + "\r\n").join("");

/** Datos que faltan para presentar el archivo. */
export function sircupaMissing(rows: SircupaRow[]): string[] {
  const missing = (fn: (row: SircupaRow) => boolean, label: string) => {
    const n = rows.filter(fn).length;
    return n > 0 ? [`${n} ${label}`] : [];
  };
  return [
    ...missing((row) => row.cuit.length !== 11, "sin CUIT válido"),
    ...missing((row) => !row.cvu, "sin CVU"),
    ...missing((row) => !row.crc, "sin CRC del padrón"),
  ];
}

/** ISO-8859-1: los caracteres fuera de Latin-1 se reemplazan por "?". */
export function latin1(text: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[i] = c < 256 ? c : 63;
  }
  return out;
}

export function contentCsv(r: Filing, items: ItemFiling[]) {
  const cab = [
    "Tipo",
    "Fecha",
    "CUIT",
    "Razón social",
    "Legajo",
    "Base",
    "Alícuota %",
    "Monto",
    "TXID interno",
  ];
  const rows = items.map((i) =>
    [
      i.tipo,
      date(i.fecha),
      i.cuit,
      i.razonSocial ?? "",
      i.legajo,
      i.base.toFixed(2),
      i.alicuota.toString(),
      i.monto.toFixed(2),
      i.transactionId,
    ]
      .map((c) => `"${String(c).replace(/"/g, '""')}"`)
      .join(";"),
  );
  const summary = `"${r.impuestoCodigo} ${r.periodo} ${tierLabel(r.tramo, r.desde, r.hasta)} ${versionTxt(r)}";"Registros: ${r.registros}";"Total: ${r.totalRetenido.toFixed(2)}"`;
  return "﻿" + [summary, cab.join(";"), ...rows].join("\n") + "\n";
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const selectCls =
  "h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40";

// ---------------------------------------------------------------------------
// Semaforo de tramos
// ---------------------------------------------------------------------------

export type SegmentState =
  | "en_curso"
  | "sin_generar"
  | "generado"
  | "vencido"
  | "sin_retenciones"
  | "presentado"
  | "pagado";

/** Estado de un tramo: etiqueta, color y que hay que hacer (una frase). */
export const SEGMENT_STATE: Record<
  SegmentState,
  { label: string; tone: "neutral" | "danger" | "warn" | "success"; dot: string; next: string }
> = {
  en_curso: {
    label: "En curso",
    tone: "neutral",
    dot: "bg-slate-400",
    next: "Se presenta al cerrar",
  },
  sin_generar: {
    label: "Por presentar",
    tone: "danger",
    dot: "bg-red-500",
    next: "Descargar y presentar",
  },
  vencido: { label: "Vencido", tone: "danger", dot: "bg-red-500", next: "Presentar cuanto antes" },
  generado: {
    label: "Por presentar",
    tone: "warn",
    dot: "bg-amber-500",
    next: "Falta registrar la presentación",
  },
  sin_retenciones: {
    label: "Sin retenciones",
    tone: "neutral",
    dot: "bg-slate-300",
    next: "Nada que presentar",
  },
  presentado: {
    label: "Presentado",
    tone: "success",
    dot: "bg-emerald-500",
    next: "Falta registrar el pago",
  },
  pagado: {
    label: "Completo",
    tone: "success",
    dot: "bg-emerald-600",
    next: "Presentado y pagado",
  },
};

/** Lo que pide accion, del mas urgente al menos. */
export const NEEDS_ACTION: SegmentState[] = ["vencido", "sin_generar", "generado", "presentado"];

/** Estado de un tramo: en curso, sin generar / vencido (rojo), generado (amarillo), presentado (verde). */
export function segmentState(
  s: Pick<
    Segment,
    "cerrado" | "filingId" | "sinArchivo" | "presentadoAt" | "pagadoAt" | "vencimiento"
  > & { conRetenciones?: boolean },
  today = todayAr(),
): SegmentState {
  if (s.pagadoAt) return "pagado";
  // Sin retenciones no hay pago: presentada la declaracion sin movimiento, queda completo.
  if (s.presentadoAt) return s.sinArchivo ? "sin_retenciones" : "presentado";
  if (!s.cerrado) return "en_curso";
  // Sin retenciones no hay nada que presentar ni pagar.
  if (s.conRetenciones === false || (s.filingId && s.sinArchivo)) return "sin_retenciones";
  if (s.vencimiento < today) return "vencido";
  return s.filingId ? "generado" : "sin_generar";
}
