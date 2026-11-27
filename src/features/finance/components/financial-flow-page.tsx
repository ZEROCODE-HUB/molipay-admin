import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { downloadXlsx } from "@/shared/lib/download";
import { formatMoney } from "@/shared/lib/format";
import { useFinanceMonth } from "../finance.hooks";
import {
  CLIENT_COLORS,
  SERIES,
  collected,
  currentPeriod,
  dailyTotals,
  dayFilter,
  feeDeviation,
  operations,
  periodLabel,
  ratio,
  shortPeriodLabel,
  taxesCollected,
  topWithOthers,
  totalsByClient,
  totalsOf,
  volume,
} from "../finance.rules";
import { compactMoney, percent } from "@/shared/lib/compact";
import type { FinanceMonth } from "../finance.types";
import {
  AreaLines,
  ChartCard,
  Donut,
  FinBadge,
  FinPage,
  FinTable,
  Kpi,
  KpiGrid,
  LineItem,
  MoneyBars,
  QueryState,
  Row,
} from "@/shared/ui/dashboard-kit";
import { FinHeader } from "./finance-ui";

const CHECK_BADGE = {
  ok: <FinBadge tone="ok">OK</FinBadge>,
  review: <FinBadge tone="bad">REVISAR</FinBadge>,
  none: <FinBadge tone="mut">SIN TARIFA</FinBadge>,
} as const;

/** Dashboard financiero: flujo total de la plataforma (todos los clientes). */
export function FinancialFlowPage() {
  const [period, setPeriod] = useState(currentPeriod);
  const [segment, setSegment] = useState(0);
  const query = useFinanceMonth(period);

  return (
    <PermissionGuard permission="finance.dashboards.read">
      <FinPage>
        <FinHeader
          title="Flujo total"
          sub="Comisiones, recaudación e impuestos de todos los clientes"
          period={period}
          onPeriod={(p) => {
            setPeriod(p);
            setSegment(0);
          }}
          segment={segment}
          onSegment={setSegment}
          segments={query.data?.segments}
          actions={
            query.data && (
              <button
                type="button"
                className="fin-btn ghost"
                onClick={() => exportFlow(query.data!, segment)}
              >
                <FileSpreadsheet size={14} /> Excel
              </button>
            )
          }
        />
        <QueryState query={query}>
          {query.data && <FlowContent month={query.data} segment={segment} />}
        </QueryState>
      </FinPage>
    </PermissionGuard>
  );
}

function clientRows(month: FinanceMonth, segment: number) {
  const inPeriod = dayFilter(month.segments, segment);
  const names = new Map(month.clients.map((c) => [c.legajo, c]));
  return [...totalsByClient(month.rows, inPeriod).entries()]
    .map(([legajo, t]) => ({ legajo, name: names.get(legajo)?.name ?? legajo, t }))
    .sort((a, b) => volume(b.t) - volume(a.t));
}

function exportFlow(month: FinanceMonth, segment: number) {
  downloadXlsx(
    `flujo-${month.period}${segment ? `-sem${segment}` : ""}.xlsx`,
    clientRows(month, segment).map(({ legajo, name, t }) => {
      const fee = feeDeviation(t);
      return {
        Legajo: legajo,
        Cliente: name,
        Ingresos: t.inflow,
        Egresos: t.outflow,
        Operaciones: operations(t),
        "Comisión esperada": t.expectedFee,
        "Comisión cobrada (dep./ret.)": t.chargedFee,
        "Desvío %": fee.deviation == null ? "" : +(fee.deviation * 100).toFixed(2),
        "Comisiones totales": t.commissions,
        "DyC cobrado": t.dyc,
        "IIBB cobrado": t.iibb,
        "IVA s/ comisiones": t.vat,
        Estado: fee.check === "ok" ? "OK" : fee.check === "review" ? "REVISAR" : "Sin tarifa",
      };
    }),
    { sheetName: "Flujo por cliente" },
  );
}

function FlowContent({ month, segment }: { month: FinanceMonth; segment: number }) {
  const inPeriod = dayFilter(month.segments, segment);
  const total = totalsOf(month.rows, inPeriod);
  const rows = useMemo(() => clientRows(month, segment), [month, segment]);
  const days = dailyTotals(month, inPeriod);
  const vol = volume(total);
  const reviewCount = rows.filter((r) => feeDeviation(r.t).check === "review").length;
  const p = month.payway;

  return (
    <>
      <KpiGrid>
        <Kpi
          label="Volumen operado"
          value={compactMoney(vol)}
          sub={`${operations(total).toLocaleString("es-AR")} operaciones`}
        />
        <Kpi
          label="Comisiones cobradas"
          value={compactMoney(total.commissions)}
          sub={`Efectiva ${percent(ratio(total.commissions, vol), 2)} del volumen`}
        />
        <Kpi
          label="Impuestos cobrados"
          value={compactMoney(taxesCollected(total))}
          sub={`DyC ${compactMoney(total.dyc)} · IIBB ${compactMoney(total.iibb)}`}
        />
        <Kpi
          label="Recaudación total"
          value={compactMoney(collected(total))}
          sub="Comisiones + impuestos cobrados"
        />
        <Kpi
          label="Ingresos / Egresos"
          value={compactMoney(total.inflow)}
          sub={`Egresos ${compactMoney(total.outflow)}`}
        />
        <Kpi
          label="A revisar"
          value={String(reviewCount)}
          sub="Clientes fuera de ±5% de su tarifa"
          tone={reviewCount ? "dn" : "up"}
        />
      </KpiGrid>

      <Row kind="r2">
        <ChartCard title="Volumen diario" hint="Ingresos vs egresos del período">
          <AreaLines
            data={days.map((d) => ({ x: d.label, i: d.totals.inflow, e: d.totals.outflow }))}
            xKey="x"
            series={[
              { key: "i", name: "Ingresos", color: SERIES.inflow },
              { key: "e", name: "Egresos", color: SERIES.outflow },
            ]}
          />
        </ChartCard>
        <ChartCard title="Comisiones por cliente" hint="Participación en lo recaudado">
          <Donut
            items={topWithOthers(
              rows.filter((r) => r.t.commissions > 0),
              (r) => r.t.commissions,
              (r) => r.name,
            )}
            centerValue={compactMoney(total.commissions)}
            centerLabel="comisiones"
          />
        </ChartCard>
      </Row>

      <Row kind="r2b">
        <ChartCard title="Comisiones + impuesto cobrado por día" hint="Recaudación diaria">
          <MoneyBars
            stacked
            data={days.map((d) => ({
              x: d.label.slice(0, 2),
              c: d.totals.commissions,
              t: taxesCollected(d.totals),
            }))}
            xKey="x"
            series={[
              { key: "c", name: "Comisiones", color: SERIES.commissions },
              { key: "t", name: "Impuesto cobrado", color: SERIES.taxes },
            ]}
          />
        </ChartCard>
        <ChartCard title="Histórico mensual de comisiones" hint="Últimos 12 meses">
          <MoneyBars
            data={month.history.map((h) => ({ x: shortPeriodLabel(h.period), c: h.commissions }))}
            xKey="x"
            series={[{ key: "c", name: "Comisiones", color: SERIES.collected }]}
          />
        </ChartCard>
      </Row>

      <Row kind="r2b">
        <ChartCard
          title="Payway"
          hint={`Lotes acreditados en ${periodLabel(month.period)} · ${p.batches} lote(s)`}
        >
          <LineItem label="Importe bruto" value={p.gross} />
          <LineItem label="Costo de servicio Payway" value={-p.serviceCost} />
          <LineItem label="Impuestos Payway" value={-p.taxes} />
          <LineItem label="Tasa MoliPay" value={-p.molipayRate} />
          <LineItem label="Comisión cierre de lote" value={-p.batchClosing} />
          <LineItem label="Acreditado a comercios" value={p.credited} total />
          <div className="fin-note mt-3">
            Saldo contable de la recaudadora Payway: {formatMoney(month.balances.paywayCollector)}.
            La cuenta recaudadora definitiva está pendiente de definir.
          </div>
        </ChartCard>
        <ChartCard title="Cuentas de impuestos" hint="Saldo a hoy, neto de lo ya pagado">
          {month.taxesWithheld != null && (
            <LineItem label="Impuestos retenidos a depositar" value={month.taxesWithheld} />
          )}
          {month.taxesPaid != null && (
            <LineItem label="Ya pagados (DyC + IIBB)" value={month.taxesPaid} />
          )}
          <LineItem label="IVA débito fiscal (comisiones)" value={month.balances.vatPayable} />
          <div className="fin-note mt-3">
            Al marcar una presentación como pagada en Impuestos, el importe baja de lo retenido.
          </div>
        </ChartCard>
      </Row>

      <ChartCard
        flush
        title="Detalle por cliente"
        hint="Comisión esperada con la tarifa vigente (depósitos y retiros) vs cobrada"
      >
        <FinTable>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Ingresos</th>
              <th>Egresos</th>
              <th>Comisión esperada</th>
              <th>Comisión cobrada</th>
              <th>Dif. %</th>
              <th>Comisiones totales</th>
              <th>Impuesto cobrado</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ legajo, name, t }, i) => {
              const fee = feeDeviation(t);
              return (
                <tr key={legajo}>
                  <td>
                    <b style={{ color: CLIENT_COLORS[i] ?? "var(--fin-mut)" }}>●</b> {name}
                  </td>
                  <td>{formatMoney(t.inflow)}</td>
                  <td>{formatMoney(t.outflow)}</td>
                  <td>{formatMoney(t.expectedFee)}</td>
                  <td>{formatMoney(t.chargedFee)}</td>
                  <td className={fee.check === "review" ? "dn" : fee.check === "ok" ? "up" : ""}>
                    {percent(fee.deviation)}
                  </td>
                  <td>{formatMoney(t.commissions)}</td>
                  <td>{formatMoney(taxesCollected(t))}</td>
                  <td>{CHECK_BADGE[fee.check]}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="left">
                  Sin movimientos en {periodLabel(month.period)}.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td>Total</td>
                <td>{formatMoney(total.inflow)}</td>
                <td>{formatMoney(total.outflow)}</td>
                <td>{formatMoney(total.expectedFee)}</td>
                <td>{formatMoney(total.chargedFee)}</td>
                <td>{percent(feeDeviation(total).deviation)}</td>
                <td>{formatMoney(total.commissions)}</td>
                <td>{formatMoney(taxesCollected(total))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </FinTable>
      </ChartCard>
    </>
  );
}
