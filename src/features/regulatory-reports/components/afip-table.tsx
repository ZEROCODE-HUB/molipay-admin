import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Download, Eye, FileSpreadsheet, FileText, RotateCcw } from "lucide-react";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Badge } from "@/shared/ui/badge";
import { ActionsDropdown, type ActionItem } from "@/shared/ui/actions-dropdown";
import { downloadBlob, downloadXlsx } from "@/shared/lib/download";
import { userMessage } from "@/shared/lib/errors";
import { useAuth } from "@/features/auth/auth.hooks";
import { privateScope } from "@/shared/lib/query-scope";
import {
  getAfipFile,
  listAfipPeriods,
  type AfipFiling,
  type AfipForm,
  type AfipPeriod,
} from "@/features/regulatory-reports/afip.supabase";
import { AfipFiledDialog, AfipPreviewModal } from "./afip-dialogs";

/** ISO-8859-1: lo que no entra en Latin-1 queda como "?". */
function latin1(text: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[i] = c < 256 ? c : 63;
  }
  return out;
}

const label = (period: string) => `${period.slice(5, 7)}/${period.slice(0, 4)}`;

async function downloadTxt(f: AfipFiling) {
  try {
    const r = await getAfipFile(f.id);
    downloadBlob(
      r.nombre,
      new Blob([latin1(r.contenido)], { type: "text/plain;charset=iso-8859-1" }),
    );
  } catch (e) {
    toast.error(userMessage(e));
  }
}

async function downloadControl(f: AfipFiling) {
  try {
    const r = await getAfipFile(f.id);
    if (r.detalle.length === 0) {
      toast.message("Presentación sin movimientos: no hay filas de control");
      return;
    }
    downloadXlsx(r.nombre.replace(/\.txt$/, "_control.xlsx"), r.detalle, { sheetName: "Control" });
  } catch (e) {
    toast.error(userMessage(e));
  }
}

function FilingCell({
  filing,
  onPreview,
  onFiled,
}: {
  filing: AfipFiling | null;
  onPreview: () => void;
  onFiled: (f: AfipFiling) => void;
}) {
  const actions: ActionItem[] = [];
  if (!filing || filing.estado === "generada") {
    actions.push({
      label: filing ? "Vista previa / Regenerar" : "Generar / Vista previa",
      icon: Eye,
      onClick: onPreview,
    });
  }
  if (filing) {
    actions.push(
      { label: "Descargar .txt oficial", icon: FileText, onClick: () => void downloadTxt(filing) },
      {
        label: "Descargar Excel de control",
        icon: FileSpreadsheet,
        onClick: () => void downloadControl(filing),
      },
    );
    if (filing.estado === "generada") {
      actions.push({
        label: "Marcar como presentado",
        icon: CheckCircle2,
        onClick: () => onFiled(filing),
      });
    } else {
      actions.push({ label: "Generar rectificativa", icon: RotateCcw, onClick: onPreview });
    }
  }

  const sec =
    filing && filing.secuencia > 0 ? ` · rect. ${String(filing.secuencia).padStart(2, "0")}` : "";
  return (
    <div className="flex items-center gap-2">
      {!filing ? (
        <Badge tone="warn">Pre-cierre</Badge>
      ) : filing.estado === "presentada" ? (
        <span title={filing.acuse ? `Acuse: ${filing.acuse}` : undefined}>
          <Badge tone="success">Presentado{sec}</Badge>
        </span>
      ) : (
        <Badge tone="neutral">Generado{sec}</Badge>
      )}
      {filing ? (
        <span className="text-xs text-muted-foreground tabular-nums">{filing.registros} reg.</span>
      ) : null}
      <ActionsDropdown actions={actions} />
      {filing ? (
        <button
          type="button"
          title="Descargar .txt oficial"
          onClick={() => void downloadTxt(filing)}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <Download size={14} /> TXT
        </button>
      ) : null}
    </div>
  );
}

export function AfipTable() {
  const userId = useAuth().user?.id ?? "";
  const queryClient = useQueryClient();
  const key = [...privateScope(userId), "afip", "periods"] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => listAfipPeriods({ signal }),
    enabled: !!userId,
  });
  const [preview, setPreview] = useState<{ form: AfipForm; row: AfipPeriod } | null>(null);
  const [filed, setFiled] = useState<AfipFiling | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  const cell = (form: AfipForm) => (r: AfipPeriod) => {
    const filing = form === "8125" ? r.f8125 : r.f8126;
    if (form === "8126" && r.periodo < "2026-04-01") {
      return <span className="text-xs text-muted-foreground">V300 rige desde 04/2026</span>;
    }
    return (
      <FilingCell
        filing={filing}
        onPreview={() => setPreview({ form, row: r })}
        onFiled={setFiled}
      />
    );
  };

  const columns: Column<AfipPeriod>[] = [
    { key: "f8125", label: "B8125", render: cell("8125") },
    { key: "f8126", label: "B8126", render: cell("8126") },
    {
      key: "periodo",
      label: "Fecha",
      sortable: true,
      render: (r) => <span className="font-mono text-xs tabular-nums">{label(r.periodo)}</span>,
    },
  ];

  return (
    <>
      {q.error ? <p className="text-sm text-red-600">{userMessage(q.error)}</p> : null}
      {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando períodos…</p> : null}
      <DataTable
        columns={columns}
        data={q.data ?? []}
        keyExtractor={(r) => r.periodo}
        pageSize={12}
        showDownloadButton={false}
      />
      {preview && (
        <AfipPreviewModal
          form={preview.form}
          period={preview.row.periodo}
          filing={preview.form === "8125" ? preview.row.f8125 : preview.row.f8126}
          onClose={() => setPreview(null)}
          onDone={() => void refresh()}
        />
      )}
      {filed && (
        <AfipFiledDialog
          filing={filed}
          onClose={() => setFiled(null)}
          onDone={() => void refresh()}
        />
      )}
    </>
  );
}
