import { useMemo, useState } from "react";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { formatMoney } from "@/shared/lib/format";
import { useFinanceMonth } from "../finance.hooks";
import {
  CLIENT_COLORS,
  EMPTY_TOTALS,
  OTHERS_COLOR,
  SERIES,
  collected,
  currentPeriod,
  dailyTotals,
  dayFilter,
  feeDeviation,
  operations,
  periodLabel,
  ratio,
  taxesCollected,
  topWithOthers,
  totalsByClient,
  totalsOf,
  volume,
  weeklyGrowth,
} from "../finance.rules";
import { compactMoney, percent } from "@/shared/lib/compact";
import type { FinanceClient, FinanceMonth, Totals } from "../finance.types";
import {
  AreaLines,
  ChartCard,
  Donut,
  FinBadge,
  FinPage,
  FinTable,
  Kpi,
  KpiGrid,
  MoneyBars,
  QueryState,
  Row,
} from "@/shared/ui/dashboard-kit";
import { FinHeader } from "./finance-ui";

const colorAt = (i: number) => CLIENT_COLORS[i] ?? OTHERS_COLOR;
const shortName = (n: string) => (n.length > 14 ? `${n.slice(0, 13)}…` : n);

type Ranked = { legajo: string; name: string; t: Totals };

/**
 * Dashboard por cliente, en el orden de la propuesta: cliente elegido (KPIs y
 * rendimiento), comparativa de todos los clientes y despues el detalle del elegido.
 */
export function ClientDashboardPage() {
  const [period, setPeriod] = useState(currentPeriod);
  const [segment, setSegment] = useState(0);
  const [legajo, setLegajo] = useState<string | null>(null);
  const query = useFinanceMonth(period);

  return (
    <PermissionGuard permission="finance.dashboards.read">
      <FinPage>
        <FinHeader
          title="Dashboard por cliente"
          sub="Detalle operativo, comisiones y estado frente a tarifa"
          period={period}
          onPeriod={(p) => {
            setPeriod(p);
            setSegment(0);
          }}
          segment={segment}
          onSegment={setSegment}
          segments={query.data?.segments}
        />
        <QueryState
          query={query}
          empty={query.data?.rows.length === 0 && `Sin movimientos en ${periodLabel(period)}.`}
        >
          {query.data && (
            <ClientContent
              month={query.data}
              segment={segment}
              legajo={legajo}
              onSelect={setLegajo}
            />
          )}
        </QueryState>
      </FinPage>
    </PermissionGuard>
  );
}

function ClientContent({
  month,
  segment,
  legajo,
  onSelect,
}: {
  month: FinanceMonth;
  segment: number;
  legajo: string | null;
  onSelect: (l: string) => void;
}) {
  const clients = useMemo(() => new Map(month.clients.map((c) => [c.legajo, c])), [month]);
  const ranking = useMemo<Ranked[]>(() => {
    const inPeriod = dayFilter(month.segments, segment);
    return [...totalsByClient(month.rows, inPeriod).entries()]
      .map(([l, t]) => ({ legajo: l, name: clients.get(l)?.name ?? l, t }))
      .filter((r) => volume(r.t) > 0 || r.t.commissions > 0)
      .sort((a, b) => volume(b.t) - volume(a.t));
  }, [month, segment, clients]);
  const selected = legajo && ranking.some((r) => r.legajo === legajo) ? legajo : ranking[0]?.legajo;

  if (!selected) {
    return <div className="fin-note">Sin movimientos de clientes en el período.</div>;
  }
  const client = clients.get(selected);
  const name = client?.name ?? selected;
  const position = ranking.findIndex((r) => r.legajo === selected) + 1;
  const totalVolume = ranking.reduce((s, r) => s + volume(r.t), 0);
  const totalCollected = ranking.reduce((s, r) => s + collected(r.t), 0);

  const inPeriod = dayFilter(month.segments, segment);
  const t = totalsOf(month.rows, inPeriod, selected);
  const days = dailyTotals(month, inPeriod, selected);
  const weeks = month.segments.map((s) => ({
    number: s.number,
    label: `Sem ${s.number}`,
    range: `${Number(s.from.slice(8, 10))}–${Number(s.to.slice(8, 10))}`,
    totals: totalsOf(month.rows, dayFilter(month.segments, s.number), selected),
  }));

  return (
    <>
      <ClientChips ranking={ranking} selected={selected} onSelect={onSelect} />

      <ClientKpis
        t={t}
        days={days}
        weeks={weeks}
        name={name}
        position={position}
        count={ranking.length}
        segment={segment}
        totalVolume={totalVolume}
        totalCollected={totalCollected}
      />

      <RankingTable
        ranking={ranking}
        selected={selected}
        onSelect={onSelect}
        totalVolume={totalVolume}
        totalCollected={totalCollected}
      />

      <Row kind="r2b">
        <ChartCard title="Recaudación por cliente" hint="Comisión + impuesto cobrado">
          <MoneyBars
            stacked
            data={ranking.slice(0, 8).map((r) => ({
              x: shortName(r.name),
              c: r.t.commissions,
              t: taxesCollected(r.t),
            }))}
            xKey="x"
            series={[
              { key: "c", name: "Comisión", color: SERIES.commissions },
              { key: "t", name: "Impuesto", color: SERIES.taxes },
            ]}
          />
        </ChartCard>
        <ChartCard title="Participación en la recaudación" hint="Peso de cada cliente">
          <Donut
            items={topWithOthers(
              ranking,
              (r) => collected(r.t),
              (r) => r.name,
            )}
            centerValue={compactMoney(totalCollected)}
            centerLabel="recaudado"
          />
        </ChartCard>
      </Row>

      <ChartCard
        className="mb-4"
        title="Recaudación por semana y cliente"
        hint="Comisión + impuesto, apilado por cliente"
      >
        <MoneyBars
          stacked
          height={240}
          data={month.segments.map((s) => {
            const perClient = totalsByClient(month.rows, dayFilter(month.segments, s.number));
            const row: Record<string, string | number> = { x: `Semana ${s.number}` };
            let rest = 0;
            ranking.forEach((r, i) => {
              const v = collected(perClient.get(r.legajo) ?? EMPTY_TOTALS);
              if (i < CLIENT_COLORS.length) row[`c${i}`] = v;
              else rest += v;
            });
            row.o = rest;
            return row;
          })}
          xKey="x"
          series={[
            ...ranking
              .slice(0, CLIENT_COLORS.length)
              .map((r, i) => ({ key: `c${i}`, name: r.name, color: colorAt(i) })),
            ...(ranking.length > CLIENT_COLORS.length
              ? [{ key: "o", name: "Otros", color: OTHERS_COLOR }]
              : []),
          ]}
        />
      </ChartCard>

      <Row kind="r2">
        <ChartCard title={`Evolución diaria · ${name}`} hint="Ingresos y egresos">
          <AreaLines
            data={days.map((d) => ({ x: d.label, i: d.totals.inflow, e: d.totals.outflow }))}
            xKey="x"
            series={[
              { key: "i", name: "Ingresos", color: SERIES.inflow },
              { key: "e", name: "Egresos", color: SERIES.outflow },
            ]}
          />
        </ChartCard>
        <TariffCard client={client} totals={t} />
      </Row>

      <Row kind="r2b">
        <ChartCard title="Comisión por día" hint="Cobrada vs esperada con tarifa (dep./ret.)">
          <AreaLines
            data={days.map((d) => ({
              x: d.label,
              c: d.totals.chargedFee,
              e: d.totals.expectedFee,
            }))}
            xKey="x"
            series={[
              { key: "c", name: "Cobrada", color: SERIES.collected },
              { key: "e", name: "Esperada", color: SERIES.expected },
            ]}
          />
        </ChartCard>
        <ChartCard title="Por semana" hint="Comisión cobrada vs esperada">
          <MoneyBars
            data={weeks.map((w) => ({
              x: w.label,
              c: w.totals.chargedFee,
              e: w.totals.expectedFee,
            }))}
            xKey="x"
            series={[
              { key: "c", name: "Cobrada", color: SERIES.collected },
              { key: "e", name: "Esperada", color: SERIES.expected },
            ]}
          />
        </ChartCard>
      </Row>

      <Row kind="r2">
        <WeeksTable month={month} legajo={selected} name={name} weeks={weeks} />
        <ProfileCard month={month} client={client} days={days} />
      </Row>

      <DailyTable days={days} />
    </>
  );
}

function ClientChips({
  ranking,
  selected,
  onSelect,
}: {
  ranking: Ranked[];
  selected: string;
  onSelect: (l: string) => void;
}) {
  return (
    <div className="fin-chips">
      {ranking.slice(0, 12).map((r, i) => (
        <button
          key={r.legajo}
          type="button"
          className={`fin-chip ${r.legajo === selected ? "on" : ""}`}
          onClick={() => onSelect(r.legajo)}
        >
          <i style={{ background: colorAt(i) }} />#{i + 1} {r.name}
        </button>
      ))}
      {ranking.length > 12 && (
        <select
          className="fin-input"
          aria-label="Otros clientes"
          value={ranking.slice(12).some((r) => r.legajo === selected) ? selected : ""}
          onChange={(e) => e.target.value && onSelect(e.target.value)}
        >
          <option value="">Más clientes…</option>
          {ranking.slice(12).map((r, i) => (
            <option key={r.legajo} value={r.legajo}>
              #{i + 13} {r.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function ClientKpis({
  t,
  days,
  weeks,
  name,
  position,
  count,
  segment,
  totalVolume,
  totalCollected,
}: {
  t: Totals;
  days: { label: string; totals: Totals }[];
  weeks: { totals: Totals }[];
  name: string;
  position: number;
  count: number;
  segment: number;
  totalVolume: number;
  totalCollected: number;
}) {
  const active = days.filter((d) => volume(d.totals) > 0);
  const best = active.reduce<(typeof days)[number] | null>(
    (b, d) => (!b || volume(d.totals) > volume(b.totals) ? d : b),
    null,
  );
  const growth = weeklyGrowth(weeks.map((w) => volume(w.totals)));
  const ops = operations(t);
  const vol = volume(t);
  const fee = feeDeviation(t);

  return (
    <>
      <KpiGrid>
        <Kpi label="Ingresos" value={compactMoney(t.inflow)} sub={`${t.inflowOps} operaciones`} />
        <Kpi label="Egresos" value={compactMoney(t.outflow)} sub={`${t.outflowOps} operaciones`} />
        <Kpi
          label="Comisión cobrada"
          value={compactMoney(t.commissions)}
          sub={`Esperada ${compactMoney(t.expectedFee)} (dep./ret.)`}
        />
        <Kpi
          label="Desvío vs tarifa"
          value={percent(fee.deviation)}
          sub={
            fee.check === "none"
              ? "Sin tarifa de depósito/retiro"
              : fee.check === "ok"
                ? "Dentro de ±5%"
                : "Fuera de ±5% · revisar"
          }
          tone={fee.check === "review" ? "dn" : fee.check === "ok" ? "up" : undefined}
        />
        <Kpi
          label="Impuesto cobrado"
          value={compactMoney(taxesCollected(t))}
          sub={`DyC ${compactMoney(t.dyc)} · IIBB ${compactMoney(t.iibb)}`}
        />
        <Kpi
          label="Recaudación total"
          value={compactMoney(collected(t))}
          sub={`${percent(ratio(collected(t), totalCollected))} del total`}
        />
      </KpiGrid>

      <ChartCard
        className="mb-4"
        title={`KPIs de rendimiento · ${name}`}
        hint={`Puesto #${position} de ${count} por volumen · ${segment ? `Semana ${segment}` : "mes completo"}`}
      >
        <div className="fin-kpis !mb-0 xl:!grid-cols-4">
          <Kpi
            label="Volumen total"
            value={compactMoney(vol)}
            sub={`${percent(ratio(vol, totalVolume))} del volumen total`}
          />
          <Kpi
            label="Ticket promedio"
            value={formatMoney(ops ? vol / ops : 0)}
            sub={`${ops} operaciones`}
          />
          <Kpi
            label="Volumen por día activo"
            value={compactMoney(active.length ? vol / active.length : 0)}
            sub={`${active.length} días con actividad`}
          />
          <Kpi
            label="Mejor día"
            value={best ? compactMoney(volume(best.totals)) : "—"}
            sub={best?.label}
          />
          <Kpi
            label="Ratio ingreso / egreso"
            value={
              t.outflow
                ? `${(t.inflow / t.outflow).toFixed(2).replace(".", ",")}x`
                : "solo ingresos"
            }
            sub={`Ingresos ${percent(ratio(t.inflow, vol))} del volumen`}
          />
          <Kpi
            label="Comisión efectiva"
            value={percent(ratio(t.commissions, vol), 2)}
            sub="Sobre volumen operado"
          />
          <Kpi
            label="Rendimiento por operación"
            value={formatMoney(ops ? t.commissions / ops : 0)}
            sub="Comisión media por operación"
          />
          <Kpi
            label="Crecimiento semanal"
            value={percent(growth)}
            sub={growth == null ? "Sin datos suficientes" : "Última vs primera semana activa"}
            tone={growth == null ? undefined : growth >= 0 ? "up" : "dn"}
          />
        </div>
      </ChartCard>
    </>
  );
}

function RankingTable({
  ranking,
  selected,
  onSelect,
  totalVolume,
  totalCollected,
}: {
  ranking: Ranked[];
  selected: string;
  onSelect: (l: string) => void;
  totalVolume: number;
  totalCollected: number;
}) {
  const sum = (f: (t: Totals) => number) => ranking.reduce((s, r) => s + f(r.t), 0);
  return (
    <ChartCard
      flush
      className="mb-4"
      title="Recaudado por cliente"
      hint="Todos los clientes · clic en una fila para ver su detalle"
    >
      <FinTable>
        <thead>
          <tr>
            <th>Cliente (por volumen)</th>
            <th>Volumen</th>
            <th>% volumen</th>
            <th>Ingresos</th>
            <th>Egresos</th>
            <th>Operaciones</th>
            <th>Comisión cobrada</th>
            <th>Impuesto cobrado</th>
            <th>Recaudación total</th>
            <th>% del total</th>
            <th>Comisión efectiva</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((r, i) => (
            <tr
              key={r.legajo}
              onClick={() => onSelect(r.legajo)}
              className={`cursor-pointer ${r.legajo === selected ? "sel" : ""}`}
            >
              <td>
                #{i + 1} <b style={{ color: colorAt(i) }}>●</b> <b>{r.name}</b>
              </td>
              <td>
                <b>{formatMoney(volume(r.t))}</b>
              </td>
              <td>{percent(ratio(volume(r.t), totalVolume))}</td>
              <td>{formatMoney(r.t.inflow)}</td>
              <td>{formatMoney(r.t.outflow)}</td>
              <td>{operations(r.t)}</td>
              <td>{formatMoney(r.t.commissions)}</td>
              <td>{formatMoney(taxesCollected(r.t))}</td>
              <td>
                <b>{formatMoney(collected(r.t))}</b>
              </td>
              <td>{percent(ratio(collected(r.t), totalCollected))}</td>
              <td>{percent(ratio(r.t.commissions, volume(r.t)), 2)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td>{formatMoney(totalVolume)}</td>
            <td>100%</td>
            <td>{formatMoney(sum((t) => t.inflow))}</td>
            <td>{formatMoney(sum((t) => t.outflow))}</td>
            <td>{sum(operations)}</td>
            <td>{formatMoney(sum((t) => t.commissions))}</td>
            <td>{formatMoney(sum(taxesCollected))}</td>
            <td>{formatMoney(totalCollected)}</td>
            <td>100%</td>
            <td />
          </tr>
        </tfoot>
      </FinTable>
    </ChartCard>
  );
}

function WeeksTable({
  month,
  legajo,
  name,
  weeks,
}: {
  month: FinanceMonth;
  legajo: string;
  name: string;
  weeks: { number: number; range: string; totals: Totals }[];
}) {
  const m = totalsOf(month.rows, () => true, legajo);
  return (
    <ChartCard
      flush
      title={`${name}: recaudado por semana`}
      hint={`Cortes ${weeks.map((w) => w.range).join(" / ")}`}
    >
      <FinTable scroll={false}>
        <thead>
          <tr>
            <th>Semana</th>
            <th>Ingresos</th>
            <th>Egresos</th>
            <th>Com. esperada</th>
            <th>Com. cobrada</th>
            <th>Impuesto</th>
            <th>Recaudación</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.number}>
              <td>
                Semana {w.number} <span className="text-[color:var(--fin-mut)]">({w.range})</span>
              </td>
              <td>{formatMoney(w.totals.inflow)}</td>
              <td>{formatMoney(w.totals.outflow)}</td>
              <td>{formatMoney(w.totals.expectedFee)}</td>
              <td>{formatMoney(w.totals.commissions)}</td>
              <td>{formatMoney(taxesCollected(w.totals))}</td>
              <td>
                <b>{formatMoney(collected(w.totals))}</b>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Mes completo</td>
            <td>{formatMoney(m.inflow)}</td>
            <td>{formatMoney(m.outflow)}</td>
            <td>{formatMoney(m.expectedFee)}</td>
            <td>{formatMoney(m.commissions)}</td>
            <td>{formatMoney(taxesCollected(m))}</td>
            <td>{formatMoney(collected(m))}</td>
          </tr>
        </tfoot>
      </FinTable>
    </ChartCard>
  );
}

function DailyTable({ days }: { days: { day: number; label: string; totals: Totals }[] }) {
  const active = days.filter((d) => volume(d.totals) > 0 || d.totals.commissions > 0);
  return (
    <ChartCard flush title="Detalle diario" hint="Días con operaciones">
      <FinTable>
        <thead>
          <tr>
            <th>Día</th>
            <th>Ingresos</th>
            <th>Egresos</th>
            <th>Operaciones</th>
            <th>Comisión esperada</th>
            <th>Comisión cobrada</th>
            <th>Dif. %</th>
            <th>Comisiones totales</th>
            <th>Impuesto</th>
          </tr>
        </thead>
        <tbody>
          {active.map((d) => {
            const f = feeDeviation(d.totals);
            return (
              <tr key={d.day}>
                <td>{d.label}</td>
                <td>{formatMoney(d.totals.inflow)}</td>
                <td>{formatMoney(d.totals.outflow)}</td>
                <td>{operations(d.totals)}</td>
                <td>{formatMoney(d.totals.expectedFee)}</td>
                <td>{formatMoney(d.totals.chargedFee)}</td>
                <td className={f.check === "review" ? "dn" : f.check === "ok" ? "up" : ""}>
                  {percent(f.deviation)}
                </td>
                <td>{formatMoney(d.totals.commissions)}</td>
                <td>{formatMoney(taxesCollected(d.totals))}</td>
              </tr>
            );
          })}
          {active.length === 0 && (
            <tr>
              <td colSpan={9} className="left">
                Sin operaciones en el período.
              </td>
            </tr>
          )}
        </tbody>
      </FinTable>
    </ChartCard>
  );
}

/** Perfil transaccional (BCRA): lo operado contra el perfil mensual y los topes diarios. */
function ProfileCard({
  month,
  client,
  days,
}: {
  month: FinanceMonth;
  client: FinanceClient | undefined;
  days: { label: string; totals: Totals }[];
}) {
  // El perfil es mensual: se compara contra el mes completo aunque se mire una semana.
  const monthTotals = client ? totalsOf(month.rows, () => true, client.legajo) : EMPTY_TOTALS;
  const monthVolume = volume(monthTotals);
  const maxDay = days.reduce((m, d) => Math.max(m, volume(d.totals)), 0);
  const maxDayOps = days.reduce((m, d) => Math.max(m, operations(d.totals)), 0);
  const usage = client?.monthlyProfile ? monthVolume / client.monthlyProfile : null;

  const Meter = ({ value }: { value: number | null }) =>
    value == null ? null : (
      <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[color:var(--fin-seg)]">
        <div
          className="h-full rounded"
          style={{
            width: `${Math.min(100, value * 100)}%`,
            background: value > 1 ? "#dc2626" : value > 0.8 ? "#c8921e" : "#059669",
          }}
        />
      </div>
    );

  return (
    <ChartCard title="Perfil transaccional" hint="Límites del cliente (monitoreo BCRA)">
      <div className="space-y-4 text-[13px]">
        <div>
          <div className="flex justify-between gap-2">
            <span className="text-[color:var(--fin-mut)]">Uso del perfil mensual</span>
            <b>{client?.monthlyProfile ? percent(usage) : "Sin perfil"}</b>
          </div>
          <Meter value={usage} />
          <div className="mt-1 text-[11px] text-[color:var(--fin-mut)]">
            {formatMoney(monthVolume)}
            {client?.monthlyProfile ? ` de ${formatMoney(client.monthlyProfile)}` : ""}
            {client?.monthlyProfileOps
              ? ` · ${operations(monthTotals)} de ${client.monthlyProfileOps} ops`
              : ""}
          </div>
        </div>
        <div>
          <div className="flex justify-between gap-2">
            <span className="text-[color:var(--fin-mut)]">Mayor volumen diario</span>
            <b>{formatMoney(maxDay)}</b>
          </div>
          {client?.dailyLimit ? (
            <>
              <Meter value={maxDay / client.dailyLimit} />
              <div className="mt-1 text-[11px] text-[color:var(--fin-mut)]">
                Tope diario {formatMoney(client.dailyLimit)}
              </div>
            </>
          ) : (
            <div className="text-[11px] text-[color:var(--fin-mut)]">Sin tope diario de monto</div>
          )}
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[color:var(--fin-mut)]">Máx. operaciones en un día</span>
          <b>
            {maxDayOps}
            {client?.dailyOpsLimit ? ` / ${client.dailyOpsLimit}` : ""}
          </b>
        </div>
        {usage != null && usage > 1 && <FinBadge tone="bad">SUPERÓ SU PERFIL MENSUAL</FinBadge>}
      </div>
    </ChartCard>
  );
}

const tariffText = (f: FinanceClient["tariffs"][number] | undefined) =>
  !f
    ? "—"
    : f.mode === "Fijo"
      ? formatMoney(f.fixedAmount)
      : `${String(f.percentage ?? 0).replace(".", ",")}%`;

/** Tarifa con numeros grandes (ingresos / egresos), como la propuesta, y el resto en tabla. */
function TariffCard({ client, totals }: { client: FinanceClient | undefined; totals: Totals }) {
  const deposit = client?.tariffs.find((f) => f.type === "Depósito");
  const withdrawal = client?.tariffs.find((f) => f.type === "Retiro");
  const others = client?.tariffs.filter((f) => f !== deposit && f !== withdrawal) ?? [];
  const fee = feeDeviation(totals);
  return (
    <ChartCard title="Tarifa aplicada" hint="Comisión vigente del cliente">
      <div className="mt-1 text-[30px] font-bold leading-tight tabular-nums">
        {tariffText(deposit)}
        <span className="text-sm font-medium text-[color:var(--fin-mut)]"> ingresos</span>
      </div>
      <div className="mb-3 text-[30px] font-bold leading-tight tabular-nums">
        {tariffText(withdrawal)}
        <span className="text-sm font-medium text-[color:var(--fin-mut)]"> egresos</span>
      </div>
      {others.length > 0 && (
        <div className="mb-3 space-y-0.5">
          {others.map((f, i) => (
            <div key={`${f.type}-${i}`} className="fin-line-item">
              <span className="text-[color:var(--fin-mut)]">{f.type}</span>
              <span>{tariffText(f)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="fin-note">
        Comisión efectiva real: <b>{percent(ratio(totals.commissions, volume(totals)), 2)}</b> del
        volumen.
        <br />
        Estado:{" "}
        {fee.check === "ok" ? (
          <FinBadge tone="ok">OK</FinBadge>
        ) : fee.check === "review" ? (
          <FinBadge tone="bad">REVISAR</FinBadge>
        ) : (
          <FinBadge tone="mut">SIN TARIFA</FinBadge>
        )}
        {client?.dycSince && (
          <>
            <br />
            Tributa Débitos y Créditos desde el {client.dycSince.split("-").reverse().join("/")}.
          </>
        )}
      </div>
    </ChartCard>
  );
}
