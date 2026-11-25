import { toAppError } from "@/infrastructure/supabase/errors";
import { requireSupabase } from "@/infrastructure/supabase/client";

/**
 * Registros de fondos (migracion 20261119110000). Todos los importes los calcula
 * la base: fondos por subcuenta y la conciliacion del total contra el banco.
 */

export const QK_FUNDS = ["fondos"] as const;

export type FundRow = {
  subcuenta_id: string;
  legajo: string;
  email: string | null;
  nombre: string | null;
  subcuenta: string | null;
  tipo: string;
  cvu: string | null;
  alias: string | null;
  estado: string;
  disponible: number;
  retenido: number;
  pendiente_acreditar: number;
  balance: number;
};

export type FundsTotal = {
  interno_usuarios: number;
  subcuentas: number;
  impuestos_retenidos: number;
  /** Asientos de IMPUESTOS_RETENIDOS antes de descontar lo pagado (migracion 20261124120000). */
  impuestos_cobrados?: number;
  impuestos_pagados?: { total: number; dyc: number; iibb: number };
  subtotal: number;
  /** Formula 2: pasivo con clientes desde el libro mayor + impuestos (null si la migracion no corrio). */
  interno_nuevo?: number;
  interno_ledger?: number;
  banco: number;
  banco_fuente: "extracto" | "contable";
  banco_contable: number;
  extracto: { fecha: string; saldo: number; nota: string | null; cargado: string } | null;
  diferencia: number;
  diferencia_nuevo?: number;
  calculado: string;
};

const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function listFundsByUser(): Promise<FundRow[]> {
  const { data, error } = await requireSupabase().rpc("fondos_por_usuario");
  if (error) throw toAppError(error);
  return ((data ?? []) as FundRow[]).map((r) => ({
    ...r,
    disponible: num(r.disponible),
    retenido: num(r.retenido),
    pendiente_acreditar: num(r.pendiente_acreditar),
    balance: num(r.balance),
  }));
}

export async function getFundsTotal(): Promise<FundsTotal> {
  const { data, error } = await requireSupabase().rpc("fondos_total");
  if (error) throw toAppError(error);
  return data as FundsTotal;
}

export async function registerBankBalance(input: { fecha: string; saldo: number; nota?: string }) {
  const { error } = await requireSupabase().rpc("fondos_registrar_saldo_banco", {
    p_fecha: input.fecha,
    p_saldo: input.saldo,
    p_nota: input.nota ?? null,
  });
  if (error) throw toAppError(error);
}
