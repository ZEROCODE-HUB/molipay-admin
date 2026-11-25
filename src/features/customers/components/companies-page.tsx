import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { useDeveloperMode } from "@/app/use-developer-mode";
import { BtnOutline } from "@/shared/ui/button";
import { OnboardingTestModal } from "./onboarding-test-modal";
import { useCompaniesPage } from "@/features/customers/components/use-companies-page";
import { CustomerListFilters } from "./customer-list-filters";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { PageHeader } from "@/shared/ui/page-header";
import { CompaniesTable } from "@/features/customers/components/companies-table";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

export function CompaniesPage() {
  // En produccion la prueba se habilita con el modo desarrollador.
  const { devMode } = useDeveloperMode();
  const [testOpen, setTestOpen] = useState(false);
  const vm = useCompaniesPage();
  const { confirmAction, setConfirmAction } = vm;

  return (
    <PermissionGuard recurso="usuarios">
      <PageHeader
        title="Personas jurídicas"
        description="Empresas y organizaciones — flujo homologado con personas físicas"
        action={
          (import.meta.env.DEV || devMode) && (
            <BtnOutline
              onClick={() => setTestOpen(true)}
              title="Crea un cliente de prueba y recorre el alta completa"
            >
              <FlaskConical size={14} /> Probar onboarding
            </BtnOutline>
          )
        }
      />

      <CustomerListFilters
        placeholder="Razón social, correo, CUIT o legajo"
        status={vm.filterStatus}
        onSearchChange={vm.applySearch}
        onStatusChange={vm.applyStatus}
      />
      <CompaniesTable {...vm} />

      {confirmAction && (
        <ConfirmDialog
          open={!!confirmAction}
          onClose={() => setConfirmAction(null)}
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          variant={confirmAction.variant}
          onConfirm={confirmAction.onConfirm}
        />
      )}
      {testOpen && <OnboardingTestModal onClose={() => setTestOpen(false)} />}
    </PermissionGuard>
  );
}
