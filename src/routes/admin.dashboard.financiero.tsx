import { createFileRoute } from "@tanstack/react-router";
import { FinancialFlowPage } from "@/features/finance/components/financial-flow-page";

export const Route = createFileRoute("/admin/dashboard/financiero")({
  component: FinancialFlowPage,
  head: () => ({ meta: [{ title: "Dashboard Financiero — Admin — Moli" }] }),
});
