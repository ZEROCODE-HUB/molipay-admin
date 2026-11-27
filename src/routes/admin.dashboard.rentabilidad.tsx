import { createFileRoute } from "@tanstack/react-router";
import { ProfitabilityPage } from "@/features/finance/components/profitability-page";

export const Route = createFileRoute("/admin/dashboard/rentabilidad")({
  component: ProfitabilityPage,
  head: () => ({ meta: [{ title: "Dashboard Rentabilidad — Admin — Moli" }] }),
});
