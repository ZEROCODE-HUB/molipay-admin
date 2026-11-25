import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { qkReconcile, reconcileSegment } from "@/features/taxes/iibb-reports.supabase";
import { LoadingLines } from "@/shared/ui/table-skeleton";
import { formatMoney } from "@/shared/lib/format";

type Level = "ok" | "warn" | "error" | "na";

const DOT: Record<Level, string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  error: "bg-red-500",
  na: "bg-slate-300",
};

const n = (v: number) => v.toLocaleString("es-AR");
const same = (a: number, b: number) => Math.abs(a - b) < 0.005;

function Check({ level, label, detail }: { level: Level; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${DOT[level]}`} aria-hidden />
      <div className="min-w-0">
        <div className="text-sm text-foreground">{label}</div>
        {detail && <div className="text-xs text-muted-foreground">{detail}</div>}
      </div>
    </li>
  );
}

/**
 * Conciliacion del tramo: sistema (retenciones registradas) vs reporte vigente vs TXT,
 * mas los controles de datos y alicuotas. Es solo informativa: no bloquea descargar,
 * presentar ni pagar.
 */
export function IibbReconciliation({ periodo, tramo }: { periodo: string; tramo: number }) {
  const q = useQuery({
    queryKey: qkReconcile(periodo, tramo),
    queryFn: () => reconcileSegment(periodo, tramo),
  });

  if (q.isLoading)
    return (
      <section className="rounded-lg border border-border bg-card p-4">
        <LoadingLines label="Conciliando el tramo…" />
      </section>
    );
  // Si la migracion todavia no corrio, la conciliacion no aparece y el resto del panel sigue igual.
  if (q.isError || !q.data) return null;

  const r = q.data;
  const f = r.filing;
  const t = r.txt;

  const sysVsFiling: Level = !f
    ? "na"
    : f.up_to_date && f.records === r.system.records && same(f.amount, r.system.amount)
      ? "ok"
      : "error";
  const filingIntegrity: Level = !f
    ? "na"
    : f.items_records === f.records && same(f.items_amount, f.amount)
      ? "ok"
      : "error";
  const txtVsFiling: Level = !f || !t ? "na" : same(t.amount, f.amount) ? "ok" : "error";
  const missing = t ? t.missing_cuit + t.missing_cvu + t.missing_crc : 0;
  const dataLevel: Level = !t ? "na" : missing === 0 ? "ok" : "warn";
  const rateIssues = r.rates.different + r.rates.without_registry;
  const rateLevel: Level = r.rates.checked === 0 ? "na" : rateIssues === 0 ? "ok" : "warn";
  const registryLevel: Level = r.registry_loaded ? "ok" : "warn";

  const levels = [sysVsFiling, filingIntegrity, txtVsFiling, dataLevel, rateLevel, registryLevel];
  const overall: Level = levels.includes("error")
    ? "error"
    : levels.includes("warn")
      ? "warn"
      : f
        ? "ok"
        : "na";
  const differences = levels.filter((l) => l === "error" || l === "warn").length;

  const headline =
    overall === "ok"
      ? "Todo coincide: el reporte refleja las retenciones registradas"
      : overall === "na"
        ? "Todavía no hay reporte generado para comparar"
        : `${differences} control${differences === 1 ? "" : "es"} para revisar antes de presentar o pagar`;

  const col = (label: string, records: string, amount: string, level: Level, note?: string) => (
    <div className="min-w-0 px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className={`h-1.5 w-1.5 rounded-full ${DOT[level]}`} aria-hidden />
        {label}
      </div>
      <div className="mt-1 font-mono text-base tabular-nums text-foreground">{amount}</div>
      <div className="text-xs text-muted-foreground">{records}</div>
      {note && <div className="mt-0.5 text-[11px] text-muted-foreground">{note}</div>}
    </div>
  );

  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h4 className="font-display text-sm font-medium text-foreground">
            Conciliación del tramo
          </h4>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={`h-1.5 w-1.5 rounded-full ${DOT[overall]}`} aria-hidden />
            {headline}
          </p>
        </div>
        <span className="shrink-0 text-[11px] text-muted-foreground">Solo informativa</span>
      </header>

      <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {col(
          "Sistema",
          `${n(r.system.records)} retenciones`,
          formatMoney(r.system.amount),
          f ? sysVsFiling : "na",
          "Registradas en el tramo",
        )}
        {col(
          f ? `Reporte v${f.version}` : "Reporte",
          f ? `${n(f.records)} registros` : "Sin generar",
          f ? formatMoney(f.amount) : "—",
          f ? (sysVsFiling === "ok" && filingIntegrity === "ok" ? "ok" : "error") : "na",
          f ? (f.up_to_date ? "Al día" : "Desactualizado") : undefined,
        )}
        {col(
          "TXT de SIRCUPA",
          t ? `${n(t.lines)} líneas (CUIT y CVU)` : "—",
          t ? formatMoney(t.amount) : "—",
          txtVsFiling,
          f?.filed_at
            ? `Presentado${f.receipt_number ? ` · acuse ${f.receipt_number}` : ""}${f.paid_at ? " · pagado" : ""}`
            : undefined,
        )}
      </div>

      <details className="group border-t border-border">
        <summary className="flex cursor-pointer select-none items-center justify-between px-4 py-2.5 text-xs font-medium text-foreground">
          Controles
          <ChevronDown
            size={14}
            className="text-muted-foreground transition-transform group-open:rotate-180"
          />
        </summary>
        <ul className="divide-y divide-border border-t border-border px-4">
          <Check
            level={sysVsFiling}
            label="Retenciones registradas = reporte"
            detail={
              !f
                ? "Se compara al generar el reporte"
                : sysVsFiling === "ok"
                  ? "Mismas retenciones, cantidad e importe"
                  : !f.up_to_date
                    ? "Cambiaron retenciones después de generar: volvé a descargar para crear una versión nueva"
                    : `Sistema ${formatMoney(r.system.amount)} (${n(r.system.records)}) · reporte ${formatMoney(f.amount)} (${n(f.records)})`
            }
          />
          <Check
            level={filingIntegrity}
            label="Renglones del reporte = su total"
            detail={
              !f
                ? undefined
                : filingIntegrity === "ok"
                  ? `${n(f.items_records)} renglones suman ${formatMoney(f.items_amount)}`
                  : `Renglones ${formatMoney(f.items_amount)} (${n(f.items_records)}) · total ${formatMoney(f.amount)} (${n(f.records)})`
            }
          />
          <Check
            level={txtVsFiling}
            label="TXT = reporte"
            detail={
              !f || !t
                ? undefined
                : txtVsFiling === "ok"
                  ? `El archivo suma ${formatMoney(t.amount)}`
                  : `TXT ${formatMoney(t.amount)} · reporte ${formatMoney(f.amount)}`
            }
          />
          <Check
            level={dataLevel}
            label="Datos de cada línea (CUIT, CVU, CRC)"
            detail={
              !t
                ? undefined
                : missing === 0
                  ? "Todas las líneas están completas"
                  : [
                      t.missing_cuit && `${t.missing_cuit} sin CUIT válido`,
                      t.missing_cvu && `${t.missing_cvu} sin CVU`,
                      t.missing_crc && `${t.missing_crc} sin CRC del padrón`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
            }
          />
          <Check
            level={rateLevel}
            label="Alícuota aplicada = padrón del mes"
            detail={
              r.rates.checked === 0
                ? "No hay retenciones en el tramo"
                : rateIssues === 0
                  ? `${n(r.rates.checked)} retenciones con la alícuota del padrón`
                  : [
                      r.rates.different && `${r.rates.different} con otra alícuota`,
                      r.rates.without_registry &&
                        `${r.rates.without_registry} de CUIT que no está en el padrón`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
            }
          />
          <Check
            level={registryLevel}
            label="Padrón SIRCUPA del período"
            detail={
              r.registry_loaded ? "Cargado y vigente" : "No hay padrón vigente para el período"
            }
          />
        </ul>
      </details>
    </section>
  );
}
