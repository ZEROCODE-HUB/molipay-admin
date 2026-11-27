import { callRpc } from "@/infrastructure/supabase/rpc";

/*
 * Calendario de acreditaciones en lista (RPC calendario_lista, migracion
 * 20261128100000): dias -> cliente -> comercio -> lote (bandera), y cuanto hay que
 * pagarle a cada cliente.
 */

export type AgendaStatus = "programado" | "pendiente" | "acreditado" | "vencido";

export type AgendaBatch = {
  id: string;
  code: string;
  brand: string;
  status: AgendaStatus;
  net: number;
  gross: number;
  ops: number;
  creditedOn: string | null;
};

export type AgendaMerchant = { id: string; name: string; total: number; batches: AgendaBatch[] };

export type AgendaClient = {
  legajo: string;
  name: string;
  total: number;
  toCredit: number;
  credited: number;
  merchants: AgendaMerchant[];
};

export type AgendaDay = {
  date: string;
  nonWorking: boolean;
  scheduled: number;
  pending: number;
  credited: number;
  overdue: number;
  total: number;
  batches: number;
  clients: AgendaClient[];
};

export type AgendaClientSummary = {
  legajo: string;
  name: string;
  merchants: number;
  today: number;
  next7: number;
  scheduled: number;
  pending: number;
  overdue: number;
  credited: number;
  toCredit: number;
  nextDate: string | null;
};

export type Agenda = {
  from: string;
  to: string;
  today: string;
  days: AgendaDay[];
  clients: AgendaClientSummary[];
  overdue: { amount: number; batches: number; since: string | null; clients: number };
};

type Raw = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0) || 0;
const str = (v: unknown) => (v == null ? "" : String(v));
const STATUSES: AgendaStatus[] = ["programado", "pendiente", "acreditado", "vencido"];
const status = (v: unknown): AgendaStatus =>
  STATUSES.includes(v as AgendaStatus) ? (v as AgendaStatus) : "programado";
const list = (v: unknown) => (Array.isArray(v) ? (v as Raw[]) : []);

export async function getAgenda(
  args: { from: string; to: string; merchantId?: string | null; legajo?: string | null },
  { signal }: { signal?: AbortSignal } = {},
): Promise<Agenda> {
  const r = await callRpc<Raw>(
    "calendario_lista",
    {
      p_desde: args.from,
      p_hasta: args.to,
      p_comercio_id: args.merchantId || null,
      p_legajo: args.legajo || null,
    },
    { signal, context: { feature: "payment-links", operation: "agenda" } },
  );
  const overdue = (r.vencidas ?? {}) as Raw;
  return {
    from: str(r.desde),
    to: str(r.hasta),
    today: str(r.hoy),
    days: list(r.dias).map((d) => ({
      date: str(d.fecha),
      nonWorking: !!d.no_habil,
      scheduled: num(d.programado),
      pending: num(d.pendiente),
      credited: num(d.acreditado),
      overdue: num(d.vencido),
      total: num(d.total),
      batches: num(d.lotes),
      clients: list(d.clientes).map((c) => ({
        legajo: str(c.legajo),
        name: str(c.nombre),
        total: num(c.total),
        toCredit: num(c.a_cobrar),
        credited: num(c.acreditado),
        merchants: list(c.comercios).map((m) => ({
          id: str(m.id),
          name: str(m.nombre),
          total: num(m.total),
          batches: list(m.lotes).map((l) => ({
            id: str(l.id),
            code: str(l.codigo),
            brand: str(l.bandera),
            status: status(l.estado),
            net: num(l.monto),
            gross: num(l.bruto),
            ops: num(l.ops),
            creditedOn: l.acreditado_el ? str(l.acreditado_el) : null,
          })),
        })),
      })),
    })),
    clients: list(r.clientes).map((c) => ({
      legajo: str(c.legajo),
      name: str(c.nombre),
      merchants: num(c.comercios),
      today: num(c.hoy),
      next7: num(c.proximos_7),
      scheduled: num(c.programado),
      pending: num(c.pendiente),
      overdue: num(c.vencido),
      credited: num(c.acreditado),
      toCredit: num(c.a_cobrar),
      nextDate: c.proxima_fecha ? str(c.proxima_fecha) : null,
    })),
    overdue: {
      amount: num(overdue.monto),
      batches: num(overdue.lotes),
      since: overdue.desde ? str(overdue.desde) : null,
      clients: num(overdue.clientes),
    },
  };
}
