import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Modal, ModalBody, ModalHeader } from "@/shared/ui/modal";
import { Input, Label } from "@/shared/ui/form-controls";
import { LoadingLines } from "@/shared/ui/table-skeleton";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { createZip } from "@/shared/lib/zip-store";
import {
  date,
  download,
  fmtCreacion,
  latin1,
  monthEnCurso,
  periodLabel,
  selectCls,
} from "@/features/taxes/tax-reports.rules";
import {
  QK_DYC,
  generateDycFiling,
  getDycMonthRows,
  getDycReconcile,
  listDycFilings,
  listDycItems,
  listDycSegments,
  logDycExport,
  qkDycList,
  qkDycReconcile,
  qkDycSegments,
  setDycFiled,
  setDycPaid,
  type DycExportKind,
  type DycFiling,
  type DycRow,
} from "@/features/taxes/dyc-filings.supabase";
import {
  DYC_STATUS,
  REGIME_LABEL,
  dycContentAdjustments,
  dycContentCsv,
  dycContentTxt,
  dycMissing,
  dycNameBase,
  dycTierLabel,
  monthlyName,
  noFile,
  reconcileCsv,
  rowsFromItems,
} from "@/features/taxes/dyc-filings.rules";

type Status = "" | "sin_presentar" | "sin_pagar" | "completos";

const STATUS_FILTER: Record<Exclude<Status, "">, (f: DycFiling) => boolean> = {
  sin_presentar: (f) => !noFile(f) && f.status === "generada",
  sin_pagar: (f) => f.status === "presentada",
  completos: (f) => noFile(f) || f.status === "pagada",
};

const STATUS_LABEL: Record<Exclude<Status, "">, string> = {
  sin_presentar: "Sin presentar",
  sin_pagar: "Presentados sin pagar",
  completos: "Completos",
};

const n = (v: number) => Number(v).toLocaleString("es-AR");
const money = (v: number) => formatMoney(Number(v));

const shiftMonth = (period: string, delta: number) => {
  const d = new Date(`${period}-15T12:00:00`);
  d.setMonth(d.getMonth() + delta);
  return d.toISOString().slice(0, 7);
};

const txtBlob = (text: string) =>
  new Blob([latin1(text)], { type: "text/plain;charset=iso-8859-1" });

const warnMissing = (rows: DycRow[]) => {
  const missing = dycMissing(rows);
  if (missing.length) toast.warning(`Revisá el archivo: ${missing.join(", ")}.`);
};

/** Descargas de un tramo (TXT, ZIP, CSV) y del mes (TXT mensual y ajustes); cada una queda registrada. */
function useDycDownloads() {
  const [busy, setBusy] = useState<string | null>(null);

  const guard = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const tramo = (f: DycFiling, kind: "txt" | "zip" | "csv") =>
    guard(`${f.id}:${kind}`, async () => {
      if (noFile(f)) {
        toast.info("El tramo no tiene retenciones: no hay archivo para descargar.");
        return;
      }
      const items = await listDycItems(f.id);
      if (kind === "csv") {
        download(
          `${dycNameBase(f)}-detalle.csv`,
          new Blob([dycContentCsv(f, items)], { type: "text/csv;charset=utf-8" }),
        );
      } else {
        const rows = rowsFromItems(items);
        warnMissing(rows);
        const text = dycContentTxt(rows);
        if (kind === "txt") download(`${dycNameBase(f)}.txt`, txtBlob(text));
        else
          download(
            `${dycNameBase(f)}.zip`,
            createZip([{ nombre: `${dycNameBase(f)}.txt`, contenido: latin1(text) }]),
          );
      }
      await logDycExport(kind, { filingId: f.id }).catch(() => undefined);
    });

  const month = (period: string, kind: "monthly" | "adjustments" | "zip") =>
    guard(`${period}:${kind}`, async () => {
      const m = await getDycMonthRows(period);
      if (m.rows.length === 0) {
        toast.info("No hay retenciones de Débitos y Créditos en el mes.");
        return;
      }
      if (!m.closed)
        toast.warning("El mes está en curso: el archivo incluye lo retenido hasta hoy.");
      warnMissing(m.rows);
      const main = dycContentTxt(m.rows);
      const adj = dycContentAdjustments(period, m.rows);
      if (kind === "monthly") download(`${monthlyName(period)}.txt`, txtBlob(main));
      else if (kind === "adjustments") download(`${monthlyName(period, true)}.txt`, txtBlob(adj));
      else
        download(
          `${monthlyName(period)}.zip`,
          createZip([
            { nombre: `${monthlyName(period)}.txt`, contenido: latin1(main) },
            { nombre: `${monthlyName(period, true)}.txt`, contenido: latin1(adj) },
          ]),
        );
      await logDycExport(kind === "zip" ? "monthly" : kind, { period }).catch(() => undefined);
    });

  return {
    tramo,
    month,
    isBusy: (key: string) => !!busy?.startsWith(key),
  };
}

type Downloads = ReturnType<typeof useDycDownloads>;

/**
 * Presentaciones de Debitos y Creditos, como las de Ingresos Brutos: reporte por
 * tramo (1-7, 8-15, 16-22, 23-fin), presentado en ARCA y pagado; archivo mensual
 * para ARCA con su archivo de ajustes y la conciliacion esperado vs cobrado.
 */
export function DycFilings({ canEdit }: { canEdit: boolean }) {
  const downloads = useDycDownloads();
  const list = useQuery({ queryKey: qkDycList(), queryFn: () => listDycFilings() });
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const [pick, setPick] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((f) => f.id === openId) ?? null;

  const [period, setPeriod] = useState("");
  const [tier, setTier] = useState("");
  const [status, setStatus] = useState<Status>("");
  const periods = useMemo(() => [...new Set(rows.map((f) => f.period))].sort().reverse(), [rows]);
  const tiers = useMemo(() => [...new Set(rows.map((f) => f.segment))].sort(), [rows]);
  const visibles = useMemo(
    () =>
      rows
        .filter((f) => !period || f.period === period)
        .filter((f) => !tier || String(f.segment) === tier)
        .filter((f) => !status || STATUS_FILTER[status](f)),
    [rows, period, tier, status],
  );
  const hasFilters = !!(period || tier || status);

  const exportList = () => {
    const head = [
      "Período",
      "Tramo",
      "Registros",
      "Base",
      "Impuesto",
      "Vencimiento",
      "Creación",
      "Presentado",
      "Boleta",
      "Pagado",
      "Referencia de pago",
    ];
    const lines = visibles.map((f) =>
      [
        f.period,
        dycTierLabel(f.segment, f.date_from, f.date_to),
        f.records,
        Number(f.base).toFixed(2),
        Number(f.amount).toFixed(2),
        date(f.due_date),
        fmtCreacion(f.generated_at),
        noFile(f) ? "N/A" : f.filed_at ? "Sí" : "No",
        f.filing_reference ?? "",
        noFile(f) ? "N/A" : f.paid_at ? "Sí" : "No",
        f.payment_reference ?? "",
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(";"),
    );
    download(
      `reportes-dyc${period ? `-${period}` : ""}.csv`,
      new Blob(["﻿" + [head.join(";"), ...lines].join("\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
  };

  const yesNo = (f: DycFiling, v: boolean) =>
    noFile(f) ? (
      <span className="text-muted-foreground">N/A</span>
    ) : v ? (
      <Badge tone="success">Sí</Badge>
    ) : (
      <Badge tone="neutral">No</Badge>
    );

  const columns: Column<DycFiling>[] = [
    {
      key: "periodo",
      label: "Periodo",
      hint: "Mes de las operaciones informadas.",
      render: (f) => <span className="font-mono tabular-nums">{f.period}</span>,
    },
    {
      key: "impuesto",
      label: "Impuesto",
      hint: "Impuesto a los Débitos y Créditos: 416 ingresos, 417 egresos.",
      render: () => <span className="font-mono text-xs">DEBITOS_CREDITOS</span>,
    },
    {
      key: "archivo",
      label: "Archivo",
      hint: "Movimientos: hubo retenciones. Sin archivo: no hubo retenciones en el tramo.",
      render: (f) =>
        noFile(f) ? <span className="text-muted-foreground">Sin archivo</span> : "Movimientos",
    },
    {
      key: "tramo",
      label: "Tramo",
      hint: "Tramos del mes: 1-7, 8-15, 16-22 y 23-fin. Vence a los días hábiles configurados después del cierre.",
      render: (f) => (
        <span className="whitespace-nowrap">
          {dycTierLabel(f.segment, f.date_from, f.date_to)}
          {!f.up_to_date && (
            <span className="ml-2">
              <Badge tone="danger">Cambió</Badge>
            </span>
          )}
        </span>
      ),
    },
    {
      key: "registros",
      label: "Registros",
      hint: "Retenciones incluidas en el reporte.",
      render: (f) => <span className="font-mono tabular-nums">{n(f.records)}</span>,
    },
    {
      key: "total",
      label: "Impuesto",
      render: (f) => <span className="font-mono tabular-nums">{money(f.amount)}</span>,
    },
    {
      key: "vencimiento",
      label: "Vencimiento",
      render: (f) => <span className="tabular-nums">{date(f.due_date)}</span>,
    },
    {
      key: "creacion",
      label: "Creación",
      hint: "Cuándo se generó o recalculó.",
      render: (f) => (
        <span className="text-xs whitespace-nowrap">{fmtCreacion(f.generated_at)}</span>
      ),
    },
    {
      key: "presentado",
      label: "Presentado",
      hint: "Si ya se presentó en ARCA. N/A cuando no hubo retenciones.",
      render: (f) => yesNo(f, !!f.filed_at),
    },
    {
      key: "pagado",
      label: "Pagado",
      hint: "Si ya se pagó la boleta. N/A cuando no hubo retenciones.",
      render: (f) => yesNo(f, !!f.paid_at),
    },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display font-medium text-base">Presentaciones</h3>
          <p className="text-sm text-muted-foreground">
            Reporte por tramo y archivo mensual para presentar en ARCA
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BtnOutline onClick={exportList} disabled={visibles.length === 0}>
            <Download size={14} /> Exportar
          </BtnOutline>
          <BtnOutline onClick={() => setMonthOpen(true)}>
            <CalendarRange size={14} /> Archivo mensual
          </BtnOutline>
          <BtnPrimary onClick={() => setPick(true)}>
            <FileArchive size={14} /> Generar reporte
          </BtnPrimary>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3">
          <select
            className={selectCls}
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Período"
          >
            <option value="">Todos los períodos</option>
            {periods.map((x) => (
              <option key={x} value={x}>
                {periodLabel(x)}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            aria-label="Tramo"
          >
            <option value="">Todos los tramos</option>
            {tiers.map((t) => (
              <option key={t} value={t}>
                Tramo {t}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
            aria-label="Estado"
          >
            <option value="">Todos los estados</option>
            {(Object.keys(STATUS_LABEL) as Exclude<Status, "">[]).map((k) => (
              <option key={k} value={k}>
                {STATUS_LABEL[k]}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setPeriod("");
                setTier("");
                setStatus("");
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <X size={12} /> Limpiar
            </button>
          )}
        </div>

        {list.isError ? (
          <p className="text-sm text-red-700 border border-red-200 bg-red-50 rounded px-3 py-2">
            {userMessage(list.error)}
          </p>
        ) : (
          <DataTable
            columns={columns}
            data={visibles}
            keyExtractor={(f) => f.id}
            pageSize={10}
            showGlobalFilter={false}
            showDownloadButton={false}
            loading={list.isLoading}
            refreshing={list.isFetching && !list.isLoading}
            emptyMessage={
              hasFilters
                ? "No hay reportes con esos filtros."
                : "Todavía no se generó ningún reporte. Usá «Generar reporte»."
            }
            actions={(f) => (
              <div className="flex items-center gap-3 text-xs font-medium text-primary">
                <button type="button" className="hover:underline" onClick={() => setOpenId(f.id)}>
                  Ver
                </button>
                <button
                  type="button"
                  className="hover:underline disabled:opacity-40 disabled:no-underline"
                  disabled={downloads.isBusy(f.id) || noFile(f)}
                  onClick={() => void downloads.tramo(f, "txt")}
                >
                  TXT
                </button>
                <button
                  type="button"
                  className="hover:underline disabled:opacity-40 disabled:no-underline"
                  disabled={downloads.isBusy(f.id) || noFile(f)}
                  onClick={() => void downloads.tramo(f, "zip")}
                >
                  ZIP
                </button>
              </div>
            )}
          />
        )}
      </div>

      {pick && (
        <GenerateDialog
          canEdit={canEdit}
          onClose={() => setPick(false)}
          onOpen={(id) => {
            setPick(false);
            setOpenId(id);
          }}
        />
      )}
      {monthOpen && <MonthDialog downloads={downloads} onClose={() => setMonthOpen(false)} />}
      {open && (
        <DycFilingPanel
          key={open.id}
          f={open}
          canEdit={canEdit}
          downloads={downloads}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function MonthNav({ period, onChange }: { period: string; onChange: (p: string) => void }) {
  return (
    <div className="flex items-center justify-center gap-1">
      <BtnOutline onClick={() => onChange(shiftMonth(period, -1))} aria-label="Mes anterior">
        <ChevronLeft size={14} />
      </BtnOutline>
      <span className="min-w-36 text-center text-sm font-medium text-foreground">
        {periodLabel(period)}
      </span>
      <BtnOutline
        onClick={() => onChange(shiftMonth(period, 1))}
        disabled={period >= monthEnCurso()}
        aria-label="Mes siguiente"
      >
        <ChevronRight size={14} />
      </BtnOutline>
    </div>
  );
}

/** Elegir el tramo: los cerrados sin reporte se generan; los que ya tienen, se abren. */
function GenerateDialog({
  canEdit,
  onClose,
  onOpen,
}: {
  canEdit: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [period, setPeriod] = useState(monthEnCurso);
  const [busy, setBusy] = useState<number | null>(null);
  const q = useQuery({ queryKey: qkDycSegments(period), queryFn: () => listDycSegments(period) });

  const generate = async (segment: number) => {
    setBusy(segment);
    try {
      const id = await generateDycFiling(period, segment);
      await qc.invalidateQueries({ queryKey: QK_DYC });
      onOpen(id);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={onClose}>
      <ModalHeader
        title="Generar reporte"
        description="Débitos y Créditos retenido en un tramo del mes"
        onClose={onClose}
      />
      <ModalBody>
        <div className="mb-3">
          <MonthNav period={period} onChange={setPeriod} />
        </div>
        {q.isLoading ? (
          <LoadingLines label="Cargando tramos…" />
        ) : q.isError ? (
          <p className="text-sm text-red-700">{userMessage(q.error)}</p>
        ) : (
          <ul className="divide-y rounded-lg border border-border">
            {(q.data ?? []).map((s) => (
              <li key={s.segment} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="text-foreground">
                    {dycTierLabel(s.segment, s.date_from, s.date_to)}
                  </div>
                  <div className="font-mono text-xs tabular-nums text-muted-foreground">
                    {n(s.records)} mov. · {money(s.amount)}
                  </div>
                </div>
                {s.filing ? (
                  <>
                    <Badge tone={DYC_STATUS[s.filing.status].tone}>
                      {DYC_STATUS[s.filing.status].label}
                    </Badge>
                    <BtnOutline onClick={() => onOpen(s.filing!.id)}>Ver</BtnOutline>
                  </>
                ) : !s.closed ? (
                  <span className="text-xs text-muted-foreground">En curso</span>
                ) : (
                  <BtnPrimary
                    onClick={() => void generate(s.segment)}
                    disabled={!canEdit || busy !== null}
                  >
                    {busy === s.segment && <Loader2 size={14} className="animate-spin" />}
                    Generar
                  </BtnPrimary>
                )}
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
    </Modal>
  );
}

/** El mes: desglose por tramo, archivo mensual y de ajustes, y la conciliacion por cliente. */
function MonthDialog({ downloads, onClose }: { downloads: Downloads; onClose: () => void }) {
  const [period, setPeriod] = useState(() => shiftMonth(monthEnCurso(), -1));
  const segs = useQuery({
    queryKey: qkDycSegments(period),
    queryFn: () => listDycSegments(period),
  });
  const rec = useQuery({
    queryKey: qkDycReconcile(period),
    queryFn: () => getDycReconcile(period),
  });
  const list = segs.data ?? [];
  const generated = list.filter((s) => s.filing).length;
  const sum = (k: "records" | "base" | "amount") => list.reduce((a, s) => a + Number(s[k]), 0);

  const totals = useMemo(
    () =>
      (rec.data?.customers ?? []).map((c) => {
        const cells = Object.values(c.segments);
        const expected = cells.reduce((a, x) => a + x.expected, 0);
        const collected = cells.reduce((a, x) => a + x.collected, 0);
        return { c, expected, collected, diff: collected - expected };
      }),
    [rec.data],
  );

  return (
    <Modal open onClose={onClose} size="custom" className="max-w-3xl">
      <ModalHeader
        title="Archivo mensual"
        description="Desglose por tramo, archivo para ARCA y conciliación del mes"
        onClose={onClose}
      />
      <ModalBody>
        <div className="space-y-5">
          <MonthNav period={period} onChange={setPeriod} />

          <section>
            <h4 className="mb-2 font-display text-sm font-medium">Desglose por tramo</h4>
            {segs.isLoading ? (
              <LoadingLines label="Cargando tramos…" />
            ) : segs.isError ? (
              <p className="text-sm text-red-700">{userMessage(segs.error)}</p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="px-3 py-2 text-left">Tramo</th>
                      <th className="px-3 py-2 text-right">Movimientos</th>
                      <th className="px-3 py-2 text-right">Base imponible</th>
                      <th className="px-3 py-2 text-right">Impuesto</th>
                      <th className="px-3 py-2 text-left">Reporte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((s) => (
                      <tr key={s.segment}>
                        <td className="px-3 py-2">
                          {dycTierLabel(s.segment, s.date_from, s.date_to)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {n(s.records)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {money(s.base)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {money(s.amount)}
                        </td>
                        <td className="px-3 py-2">
                          {s.filing ? (
                            <Badge tone={DYC_STATUS[s.filing.status].tone}>
                              {DYC_STATUS[s.filing.status].label}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {s.closed ? "Sin generar" : "En curso"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    <tr className="font-medium">
                      <td className="px-3 py-2">Total del mes</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {n(sum("records"))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {money(sum("base"))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {money(sum("amount"))}
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h4 className="font-display text-sm font-medium">Archivo para ARCA</h4>
            <p className="text-xs text-muted-foreground">
              Una línea por régimen (416 ingresos, 417 egresos), CUIT y CVU, con lo retenido en el
              mes al momento de descargar, aunque haya tramos sin generar o el mes esté en curso (
              {generated} de {list.length || "—"} tramos generados).
            </p>
            <div className="flex flex-wrap gap-2">
              <BtnPrimary
                onClick={() => void downloads.month(period, "zip")}
                disabled={downloads.isBusy(period)}
              >
                <FileArchive size={14} /> Descargar .zip
              </BtnPrimary>
              <BtnOutline
                onClick={() => void downloads.month(period, "monthly")}
                disabled={downloads.isBusy(period)}
              >
                <FileText size={14} /> TXT mensual
              </BtnOutline>
              <BtnOutline
                onClick={() => void downloads.month(period, "adjustments")}
                disabled={downloads.isBusy(period)}
              >
                <FileText size={14} /> TXT de ajustes
              </BtnOutline>
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-display text-sm font-medium">Conciliación</h4>
              {rec.data && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  onClick={() =>
                    download(
                      `dyc-conciliacion-${period}.csv`,
                      new Blob([reconcileCsv(rec.data!)], { type: "text/csv;charset=utf-8" }),
                    )
                  }
                >
                  <Download size={12} /> Exportar por cliente y tramo
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Impuesto esperado ({rec.data?.rate_in ?? "—"}% sobre ingresos y{" "}
              {rec.data?.rate_out ?? "—"}% sobre egresos) contra lo cobrado. Solo informativa.
            </p>
            {rec.isLoading ? (
              <LoadingLines label="Conciliando…" />
            ) : rec.isError ? (
              <p className="text-sm text-red-700">{userMessage(rec.error)}</p>
            ) : totals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hubo retenciones en el mes.</p>
            ) : (
              <ReconcileTable rows={totals} />
            )}
          </section>
        </div>
      </ModalBody>
    </Modal>
  );
}

function ReconcileTable({
  rows,
}: {
  rows: {
    c: { legajo: string; nombre: string | null; cuit: string | null };
    expected: number;
    collected: number;
    diff: number;
  }[];
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="px-3 py-2 text-left">Cliente</th>
            <th className="px-3 py-2 text-right">Esperado</th>
            <th className="px-3 py-2 text-right">Cobrado</th>
            <th className="px-3 py-2 text-right">Diferencia</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, expected, collected, diff }) => (
            <tr key={c.legajo}>
              <td className="px-3 py-2">
                <div className="text-foreground">{c.nombre ?? c.legajo}</div>
                <div className="text-xs text-muted-foreground">
                  {c.legajo}
                  {c.cuit ? ` · ${c.cuit}` : ""}
                </div>
              </td>
              <td className="px-3 py-2 text-right font-mono tabular-nums">{money(expected)}</td>
              <td className="px-3 py-2 text-right font-mono tabular-nums">{money(collected)}</td>
              <td
                className={`px-3 py-2 text-right font-mono tabular-nums ${
                  Math.abs(diff) < 0.01 ? "text-muted-foreground" : "text-red-600"
                }`}
              >
                {money(diff)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Un tramo: totales por regimen, conciliacion, archivos, presentacion en ARCA y pago. */
function DycFilingPanel({
  f,
  canEdit,
  downloads,
  onClose,
}: {
  f: DycFiling;
  canEdit: boolean;
  downloads: Downloads;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const rec = useQuery({
    queryKey: qkDycReconcile(f.period),
    queryFn: () => getDycReconcile(f.period),
  });
  const [reference, setReference] = useState(f.filing_reference ?? "");
  const [dueDate, setDueDate] = useState(f.due_date ?? "");
  const [payRef, setPayRef] = useState(f.payment_reference ?? "");
  const [saving, setSaving] = useState(false);
  const empty = noFile(f);
  const st = DYC_STATUS[f.status];
  const busy = downloads.isBusy(f.id);

  const recRows = useMemo(
    () =>
      (rec.data?.customers ?? [])
        .map((c) => {
          const x = c.segments[String(f.segment)];
          return x
            ? { c, expected: x.expected, collected: x.collected, diff: x.collected - x.expected }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [rec.data, f.segment],
  );

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setSaving(true);
    try {
      await fn();
      toast.success(ok);
      await qc.invalidateQueries({ queryKey: QK_DYC });
      void qc.invalidateQueries({ queryKey: ["fondos"] });
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} dismissible={!saving} size="custom" className="max-w-2xl">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-card border-b px-6 py-4 flex justify-between items-start">
          <div>
            <p className="text-xs text-muted-foreground">Débitos y Créditos · ARCA</p>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-medium">
                Tramo {f.segment} de {periodLabel(f.period).toLowerCase()}
              </h3>
              {!empty && <Badge tone={st.tone}>{st.label}</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">
              Del {date(f.date_from)} al {date(f.date_to)}
              {f.due_date ? ` · vence el ${date(f.due_date)}` : ""}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-md" aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {empty ? (
            <p className="rounded-lg border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
              Sin retenciones en este tramo: no hay nada que presentar ni pagar.
            </p>
          ) : (
            <>
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Total label="Total impuesto" value={money(f.amount)} strong />
                <Total label="Base imponible" value={money(f.base)} />
                <Total label="Clientes" value={n(f.customers)} />
                <Total label="Movimientos" value={n(f.records)} />
              </section>
              <div className="overflow-hidden rounded-md border">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="px-3 py-2 text-left">Régimen</th>
                      <th className="px-3 py-2 text-right">Movimientos</th>
                      <th className="px-3 py-2 text-right">Base imponible</th>
                      <th className="px-3 py-2 text-right">Impuesto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ["416", f.in_records, f.in_base, f.in_amount],
                        ["417", f.out_records, f.out_base, f.out_amount],
                      ] as const
                    ).map(([r, c, b, a]) => (
                      <tr key={r}>
                        <td className="px-3 py-2">{REGIME_LABEL[r]}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{n(c)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(b)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(a)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {!f.up_to_date && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <span className="flex items-center gap-1.5">
                <AlertTriangle size={12} /> Cambiaron las retenciones: hoy suman{" "}
                {money(f.current_amount)} ({n(f.current_records)} movimientos).
              </span>
              {canEdit && f.status === "generada" && (
                <BtnOutline
                  disabled={saving}
                  onClick={() =>
                    run(() => generateDycFiling(f.period, f.segment), "Reporte recalculado")
                  }
                >
                  <RefreshCw size={14} /> Recalcular
                </BtnOutline>
              )}
            </div>
          )}

          {!empty && recRows.length > 0 && (
            <section className="space-y-2">
              <h4 className="font-display text-sm font-medium">Conciliación del tramo</h4>
              <p className="text-xs text-muted-foreground">
                Esperado ({rec.data?.rate_in}% s/ ingresos y {rec.data?.rate_out}% s/ egresos)
                contra lo cobrado. Solo informativa: no bloquea presentar ni pagar.
              </p>
              <ReconcileTable rows={recRows} />
            </section>
          )}

          {!empty && (
            <ol className="space-y-5">
              <Step num={1} title="Descargá el archivo" done={!!f.filed_at}>
                <div className="flex flex-wrap gap-2">
                  <BtnPrimary onClick={() => void downloads.tramo(f, "zip")} disabled={busy}>
                    <FileArchive size={14} /> Descargar .zip
                  </BtnPrimary>
                  <BtnOutline onClick={() => void downloads.tramo(f, "txt")} disabled={busy}>
                    <FileText size={14} /> TXT
                  </BtnOutline>
                  <BtnOutline onClick={() => void downloads.tramo(f, "csv")} disabled={busy}>
                    <Download size={14} /> Detalle CSV
                  </BtnOutline>
                </div>
                <p className="text-xs text-muted-foreground">
                  Mismo formato que el archivo mensual, solo con este tramo. El mensual y el de
                  ajustes están en «Archivo mensual».
                </p>
              </Step>

              <Step num={2} title="Presentalo en ARCA" done={!!f.filed_at}>
                {f.filed_at ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="success">Presentado</Badge>
                    <span className="text-muted-foreground">{fmtCreacion(f.filed_at)}</span>
                    {f.filing_reference && (
                      <span className="font-mono">Boleta {f.filing_reference}</span>
                    )}
                    {canEdit && !f.paid_at && (
                      <BtnOutline
                        disabled={saving}
                        onClick={() =>
                          run(() => setDycFiled(f.id, false), "Presentación desmarcada")
                        }
                      >
                        Desmarcar presentado
                      </BtnOutline>
                    )}
                  </div>
                ) : canEdit ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="dyc-ref">N° de boleta o VEP (opcional)</Label>
                      <Input
                        id="dyc-ref"
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        disabled={saving}
                      />
                    </div>
                    <div>
                      <Label htmlFor="dyc-due">Vencimiento</Label>
                      <Input
                        id="dyc-due"
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        disabled={saving}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <BtnPrimary
                        disabled={saving}
                        onClick={() =>
                          run(
                            () => setDycFiled(f.id, true, reference, dueDate),
                            "Marcado como presentado",
                          )
                        }
                      >
                        Marcar como presentado
                      </BtnPrimary>
                    </div>
                  </div>
                ) : (
                  <Badge tone="neutral">Sin presentar</Badge>
                )}
              </Step>

              <Step num={3} title="Registrá el pago" done={!!f.paid_at}>
                {f.paid_at ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="success">Pagado</Badge>
                    <span className="text-muted-foreground">
                      {fmtCreacion(f.paid_at)}
                      {f.payment_reference ? ` · ref. ${f.payment_reference}` : ""}
                    </span>
                    {canEdit && (
                      <BtnOutline
                        disabled={saving}
                        onClick={() => run(() => setDycPaid(f.id, false), "Pago desmarcado")}
                      >
                        Desmarcar pago
                      </BtnOutline>
                    )}
                  </div>
                ) : canEdit ? (
                  <div className="space-y-2">
                    <Input
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="Referencia del comprobante de pago"
                      disabled={!f.filed_at || saving}
                    />
                    <BtnPrimary
                      disabled={!f.filed_at || !payRef.trim() || saving}
                      title={!f.filed_at ? "Primero marcalo como presentado" : undefined}
                      onClick={() => run(() => setDycPaid(f.id, true, payRef), "Pago registrado")}
                    >
                      Registrar pago
                    </BtnPrimary>
                    <p className="text-xs text-muted-foreground">
                      Al pagar, Total de fondos descuenta este importe de los impuestos retenidos y
                      de la cuenta recaudadora.
                    </p>
                  </div>
                ) : (
                  <Badge tone="neutral">Sin pagar</Badge>
                )}
              </Step>
            </ol>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Step({
  num,
  title,
  done,
  children,
}: {
  num: number;
  title: string;
  done: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
          done ? "bg-emerald-600 text-white" : "bg-primary/10 text-primary"
        }`}
      >
        {done ? <Check size={14} /> : num}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="text-sm font-medium">{title}</div>
        {children}
      </div>
    </li>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`tabular-nums ${strong ? "text-base font-medium" : "text-sm font-medium"}`}>
        {value}
      </div>
    </div>
  );
}
