import { type Capa, type StatusDay } from "./credit-calendar.types";

export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const CAPAS: { k: Capa; label: string; titulo: string; color: string; ayuda: string }[] = [
  {
    k: "programado",
    label: "Programada",
    titulo: "Programadas",
    color: "bg-amber-400",
    ayuda: "Fecha estimada futura; Payway todavía no pagó.",
  },
  {
    k: "pendiente",
    label: "Por acreditar",
    titulo: "Por acreditar",
    color: "bg-sky-500",
    ayuda: "Llegó en el archivo o ya pasó su fecha; falta acreditarla.",
  },
  {
    k: "acreditado",
    label: "Completada",
    titulo: "Completadas",
    color: "bg-emerald-500",
    ayuda: "Ya acreditada al comercio.",
  },
  {
    k: "contracargo",
    label: "Contracargo",
    titulo: "Contracargos",
    color: "bg-red-500",
    ayuda: "Lotes con contracargo o neto negativo: no se acreditan.",
  },
];

export const STATUSES_DAY: {
  k: StatusDay;
  titulo: string;
  singular: string;
  ayuda: string;
  color: string;
  borde: string;
  fondo: string;
  texto: string;
}[] = [
  {
    k: "acreditado",
    titulo: "Completadas",
    singular: "Completada",
    ayuda: "Ya son saldo del comercio",
    color: "bg-emerald-500",
    borde: "border-emerald-200",
    fondo: "bg-emerald-50/60",
    texto: "text-emerald-700",
  },
  {
    k: "pendiente",
    titulo: "Por acreditar",
    singular: "Por acreditar",
    ayuda: "Llegaron en el archivo de Payway o ya pasó su fecha; falta acreditar",
    color: "bg-sky-500",
    borde: "border-sky-200",
    fondo: "bg-sky-50/60",
    texto: "text-sky-700",
  },
  {
    k: "programado",
    titulo: "Programadas",
    singular: "Programada",
    ayuda: "Estimadas; Payway todavía no pagó",
    color: "bg-amber-400",
    borde: "border-amber-200",
    fondo: "bg-amber-50/60",
    texto: "text-amber-700",
  },
  {
    k: "contracargo",
    titulo: "Contracargos",
    singular: "Contracargo",
    ayuda: "Contracargo o neto negativo: no se acredita",
    color: "bg-red-500",
    borde: "border-red-200",
    fondo: "bg-red-50/60",
    texto: "text-red-700",
  },
];

/** Colores por estado: los mismos de la vista en lista. */
export const CAPA_COLOR: Record<Capa, string> = {
  contracargo: "#dc2626",
  pendiente: "#0ea5e9",
  programado: "#c8921e",
  acreditado: "#059669",
};

export const CAPA_ORDER: Capa[] = ["pendiente", "programado", "acreditado", "contracargo"];
