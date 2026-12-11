import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/shared/ui/modal";
import { BtnOutline } from "@/shared/ui/button";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { downloadXlsx } from "@/shared/lib/download";
import { Download } from "lucide-react";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { useBusinessUnits } from "@/features/regulatory-reports/reports.hooks";
import { type BlpFile, type UnidadNegocio } from "@/features/regulatory-reports/reports.types";
import { listBlpLines } from "@/features/regulatory-reports/reports.supabase";

export function BlpNoRequiereModal({
  archivo: file,
  onClose,
}: {
  archivo: string;
  onClose: () => void;
}) {
  return (
    <Modal open onClose={onClose} size="custom" className="max-w-md">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="p-6">
          <h3 className="font-display font-medium text-lg">Análisis de conciliación</h3>
          <p className="text-sm text-muted-foreground mt-3">
            El archivo <span className="font-mono">{file}</span> no requiere análisis.
          </p>
          <div className="mt-5 flex justify-end">
            <BtnOutline className="h-9 text-sm px-3" onClick={onClose}>
              Cerrar
            </BtnOutline>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** Excel con todos los renglones del archivo importado. */
export async function downloadBlpDetail(file: BlpFile) {
  try {
    const rows = await listBlpLines(file.id);
    if (rows.length === 0) {
      toast.error("El archivo no tiene renglones");
      return;
    }
    downloadXlsx(file.archivo.replace(/\.(csv|xlsx?|txt)$/i, "") + "_detalle.xlsx", rows, {
      sheetName: "Liquidación",
    });
  } catch (e) {
    toast.error(userMessage(e));
  }
}

export function ReportUnidadNegocio() {
  const now = new Date();
  const [period, setPeriod] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
  );
  const { data = [], isLoading, error } = useBusinessUnits(period);
  const excel = (r: UnidadNegocio) => ({
    Periodo: period,
    "Unidad de negocio": r.unidad,
    Operaciones: r.operaciones,
    "Genera MoliPay": r.generaMoliPay,
    "Corresponde PayWay": r.payWay,
    Neto: r.neto,
    Impuestos: r.impuestos,
    "Total operado": r.volumen,
  });
  const columns: Column<UnidadNegocio>[] = [
    {
      key: "unidad",
      label: "Unidad de negocio",
      filterable: true,
      render: (r) => <span className="font-medium">{r.unidad}</span>,
    },
    {
      key: "generaMoliPay",
      label: "Genera MoliPay",
      render: (r) => (
        <span className="font-mono text-emerald-700">{formatMoney(r.generaMoliPay)}</span>
      ),
    },
    {
      key: "payWay",
      label: "Corresponde PayWay",
      render: (r) => <span className="font-mono">{formatMoney(r.payWay)}</span>,
    },
    {
      key: "neto",
      label: "Neto",
      render: (r) => <span className="font-mono font-medium">{formatMoney(r.neto)}</span>,
    },
    {
      key: "impuestos",
      label: "Impuestos",
      render: (r) => <span className="font-mono">{formatMoney(r.impuestos)}</span>,
    },
    {
      key: "volumen",
      label: "Total",
      render: (r) => <span className="font-mono font-medium">{formatMoney(r.volumen)}</span>,
    },
    {
      key: "xls",
      label: "XLS",
      render: (r) => (
        <button
          onClick={() => downloadXlsx(`unidad_${r.unidad}_${period}.xlsx`, [excel(r)])}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <Download size={14} /> XLS
        </button>
      ),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Análisis por unidad de negocio — cuánto deja cada unidad (MoliPay vs PayWay vs neto).
        </p>
        <input
          type="month"
          aria-label="Período"
          value={period}
          onChange={(e) => e.target.value && setPeriod(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40 [color-scheme:light] dark:[color-scheme:dark]"
        />
      </div>
      {error ? <p className="text-sm text-red-600">{userMessage(error)}</p> : null}
      {isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : null}
      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(r) => r.unidad}
        pageSize={10}
        showDownloadButton={false}
      />
    </div>
  );
}
