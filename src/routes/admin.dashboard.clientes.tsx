import { createFileRoute } from "@tanstack/react-router";
import { ClientDashboardPage } from "@/features/finance/components/client-dashboard-page";

export const Route = createFileRoute("/admin/dashboard/clientes")({
  component: ClientDashboardPage,
  head: () => ({ meta: [{ title: "Dashboard Por cliente — Admin — Moli" }] }),
});
