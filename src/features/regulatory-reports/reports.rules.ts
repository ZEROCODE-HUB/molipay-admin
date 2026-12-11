import {
  Banknote,
  BarChart3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Receipt,
  Users,
} from "lucide-react";
import { downloadText } from "@/shared/lib/download";
import { type Archivo, type ReportDef, type Tax } from "./reports.types";

export const reports: ReportDef[] = [
  {
    key: "conciliaciones",
    name: "Conciliaciones Bancarias",
    icon: Banknote,
    color: "text-blue-500",
    description: "Transacciones diarias subidas por el banco.",
  },
  {
    key: "bcra",
    name: "Reportes BCRA",
    icon: Receipt,
    color: "text-emerald-500",
    description: "Reportes regulatorios para el Banco Central.",
  },
  {
    key: "afip",
    name: "Reportes AFIP",
    icon: FileText,
    color: "text-orange-500",
    description: "Regímenes informativos (ARCA / ex AFIP).",
  },
  {
    key: "comisiones",
    name: "Reportes de Comisiones",
    icon: BarChart3,
    color: "text-purple-500",
    description: "Comisiones por período y tipo de operación.",
  },
  {
    key: "movimientos",
    name: "Reportes de Movimientos",
    icon: FileText,
    color: "text-teal-500",
    description: "Movimientos de personas físicas y jurídicas fuera de la plataforma.",
  },
  {
    key: "actividad",
    name: "Actividad de Usuarios",
    icon: Users,
    color: "text-indigo-500",
    description: "Actividad registrada por legajo de backoffice.",
  },
  {
    key: "impuestos",
    name: "Reportes de Impuestos",
    icon: FileSpreadsheet,
    color: "text-red-500",
    description: "Retenciones presentadas y pagadas por período.",
  },
  {
    key: "conciliaciones-blp",
    name: "Conciliaciones BLP",
    icon: Landmark,
    color: "text-cyan-500",
    description: "Conciliación de archivos Payway (pagos y liquidaciones).",
  },
  {
    key: "unidad-negocio",
    name: "Reporte por Unidad de Negocio",
    icon: BarChart3,
    color: "text-amber-500",
    description: "Cuánto genera cada unidad: CVU, Link de Pago, E-commerce.",
  },
];

export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
  const cols = Object.keys(rows[0] ?? {});
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    cols.map(escape).join(","),
    ...rows.map((r) => cols.map((c) => escape(r[c])).join(",")),
  ];
  downloadText(filename, lines.join("\n"));
}

export const RECONCILIATION_COLS = [
  "FECHA_NEGOCIO",
  "ID_DEBIN",
  "TIPO_MOV_COELSA",
  "CBU",
  "CTA_BT_DEL_CBU",
  "BT_SBO",
  "BT_TOP",
  "DENOMINACION",
  "CUIT",
  "IMPORTE_COELSA",
  "ESTADO_COELSA",
  "ASTO_ESTADO",
  "CVU",
  "CUIT_VIRTUAL",
  "CVU_2",
  "CUIT_VIRTUAL_2",
  "CBU_2",
  "CUIT_2",
  "CONCEPTO",
  "MISMO_TIT",
  "DETALLE",
  "CVU_CREDITO",
  "FECHA_HORA_COELSA",
];

export const FILES_INITIALS: Archivo[] = [];

/** Impuestos con presentacion propia (se generan en Comercios → Impuestos). */
export const TAXES_AVAILABLES = ["Ingresos Brutos", "Débitos y Créditos"];

export function generateTxtTax(r: Tax): string {
  return [
    `ID: ${r.id}`,
    `Reporte: ${r.reporte}`,
    `Periodo: ${r.periodo}`,
    `Tramo: ${r.tramo}`,
    `Fecha de creacion: ${r.creado}`,
    `Presentado: ${r.presentado}`,
    `Pagado: ${r.pagado}`,
    `Total registros: ${r.totalRegistros}`,
    `Total movimientos: ${r.totalMovimientos}`,
    `Total monto: ${r.totalMonto}`,
    `Total retenciones: ${r.totalRetenciones}`,
  ].join("\n");
}

export function generateXmlTax(r: Tax): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<reporte_impuesto>",
    `  <id>${esc(r.id)}</id>`,
    `  <reporte>${esc(r.reporte)}</reporte>`,
    `  <periodo>${esc(r.periodo)}</periodo>`,
    `  <tramo>${esc(r.tramo)}</tramo>`,
    `  <fecha_creacion>${esc(r.creado)}</fecha_creacion>`,
    `  <presentado>${esc(r.presentado)}</presentado>`,
    `  <pagado>${esc(r.pagado)}</pagado>`,
    `  <total_registros>${r.totalRegistros}</total_registros>`,
    `  <total_movimientos>${r.totalMovimientos}</total_movimientos>`,
    `  <total_monto>${esc(r.totalMonto)}</total_monto>`,
    `  <total_retenciones>${esc(r.totalRetenciones)}</total_retenciones>`,
    "</reporte_impuesto>",
  ].join("\n");
}
