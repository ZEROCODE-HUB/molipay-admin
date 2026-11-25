import { toAppError } from "@/infrastructure/supabase/errors";
import { requireSupabase } from "@/infrastructure/supabase/client";

/**
 * Debitos y Creditos: reportes por tramo, archivo mensual para ARCA y conciliacion
 * (migracion 20261124120000). generada -> presentada -> pagada. Los montos los calcula la base.
 */

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type DycStatus = "generada" | "presentada" | "pagada";
/** 416 = ingresos (creditos), 417 = egresos (debitos). */
export type DycRegime = "416" | "417";

type Totals = {
  records: number;
  base: number;
  amount: number;
  in_records: number;
  in_base: number;
  in_amount: number;
  out_records: number;
  out_base: number;
  out_amount: number;
};

export type DycFiling = Totals & {
  id: string;
  period: string;
  segment: number;
  date_from: string;
  date_to: string;
  due_date: string | null;
  status: DycStatus;
  customers: number;
  current_amount: number;
  current_records: number;
  up_to_date: boolean;
  generated_at: string;
  filed_at: string | null;
  filing_reference: string | null;
  paid_at: string | null;
  payment_reference: string | null;
  note: string | null;
};

export type DycSegment = Totals & {
  period: string;
  segment: number;
  date_from: string;
  date_to: string;
  due_date: string;
  closed: boolean;
  filing: DycFiling | null;
};

/** Una linea del TXT: regimen, CUIT y CVU. */
export type DycRow = {
  regime: DycRegime;
  cuit: string;
  cvu: string;
  base: number;
  monto: number;
  movimientos: number;
};

export type DycMonthRows = {
  segments: number;
  generated: number;
  closed: boolean;
  rows: DycRow[];
};

/** Un renglon por retencion (CSV de detalle). */
export type DycItem = {
  regime: DycRegime;
  legajo: string;
  cuit: string | null;
  cvu: string | null;
  fecha: string;
  id_txn: string;
  base: number;
  alicuota: number;
  monto: number;
};

export type DycReconcileCell = {
  in_base: number;
  out_base: number;
  records: number;
  in_expected: number;
  out_expected: number;
  expected: number;
  collected: number;
};

export type DycReconcile = {
  period: string;
  rate_in: number;
  rate_out: number;
  segments: { segment: number; date_from: string; date_to: string }[];
  customers: {
    legajo: string;
    nombre: string | null;
    cuit: string | null;
    segments: Record<string, DycReconcileCell>;
  }[];
};

export type DycExportKind = "txt" | "zip" | "csv" | "monthly" | "adjustments";

export const QK_DYC = ["dyc-filings"] as const;
export const qkDycList = () => [...QK_DYC, "list"] as const;
export const qkDycSegments = (period: string) => [...QK_DYC, "segments", period] as const;
export const qkDycReconcile = (period: string) => [...QK_DYC, "reconcile", period] as const;

export const listDycFilings = (period?: string) =>
  rpc<DycFiling[]>("dyc_filings_list", { p_period: period ?? null });
export const listDycSegments = (period: string) =>
  rpc<DycSegment[]>("dyc_month_segments", { p_period: period });
export const getDycReconcile = (period: string) =>
  rpc<DycReconcile>("dyc_reconcile", { p_period: period });
export const getDycMonthRows = (period: string) =>
  rpc<DycMonthRows>("dyc_month_rows", { p_period: period });
export const listDycItems = (id: string) => rpc<DycItem[]>("dyc_filing_items_list", { p_id: id });
export const logDycExport = (kind: DycExportKind, target: { filingId?: string; period?: string }) =>
  rpc<void>("dyc_log_export", {
    p_kind: kind,
    p_filing_id: target.filingId ?? null,
    p_period: target.period ?? null,
  });

export const generateDycFiling = (period: string, segment: number) =>
  rpc<string>("dyc_filing_generate", { p_period: period, p_segment: segment });

export const setDycFiled = (id: string, filed: boolean, reference?: string, dueDate?: string) =>
  rpc<void>("dyc_filing_set_filed", {
    p_id: id,
    p_filed: filed,
    p_reference: reference || null,
    p_due_date: dueDate || null,
  });

export const setDycPaid = (id: string, paid: boolean, reference?: string) =>
  rpc<void>("dyc_filing_set_paid", { p_id: id, p_paid: paid, p_reference: reference || null });
