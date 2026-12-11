import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/shared/ui/page-header";
import { CardPaymentsTable } from "@/features/movements/components/card-payments-table";
import { PermissionGuard } from "@/features/rbac/access-gate";

export const Route = createFileRoute("/admin/general/movimientos/pagos-tarjeta")({
  head: () => ({
    meta: [
      { title: "Pagos con tarjeta — Movimientos — Admin Molly" },
      { name: "description", content: "Pagos con tarjeta procesados por la plataforma." },
    ],
  }),
  component: () => (
    <PermissionGuard recurso="movimientos">
      <PageHeader
        title="Pagos con tarjeta"
        description="Cobros con tarjeta procesados por Payway, uno por fila. El comercio recibe la plata en la acreditación del lote."
      />
      <CardPaymentsTable />
    </PermissionGuard>
  ),
});
