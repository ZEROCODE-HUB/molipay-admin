import { MovementsLinesTable } from "@/features/movements/components/movement-lines-table";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

export function CustomerMovementsTab({
  activeTab,
  customer,
}: Pick<CustomerDetailPageVm, "activeTab" | "customer">) {
  return (
    <>
      {activeTab === "movimientos" && (
        <div className="mt-6">
          <h2 className="mb-3 font-display text-sm font-medium text-foreground">Movimientos</h2>
          <MovementsLinesTable legajo={customer.legajo} embedded />
        </div>
      )}
    </>
  );
}
