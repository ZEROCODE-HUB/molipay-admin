import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  QK_EXPORTS,
  listItemsFiling,
  listSircupaRows,
  logExport,
  type ExportKind,
  type Filing,
} from "@/features/taxes/iibb-reports.supabase";
import { userMessage } from "@/shared/lib/errors";
import { createZip } from "@/shared/lib/zip-store";
import {
  contentCsv,
  contentTxt,
  download,
  latin1,
  nameBase,
  sircupaMissing,
} from "@/features/taxes/tax-reports.rules";

/**
 * Descargas de una presentacion. El ZIP para SIRCUPA lleva solo el TXT; el
 * detalle por operacion va aparte en CSV. Cada descarga queda registrada.
 */
export function useFilingDownloads() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  const txtBytes = async (r: Filing) => {
    const rows = r.registros > 0 ? await listSircupaRows(r.id) : [];
    const missing = sircupaMissing(rows);
    if (missing.length) toast.warning(`Revisá el archivo: ${missing.join(", ")}.`);
    return latin1(contentTxt(r, rows));
  };

  const files: Record<ExportKind, (r: Filing) => Promise<void>> = {
    zip: async (r) => {
      const content = await txtBytes(r);
      download(
        `${nameBase(r)}.zip`,
        createZip([{ nombre: `${nameBase(r)}.txt`, contenido: content }]),
      );
    },
    txt: async (r) =>
      download(
        `${nameBase(r)}.txt`,
        new Blob([await txtBytes(r)], { type: "text/plain;charset=iso-8859-1" }),
      ),
    csv: async (r) => {
      const items = r.registros > 0 ? await listItemsFiling(r.id) : [];
      download(
        `${nameBase(r)}-detalle.csv`,
        new Blob([contentCsv(r, items)], { type: "text/csv;charset=utf-8" }),
      );
    },
  };

  const run = async (r: Filing, kind: ExportKind) => {
    if (r.archivo === "Sin archivo") {
      toast.info("El tramo no tiene retenciones: no hay archivo para descargar.");
      return;
    }
    setBusy(`${r.id}:${kind}`);
    try {
      await files[kind](r);
      await logExport(r.id, kind).catch(() => undefined);
      void qc.invalidateQueries({ queryKey: QK_EXPORTS });
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return {
    run,
    isBusy: (r: Filing, kind?: ExportKind) =>
      kind ? busy === `${r.id}:${kind}` : !!busy?.startsWith(r.id),
  };
}
