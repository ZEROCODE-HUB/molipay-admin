/*
 * Dashboards financieros del backoffice (migracion 20261127100000):
 * flujo total, por cliente, impuestos y rentabilidad.
 */

/** Un cliente en un dia del mes. Montos en pesos. */
export type FinanceRow = {
  legajo: string;
  day: number;
  inflow: number;
  outflow: number;
  inflowOps: number;
  outflowOps: number;
  /** Comisiones del libro mayor. */
  commissions: number;
  interest: number;
  vat: number;
  dyc: number;
  iibb: number;
  otherTaxes: number;
  /** Ingresos y egresos alcanzados por DyC (base del impuesto esperado). */
  dycInflowBase: number;
  dycOutflowBase: number;
  /** Comision esperada segun tarifa y la cobrada en esas mismas operaciones. */
  expectedFee: number;
  chargedFee: number;
};

export type ClientTariff = {
  type: string;
  operation: string;
  mode: string;
  percentage: number | null;
  fixedAmount: number | null;
};

export type FinanceClient = {
  legajo: string;
  name: string;
  taxId: string;
  personType: string;
  monthlyProfile: number | null;
  monthlyProfileOps: number | null;
  dailyLimit: number | null;
  dailyOpsLimit: number | null;
  dycSince: string | null;
  tariffs: ClientTariff[];
};

export type Segment = { number: number; from: string; to: string };

export type FilingStatus = "generada" | "presentada" | "pagada";

export type Filing = {
  segment: number;
  status: FilingStatus;
  amount: number;
  dueDate: string | null;
  filedAt: string | null;
  paidAt: string | null;
};

export type FinanceMonth = {
  period: string;
  from: string;
  to: string;
  rows: FinanceRow[];
  clients: FinanceClient[];
  segments: Segment[];
  history: { period: string; commissions: number; interest: number }[];
  payway: {
    batches: number;
    gross: number;
    serviceCost: number;
    taxes: number;
    molipayRate: number;
    batchClosing: number;
    credited: number;
  };
  filings: { dyc: Filing[]; iibb: Filing[] };
  dycInflowRate: number;
  dycOutflowRate: number;
  balances: { paywayCollector: number; paywayReceivable: number; vatPayable: number };
  /** Impuestos retenidos netos de lo pagado (fondos_total). */
  taxesWithheld: number | null;
  taxesPaid: number | null;
};

/** Totales de un cliente (o de todos) en el periodo elegido. */
export type Totals = Omit<FinanceRow, "legajo" | "day">;

export type ExpenseRecurrence = "unico" | "mensual" | "anual";

export type ExpenseCategory = {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  order: number;
};

export type Expense = {
  id: string;
  period: string;
  categoryId: string;
  category: string;
  description: string;
  detail: string | null;
  amount: number;
  recurrence: ExpenseRecurrence;
  createdAt: string;
};

export type ProfitabilityYear = {
  year: number;
  months: { period: string; commissions: number; interest: number; expenses: number }[];
  expenses: Expense[];
  categories: ExpenseCategory[];
  canManage: boolean;
};

export type ExpenseInput = {
  id?: string;
  period: string;
  categoryId: string;
  description: string;
  detail: string;
  amount: number;
  recurrence: ExpenseRecurrence;
};
