import {
  QK_ACRED,
  salesDeBatch,
  type BatchDelDay,
} from "@/features/payment-links/credits.supabase";
import { useQuery } from "@tanstack/react-query";
import { errMsg } from "@/features/payment-links/components/credits-common";
import { formatDateTime, formatMoney } from "@/shared/lib/format";
import { CAPA_COLOR, STATUSES_DAY } from "@/features/payment-links/credit-calendar.rules";
import { LoadingLines } from "@/shared/ui/table-skeleton";

/** Si el lote se puede acreditar ya y, si no, por que (en palabras simples). */
function creditability(l: BatchDelDay): { ok: boolean; text: string } {
  if (l.estado_dia === "acreditado") {
    return {
      ok: true,
      text: l.fecha_acreditacion
        ? `Ya acreditado el ${l.fecha_acreditacion.split("-").reverse().join("/")}`
        : "Ya acreditado",
    };
  }
  if (Number(l.neto) < 0) return { ok: true, text: "Contracargo definitivo · se debita" };
  if (l.elegible) return { ok: true, text: "Lista para acreditar" };
  if (l.estado === "Programado") return { ok: false, text: "Espera el archivo de Payway" };
  return { ok: false, text: l.motivo || "No cumple los controles" };
}

export function RowBatch({
  l,
  abierto: open,
  onToggle,
  onApertura: onBreakdown,
}: {
  l: BatchDelDay;
  abierto: boolean;
  onToggle: () => void;
  onApertura: () => void;
}) {
  const sales = useQuery({
    queryKey: [...QK_ACRED, "lote-ventas", l.id],
    queryFn: () => salesDeBatch(l.id),
    enabled: open,
  });
  const e = STATUSES_DAY.find((x) => x.k === l.estado_dia)!;
  const c = creditability(l);
  const ready = l.elegible && l.estado_dia !== "acreditado" && Number(l.neto) >= 0;
  return (
    <>
      <tr>
        <td>
          <b>{l.bandera}</b>
        </td>
        <td className="left font-mono text-xs">
          {l.codigo}
          {l.legacy && (
            <span className="ml-1 text-[11px] text-[color:var(--fin-mut)]">(histórico)</span>
          )}
        </td>
        <td>{l.cantidad_operaciones}</td>
        <td>{formatMoney(Number(l.bruto))}</td>
        <td>
          <b>{formatMoney(Number(l.neto))}</b>
        </td>
        <td className="left">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: CAPA_COLOR[l.estado_dia] }}
            />
            {e.singular}
          </span>
        </td>
        <td className="left wrap max-w-[240px]">
          <span
            className={`fin-badge ${ready ? "b-ok" : c.ok ? "b-mut" : l.estado === "Programado" ? "b-warn" : "b-bad"}`}
          >
            {c.text}
          </span>
        </td>
        <td>
          <div className="flex justify-end gap-3 whitespace-nowrap text-xs font-semibold">
            <button
              type="button"
              className="text-[color:var(--fin-brand)] hover:underline"
              onClick={onToggle}
            >
              {open ? "Ocultar ventas" : "Ver ventas"}
            </button>
            <button
              type="button"
              className="text-[color:var(--fin-brand)] hover:underline"
              onClick={onBreakdown}
            >
              Desglose
            </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={8} className="left !bg-[color:var(--fin-hover)]">
            {sales.isLoading ? (
              <LoadingLines label="Cargando ventas…" />
            ) : sales.isError ? (
              <p className="text-xs text-red-700">{errMsg(sales.error)}</p>
            ) : (sales.data ?? []).length === 0 ? (
              <p className="text-xs text-[color:var(--fin-mut)]">
                Sin ventas vinculadas a este lote.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-[color:var(--fin-mut)]">
                  <tr>
                    <th className="py-1 pr-3 text-left font-semibold">Fecha de venta</th>
                    <th className="py-1 pr-3 text-left font-semibold">Operación</th>
                    <th className="py-1 pr-3 text-left font-semibold">Cuotas</th>
                    <th className="py-1 text-right font-semibold">Bruto</th>
                  </tr>
                </thead>
                <tbody>
                  {(sales.data ?? []).map((v) => (
                    <tr key={v.id}>
                      <td className="left py-1 pr-3">{formatDateTime(v.fecha)}</td>
                      <td className="left py-1 pr-3 font-mono">{v.id_txn}</td>
                      <td className="left py-1 pr-3">{v.cuotas ?? 1}</td>
                      <td className="py-1">{formatMoney(Number(v.monto_operacion))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
