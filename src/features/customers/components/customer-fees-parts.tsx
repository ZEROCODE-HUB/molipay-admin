import { fmtPct, type Desglose } from "@/shared/lib/fee-schedule";
import { formatMoney } from "@/shared/lib/format";
import { type Column } from "@/shared/ui/data-table";
import { LegajoCell } from "@/shared/ui/legajo-label";
import { Badge } from "@/shared/ui/badge";
import { type Fee } from "@/features/customers/customer-fees.types";
import { KINDS_FEE_USERS } from "@/features/customers/customer-fees.rules";

export function DesglosePreview({ desglose }: { desglose: Desglose }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5 text-sm">
      <div className="text-xs font-medium text-muted-foreground">
        Desglose del cobro (sobre $ 100.000 de operación)
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Comisión</span>
        <span className="font-mono tabular-nums">{formatMoney(desglose.comision)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Impuesto ({desglose.porcentajeImpuesto}%)</span>
        <span className="font-mono tabular-nums">{formatMoney(desglose.impuesto)}</span>
      </div>
      <div className="flex justify-between border-t border-border pt-1.5 font-medium">
        <span>Monto cobrado al cliente</span>
        <span className="font-mono tabular-nums">{formatMoney(desglose.total)}</span>
      </div>
    </div>
  );
}

export const columns: Column<Fee>[] = [
  {
    key: "cvu",
    label: "CVU",
    minWidth: 220,
    render: (r) =>
      r.cvu ? (
        <span className="font-mono text-xs tabular-nums text-foreground">{r.cvu}</span>
      ) : (
        <span className="text-xs text-muted-foreground">
          {r.subcuentaId ? "CVU sin número" : "Sin CVU todavía"}
        </span>
      ),
  },
  {
    key: "legajo",
    label: "Cliente",
    minWidth: 200,
    render: (r) => (
      <div className="flex min-w-0 flex-col gap-0.5">
        <LegajoCell legajo={r.legajo} />
        <span className="truncate text-xs text-muted-foreground">{r.correo}</span>
      </div>
    ),
  },
  {
    key: "operacion",
    label: "Código",
    filterable: true,
    render: (r) => <span className="font-mono tabular-nums">{r.operacion}</span>,
  },
  {
    key: "tipo",
    label: "Operación",
    filterable: "enum",
    filterOptions: [...KINDS_FEE_USERS],
    render: (r) => r.tipo,
  },
  {
    key: "modalidad",
    label: "Modalidad",
    filterable: "enum",
    filterOptions: ["Fijo", "Porcentaje"],
    render: (r) => r.modalidad,
  },
  {
    key: "porcentaje",
    label: "% Comisión",
    render: (r) => (
      <span className="font-mono tabular-nums">
        {r.modalidad === "Porcentaje" ? fmtPct(r.porcentaje ?? 0) : "—"}
      </span>
    ),
  },
  {
    key: "montoFijo",
    label: "Monto fijo",
    render: (r) => (
      <span className="font-mono tabular-nums">
        {r.modalidad === "Fijo" ? formatMoney(r.montoFijo ?? 0) : "—"}
      </span>
    ),
  },
  {
    key: "porcentajeImpuesto",
    label: "% Impuesto (IVA)",
    render: (r) => <span className="font-mono tabular-nums">{fmtPct(r.porcentajeImpuesto)}</span>,
  },
  {
    key: "estado",
    label: "Estado",
    filterable: "enum",
    filterOptions: ["Habilitado", "Deshabilitado"],
    render: (row) => (
      <Badge tone={row.estado === "Habilitado" ? "success" : "danger"}>
        {row.estado === "Habilitado" ? "Habilitado" : "Deshabilitado"}
      </Badge>
    ),
  },
  { key: "descripcion", label: "Descripción", filterable: true, render: (r) => r.descripcion },
];
