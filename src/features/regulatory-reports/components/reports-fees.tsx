import { DataTable, type Column } from "@/shared/ui/data-table";
import { Badge } from "@/shared/ui/badge";
import { downloadXlsx } from "@/shared/lib/download";
import { Download } from "lucide-react";
import { type Fee } from "@/features/regulatory-reports/reports.types";
import { useFees } from "@/features/regulatory-reports/reports.hooks";
import { ManualTaskButton } from "./manual-task-button";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";

export function ReportsFees() {
  const { data = [], isLoading, error, refetch } = useFees(12);
  const columns: Column<Fee>[] = [
    {
      key: "periodo",
      label: "Periodo",
      filterable: "date",
      sortable: true,
      render: (r) => (
        <span className="font-mono tabular-nums">
          {r.periodo}
          {r.enCurso ? (
            <Badge tone="warn" className="ml-1.5">
              En curso
            </Badge>
          ) : null}
        </span>
      ),
    },
    { key: "tipo", label: "Tipo", filterable: true, render: (r) => r.tipo },
    {
      key: "cantidad",
      label: "Cantidad",
      filterable: true,
      sortable: true,
      render: (r) => r.cantidad.toLocaleString(),
    },
    {
      key: "monto",
      label: "Monto operado",
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{formatMoney(r.monto)}</span>,
    },
    {
      key: "comision",
      label: "Comision",
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{formatMoney(r.comision)}</span>,
    },
    {
      key: "iva",
      label: "IVA",
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{formatMoney(r.iva)}</span>,
    },
    {
      key: "xls",
      label: "XLS",
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            downloadXlsx(`comisiones_${r.periodo}_${r.tipo}.xlsx`, [
              {
                periodo: r.periodo,
                tipo: r.tipo,
                cantidad: r.cantidad,
                monto: r.monto,
                comision: r.comision,
                iva: r.iva,
              },
            ])
          }
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <Download size={14} /> XLS
        </button>
      ),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Badge tone="warn">Reporte en curso</Badge>
        <span>
          Los períodos marcados como "En curso" corresponden al mes actual y reflejan las comisiones
          acumuladas hasta ahora. Al finalizar el mes se genera el reporte definitivo.
        </span>
        <span className="ml-auto shrink-0">
          <ManualTaskButton
            task="mensual"
            label="Cerrar mes anterior"
            onDone={() => void refetch()}
          />
        </span>
      </div>
      {error ? <p className="text-sm text-red-600">{userMessage(error)}</p> : null}
      {isLoading ? <p className="text-sm text-muted-foreground">Cargando comisiones…</p> : null}
      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(r) => r.periodo + r.tipo}
        pageSize={10}
        showDownloadButton={false}
      />
    </div>
  );
}
