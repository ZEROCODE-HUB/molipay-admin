import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, X } from "lucide-react";
import {
  QK_FILINGS,
  QK_SEGMENTS,
  listFilings,
  listSegments,
  type Filing,
} from "@/features/taxes/iibb-reports.supabase";
import { userMessage } from "@/shared/lib/errors";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline } from "@/shared/ui/button";
import { DataTable, type Column } from "@/shared/ui/data-table";
import {
  NEEDS_ACTION,
  TIERS,
  date,
  download,
  filedTxt,
  fmtCreacion,
  paidTxt,
  periodLabel,
  segmentState,
  selectCls,
  tierLabel,
  versionTxt,
} from "@/features/taxes/tax-reports.rules";
import { useFilingDownloads } from "./use-filing-downloads";
import { IibbNextAction } from "./iibb-next-action";

type Status = "" | "sin_presentar" | "sin_pagar" | "completos";

const noFile = (r: Filing) => r.archivo === "Sin archivo";

const STATUS_FILTER: Record<Exclude<Status, "">, (r: Filing) => boolean> = {
  sin_presentar: (r) => !noFile(r) && !r.presentadoAt,
  sin_pagar: (r) => !noFile(r) && !!r.presentadoAt && !r.pagadoAt,
  completos: (r) => noFile(r) || !!r.pagadoAt,
};

const STATUS_LABEL: Record<Exclude<Status, "">, string> = {
  sin_presentar: "Sin presentar",
  sin_pagar: "Presentados sin pagar",
  completos: "Completos",
};

/**
 * Reportes de IIBB: el aviso de lo pendiente y el registro de presentaciones
 * por periodo y tramo. Por defecto solo las versiones vigentes.
 */
export function IibbReportsTable({
  onOpen,
}: {
  onOpen: (periodo: string, tramo: 1 | 2 | 3) => void;
}) {
  const downloads = useFilingDownloads();
  const filings = useQuery({ queryKey: QK_FILINGS, queryFn: () => listFilings() });
  const segments = useQuery({ queryKey: [...QK_SEGMENTS, 3], queryFn: () => listSegments(3) });
  const rows = useMemo(() => filings.data ?? [], [filings.data]);

  const [period, setPeriod] = useState("");
  const [tier, setTier] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [withReplaced, setWithReplaced] = useState(false);
  const periods = useMemo(() => [...new Set(rows.map((r) => r.periodo))].sort().reverse(), [rows]);

  const visibles = useMemo(
    () =>
      rows
        .filter((r) => withReplaced || r.vigente)
        .filter((r) => !period || r.periodo === period)
        .filter((r) => !tier || String(r.tramo) === tier)
        .filter((r) => !status || (r.vigente && STATUS_FILTER[status](r))),
    [rows, period, tier, status, withReplaced],
  );
  const hasFilters = !!(period || tier || status || withReplaced);
  const clear = () => {
    setPeriod("");
    setTier("");
    setStatus("");
    setWithReplaced(false);
  };

  // Lo mas urgente: por estado y, a igual estado, el que vence primero.
  const todo = useMemo(
    () =>
      (segments.data ?? [])
        .map((s) => ({ s, st: segmentState(s) }))
        .filter((x) => NEEDS_ACTION.includes(x.st))
        .sort(
          (a, b) =>
            NEEDS_ACTION.indexOf(a.st) - NEEDS_ACTION.indexOf(b.st) ||
            a.s.vencimiento.localeCompare(b.s.vencimiento),
        ),
    [segments.data],
  );

  const exportList = () => {
    const head = [
      "Período",
      "Impuesto",
      "Archivo",
      "Tramo",
      "Versión",
      "Registros",
      "Total",
      "Vencimiento",
      "Creación",
      "Presentado",
      "Acuse",
      "Pagado",
    ];
    const lines = visibles.map((r) =>
      [
        r.periodo,
        r.impuestoCodigo,
        r.archivo,
        tierLabel(r.tramo),
        versionTxt(r),
        r.registros,
        r.totalRetenido.toFixed(2),
        date(r.vencimiento),
        fmtCreacion(r.generadoAt),
        noFile(r) ? "N/A" : filedTxt(r),
        r.acuseNumero ?? "",
        paidTxt(r),
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(";"),
    );
    download(
      `reportes-iibb${period ? `-${period}` : ""}.csv`,
      new Blob(["﻿" + [head.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" }),
    );
  };

  const yesNo = (v: string) =>
    v === "Sí" ? (
      <Badge tone="success">Sí</Badge>
    ) : v === "No" ? (
      <Badge tone="neutral">No</Badge>
    ) : (
      <span className="text-muted-foreground">N/A</span>
    );

  const columns: Column<Filing>[] = [
    {
      key: "periodo",
      label: "Período",
      hint: "Mes de las operaciones informadas.",
      render: (r) => <span className="font-mono tabular-nums">{r.periodo}</span>,
    },
    {
      key: "impuesto",
      label: "Impuesto",
      hint: "Ingresos Brutos retenido según el padrón SIRCUPA.",
      render: (r) => <span className="font-mono text-xs">{r.impuestoCodigo}</span>,
    },
    {
      key: "archivo",
      label: "Archivo",
      hint: "Movimientos: hubo retenciones y se presenta el .zip. Sin archivo: no hubo retenciones.",
      render: (r) =>
        noFile(r) ? <span className="text-muted-foreground">Sin archivo</span> : r.archivo,
    },
    {
      key: "tramo",
      label: "Tramo",
      hint: "Decena del mes: 1 (días 1-10), 2 (11-20) o 3 (21-fin). Vence al 3.er día hábil después del cierre.",
      render: (r) => tierLabel(r.tramo),
    },
    {
      key: "version",
      label: "Versión",
      hint: "Si el tramo cambia se genera una versión nueva. Se presenta la vigente.",
      render: (r) => <Badge tone={r.vigente ? "success" : "neutral"}>{versionTxt(r)}</Badge>,
    },
    {
      key: "registros",
      label: "Registros",
      hint: "Operaciones con retención incluidas en el reporte.",
      render: (r) => (
        <span className="font-mono tabular-nums">{r.registros.toLocaleString("es-AR")}</span>
      ),
    },
    {
      key: "creacion",
      label: "Creación",
      hint: "Cuándo se generó esta versión.",
      render: (r) => <span className="text-xs whitespace-nowrap">{fmtCreacion(r.generadoAt)}</span>,
    },
    {
      key: "presentado",
      label: "Presentado",
      hint: "Si ya se subió a SIRCUPA. N/A cuando no hubo retenciones.",
      render: (r) => yesNo(noFile(r) ? "N/A" : filedTxt(r)),
    },
    {
      key: "pagado",
      label: "Pagado",
      hint: "Si ya se transfirió lo retenido al fisco. N/A cuando no hubo retenciones.",
      render: (r) => yesNo(paidTxt(r)),
    },
  ];

  return (
    <div className="space-y-3">
      {segments.isSuccess && (
        <IibbNextAction
          item={todo[0]}
          others={todo.length - 1}
          onOpen={onOpen}
          onShowPending={() => {
            clear();
            setStatus("sin_presentar");
          }}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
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
          {TIERS.map((t) => (
            <option key={t.n} value={t.n}>
              {t.label}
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
        <label className="inline-flex cursor-pointer items-center gap-2 px-1 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={withReplaced}
            onChange={(e) => setWithReplaced(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          Incluir versiones reemplazadas
        </label>
        {hasFilters && (
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <X size={12} /> Limpiar
          </button>
        )}
        <BtnOutline className="ml-auto" onClick={exportList} disabled={visibles.length === 0}>
          <Download size={14} /> Exportar
        </BtnOutline>
      </div>

      {filings.isError ? (
        <p className="text-sm text-red-700 border border-red-200 bg-red-50 rounded px-3 py-2">
          {userMessage(filings.error)}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={visibles}
          keyExtractor={(r) => r.id}
          pageSize={10}
          showGlobalFilter={false}
          showDownloadButton={false}
          emptyMessage={
            filings.isLoading
              ? "Cargando reportes…"
              : hasFilters
                ? "No hay reportes con esos filtros."
                : "Todavía no se generó ningún reporte. Usá «Generar reporte»."
          }
          actions={(r) => (
            <div className="flex items-center gap-3 text-xs font-semibold text-primary">
              <button
                type="button"
                className="hover:underline"
                onClick={() => onOpen(r.periodo, r.tramo)}
              >
                Ver
              </button>
              <button
                type="button"
                className="hover:underline disabled:opacity-40 disabled:no-underline"
                disabled={downloads.isBusy(r) || noFile(r)}
                onClick={() => void downloads.run(r, "txt")}
              >
                TXT
              </button>
              <button
                type="button"
                className="hover:underline disabled:opacity-40 disabled:no-underline"
                disabled={downloads.isBusy(r) || noFile(r)}
                onClick={() => void downloads.run(r, "zip")}
              >
                ZIP
              </button>
            </div>
          )}
        />
      )}
    </div>
  );
}
