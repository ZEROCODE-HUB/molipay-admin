import { useQuery } from "@tanstack/react-query";
import { QK_EXPORTS, listExports, type FilingExport } from "@/features/taxes/iibb-reports.supabase";
import { userMessage } from "@/shared/lib/errors";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { money } from "@/features/taxes/components/iibb-normalization";
import { fmtCreacion, tierLabel } from "@/features/taxes/tax-reports.rules";

const KIND_LABEL = { zip: "ZIP SIRCUPA", txt: "TXT", csv: "Detalle CSV" } as const;

/** Auditoria de exportaciones de reportes de IIBB: quien, cuando y que version. No se edita. */
export function FilingExportsLog() {
  const q = useQuery({ queryKey: QK_EXPORTS, queryFn: () => listExports() });

  const columns: Column<FilingExport>[] = [
    {
      key: "fecha",
      label: "Fecha y hora",
      render: (e) => <span className="text-xs whitespace-nowrap">{fmtCreacion(e.fecha)}</span>,
    },
    {
      key: "usuario",
      label: "Usuario",
      render: (e) => <span className="text-xs">{e.usuario ?? "—"}</span>,
    },
    {
      key: "tramo",
      label: "Tramo",
      render: (e) => (
        <span className="text-xs">
          <span className="font-mono">{e.periodo}</span> · {tierLabel(e.tramo)}
        </span>
      ),
    },
    {
      key: "version",
      label: "Version",
      render: (e) => (
        <span className="text-xs">
          v{e.version}
          {!e.vigente && <span className="text-muted-foreground"> (reemplazada)</span>}
        </span>
      ),
    },
    {
      key: "archivo",
      label: "Archivo",
      render: (e) => <span className="text-xs">{KIND_LABEL[e.archivo]}</span>,
    },
    {
      key: "total",
      label: "Retenido",
      render: (e) => (
        <span className="font-mono text-xs tabular-nums">{money(e.totalRetenido)}</span>
      ),
    },
  ];

  return q.isError ? (
    <p className="text-sm text-red-700">{userMessage(q.error)}</p>
  ) : (
    <DataTable
      columns={columns}
      data={q.data ?? []}
      keyExtractor={(e) => e.id}
      pageSize={15}
      showGlobalFilter={false}
      showDownloadButton={false}
      loading={q.isLoading}
      refreshing={q.isFetching && !q.isLoading}
      emptyMessage="Todavía no hay descargas."
    />
  );
}
