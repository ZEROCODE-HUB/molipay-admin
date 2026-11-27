import { Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { useMovements } from "@/features/movements/movements.hooks";
import {
  STATUS_LABEL,
  STATUS_TONE,
  normalizeStatus,
} from "@/features/customers/customer-status.rules";
import {
  useDashboardAdmin,
  useDashboardAlerts,
  useDashboardCredits,
} from "@/features/dashboard/dashboard.hooks";
import { compactMoney, percent } from "@/shared/lib/compact";
import { userMessage } from "@/shared/lib/errors";
import { formatMoney } from "@/shared/lib/format";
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
  Row,
} from "@/shared/ui/dashboard-kit";

/*
 * Dashboard General del backoffice, con el mismo estilo que los dashboards
 * financieros. Datos: dashboard_admin, resumen_acreditaciones, alertas_centro y
 * movimientos (comisiones del periodo).
 */

const SEMAFORO = {
  verde: { tone: "ok", text: "Operación al día" },
  amarillo: { tone: "warn", text: "Operación con pendientes" },
  rojo: { tone: "bad", text: "Operación con problemas" },
} as const;

const SEVERITY: Record<string, { tone: "bad" | "warn" | "mut"; text: string }> = {
  critica: { tone: "bad", text: "CRÍTICA" },
  advertencia: { tone: "warn", text: "AVISO" },
  info: { tone: "mut", text: "INFO" },
};

const STATUS_BADGE = {
  success: "ok",
  warn: "warn",
  danger: "bad",
  neutral: "mut",
} as const;

const ago = (iso: string | null) => {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "Recién";
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "Ayer" : `Hace ${d} días`;
};

/** Titulo de tarjeta con un link a la derecha. */
function TitleLink({ title, to, label }: { title: string; to: string; label: string }) {
  return (
    <span className="flex items-center justify-between gap-3">
      <span>{title}</span>
      <Link
        to={to}
        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[color:var(--fin-brand)] hover:underline"
      >
        {label} <ArrowUpRight size={12} />
      </Link>
    </span>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <div className="py-6 text-center text-sm text-[color:var(--fin-mut)]">{children}</div>;
}

function Lines({ rows }: { rows: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-[color:var(--fin-seg)]" />
      ))}
    </div>
  );
}

export function DashboardPage() {
  const dash = useDashboardAdmin();
  const alerts = useDashboardAlerts();
  const credits = useDashboardCredits();
  const d = dash.data;
  const c = credits.data;
  const a = alerts.data;

  const serie = d?.volumen_14d.serie ?? [];
  const prev = d?.volumen_14d.total_anterior ?? 0;
  const change = d && prev > 0 ? (d.volumen_14d.total - prev) / prev : null;

  return (
    <FinPage>
      <header className="fin-top">
        <div>
          <h1>Dashboard general</h1>
          <div className="fin-sub">Estado global de la plataforma Moli</div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {c && <span className="fin-pill">● {SEMAFORO[c.semaforo].text}</span>}
          <Link to="/admin/dashboard/financiero" className="fin-btn ghost no-underline">
            Dashboard financiero <ArrowUpRight size={13} />
          </Link>
        </div>
      </header>

      {dash.isError && <div className="fin-note mb-4 !text-red-700">{userMessage(dash.error)}</div>}

      <KpiGrid>
        <Kpi
          label="Clientes activos"
          value={d ? d.clientes.activos.toLocaleString("es-AR") : "—"}
          sub={d ? `+${d.clientes.nuevos_7d} registrados en 7 días` : "Cargando…"}
        />
        <Kpi
          label="Volumen del día"
          value={d ? compactMoney(d.volumen_hoy.monto) : "—"}
          sub={d ? `${d.volumen_hoy.ops.toLocaleString("es-AR")} operaciones exitosas` : ""}
        />
        <Kpi
          label="Volumen 14 días"
          value={d ? compactMoney(d.volumen_14d.total) : "—"}
          sub={
            change == null
              ? "Sin período anterior"
              : `${change >= 0 ? "+" : ""}${percent(change)} vs 14 días previos`
          }
          tone={change == null ? undefined : change >= 0 ? "up" : "dn"}
        />
        <Kpi
          label="Alertas sin leer"
          value={a ? a.resumen.no_leidas.toLocaleString("es-AR") : "—"}
          sub={a ? `${a.resumen.criticas_no_leidas} críticas` : ""}
          tone={a && a.resumen.criticas_no_leidas > 0 ? "dn" : undefined}
        />
        <Kpi
          label="Preactivados"
          value={d ? d.clientes.en_revision.toLocaleString("es-AR") : "—"}
          sub={d ? `${d.clientes.sin_verificar} sin verificar el email` : ""}
        />
        <Kpi
          label="Clientes totales"
          value={d ? d.clientes.total.toLocaleString("es-AR") : "—"}
          sub="Sin contar eliminados"
        />
      </KpiGrid>

      <Row kind="r2">
        <ChartCard
          title="Volumen transaccional"
          hint={d ? `Últimos 14 días · ${formatMoney(d.volumen_14d.total)}` : "Últimos 14 días"}
        >
          {dash.isLoading ? (
            <Lines rows={6} />
          ) : (
            <MoneyBars
              data={serie.map((p) => ({
                x: `${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}`,
                v: p.monto,
              }))}
              xKey="x"
              series={[{ key: "v", name: "Volumen", color: "#1d4ed8" }]}
            />
          )}
        </ChartCard>
        <ChartCard
          title={
            <TitleLink
              title="Estado de la operación"
              to="/admin/comercios/link-pago/resumen"
              label="Resolver"
            />
          }
          hint="Acreditaciones de link de pago"
        >
          {credits.isError ? (
            <Muted>{userMessage(credits.error)}</Muted>
          ) : !c ? (
            <Lines rows={5} />
          ) : (
            <div>
              {(
                [
                  [
                    "Liquidación de hoy",
                    !c.alertas.liquidacion_hoy_sin_cargar,
                    c.alertas.liquidacion_hoy_sin_cargar ? "SIN CARGAR" : "CARGADA",
                  ],
                  [
                    "Recaudadora cubre lo listo",
                    !c.alertas.recaudadora_no_cubre,
                    c.alertas.recaudadora_no_cubre ? "NO CUBRE" : "CUBRE",
                  ],
                  ["Lotes vencidos", c.alertas.vencidas === 0, String(c.alertas.vencidas)],
                  [
                    "Excepciones abiertas",
                    c.alertas.excepciones_abiertas === 0,
                    String(c.alertas.excepciones_abiertas),
                  ],
                  [
                    "Diferencias de conciliación",
                    c.alertas.diferencias_conciliacion === 0,
                    String(c.alertas.diferencias_conciliacion),
                  ],
                ] as const
              ).map(([label, ok, value]) => (
                <div key={label} className="fin-line-item items-center">
                  <span>{label}</span>
                  <FinBadge tone={ok ? "ok" : "warn"}>{value}</FinBadge>
                </div>
              ))}
            </div>
          )}
        </ChartCard>
      </Row>

      <Row kind="r2b">
        <ChartCard
          title={
            <TitleLink
              title="Acreditaciones de link de pago"
              to="/admin/comercios/link-pago/resumen"
              label="Ver detalle"
            />
          }
          hint="Mes en curso · en qué se fue cada peso liquidado por Payway"
        >
          {credits.isError ? (
            <Muted>{userMessage(credits.error)}</Muted>
          ) : !c ? (
            <Lines rows={6} />
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-[1fr_1.1fr]">
              <Donut
                items={[
                  { name: "Acreditado", value: Math.max(c.acreditado.neto, 0), color: "#059669" },
                  {
                    name: "Descuentos MoliPay",
                    value: Math.max(c.descuentos.total, 0),
                    color: "#1d4ed8",
                  },
                  {
                    name: "Costo Payway",
                    value: Math.max(c.liquidado.costo_servicio, 0),
                    color: "#64748b",
                  },
                  {
                    name: "Impuestos Payway",
                    value: Math.max(c.liquidado.impuestos, 0),
                    color: "#c8921e",
                  },
                  {
                    name: "Sin acreditar",
                    value: Math.max(
                      c.liquidado.bruto -
                        c.acreditado.neto -
                        c.descuentos.total -
                        c.liquidado.costo_servicio -
                        c.liquidado.impuestos,
                      0,
                    ),
                    color: "#cbd5e1",
                  },
                ]}
                centerValue={compactMoney(c.liquidado.bruto)}
                centerLabel="liquidado"
              />
              <div>
                <LineItem label="Liquidado bruto (Payway)" value={c.liquidado.bruto} />
                <LineItem label="Costo de servicio Payway" value={-c.liquidado.costo_servicio} />
                <LineItem label="Impuestos Payway" value={-c.liquidado.impuestos} />
                <LineItem label="Descuentos MoliPay" value={-c.descuentos.total} />
                <LineItem label="Acreditado a comercios" value={c.acreditado.neto} total />
                <div className="fin-hint mt-1">
                  {c.acreditado.lotes} lotes · {c.acreditado.comercios} comercios
                </div>
              </div>
            </div>
          )}
        </ChartCard>
        <ChartCard title="Recaudadora" hint="Saldo conciliado y lo que se puede adelantar">
          {credits.isError ? (
            <Muted>{userMessage(credits.error)}</Muted>
          ) : !c ? (
            <Lines rows={5} />
          ) : (
            <>
              <LineItem label="Recaudadora conciliada" value={c.recaudadora.saldo_conciliado} />
              <LineItem label="Pendiente de acreditar" value={c.recaudadora.pendiente_acreditar} />
              <LineItem
                label="Adelantos sin compensar"
                value={-c.recaudadora.adelantos_sin_compensar}
              />
              <LineItem
                label="Disponible para adelantos"
                value={c.recaudadora.disponible_adelantos}
                total
              />
              <div className="fin-note mt-3">
                Listo para acreditar: <b>{formatMoney(c.por_acreditar.listo)}</b>
              </div>
            </>
          )}
        </ChartCard>
      </Row>

      <FeesCard />

      <Row kind="r2">
        <ChartCard
          flush
          title={
            <TitleLink title="Últimos registros" to="/admin/general/usuarios" label="Ver todos" />
          }
          hint="Clientes nuevos y su volumen de 30 días"
        >
          <FinTable>
            <thead>
              <tr>
                <th>Nombre</th>
                <th className="left">CUIT</th>
                <th className="left">Tipo</th>
                <th className="left">Estado</th>
                <th>Volumen 30 días</th>
              </tr>
            </thead>
            <tbody>
              {dash.isLoading ? (
                <tr>
                  <td colSpan={5}>
                    <Lines rows={4} />
                  </td>
                </tr>
              ) : (d?.ultimos_registros ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="left">
                    Todavía no hay clientes registrados.
                  </td>
                </tr>
              ) : (
                d!.ultimos_registros.map((r) => {
                  const st = normalizeStatus(r.estado);
                  return (
                    <tr key={r.legajo}>
                      <td>
                        <b>{r.nombre}</b>
                        <div className="text-[11px] text-[color:var(--fin-mut)]">
                          {ago(r.created_at)}
                        </div>
                      </td>
                      <td className="left font-mono text-xs">{r.cuit}</td>
                      <td className="left">
                        {r.tipo_persona === "juridica" ? "Empresa" : "Persona"}
                      </td>
                      <td className="left">
                        <FinBadge tone={STATUS_BADGE[STATUS_TONE[st]]}>{STATUS_LABEL[st]}</FinBadge>
                      </td>
                      <td>{r.volumen_30d > 0 ? formatMoney(r.volumen_30d) : "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </FinTable>
        </ChartCard>

        <ChartCard
          title={
            <TitleLink
              title="Alertas recientes"
              to="/admin/centro-alertas"
              label="Centro de alertas"
            />
          }
          hint={
            a
              ? `${a.resumen.no_leidas} sin leer · ${a.resumen.criticas_no_leidas} críticas`
              : undefined
          }
        >
          {alerts.isError ? (
            <Muted>{userMessage(alerts.error)}</Muted>
          ) : alerts.isLoading ? (
            <Lines rows={5} />
          ) : (a?.alertas ?? []).length === 0 ? (
            <Muted>No hay alertas abiertas.</Muted>
          ) : (
            <div className="space-y-3">
              {a!.alertas.slice(0, 5).map((al) => {
                const sev = SEVERITY[al.severidad] ?? SEVERITY.info!;
                return (
                  <div
                    key={al.clave}
                    className="border-b border-[color:var(--fin-row)] pb-2.5 last:border-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[13px] ${al.leida ? "" : "font-bold"}`}>
                        {al.titulo}
                      </span>
                      <FinBadge tone={sev.tone}>{sev.text}</FinBadge>
                    </div>
                    <div className="flex justify-between gap-2 text-xs text-[color:var(--fin-mut)]">
                      <span className="truncate">{al.detalle}</span>
                      <span className="shrink-0">{ago(al.fecha)}</span>
                    </div>
                  </div>
                );
              })}
              <Link
                to="/admin/general/movimientos"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--fin-brand)] hover:underline"
              >
                Ver movimientos en tiempo real <ArrowUpRight size={12} />
              </Link>
            </div>
          )}
        </ChartCard>
      </Row>
    </FinPage>
  );
}

/** Comisiones de depositos y retiros en un rango de fechas, con desglose por cliente. */
function FeesCard() {
  const today = new Date();
  const toISO = (x: Date) => x.toISOString().slice(0, 10);
  const [from, setFrom] = useState(toISO(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(toISO(today));
  const [showDetail, setShowDetail] = useState(false);

  const params = (tipo: string) =>
    ({
      page: 0,
      pageSize: 1000,
      tipo,
      fechaDesde: from,
      fechaHasta: to ? to + "T23:59:59" : undefined,
      countMode: "exact",
    }) as Parameters<typeof useMovements>[0];
  const dep = useMovements(params("deposito"));
  const ret = useMovements(params("retiro"));
  const isLoading = dep.isLoading || ret.isLoading;

  const { amount, fee, byClient } = useMemo(() => {
    const all = [...(dep.rows ?? []), ...(ret.rows ?? [])];
    let amount = 0;
    let fee = 0;
    const map = new Map<
      string,
      { legajo: string; name: string; amount: number; fee: number; ops: number }
    >();
    for (const m of all) {
      const mAmount = Number(m.montoOperacion ?? 0);
      const mFee = Number(m.comision ?? 0);
      amount += mAmount;
      fee += mFee;
      const name = (m as { cliente?: { nombre?: string } }).cliente?.nombre ?? m.legajo;
      const prevRow = map.get(m.legajo);
      if (prevRow) {
        prevRow.amount += mAmount;
        prevRow.fee += mFee;
        prevRow.ops += 1;
      } else {
        map.set(m.legajo, { legajo: m.legajo, name, amount: mAmount, fee: mFee, ops: 1 });
      }
    }
    return { amount, fee, byClient: [...map.values()].sort((x, y) => y.amount - x.amount) };
  }, [dep.rows, ret.rows]);

  return (
    <section className="fin-card mb-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3>Comisiones</h3>
          <div className="fin-hint !mb-0">Depósitos y retiros del período</div>
        </div>
        <div className="fin-form !grid-cols-2 max-w-[340px]">
          <div>
            <label htmlFor="com-desde">Desde</label>
            <input
              id="com-desde"
              type="date"
              className="fin-input"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="com-hasta">Hasta</label>
            <input
              id="com-hasta"
              type="date"
              className="fin-input"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
      </div>
      {isLoading ? (
        <Lines rows={3} />
      ) : (
        <>
          <div className="fin-kpis !mb-3">
            <Kpi
              label="Monto transaccionado"
              value={formatMoney(amount)}
              sub="Depósitos + retiros"
            />
            <Kpi
              label="Comisión total"
              value={formatMoney(fee)}
              sub={`Efectiva ${percent(amount ? fee / amount : 0, 2)}`}
            />
            <Kpi label="Remanente" value={formatMoney(amount - fee)} sub="Monto − comisión" />
            <Kpi label="Clientes" value={String(byClient.length)} sub="Con depósitos o retiros" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="fin-hint !mb-0">
              Refleja el flujo del período, no el saldo acumulado de la cuenta recaudadora.
            </span>
            <button
              type="button"
              className="fin-btn ghost"
              onClick={() => setShowDetail((v) => !v)}
            >
              {showDetail ? "Ocultar desglose" : `Ver desglose por cliente (${byClient.length})`}
            </button>
          </div>
          {showDetail && (
            <div className="mt-3">
              {byClient.length === 0 ? (
                <div className="fin-note">Sin movimientos en el período.</div>
              ) : (
                <FinTable>
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Ops</th>
                      <th>Monto transaccionado</th>
                      <th>Comisión</th>
                      <th>Remanente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byClient.map((r) => (
                      <tr key={r.legajo}>
                        <td>
                          <b>{r.name}</b>{" "}
                          <span className="font-mono text-[11px] text-[color:var(--fin-mut)]">
                            {r.legajo}
                          </span>
                        </td>
                        <td>{r.ops}</td>
                        <td>{formatMoney(r.amount)}</td>
                        <td>{formatMoney(r.fee)}</td>
                        <td>
                          <b>{formatMoney(r.amount - r.fee)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Total</td>
                      <td>{byClient.reduce((s, r) => s + r.ops, 0)}</td>
                      <td>{formatMoney(amount)}</td>
                      <td>{formatMoney(fee)}</td>
                      <td>{formatMoney(amount - fee)}</td>
                    </tr>
                  </tfoot>
                </FinTable>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
