import { CustomerSection } from "./customer-section";
import { TableTaxes } from "./table-taxes";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

export function CustomerTaxesTab({
  activeTab,
  taxesQuery,
  setTaxDetail,
  legajo,
}: Pick<CustomerDetailPageVm, "activeTab" | "taxesQuery" | "setTaxDetail" | "legajo">) {
  return (
    <>
      {activeTab === "impuestos" && (
        <>
          <CustomerSection
            titulo="Impuestos asignados"
            loading={taxesQuery.isLoading}
            error={taxesQuery.isError ? taxesQuery.error : null}
            onRetry={taxesQuery.refetch}
            vacio={taxesQuery.rows.length === 0}
          >
            <TableTaxes rows={taxesQuery.rows} onVerDetalles={(a) => setTaxDetail(a)} />
          </CustomerSection>
        </>
      )}
    </>
  );
}
