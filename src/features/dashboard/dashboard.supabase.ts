import { toAppError } from "@/infrastructure/supabase/errors";
import { requireSupabase } from "@/infrastructure/supabase/client";

/** Dashboard administrativo (RPC `dashboard_admin`, migracion 20261119100000). */

export const QK_DASHBOARD_ADMIN = ["dashboard-admin"] as const;

export type DashboardAdmin = {
  hoy: string;
  clientes: {
    activos: number;
    nuevos_7d: number;
    en_revision: number;
    sin_verificar: number;
    total: number;
  };
  volumen_hoy: { monto: number; ops: number };
  volumen_14d: {
    serie: { fecha: string; monto: number; ops: number }[];
    total: number;
    total_anterior: number;
  };
  ultimos_registros: {
    legajo: string;
    nombre: string;
    cuit: string;
    tipo_persona: string;
    estado: string;
    created_at: string;
    volumen_30d: number;
  }[];
};

export async function getDashboardAdmin(): Promise<DashboardAdmin> {
  const { data, error } = await requireSupabase().rpc("dashboard_admin");
  if (error) throw toAppError(error);
  return data as DashboardAdmin;
}
