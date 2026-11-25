import { Ban } from "lucide-react";
import { FieldGrid, SectionCard } from "./customer-detail-parts";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

export function CustomerIdentificationTab({
  activeTab,
  documentsSummaryQuery,
  validationsQuery,
  compliance,
  setExemptionOpen,
  personal,
}: Pick<
  CustomerDetailPageVm,
  | "activeTab"
  | "documentsSummaryQuery"
  | "validationsQuery"
  | "compliance"
  | "setExemptionOpen"
  | "personal"
>) {
  return (
    <>
      {activeTab === "identificacion" && (
        <>
          <SectionCard
            title="Identificación"
            actions={
              <button
                type="button"
                onClick={() => setExemptionOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Ban size={13} /> Eximir créditos
              </button>
            }
          >
            <div className="mb-5 flex flex-wrap gap-x-6 gap-y-1 border-b border-border pb-4 text-sm">
              <span className="text-muted-foreground">
                Documentos{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {documentsSummaryQuery.data?.length ?? 0}
                </span>
              </span>
              <span className="text-muted-foreground">
                Validaciones KYC{" "}
                <span className="font-medium tabular-nums text-foreground">
                  {validationsQuery.data?.length ?? 0}
                </span>
              </span>
              <span className="text-muted-foreground">
                PEP{" "}
                <span className="font-medium text-foreground">
                  {compliance.find((c) => c.label === "PEP")?.valor ?? "No"}
                </span>
              </span>
            </div>
            <FieldGrid campos={personal} />
          </SectionCard>
        </>
      )}
    </>
  );
}
