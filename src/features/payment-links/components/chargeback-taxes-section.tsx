import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import {
  QK_CHARGEBACK_TAXES,
  getChargebackTaxes,
  listBatchChargebacks,
  type ChargebackTaxes,
} from "@/features/payment-links/chargeback-taxes.supabase";
import { STATUS_LABEL } from "@/features/payment-links/chargebacks.rules";
import { type StatusContra } from "@/features/payment-links/chargebacks.supabase";
import { userMessage } from "@/shared/lib/errors";
import { formatDateTime, formatMoney } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Card } from "@/shared/ui/card";

const STATE_TXT: Record<ChargebackTaxes["state"], { label: string; tone: "danger" | "success" | "warn" | "neutral" }> = {
  cobrado: { label: "Cobrados", tone: "danger" },
  devuelto: { label: "Devueltos", tone: "success" },
  estimado: { label: "Se cobran al retener", tone: "warn" },
  sin_impuestos: { label: "Sin impuestos", tone: "neutral" },
};

const rateTxt = (l: ChargebackTaxes["lines"][number]) =>
  l.calculationType === "fixed_amount" ? formatMoney(l.rate) : `${l.rate.toLocaleString("es-AR")}%`;

/** Renglones de impuestos de un contracargo (base, alicuota, monto) y su total. */
export function ChargebackTaxLines({ taxes }: { taxes: ChargebackTaxes }) {
  if (taxes.lines.length === 0) {
    return <p className="text-xs text-muted-foreground">No tiene impuestos asignados.</p>;
  }
  return (
    <table className="w-full text-xs">
      <tbody>
        {taxes.lines.map((l) => (
          <tr key={l.code} className="border-b border-border/60 last:border-0">
            <td className="py-1.5 pr-2">{l.name}</td>
            <td className="py-1.5 pr-2 text-right text-muted-foreground tabular-nums">
              {rateTxt(l)} s/ {formatMoney(l.base)}
            </td>
            <td className="py-1.5 text-right font-mono tabular-nums">-{formatMoney(l.amount)}</td>
          </tr>
        ))}
        <tr>
          <td className="pt-2 font-medium" colSpan={2}>
            Total impuestos
          </td>
          <td className="pt-2 text-right font-mono font-semibold tabular-nums">
            -{formatMoney(taxes.total)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Detalle del contracargo: impuestos como en una transferencia saliente. */
export function ChargebackTaxesSection({ chargebackId }: { chargebackId: string }) {
  const q = useQuery({
    queryKey: [...QK_CHARGEBACK_TAXES, chargebackId],
    queryFn: ({ signal }) => getChargebackTaxes(chargebackId, { signal }),
  });
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Receipt size={14} /> Impuestos del contracargo
        </h4>
        {q.data && <Badge tone={STATE_TXT[q.data.state].tone}>{STATE_TXT[q.data.state].label}</Badge>}
      </div>
      {q.isLoading ? (
        <p className="text-xs text-muted-foreground">Cargando…</p>
      ) : q.isError ? (
        <p className="text-xs text-red-700">{userMessage(q.error)}</p>
      ) : (
        q.data && <ChargebackTaxLines taxes={q.data} />
      )}
      <p className="text-[11px] text-muted-foreground">
        Se aplican los impuestos de una transferencia saliente sobre el importe del contracargo. Si
        se resuelve a favor del comercio, se devuelven.
      </p>
    </Card>
  );
}

/** Detalle del lote: contracargos del lote, con sus impuestos. */
export function BatchChargebacksSection({ batchId }: { batchId: string }) {
  const q = useQuery({
    queryKey: [...QK_CHARGEBACK_TAXES, "lote", batchId],
    queryFn: ({ signal }) => listBatchChargebacks(batchId, { signal }),
  });
  if (q.isLoading || (q.data && q.data.length === 0)) return null;
  return (
    <Card className="space-y-3 p-4">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Receipt size={14} /> Contracargos del lote e impuestos
      </h4>
      {q.isError ? (
        <p className="text-xs text-red-700">{userMessage(q.error)}</p>
      ) : (
        q.data?.map((c) => (
          <div key={c.id} className="rounded-md border border-border p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <b>{c.sale ?? "Contracargo"}</b>{" "}
                <span className="text-xs text-muted-foreground">{formatDateTime(c.date)}</span>
              </span>
              <span className="flex items-center gap-2">
                <Badge tone={c.status === "Cerrado_retenido" ? "danger" : "neutral"}>
                  {STATUS_LABEL[c.status as StatusContra] ?? c.status}
                </Badge>
                <span className="font-mono tabular-nums text-red-700">-{formatMoney(c.amount)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Impuestos</span>
              <span>{STATE_TXT[c.taxes.state].label}</span>
            </div>
            <ChargebackTaxLines taxes={c.taxes} />
          </div>
        ))
      )}
    </Card>
  );
}
