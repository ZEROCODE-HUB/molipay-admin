import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ExternalLink, X } from "lucide-react";
import { QK_ACRED } from "@/features/payment-links/credits.supabase";
import {
  getAgenda,
  type Agenda,
  type AgendaClient,
  type AgendaClientSummary,
  type AgendaDay,
  type AgendaStatus,
} from "@/features/payment-links/credit-agenda.supabase";
import { iso } from "@/features/payment-links/credit-calendar.rules";
import { compactMoney } from "@/shared/lib/compact";
import { userMessage } from "@/shared/lib/errors";
import { formatMoney } from "@/shared/lib/format";
import { ChartCard, Donut, FinBadge, Kpi, KpiGrid } from "@/shared/ui/dashboard-kit";
import { LoadingBlock } from "@/shared/ui/loading-block";

/*
 * Calendario en lista, como el dinero a liberar de Mercado Pago (pedido de Mailen,
 * reunion 26/11): linea de tiempo vertical por fecha, hoy arriba y los dias
 * siguientes, cada dia con su total y la apertura cliente -> comercio -> bandera.
 * Al costado, cuanto hay que pagarle a cada cliente sin entrar comercio por comercio.
 */

type Range = "next30" | "month" | "past30";

const RANGES: { key: Range; label: string }[] = [
  { key: "next30", label: "Próximos 30 días" },
  { key: "month", label: "Este mes" },
  { key: "past30", label: "Últimos 30 días" },
];

const STATUS: Record<
  AgendaStatus,
  { label: string; color: string; tone: "ok" | "bad" | "warn" | "mut" }
> = {
  vencido: { label: "Vencida", color: "#dc2626", tone: "bad" },
  pendiente: { label: "Pendiente", color: "#0ea5e9", tone: "warn" },
  programado: { label: "Programada", color: "#c8921e", tone: "mut" },
  acreditado: { label: "Acreditada", color: "#059669", tone: "ok" },
};

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS_SHORT = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function rangeOf(r: Range, today: Date) {
  const add = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
  if (r === "month") {
    return {
      from: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
      to: iso(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    };
  }
  if (r === "past30") return { from: iso(add(-30)), to: iso(add(-1)) };
  return { from: iso(today), to: iso(add(30)) };
}

const diffDays = (a: string, b: string) =>
  Math.round(
    (new Date(`${a}T12:00:00`).getTime() - new Date(`${b}T12:00:00`).getTime()) / 86_400_000,
  );

const relative = (date: string, today: string) => {
  const n = diffDays(date, today);
  if (n === 0) return "Hoy";
  if (n === 1) return "Mañana";
  if (n === -1) return "Ayer";
  return n > 0 ? `En ${n} días` : `Hace ${-n} días`;
};

const ddmm = (date: string | null) =>
  date ? date.split("-").reverse().slice(0, 2).join("/") : "—";

/** Lo vencido arriba (hay que resolverlo), hoy, lo que viene y lo ya pagado. */
function sections(days: AgendaDay[], today: string) {
  const byAsc = (a: AgendaDay, b: AgendaDay) => a.date.localeCompare(b.date);
  return [
    {
      key: "overdue",
      title: "Vencidas sin acreditar",
      days: days.filter((d) => d.date < today && d.overdue > 0).sort(byAsc),
    },
    { key: "today", title: "Hoy", days: days.filter((d) => d.date === today) },
    {
      key: "upcoming",
      title: "Próximos días",
      days: days.filter((d) => d.date > today).sort(byAsc),
    },
    {
      key: "past",
      title: "Ya acreditadas",
      days: days
        .filter((d) => d.date < today && d.overdue === 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    },
  ].filter((s) => s.days.length > 0);
}

export function CreditAgenda({
  merchant,
  merchantFilter,
  onOpenDay,
  onOpenBatch,
}: {
  merchant: string;
  /** Buscador de comercio: va en la misma tarjeta de filtros. */
  merchantFilter: ReactNode;
  onOpenDay: (date: string) => void;
  onOpenBatch: (batchId: string) => void;
}) {
  const [range, setRange] = useState<Range>("next30");
  const [legajo, setLegajo] = useState<string | null>(null);
  const bounds = useMemo(() => rangeOf(range, new Date()), [range]);

  const q = useQuery({
    queryKey: [...QK_ACRED, "agenda", bounds.from, bounds.to, merchant, legajo],
    queryFn: ({ signal }) =>
      getAgenda({ ...bounds, merchantId: merchant || null, legajo }, { signal }),
    placeholderData: keepPreviousData,
  });
  const data = q.data;
  const selectedName = legajo
    ? (data?.clients.find((c) => c.legajo === legajo)?.name ?? legajo)
    : null;

  return (
    <>
      <div className="fin-card mb-4 flex flex-wrap items-end gap-3 !py-3">
        <div>
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
            Período
          </div>
          <div className="fin-seg" role="group" aria-label="Período">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                className={range === r.key ? "on" : ""}
                aria-pressed={range === r.key}
                onClick={() => setRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-[260px] flex-1 sm:max-w-[420px]">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
            Comercio
          </div>
          {merchantFilter}
        </div>
        {legajo && (
          <div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[color:var(--fin-mut)]">
              Cliente
            </div>
            <button type="button" className="fin-chip on !py-2" onClick={() => setLegajo(null)}>
              {selectedName} <X size={12} />
            </button>
          </div>
        )}
        {q.isFetching && !q.isPending && (
          <span className="fin-hint !mb-2 ml-auto">Actualizando…</span>
        )}
      </div>

      {q.isPending ? (
        <LoadingBlock label="Cargando acreditaciones…" />
      ) : q.isError ? (
        <div className="fin-note !text-red-700">{userMessage(q.error)}</div>
      ) : data ? (
        <AgendaBody
          data={data}
          legajo={legajo}
          onSelectClient={(l) => setLegajo(l === legajo ? null : l)}
          onOpenDay={onOpenDay}
          onOpenBatch={onOpenBatch}
        />
      ) : null}
    </>
  );
}

function AgendaBody({
  data,
  legajo,
  onSelectClient,
  onOpenDay,
  onOpenBatch,
}: {
  data: Agenda;
  legajo: string | null;
  onSelectClient: (legajo: string) => void;
  onOpenDay: (date: string) => void;
  onOpenBatch: (batchId: string) => void;
}) {
  const sum = (f: (c: AgendaClientSummary) => number) => data.clients.reduce((s, c) => s + f(c), 0);
  const toCredit = sum((c) => c.toCredit);

  return (
    <>
      <KpiGrid cols={4}>
        <Kpi
          label="A acreditar hoy"
          value={compactMoney(sum((c) => c.today))}
          sub="Pendientes y programadas"
        />
        <Kpi
          label="Próximos 7 días"
          value={compactMoney(sum((c) => c.next7))}
          sub={`Pendiente ${compactMoney(sum((c) => c.pending))} · programado ${compactMoney(sum((c) => c.scheduled))}`}
        />
        <Kpi
          label="Total a acreditar"
          value={compactMoney(toCredit)}
          sub={`${data.clients.filter((c) => c.toCredit > 0).length} clientes`}
        />
        <Kpi
          label="Vencido"
          value={compactMoney(data.overdue.amount)}
          sub={`${data.overdue.batches} lote(s) sin acreditar`}
          tone={data.overdue.amount > 0 ? "dn" : "up"}
        />
      </KpiGrid>

      {data.overdue.amount > 0 && (
        <div className="fin-card mb-4 flex items-start gap-2.5 !border-red-200 !py-3 text-[13px] dark:!border-red-900/50">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[color:var(--fin-bad)]" />
          <span>
            <b className="text-[color:var(--fin-bad)]">
              {data.overdue.batches} lote(s) vencido(s) por {formatMoney(data.overdue.amount)}
            </b>{" "}
            de {data.overdue.clients} cliente(s)
            {data.overdue.since ? `, desde el ${ddmm(data.overdue.since)}` : ""}. Pasó su fecha y no
            se acreditaron: están arriba de la lista.
          </span>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Timeline data={data} onOpenDay={onOpenDay} onOpenBatch={onOpenBatch} />
        <aside className="space-y-4 xl:sticky xl:top-4">
          <ClientsPanel clients={data.clients} selected={legajo} onSelect={onSelectClient} />
          <ChartCard title="Por estado" hint="Período elegido y lo vencido">
            <Donut
              items={(["vencido", "pendiente", "programado", "acreditado"] as const).map((k) => ({
                name: STATUS[k].label,
                color: STATUS[k].color,
                value: data.days.reduce(
                  (s, d) =>
                    s +
                    (k === "vencido"
                      ? d.overdue
                      : k === "pendiente"
                        ? d.pending
                        : k === "programado"
                          ? d.scheduled
                          : d.credited),
                  0,
                ),
              }))}
              centerValue={compactMoney(data.days.reduce((s, d) => s + d.total, 0))}
              centerLabel="en la lista"
            />
          </ChartCard>
        </aside>
      </div>
    </>
  );
}

/** Cuanto hay que pagarle a cada cliente (clic = ver solo ese cliente). */
function ClientsPanel({
  clients,
  selected,
  onSelect,
}: {
  clients: AgendaClientSummary[];
  selected: string | null;
  onSelect: (legajo: string) => void;
}) {
  const max = Math.max(1, ...clients.map((c) => c.toCredit));
  return (
    <ChartCard flush title="A pagar por cliente" hint="Suma de todos sus comercios">
      {clients.length === 0 ? (
        <div className="fin-note m-4">Sin clientes en el período.</div>
      ) : (
        <div className="max-h-[420px] overflow-auto px-2 pb-2">
          {clients.map((c) => (
            <button
              key={c.legajo}
              type="button"
              onClick={() => onSelect(c.legajo)}
              className={`w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-[color:var(--fin-hover)] ${
                selected === c.legajo ? "bg-[color:var(--fin-soft)]" : ""
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[13px] font-bold">{c.name}</span>
                <span className="shrink-0 text-[13px] font-bold tabular-nums">
                  {formatMoney(c.toCredit)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[color:var(--fin-seg)]">
                <div
                  className="h-full rounded"
                  style={{
                    width: `${(c.toCredit / max) * 100}%`,
                    background: c.overdue > 0 ? "#dc2626" : "#1d4ed8",
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between gap-2 text-[11px] text-[color:var(--fin-mut)]">
                <span>
                  Hoy {compactMoney(c.today)} · 7 días {compactMoney(c.next7)}
                  {c.overdue > 0 && (
                    <span className="text-[color:var(--fin-bad)]">
                      {" "}
                      · vencido {compactMoney(c.overdue)}
                    </span>
                  )}
                </span>
                <span>Próx. {ddmm(c.nextDate)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </ChartCard>
  );
}

function Timeline({
  data,
  onOpenDay,
  onOpenBatch,
}: {
  data: Agenda;
  onOpenDay: (date: string) => void;
  onOpenBatch: (batchId: string) => void;
}) {
  const groups = sections(data.days, data.today);
  if (groups.length === 0) {
    return <div className="fin-card text-center text-sm">No hay acreditaciones en el período.</div>;
  }
  // Abiertos de entrada: lo vencido, hoy y el proximo dia con movimiento.
  const openByDefault = new Set([
    ...(groups.find((g) => g.key === "overdue")?.days.map((d) => d.date) ?? []),
    data.today,
    ...(groups
      .find((g) => g.key === "upcoming")
      ?.days.slice(0, 1)
      .map((d) => d.date) ?? []),
  ]);
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h3
              className={`text-xs font-bold uppercase tracking-wide ${
                g.key === "overdue" ? "text-[color:var(--fin-bad)]" : "text-[color:var(--fin-mut)]"
              }`}
            >
              {g.title}
            </h3>
            <span className="text-xs font-semibold tabular-nums text-[color:var(--fin-mut)]">
              {formatMoney(g.days.reduce((s, d) => s + d.total, 0))}
            </span>
          </div>
          <div className="space-y-2.5">
            {g.days.map((d) => (
              <DayCard
                key={d.date}
                day={d}
                today={data.today}
                defaultOpen={openByDefault.has(d.date)}
                onOpenDay={onOpenDay}
                onOpenBatch={onOpenBatch}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Barra apilada del dia: cuanto de cada estado. */
function StatusBar({ day }: { day: AgendaDay }) {
  const parts: [AgendaStatus, number][] = [
    ["vencido", day.overdue],
    ["pendiente", day.pending],
    ["programado", day.scheduled],
    ["acreditado", day.credited],
  ];
  const total = Math.max(
    1,
    parts.reduce((s, [, v]) => s + Math.max(v, 0), 0),
  );
  return (
    <>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded bg-[color:var(--fin-seg)]">
        {parts.map(([k, v]) =>
          v > 0 ? (
            <div key={k} style={{ width: `${(v / total) * 100}%`, background: STATUS[k].color }} />
          ) : null,
        )}
      </div>
      <div className="fin-legend !mt-1.5">
        {parts
          .filter(([, v]) => v !== 0)
          .map(([k, v]) => (
            <span key={k}>
              <i style={{ background: STATUS[k].color }} />
              {STATUS[k].label}{" "}
              <b className="tabular-nums text-[color:var(--fin-ink)]">{formatMoney(v)}</b>
            </span>
          ))}
      </div>
    </>
  );
}

function DayCard({
  day,
  today,
  defaultOpen,
  onOpenDay,
  onOpenBatch,
}: {
  day: AgendaDay;
  today: string;
  defaultOpen: boolean;
  onOpenDay: (date: string) => void;
  onOpenBatch: (batchId: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const d = new Date(`${day.date}T12:00:00`);
  const isToday = day.date === today;
  const overdue = day.overdue > 0;
  const dateBlock = isToday
    ? "bg-[#1d4ed8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.28)]"
    : overdue
      ? "bg-[color-mix(in_oklab,#dc2626_12%,var(--fin-card))] text-[color:var(--fin-bad)]"
      : "bg-[color:var(--fin-seg)]";

  return (
    <article
      className={`fin-card fin-lift !p-0 overflow-hidden ${
        isToday ? "!border-[#1d4ed8]/40 ring-1 ring-[#1d4ed8]/15" : ""
      } ${overdue ? "!border-red-200 dark:!border-red-900/50" : ""}`}
    >
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3 text-left"
        >
          <div
            className={`flex w-14 shrink-0 flex-col items-center rounded-xl py-1.5 ${dateBlock}`}
          >
            <span className="text-[10px] font-semibold uppercase opacity-80">
              {WEEKDAYS[d.getDay()]}
            </span>
            <span className="text-xl font-bold leading-6">{d.getDate()}</span>
            <span className="text-[10px] opacity-80">{MONTHS_SHORT[d.getMonth()]}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-bold">{relative(day.date, today)}</span>
              {day.nonWorking && <FinBadge tone="warn">NO HÁBIL</FinBadge>}
              <span className="text-[11px] text-[color:var(--fin-mut)]">
                {day.clients.length} cliente{day.clients.length === 1 ? "" : "s"} · {day.batches}{" "}
                lote{day.batches === 1 ? "" : "s"}
              </span>
            </div>
            <StatusBar day={day} />
          </div>
          <ChevronDown
            size={16}
            className={`shrink-0 text-[color:var(--fin-mut)] transition ${open ? "rotate-180" : ""}`}
          />
        </button>
        <div className="flex shrink-0 flex-col items-end justify-center border-l border-[color:var(--fin-row)] px-4 py-3">
          <span className="text-lg font-bold tabular-nums">{formatMoney(day.total)}</span>
          <button
            type="button"
            onClick={() => onOpenDay(day.date)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--fin-brand)] hover:underline"
          >
            Ver / acreditar <ExternalLink size={11} />
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-[color:var(--fin-row)]">
          {day.clients.map((c) => (
            <ClientRow key={c.legajo} client={c} onOpenBatch={onOpenBatch} />
          ))}
        </div>
      )}
    </article>
  );
}

function ClientRow({
  client,
  onOpenBatch,
}: {
  client: AgendaClient;
  onOpenBatch: (batchId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const amount = client.toCredit > 0 ? client.toCredit : client.credited;
  return (
    <div className="border-b border-[color:var(--fin-row)] last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[color:var(--fin-hover)]"
      >
        <ChevronDown
          size={14}
          className={`shrink-0 text-[color:var(--fin-mut)] transition ${open ? "" : "-rotate-90"}`}
        />
        <span className="min-w-0 flex-1 truncate">
          <b className="text-[13px]">{client.name}</b>{" "}
          <span className="text-[11px] text-[color:var(--fin-mut)]">
            {client.legajo} · {client.merchants.length} comercio
            {client.merchants.length === 1 ? "" : "s"}
          </span>
        </span>
        {client.credited > 0 && client.toCredit > 0 && (
          <span className="hidden text-[11px] text-[color:var(--fin-mut)] sm:inline">
            acreditado {formatMoney(client.credited)}
          </span>
        )}
        <b className="text-[13px] tabular-nums">{formatMoney(amount)}</b>
      </button>
      {open && (
        <div className="grid gap-3 px-4 pb-3 pl-11 lg:grid-cols-2">
          {client.merchants.map((m) => (
            <div key={m.id} className="rounded-xl border border-[color:var(--fin-line)] p-3">
              <div className="mb-2 flex justify-between gap-2 text-[13px]">
                <b className="truncate">{m.name}</b>
                <b className="tabular-nums">{formatMoney(m.total)}</b>
              </div>
              {m.batches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onOpenBatch(b.id)}
                  title="Ver el desglose del lote"
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[color:var(--fin-hover)]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: STATUS[b.status].color }}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <b>{b.brand}</b>{" "}
                    <span className="font-mono text-[10px] text-[color:var(--fin-mut)]">
                      {b.code}
                    </span>
                  </span>
                  <span className="text-[color:var(--fin-mut)]">{b.ops} op.</span>
                  <b className="tabular-nums">{formatMoney(b.net)}</b>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
