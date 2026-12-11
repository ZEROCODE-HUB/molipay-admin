import { callRpc } from "@/infrastructure/supabase/rpc";
import { requireSupabase } from "@/infrastructure/supabase/client";
import { toAppError } from "@/infrastructure/supabase/errors";
import { formatMoney } from "@/shared/lib/format";
import type {
  Actividad,
  BlpFile,
  BlpLine,
  Fee,
  Movimiento,
  Tax,
  UnidadNegocio,
} from "./reports.types";

/*
 * Tarjetas de Reportes (Comisiones, Unidad de negocio, Movimientos, Actividad,
 * BLP, Impuestos). Todo por RPC de solo lectura: la base valida reports.read.
 */

type Opts = { signal?: AbortSignal };
const context = (operation: string) => ({ context: { feature: "regulatory-reports", operation } });
const num = (v: unknown) => Number(v ?? 0) || 0;
const pad = (n: number) => String(n).padStart(2, "0");

/** ISO -> { dia: "AAAA-MM-DD", hora: "HH:MM" } en hora local. */
function splitDateTime(iso: string) {
  const d = new Date(iso);
  return {
    dia: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

type FeeRow = {
  periodo: string;
  tipo: string;
  cantidad: number;
  monto: number;
  comision: number;
  iva: number;
  en_curso: boolean;
};

export async function listFees(months: number, { signal }: Opts = {}): Promise<Fee[]> {
  const rows = await callRpc<FeeRow[]>(
    "reporte_comisiones",
    { p_meses: months },
    { signal, ...context("listFees") },
  );
  return (rows ?? []).map((r) => ({
    // El periodo se muestra como el primer dia del mes (01/MM/AAAA).
    periodo: `01/${r.periodo.slice(5, 7)}/${r.periodo.slice(0, 4)}`,
    tipo: r.tipo,
    cantidad: num(r.cantidad),
    monto: num(r.monto),
    comision: num(r.comision),
    iva: num(r.iva),
    enCurso: !!r.en_curso,
  }));
}

type UnidadRow = {
  unidad: string;
  operaciones: number;
  volumen: number;
  genera_molipay: number;
  payway: number;
  neto: number;
  impuestos: number;
};

export async function listBusinessUnits(
  period: string,
  { signal }: Opts = {},
): Promise<UnidadNegocio[]> {
  const rows = await callRpc<UnidadRow[]>(
    "reporte_unidad_negocio",
    { p_period: period },
    { signal, ...context("listBusinessUnits") },
  );
  return (rows ?? []).map((r) => ({
    unidad: r.unidad,
    operaciones: num(r.operaciones),
    volumen: num(r.volumen),
    generaMoliPay: num(r.genera_molipay),
    payWay: num(r.payway),
    neto: num(r.neto),
    impuestos: num(r.impuestos),
  }));
}

type MovRow = {
  id: string;
  coelsa_id: string | null;
  legajo: string;
  email: string | null;
  cvu: string | null;
  fecha: string;
  tipo: string;
  monto: number;
  cvu_contraparte: string | null;
  cuit_contraparte: string | null;
  nombre_contraparte: string | null;
  cliente_nombre: string | null;
  cliente_cuit: string | null;
  estado: string | null;
  canal: string | null;
  tipo_operacion: string | null;
  /** Dia operativo argentino (el mismo que usan los demas reportes). */
  dia: string | null;
  completada: boolean | null;
};

export async function listMovementsByCuit(
  cuit: string,
  { signal }: Opts = {},
): Promise<Movimiento[]> {
  const rows = await callRpc<MovRow[]>(
    "reporte_movimientos_cuit",
    { p_cuit: cuit },
    { signal, ...context("listMovementsByCuit") },
  );
  return (rows ?? []).map((r) => ({
    id: r.id,
    coelsaId: r.coelsa_id ?? "—",
    legajo: r.legajo,
    email: r.email ?? "—",
    cvu: r.cvu ?? "—",
    ...splitDateTime(r.fecha),
    // Dia argentino de la base: con el dia del navegador una operacion de las
    // 22 h podia caer en otra fecha que en los reportes.
    ...(r.dia ? { dia: String(r.dia).slice(0, 10) } : {}),
    tipo: r.tipo,
    monto: formatMoney(num(r.monto)),
    montoNum: num(r.monto),
    completada: r.completada !== false,
    cvuRemitente: r.cvu_contraparte ?? "",
    cuitRemitente: r.cuit_contraparte ?? "",
    nombreRemitente: r.nombre_contraparte ?? "",
    clienteNombre: r.cliente_nombre ?? "",
    clienteCuit: r.cliente_cuit ?? "",
    estado: r.estado ?? "",
    canal: r.canal ?? "",
    tipoOperacion: r.tipo_operacion ?? "",
  }));
}

type ActRow = {
  campo: string | null;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  fecha: string;
  usuario: string | null;
};

export async function listActivity(
  legajo: string,
  from: string,
  to: string,
  { signal }: Opts = {},
): Promise<Actividad[]> {
  const rows = await callRpc<ActRow[]>(
    "reporte_actividad",
    { p_legajo: legajo, p_desde: from || null, p_hasta: to || null },
    { signal, ...context("listActivity") },
  );
  return (rows ?? []).map((r) => {
    const { dia, hora } = splitDateTime(r.fecha);
    return {
      campo: r.campo ?? "—",
      valorAnterior: r.valor_anterior ?? "—",
      valorNuevo: r.valor_nuevo ?? "—",
      fecha: `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`,
      hora,
      usuario: r.usuario ?? "—",
    };
  });
}

type BlpRow = {
  id: string;
  archivo: string;
  fecha: string;
  desde: string | null;
  hasta: string | null;
  estado: BlpFile["estado"];
  renglones: number;
  bruto: number;
  costo_servicio: number;
  impuestos: number;
  neto: number;
  comision_molipay: number;
  comision_cierre: number;
  neto_final: number;
  excepciones: number;
};

export async function listBlpFiles({ signal }: Opts = {}): Promise<BlpFile[]> {
  const rows = await callRpc<BlpRow[]>("reporte_blp", {}, { signal, ...context("listBlpFiles") });
  return (rows ?? []).map((r) => ({
    id: r.id,
    archivo: r.archivo,
    fecha: splitDateTime(r.fecha).dia,
    desde: r.desde,
    hasta: r.hasta,
    estado: r.estado,
    renglones: num(r.renglones),
    bruto: num(r.bruto),
    costoServicio: num(r.costo_servicio),
    impuestos: num(r.impuestos),
    neto: num(r.neto),
    comisionMolipay: num(r.comision_molipay),
    comisionCierre: num(r.comision_cierre),
    netoFinal: num(r.neto_final),
    excepciones: num(r.excepciones),
  }));
}

type BlpLineRow = {
  nro: number;
  fecha: string;
  marca: string;
  establecimiento: string;
  total_bruto: number;
  costo_servicio: number;
  impuestos: number;
  total_neto: number;
  comision_molipay: number | null;
  comision_cierre: number | null;
  neto_final: number | null;
  estado: string;
  motivo: string | null;
};

export async function listBlpLines(importId: string): Promise<BlpLine[]> {
  const rows = await callRpc<BlpLineRow[]>(
    "reporte_blp_renglones",
    { p_importacion_id: importId },
    context("listBlpLines"),
  );
  return (rows ?? []).map((r) => ({
    Renglón: r.nro,
    Fecha: r.fecha,
    Marca: r.marca,
    Establecimiento: r.establecimiento,
    "Total bruto": num(r.total_bruto),
    "Costo de servicio": num(r.costo_servicio),
    Impuestos: num(r.impuestos),
    "Total neto": num(r.total_neto),
    "Comisión MoliPay": num(r.comision_molipay),
    "Comisión cierre de lote": num(r.comision_cierre),
    "Neto final": num(r.neto_final),
    Estado: r.estado,
    Motivo: r.motivo ?? "",
  }));
}

type FilingRow = {
  id: string;
  impuesto: string;
  periodo: string;
  tramo: number;
  desde: string;
  hasta: string;
  creado: string;
  presentado: string | null;
  pagado: string | null;
  registros: number;
  base: number;
  monto: number;
};

export async function listTaxFilings({ signal }: Opts = {}): Promise<Tax[]> {
  const rows = await callRpc<FilingRow[]>(
    "reporte_presentaciones_impuestos",
    {},
    { signal, ...context("listTaxFilings") },
  );
  return (rows ?? []).map((r) => ({
    id: r.id,
    reporte: r.impuesto,
    periodo: r.periodo,
    tramo: `Tramo ${r.tramo}`,
    creado: splitDateTime(r.creado).dia,
    presentado: r.presentado ? "Sí" : "No",
    pagado: r.pagado ? "Sí" : "No",
    totalRegistros: num(r.registros),
    totalMovimientos: num(r.registros),
    totalMonto: formatMoney(num(r.base)),
    totalRetenciones: formatMoney(num(r.monto)),
  }));
}

export type Option = { value: string; label: string };

/** Legajos para el buscador de Actividad: operadores de backoffice y clientes. */
export async function listLegajoOptions(): Promise<Option[]> {
  const sb = requireSupabase();
  const [staff, clients] = await Promise.all([
    sb.from("backoffice_users").select("staff_code, full_name, email").order("staff_code"),
    sb.from("clientes").select("legajo, nombre").order("nombre").limit(2000),
  ]);
  if (staff.error) throw toAppError(staff.error);
  if (clients.error) throw toAppError(clients.error);
  type Staff = { staff_code: string; full_name: string | null; email: string | null };
  return [
    ...((staff.data ?? []) as Staff[])
      .filter((u) => u.staff_code)
      .map((u) => ({
        value: u.staff_code,
        label: `Operador · ${u.full_name || u.email || u.staff_code}`,
      })),
    ...((clients.data ?? []) as { legajo: string; nombre: string }[]).map((c) => ({
      value: c.legajo,
      label: `Cliente · ${c.nombre}`,
    })),
  ];
}

/** CUITs para el buscador de Movimientos: clientes y contrapartes conocidas. */
export async function listCuitOptions(): Promise<Option[]> {
  const sb = requireSupabase();
  const [clients, counter] = await Promise.all([
    sb.from("clientes").select("cuit, nombre").order("nombre").limit(2000),
    sb
      .from("transactions")
      .select("destinatario_cuit, destinatario_nombre")
      .not("destinatario_cuit", "is", null)
      .limit(2000),
  ]);
  if (clients.error) throw toAppError(clients.error);
  const seen = new Map<string, string>();
  for (const c of (clients.data ?? []) as { cuit: string; nombre: string }[]) {
    if (c.cuit) seen.set(c.cuit, `Cliente · ${c.nombre}`);
  }
  // Las contrapartes son opcionales: si la consulta falla, quedan solo los clientes.
  type Counter = { destinatario_cuit: string | null; destinatario_nombre: string | null };
  for (const t of (counter.data ?? []) as Counter[]) {
    if (t.destinatario_cuit && !seen.has(t.destinatario_cuit)) {
      seen.set(t.destinatario_cuit, `Contraparte · ${t.destinatario_nombre ?? "sin nombre"}`);
    }
  }
  return [...seen.entries()].map(([value, label]) => ({ value, label }));
}
