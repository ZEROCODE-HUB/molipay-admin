import { toAppError } from "@/infrastructure/supabase/errors";
import { requireSupabase } from "@/infrastructure/supabase/client";
import type { SegmentConfig } from "@/features/taxes/tax-reports.rules";

/**
 * Ingresos Brutos: normalizacion retroactiva del mes en curso y presentaciones
 * por tramo (migracion 20261103110000).
 *
 * - tax_normalization_runs / tax_normalization_items: preview -> aplicar.
 * - tax_filings / tax_filing_items: una version por generacion; la ultima es la
 *   vigente (current) y las anteriores quedan reemplazadas.
 */

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

const num = (v: number | string | null | undefined) => Number(v ?? 0);

// ============================================================================
// Normalizacion retroactiva
// ============================================================================

export type StatusRun = "Preview" | "Aplicada" | "Descartada";

const STATUS_RUN: Record<string, StatusRun> = {
  preview: "Preview",
  applied: "Aplicada",
  discarded: "Descartada",
};

export type RunNormalization = {
  id: string;
  padronId: string;
  periodo: string;
  desde: string;
  hasta: string;
  estado: StatusRun;
  operaciones: number;
  clientes: number;
  totalBase: number;
  totalAjuste: number;
  creadaAt: string;
  aplicadaAt: string | null;
};

export type ItemNormalization = {
  id: string;
  transactionId: string;
  legajo: string;
  cuit: string | null;
  razonSocial: string | null;
  fecha: string;
  base: number;
  alicuotaAnterior: number;
  alicuotaNueva: number;
  montoAnterior: number;
  montoNuevo: number;
  ajuste: number;
};

const RUN_COLUMNS =
  "id, registry_id, period, date_from, date_to, status, operations_count, clients_count, total_base, total_delta, created_at, applied_at";

type RunRow = {
  id: string;
  registry_id: string;
  period: string;
  date_from: string;
  date_to: string;
  status: string;
  operations_count: number;
  clients_count: number;
  total_base: number | string;
  total_delta: number | string;
  created_at: string;
  applied_at: string | null;
};

const toRun = (r: RunRow): RunNormalization => ({
  id: r.id,
  padronId: r.registry_id,
  periodo: r.period,
  desde: r.date_from,
  hasta: r.date_to,
  estado: STATUS_RUN[r.status] ?? "Descartada",
  operaciones: r.operations_count,
  clientes: r.clients_count,
  totalBase: num(r.total_base),
  totalAjuste: num(r.total_delta),
  creadaAt: r.created_at,
  aplicadaAt: r.applied_at,
});

export const QK_NORMALIZATION = ["tax_normalization_runs"] as const;

/** Recalcula con el padron lo ya retenido en el mes en curso. No cambia nada: deja una corrida en preview. */
export async function generatePreviewNormalization(registryId: string): Promise<RunNormalization> {
  const r = await rpc<{ run_id: string }>("tax_normalization_preview", {
    p_registry_id: registryId,
  });
  return getRun(r.run_id);
}

export async function getRun(id: string): Promise<RunNormalization> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from("tax_normalization_runs")
    .select(RUN_COLUMNS)
    .eq("id", id)
    .single();
  if (error) throw toAppError(error);
  return toRun(data as RunRow);
}

/** Corridas recientes (para el historial de normalizaciones). */
export async function listRuns(limit = 20): Promise<RunNormalization[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from("tax_normalization_runs")
    .select(RUN_COLUMNS)
    .neq("status", "discarded")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw toAppError(error);
  return ((data ?? []) as RunRow[]).map(toRun);
}

/** Items de la corrida, de a paginas de 1000 (limite de PostgREST). */
export async function listItemsRun(runId: string, maximo = 20000): Promise<ItemNormalization[]> {
  const sb = requireSupabase();
  const out: ItemNormalization[] = [];
  const page = 1000;
  for (let from = 0; from < maximo; from += page) {
    const { data, error } = await sb
      .from("tax_normalization_items")
      .select(
        "id, transaction_id, client_legajo, cuit, business_name, operation_date, taxable_base, old_rate, new_rate, old_amount, new_amount, delta",
      )
      .eq("run_id", runId)
      .order("cuit")
      .order("operation_date")
      .range(from, from + page - 1);
    if (error) throw toAppError(error);
    for (const r of data ?? [])
      out.push({
        id: r.id,
        transactionId: r.transaction_id,
        legajo: r.client_legajo,
        cuit: r.cuit,
        razonSocial: r.business_name,
        fecha: r.operation_date,
        base: num(r.taxable_base),
        alicuotaAnterior: num(r.old_rate),
        alicuotaNueva: num(r.new_rate),
        montoAnterior: num(r.old_amount),
        montoNuevo: num(r.new_amount),
        ajuste: num(r.delta),
      });
    if (!data || data.length < page) break;
  }
  return out;
}

export type ResultApply = {
  operaciones: number;
  totalAjuste: number;
  reportesRegenerados: number;
};

export async function applyNormalization(runId: string): Promise<ResultApply> {
  const r = await rpc<{
    operations: number;
    total_delta: number | string;
    filings_regenerated: number;
  }>("tax_normalization_apply", { p_run_id: runId });
  return {
    operaciones: r.operations,
    totalAjuste: num(r.total_delta),
    reportesRegenerados: r.filings_regenerated,
  };
}

export const descartarNormalization = (runId: string) =>
  rpc<void>("tax_normalization_discard", { p_run_id: runId });

// ============================================================================
// Presentaciones por tramo
// ============================================================================

export type FileFiling = "Movimientos" | "Sin archivo";

export type Filing = {
  id: string;
  impuestoId: string;
  impuestoCodigo: string;
  periodo: string;
  tramo: number;
  desde: string;
  hasta: string;
  vencimiento: string | null;
  archivo: FileFiling;
  version: number;
  vigente: boolean;
  registros: number;
  totalBase: number;
  totalRetenido: number;
  generadoAt: string;
  presentadoAt: string | null;
  pagadoAt: string | null;
  referenciaPago: string | null;
  acuseNumero: string | null;
  acusePath: string | null;
};

export type ItemFiling = {
  id: number;
  tipo: "Retención" | "Ajuste";
  transactionId: string;
  legajo: string;
  cuit: string;
  razonSocial: string | null;
  fecha: string;
  base: number;
  alicuota: number;
  monto: number;
};

const FILING_COLUMNS =
  "id, tax_id, period, segment, segment_from, segment_to, due_date, file_type, version, status, record_count, " +
  "total_base, total_amount, generated_at, filed_at, paid_at, payment_reference, receipt_number, receipt_path, taxes(code)";

type FilingRow = {
  id: string;
  tax_id: string;
  period: string;
  segment: number;
  segment_from: string;
  segment_to: string;
  due_date: string | null;
  file_type: "movements" | "none";
  version: number;
  status: "current" | "replaced";
  record_count: number;
  total_base: number | string;
  total_amount: number | string;
  generated_at: string;
  filed_at: string | null;
  paid_at: string | null;
  payment_reference: string | null;
  receipt_number: string | null;
  receipt_path: string | null;
  taxes: { code: string } | { code: string }[] | null;
};

const toFiling = (r: FilingRow): Filing => {
  const tax = Array.isArray(r.taxes) ? r.taxes[0] : r.taxes;
  return {
    id: r.id,
    impuestoId: r.tax_id,
    impuestoCodigo: tax?.code ?? "IIBB",
    periodo: r.period,
    tramo: r.segment,
    desde: r.segment_from,
    hasta: r.segment_to,
    vencimiento: r.due_date,
    archivo: r.file_type === "movements" ? "Movimientos" : "Sin archivo",
    version: r.version,
    vigente: r.status === "current",
    registros: r.record_count,
    totalBase: num(r.total_base),
    totalRetenido: num(r.total_amount),
    generadoAt: r.generated_at,
    presentadoAt: r.filed_at,
    pagadoAt: r.paid_at,
    referenciaPago: r.payment_reference,
    acuseNumero: r.receipt_number,
    acusePath: r.receipt_path,
  };
};

export const QK_FILINGS = ["tax_filings"] as const;

export async function listFilings(limit = 500): Promise<Filing[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from("tax_filings")
    .select(FILING_COLUMNS)
    .order("generated_at", { ascending: false })
    .limit(limit);
  if (error) throw toAppError(error);
  return ((data ?? []) as unknown as FilingRow[]).map(toFiling);
}

export async function getFiling(id: string): Promise<Filing> {
  const { data, error } = await requireSupabase()
    .from("tax_filings")
    .select(FILING_COLUMNS)
    .eq("id", id)
    .single();
  if (error) throw toAppError(error);
  return toFiling(data as unknown as FilingRow);
}

export type SircupaRow = {
  cuit: string;
  cvu: string;
  base: number;
  monto: number;
  movimientos: number;
  crc: string;
};

/** Filas del TXT: la consolidacion por CUIT y cuenta la hace la base. */
export async function listSircupaRows(filingId: string): Promise<SircupaRow[]> {
  const rows = await rpc<
    (Omit<SircupaRow, "base" | "monto"> & { base: number | string; monto: number | string })[]
  >("tax_filing_sircupa_rows", { p_filing_id: filingId });
  return rows.map((r) => ({ ...r, base: num(r.base), monto: num(r.monto) }));
}

export async function listItemsFiling(filingId: string, maximo = 50000): Promise<ItemFiling[]> {
  const sb = requireSupabase();
  const out: ItemFiling[] = [];
  const page = 1000;
  for (let from = 0; from < maximo; from += page) {
    const { data, error } = await sb
      .from("tax_filing_items")
      .select(
        "id, kind, transaction_id, client_legajo, cuit, business_name, operation_date, taxable_base, rate, amount",
      )
      .eq("filing_id", filingId)
      .order("operation_date")
      .order("id")
      .range(from, from + page - 1);
    if (error) throw toAppError(error);
    for (const r of data ?? [])
      out.push({
        id: r.id,
        tipo: r.kind === "adjustment" ? "Ajuste" : "Retención",
        transactionId: r.transaction_id,
        legajo: r.client_legajo,
        cuit: r.cuit,
        razonSocial: r.business_name,
        fecha: r.operation_date,
        base: num(r.taxable_base),
        alicuota: num(r.rate),
        monto: num(r.amount),
      });
    if (!data || data.length < page) break;
  }
  return out;
}

/** Genera (o devuelve, si no cambio) la version del tramo. */
export const generateFiling = (period: string, tier: number) =>
  rpc<string>("tax_filing_generate", { p_period: period, p_segment: tier });

/** Presentado, con el acuse (numero y archivo ya subido) si se tiene. */
export const markFiled = (id: string, filed: boolean, acuse?: { numero?: string; path?: string }) =>
  rpc<void>("tax_filing_set_filed", {
    p_filing_id: id,
    p_filed: filed,
    p_receipt_number: acuse?.numero ?? null,
    p_receipt_path: acuse?.path ?? null,
  });

export const markPaid = (id: string, paid: boolean, referencia?: string) =>
  rpc<void>("tax_filing_set_paid", {
    p_filing_id: id,
    p_paid: paid,
    p_reference: referencia?.trim() || null,
  });

// ============================================================================
// Acuse, tramos, vista previa y registro de descargas (20261106250000)
// ============================================================================

const RECEIPTS_BUCKET = "tax-filing-receipts";

/** Sube el archivo del acuse y devuelve su ruta en el bucket. */
export async function uploadReceipt(filing: Filing, file: File): Promise<string> {
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "pdf";
  const path = `${filing.periodo}/tramo-${filing.tramo}-v${filing.version}-${Date.now()}.${ext}`;
  const { error } = await requireSupabase()
    .storage.from(RECEIPTS_BUCKET)
    .upload(path, file, { contentType: file.type || undefined });
  if (error) throw toAppError(error);
  return path;
}

export async function receiptUrl(path: string): Promise<string> {
  const { data, error } = await requireSupabase()
    .storage.from(RECEIPTS_BUCKET)
    .createSignedUrl(path, 300);
  if (error) throw toAppError(error);
  return data.signedUrl;
}

export type Segment = {
  periodo: string;
  tramo: number;
  desde: string;
  hasta: string;
  vencimiento: string;
  cerrado: boolean;
  filingId: string | null;
  version: number | null;
  sinArchivo: boolean;
  registros: number;
  totalBase: number;
  totalRetenido: number;
  generadoAt: string | null;
  presentadoAt: string | null;
  pagadoAt: string | null;
  acuseNumero: string | null;
  versiones: number;
  /** Hubo retenciones en el tramo (sin ellas no hay nada que presentar). */
  conRetenciones: boolean;
};

export const QK_SEGMENTS = ["tax_filing_segments"] as const;

export async function listSegments(months = 6): Promise<Segment[]> {
  const rows = await rpc<
    {
      period: string;
      segment: number;
      date_from: string;
      date_to: string;
      due_date: string;
      closed: boolean;
      filing_id: string | null;
      version: number | null;
      file_type: string | null;
      record_count: number | null;
      total_base: number | string | null;
      total_amount: number | string | null;
      generated_at: string | null;
      filed_at: string | null;
      paid_at: string | null;
      receipt_number: string | null;
      versions: number;
      has_withholdings: boolean;
    }[]
  >("tax_filing_segments", { p_months: months });
  return rows.map((r) => ({
    periodo: r.period,
    tramo: r.segment,
    desde: r.date_from,
    hasta: r.date_to,
    vencimiento: r.due_date,
    cerrado: r.closed,
    filingId: r.filing_id,
    version: r.version,
    sinArchivo: r.file_type === "none",
    registros: r.record_count ?? 0,
    totalBase: num(r.total_base),
    totalRetenido: num(r.total_amount),
    generadoAt: r.generated_at,
    presentadoAt: r.filed_at,
    pagadoAt: r.paid_at,
    acuseNumero: r.receipt_number,
    versiones: r.versions,
    conRetenciones: r.has_withholdings,
  }));
}

export type SegmentPreview = {
  desde: string;
  hasta: string;
  vencimiento: string;
  cerrado: boolean;
  totalBase: number;
  totalRetenido: number;
  contribuyentes: number;
  movimientos: number;
  filas: number;
  sinCuit: number;
  sinCvu: number;
  sinCrc: number;
  padronCargado: boolean;
};

export async function previewSegment(period: string, tier: number): Promise<SegmentPreview> {
  const r = await rpc<{
    date_from: string;
    date_to: string;
    due_date: string;
    closed: boolean;
    total_base: number | string;
    total_amount: number | string;
    taxpayers: number;
    movements: number;
    rows: number;
    missing_cuit: number;
    missing_cvu: number;
    missing_crc: number;
    registry_loaded: boolean;
  }>("tax_filing_preview", { p_period: period, p_segment: tier });
  return {
    desde: r.date_from,
    hasta: r.date_to,
    vencimiento: r.due_date,
    cerrado: r.closed,
    totalBase: num(r.total_base),
    totalRetenido: num(r.total_amount),
    contribuyentes: r.taxpayers,
    movimientos: num(r.movements),
    filas: r.rows,
    sinCuit: r.missing_cuit,
    sinCvu: r.missing_cvu,
    sinCrc: r.missing_crc,
    padronCargado: r.registry_loaded,
  };
}

export type ExportKind = "zip" | "txt" | "csv";

export const logExport = (filingId: string, kind: ExportKind) =>
  rpc<void>("tax_filing_log_export", { p_filing_id: filingId, p_kind: kind });

export type FilingExport = {
  id: string;
  filingId: string;
  archivo: ExportKind;
  fecha: string;
  usuario: string | null;
  periodo: string;
  tramo: number;
  version: number;
  vigente: boolean;
  registros: number;
  totalRetenido: number;
};

export const QK_EXPORTS = ["tax_filing_exports"] as const;

export async function listExports(limit = 200): Promise<FilingExport[]> {
  const rows = await rpc<
    {
      id: string;
      filing_id: string;
      kind: ExportKind;
      exported_at: string;
      exported_by: string | null;
      period: string;
      segment: number;
      version: number;
      status: string;
      record_count: number;
      total_amount: number | string;
    }[]
  >("tax_filing_exports_list", { p_limit: limit });
  return rows.map((r) => ({
    id: r.id,
    filingId: r.filing_id,
    archivo: r.kind,
    fecha: r.exported_at,
    usuario: r.exported_by,
    periodo: r.period,
    tramo: r.segment,
    version: r.version,
    vigente: r.status === "current",
    registros: r.record_count,
    totalRetenido: num(r.total_amount),
  }));
}

// ---------------------------------------------------------------------------
// Configuracion de tramos (migracion 20261120110000)
// ---------------------------------------------------------------------------

export const QK_SEGMENT_CONFIGS = ["iibb_segment_configs"] as const;

type SegmentConfigRow = {
  id: string;
  valid_from: string;
  ends: number[];
  due_business_days: number;
  note: string | null;
  created_at: string;
  created_by: string | null;
  editable: boolean;
};

export async function listSegmentConfigs(): Promise<SegmentConfig[]> {
  const { data, error } = await requireSupabase().rpc("iibb_segment_configs_list");
  if (error) throw toAppError(error);
  return ((data ?? []) as SegmentConfigRow[]).map((r) => ({
    id: r.id,
    validFrom: r.valid_from,
    ends: (r.ends ?? []).map(Number),
    dueBusinessDays: Number(r.due_business_days),
    note: r.note,
    createdAt: r.created_at,
    createdBy: r.created_by,
    editable: r.editable,
  }));
}

export async function saveSegmentConfig(input: {
  validFrom: string;
  ends: number[];
  dueBusinessDays: number;
  note?: string;
}) {
  const { error } = await requireSupabase().rpc("iibb_segment_config_save", {
    p_valid_from: input.validFrom,
    p_ends: input.ends,
    p_due_business_days: input.dueBusinessDays,
    p_note: input.note ?? null,
  });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Conciliacion del tramo (migracion 20261120120000): solo lectura
// ---------------------------------------------------------------------------

export type Reconciliation = {
  period: string;
  segment: number;
  date_from: string;
  date_to: string;
  system: { records: number; base: number; amount: number };
  filing: {
    id: string;
    version: number;
    records: number;
    base: number;
    amount: number;
    items_records: number;
    items_amount: number;
    generated_at: string;
    up_to_date: boolean;
    filed_at: string | null;
    paid_at: string | null;
    receipt_number: string | null;
    has_receipt: boolean;
  } | null;
  txt: {
    lines: number;
    amount: number;
    missing_cuit: number;
    missing_cvu: number;
    missing_crc: number;
  } | null;
  rates: { checked: number; without_registry: number; different: number };
  registry_loaded: boolean;
};

/** Bajo QK_FILINGS: se refresca sola al generar, presentar o pagar. */
export const qkReconcile = (period: string, segment: number) =>
  [...QK_FILINGS, "reconcile", period, segment] as const;

export async function reconcileSegment(period: string, segment: number): Promise<Reconciliation> {
  const { data, error } = await requireSupabase().rpc("tax_filing_reconcile", {
    p_period: period,
    p_segment: segment,
  });
  if (error) throw toAppError(error);
  return data as Reconciliation;
}
