import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "@/infrastructure/supabase/client";
import {
  createReconciliationFile,
  listReconciliationsFiles,
} from "@/features/payment-links/reconciliations.supabase";
import { toast } from "sonner";
import { parseBankFile } from "@/features/payment-links/reconciliation/parse";
import { userMessage } from "@/shared/lib/errors";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { downloadXlsx } from "@/shared/lib/download";
import { Download, Plus } from "lucide-react";
import { FormDialog } from "@/shared/ui/form-dialog";
import { Input, Label } from "@/shared/ui/form-controls";
import { FileDropzone } from "@/shared/ui/file-dropzone";
import { type Archivo } from "@/features/regulatory-reports/reports.types";
import { reconciliationFilesStorage } from "@/app/dependencies";
import { downloadText } from "@/shared/lib/download";
import { buildSampleStatement } from "@/features/regulatory-reports/reconciliation-sample";

/**
 * Filas del archivo para el Excel. Los archivos que vienen de la base no traen
 * las filas en memoria (antes se descargaba un Excel vacio): se baja el CSV
 * original del storage y se vuelve a leer.
 */
async function rowsForDownload(r: Archivo): Promise<Record<string, unknown>[]> {
  if (r.downloadRows.length > 0) return r.downloadRows;
  let file = r.rawFile ?? null;
  if (!file && r.storagePath) {
    const data = await reconciliationFilesStorage.download(r.storagePath);
    file = new File([data], r.archivo, { type: (data as Blob).type || "text/csv" });
  }
  if (!file) return [];
  const parsed = await parseBankFile(file);
  return parsed.map((b) => ({ ...b.raw, IMPORTE_COELSA: b.importeCoelsa }));
}
import { FILES_INITIALS } from "@/features/regulatory-reports/reports.rules";
import { AnalysisReconciliationModal } from "./analysis-reconciliation-modal";

export function Reconciliations() {
  const [files, setFiles] = useState<Archivo[]>(FILES_INITIALS);
  const [analysisTarget, setAnalysisTarget] = useState<Archivo | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sampling, setSampling] = useState(false);

  // Extracto de prueba con la fecha de carga elegida (o hoy).
  const downloadSample = async () => {
    const today = new Date();
    const day =
      uploadForm.fecha ||
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    setSampling(true);
    try {
      const r = await buildSampleStatement(day);
      downloadText(r.filename, r.content, "text/csv;charset=utf-8");
      setUploadForm((f) => ({ ...f, fecha: day }));
      toast.success(
        `Archivo de prueba: ${r.summary.reales} movimientos reales, ${r.summary.diferencia} con diferencia, ` +
          `${r.summary.noEncontrados} no encontrado y ${r.summary.noCompletados} no completado. Cargalo con fecha ${day}.`,
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setSampling(false);
    }
  };
  const [uploadForm, setUploadForm] = useState({
    nombre: "",
    fecha: "",
    file: null as File | null,
  });

  // Carga inicial desde Supabase si está configurado - cada fila refleja DB
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    listReconciliationsFiles({ page: 0, pageSize: 50, tipo: "bancaria" })
      .then((res) => {
        if (res.rows.length > 0) {
          setFiles(
            res.rows.map((r) => ({
              archivo: r.nombreArchivo,
              fecha: r.fechaCarga,
              estado: (r.estado === "Analizado" ? "Analizado" : "Pendiente") as Archivo["estado"],
              downloadRows: [],
              storagePath: r.storagePath,
              bankRows: undefined,
              rawFile: null,
            })),
          );
        }
      })
      .catch((e) => toast.error(userMessage(e, "No se pudieron cargar los archivos")));
  }, []);

  const saveFile = async () => {
    if (!uploadForm.nombre.trim() || !uploadForm.fecha || !uploadForm.file) {
      toast.error("Completá nombre, fecha y archivo");
      return;
    }
    const nameFile = uploadForm.file.name || uploadForm.nombre.trim();
    // Parsear localmente para tener bankRows listos para Analizar (mapeo real aunque falle Supabase)
    let parsed: import("@/features/payment-links/reconciliation/parse").BankRow[] = [];
    let downloadRows: Record<string, unknown>[] = [];
    try {
      parsed = await parseBankFile(uploadForm.file);
      downloadRows = parsed.map((b) => ({ ...b.raw, IMPORTE_COELSA: b.importeCoelsa })) as Record<
        string,
        unknown
      >[];
      toast.success(`Parseado: ${parsed.length} filas (mapeo ID_DEBIN→id_txn)`);
    } catch (e: unknown) {
      const msg = userMessage(e);
      toast.error(`Error parseando archivo: ${msg}`);
      return;
    }
    // Persistencia real si hay Supabase
    if (isSupabaseConfigured) {
      setSaving(true);
      try {
        const created = await createReconciliationFile({
          nombreArchivo: nameFile,
          fechaCarga: uploadForm.fecha,
          tipo: "bancaria",
          estado: "Pendiente",
          file: uploadForm.file,
        });
        setFiles((prev) => [
          {
            archivo: created.nombreArchivo,
            fecha: created.fechaCarga,
            estado: "Pendiente",
            downloadRows,
            bankRows: parsed,
            rawFile: uploadForm.file,
            storagePath: created.storagePath,
          },
          ...prev,
        ]);
        toast.success("Archivo guardado en base de datos");
      } catch (e: unknown) {
        const msg = userMessage(e);
        if (/Could not find the table|PGRST205|does not exist/i.test(msg)) {
          setFiles((prev) => [
            {
              archivo: nameFile,
              fecha: uploadForm.fecha,
              estado: "Pendiente",
              downloadRows,
              bankRows: parsed,
              rawFile: uploadForm.file,
            },
            ...prev,
          ]);
          toast.success("Archivo cargado (modo local: aplicá migración 0016)");
        } else {
          toast.error(`Error al guardar: ${msg}`);
          setSaving(false);
          return;
        }
      } finally {
        setSaving(false);
      }
    } else {
      setFiles((prev) => [
        {
          archivo: nameFile,
          fecha: uploadForm.fecha,
          estado: "Pendiente",
          downloadRows,
          bankRows: parsed,
          rawFile: uploadForm.file,
        },
        ...prev,
      ]);
      toast.success("Archivo cargado correctamente");
    }
    setUploadForm({ nombre: "", fecha: "", file: null });
    setLoading(false);
  };

  const columns: Column<Archivo>[] = [
    {
      key: "archivo",
      label: "Archivo",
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
      key: "analizar",
      label: "Accion",
      render: (r) => (
        <div className="flex items-center gap-1">
          <BtnOutline
            className="h-7 text-xs px-3"
            onClick={() => {
              void rowsForDownload(r)
                .then((rows) => {
                  if (rows.length === 0) {
                    toast.error(
                      r.storagePath
                        ? "El archivo no tiene renglones"
                        : "Este registro no tiene el archivo guardado: volvé a cargar el CSV",
                    );
                    return;
                  }
                  downloadXlsx(r.archivo.replace(/\.csv$/i, ".xlsx"), rows);
                  toast.success("Archivo descargado correctamente");
                })
                .catch((e) => toast.error(userMessage(e)));
            }}
          >
            <Download size={14} /> Descargar
          </BtnOutline>
          <BtnOutline className="h-7 text-xs px-3" onClick={() => setAnalysisTarget(r)}>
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
          El banco sube diariamente (día anterior) todas las transacciones.
        </p>
        <BtnPrimary type="button" className="h-9 text-sm" onClick={() => setLoading(true)}>
          <Plus size={14} /> Cargar CSV
        </BtnPrimary>
      </div>
      <DataTable columns={columns} data={files} keyExtractor={(r) => r.archivo} />

      {analysisTarget && (
        <AnalysisReconciliationModal
          archivo={analysisTarget}
          allArchivos={files}
          onClose={() => setAnalysisTarget(null)}
        />
      )}

      {loading && (
        <FormDialog
          open
          onClose={() => (saving ? null : setLoading(false))}
          title="Cargar archivo de conciliación"
          description="Ingresá el nombre, la fecha de carga y el archivo CSV. Se guarda en la base de datos."
          onSubmit={saveFile}
          submitLabel={saving ? "Guardando..." : "Guardar"}
          cancelLabel="Cancelar"
          size="md"
        >
          <div>
            <Label htmlFor="conc-nombre">Nombre del archivo</Label>
            <Input
              id="conc-nombre"
              value={uploadForm.nombre}
              onChange={(e) => setUploadForm((f) => ({ ...f, nombre: e.target.value }))}
              placeholder="conciliacion_20260801.csv"
            />
          </div>
          <div>
            <Label htmlFor="conc-fecha">Fecha de carga</Label>
            <input
              id="conc-fecha"
              type="date"
              value={uploadForm.fecha}
              onChange={(e) => setUploadForm((f) => ({ ...f, fecha: e.target.value }))}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40 [color-scheme:light] dark:[color-scheme:dark]"
            />
          </div>
          <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
            <span>
              ¿No tenés un extracto del banco? Bajá uno de prueba con las operaciones reales del
              sistema y el formato que se sube.
            </span>
            <BtnOutline
              type="button"
              className="h-8 text-xs px-3"
              disabled={sampling}
              onClick={() => void downloadSample()}
            >
              <Download size={14} /> {sampling ? "Armando…" : "Descargar archivo de prueba"}
            </BtnOutline>
          </div>
          <div>
            <Label>Archivo CSV</Label>
            <FileDropzone
              accept=".csv,.xlsx,.xls"
              onFile={(f) =>
                setUploadForm((fr) => ({ ...fr, file: f, nombre: f?.name ?? fr.nombre }))
              }
            />
          </div>
        </FormDialog>
      )}
    </div>
  );
}
