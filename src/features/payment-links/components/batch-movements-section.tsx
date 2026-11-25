import { type Movement } from "@/infrastructure/supabase/legacy/types";
import { Card } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { formatMoney } from "@/shared/lib/format";
import { statusMovementTone } from "@/features/payment-links/batches.rules";

import type { BatchDetailVm } from "./use-batch-detail";

export function BatchMovementsSection({ movs }: Pick<BatchDetailVm, "movs">) {
  return (
    <Card className="p-4">
      <h4 className="font-display text-sm font-medium text-foreground mb-3">
        Movimientos incluidos ({movs.length})
      </h4>
      {movs.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Sin movimientos vinculados — el lote aún no tiene movimientos asignados o no se pudo
          cargar.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-64 overflow-y-auto border rounded-lg">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted/50 border-b">
              <tr className="">
                <th className="px-3 py-2">ID Txn</th>
                <th className="px-3 py-2">Cliente</th>
                <th className="px-3 py-2 text-right">Importe</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {movs.map((m: Movement) => (
                <tr key={m.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono text-xs">{m.idTxn}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium truncate max-w-[140px]">
                      {m.cliente?.nombre ?? "—"}
                    </div>
                    <div className="text-muted-foreground text-[11px]">{m.cliente?.correo}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-medium">
                    {formatMoney(m.montoOperacion)}
                  </td>
                  <td className="px-3 py-2 font-mono text-muted-foreground">
                    {new Date(m.fecha).toLocaleString("es-AR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={statusMovementTone(m.estadoCodigo)}>
                      {m.estadoNombre ?? m.estadoCodigo ?? "—"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
