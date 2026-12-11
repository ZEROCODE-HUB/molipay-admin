import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  PauseCircle,
  Play,
  Plus,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { useDebouncedValue } from "@/shared/hooks/use-debounced-value";
import { formatDateTime } from "@/shared/lib/format";
import { isAppError, userMessage } from "@/shared/lib/errors";
import { ActionsDropdown, type ActionItem } from "@/shared/ui/actions-dropdown";
import { useConfirm } from "@/shared/ui/confirm-provider";
import { FinBadge, Kpi, KpiGrid } from "@/shared/ui/dashboard-kit";
import { LoadingBlock } from "@/shared/ui/loading-block";
import { StatusMessage } from "@/shared/ui/status-message";
import {
  useApiIntegrations,
  useCanManageExternalApis,
  useExternalApiActions,
} from "../external-apis.hooks";
import {
  ENVIRONMENT_LABEL,
  INTEGRATION_STATUS_FILTER,
  INTEGRATION_STATUS_LABEL,
  REASON_ACTION_COPY,
  reasonActionDescription,
} from "../external-apis.rules";
import type { ApiIntegration, IntegrationStatus, ReasonAction } from "../external-apis.types";
import { ApiKeyValue } from "./copy-button";
import { EnableApiDialog } from "./enable-api-dialog";
import { IntegrationDetailModal } from "./integration-detail-modal";
import { ReasonDialog } from "./reason-dialog";

const STATUS_TONE: Record<IntegrationStatus, "ok" | "bad" | "warn" | "mut"> = {
  pending_validation: "warn",
  sandbox: "mut",
  pending_production: "warn",
  production: "ok",
  suspended: "bad",
  revoked: "bad",
};

/** Que significa cada estado (se muestra debajo de la etiqueta). */
const STATUS_HINT: Record<IntegrationStatus, string> = {
  pending_validation: "Pidió acceso: aprobar o rechazar",
  sandbox: "Probando sin dinero real",
  pending_production: "Pidió el pase a Producción",
  production: "Opera con dinero real",
  suspended: "Todas las llamadas se rechazan",
  revoked: "Sin acceso: puede volver a pedirlo",
};

/** APIs externas: clientes con acceso a la API, solicitudes y credenciales. */
export function CredentialsPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const canManage = useCanManageExternalApis();
  const actions = useExternalApiActions();
  const query = useApiIntegrations();

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 250);
  const [statusFilter, setStatusFilter] = useState<IntegrationStatus | "">("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [enableOpen, setEnableOpen] = useState(false);
  const [reasonAction, setReasonAction] = useState<{
    action: ReasonAction;
    row: ApiIntegration;
  } | null>(null);

  const all = useMemo(() => query.data ?? [], [query.data]);
  const count = (s: IntegrationStatus) => all.filter((r) => r.status === s).length;
  const requests = all.filter(
    (r) => r.status === "pending_validation" || r.status === "pending_production",
  );
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return all.filter(
      (r) =>
        (!statusFilter || r.status === statusFilter) &&
        (!s || `${r.clientName} ${r.legajo} ${r.taxId}`.toLowerCase().includes(s)),
    );
  }, [all, statusFilter, search]);

  /** Confirma y ejecuta; si falla, avisa. */
  const confirmAndRun = async (
    title: string,
    message: string,
    confirmLabel: string,
    run: () => Promise<void>,
    ok = "Listo",
  ) => {
    if (!(await confirm({ title, message, confirmLabel }))) return;
    try {
      await run();
      toast.success(ok);
    } catch (e) {
      toast.error(userMessage(e, "No se pudo completar la acción."));
    }
  };

  const approveAccess = (r: ApiIntegration) =>
    confirmAndRun(
      "Aprobar acceso a la API",
      `${r.clientName} (${r.legajo}) va a poder generar sus llaves de Homologación y probar la API sin mover dinero real. Producción se aprueba aparte cuando pida el pase.`,
      "Aprobar acceso",
      () => actions.approveAccess(r.id),
      "Acceso aprobado: la empresa ya puede generar sus llaves",
    );
  const approveProduction = (r: ApiIntegration) =>
    confirmAndRun(
      "Aprobar pase a producción",
      `${r.clientName} va a poder operar con dinero real con su llave mp_live_. Se habilitan todos los endpoints salvo Transferencia saliente, que se habilita aparte en Permisos.`,
      "Aprobar pase",
      () => actions.approveProduction(r.id),
      "Pase a producción aprobado",
    );

  const runReasonAction = async (reason: string) => {
    if (!reasonAction) return;
    const { action, row } = reasonAction;
    if (action === "suspend") await actions.suspend(row.id, reason);
    else if (action === "revoke") await actions.revoke(row.id, reason);
    else if (action === "rejectAccess") await actions.rejectAccess(row.id, reason);
    else await actions.rejectProduction(row.id, reason);
    toast.success(`${REASON_ACTION_COPY[action].title}: listo`);
  };

  const rowActions = (r: ApiIntegration): ActionItem[] => {
    const items: ActionItem[] = [
      { label: "Ver detalle", icon: Eye, onClick: () => setDetailId(r.id) },
      {
        label: "Permisos y límites",
        icon: KeyRound,
        onClick: () =>
          void navigate({ to: "/admin/comercios/apis/restricciones", search: { id: r.id } }),
      },
    ];
    if (r.status === "pending_validation") {
      items.push(
        {
          label: "Aprobar acceso (Homologación)",
          icon: CheckCircle2,
          disabled: !canManage,
          onClick: () => void approveAccess(r),
        },
        {
          label: "Rechazar solicitud",
          icon: XCircle,
          variant: "danger",
          disabled: !canManage,
          onClick: () => setReasonAction({ action: "rejectAccess", row: r }),
        },
      );
    }
    if (r.status === "pending_production") {
      items.push(
        {
          label: "Aprobar pase a producción",
          icon: CheckCircle2,
          disabled: !canManage,
          onClick: () => void approveProduction(r),
        },
        {
          label: "Rechazar pase",
          icon: XCircle,
          variant: "danger",
          disabled: !canManage,
          onClick: () => setReasonAction({ action: "reject", row: r }),
        },
      );
    }
    if (r.status === "revoked") {
      items.push({
        label: "Habilitar de nuevo (Homologación)",
        icon: RotateCcw,
        disabled: !canManage,
        onClick: () =>
          void confirmAndRun(
            "Habilitar de nuevo la API",
            `${r.clientName} vuelve a Homologación y tiene que generar llaves nuevas.`,
            "Habilitar",
            () => actions.enableApi(r.legajo),
            "API habilitada de nuevo",
          ),
      });
    }
    if (r.status === "suspended") {
      items.push({
        label: "Reactivar",
        icon: Play,
        disabled: !canManage,
        onClick: () =>
          void confirmAndRun(
            "Reactivar integración",
            `Vuelve al estado anterior a la suspensión y las llaves de ${r.clientName} funcionan de nuevo.`,
            "Reactivar",
            () => actions.reactivate(r.id),
          ),
      });
    } else if (r.status !== "revoked" && r.status !== "pending_validation") {
      items.push({
        label: "Suspender",
        icon: PauseCircle,
        variant: "danger",
        disabled: !canManage,
        onClick: () => setReasonAction({ action: "suspend", row: r }),
      });
    }
    if (r.status !== "revoked" && r.status !== "pending_validation") {
      items.push({
        label: "Revocar definitivamente",
        icon: Ban,
        variant: "danger",
        disabled: !canManage,
        onClick: () => setReasonAction({ action: "revoke", row: r }),
      });
    }
    return items;
  };

  const requests24h = all.reduce((s, r) => s + r.requests24h, 0);
  const errors24h = all.reduce((s, r) => s + r.errors24h, 0);

  return (
    <PermissionGuard recurso="apis_externas">
      <div className="fin">
        <header className="fin-top">
          <div>
            <h1>APIs externas</h1>
            <div className="fin-sub">
              Clientes que integran su ERP, CRM o sistema contable con MoliPay: solicitudes,
              credenciales y estado
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="fin-btn ghost"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
            >
              <RotateCcw size={14} className={query.isFetching ? "animate-spin" : ""} /> Actualizar
            </button>
            {canManage && (
              <button type="button" className="fin-btn" onClick={() => setEnableOpen(true)}>
                <Plus size={14} /> Habilitar API a un cliente
              </button>
            )}
          </div>
        </header>

        <KpiGrid cols={5}>
          <Kpi label="Clientes con API" value={String(all.length)} sub="Todas las integraciones" />
          <Kpi
            label="Solicitudes"
            value={String(requests.length)}
            sub={`${count("pending_validation")} de acceso · ${count("pending_production")} de pase`}
            tone={requests.length ? "dn" : undefined}
          />
          <Kpi
            label="En homologación"
            value={String(count("sandbox"))}
            sub="Probando sin dinero real"
          />
          <Kpi
            label="En producción"
            value={String(count("production"))}
            sub="Operando con dinero real"
          />
          <Kpi
            label="Llamadas 24 h"
            value={requests24h.toLocaleString("es-AR")}
            sub={`${errors24h.toLocaleString("es-AR")} con error`}
            tone={errors24h > 0 ? "dn" : undefined}
          />
        </KpiGrid>

        {requests.length > 0 && (
          <section className="fin-card mb-4 !p-0">
            <div className="border-b border-[color:var(--fin-row)] px-5 py-3">
              <h3>Solicitudes para revisar</h3>
              <div className="fin-hint !mb-0">
                Acceso nuevo (pasa a Homologación) o pase a Producción (opera con dinero real)
              </div>
            </div>
            <ul className="divide-y divide-[color:var(--fin-row)]">
              {requests.map((r) => {
                const isAccess = r.status === "pending_validation";
                const notes = isAccess ? r.accessRequestNotes : r.productionRequestNotes;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <b className="text-[14px]">{r.clientName}</b>
                        <FinBadge tone="warn">{isAccess ? "ACCESO" : "PASE A PRODUCCIÓN"}</FinBadge>
                      </div>
                      <div className="text-xs text-[color:var(--fin-mut)]">
                        {r.legajo} · CUIT {r.taxId} · pedido el{" "}
                        {formatDateTime(isAccess ? r.accessRequestedAt : r.productionRequestedAt)}
                      </div>
                      {notes && <div className="mt-1 text-[12.5px]">“{notes}”</div>}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="fin-btn ghost"
                        onClick={() => setDetailId(r.id)}
                      >
                        <Eye size={14} /> Ver
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            className="fin-btn red"
                            onClick={() =>
                              setReasonAction({
                                action: isAccess ? "rejectAccess" : "reject",
                                row: r,
                              })
                            }
                          >
                            <XCircle size={14} /> Rechazar
                          </button>
                          <button
                            type="button"
                            className="fin-btn"
                            onClick={() =>
                              void (isAccess ? approveAccess(r) : approveProduction(r))
                            }
                          >
                            <CheckCircle2 size={14} /> Aprobar
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="fin-card mb-4 flex flex-wrap items-end gap-3 !py-3">
          <div className="min-w-[240px] flex-1 sm:max-w-[380px]">
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
              Buscar
            </div>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--fin-mut)]"
              />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cliente, legajo o CUIT"
                className="fin-input w-full !pl-9"
              />
            </div>
          </div>
          <div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
              Estado
            </div>
            <div className="fin-seg" role="group" aria-label="Estado">
              <button
                type="button"
                className={statusFilter === "" ? "on" : ""}
                onClick={() => setStatusFilter("")}
              >
                Todos ({all.length})
              </button>
              {INTEGRATION_STATUS_FILTER.filter((s) => count(s) > 0).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={statusFilter === s ? "on" : ""}
                  onClick={() => setStatusFilter(s)}
                >
                  {INTEGRATION_STATUS_LABEL[s]} ({count(s)})
                </button>
              ))}
            </div>
          </div>
        </section>

        {query.isPending ? (
          <LoadingBlock label="Cargando integraciones…" />
        ) : query.isError ? (
          <StatusMessage
            kind={
              isAppError(query.error) && query.error.kind === "permission" ? "permission" : "error"
            }
            errorTitle="Ocurrió un error al cargar las credenciales"
            message={userMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : rows.length === 0 ? (
          <StatusMessage
            kind="empty"
            message={
              all.length
                ? "No hay integraciones con ese filtro."
                : "Ningún cliente tiene la API todavía. Usá «Habilitar API a un cliente» o esperá su solicitud desde el portal."
            }
          />
        ) : (
          <section className="fin-card !p-0">
            <div className="overflow-x-auto">
              <table className="fin-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th className="left">Estado</th>
                    <th className="left">API key</th>
                    <th>Último uso</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    // Una sola llave visible: la de Produccion si existe, si no la de Homologacion.
                    const key =
                      r.keys.find((k) => k.environment === "production") ?? r.keys[0] ?? null;
                    const issues = r.errors24h + r.failedWebhooks;
                    return (
                      <tr key={r.id} className="cursor-pointer" onClick={() => setDetailId(r.id)}>
                        <td className="wrap">
                          <b>{r.clientName}</b>
                          <div className="text-[11px] text-[color:var(--fin-mut)]">{r.legajo}</div>
                        </td>
                        <td className="left">
                          <span
                            title={
                              r.status === "suspended" && r.suspensionReason
                                ? r.suspensionReason
                                : STATUS_HINT[r.status]
                            }
                          >
                            <FinBadge tone={STATUS_TONE[r.status]}>
                              {INTEGRATION_STATUS_LABEL[r.status].toUpperCase()}
                            </FinBadge>
                          </span>
                        </td>
                        <td className="left" onClick={(e) => e.stopPropagation()}>
                          {key ? (
                            <span className="inline-flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-[color:var(--fin-mut)]">
                                {ENVIRONMENT_LABEL[key.environment]}
                              </span>
                              <ApiKeyValue value={key.apiKey} short />
                            </span>
                          ) : (
                            <span className="text-xs text-[color:var(--fin-mut)]">
                              {r.status === "pending_validation" || r.status === "revoked"
                                ? "—"
                                : "Sin generar"}
                            </span>
                          )}
                        </td>
                        <td className="text-xs">
                          {r.lastUsedAt ? formatDateTime(r.lastUsedAt) : "Nunca"}
                          {issues > 0 && (
                            <div
                              className="text-[11px] text-[color:var(--fin-bad)]"
                              title="Errores en las últimas 24 h y webhooks fallidos"
                            >
                              ● {issues} con error
                            </div>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <ActionsDropdown actions={rowActions(r)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {detailId && (
        <IntegrationDetailModal
          integrationId={detailId}
          canManage={canManage}
          onClose={() => setDetailId(null)}
        />
      )}

      <EnableApiDialog open={enableOpen} onClose={() => setEnableOpen(false)} />

      <ReasonDialog
        open={!!reasonAction}
        title={reasonAction ? REASON_ACTION_COPY[reasonAction.action].title : ""}
        description={
          reasonAction
            ? reasonActionDescription(reasonAction.action, reasonAction.row.clientName)
            : ""
        }
        submitLabel={reasonAction ? REASON_ACTION_COPY[reasonAction.action].submitLabel : ""}
        placeholder={
          reasonAction?.action === "suspend"
            ? "Ej.: revisión de compliance por operaciones inusuales"
            : ""
        }
        onSubmit={runReasonAction}
        onClose={() => setReasonAction(null)}
      />
    </PermissionGuard>
  );
}
