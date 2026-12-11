import { requireSupabase } from "@/infrastructure/supabase/client";
import { toAppError } from "@/infrastructure/supabase/errors";

/*
 * Archivo de liquidacion de Payway de prueba, para la demo del importador
 * (Liquidaciones → Subir CSV de Payway) y de Conciliaciones BLP.
 *
 * Sale de las ventas reales con tarjeta que todavia no tienen lote de
 * acreditacion (lotes_venta), agrupadas como las manda Payway: un renglon por
 * fecha + marca + establecimiento (el numero de sitio del comercio). El bruto
 * es el real; el costo de servicio y los impuestos de Payway son ESTIMADOS
 * (los define Payway al liquidar), y el neto = bruto + costo + impuestos.
 */

/** Estimacion del arancel de Payway para la prueba (lo real lo informa Payway). */
const COSTO_PCT = 0.015;
const IVA_COSTO_PCT = 0.21;

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Formato de Payway: "1234.56", negativos con signo. */
const amt = (n: number) => r2(n).toFixed(2);
const dmy = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

type SaleBatch = { comercio_id: string; bandera: string; fecha: string; importe_bruto: number };

export async function buildSampleSettlement() {
  const sb = requireSupabase();
  const since = new Date();
  since.setDate(since.getDate() - 60);
  const sinceIso = since.toISOString().slice(0, 10);

  const { data: sales, error } = await sb
    .from("lotes_venta")
    .select("comercio_id, bandera, fecha, importe_bruto")
    .gte("fecha", sinceIso)
    .order("fecha", { ascending: true });
  if (error) throw toAppError(error);
  const rows = (sales ?? []) as SaleBatch[];
  if (rows.length === 0) {
    return null;
  }

  const ids = [...new Set(rows.map((r) => r.comercio_id))];
  const [{ data: merchants, error: e1 }, { data: credited, error: e2 }] = await Promise.all([
    sb.from("comercios").select("id, site_id").in("id", ids),
    sb.from("lotes_acreditacion").select("comercio_id, fecha, bandera").in("comercio_id", ids),
  ]);
  if (e1) throw toAppError(e1);
  if (e2) throw toAppError(e2);
  const site = new Map(
    ((merchants ?? []) as { id: string; site_id: string | null }[]).map((m) => [m.id, m.site_id]),
  );
  const norm = (s: string | null) => (s ?? "").trim().toUpperCase();
  const done = new Set(
    ((credited ?? []) as { comercio_id: string; fecha: string; bandera: string | null }[]).map(
      (l) => `${l.comercio_id}|${String(l.fecha).slice(0, 10)}|${norm(l.bandera)}`,
    ),
  );

  // Solo lo que todavia no se liquido; si ya esta todo liquidado, se usan
  // igual las ventas (la importacion las va a marcar como posible duplicado).
  let pending = rows.filter((r) => !done.has(`${r.comercio_id}|${r.fecha}|${norm(r.bandera)}`));
  const allLiquidated = pending.length === 0;
  if (allLiquidated) pending = rows;

  const groups = new Map<string, { fecha: string; marca: string; est: string; bruto: number }>();
  let withoutSite = 0;
  for (const r of pending) {
    const est = (site.get(r.comercio_id) ?? "").trim();
    if (!est) {
      withoutSite++;
      continue;
    }
    const marca = norm(r.bandera).normalize("NFD").replace(/[̀-ͯ]/g, "");
    const key = `${r.fecha}|${marca}|${est}`;
    const g = groups.get(key) ?? { fecha: r.fecha, marca, est, bruto: 0 };
    g.bruto += Number(r.importe_bruto ?? 0);
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (list.length === 0) return null;

  const lines = list.map((g) => {
    const costo = -r2(g.bruto * COSTO_PCT);
    const impuestos = -r2(Math.abs(costo) * IVA_COSTO_PCT);
    const neto = r2(g.bruto + costo + impuestos);
    return [dmy(g.fecha), g.marca, g.est, amt(g.bruto), amt(costo), amt(impuestos), amt(neto)].join(
      ";",
    );
  });
  const desde = list[0].fecha;
  const hasta = list[list.length - 1].fecha;
  const content = [
    `Detalle de Liquidaciones de Payway Desde: ${dmy(desde)} Hasta: ${dmy(hasta)}`,
    "FECHA;MARCA;ESTABLECIMIENTO;TOTAL_BRUTO;COSTO_DE_SERVICIO;IMPUESTOS;TOTAL_NETO",
    ...lines,
  ].join("\r\n");

  return {
    filename: `liquidacion_payway_prueba_${hasta.replace(/-/g, "")}.csv`,
    content,
    renglones: list.length,
    sinEstablecimiento: withoutSite,
    yaLiquidadas: allLiquidated,
  };
}
