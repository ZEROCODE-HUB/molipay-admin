import { callRpc } from "@/infrastructure/supabase/rpc";

/*
 * Impuestos de los contracargos (migracion 20261211150000): el contracargo sale
 * de la cuenta del comercio como una transferencia y paga los mismos impuestos
 * (debitos y creditos, IIBB, IVA segun lo asignado al cliente).
 */

export type ChargebackTaxState = "cobrado" | "devuelto" | "estimado" | "sin_impuestos";

export type ChargebackTaxLine = {
  code: string;
  name: string;
  calculationType: string;
  rate: number;
  base: number;
  amount: number;
};

export type ChargebackTaxes = {
  state: ChargebackTaxState;
  base: number;
  total: number;
  lines: ChargebackTaxLine[];
};

export type BatchChargeback = {
  id: string;
  date: string;
  amount: number;
  status: string;
  sale: string | null;
  taxes: ChargebackTaxes;
};

type Raw = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0) || 0;
const list = (v: unknown) => (Array.isArray(v) ? (v as Raw[]) : []);
const STATES: ChargebackTaxState[] = ["cobrado", "devuelto", "estimado", "sin_impuestos"];

function toTaxes(r: Raw | null | undefined): ChargebackTaxes {
  const state = STATES.includes(r?.estado as ChargebackTaxState)
    ? (r!.estado as ChargebackTaxState)
    : "sin_impuestos";
  return {
    state,
    base: num(r?.base),
    total: num(r?.total),
    lines: list(r?.lineas).map((l) => ({
      code: String(l.codigo ?? ""),
      name: String(l.nombre ?? l.codigo ?? "Impuesto"),
      calculationType: String(l.tipo_calculo ?? ""),
      rate: num(l.alicuota),
      base: num(l.base),
      amount: num(l.monto),
    })),
  };
}

export const QK_CHARGEBACK_TAXES = ["contracargos", "impuestos"] as const;

export async function getChargebackTaxes(chargebackId: string, { signal }: { signal?: AbortSignal } = {}) {
  const r = await callRpc<Raw | null>(
    "contracargo_impuestos",
    { p_contracargo_id: chargebackId },
    { signal, context: { feature: "payment-links", operation: "chargeback-taxes" } },
  );
  return toTaxes(r);
}

export async function listBatchChargebacks(
  batchId: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<BatchChargeback[]> {
  const r = await callRpc<Raw[] | null>(
    "lote_contracargos_impuestos",
    { p_lote_id: batchId },
    { signal, context: { feature: "payment-links", operation: "batch-chargeback-taxes" } },
  );
  return list(r).map((c) => ({
    id: String(c.id),
    date: String(c.fecha ?? ""),
    amount: num(c.importe),
    status: String(c.estado ?? ""),
    sale: c.venta ? String(c.venta) : null,
    taxes: toTaxes(c.impuestos as Raw),
  }));
}
