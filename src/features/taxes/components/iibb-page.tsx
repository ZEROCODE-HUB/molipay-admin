import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QK_SEGMENTS, listSegments } from "@/features/taxes/iibb-reports.supabase";
import { QK_REGISTRIES, listRegistriesIibb } from "@/features/taxes/iibb-registry.supabase";
import { NEEDS_ACTION, monthEnCurso, segmentState } from "@/features/taxes/tax-reports.rules";
import { useCan } from "@/features/rbac/rbac.hooks";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { FileArchive, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/shared/ui/page-header";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { SegmentConfigDialog } from "./segment-config-dialog";
import { GenerateReportDialog } from "./generate-report-dialog";
import { IibbSegmentPanel } from "./iibb-segment-panel";
import { IIBB_REPORTS_ACTIONS_ID, IibbReportsTable } from "./iibb-reports-table";
import { FilingExportsLog } from "./filing-exports-log";
import { LoadRegistryDialog } from "./load-registry-dialog";
import { RegistriesManagement } from "./registries-management";

type TabKey = "padrones" | "presentaciones" | "auditoria";

const TABS: { key: TabKey; label: string }[] = [
  { key: "padrones", label: "Padrones" },
  { key: "presentaciones", label: "Presentaciones" },
  { key: "auditoria", label: "Auditoría" },
];

/** Ingresos Brutos en 3 pestanias: padrones, presentaciones y auditoria. */
export function IibbPage() {
  const { can } = useCan();
  const canEdit = can("crear", "impuestos");
  const [tab, setTab] = useState<TabKey>("presentaciones");
  const [load, setLoad] = useState(false);
  const [pick, setPick] = useState(false);
  const [tiersOpen, setTiersOpen] = useState(false);
  const [open, setOpen] = useState<{ periodo: string; tramo: number } | null>(null);

  // Lo que pide atencion, a la vista en cada pestania.
  const registries = useQuery({ queryKey: QK_REGISTRIES, queryFn: listRegistriesIibb });
  const segments = useQuery({ queryKey: [...QK_SEGMENTS, 3], queryFn: () => listSegments(3) });
  const period = monthEnCurso();
  const missingRegistry =
    registries.isSuccess &&
    !registries.data.some(
      (r) =>
        r.estado === "Vigente" && r.periodo === period && (r.organismo ?? "SIRCUPA") === "SIRCUPA",
    );
  const pending = (segments.data ?? []).filter((x) =>
    NEEDS_ACTION.includes(segmentState(x)),
  ).length;
  const alert: Partial<Record<TabKey, string>> = {
    padrones: missingRegistry ? "Falta" : undefined,
    presentaciones: pending > 0 ? String(pending) : undefined,
  };

  return (
    <PermissionGuard recurso="impuestos">
      <PageHeader
        large
        title="Ingresos Brutos"
        description="Padrón SIRCUPA y reporte de retenciones por tramo"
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
              {alert[t.key] && (
                <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                  {alert[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="p-5">
          {tab === "padrones" && (
            <RegistriesManagement puedeEditar={canEdit} onCargar={() => setLoad(true)} />
          )}
          {tab === "presentaciones" && (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display font-medium text-base">Presentaciones</h3>
                  <p className="text-sm text-muted-foreground">
                    Reporte por período y tramo: se descarga el .zip y se presenta en SIRCUPA
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <BtnOutline onClick={() => setTiersOpen(true)}>
                    <SlidersHorizontal size={14} /> Tramos
                  </BtnOutline>
                  <div id={IIBB_REPORTS_ACTIONS_ID} className="contents" />
                  <BtnPrimary onClick={() => setPick(true)}>
                    <FileArchive size={14} /> Generar reporte
                  </BtnPrimary>
                </div>
              </div>
              <IibbReportsTable onOpen={(periodo, tramo) => setOpen({ periodo, tramo })} />
            </>
          )}
          {tab === "auditoria" && (
            <>
              <div className="mb-4">
                <h3 className="font-display font-medium text-base">Auditoría</h3>
                <p className="text-sm text-muted-foreground">
                  Cada exportación queda registrada con usuario, fecha y versión. No se puede
                  editar.
                </p>
              </div>
              <FilingExportsLog />
            </>
          )}
        </div>
      </section>

      {load && <LoadRegistryDialog onClose={() => setLoad(false)} />}
      {pick && (
        <GenerateReportDialog
          onClose={() => setPick(false)}
          onPick={(periodo, tramo) => {
            setPick(false);
            setOpen({ periodo, tramo });
          }}
        />
      )}
      {tiersOpen && <SegmentConfigDialog canEdit={canEdit} onClose={() => setTiersOpen(false)} />}

      {open && (
        <IibbSegmentPanel
          key={`${open.periodo}:${open.tramo}`}
          periodo={open.periodo}
          tramo={open.tramo}
          puedeEditar={canEdit}
          onClose={() => setOpen(null)}
        />
      )}
    </PermissionGuard>
  );
}
