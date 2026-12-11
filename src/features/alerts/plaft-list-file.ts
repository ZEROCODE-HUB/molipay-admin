import * as XLSX from "xlsx";
import type { PlaftListEntry } from "@/features/regulatory-reports/compliance.supabase";

/**
 * Lee una lista restrictiva desde CSV o Excel. La primera fila son los
 * encabezados; se aceptan los nombres habituales de REPET/ONU/OFAC.
 */
const COLUMNS: Record<keyof PlaftListEntry, string[]> = {
  dataid: ["dataid", "data_id", "id", "uid", "referencia_id"],
  nombre: ["nombre", "name", "nombre_completo", "full_name", "first_name"],
  variante: ["variante", "alias", "aka", "alias_name"],
  documento: ["documento", "document", "dni", "cuit", "cuil", "numero_documento", "id_number"],
  origen: ["origen", "source", "programa", "program", "lista"],
  referencia: ["referencia", "reference", "reference_number", "un_list_type"],
};

const key = (h: string) =>
  h
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

export async function readPlaftListFile(file: File): Promise<PlaftListEntry[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", raw: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  return rows
    .map((row) => {
      const byKey = new Map(Object.entries(row).map(([h, v]) => [key(h), String(v ?? "").trim()]));
      const pick = (field: keyof PlaftListEntry) =>
        COLUMNS[field].map((c) => byKey.get(c)).find((v) => v) ?? "";
      return {
        dataid: pick("dataid") || undefined,
        nombre: pick("nombre"),
        variante: pick("variante") || undefined,
        documento: pick("documento") || undefined,
        origen: pick("origen") || undefined,
        referencia: pick("referencia") || undefined,
      };
    })
    .filter((e) => e.nombre);
}
