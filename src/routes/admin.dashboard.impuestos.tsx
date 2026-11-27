import { createFileRoute } from "@tanstack/react-router";
import { TaxesDashboardPage } from "@/features/finance/components/taxes-dashboard-page";

export const Route = createFileRoute("/admin/dashboard/impuestos")({
  component: TaxesDashboardPage,
  head: () => ({ meta: [{ title: "Dashboard Impuestos — Admin — Moli" }] }),
});
