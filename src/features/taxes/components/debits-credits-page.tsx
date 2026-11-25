import { useState } from "react";
import { StatusMessage } from "@/shared/ui/status-message";
import { Pagination } from "@/shared/ui/pagination";
import { DebitsCreditsPanel } from "./debits-credits-panel";
import { useDebitsCreditsPage } from "./use-debits-credits-page";
import { userMessage } from "@/shared/lib/errors";
import { ActionsDropdown } from "@/shared/ui/actions-dropdown";
import { CalendarClock, Plus } from "lucide-react";
import { DataTable } from "@/shared/ui/data-table";
import { Badge } from "@/shared/ui/badge";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { PageHeader } from "@/shared/ui/page-header";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { PAGE_SIZE } from "@/features/taxes/debits-credits.rules";
import { TarjetaAction } from "./debits-credits-parts";
import { NewExemptionDialog } from "./new-exemption-dialog";
import { VerifyOverduesDialog } from "./verify-overdues-dialog";
import { DetailExemption } from "./detail-exemption";
import { DycFilings } from "./dyc-filings";

type TabKey = "exenciones" | "presentaciones";

const TABS: { key: TabKey; label: string }[] = [
  { key: "exenciones", label: "Exenciones" },
  { key: "presentaciones", label: "Presentaciones" },
];

// ---------------------------------------------------------------------------
// Pagina
// ---------------------------------------------------------------------------

export function DebitsCreditsPage() {
  const vm = useDebitsCreditsPage();
  const [tab, setTab] = useState<TabKey>("exenciones");
  const {
    canCreate,
    canUpdate,
    page,
    setPage,
    query,
    nueva,
    setNew,
    verify,
    setVerify,
    detail,
    setDetail,
    refresh,
    getActions,
    columns,
    rows,
    total,
    totalPages,
    nOverdues,
  } = vm;

  return (
    <PermissionGuard recurso="impuestos">
      <PageHeader
        large
        title="Débitos y Créditos"
        description="Exenciones por CUIT y presentaciones en ARCA"
      />

      <section className="bg-card border rounded-lg">
        <div className="flex gap-1 overflow-x-auto border-b px-3">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.key
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="p-5">
          {tab === "presentaciones" && <DycFilings canEdit={canCreate} />}
          {tab === "exenciones" && (
            <>
              <div className="grid gap-4 md:grid-cols-3 mb-6">
                <TarjetaAction
                  titulo="Alta manual de exenciones"
                  texto="Crea una exención por CUIT e impuesto. Si elegís Ambos, se crean dos altas: entrantes y salientes."
                >
                  <BtnPrimary onClick={() => setNew(true)} disabled={!canCreate}>
                    <Plus size={14} /> Nueva exención
                  </BtnPrimary>
                </TarjetaAction>
                <TarjetaAction
                  titulo="Verificar vencidas"
                  texto="Lista las exenciones activas con la vigencia vencida y las pasa a inactivas. El cálculo ya no las aplica."
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <BtnOutline onClick={() => setVerify(true)} disabled={!canUpdate}>
                      <CalendarClock size={14} /> Verificar vencidas
                    </BtnOutline>
                    {nOverdues > 0 && <Badge tone="danger">{nOverdues} vencida(s) activas</Badge>}
                  </div>
                </TarjetaAction>
                <TarjetaAction
                  titulo="Sync retroactivo"
                  texto="Devolver lo retenido antes de cargar un certificado con fecha pasada (preview y aplicar)."
                >
                  <div className="flex items-center gap-2">
                    <BtnOutline disabled>Ver preview</BtnOutline>
                    <Badge tone="neutral">Próximamente</Badge>
                  </div>
                </TarjetaAction>
              </div>

              <h3 className="font-display font-medium text-base mb-3">Exenciones</h3>
              <DebitsCreditsPanel {...vm} />

              {query.isError ? (
                <StatusMessage
                  kind="error"
                  message={userMessage(query.error)}
                  onRetry={() => query.refetch()}
                />
              ) : !query.isLoading && rows.length === 0 ? (
                <StatusMessage
                  kind="empty"
                  message="No hay exenciones que coincidan con los filtros."
                />
              ) : (
                <>
                  <DataTable
                    loading={query.isLoading}
                    refreshing={query.isFetching && !query.isLoading}
                    columns={columns}
                    data={rows}
                    keyExtractor={(e) => e.id}
                    pageSize={PAGE_SIZE}
                    showGlobalFilter={false}
                    showDownloadButton={false}
                    actions={(e) => <ActionsDropdown actions={getActions(e)} />}
                  />
                  <Pagination
                    variant="compact"
                    page={page + 1}
                    totalPages={totalPages}
                    total={total}
                    countLabel="exención(es)"
                    disabled={query.isFetching}
                    onPageChange={(p) => setPage(p - 1)}
                  />
                </>
              )}
            </>
          )}
        </div>
      </section>

      {nueva && <NewExemptionDialog onClose={() => setNew(false)} onCreada={refresh} />}
      {verify && <VerifyOverduesDialog onClose={() => setVerify(false)} onHecho={refresh} />}
      {detail && <DetailExemption e={detail} onClose={() => setDetail(null)} />}
    </PermissionGuard>
  );
}
