import { listMovements } from "@/features/movements/movements.supabase";
import type { Movement } from "@/infrastructure/supabase/legacy/types";
import { RECONCILIATION_COLS } from "./reports.rules";

/*
 * Extracto de prueba para la demo de Conciliaciones Bancarias: arma un CSV con
 * el formato del banco (columnas COELSA) a partir de las operaciones reales del
 * sistema, mas tres renglones inventados para mostrar cada resultado del cruce
 * (diferencia de monto, no encontrado y no completada).
 */

/** Operaciones que pasan por la cuenta del banco y su sentido en el extracto. */
const BANK_SIDE: Record<string, "CREDITO" | "DEBITO"> = {
  deposito: "CREDITO",
  liquidacion_lote: "CREDITO",
  transferencia: "DEBITO",
  retiro: "DEBITO",
};

const pad = (n: number) => String(n).padStart(2, "0");
const dmy = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
const dmyHms = (d: Date) =>
  `${dmy(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
/** "-14,355.00": miles con coma, decimales con punto, signo en los debitos. */
const amount = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Row = Partial<Record<(typeof RECONCILIATION_COLS)[number], string>>;

function toCsv(rows: Row[]): string {
  const q = (v: string | undefined) => `"${(v ?? "").replace(/"/g, '""')}"`;
  return [
    RECONCILIATION_COLS.map((c) => q(c)).join(","),
    ...rows.map((r) => RECONCILIATION_COLS.map((c) => q(r[c])).join(",")),
  ].join("\r\n");
}

function bankRow(m: Movement, side: "CREDITO" | "DEBITO", importe: number): Row {
  const d = new Date(m.fecha || m.createdAt);
  const cuit = m.destinatarioCuit || m.cliente?.cuit || "";
  return {
    FECHA_NEGOCIO: dmy(d),
    ID_DEBIN: m.idTxn,
    TIPO_MOV_COELSA: side,
    CBU: m.cvu ?? "",
    DENOMINACION: (m.destinatarioNombre || m.cliente?.nombre || "").toUpperCase(),
    CUIT: cuit,
    IMPORTE_COELSA: amount(side === "DEBITO" ? -Math.abs(importe) : Math.abs(importe)),
    ESTADO_COELSA: "COMPLETADA",
    ASTO_ESTADO: "OK",
    CONCEPTO: "VAR",
    MISMO_TIT: "N",
    DETALLE: m.tipo === "liquidacion_lote" ? "Liquidacion Payway lote" : `Movimiento ${m.tipo}`,
    FECHA_HORA_COELSA: dmyHms(d),
  };
}

/** CSV de prueba con fecha de carga `day` (AAAA-MM-DD). Devuelve contenido y resumen. */
export async function buildSampleStatement(day: string) {
  const hasta = new Date(`${day}T23:59:59`);
  const page = await listMovements({ page: 0, pageSize: 500, fechaHasta: hasta.toISOString() });
  const eligible = page.rows.filter((m) => BANK_SIDE[m.tipo] && m.idTxn);

  const rows: Row[] = eligible.map((m) => bankRow(m, BANK_SIDE[m.tipo], m.montoOperacion));

  // Diferencia de monto: el ultimo renglon real con $ 100 menos.
  let difference = 0;
  if (rows.length >= 2) {
    const last = eligible[eligible.length - 1];
    rows[rows.length - 1] = bankRow(
      last,
      BANK_SIDE[last.tipo],
      Math.abs(last.montoOperacion) - 100,
    );
    difference = 1;
  }

  const ref = eligible[0] ?? page.rows[0];
  const cvu = ref?.cvu ?? "0000003100000000000000";
  const cuit = ref?.cliente?.cuit ?? "20000000000";
  const name = (ref?.cliente?.nombre ?? "CLIENTE DE PRUEBA").toUpperCase();
  const d = new Date(`${day}T10:00:00`);
  const stamp = day.replace(/-/g, "");
  // No encontrado: deposito que el banco informa y el sistema no tiene.
  rows.push({
    FECHA_NEGOCIO: dmy(d),
    ID_DEBIN: `DEMO-DEP-${stamp}`,
    TIPO_MOV_COELSA: "CREDITO",
    CBU: "0170099220000067797370",
    DENOMINACION: name,
    CUIT: cuit,
    IMPORTE_COELSA: amount(15000),
    ESTADO_COELSA: "COMPLETADA",
    ASTO_ESTADO: "OK",
    CVU: cvu,
    CUIT_VIRTUAL: cuit,
    CONCEPTO: "VAR",
    MISMO_TIT: "N",
    DETALLE: "Transferencia a CVU (prueba: no encontrada)",
    CVU_CREDITO: cvu,
    FECHA_HORA_COELSA: dmyHms(d),
  });
  // No completada: transferencia rechazada por el banco.
  const d2 = new Date(`${day}T11:30:00`);
  rows.push({
    FECHA_NEGOCIO: dmy(d2),
    ID_DEBIN: `DEMO-TRF-${stamp}`,
    TIPO_MOV_COELSA: "DEBITO",
    CBU: "0170099220000067797370",
    DENOMINACION: name,
    CUIT: cuit,
    IMPORTE_COELSA: amount(-5000),
    ESTADO_COELSA: "NO COMPLETADA",
    ASTO_ESTADO: "RECHAZADO",
    CVU: cvu,
    CUIT_VIRTUAL: cuit,
    CONCEPTO: "VAR",
    MISMO_TIT: "N",
    DETALLE: "Transferencia saliente rechazada (prueba)",
    FECHA_HORA_COELSA: dmyHms(d2),
  });

  return {
    filename: `conciliacion_prueba_${stamp}.csv`,
    content: toCsv(rows),
    summary: {
      reales: eligible.length - difference,
      diferencia: difference,
      noEncontrados: 1,
      noCompletados: 1,
    },
  };
}
