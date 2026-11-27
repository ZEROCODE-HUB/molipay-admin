import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { isAppError, userMessage } from "@/shared/lib/errors";
import { formatMoney } from "@/shared/lib/format";
import { LoadingBlock } from "@/shared/ui/loading-block";
import { StatusMessage } from "@/shared/ui/status-message";
import { compactMoney, percent } from "@/shared/lib/compact";

/*
 * Piezas de los tableros del backoffice (dashboard General y financieros), con el
 * estilo de la propuesta Dashboards_Comisiones_Impuestos_Octubre2026.html adaptado
 * al admin. Las clases .fin-* viven en styles.css.
 */

/** Pagina financiera: contenedor con el estilo .fin. */
export function FinPage({ children }: { children: ReactNode }) {
  return <div className="fin">{children}</div>;
}

export function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  tone?: "up" | "dn";
}) {
  return (
    <div className="fin-card fin-kpi">
      <div className="l">{label}</div>
      <div className={`v ${tone ?? ""}`}>{value}</div>
      {sub && <div className="d">{sub}</div>}
      <div className="bar" />
    </div>
  );
}

/** Indicadores. `cols` fija una sola fila de N columnas (2 por fila en pantallas chicas). */
export function KpiGrid({ children, cols }: { children: ReactNode; cols?: 3 | 4 | 5 | 6 }) {
  return <div className={`fin-kpis ${cols ? `one-row cols-${cols}` : ""}`}>{children}</div>;
}

/** Fila de tarjetas: r2 = 2/3 + 1/3, r2b = mitades. */
export function Row({ kind = "r2b", children }: { kind?: "r2" | "r2b"; children: ReactNode }) {
  return <div className={`fin-row ${kind}`}>{children}</div>;
}

export function ChartCard({
  title,
  hint,
  children,
  flush = false,
  className = "",
}: {
  title: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  /** Sin padding (tablas de borde a borde). */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`fin-card ${flush ? "flush" : ""} ${className}`}>
      <div className={flush ? "fin-card-head" : ""}>
        <h3>{title}</h3>
        {hint && <div className="fin-hint">{hint}</div>}
      </div>
      {children}
    </section>
  );
}

export function FinBadge({
  tone,
  children,
}: {
  tone: "ok" | "bad" | "warn" | "mut";
  children: ReactNode;
}) {
  return <span className={`fin-badge b-${tone}`}>{children}</span>;
}

/** Item de un desglose: concepto e importe. */
export function LineItem({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total?: boolean;
}) {
  return (
    <div className={`fin-line-item ${total ? "total" : ""}`}>
      <span className={total ? "" : "text-[color:var(--fin-mut)]"}>{label}</span>
      <span>{formatMoney(value)}</span>
    </div>
  );
}

export function EmptyChart({ text = "Sin datos en el período." }: { text?: string }) {
  return (
    <div className="flex h-[220px] items-center justify-center text-center text-sm text-[color:var(--fin-mut)]">
      {text}
    </div>
  );
}

type Series = { key: string; name: string; color: string };

function Legend({ items }: { items: { name: string; color: string; extra?: string }[] }) {
  return (
    <div className="fin-legend">
      {items.map((i) => (
        <span key={i.name}>
          <i style={{ background: i.color }} />
          {i.name}
          {i.extra ? ` ${i.extra}` : ""}
        </span>
      ))}
    </div>
  );
}

type TipEntry = { name?: string; value?: number; color?: string; payload?: { color?: string } };

function MoneyTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string;
  payload?: TipEntry[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="fin-tip">
      {label && <b>{label}</b>}
      {payload.map((p) => (
        <div key={p.name}>
          <span style={{ color: p.payload?.color ?? p.color }}>●</span> {p.name}:{" "}
          {formatMoney(p.value ?? 0)}
        </div>
      ))}
    </div>
  );
}

const axisTick = { fontSize: 10, fill: "var(--fin-mut)" };
const yTick = (v: number) => compactMoney(v).replace("$ ", "");
const noData = (data: Record<string, string | number>[], series: Series[]) =>
  data.length === 0 || data.every((d) => series.every((s) => !Number(d[s.key])));

/** Lineas con area suave (evolucion diaria), como en la propuesta. */
export function AreaLines({
  data,
  xKey,
  series,
  height = 250,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  height?: number;
}) {
  if (noData(data, series)) return <EmptyChart />;
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--fin-row)" vertical={false} />
          <XAxis dataKey={xKey} tick={axisTick} axisLine={false} tickLine={false} minTickGap={16} />
          <YAxis
            tickFormatter={yTick}
            tick={axisTick}
            width={52}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<MoneyTooltip />} cursor={{ stroke: "var(--fin-line)" }} />
          {series.map((s) => (
            <Area
              key={s.key}
              type="linear"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2.4}
              fill={s.color}
              fillOpacity={0.08}
              activeDot={{ r: 4 }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      {series.length > 1 && <Legend items={series} />}
    </>
  );
}

/** Barras agrupadas o apiladas en pesos (un solo eje). */
export function MoneyBars({
  data,
  xKey,
  series,
  stacked = false,
  height = 250,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  stacked?: boolean;
  height?: number;
}) {
  if (noData(data, series)) return <EmptyChart />;
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid stroke="var(--fin-row)" vertical={false} />
          <XAxis dataKey={xKey} tick={axisTick} axisLine={false} tickLine={false} minTickGap={8} />
          <YAxis
            tickFormatter={yTick}
            tick={axisTick}
            width={52}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: "var(--fin-hover)" }} />
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={s.color}
              stackId={stacked ? "s" : undefined}
              radius={3}
              maxBarSize={34}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      {series.length > 1 && <Legend items={series} />}
    </>
  );
}

/** Dona de participacion con el total al centro. */
export function Donut({
  items,
  centerValue,
  centerLabel,
}: {
  items: { name: string; value: number; color: string }[];
  centerValue: string;
  centerLabel: string;
}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return <EmptyChart />;
  return (
    <>
      <div className="relative">
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={86}
              paddingAngle={1}
              stroke="var(--fin-card)"
              strokeWidth={2}
            >
              {items.map((i) => (
                <Cell key={i.name} fill={i.color} />
              ))}
            </Pie>
            <Tooltip content={<MoneyTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-[17px] font-bold">{centerValue}</div>
          <div className="text-[11px] text-[color:var(--fin-mut)]">{centerLabel}</div>
        </div>
      </div>
      <div className="flex justify-center">
        <Legend items={items.map((i) => ({ ...i, extra: percent(i.value / total) }))} />
      </div>
    </>
  );
}

/** Carga / error / vacio comunes de las pantallas financieras. */
export function QueryState({
  query,
  empty,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  empty?: string | false;
  children: ReactNode;
}) {
  if (query.isPending) return <LoadingBlock label="Cargando…" />;
  if (query.isError) {
    return (
      <StatusMessage
        kind={isAppError(query.error) && query.error.kind === "permission" ? "permission" : "error"}
        message={userMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (empty) return <StatusMessage kind="empty" message={empty} />;
  return <>{children}</>;
}

/** Tabla de la propuesta: encabezados en mayusculas, numeros a la derecha. */
export function FinTable({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <div className={scroll ? "fin-scroll" : "overflow-x-auto"}>
      <table className="fin-table">{children}</table>
    </div>
  );
}

/** Selector de vista con indicador deslizante (siempre en la misma posicion). */
export function ViewSwitch<K extends string>({
  value,
  onChange,
  options,
}: {
  value: K;
  onChange: (key: K) => void;
  options: { key: K; label: string; icon?: LucideIcon }[];
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  return (
    <div className="fin-switch" role="tablist" aria-label="Vista">
      <span
        className="thumb"
        aria-hidden
        style={{
          width: `calc((100% - 6px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button
            key={o.key}
            type="button"
            role="tab"
            aria-selected={o.key === value}
            className={o.key === value ? "on" : ""}
            onClick={() => onChange(o.key)}
          >
            {Icon && <Icon size={14} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
