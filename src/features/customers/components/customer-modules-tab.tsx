import { userMessage } from "@/shared/lib/errors";
import { Eye, Globe, Inbox, Landmark, Link2, RefreshCw } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { formatMoney } from "@/shared/lib/format";
import { SectionCard } from "./customer-detail-parts";
import { Segmented } from "@/shared/ui/segmented";
import { TableSkeleton } from "@/shared/ui/table-skeleton";
import { ApiUsersInline } from "./api-users-inline";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

export function CustomerModulesTab({
  activeTab,
  modulesQuery,
  customerApiUsersQuery,
  setModulesSub,
  modulesSub,
  merchantsPst,
  setPstOpen,
  linksPayment,
  setLinksOpen,
  apiQuantityReal,
  legajo,
  setApiDetailId,
}: Pick<
  CustomerDetailPageVm,
  | "activeTab"
  | "modulesQuery"
  | "customerApiUsersQuery"
  | "setModulesSub"
  | "modulesSub"
  | "merchantsPst"
  | "setPstOpen"
  | "linksPayment"
  | "setLinksOpen"
  | "apiQuantityReal"
  | "legajo"
  | "setApiDetailId"
>) {
  return (
    <>
      {activeTab === "modulos" && (
        <SectionCard
          title="Módulos y productos"
          actions={
            <button
              type="button"
              onClick={() => {
                modulesQuery.refetch();
                customerApiUsersQuery.refetch();
              }}
              className="inline-flex items-center gap-1 h-8 rounded-md border border-input px-2 text-xs font-medium text-foreground hover:bg-muted"
            >
              <RefreshCw size={13} /> Recargar
            </button>
          }
        >
          {modulesQuery.isLoading ? (
            <TableSkeleton columns={3} rows={4} label="Cargando módulos…" />
          ) : modulesQuery.isError ? (
            <p className="text-sm text-red-600">{userMessage(modulesQuery.error)}</p>
          ) : (
            <div>
              {/* Sub-tabs */}
              <Segmented
                className="mb-4"
                value={modulesSub}
                onChange={setModulesSub}
                options={[
                  { key: "pct", label: "PCT", icon: Landmark },
                  { key: "links", label: "Links de pago", icon: Link2 },
                  { key: "api", label: "API externa", icon: Globe },
                ]}
              />

              {/* PCT sub-tab */}
              {modulesSub === "pct" && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <div className="text-xs font-medium text-muted-foreground mb-2">
                      Comercios vinculados
                    </div>
                    <div className="text-2xl font-medium tabular-nums">{merchantsPst.length}</div>
                    {merchantsPst.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        No se encontró comercio PCT asociado por email o legajo.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {merchantsPst.length} comercio(s) PCT vinculado(s) a este cliente.
                      </p>
                    )}
                  </div>
                  {merchantsPst.length > 0 ? (
                    <div className="overflow-x-auto rounded-lg border border-border bg-card">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="px-4 py-2.5">Comercio</th>
                            <th className="px-4 py-2.5">Email</th>
                            <th className="px-4 py-2.5">Legajo</th>
                            <th className="px-4 py-2.5 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {merchantsPst.map((c) => (
                            <tr key={c.id} className="border-b border-border last:border-b-0">
                              <td className="px-4 py-2.5 font-medium">{c.nombre}</td>
                              <td className="px-4 py-2.5 text-muted-foreground">
                                {c.email ?? "—"}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs">
                                {c.legajo_comercio ?? "—"}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPstOpen(true)}
                                  className="inline-flex items-center gap-1 h-8 rounded-md border border-input px-2 text-xs font-medium text-foreground hover:bg-muted"
                                >
                                  <Eye size={13} /> Ver detalle
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-8 text-sm text-muted-foreground">
                      <Inbox size={22} />
                      <p>No se encontró comercio PCT asociado por email o legajo.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Links de pago sub-tab */}
              {modulesSub === "links" && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <div className="text-xs font-medium text-muted-foreground mb-2">
                      Comercios vinculados
                    </div>
                    <div className="text-2xl font-medium tabular-nums">{linksPayment.length}</div>
                    {linksPayment.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Sin comercios vinculados con links de pago.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {linksPayment.length} comercio(s) con links de pago activos.
                      </p>
                    )}
                    {linksPayment.some((l) => l.estado === "Pendiente") && (
                      <p className="mt-2 text-xs font-medium text-amber-700">
                        {linksPayment.filter((l) => l.estado === "Pendiente").length} comercio(s)
                        pendiente(s) de aprobación.
                      </p>
                    )}
                  </div>
                  {linksPayment.length > 0 ? (
                    <div className="overflow-x-auto rounded-lg border border-border bg-card">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="px-4 py-2.5">Comercio</th>
                            <th className="px-4 py-2.5">URL</th>
                            <th className="px-4 py-2.5 text-right">Monto</th>
                            <th className="px-4 py-2.5">Estado</th>
                            <th className="px-4 py-2.5 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {linksPayment.map((l) => (
                            <tr key={l.id} className="border-b border-border last:border-b-0">
                              <td className="px-4 py-2.5 font-medium">{l.comercio_nombre}</td>
                              <td className="px-4 py-2.5">
                                {l.url ? (
                                  <a
                                    href={l.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs font-medium text-primary break-all hover:underline"
                                  >
                                    {l.url.length > 40 ? l.url.slice(0, 40) + "…" : l.url}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums">
                                {l.monto != null ? formatMoney(l.monto) : "—"}
                              </td>
                              <td className="px-4 py-2.5">
                                <Badge
                                  tone={
                                    l.estado === "Activo"
                                      ? "success"
                                      : l.estado === "Pendiente"
                                        ? "warn"
                                        : "neutral"
                                  }
                                >
                                  {l.estado ?? "—"}
                                </Badge>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setLinksOpen(true)}
                                  className="inline-flex items-center gap-1 h-8 rounded-md border border-input px-2 text-xs font-medium text-foreground hover:bg-muted"
                                >
                                  <Eye size={13} /> Ver detalle
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-8 text-sm text-muted-foreground">
                      <Inbox size={22} />
                      <p>Sin links de pago vinculados.</p>
                    </div>
                  )}
                </div>
              )}

              {/* API externa sub-tab */}
              {modulesSub === "api" && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <div className="text-xs font-medium text-muted-foreground mb-2">
                      Usuarios asociados
                    </div>
                    <div className="text-2xl font-medium tabular-nums">{apiQuantityReal}</div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {apiQuantityReal === 0
                        ? "Sin vínculos de API externa para este cliente."
                        : `${apiQuantityReal} usuario(s) API vinculado(s) a este cliente.`}
                    </p>
                    {customerApiUsersQuery.isError && (
                      <p className="mt-1 text-xs text-amber-700">
                        No se pudo cargar desde Supabase (fallback a cliente_modulos).
                      </p>
                    )}
                  </div>
                  <ApiUsersInline legajo={legajo} onVerDetalle={(id) => setApiDetailId(id)} />
                </div>
              )}
            </div>
          )}
        </SectionCard>
      )}
    </>
  );
}
