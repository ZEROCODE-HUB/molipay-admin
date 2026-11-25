import { StatusMessage } from "@/shared/ui/status-message";
import { ErrorNotice } from "@/shared/ui/error-notice";
import { LoadingBlock } from "@/shared/ui/loading-block";
import { AlertRulesPanel } from "./alert-rules-panel";
import { useAlertSettingsPage } from "./use-alert-settings-page";
import { userMessage } from "@/shared/lib/errors";
import { PageHeader } from "@/shared/ui/page-header";
import { Info, Loader2, Save } from "lucide-react";
import { RuleConditionsDialog } from "@/features/alerts/components/rule-conditions";
import { ProfilesTransaccionalesCard } from "@/features/alerts/components/transaction-profiles-card";

export function AlertSettingsPage() {
  const vm = useAlertSettingsPage();
  const {
    isLoading,
    isError,
    error,
    refetch,
    fichaValues,
    condicionesDe,
    setCondicionesDe,
    draft,
    saving,
    withoutChanges,
    faltantes,
    patch,
    save,
  } = vm;

  return (
    <>
      <PageHeader
        title="Parámetros de alertas"
        description="Configuración de umbrales que activan alertas (solo notifican, no bloquean)"
      />

      <div className="mb-6 flex items-start gap-2.5 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p>
          Una alerta solo notifica y queda pendiente de revisión: no suspende la cuenta. Con{" "}
          <span className="font-medium text-foreground">Aplica a</span> cada regla se limita a
          ciertos clientes según su ficha. Los cambios rigen desde la próxima operación.
        </p>
      </div>

      {isLoading ? (
        <LoadingBlock label="Cargando configuración…" />
      ) : isError ? (
        <StatusMessage
          kind="error"
          errorTitle="No se pudo cargar la configuración"
          message={userMessage(error)}
          onRetry={() => refetch()}
        />
      ) : (
        <div>
          {faltantes.length > 0 && (
            <ErrorNotice className="mb-4" icon={false}>
              Faltan reglas en la base ({faltantes.join(", ")}). Aplicá la migración de
              configuración de alertas.
            </ErrorNotice>
          )}
          <AlertRulesPanel {...vm} />

          <div
            className={`sticky bottom-0 z-10 mt-8 flex items-center justify-end gap-3 border-t px-1 py-3 backdrop-blur ${
              withoutChanges ? "border-border bg-background/80" : "border-amber-200 bg-amber-50/90"
            }`}
          >
            <span className="mr-auto text-xs text-muted-foreground">
              {withoutChanges ? "Sin cambios" : "Hay cambios sin guardar"}
            </span>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || withoutChanges}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-moli-red-dark disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {saving ? "Guardando…" : "Guardar configuración"}
            </button>
          </div>
        </div>
      )}

      {condicionesDe && draft[condicionesDe.code] && (
        <RuleConditionsDialog
          open
          ruleName={condicionesDe.name}
          value={draft[condicionesDe.code].conditions}
          fichaValues={fichaValues}
          onClose={() => setCondicionesDe(null)}
          onApply={(c) =>
            patch(condicionesDe.code, (x) => {
              x.conditions = c;
            })
          }
        />
      )}

      <ProfilesTransaccionalesCard />
    </>
  );
}
