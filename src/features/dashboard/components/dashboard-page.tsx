import { Link } from "@tanstack/react-router";
import { useState, useMemo, type ReactNode } from "react";
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  Users,
  Activity,
  Bell,
  UserCheck,
} from "lucide-react";
import { PageHeader } from "@/shared/ui/page-header";
import { Card } from "@/shared/ui/card";
import { StatItem, StatStrip } from "@/shared/ui/stat-strip";
import { Badge } from "@/shared/ui/badge";
import { Input, Label } from "@/shared/ui/form-controls";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { useMovements } from "@/features/movements/movements.hooks";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { SkeletonRows } from "@/shared/ui/table-skeleton";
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

function DashboardFeesCard() {
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
  const toISO = (d: Date) => d.toISOString().slice(0, 10);
  const [from, setFrom] = useState(toISO(firstDay));
  const [to, setTo] = useState(toISO(today));
  const [showDesglose, setShowDesglose] = useState(false);

  const { rows: depRows, isLoading: depLoading } = useMovements({
    page: 0,
    pageSize: 1000,
    tipo: "deposito",
    fechaDesde: from,
    fechaHasta: to ? to + "T23:59:59" : undefined,
    countMode: "exact",
  } as any);
  const { rows: retRows, isLoading: retLoading } = useMovements({
    page: 0,
    pageSize: 1000,
    tipo: "retiro",
    fechaDesde: from,
    fechaHasta: to ? to + "T23:59:59" : undefined,
    countMode: "exact",
  } as any);

  const isLoading = depLoading || retLoading;

  const {
    montoTransaccionado: amountTransaccionado,
    comisionTotal: feeTotal,
    remanente,
    porComercio: byMerchant,
  } = useMemo(() => {
    const all = [...(depRows ?? []), ...(retRows ?? [])];
    let amount = 0;
    let fee = 0;
    const map = new Map<
      string,
      { legajo: string; nombre: string; monto: number; comision: number; count: number }
    >();
    for (const m of all) {
      amount += Number(m.montoOperacion ?? 0);
      fee += Number(m.comision ?? 0);
      const key = m.legajo;
      const prev = map.get(key);
      const name = (m as any).cliente?.nombre ?? m.legajo;
      if (!prev)
        map.set(key, {
          legajo: key,
          nombre: name,
          monto: Number(m.montoOperacion ?? 0),
          comision: Number(m.comision ?? 0),
          count: 1,
        });
      else {
        prev.monto += Number(m.montoOperacion ?? 0);
        prev.comision += Number(m.comision ?? 0);
        prev.count += 1;
      }
    }
    const byMerchant = Array.from(map.values()).sort((a, b) => b.monto - a.monto);
    return {
      montoTransaccionado: amount,
      comisionTotal: fee,
      remanente: amount - fee,
      porComercio: byMerchant,
    };
  }, [depRows, retRows]);

  const desgloseColumns: Column<(typeof byMerchant)[number]>[] = [
    {
      key: "legajo",
      label: "Legajo",
      render: (r) => <span className="font-mono text-xs">{r.legajo}</span>,
    },
    {
      key: "nombre",
      label: "Cliente",
      render: (r) => (
        <span className="text-sm truncate max-w-[180px] inline-block">{r.nombre}</span>
      ),
    },
    {
      key: "count",
      label: "Ops",
      render: (r) => <span className="font-mono text-xs">{r.count}</span>,
    },
    {
      key: "monto",
      label: "Monto transaccionado",
      render: (r) => <span className="font-mono text-xs">{formatMoney(r.monto)}</span>,
    },
    {
      key: "comision",
      label: "Comision",
      render: (r) => <span className="font-mono text-xs">{formatMoney(r.comision)}</span>,
    },
    {
      key: "remanente",
      label: "Remanente",
      render: (r) => (
        <span className="font-mono text-xs font-medium">{formatMoney(r.monto - r.comision)}</span>
      ),
    },
  ];

  return (
    <Card className="mb-4 p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div>
          <h3 className="font-display text-sm font-medium text-foreground">Comisiones</h3>
          <p className="text-xs text-muted-foreground">Depósitos y retiros del período</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="com-desde">Desde</Label>
            <Input
              id="com-desde"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-8 text-xs w-[150px]"
            />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="com-hasta">Hasta</Label>
            <Input
              id="com-hasta"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-8 text-xs w-[150px]"
            />
          </div>
        </div>
      </div>
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
          Cargando comisiones…
        </div>
      ) : (
        <div className="px-5 py-4">
          <dl className="grid grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <FeeFigure
              label="Monto transaccionado"
              value={formatMoney(amountTransaccionado)}
              note="Depósitos + retiros"
              first
            />
            <FeeFigure
              label="Comisión total"
              value={formatMoney(feeTotal)}
              note="Suma de comisiones"
            />
            <FeeFigure
              label="Remanente"
              value={formatMoney(remanente)}
              note="Monto − comisión"
              strong
            />
          </dl>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <p className="text-xs text-muted-foreground">
              Refleja el flujo del período, no el saldo acumulado de la cuenta recaudadora.
            </p>
            <button
              type="button"
              onClick={() => setShowDesglose((v) => !v)}
              className="text-xs font-medium text-primary hover:underline"
            >
              {showDesglose
                ? "Ocultar desglose por comercio"
                : `Ver desglose por comercio (${byMerchant.length})`}
            </button>
          </div>
          {showDesglose && (
            <div className="mt-3">
              {byMerchant.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin movimientos en el período.</p>
              ) : (
                <DataTable
                  columns={desgloseColumns}
                  data={byMerchant}
                  keyExtractor={(r) => r.legajo}
                  showGlobalFilter={false}
                  showDownloadButton={false}
                />
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function FeeFigure({
  label,
  value,
  note,
  first,
  strong,
}: {
  label: string;
  value: string;
  note: string;
  first?: boolean;
  strong?: boolean;
}) {
  return (
    <div className={`py-3 sm:py-0 ${first ? "sm:pr-6" : "sm:px-6"}`}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={`mt-1 font-mono text-lg tabular-nums ${strong ? "font-medium text-foreground" : "text-foreground"}`}
      >
        {value}
      </dd>
      <dd className="text-[11px] text-muted-foreground">{note}</dd>
    </div>
  );
}

/** Fila de un desglose contable: concepto a la izquierda, monto alineado a la derecha. */
function LedgerRow({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "minor" | "total";
}) {
  return (
    <div
      className={`flex justify-between gap-4 ${
        tone === "total"
          ? "border-t pt-2 mt-1 text-sm font-medium text-foreground"
          : tone === "minor"
            ? "text-xs text-muted-foreground"
            : "text-sm text-foreground"
      }`}
    >
      <span>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  );
}

function SectionHead({ title, sub, link }: { title: string; sub?: string; link?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h3 className="font-display text-sm font-medium text-foreground">{title}</h3>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
      {link}
    </div>
  );
}

const linkCls =
  "inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0";

const SEVERITY_DOT: Record<string, string> = {
  critica: "bg-red-500",
  advertencia: "bg-amber-500",
  info: "bg-slate-400",
};

const SEMAFORO = {
  verde: { dot: "bg-emerald-500", text: "Operacion al día" },
  amarillo: { dot: "bg-amber-500", text: "Operacion con pendientes" },
  rojo: { dot: "bg-red-500", text: "Operacion con problemas" },
} as const;

const compact = (v: number) =>
  new Intl.NumberFormat("es-AR", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(v);

const dayNum = (iso: string) => iso.slice(8, 10);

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

const CHIP = {
  navy: "bg-navy-50 text-navy-600",
  emerald: "bg-emerald-50 text-emerald-700",
  red: "bg-red-50 text-red-600",
  amber: "bg-amber-50 text-amber-700",
} as const;

function Chip({ tone, children }: { tone: keyof typeof CHIP; children: ReactNode }) {
  return (
    <span className={`mr-0.5 grid h-6 w-6 place-items-center rounded-md ${CHIP[tone]}`}>
      {children}
    </span>
  );
}

/** Barra de composicion: en que se fue cada peso liquidado por Payway. */
function CompositionBar({
  total,
  parts,
}: {
  total: number;
  parts: { label: string; value: number; color: string }[];
}) {
  if (total <= 0) return null;
  const used = parts.reduce((a, p) => a + Math.max(p.value, 0), 0);
  const rest = Math.max(total - used, 0);
  const pct = (v: number) => (Math.max(v, 0) / total) * 100;
  return (
    <div className="mb-5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
        {parts.map((p) => (
          <div
            key={p.label}
            className={`${p.color} h-full`}
            style={{ width: `${pct(p.value)}%` }}
            title={`${p.label}: ${formatMoney(p.value)}`}
          />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-[2px] ${p.color}`} />
            {p.label}
            <span className="font-mono tabular-nums text-foreground">
              {pct(p.value).toFixed(1).replace(".", ",")}%
            </span>
          </span>
        ))}
        {rest > 0.005 * total && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[2px] bg-muted-foreground/25" />
            Sin acreditar
            <span className="font-mono tabular-nums text-foreground">
              {pct(rest).toFixed(1).replace(".", ",")}%
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

function Skel({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-muted ${className}`} />;
}

function QueryError({ error }: { error: unknown }) {
  return <p className="text-sm text-red-700">{userMessage(error)}</p>;
}

export function DashboardPage() {
  const dash = useDashboardAdmin();
  const alerts = useDashboardAlerts();
  const credits = useDashboardCredits();
  const d = dash.data;
  const c = credits.data;
  const a = alerts.data;

  const serie = d?.volumen_14d.serie ?? [];
  const max = Math.max(1, ...serie.map((p) => p.monto));
  const last = serie.length - 1;
  const prev = d?.volumen_14d.total_anterior ?? 0;
  const change = d && prev > 0 ? ((d.volumen_14d.total - prev) / prev) * 100 : null;

  const checks = c
    ? [
        {
          label: "Liquidacion de hoy",
          ok: !c.alertas.liquidacion_hoy_sin_cargar,
          value: c.alertas.liquidacion_hoy_sin_cargar ? "Sin cargar" : "Cargada",
        },
        {
          label: "Recaudadora cubre lo listo",
          ok: !c.alertas.recaudadora_no_cubre,
          value: c.alertas.recaudadora_no_cubre ? "No cubre" : "Cubre",
        },
        {
          label: "Lotes vencidos",
          ok: c.alertas.vencidas === 0,
          value: String(c.alertas.vencidas),
        },
        {
          label: "Excepciones abiertas",
          ok: c.alertas.excepciones_abiertas === 0,
          value: String(c.alertas.excepciones_abiertas),
        },
        {
          label: "Diferencias de conciliacion",
          ok: c.alertas.diferencias_conciliacion === 0,
          value: String(c.alertas.diferencias_conciliacion),
        },
      ]
    : [];

  return (
    <div>
      <PageHeader
        title="Dashboard administrativo"
        description="Estado global de la plataforma Moli"
        action={
          c && (
            <div className="hidden md:inline-flex items-center gap-2 rounded-md border bg-card px-2.5 py-1 text-xs text-muted-foreground">
              <span className={`h-1.5 w-1.5 rounded-full ${SEMAFORO[c.semaforo].dot}`} />
              {SEMAFORO[c.semaforo].text}
            </div>
          )
        }
      />

      {dash.isError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <QueryError error={dash.error} />
        </div>
      )}

      <StatStrip>
        <StatItem
          icon={
            <Chip tone="navy">
              <Users size={13} />
            </Chip>
          }
          loading={dash.isLoading}
          label="Clientes activos"
          value={d?.clientes.activos.toLocaleString("es-AR")}
          sub={d && `+${d.clientes.nuevos_7d} registrados en los últimos 7 días`}
        />
        <StatItem
          icon={
            <Chip tone="emerald">
              <Activity size={13} />
            </Chip>
          }
          loading={dash.isLoading}
          label="Volumen del día"
          value={d && formatMoney(d.volumen_hoy.monto)}
          sub={d && `${d.volumen_hoy.ops.toLocaleString("es-AR")} operaciones exitosas`}
        />
        <StatItem
          icon={
            <Chip tone="red">
              <Bell size={13} />
            </Chip>
          }
          loading={alerts.isLoading}
          label="Alertas sin leer"
          value={a?.resumen.no_leidas.toLocaleString("es-AR") ?? "—"}
          sub={a && `${a.resumen.criticas_no_leidas} críticas`}
        />
        <StatItem
          icon={
            <Chip tone="amber">
              <UserCheck size={13} />
            </Chip>
          }
          loading={dash.isLoading}
          label="Preactivado"
          value={d?.clientes.en_revision.toLocaleString("es-AR")}
          sub={d && `${d.clientes.sin_verificar} sin verificar el email`}
        />
      </StatStrip>

      <Card className="mb-4">
        <SectionHead
          title="Acreditaciones de link de pago"
          sub="Mes en curso"
          link={
            <Link to="/admin/comercios/link-pago/resumen" className={linkCls}>
              Ver detalle <ArrowUpRight size={12} />
            </Link>
          }
        />
        {credits.isError ? (
          <QueryError error={credits.error} />
        ) : !c ? (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-3">
                {Array.from({ length: 5 }).map((_, j) => (
                  <Skel key={j} className="h-4 w-full" />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <>
            <CompositionBar
              total={c.liquidado.bruto}
              parts={[
                {
                  label: "Acreditado a comercios",
                  value: c.acreditado.neto,
                  color: "bg-emerald-500",
                },
                { label: "Descuentos MoliPay", value: c.descuentos.total, color: "bg-moli-blue" },
                { label: "Costo Payway", value: c.liquidado.costo_servicio, color: "bg-slate-400" },
                { label: "Impuestos Payway", value: c.liquidado.impuestos, color: "bg-amber-400" },
              ]}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <LedgerRow
                  label="Liquidado bruto (Payway)"
                  value={formatMoney(c.liquidado.bruto)}
                />
                <LedgerRow
                  label="− Costo de servicio Payway"
                  value={`− ${formatMoney(c.liquidado.costo_servicio)}`}
                  tone="minor"
                />
                <LedgerRow
                  label="− Impuestos Payway"
                  value={`− ${formatMoney(c.liquidado.impuestos)}`}
                  tone="minor"
                />
                <LedgerRow
                  label="− Descuentos MoliPay (tasa, IVA, cierre, impuestos)"
                  value={`− ${formatMoney(c.descuentos.total)}`}
                  tone="minor"
                />
                <LedgerRow
                  label="Acreditado a comercios"
                  value={formatMoney(c.acreditado.neto)}
                  tone="total"
                />
                <LedgerRow
                  label={`${c.acreditado.lotes} lotes · ${c.acreditado.comercios} comercios`}
                  value=""
                  tone="minor"
                />
              </div>
              <div className="space-y-2 border-t pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
                <LedgerRow
                  label="Recaudadora conciliada"
                  value={formatMoney(c.recaudadora.saldo_conciliado)}
                />
                <LedgerRow
                  label="Pendiente de acreditar"
                  value={formatMoney(c.recaudadora.pendiente_acreditar)}
                  tone="minor"
                />
                <LedgerRow
                  label="− Adelantos sin compensar"
                  value={`− ${formatMoney(c.recaudadora.adelantos_sin_compensar)}`}
                  tone="minor"
                />
                <LedgerRow
                  label="Disponible para adelantos"
                  value={formatMoney(c.recaudadora.disponible_adelantos)}
                  tone="total"
                />
                <LedgerRow
                  label="Listo para acreditar"
                  value={formatMoney(c.por_acreditar.listo)}
                  tone="minor"
                />
              </div>
            </div>
          </>
        )}
      </Card>

      <DashboardFeesCard />

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Card className="lg:col-span-2">
          <SectionHead
            title="Volumen transaccional"
            sub={d ? `Últimos 14 días · ${formatMoney(d.volumen_14d.total)}` : "Últimos 14 días"}
            link={
              change !== null && (
                <span
                  className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${
                    change >= 0 ? "text-emerald-700" : "text-red-700"
                  }`}
                  title="Comparado con los 14 días anteriores"
                >
                  {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                  {change >= 0 ? "+" : ""}
                  {change.toFixed(1).replace(".", ",")}% vs 14 días previos
                </span>
              )
            }
          />
          {dash.isLoading ? (
            <div className="flex h-52 items-end gap-1.5">
              {Array.from({ length: 14 }).map((_, i) => (
                <Skel key={i} className="flex-1" />
              ))}
            </div>
          ) : (
            <div className="relative h-52">
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="border-t border-dashed border-border/70" />
                ))}
              </div>
              <div className="relative flex h-full items-end gap-1.5">
                {serie.map((p, i) => (
                  <div
                    key={p.fecha}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                  >
                    <div
                      className={`w-full rounded-t-[3px] transition-[filter] group-hover:brightness-110 ${
                        i === last ? "bg-primary" : "bg-moli-blue"
                      }`}
                      style={{
                        height: `calc(${(p.monto / max) * 100}% - 20px)`,
                        minHeight: p.monto > 0 ? 2 : 0,
                        opacity: i === last ? 1 : 0.35 + 0.55 * (p.monto / max),
                      }}
                      title={`${p.fecha.split("-").reverse().join("/")} · ${formatMoney(p.monto)} · ${p.ops} ops`}
                    />
                    <span
                      className={`h-4 font-mono text-[11px] tabular-nums ${i === last ? "text-foreground" : "text-muted-foreground"}`}
                    >
                      {dayNum(p.fecha)}
                    </span>
                  </div>
                ))}
              </div>
              <span className="absolute right-0 top-0 -translate-y-full font-mono text-[11px] text-muted-foreground">
                máx. {compact(max)}
              </span>
            </div>
          )}
        </Card>

        <Card>
          <SectionHead
            title="Estado de la operación"
            sub="Acreditaciones de link de pago"
            link={
              <Link to="/admin/comercios/link-pago/resumen" className={linkCls}>
                Resolver <ArrowUpRight size={12} />
              </Link>
            }
          />
          {credits.isError ? (
            <QueryError error={credits.error} />
          ) : !c ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skel key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : (
            <ul className="divide-y text-sm">
              {checks.map((x) => (
                <li
                  key={x.label}
                  className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${x.ok ? "bg-emerald-500" : "bg-amber-500"}`}
                      aria-hidden
                    />
                    {x.label}
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${x.ok ? "text-muted-foreground" : "text-amber-700"}`}
                  >
                    {x.value}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <SectionHead
            title="Últimos registros"
            link={
              <Link to="/admin/general/usuarios" className={linkCls}>
                Ver todos <ArrowUpRight size={12} />
              </Link>
            }
          />
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-2 px-5">Nombre</th>
                  <th className="py-2">CUIT</th>
                  <th className="py-2">Tipo</th>
                  <th className="py-2">Estado</th>
                  <th className="py-2 px-5 text-right">Volumen 30 días</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {dash.isLoading ? (
                  <SkeletonRows columns={5} rows={5} />
                ) : (d?.ultimos_registros ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">
                      Todavía no hay clientes registrados.
                    </td>
                  </tr>
                ) : (
                  d!.ultimos_registros.map((r) => {
                    const st = normalizeStatus(r.estado);
                    return (
                      <tr key={r.legajo} className="hover:bg-muted/40 transition-colors">
                        <td className="py-2.5 px-5">
                          <div className="font-medium">{r.nombre}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {ago(r.created_at)}
                          </div>
                        </td>
                        <td className="font-mono text-xs tabular-nums text-muted-foreground">
                          {r.cuit}
                        </td>
                        <td className="text-xs text-muted-foreground">
                          {r.tipo_persona === "juridica" ? "Empresa" : "Persona"}
                        </td>
                        <td>
                          <Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>
                        </td>
                        <td className="px-5 text-right font-mono tabular-nums">
                          {r.volumen_30d > 0 ? formatMoney(r.volumen_30d) : "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="flex flex-col">
          <SectionHead
            title="Alertas recientes"
            link={
              <Link to="/admin/centro-alertas" className={linkCls}>
                Centro de alertas <ArrowUpRight size={12} />
              </Link>
            }
          />
          {alerts.isError ? (
            <QueryError error={alerts.error} />
          ) : alerts.isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skel className="h-3.5 w-3/4" />
                  <Skel className="h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : (a?.alertas ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay alertas abiertas.
            </p>
          ) : (
            <div className="divide-y">
              {a!.alertas.slice(0, 5).map((al) => (
                <div key={al.clave} className="flex gap-3 py-2.5 first:pt-0">
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${SEVERITY_DOT[al.severidad] ?? "bg-slate-400"}`}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-sm ${al.leida ? "" : "font-medium"}`}>
                        {al.titulo}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {ago(al.fecha)}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{al.detalle}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Link to="/admin/general/movimientos" className={`${linkCls} mt-auto pt-4`}>
            Ver movimientos en tiempo real <ArrowUpRight size={12} />
          </Link>
        </Card>
      </div>
    </div>
  );
}
