import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { formatIsoDate, formatMoney } from "@/shared/lib/format";
import { useFinanceMonth } from "../finance.hooks";
import {
  CLIENT_COLORS,
  OTHERS_COLOR,
  SERIES,
  currentPeriod,
  dayFilter,
  dycExpected,
  ratio,
  topWithOthers,
  totalsByClient,
  totalsOf,
} from "../finance.rules";
import { compactMoney, percent } from "@/shared/lib/compact";
import type { Filing, FilingStatus, FinanceMonth } from "../finance.types";
import {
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

const FILING_BADGE: Record<FilingStatus, { tone: "mut" | "warn" | "ok"; text: string }> = {
  generada: { tone: "mut", text: "GENERADA" },
  presentada: { tone: "warn", text: "PRESENTADA" },
  pagada: { tone: "ok", text: "PAGADA" },
};

/** Vista impositiva interna: DyC esperado contra cobrado, IIBB, IVA y presentaciones. */
export function TaxesDashboardPage() {
  const [period, setPeriod] = useState(currentPeriod);
  const [segment, setSegment] = useState(0);
  const query = useFinanceMonth(period);

  return (
    <PermissionGuard permission="finance.dashboards.read">
      <FinPage>
        <FinHeader
          title="Impuesto a los débitos y créditos"
          sub={
            query.data
              ? `Alícuota sobre ingresos + egresos · cortes ${query.data.segments
                  .map((s) => `${Number(s.from.slice(8, 10))}–${Number(s.to.slice(8, 10))}`)
                  .join(" / ")}`
              : "Alícuota sobre ingresos + egresos"
          }
          period={period}
          onPeriod={(p) => {
            setPeriod(p);
            setSegment(0);
          }}
          segment={segment}
          onSegment={setSegment}
          segments={query.data?.segments}
        />
        <QueryState query={query}>
          {query.data && <TaxesContent month={query.data} segment={segment} />}
        </QueryState>
      </FinPage>
    </PermissionGuard>
  );
}

function TaxesContent({ month, segment }: { month: FinanceMonth; segment: number }) {
  const inPeriod = dayFilter(month.segments, segment);
  const total = totalsOf(month.rows, inPeriod);
  const rIn = month.dycInflowRate;
  const rOut = month.dycOutflowRate;
  const expected = dycExpected(total, rIn, rOut);
  const diff = total.dyc - expected;
  const names = new Map(month.clients.map((c) => [c.legajo, c.name]));

  const clients = [...totalsByClient(month.rows, inPeriod).entries()]
    .map(([legajo, t]) => ({
      legajo,
      name: names.get(legajo) ?? legajo,
      expected: dycExpected(t, rIn, rOut),
      dyc: t.dyc,
      iibb: t.iibb,
      vat: t.vat,
    }))
    .filter((c) => c.expected > 0 || c.dyc > 0 || c.iibb > 0 || c.vat > 0)
    .sort((a, b) => b.expected - a.expected);
  const top = clients.slice(0, CLIENT_COLORS.length);

  const bySegment = month.segments.map((s) => {
    const f = dayFilter(month.segments, s.number);
    const t = totalsOf(month.rows, f);
    const perClient = totalsByClient(month.rows, f);
    return {
      segment: s,
      expected: dycExpected(t, rIn, rOut),
      collected: t.dyc,
      iibb: t.iibb,
      byClient: top.map((c) => {
        const ct = perClient.get(c.legajo);
        return ct ? dycExpected(ct, rIn, rOut) : 0;
      }),
    };
  });
  const visible = segment ? bySegment.filter((x) => x.segment.number === segment) : bySegment;

  return (
    <>
      <KpiGrid>
        <Kpi
          label="A pagar (esperado)"
          value={compactMoney(expected)}
          sub="Ingresos + egresos × alícuota"
        />
        <Kpi
          label="Cobrado real"
          value={compactMoney(total.dyc)}
          sub="Retenido en las operaciones"
        />
        <Kpi
          label="Diferencia"
          value={compactMoney(diff)}
          sub={
            Math.abs(diff) < 1 ? "Sin diferencia" : diff > 0 ? "Cobrado de más" : "Cobrado de menos"
          }
          tone={diff >= 0 ? "up" : "dn"}
        />
        <Kpi
          label="Cobertura"
          value={percent(ratio(total.dyc, expected))}
          sub="Cobrado / esperado"
        />
        <Kpi
          label="Alícuota"
          value={`${String(rIn).replace(".", ",")}%`}
          sub={
            rIn === rOut
              ? "Ingresos y egresos (parámetro)"
              : `Egresos ${String(rOut).replace(".", ",")}%`
          }
        />
        <Kpi
          label="IIBB · IVA"
          value={compactMoney(total.iibb)}
          sub={`IVA s/ comisiones ${compactMoney(total.vat)}`}
        />
      </KpiGrid>

      <Row kind="r2b">
        <ChartCard title="A pagar por semana y cliente" hint="Impuesto esperado">
          <MoneyBars
            stacked
            data={bySegment.map((x) => {
              const row: Record<string, string | number> = { x: `Sem ${x.segment.number}` };
              x.byClient.forEach((v, i) => (row[`c${i}`] = v));
              row.o = Math.max(0, x.expected - x.byClient.reduce((s, v) => s + v, 0));
              return row;
            })}
            xKey="x"
            series={[
              ...top.map((c, i) => ({ key: `c${i}`, name: c.name, color: CLIENT_COLORS[i]! })),
              ...(clients.length > top.length
                ? [{ key: "o", name: "Otros", color: OTHERS_COLOR }]
                : []),
            ]}
          />
        </ChartCard>
        <ChartCard title="Esperado vs cobrado por semana" hint="Todos los clientes">
          <MoneyBars
            data={bySegment.map((x) => ({
              x: `Sem ${x.segment.number}`,
              e: x.expected,
              c: x.collected,
            }))}
            xKey="x"
            series={[
              { key: "e", name: "A pagar", color: SERIES.expected },
              { key: "c", name: "Cobrado", color: SERIES.collected },
            ]}
          />
        </ChartCard>
      </Row>

      <ChartCard
        flush
        className="mb-4"
        title="Cuadro semanal"
        hint={segment ? `Semana ${segment}` : "Mes completo"}
      >
        <FinTable>
          <thead>
            <tr>
              <th>Semana</th>
              {top.map((c) => (
                <th key={c.legajo}>{c.name}</th>
              ))}
              {clients.length > top.length && <th>Otros</th>}
              <th>Total a pagar</th>
              <th>Cobrado real</th>
              <th>Diferencia</th>
              <th>IIBB cobrado</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((x) => {
              const d = x.collected - x.expected;
              const others = x.expected - x.byClient.reduce((s, v) => s + v, 0);
              return (
                <tr key={x.segment.number}>
                  <td>
                    Semana {x.segment.number} ({Number(x.segment.from.slice(8, 10))}–
                    {Number(x.segment.to.slice(8, 10))})
                  </td>
                  {x.byClient.map((v, i) => (
                    <td key={i}>{formatMoney(v)}</td>
                  ))}
                  {clients.length > top.length && <td>{formatMoney(others)}</td>}
                  <td>
                    <b>{formatMoney(x.expected)}</b>
                  </td>
                  <td>{formatMoney(x.collected)}</td>
                  <td className={d >= 0 ? "up" : "dn"}>{formatMoney(d)}</td>
                  <td>{formatMoney(x.iibb)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total período</td>
              {top.map((c) => (
                <td key={c.legajo}>{formatMoney(c.expected)}</td>
              ))}
              {clients.length > top.length && (
                <td>
                  {formatMoney(clients.slice(top.length).reduce((s, c) => s + c.expected, 0))}
                </td>
              )}
              <td>{formatMoney(expected)}</td>
              <td>{formatMoney(total.dyc)}</td>
              <td className={diff >= 0 ? "up" : "dn"}>{formatMoney(diff)}</td>
              <td>{formatMoney(total.iibb)}</td>
            </tr>
          </tfoot>
        </FinTable>
      </ChartCard>

      <Row kind="r2b">
        <ChartCard flush title="Por cliente" hint="Esperado vs cobrado">
          <FinTable>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>A pagar</th>
                <th>Cobrado</th>
                <th>Diferencia</th>
                <th>IIBB</th>
                <th>IVA</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c, i) => {
                const d = c.dyc - c.expected;
                return (
                  <tr key={c.legajo}>
                    <td>
                      <b style={{ color: CLIENT_COLORS[i] ?? OTHERS_COLOR }}>●</b> {c.name}
                    </td>
                    <td>{formatMoney(c.expected)}</td>
                    <td>{formatMoney(c.dyc)}</td>
                    <td className={d >= -1 ? "up" : "dn"}>{formatMoney(d)}</td>
                    <td>{formatMoney(c.iibb)}</td>
                    <td>{formatMoney(c.vat)}</td>
                  </tr>
                );
              })}
              {clients.length === 0 && (
                <tr>
                  <td colSpan={6} className="left">
                    Sin impuestos en el período.
                  </td>
                </tr>
              )}
            </tbody>
          </FinTable>
        </ChartCard>
        <ChartCard title="Reparto del impuesto a pagar" hint="Por cliente">
          <Donut
            items={topWithOthers(
              clients,
              (c) => c.expected,
              (c) => c.name,
            )}
            centerValue={compactMoney(expected)}
            centerLabel="a pagar"
          />
        </ChartCard>
      </Row>

      <FilingsCard month={month} />
    </>
  );
}

function FilingList({ title, filings }: { title: string; filings: Filing[] }) {
  return (
    <div>
      <div className="fin-hint mb-1 font-semibold uppercase tracking-wide">{title}</div>
      {filings.length === 0 ? (
        <div className="fin-note">Todavía no se generaron presentaciones.</div>
      ) : (
        filings.map((f) => (
          <div key={f.segment} className="fin-line-item">
            <span>
              Tramo {f.segment}
              {f.dueDate && (
                <span className="text-[color:var(--fin-mut)]">
                  {" "}
                  · vence {formatIsoDate(f.dueDate)}
                </span>
              )}
            </span>
            <span className="flex items-center gap-2">
              {formatMoney(f.amount)}
              <FinBadge tone={FILING_BADGE[f.status].tone}>{FILING_BADGE[f.status].text}</FinBadge>
            </span>
          </div>
        ))
      )}
    </div>
  );
}

/** Presentaciones del mes: generada -> presentada -> pagada (al pagar baja lo retenido). */
function FilingsCard({ month }: { month: FinanceMonth }) {
  return (
    <ChartCard title="Presentaciones del mes" hint="Al marcarlas pagadas se netean de lo retenido">
      <div className="grid gap-5 md:grid-cols-2">
        <FilingList title="Débitos y Créditos" filings={month.filings.dyc} />
        <FilingList title="Ingresos Brutos" filings={month.filings.iibb} />
      </div>
      {month.taxesWithheld != null && (
        <div className="mt-3">
          <LineItem label="Retenido pendiente de pago (hoy)" value={month.taxesWithheld} total />
        </div>
      )}
      <Link to="/admin/comercios/impuestos" className="fin-btn ghost mt-3 no-underline">
        Ir a Impuestos para presentar o pagar
      </Link>
    </ChartCard>
  );
}
