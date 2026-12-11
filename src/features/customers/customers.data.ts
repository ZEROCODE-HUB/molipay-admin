export type KindPerson = "fisica" | "juridica";

export const PREFIJO_LEGAJO: Record<KindPerson, "LPF" | "LPJ"> = {
  fisica: "LPF",
  juridica: "LPJ",
};

export const LABEL_KIND_PERSON: Record<KindPerson, string> = {
  fisica: "Persona Física",
  juridica: "Persona Jurídica",
};

export type ModalidadFee = "Porcentaje" | "Fijo";

/**
 * Categorías de operación soportadas por la tabla `comisiones_cliente`
 * (ver CHECK constraint de `tipo`). El modelo anterior (`operacion: "ingreso" | "egreso"`)
 * no coincidía con el esquema real y fue corregido: `operacion` es ahora un código único
 * de referencia (ej. "DEP-2024-001") y `tipo` es la categoría de 4 valores fijos.
 */
export const KINDS_OPERATION = ["Depósito", "Retiro", "Link de pago", "E-commerce"] as const;

export type KindOperation = (typeof KINDS_OPERATION)[number];

export const STATUSES_FEE = ["Habilitado", "Deshabilitado"] as const;
export type StatusFee = (typeof STATUSES_FEE)[number];

/**
 * Parametrización de arancel por cliente y tipo de operación.
 * Modelo 1:1 con la tabla `comisiones_cliente`:
 * - `operacion`: código único de referencia (ej. "DEP-2024-001").
 * - `tipo`: categoría de la operación (4 valores fijos).
 * - `modalidad`: Porcentaje | Fijo.
 * - `porcentaje` / `montoFijo`: según modalidad.
 * - `porcentajeImpuesto`: IVA sobre la comisión que MoliPay retiene y paga (hoy 21%).
 *   Es independiente de las retenciones al cliente (IIBB, débito/crédito).
 */
export type ConfigFee = {
  operacion: string;
  tipo: KindOperation;
  modalidad: ModalidadFee;
  porcentaje: number | null;
  montoFijo: number | null;
  porcentajeImpuesto: number;
  estado?: StatusFee;
  descripcion?: string;
};

export type Customer = {
  id: string;
  /** Identificador interno del cliente: `LPF-CUIT` (persona física) / `LPJ-CUIT` (persona jurídica), CUIT sin guiones. */
  legajo: string;
  usuario: string;
  tipoPersona: KindPerson;
  nombre: string;
  cuit: string;
  estado: string;
  fechaAlta: string;
  comisiones: ConfigFee[];
};

export const IVA_DEFAULT = 21;

export const FEES_DEFAULT: ConfigFee[] = [
  {
    operacion: "DEP-DEFAULT",
    tipo: "Depósito",
    modalidad: "Porcentaje",
    porcentaje: 0.3,
    montoFijo: null,
    porcentajeImpuesto: IVA_DEFAULT,
    estado: "Habilitado",
    descripcion: "Comisión por depósito por defecto",
  },
  {
    operacion: "RET-DEFAULT",
    tipo: "Retiro",
    modalidad: "Porcentaje",
    porcentaje: 0.5,
    montoFijo: null,
    porcentajeImpuesto: IVA_DEFAULT,
    estado: "Habilitado",
    descripcion: "Comisión por retiro por defecto",
  },
];

// --- Legajo: prefijo (LPF/LPJ) + CUIT sin guiones ---------------------------
// El legajo es el identificador interno del cliente. Su segundo componente es el
// CUIT de la persona (física o jurídica). No es un correlativo: es determinístico.

const LEGAJO_RE = /^(LPF|LPJ)-(\d{11})$/;

/** Normaliza un CUIT a solo dígitos (quita guiones y espacios). */
export function normalizeCuit(cuit: string): string {
  return cuit.replace(/\D/g, "");
}

/** Deriva el legajo del cliente a partir del tipo de persona y su CUIT. */
export function legajoFromCuit(personType: KindPerson, cuit: string): string {
  const digits = normalizeCuit(cuit);
  if (digits.length !== 11) return `${PREFIJO_LEGAJO[personType]}-${digits}`;
  return `${PREFIJO_LEGAJO[personType]}-${digits}`;
}

/**
 * Genera el legajo a partir del tipo de persona y el CUIT.
 * Equivalente a `legajoDesdeCuit`; se mantiene con este nombre para el alta de entidades.
 */
export function generateLegajo(personType: KindPerson, cuit: string): string {
  return legajoFromCuit(personType, cuit);
}

/** Parsea un legajo: prefijo, tipo de persona y CUIT (11 dígitos, sin guiones). */
export function parseLegajo(
  legajo: string,
): { prefijo: "LPF" | "LPJ"; tipoPersona: KindPerson; cuit: string } | null {
  const m = legajo.trim().toUpperCase().match(LEGAJO_RE);
  if (!m) return null;
  const prefijo = m[1] as "LPF" | "LPJ";
  return {
    prefijo,
    tipoPersona: prefijo === "LPF" ? "fisica" : "juridica",
    cuit: m[2],
  };
}

/** El prefijo del legajo debe ser consistente con el tipo de persona declarado. */
export function legajoEsConsistente(personType: KindPerson, legajo: string): boolean {
  const p = parseLegajo(legajo);
  return p !== null && p.tipoPersona === personType;
}
