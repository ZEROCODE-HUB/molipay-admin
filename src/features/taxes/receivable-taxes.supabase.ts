import { toAppError } from "@/infrastructure/supabase/errors";
import { requireSupabase } from "@/infrastructure/supabase/client";

/** Impuesto retenido o a retener: de un lote del archivo de Payway o de una transferencia. */
export type ReceivableTax = {
  id: string;
  origen: "lote" | "transferencia";
  legajo: string;
  comercio: string | null;
  usuario: string | null;
  referencia: string | null;
  bandera: string | null;
  impuesto: string;
  alicuota: number | null;
  base: number | null;
  monto: number;
  /** pendiente: lote sin acreditar (se retiene al acreditar). cobrado: ya retenido. */
  estado: "pendiente" | "cobrado";
  fecha: string;
  fechaCobro: string | null;
};

type Row = Omit<ReceivableTax, "fechaCobro" | "monto" | "alicuota" | "base"> & {
  fecha_cobro: string | null;
  monto: number | string;
  alicuota: number | string | null;
  base: number | string | null;
};

const num = (v: number | string | null) => (v == null ? null : Number(v));

export async function listReceivableTaxes(desde: string): Promise<ReceivableTax[]> {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc("impuestos_por_cobrar", { p_desde: desde });
  if (error) throw toAppError(error);
  return ((data ?? []) as Row[]).map((r) => ({
    ...r,
    monto: Number(r.monto),
    alicuota: num(r.alicuota),
    base: num(r.base),
    fechaCobro: r.fecha_cobro,
  }));
}
