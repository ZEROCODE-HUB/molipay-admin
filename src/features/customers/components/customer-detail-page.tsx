import { useEffect, useState } from "react";
import { LoadingBlock } from "@/shared/ui/loading-block";
import { Modal, ModalBody, ModalHeader } from "@/shared/ui/modal";
import { StatusMessage } from "@/shared/ui/status-message";
import type { TabKey } from "@/features/customers/customer-detail.types";
import { CustomerActionBar } from "./customer-action-bar";
import { CustomerIdentificationTab } from "./customer-identification-tab";
import { CustomerMovementsTab } from "./customer-movements-tab";
import { CustomerTaxesTab } from "./customer-taxes-tab";
import { CustomerValidationsTab } from "./customer-validations-tab";
import { CustomerFeesTab } from "./customer-fees-tab";
import { CustomerRiskTab } from "./customer-risk-tab";
import { CustomerModulesTab } from "./customer-modules-tab";
import { CustomerLinksModal } from "./customer-links-modal";
import { useCustomerDetailPage } from "./use-customer-detail-page";
import { Link } from "@tanstack/react-router";
import { formatCuit } from "@/features/customers/customers.supabase";
import { isAppError } from "@/shared/lib/errors";
import { PageHeader } from "@/shared/ui/page-header";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronLeft, Circle, Inbox } from "lucide-react";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { DataTable } from "@/shared/ui/data-table";
import { ModalDialog } from "@/shared/ui/modal-dialog";
import { BLOCKS_QUERY_KEY } from "@/features/alerts/blocks-table.rules";
import { NewBlockDialog } from "@/features/alerts/components/new-block-dialog";
import { DetailModal } from "@/features/movements/components/movement-detail";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import {
  fmtDate,
  historyColumns,
  operationLabel,
} from "@/features/customers/customer-detail.rules";
import { RateAsignada } from "./customer-detail-parts";
import { SubaccountsTab } from "./customer-detail-subaccounts-tab";
import { DocumentsTab } from "./documents-tab";
import { CustomerOnboardingTab } from "./customer-onboarding-tab";
import { ApiDetailModal } from "./api-detail-modal";
import { PlaftRiskModal } from "./plaft-risk-modal";
import { PlaftProfileModal } from "./plaft-profile-modal";
import { ExemptionModal } from "./exemption-modal";
import { LoadingLines } from "@/shared/ui/table-skeleton";

type GroupKey = "resumen" | "datos" | "alta" | "cuentas" | "impuestos" | "riesgo" | "productos";

/** Pestañas de la ficha: cada una agrupa secciones que responden la misma pregunta. */
const GROUPS: { key: GroupKey; label: string; parts: TabKey[] }[] = [
  { key: "resumen", label: "Resumen", parts: ["contexto"] },
  { key: "datos", label: "Datos y documentos", parts: ["identificacion", "documentos"] },
  { key: "alta", label: "Alta y validaciones", parts: ["onboarding", "validaciones"] },
  { key: "cuentas", label: "Cuentas", parts: ["subcuentas", "movimientos"] },
  { key: "impuestos", label: "Impuestos", parts: ["impuestos"] },
  { key: "riesgo", label: "Riesgo", parts: ["riesgo"] },
  { key: "productos", label: "Productos", parts: ["modulos"] },
];

const PART_LABEL: Record<TabKey, string> = {
  contexto: "Resumen",
  identificacion: "Identificación",
  documentos: "Documentos",
  onboarding: "Onboarding",
  validaciones: "Validaciones automáticas",
  subcuentas: "Subcuentas y CVUs",
  movimientos: "Movimientos",
  impuestos: "Impuestos",
  riesgo: "Riesgo y monitoreo",
  modulos: "Módulos y productos",
  historial: "Historial",
};

/** Aviso de estado debajo del encabezado: que falta para avanzar el alta. */
function StatusBanner({
  customer,
  hasCbu,
  hasCom,
  onGoAccounts,
}: {
  customer: { estado: string };
  hasCbu: boolean;
  hasCom: boolean;
  onGoAccounts: () => void;
}) {
  const norm = String(customer.estado).toLowerCase();
  if (norm === "preactivado") {
    const item = (ok: boolean, label: string, action?: React.ReactNode) => (
      <li className="flex items-center gap-2">
        {ok ? (
          <CheckCircle2 size={15} className="text-emerald-600" />
        ) : (
          <Circle size={15} className="text-amber-600" />
        )}
        <span
          className={ok ? "text-muted-foreground line-through decoration-muted-foreground/40" : ""}
        >
          {label}
        </span>
        {!ok && action}
      </li>
    );
    return (
      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-foreground">
        <p className="font-medium">Para activar a este cliente falta</p>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5">
          {item(
            hasCbu,
            "CVU cargado",
            <button
              type="button"
              onClick={onGoAccounts}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Cargar CVU <ArrowRight size={12} />
            </button>,
          )}
          {item(
            hasCom,
            "Comisión cargada",
            <span className="text-xs text-muted-foreground">en Usuarios → Comisiones</span>,
          )}
        </ul>
      </div>
    );
  }
  const note =
    norm === "pendiente_verificacion"
      ? "Pendiente de verificación de email: tiene que verificar su correo para pasar a Registrado."
      : norm === "deshabilitado"
        ? "Usuario deshabilitado: CVU cancelado. El historial se conserva para auditoría BCRA."
        : null;
  if (!note) return null;
  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
      {note}
    </div>
  );
}

export function CustomerDetailPage() {
  const vm = useCustomerDetailPage();
  const [historyOpen, setHistoryOpen] = useState(false);

  // La pestaña activa queda en la URL (?tab=) para compartir el link o volver a ella.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") === vm.activeTab) return;
    url.searchParams.set("tab", vm.activeTab);
    window.history.replaceState(window.history.state, "", url);
  }, [vm.activeTab]);
  const {
    legajo,
    queryClient,
    isLoading,
    isError,
    error,
    refetch,
    customer,
    subaccountsQuery,
    feesRealesQuery,
    historyChangesQuery,
    merchantsPstQuery,
    confirmAction,
    setConfirmAction,
    activeTab,
    setActiveTab,
    editRiskOpen,
    setEditRiskOpen,
    editProfileOpen,
    setEditProfileOpen,
    riskEffective,
    registrarRiskMutation,
    updateProfileMutation,
    pstOpen,
    setPstOpen,
    apiDetailId,
    setApiDetailId,
    apiDetailOpen,
    exemptionOpen,
    setExemptionOpen,
    taxDetail,
    setTaxDetail,
    newBlock,
    setNewBlock,
    backToList,
    blocksQuery,
    documentsSummaryQuery,
    merchantsPst,
    apiQuantityReal,
  } = vm;

  if (isLoading) {
    return (
      <>
        <PageHeader title="Ficha de cliente" />
        <LoadingBlock label="Cargando cliente…" />
      </>
    );
  }

  if (isError) {
    const err = isAppError(error) ? error : null;
    return (
      <>
        <PageHeader
          title="Ficha de cliente"
          action={
            <Link
              to="/admin/general/usuarios"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"
            >
              <ChevronLeft size={16} /> Volver a usuarios
            </Link>
          }
        />
        <div
          className={`flex flex-col items-center justify-center gap-3 rounded-lg px-6 py-12 text-center text-sm ${
            err?.kind === "permission"
              ? "border border-amber-300 bg-amber-50 text-amber-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <AlertTriangle size={28} />
          <div>
            <p className="font-medium">
              {err?.kind === "permission"
                ? "No tenés permiso para ver esto"
                : "Ocurrió un error al cargar el cliente"}
            </p>
            <p className="mt-1">{error?.message ?? "Error desconocido"}</p>
          </div>
          {err?.kind !== "permission" && (
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              Reintentar
            </button>
          )}
        </div>
      </>
    );
  }

  if (!customer) {
    return (
      <>
        <PageHeader
          title="Cliente no encontrado"
          action={
            <Link
              to="/admin/general/usuarios"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"
            >
              <ChevronLeft size={16} /> Volver a usuarios
            </Link>
          }
        />
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          <Inbox size={28} />
          <p>No se encontró ningún cliente con legajo “{legajo ?? ""}”.</p>
          <Link
            to="/admin/general/usuarios"
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
          >
            <ChevronLeft size={16} /> Volver a la lista de usuarios
          </Link>
        </div>
      </>
    );
  }

  const view = { ...vm, customer };
  const activeGroup = GROUPS.find((g) => g.parts.includes(activeTab)) ?? GROUPS[0];
  const norm = String(customer.estado).toLowerCase();
  const activeBlocks = (blocksQuery.data ?? []).filter((b) => b.estado === "Bloqueado").length;
  const groupSignal = (key: GroupKey) => {
    const count = (n: number | undefined) =>
      n ? (
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{n}</span>
      ) : null;
    if (key === "datos") return count(documentsSummaryQuery.data?.length);
    if (key === "cuentas") return count(subaccountsQuery.data?.length);
    if (key === "alta" && ["registrado", "preactivado", "pendiente_verificacion"].includes(norm))
      return (
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="Alta incompleta" />
      );
    if (key === "riesgo" && activeBlocks > 0)
      return <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-label="Bloqueo activo" />;
    return null;
  };

  return (
    <PermissionGuard recurso="usuarios">
      <div className="w-full">
        <CustomerActionBar {...view} onOpenHistory={() => setHistoryOpen(true)} />

        <StatusBanner
          customer={customer}
          hasCbu={
            Boolean(customer.cbu && !customer.cbuCancelado) ||
            (subaccountsQuery.data?.length ?? 0) > 0
          }
          hasCom={(feesRealesQuery.data?.rows.length ?? 0) > 0}
          onGoAccounts={() => setActiveTab("subcuentas")}
        />

        {/* --- Pestañas: secciones agrupadas por la pregunta del operador --- */}
        <div className="mt-6 flex gap-1 overflow-x-auto border-b border-border" role="tablist">
          {GROUPS.map((g) => {
            const active = g.parts.includes(activeTab);
            const signal = groupSignal(g.key);
            return (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(g.parts[0])}
                className={`-mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {g.key === "datos" && customer.tipoPersona === "juridica"
                  ? "Datos de la empresa"
                  : g.label}
                {signal}
              </button>
            );
          })}
        </div>

        {activeGroup.parts.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1 text-xs">
            <span className="mr-1 text-muted-foreground">En esta pestaña:</span>
            {activeGroup.parts.map((part) => (
              <button
                key={part}
                type="button"
                onClick={() =>
                  document
                    .getElementById(`ficha-${part}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="rounded-md px-2 py-1 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {PART_LABEL[part]}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2">
          {activeGroup.parts.map((part) => {
            const v = { ...view, activeTab: part };
            return (
              <section key={part} id={`ficha-${part}`} className="scroll-mt-4">
                {part === "contexto" && <CustomerFeesTab {...v} />}
                {part === "identificacion" && <CustomerIdentificationTab {...v} />}
                {part === "documentos" && (
                  <div className="mt-6">
                    <DocumentsTab legajo={customer.legajo} />
                  </div>
                )}
                {part === "onboarding" && (
                  <CustomerOnboardingTab
                    customerId={customer.id}
                    legajo={customer.legajo}
                    customerStatus={customer.estado}
                    onCustomerChanged={() => void refetch()}
                  />
                )}
                {part === "validaciones" && <CustomerValidationsTab {...v} />}
                {part === "subcuentas" && (
                  <SubaccountsTab
                    legajo={customer.legajo}
                    onEximirCuit={() => setExemptionOpen(true)}
                  />
                )}
                {part === "movimientos" && <CustomerMovementsTab {...v} />}
                {part === "impuestos" && <CustomerTaxesTab {...v} />}
                {part === "riesgo" && <CustomerRiskTab {...v} />}
                {part === "modulos" && <CustomerModulesTab {...v} />}
              </section>
            );
          })}
        </div>

        {historyOpen && (
          <Modal open onClose={() => setHistoryOpen(false)} size="xl">
            <ModalHeader
              title="Historial de cambios"
              description={`${customer.nombre} · ${customer.legajo}`}
              onClose={() => setHistoryOpen(false)}
            />
            <ModalBody>
              {historyChangesQuery.isError ? (
                <StatusMessage
                  kind="error"
                  message={historyChangesQuery.error?.message ?? "Error"}
                  onRetry={() => void historyChangesQuery.refetch()}
                />
              ) : (
                <DataTable
                  columns={historyColumns}
                  data={historyChangesQuery.data ?? []}
                  keyExtractor={(r) => r.id}
                  loading={historyChangesQuery.isLoading}
                  showDownloadButton={false}
                  emptyMessage="Sin cambios registrados para este cliente"
                />
              )}
            </ModalBody>
          </Modal>
        )}

        {/* Pop-ups módulos */}
        <ModalDialog
          open={pstOpen}
          onClose={() => setPstOpen(false)}
          title="Comercios PST vinculados"
          description="Comercios vinculados al cliente vía PST"
        >
          {merchantsPstQuery.isLoading ? (
            <LoadingLines label="Cargando…" />
          ) : merchantsPst.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-8 text-sm text-muted-foreground">
              <Inbox size={22} />
              <p>No se encontró comercio PST asociado por email o por legajo.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-2.5">Comercio</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Legajo</th>
                  </tr>
                </thead>
                <tbody>
                  {merchantsPst.map((c) => (
                    <tr key={c.id} className="border-b border-border last:border-b-0">
                      <td className="px-4 py-2.5">{c.nombre}</td>
                      <td className="px-4 py-2.5">{c.email ?? "—"}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{c.legajo_comercio ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ModalDialog>

        <CustomerLinksModal {...view} />

        <ApiDetailModal
          open={apiDetailOpen}
          onClose={() => setApiDetailId(null)}
          apiUsuarioId={apiDetailId}
          cantidad={apiQuantityReal}
        />

        {/* PLAFT: Nivel de Riesgo */}
        <PlaftRiskModal
          open={editRiskOpen}
          onClose={() => setEditRiskOpen(false)}
          legajo={legajo}
          vigente={riskEffective ?? null}
          loading={registrarRiskMutation.isPending}
          onSubmit={(level, reason, effectiveTo) =>
            registrarRiskMutation.mutate({
              legajo,
              nivel: level,
              motivo: reason,
              vigenteHasta: effectiveTo,
            })
          }
        />

        {/* PLAFT: Perfil Transaccional */}
        <PlaftProfileModal
          open={editProfileOpen}
          onClose={() => setEditProfileOpen(false)}
          clienteId={customer.id}
          initial={{
            limiteTransferencia: customer.limiteTransferencia ?? null,
            limiteOpsDiarias: customer.limiteOpsDiarias ?? null,
            limiteMontoDiario: customer.limiteMontoDiario ?? null,
          }}
          cuit={formatCuit(customer.cuit)}
          loading={updateProfileMutation.isPending}
          onSubmit={(input) => updateProfileMutation.mutate({ clienteId: customer.id, ...input })}
        />

        {newBlock && (
          <NewBlockDialog
            cliente={{ legajo: customer.legajo, correo: customer.correo }}
            onClose={() => setNewBlock(false)}
            onDone={() => {
              void queryClient.invalidateQueries({ queryKey: BLOCKS_QUERY_KEY });
              void queryClient.invalidateQueries({ queryKey: ["bloqueos", legajo] });
            }}
          />
        )}

        <ExemptionModal
          open={exemptionOpen}
          onClose={() => setExemptionOpen(false)}
          legajo={customer.legajo}
          cuitDefault={customer.cuit}
        />

        {taxDetail && (
          <DetailModal
            title="Detalle de impuesto asignado"
            onClose={() => setTaxDetail(null)}
            rows={[
              {
                label: "Impuesto",
                value: taxDetail.impuesto?.nombre ?? taxDetail.impuestoId,
              },
              { label: "Código", value: taxDetail.impuesto?.codigo ?? "—" },
              { label: "Operación", value: operationLabel(taxDetail) },
              { label: "Alícuota", value: <RateAsignada a={taxDetail} /> },
              { label: "Fecha asignación", value: fmtDate(taxDetail.fechaAsignacion) },
              { label: "Estado", value: taxDetail.estado },
              { label: "Legajo", value: taxDetail.clienteLegajo },
            ]}
          />
        )}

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
      </div>
    </PermissionGuard>
  );
}
