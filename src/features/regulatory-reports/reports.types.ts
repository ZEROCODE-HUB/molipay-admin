import { type LucideIcon } from "lucide-react";

export type ReportDef = {
  key: string;
  name: string;
  icon: LucideIcon;
  color: string;
  description: string;
};

export type Archivo = {
  archivo: string;
  fecha: string;
  estado: "Analizado" | "Pendiente";
  downloadRows: Record<string, unknown>[];
  bankRows?: import("@/features/payment-links/reconciliation/parse").BankRow[];
  rawFile?: File | null;
  storagePath?: string | null;
};

/* ---------- Reportes de Comisiones ---------- */

export type Fee = {
  periodo: string;
  tipo: string;
  cantidad: number;
  monto: number;
  /** Comision MoliPay sin IVA. */
  comision: number;
  /** IVA debito fiscal de la comision (libro mayor). */
  iva: number;
  enCurso: boolean;
};

/* ---------- Reporte por Unidad de Negocio ---------- */

export type UnidadNegocio = {
  unidad: string;
  operaciones: number;
  volumen: number;
  generaMoliPay: number;
  payWay: number;
  neto: number;
  impuestos: number;
};

/* ---------- Reportes de Movimientos (CUIT) ---------- */

export type Movimiento = {
  id: string;
  coelsaId: string;
  legajo: string;
  email: string;
  cvu: string;
  dia: string;
  hora: string;
  tipo: string;
  monto: string;
  cvuRemitente: string;
  cuitRemitente: string;
  nombreRemitente: string;
  /** Solo para el Excel (pedidos de UIF / juzgados). */
  clienteNombre: string;
  clienteCuit: string;
  estado: string;
  canal: string;
  tipoOperacion: string;
  /** Monto numerico (para totales del Excel). */
  montoNum: number;
  /** Estado completado: es lo que cuentan los demas reportes y dashboards. */
  completada: boolean;
};

/* ---------- Actividad de Usuarios ---------- */

export type Actividad = {
  campo: string;
  valorAnterior: string;
  valorNuevo: string;
  fecha: string;
  hora: string;
  usuario: string;
};

/* ---------- Reportes de Impuestos ---------- */

export type Tax = {
  id: string;
  reporte: string;
  periodo: string;
  tramo: string;
  creado: string;
  presentado: "Sí" | "No";
  pagado: "Sí" | "No";
  totalRegistros: number;
  totalMovimientos: number;
  totalMonto: string;
  totalRetenciones: string;
};

/* ---------- Conciliaciones BLP ---------- */

/** Archivo de liquidacion Payway importado (liquidaciones_importaciones). */
export type BlpFile = {
  id: string;
  archivo: string;
  fecha: string;
  desde: string | null;
  hasta: string | null;
  estado: "Liquidada" | "Pendiente" | "En proceso" | "Con error";
  renglones: number;
  bruto: number;
  costoServicio: number;
  impuestos: number;
  neto: number;
  comisionMolipay: number;
  comisionCierre: number;
  netoFinal: number;
  excepciones: number;
};

/** Renglon del archivo, listo para Excel. */
export type BlpLine = Record<string, string | number>;
