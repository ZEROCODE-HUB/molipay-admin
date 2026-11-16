import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatTaxAmount } from "@/features/taxes/receivable-taxes.data";
import type { ReceivableTax } from "@/features/taxes/receivable-taxes.supabase";
import { useReceivableTaxes } from "@/features/taxes/taxes.hooks";
import { userMessage } from "@/shared/lib/errors";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Badge } from "@/shared/ui/badge";
import { Card } from "@/shared/ui/card";

const PERIODS = [
  { days: 30, label: "Últimos 30 días" },
  { days: 90, label: "Últimos 90 días" },
  { days: 365, label: "Último año" },
];

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const sum = (rows: ReceivableTax[]) => rows.reduce((a, r) => a + r.monto, 0);
const pct = (v: number | null) =>
  v == null ? "" : ` (${v.toLocaleString("es-AR", { maximumFractionDigits: 4 })}%)`;

/**
 * Impuestos de los comercios: los de lotes de Payway todavia sin acreditar
 * (se retienen al acreditar) y los ya retenidos en lotes y transferencias.
 */
export function TaxesByCollectTab() {
  const [subTab, setSubTab] = useState<"por_cobrar" | "historial">("por_cobrar");
  const [days, setDays] = useState(90);
  const desde = useMemo(() => daysAgo(days), [days]);
  const query = useReceivableTaxes(desde);
  const rows = useMemo(() => query.data ?? [], [query.data]);

  const pending = useMemo(() => rows.filter((r) => r.estado === "pendiente"), [rows]);
  const collected = useMemo(() => rows.filter((r) => r.estado === "cobrado"), [rows]);
  const flags = useMemo(
    () => [...new Set(rows.map((r) => r.bandera ?? "Transferencia"))].sort(),
    [rows],
  );

  const columns: Column<ReceivableTax>[] = [
    {
      key: "comercio",
      label: "Comercio",
      filterable: true,
      render: (r) => (
        <div>
          <div className="text-xs font-medium">{r.comercio ?? "—"}</div>
          {r.usuario && <div className="text-[11px] text-muted-foreground">{r.usuario}</div>}
        </div>
      ),
    },
    {
      key: "legajo",
      label: "Legajo",
      filterable: true,
      render: (r) => <span className="font-mono text-xs">{r.legajo}</span>,
    },
    {
      key: "referencia",
      label: "Lote / operación",
      filterable: true,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.referencia ?? "—"}</span>,
    },
    {
      key: "bandera",
      label: "Bandera",
      filterable: "enum",
      filterOptions: flags,
      render: (r) => (
        <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs bg-muted/50">
          {r.bandera ?? "Transferencia"}
        </span>
      ),
    },
    {
      key: "impuesto",
      label: "Impuesto",
      filterable: true,
      render: (r) => (
        <span className="text-xs">
          {r.impuesto}
          {pct(r.alicuota)}
        </span>
      ),
    },
    {
      key: "base",
      label: "Base",
      render: (r) => (
        <span className="font-mono text-xs tabular-nums">
          {r.base == null ? "—" : formatTaxAmount(r.base)}
        </span>
      ),
    },
    {
      key: "monto",
      label: "Monto",
      render: (r) => <span className="font-mono tabular-nums">{formatTaxAmount(r.monto)}</span>,
    },
    {
      key: "estado",
      label: "Estado",
      render: (r) => (
        <Badge tone={r.estado === "pendiente" ? "warn" : "success"}>
          {r.estado === "pendiente" ? "A retener" : "Retenido"}
        </Badge>
      ),
    },
    {
      key: "fecha",
      label: subTab === "por_cobrar" ? "Fecha lote" : "Retenido el",
      render: (r) => (
        <span className="font-mono text-xs">
          {subTab === "por_cobrar" ? r.fecha : (r.fechaCobro ?? r.fecha)}
        </span>
      ),
    },
  ];

  const tabClass = (active: boolean) =>
    `px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
      active
        ? "border-primary text-primary"
        : "border-transparent text-muted-foreground hover:text-foreground"
    }`;
  const shown = subTab === "por_cobrar" ? pending : collected;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab("por_cobrar")}
            className={tabClass(subTab === "por_cobrar")}
          >
            A retener
          </button>
          <button
            type="button"
            onClick={() => setSubTab("historial")}
            className={tabClass(subTab === "historial")}
          >
            Retenidos
          </button>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="mb-2 h-8 rounded-md border bg-background px-2 text-xs"
        >
          {PERIODS.map((p) => (
            <option key={p.days} value={p.days}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {query.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 size={14} className="animate-spin" /> Cargando impuestos…
        </div>
      ) : query.isError ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {userMessage(query.error)}
        </div>
      ) : (
        <>
          <Card className="p-3">
            {subTab === "por_cobrar" ? (
              <>
                <div className="text-xs text-muted-foreground">
                  A retener en lotes sin acreditar
                </div>
                <div className="font-mono text-lg font-semibold mt-1">
                  {formatTaxAmount(sum(pending))}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Se retienen al acreditar cada lote · {pending.length} ítem(s)
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-muted-foreground">Retenido</div>
                <div className="font-mono text-lg font-semibold mt-1 text-emerald-700">
                  {formatTaxAmount(sum(collected))}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Retenido en lotes acreditados y transferencias · {collected.length} ítem(s)
                </div>
              </>
            )}
          </Card>
          <DataTable columns={columns} data={shown} keyExtractor={(r) => r.id} />
        </>
      )}
    </div>
  );
}
