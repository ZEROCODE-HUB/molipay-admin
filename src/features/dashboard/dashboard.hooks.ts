import { useQuery } from "@tanstack/react-query";
import { QK_DASHBOARD_ADMIN, getDashboardAdmin } from "./dashboard.supabase";
import { QK_ALERTS_CENTRO, getCentroAlerts } from "@/features/alerts/alert-center.supabase";
import { QK_ACRED, summaryCredits } from "@/features/payment-links/credits.supabase";

const todayAr = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

export function useDashboardAdmin() {
  return useQuery({
    queryKey: QK_DASHBOARD_ADMIN,
    queryFn: getDashboardAdmin,
    refetchInterval: 60_000,
  });
}

export function useDashboardAlerts() {
  return useQuery({
    queryKey: [...QK_ALERTS_CENTRO, "dashboard"],
    queryFn: () => getCentroAlerts(5),
    refetchInterval: 60_000,
  });
}

/** Acreditaciones de link de pago del mes en curso (hasta hoy). */
export function useDashboardCredits() {
  const to = todayAr();
  const from = `${to.slice(0, 7)}-01`;
  return useQuery({
    queryKey: [...QK_ACRED, "resumen-general", from, to],
    queryFn: () => summaryCredits(from, to),
  });
}
