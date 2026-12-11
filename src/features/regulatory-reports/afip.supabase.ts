import { callRpc } from "@/infrastructure/supabase/rpc";

/*
 * F.8125 / F.8126 (RG 4614). La base arma el .txt oficial y el detalle de
 * control; aca solo se llama a las RPC (permisos reports.read / reports.generate).
 */

export type AfipForm = "8125" | "8126";

export type AfipFiling = {
  id: string;
  secuencia: number;
  estado: "generada" | "presentada";
  nombre: string;
  registros: number;
  totales: Record<string, number>;
  generadoAt: string;
  presentadoAt: string | null;
  acuse: string | null;
};

export type AfipPeriod = {
  /** AAAA-MM-01 */
  periodo: string;
  f8125: AfipFiling | null;
  f8126: AfipFiling | null;
};

export type AfipPreview = {
  totales: Record<string, number>;
  filas: Record<string, string | number>[];
  totalFilas: number;
};

export type AfipParams = {
  umbralMovimientos: string;
  umbralSaldo: string;
  denominacion: string;
  cuit: string;
};

type Opts = { signal?: AbortSignal };
const context = (operation: string) => ({ context: { feature: "afip", operation } });

type FilingRow = {
  id: string;
  secuencia: number;
  estado: AfipFiling["estado"];
  nombre: string;
  registros: number;
  totales: Record<string, number>;
  generado_at: string;
  presentado_at: string | null;
  acuse: string | null;
} | null;

const toFiling = (r: FilingRow): AfipFiling | null =>
  r
    ? {
        id: r.id,
        secuencia: Number(r.secuencia),
        estado: r.estado,
        nombre: r.nombre,
        registros: Number(r.registros),
        totales: r.totales ?? {},
        generadoAt: r.generado_at,
        presentadoAt: r.presentado_at,
        acuse: r.acuse,
      }
    : null;

export async function listAfipPeriods({ signal }: Opts = {}): Promise<AfipPeriod[]> {
  const rows = await callRpc<{ periodo: string; f8125: FilingRow; f8126: FilingRow }[]>(
    "afip_periodos",
    {},
    { signal, ...context("listAfipPeriods") },
  );
  return (rows ?? []).map((r) => ({
    periodo: r.periodo,
    f8125: toFiling(r.f8125),
    f8126: toFiling(r.f8126),
  }));
}

export async function previewAfip(form: AfipForm, period: string): Promise<AfipPreview> {
  const r = await callRpc<{
    totales: Record<string, number>;
    filas: AfipPreview["filas"];
    total_filas: number;
  }>("afip_vista_previa", { p_formulario: form, p_periodo: period }, context("previewAfip"));
  return { totales: r.totales ?? {}, filas: r.filas ?? [], totalFilas: Number(r.total_filas ?? 0) };
}

export const generateAfip = (form: AfipForm, period: string, reason?: string) =>
  callRpc<string>(
    "afip_generar",
    { p_formulario: form, p_periodo: period, p_motivo: reason?.trim() || null },
    context("generateAfip"),
  );

export const markAfipFiled = (id: string, receipt: string, notes?: string) =>
  callRpc<void>(
    "afip_marcar_presentado",
    { p_id: id, p_acuse: receipt.trim(), p_notas: notes?.trim() || null },
    context("markAfipFiled"),
  );

export async function getAfipFile(id: string) {
  const r = await callRpc<{
    nombre: string;
    contenido: string;
    detalle: Record<string, string | number>[];
  }>("afip_archivo", { p_id: id }, context("getAfipFile"));
  return { nombre: r.nombre, contenido: r.contenido, detalle: r.detalle ?? [] };
}

export async function getAfipParams({ signal }: Opts = {}): Promise<AfipParams> {
  const r = await callRpc<{
    umbral_movimientos: string;
    umbral_saldo: string;
    denominacion: string;
    cuit: string;
  }>("afip_parametros", {}, { signal, ...context("getAfipParams") });
  return {
    umbralMovimientos: r.umbral_movimientos ?? "",
    umbralSaldo: r.umbral_saldo ?? "",
    denominacion: r.denominacion ?? "",
    cuit: r.cuit ?? "",
  };
}

export const saveAfipParams = (p: AfipParams) =>
  callRpc<void>(
    "afip_guardar_parametros",
    {
      p_umbral_movimientos: Number(p.umbralMovimientos.replace(/\D/g, "")),
      p_umbral_saldo: Number(p.umbralSaldo.replace(/\D/g, "")),
      p_denominacion: p.denominacion,
    },
    context("saveAfipParams"),
  );
