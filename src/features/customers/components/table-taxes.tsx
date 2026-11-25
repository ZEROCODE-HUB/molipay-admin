import { type TaxAssignment } from "@/infrastructure/supabase/legacy/types";
import { Badge } from "@/shared/ui/badge";
import { fmtDate, operationLabel } from "@/features/customers/customer-detail.rules";
import { RateAsignada } from "./customer-detail-parts";
import { ActionsMenu } from "./actions-menu";

export function TableTaxes({
  rows,
  onVerDetalles: onVerDetails,
}: {
  rows: TaxAssignment[];
  onVerDetalles?: (a: TaxAssignment) => void;
}) {
  const withActions = Boolean(onVerDetails);
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="px-4 py-2.5">Impuesto</th>
            <th className="px-4 py-2.5">Código</th>
            <th className="px-4 py-2.5">Operación</th>
            <th className="px-4 py-2.5">Alícuota</th>
            <th className="px-4 py-2.5">Fecha asignación</th>
            <th className="px-4 py-2.5">Estado</th>
            {withActions && <th className="px-4 py-2.5 text-right">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id} className="border-b border-border last:border-b-0">
              <td className="px-4 py-2.5">{a.impuesto?.nombre ?? a.impuestoId}</td>
              <td className="px-4 py-2.5 font-mono text-xs">{a.impuesto?.codigo ?? "—"}</td>
              <td className="px-4 py-2.5">{operationLabel(a)}</td>
              <td className="px-4 py-2.5">
                <RateAsignada a={a} />
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(a.fechaAsignacion)}</td>
              <td className="px-4 py-2.5">
                <Badge tone={a.estado === "Activo" ? "success" : "neutral"}>{a.estado}</Badge>
              </td>
              {withActions && (
                <td className="px-4 py-2.5 text-right">
                  <ActionsMenu
                    items={
                      onVerDetails
                        ? [{ label: "Ver detalles", onClick: () => onVerDetails(a) }]
                        : []
                    }
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
