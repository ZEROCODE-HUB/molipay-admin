import { callRpc } from "@/infrastructure/supabase/rpc";
import { parseEnumMap } from "@/shared/lib/enum";
import type {
  ExpenseInput,
  ExpenseRecurrence,
  FilingStatus,
  FinanceMonth,
  ProfitabilityYear,
} from "./finance.types";

/*
 * Sin contrato: lo usan finance.queries.ts / .hooks.ts. Todo por RPC (la base
 * valida los permisos finance.*).
 */

const context = (operation: string) => ({ context: { feature: "finance", operation } });
const num = (v: unknown) => Number(v ?? 0) || 0;
const numOrNull = (v: unknown) => (v == null ? null : Number(v));

const FILING_STATUS: Record<FilingStatus, FilingStatus> = {
  generada: "generada",
  presentada: "presentada",
  pagada: "pagada",
};
const RECURRENCE: Record<ExpenseRecurrence, ExpenseRecurrence> = {
  unico: "unico",
  mensual: "mensual",
  anual: "anual",
};

type FilingRow = {
  tramo: number;
  estado: string;
  monto: number;
  vence: string | null;
  presentado: string | null;
  pagado: string | null;
};

type MonthRow = {
  periodo: string;
  desde: string;
  hasta: string;
  filas: Record<string, number | string>[];
  clientes: {
    legajo: string;
    nombre: string;
    cuit: string;
    tipo_persona: string;
    perfil_mensual: number | null;
    perfil_ops: number | null;
    limite_diario: number | null;
    limite_ops_diarias: number | null;
    dyc_desde: string | null;
    tarifas: {
      tipo: string;
      operacion: string;
      modalidad: string;
      porcentaje: number | null;
      monto_fijo: number | null;
    }[];
  }[];
  tramos: { tramo: number; desde: string; hasta: string }[];
  historico: { periodo: string; comisiones: number; intereses: number }[];
  payway: Record<string, number>;
  presentaciones: { dyc: FilingRow[]; iibb: FilingRow[] };
  dyc_alicuota_ingresos: number;
  dyc_alicuota_egresos: number;
  saldos: Record<string, number>;
  fondos: { impuestos_retenidos?: number; impuestos_pagados?: { total?: number } } | null;
};

const toFiling = (f: FilingRow) => ({
  segment: f.tramo,
  status: parseEnumMap(f.estado, FILING_STATUS, "presentaciones.estado"),
  amount: num(f.monto),
  dueDate: f.vence,
  filedAt: f.presentado,
  paidAt: f.pagado,
});

export function toFinanceMonth(r: MonthRow): FinanceMonth {
  return {
    period: r.periodo,
    from: r.desde,
    to: r.hasta,
    rows: (r.filas ?? []).map((x) => ({
      legajo: String(x.legajo),
      day: num(x.d),
      inflow: num(x.i),
      outflow: num(x.e),
      inflowOps: num(x.ni),
      outflowOps: num(x.ne),
      commissions: num(x.c),
      interest: num(x.int),
      vat: num(x.iva),
      dyc: num(x.dyc),
      iibb: num(x.iibb),
      otherTaxes: num(x.otros),
      dycInflowBase: num(x.dyc_bi),
      dycOutflowBase: num(x.dyc_be),
      expectedFee: num(x.exp),
      chargedFee: num(x.cob),
    })),
    clients: (r.clientes ?? []).map((c) => ({
      legajo: c.legajo,
      name: c.nombre,
      taxId: c.cuit,
      personType: c.tipo_persona,
      monthlyProfile: numOrNull(c.perfil_mensual),
      monthlyProfileOps: numOrNull(c.perfil_ops),
      dailyLimit: numOrNull(c.limite_diario),
      dailyOpsLimit: numOrNull(c.limite_ops_diarias),
      dycSince: c.dyc_desde,
      tariffs: (c.tarifas ?? []).map((t) => ({
        type: t.tipo,
        operation: t.operacion,
        mode: t.modalidad,
        percentage: numOrNull(t.porcentaje),
        fixedAmount: numOrNull(t.monto_fijo),
      })),
    })),
    segments: (r.tramos ?? []).map((s) => ({ number: s.tramo, from: s.desde, to: s.hasta })),
    history: (r.historico ?? []).map((h) => ({
      period: h.periodo,
      commissions: num(h.comisiones),
      interest: num(h.intereses),
    })),
    payway: {
      batches: num(r.payway?.lotes),
      gross: num(r.payway?.bruto),
      serviceCost: num(r.payway?.costo_servicio),
      taxes: num(r.payway?.impuestos),
      molipayRate: num(r.payway?.tasa_molipay),
      batchClosing: num(r.payway?.cierre_lote),
      credited: num(r.payway?.acreditado),
    },
    filings: {
      dyc: (r.presentaciones?.dyc ?? []).map(toFiling),
      iibb: (r.presentaciones?.iibb ?? []).map(toFiling),
    },
    dycInflowRate: num(r.dyc_alicuota_ingresos),
    dycOutflowRate: num(r.dyc_alicuota_egresos),
    balances: {
      paywayCollector: num(r.saldos?.recaudadora_payway),
      paywayReceivable: num(r.saldos?.payway_a_cobrar),
      vatPayable: num(r.saldos?.iva_debito_fiscal),
    },
    taxesWithheld: numOrNull(r.fondos?.impuestos_retenidos),
    taxesPaid: numOrNull(r.fondos?.impuestos_pagados?.total),
  };
}

export async function getFinanceMonth(
  period: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<FinanceMonth> {
  const row = await callRpc<MonthRow>(
    "finanzas_mes",
    { p_period: period },
    { signal, ...context("month") },
  );
  return toFinanceMonth(row);
}

type YearRow = {
  anio: number;
  meses: { periodo: string; comisiones: number; intereses: number; gastos: number }[];
  gastos: {
    id: string;
    periodo: string;
    categoria_id: string;
    categoria: string;
    descripcion: string;
    detalle: string | null;
    monto: number;
    recurrencia: string;
    creado: string;
  }[];
  categorias: {
    id: string;
    nombre: string;
    descripcion: string | null;
    activa: boolean;
    orden: number;
  }[];
  puede_cargar: boolean;
};

export async function getProfitability(
  year: number,
  { signal }: { signal?: AbortSignal } = {},
): Promise<ProfitabilityYear> {
  const r = await callRpc<YearRow>(
    "rentabilidad_anual",
    { p_year: year },
    { signal, ...context("profitability") },
  );
  return {
    year: r.anio,
    months: (r.meses ?? []).map((m) => ({
      period: m.periodo,
      commissions: num(m.comisiones),
      interest: num(m.intereses),
      expenses: num(m.gastos),
    })),
    expenses: (r.gastos ?? []).map((g) => ({
      id: g.id,
      period: g.periodo,
      categoryId: g.categoria_id,
      category: g.categoria,
      description: g.descripcion,
      detail: g.detalle,
      amount: num(g.monto),
      recurrence: parseEnumMap(g.recurrencia, RECURRENCE, "expenses.recurrence"),
      createdAt: g.creado,
    })),
    categories: (r.categorias ?? []).map((c) => ({
      id: c.id,
      name: c.nombre,
      description: c.descripcion,
      active: c.activa,
      order: c.orden,
    })),
    canManage: !!r.puede_cargar,
  };
}

const rpc = (name: string, params: Record<string, unknown>) =>
  callRpc<unknown>(name, params, context(name)).then(() => undefined);

export const saveExpense = (e: ExpenseInput) =>
  rpc("gasto_guardar", {
    p: {
      id: e.id ?? null,
      periodo: e.period,
      categoria_id: e.categoryId,
      descripcion: e.description,
      detalle: e.detail,
      // String decimal hacia la base (no se pasa por floats intermedios).
      monto: e.amount.toFixed(2),
      recurrencia: e.recurrence,
    },
  });

export const deleteExpense = (id: string) => rpc("gasto_borrar", { p_id: id });

export const saveExpenseCategory = (c: {
  id?: string;
  name: string;
  description?: string | null;
  active?: boolean;
}) =>
  rpc("gasto_categoria_guardar", {
    p: {
      id: c.id ?? null,
      nombre: c.name,
      descripcion: c.description ?? null,
      activa: c.active ?? null,
    },
  });
