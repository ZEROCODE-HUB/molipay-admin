import { Activity, Ban, Pencil, ShieldAlert } from "lucide-react";
import { formatMoney } from "@/shared/lib/format";
import { ProfileTransaccionalCustomerCard } from "@/features/alerts/components/customer-monitoring-cards";
import { UmbralBlockCustomerCard } from "@/features/alerts/components/umbral-block-customer-card";
import { AlertsTable } from "@/features/alerts/components/alerts-table";
import { BlocksTable } from "@/features/alerts/components/blocks-table";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

export function CustomerRiskTab({
  activeTab,
  setEditRiskOpen,
  riskEffective,
  evaluacionesAnteriores,
  customer,
  setEditProfileOpen,
  setRiskSub,
  riskSub,
  setNewBlock,
}: Pick<
  CustomerDetailPageVm,
  | "activeTab"
  | "setEditRiskOpen"
  | "riskEffective"
  | "evaluacionesAnteriores"
  | "customer"
  | "setEditProfileOpen"
  | "setRiskSub"
  | "riskSub"
  | "setNewBlock"
>) {
  return (
    <>
      {activeTab === "riesgo" && (
        <section className="mt-4">
          {/* === PLAFT: Nivel de Riesgo + Perfil Transaccional === */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
            {/* Tarjeta 1: Nivel de Riesgo PLAFT */}
            <div className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <ShieldAlert size={14} className="text-muted-foreground" /> Nivel de riesgo PLAFT
                </div>
                <button
                  type="button"
                  onClick={() => setEditRiskOpen(true)}
                  className="inline-flex items-center gap-1 h-8 rounded-md border border-input px-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <Pencil size={12} /> {riskEffective ? "Reevaluar" : "Asignar"}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      riskEffective?.nivel === "bajo"
                        ? "bg-emerald-500"
                        : riskEffective?.nivel === "medio"
                          ? "bg-amber-500"
                          : riskEffective?.nivel === "alto"
                            ? "bg-orange-500"
                            : riskEffective?.nivel === "critico"
                              ? "bg-red-600"
                              : "bg-slate-300"
                    }`}
                  />
                  <span className="font-display text-xl font-medium capitalize text-foreground">
                    {riskEffective ? riskEffective.nivel : "Sin evaluar"}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">
                  Vigente desde:{" "}
                  {riskEffective
                    ? new Date(riskEffective.vigente_desde).toLocaleDateString("es-AR")
                    : "—"}
                </div>
              </div>
              <p className="mt-3 text-xs text-foreground">
                {riskEffective?.motivo ??
                  "El cliente no tiene evaluación de riesgo vigente. Completá una evaluación inicial."}
              </p>
              {evaluacionesAnteriores.length > 0 && (
                <details className="mt-3">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                    Historial ({evaluacionesAnteriores.length} evaluación(es) anterior(es))
                  </summary>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {evaluacionesAnteriores.slice(0, 5).map((e) => (
                      <li key={e.id}>
                        <span className="font-medium capitalize text-foreground">{e.nivel}</span>
                        {" · "}
                        {new Date(e.created_at).toLocaleDateString("es-AR")}
                        {" — "}
                        {e.motivo.length > 60 ? `${e.motivo.slice(0, 60)}…` : e.motivo}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>

            <ProfileTransaccionalCustomerCard legajo={customer.legajo} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
            <UmbralBlockCustomerCard legajo={customer.legajo} tipoPersona={customer.tipoPersona} />

            <div className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Activity size={14} className="text-muted-foreground" /> Límites operativos
                  declarados
                </div>
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  className="inline-flex items-center gap-1 h-8 rounded-md border border-input px-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <Pencil size={12} /> Editar
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="text-[11px] text-muted-foreground">Monto máx. transferencia</div>
                  <div className="text-sm font-medium tabular-nums">
                    {customer.limiteTransferencia != null
                      ? formatMoney(customer.limiteTransferencia)
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Ops. diarias máx.</div>
                  <div className="text-sm font-medium tabular-nums">
                    {customer.limiteOpsDiarias ?? "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Monto diario máx.</div>
                  <div className="text-sm font-medium tabular-nums">
                    {customer.limiteMontoDiario != null
                      ? formatMoney(customer.limiteMontoDiario)
                      : "—"}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Datos declarados en la ficha. El motor de alertas usa el perfil transaccional
                esperado y las reglas de Parámetros de alertas/bloqueos.
              </p>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex rounded-md border border-border bg-muted/50 p-0.5"
              role="group"
            >
              {(["alertas", "bloqueos"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={riskSub === k}
                  onClick={() => setRiskSub(k)}
                  className={`h-8 rounded-[5px] px-3 text-xs font-medium transition-colors ${
                    riskSub === k
                      ? "bg-card text-foreground shadow-[0_0_0_1px_var(--color-border)]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {k === "alertas" ? "Alertas" : "Bloqueos"}
                </button>
              ))}
            </div>
            {riskSub === "bloqueos" && (
              <button
                type="button"
                onClick={() => setNewBlock(true)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-input px-2.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Ban size={12} /> Bloquear cuenta
              </button>
            )}
          </div>
          {riskSub === "alertas" ? (
            <AlertsTable legajo={customer.legajo} />
          ) : (
            <BlocksTable legajo={customer.legajo} />
          )}
        </section>
      )}
    </>
  );
}
