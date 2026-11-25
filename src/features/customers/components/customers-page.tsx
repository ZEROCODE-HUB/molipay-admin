import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { useDeveloperMode } from "@/app/use-developer-mode";
import { BtnOutline } from "@/shared/ui/button";
import { OnboardingTestModal } from "./onboarding-test-modal";
import { CustomersTable } from "./customers-table";
import { useCustomersPage } from "./use-customers-page";
import { CustomerListFilters } from "./customer-list-filters";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { PageHeader } from "@/shared/ui/page-header";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

// --- Tipos y mapeo de filas con enrichment --------------------------------

export function CustomersPage() {
  // En produccion la prueba se habilita con el modo desarrollador.
  const { devMode } = useDeveloperMode();
  const [testOpen, setTestOpen] = useState(false);
  const vm = useCustomersPage();
  const { confirmAction, setConfirmAction } = vm;

  return (
    <PermissionGuard recurso="usuarios">
      <PageHeader
        title="Usuarios de la plataforma"
        description="Personas físicas — flujo homologado: Pendiente → Registrado → Preactivado → Activado"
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
        placeholder="Nombre, correo, CUIT o legajo"
        status={vm.filterStatus}
        onSearchChange={vm.applySearch}
        onStatusChange={vm.applyStatus}
      />
      <CustomersTable {...vm} />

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
