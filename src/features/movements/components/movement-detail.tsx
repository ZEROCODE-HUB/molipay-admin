import { X } from "lucide-react";
import { Modal } from "@/shared/ui/modal";
import type { ReactNode } from "react";
import { Badge } from "@/shared/ui/badge";
import { LegajoCell } from "@/shared/ui/legajo-label";
import { type Desglose } from "@/shared/lib/fee-schedule";
import { formatMoney } from "@/shared/lib/format";
import { CreditBreakdown } from "@/features/payment-links/components/credit-breakdown";
import { SaleBreakdown } from "@/features/payment-links/components/sale-breakdown";

export type Movimiento = {
  clienteId: string;
  legajo: string;
  id: string;
  tipo: string;
  cvu: string;
  usuario: string;
  nombreOrigen: string;
  nombreDestino: string;
  cuit: string;
  bancoDestino?: string;
  monto: string;
  fecha: string;
  estado: string;
  desglose?: Desglose;
};

const lifecycleTooltip =
  "Una transacción de depósito o retiro nace en EN PROGRESO: el saldo se descuenta para el cliente, pero el dinero aún no salió realmente. La plataforma espera confirmación de la cuenta recaudadora del banco. Si confirma, pasa a APROBADO; si no, pasa a RECHAZADO y el saldo se revierte.";

const statusMap: Record<
  string,
  { label: string; tone: "neutral" | "success" | "warn" | "danger" }
> = {
  APROBADO: { label: "APROBADO", tone: "success" },
  EN_PROGRESO: { label: "EN PROGRESO", tone: "warn" },
  RECHAZADO: { label: "RECHAZADO", tone: "danger" },
  BLOQUEADO: { label: "BLOQUEADO", tone: "danger" },
  CREADO: { label: "CREADO", tone: "neutral" },
  ABIERTO: { label: "ABIERTO", tone: "warn" },
  EXPIRADO: { label: "EXPIRADO", tone: "neutral" },
  REEMBOLSADO: { label: "REEMBOLSADO", tone: "warn" },
  Activo: { label: "Activo", tone: "success" },
  Usado: { label: "Usado", tone: "neutral" },
  Expirado: { label: "Expirado", tone: "neutral" },
  Cancelado: { label: "Cancelado", tone: "danger" },
};

export const statusBadge = (e: string) => {
  // Guarda defensiva: nunca debe mostrarse un id numérico suelto en la UI.
  // El estado siempre llega como código legible (ver resolverEstadoMovimiento).
  const esNumerico = /^\d+$/.test(e.trim());
  const key = esNumerico ? "DESCONOCIDO" : e;
  const m = statusMap[key] ?? { label: esNumerico ? "Desconocido" : e, tone: "neutral" as const };
  const badge = <Badge tone={m.tone}>{m.label}</Badge>;
  return e === "EN_PROGRESO" || e === "APROBADO" || e === "RECHAZADO" ? (
    <span title={lifecycleTooltip} className="cursor-help">
      {badge}
    </span>
  ) : (
    badge
  );
};

export type DetailRow = { label: string; value: ReactNode };

export function DetailModal({
  title,
  rows,
  onClose,
  children,
}: {
  title: string;
  rows: DetailRow[];
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal open onClose={onClose} size="custom" className="max-w-lg">
      <div className="min-h-0 flex-1 overflow-y-auto border mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-medium">{title}</h3>
          <button onClick={onClose} className="p-1 hover:opacity-70 text-muted-foreground">
            <X size={16} aria-hidden />
          </button>
        </div>
        <dl className="space-y-3 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">{r.label}</dt>
              <dd className="font-medium text-right">{r.value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </Modal>
  );
}

export function MovementDetail({ m, onClose }: { m: Movimiento; onClose: () => void }) {
  return (
    <DetailModal
      title="Detalle de movimiento"
      onClose={onClose}
      rows={[
        {
          label: "Legajo",
          value: <LegajoCell legajo={m.legajo} />,
        },
        { label: "ID Transacción", value: <span className="font-mono text-xs">{m.id}</span> },
        { label: "Tipo", value: m.tipo },
        { label: "Usuario", value: m.usuario },
        { label: "Nombre completo", value: m.nombreOrigen },
        { label: "Destino", value: m.nombreDestino },
        { label: "CUIT destino", value: <span className="font-mono tabular-nums">{m.cuit}</span> },
        ...(m.bancoDestino ? [{ label: "Banco destino", value: m.bancoDestino }] : []),
        { label: "CVU", value: <span className="font-mono text-xs">{m.cvu}</span> },
        {
          label: "Monto",
          value: <span className="font-mono font-medium tabular-nums">{m.monto}</span>,
        },
        ...(m.desglose
          ? [
              {
                label: `Comision (${m.desglose.porcentajeImpuesto}% imp. no incluido)`,
                value: (
                  <span className="font-mono tabular-nums">{formatMoney(m.desglose.comision)}</span>
                ),
              },
              {
                label: "Impuesto (IVA)",
                value: (
                  <span className="font-mono tabular-nums">{formatMoney(m.desglose.impuesto)}</span>
                ),
              },
              {
                label: "Monto cobrado al cliente",
                value: (
                  <span className="font-mono font-medium tabular-nums">
                    {formatMoney(m.desglose.total)}
                  </span>
                ),
              },
            ]
          : []),
        { label: "Fecha", value: <span className="font-mono">{m.fecha}</span> },
        { label: "Estado", value: statusBadge(m.estado) },
      ]}
    >
      {m.tipo === "acreditacion_lote" && <CreditBreakdown idTxn={m.id} />}
      {m.tipo === "tarjeta" && <SaleBreakdown idTxn={m.id} />}
    </DetailModal>
  );
}

/** Una linea de la operacion: lo que se ve en la fila, sin el resto del asiento. */
export type LineaDetalle = {
  concepto: string;
  tipoLinea: string;
  tipoOperacion: string;
  monto: number;
  idTxn: string;
  legajo: string;
  fecha: string;
  cvuPropio: string | null;
  nombre: string | null;
  estado: string;
  detalle: string | null;
};

const OPERACION_LABEL: Record<string, string> = {
  acreditacion_lote: "Acreditación de lote",
  tarjeta: "Venta con tarjeta",
  deposito: "Depósito",
  transferencia: "Transferencia",
  retiro: "Retiro",
};

/**
 * Detalle de una linea suelta (comision, IVA, Debitos y Creditos, IIBB...). La
 * linea principal abre la operacion completa (y el lote, si es una
 * acreditacion); estas muestran solo su propio importe.
 */
export function MovementLineDetail({
  l,
  onClose,
  onVerOperacion,
}: {
  l: LineaDetalle;
  onClose: () => void;
  onVerOperacion: () => void;
}) {
  return (
    <DetailModal
      title={l.concepto}
      onClose={onClose}
      rows={[
        { label: "Concepto", value: l.concepto },
        ...(l.detalle && l.detalle !== l.concepto ? [{ label: "Detalle", value: l.detalle }] : []),
        {
          label: "Monto",
          value: (
            <span
              className={`font-mono font-medium tabular-nums ${l.monto < 0 ? "text-red-600" : "text-emerald-700"}`}
            >
              {formatMoney(l.monto)}
            </span>
          ),
        },
        { label: "Operación", value: OPERACION_LABEL[l.tipoOperacion] ?? l.tipoOperacion },
        { label: "TXID", value: <span className="font-mono text-xs">{l.idTxn}</span> },
        { label: "Legajo", value: <LegajoCell legajo={l.legajo} /> },
        ...(l.nombre ? [{ label: "Cliente", value: l.nombre }] : []),
        ...(l.cvuPropio
          ? [{ label: "Cuenta", value: <span className="font-mono text-xs">{l.cvuPropio}</span> }]
          : []),
        { label: "Fecha", value: <span className="font-mono">{l.fecha}</span> },
        { label: "Estado", value: statusBadge(l.estado) },
      ]}
    >
      <div className="px-5 pb-5">
        <button
          type="button"
          onClick={onVerOperacion}
          className="text-xs font-medium text-primary underline underline-offset-2"
        >
          {l.tipoOperacion === "acreditacion_lote"
            ? "Ver el lote completo"
            : "Ver la operación completa"}
        </button>
      </div>
    </DetailModal>
  );
}
