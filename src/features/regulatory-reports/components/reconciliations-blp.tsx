import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { userMessage } from "@/shared/lib/errors";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Download, Plus } from "lucide-react";
import { type BlpFile } from "@/features/regulatory-reports/reports.types";
import { useBlpFiles } from "@/features/regulatory-reports/reports.hooks";
import { BlpNoRequiereModal, downloadBlpDetail } from "./reports-parts";
import { BlpAnalysisModal } from "./blp-analysis-modal";
import { toast } from "sonner";
import { downloadText } from "@/shared/lib/download";
import { buildSampleSettlement } from "@/features/payment-links/settlement-sample";

/** Liquidacion de Payway de prueba con las ventas reales sin liquidar. */
async function downloadSample() {
  try {
    const r = await buildSampleSettlement();
    if (!r) {
      toast.error("No hay ventas con tarjeta de los últimos 60 días con número de establecimiento");
      return;
    }
    downloadText(r.filename, r.content, "text/csv;charset=utf-8");
    toast.success(
      `Archivo de prueba: ${r.renglones} renglones con ventas reales. Importalo en "Cargar nuevo archivo".`,
    );
  } catch (e) {
    toast.error(userMessage(e));
  }
}

/**
 * Archivos de liquidacion Payway ya importados (Link de Pago → Liquidaciones).
 * La carga se hace alla: es la que concilia cada renglon con su lote.
 */
export function ReconciliationsBLP() {
  const navigate = useNavigate();
  const { data = [], isLoading, error } = useBlpFiles();
  const [analysisTarget, setAnalysisTarget] = useState<BlpFile | null>(null);
  const [noRequiere, setNoRequiere] = useState<string | null>(null);

  const openAnalysis = (r: BlpFile) => {
    if (r.renglones > 0) setAnalysisTarget(r);
    else setNoRequiere(r.archivo);
  };

  const columns: Column<BlpFile>[] = [
    {
      key: "archivo",
      label: "Nombre del archivo",
      filterable: true,
      render: (r) => <span className="font-mono text-xs">{r.archivo}</span>,
    },
    {
      key: "fecha",
      label: "Fecha",
      filterable: "date",
      render: (r) => <span className="font-mono tabular-nums">{r.fecha}</span>,
    },
    {
      key: "accion",
      label: "Accion",
      render: (r) => (
        <div className="flex items-center gap-1">
          <BtnOutline className="h-7 text-xs px-3" onClick={() => void downloadBlpDetail(r)}>
            <Download size={14} /> Descargar
          </BtnOutline>
          <BtnOutline className="h-7 text-xs px-3" onClick={() => openAnalysis(r)}>
            Analizar
          </BtnOutline>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <p className="text-sm text-muted-foreground">
          Conciliación de archivos Payway (pagos y liquidaciones) por Link de Pago.
        </p>
        <div className="flex items-center gap-2">
          <BtnOutline type="button" className="h-9 text-sm" onClick={() => void downloadSample()}>
            <Download size={14} /> Descargar archivo de prueba
          </BtnOutline>
          <BtnPrimary
            type="button"
            className="h-9 text-sm"
            onClick={() => void navigate({ to: "/admin/comercios/link-pago/liquidaciones" })}
          >
            <Plus size={14} /> Cargar nuevo archivo
          </BtnPrimary>
        </div>
      </div>

      {error ? <p className="text-sm text-red-600 mb-3">{userMessage(error)}</p> : null}
      {isLoading ? <p className="text-sm text-muted-foreground mb-3">Cargando archivos…</p> : null}

      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(r) => r.id}
        pageSize={10}
        showDownloadButton={false}
      />

      {noRequiere && (
        <BlpNoRequiereModal archivo={noRequiere} onClose={() => setNoRequiere(null)} />
      )}
      {analysisTarget && (
        <BlpAnalysisModal archivo={analysisTarget} onClose={() => setAnalysisTarget(null)} />
      )}
    </div>
  );
}
