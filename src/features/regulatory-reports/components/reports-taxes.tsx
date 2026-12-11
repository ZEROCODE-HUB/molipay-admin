import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Download, FileText, Plus } from "lucide-react";
import { downloadText } from "@/shared/lib/download";
import { FormDialog } from "@/shared/ui/form-dialog";
import { Label, Select } from "@/shared/ui/form-controls";
import { type Tax } from "@/features/regulatory-reports/reports.types";
import {
  TAXES_AVAILABLES,
  generateTxtTax,
  generateXmlTax,
} from "@/features/regulatory-reports/reports.rules";
import { useTaxFilings } from "@/features/regulatory-reports/reports.hooks";
import { userMessage } from "@/shared/lib/errors";

/** Cada impuesto se genera, presenta y paga en su pantalla (con comprobante). */
const TAX_PAGE: Record<string, string> = {
  "Ingresos Brutos": "/admin/comercios/impuestos/ingresos-brutos",
  "Débitos y Créditos": "/admin/comercios/impuestos/debitos-creditos",
};
import { TaxDetailModal } from "./tax-detail-modal";
import { ManualTaskButton } from "./manual-task-button";

export function ReportsTaxes() {
  const navigate = useNavigate();
  const { data = [], isLoading, error, refetch } = useTaxFilings();
  const [detail, setDetail] = useState<Tax | null>(null);
  const [generating, setGenerating] = useState(false);
  const [form, setForm] = useState({ fecha: "", impuesto: "", tramo: "" });

  const goTo = (impuesto: string) => {
    const to = TAX_PAGE[impuesto];
    if (to) void navigate({ to });
  };
  // Presentar y pagar piden comprobante: se hace en la pantalla del impuesto.
  const markFiled = (id: string) => goTo(data.find((d) => d.id === id)?.reporte ?? "");
  const markPaid = markFiled;

  const generateReport = () => {
    if (!form.impuesto) return;
    setGenerating(false);
    goTo(form.impuesto);
  };

  const tramos = [...new Set(data.map((d) => d.tramo))].sort((a, b) =>
    a.localeCompare(b, "es", { numeric: true }),
  );

  const columns: Column<Tax>[] = [
    {
      key: "reporte",
      label: "Impuesto",
      filterable: "enum",
      filterOptions: TAXES_AVAILABLES,
      render: (r) => r.reporte,
    },
    {
      key: "periodo",
      label: "Periodo",
      filterable: true,
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{r.periodo}</span>,
    },
    {
      key: "tramo",
      label: "Tramo",
      filterable: "enum",
      filterOptions: tramos,
      render: (r) => r.tramo,
    },
    {
      key: "creado",
      label: "Fecha de creación",
      filterable: "date",
      render: (r) => <span className="font-mono tabular-nums">{r.creado}</span>,
    },
    {
      key: "presentado",
      label: "Presentado",
      filterable: "enum",
      filterOptions: ["Sí", "No"],
      render: (r) => (
        <Badge tone={r.presentado === "Sí" ? "success" : "danger"}>{r.presentado}</Badge>
      ),
    },
    {
      key: "pagado",
      label: "Pagado",
      filterable: "enum",
      filterOptions: ["Sí", "No"],
      render: (r) => <Badge tone={r.pagado === "Sí" ? "success" : "danger"}>{r.pagado}</Badge>,
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <p className="text-sm text-muted-foreground">
          Reportes de presentación de impuestos por período y tramo.
        </p>
        {error ? <p className="text-sm text-red-600 w-full">{userMessage(error)}</p> : null}
        {isLoading ? <p className="text-sm text-muted-foreground w-full">Cargando…</p> : null}
        <ManualTaskButton
          task="diaria"
          label="Generar tramos cerrados"
          onDone={() => void refetch()}
        />
        <BtnPrimary type="button" className="h-9 text-sm" onClick={() => setGenerating(true)}>
          <Plus size={14} /> Generar reporte
        </BtnPrimary>
      </div>

      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(r) => r.id}
        pageSize={10}
        showDownloadButton={false}
        actions={(r) => (
          <div className="flex items-center gap-1">
            <BtnOutline
              className="h-7 px-2 text-xs"
              onClick={() => setDetail(r)}
              title="Ver detalle"
            >
              <FileText size={14} /> Ver detalle
            </BtnOutline>
            <BtnOutline
              className="h-7 px-2 text-xs"
              onClick={() => downloadText(`${r.reporte}_${r.periodo}.txt`, generateTxtTax(r))}
              title="Descargar TXT"
            >
              <Download size={14} /> TXT
            </BtnOutline>
            <BtnOutline
              className="h-7 px-2 text-xs"
              onClick={() => downloadText(`${r.reporte}_${r.periodo}.xml`, generateXmlTax(r))}
              title="Descargar XML"
            >
              <Download size={14} /> XML
            </BtnOutline>
            <BtnOutline
              className="h-7 px-2 text-xs"
              onClick={() => goTo(r.reporte)}
              title="El .zip oficial se descarga en la pantalla del impuesto"
            >
              <Download size={14} /> ZIP
            </BtnOutline>
          </div>
        )}
      />

      {detail && (
        <TaxDetailModal
          impuesto={detail}
          onClose={() => setDetail(null)}
          onMarcarPresentado={markFiled}
          onMarcarPagado={markPaid}
        />
      )}

      {generating && (
        <FormDialog
          open
          onClose={() => setGenerating(false)}
          title="Generar reporte"
          description="La presentación se genera en la pantalla del impuesto, con su vista previa"
          onSubmit={generateReport}
          submitLabel="Ir a generar"
          size="md"
        >
          <div>
            <Label htmlFor="ri-fecha">Fecha</Label>
            <input
              id="ri-fecha"
              type="date"
              value={form.fecha}
              onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40 [color-scheme:light] dark:[color-scheme:dark]"
            />
          </div>
          <div>
            <Label htmlFor="ri-impuesto">Impuesto para el reporte</Label>
            <Select
              id="ri-impuesto"
              value={form.impuesto}
              onChange={(e) => setForm((f) => ({ ...f, impuesto: e.target.value }))}
            >
              <option value="">Seleccionar impuesto</option>
              {TAXES_AVAILABLES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ri-tramo">Tramo</Label>
            <Select
              id="ri-tramo"
              value={form.tramo}
              onChange={(e) => setForm((f) => ({ ...f, tramo: e.target.value }))}
            >
              <option value="">Seleccionar tramo</option>
              <option value="Tramo 1">Tramo 1</option>
              <option value="Tramo 2">Tramo 2</option>
              <option value="Tramo 3">Tramo 3</option>
            </Select>
          </div>
        </FormDialog>
      )}
    </div>
  );
}
