import { useState, type ReactNode } from "react";
import { IibbReconciliation } from "./iibb-reconciliation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileArchive,
  FileX,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import {
  QK_FILINGS,
  QK_SEGMENTS,
  generateFiling,
  getFiling,
  listFilings,
  listSegments,
  previewSegment,
} from "@/features/taxes/iibb-reports.supabase";
import { userMessage } from "@/shared/lib/errors";
import { Modal } from "@/shared/ui/modal";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { money } from "@/features/taxes/components/iibb-normalization";
import {
  SEGMENT_STATE,
  date,
  fmtCreacion,
  monthEnCurso,
  segmentState,
  tierLabel,
  todayAr,
} from "@/features/taxes/tax-reports.rules";
import { DetailReport } from "./detail-report";
import { FilingStatusControls } from "./filing-status-controls";
import { useFilingDownloads } from "./use-filing-downloads";

const n = (v: number) => v.toLocaleString("es-AR");
const monthName = (period: string) =>
  new Date(`${period}-15T12:00:00`).toLocaleDateString("es-AR", { month: "long", year: "numeric" });

/**
 * Un tramo de IIBB: vista previa de lo que se va a informar, generar y
 * descargar el ZIP para SIRCUPA, presentacion (acuse) y pago, y sus versiones.
 */
export function IibbSegmentPanel({
  periodo,
  tramo,
  puedeEditar: canEdit,
  onClose,
}: {
  periodo: string;
  tramo: number;
  puedeEditar: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const downloads = useFilingDownloads();
  const [generating, setGenerating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const preview = useQuery({
    queryKey: ["tax_filing_preview", periodo, tramo],
    queryFn: () => previewSegment(periodo, tramo),
  });
  const filings = useQuery({ queryKey: QK_FILINGS, queryFn: () => listFilings() });
  // Tramos del mismo mes, para el desglose (listSegments cuenta meses hacia atras desde hoy).
  const monthsBack = (() => {
    const [y, m] = periodo.split("-").map(Number);
    const [cy, cm] = monthEnCurso().split("-").map(Number);
    return Math.max(1, (cy - y) * 12 + (cm - m) + 1);
  })();
  const monthSegments = useQuery({
    queryKey: [...QK_SEGMENTS, monthsBack],
    queryFn: () => listSegments(monthsBack),
  });
  const month = (monthSegments.data ?? []).filter((s) => s.periodo === periodo);
  const versions = (filings.data ?? []).filter((f) => f.periodo === periodo && f.tramo === tramo);
  const current = versions.find((f) => f.vigente) ?? null;
  const detail = versions.find((f) => f.id === detailId) ?? null;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: QK_FILINGS });
    void qc.invalidateQueries({ queryKey: QK_SEGMENTS });
    void qc.invalidateQueries({ queryKey: ["tax_filing_preview", periodo, tramo] });
  };

  /** Genera la version (si cambio algo) y descarga el ZIP. */
  const generateAndDownload = async () => {
    setGenerating(true);
    try {
      const filing = await getFiling(await generateFiling(periodo, tramo));
      refresh();
      if (current && current.id !== filing.id) {
        toast.info(
          current.presentadoAt
            ? `El tramo cambió: se generó la v${filing.version} y reemplazó a la versión presentada.`
            : `El tramo cambió: se generó la v${filing.version}.`,
        );
      }
      await downloads.run(filing, "zip");
      if (filing.hasta >= todayAr())
        toast.warning("El tramo todavía no cerró: el archivo puede cambiar.");
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setGenerating(false);
    }
  };

  const p = preview.data;
  const state = p
    ? segmentState({
        cerrado: p.cerrado,
        filingId: current?.id ?? null,
        sinArchivo: current?.archivo === "Sin archivo",
        presentadoAt: current?.presentadoAt ?? null,
        pagadoAt: current?.pagadoAt ?? null,
        vencimiento: p.vencimiento,
        conRetenciones: p.filas > 0,
      })
    : null;
  const outdated = !!current && !!p && Math.abs(current.totalRetenido - p.totalRetenido) >= 0.01;
  // Solo lo que impide o cambia la presentacion.
  const warnings =
    p && p.filas > 0
      ? [
          !p.padronCargado && "Falta el padrón SIRCUPA de este mes: el archivo saldría sin CRC.",
          p.sinCuit + p.sinCvu > 0 &&
            `${n(p.sinCuit + p.sinCvu)} cliente(s) sin CUIT o CVU: revisalos antes de presentar.`,
          p.padronCargado && p.sinCrc > 0 && `${n(p.sinCrc)} cliente(s) no figuran en el padrón.`,
          !p.cerrado && "El tramo sigue abierto: si descargás ahora, el archivo puede cambiar.",
        ].filter((w): w is string => !!w)
      : [];
  const empty = !!p && p.filas === 0;

  return (
    <Modal open onClose={onClose} dismissible={!generating} size="custom" className="max-w-2xl">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-card border-b px-6 py-4 flex justify-between items-start">
          <div>
            <p className="text-xs text-muted-foreground">Ingresos Brutos · SIRCUPA</p>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-medium">
                Tramo {tramo} de {monthName(periodo)}
              </h3>
              {state && (
                <Badge tone={SEGMENT_STATE[state].tone}>{SEGMENT_STATE[state].label}</Badge>
              )}
            </div>
            {p && (
              <p className="text-sm text-muted-foreground">
                Del {date(p.desde)} al {date(p.hasta)} · vence el {date(p.vencimiento)}
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-md" aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {preview.isLoading ? (
            <div className="text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Calculando el tramo…
            </div>
          ) : preview.isError ? (
            <p className="text-sm text-red-700">{userMessage(preview.error)}</p>
          ) : p ? (
            <>
              {empty ? (
                <p className="flex items-center gap-2 rounded-lg border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
                  <FileX size={16} className="shrink-0" />
                  {p.cerrado
                    ? "Sin retenciones en este tramo: no hay nada que presentar ni pagar."
                    : "Todavía no hay retenciones en este tramo."}
                </p>
              ) : (
                <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Total label="Total retenciones" value={money(p.totalRetenido)} strong />
                  <Total label="Base imponible" value={money(p.totalBase)} />
                  <Total label="Contribuyentes" value={n(p.contribuyentes)} />
                  <Total label="Movimientos" value={n(p.movimientos)} />
                </section>
              )}

              <section>
                {month.some((s) => s.filingId) && (
                  <div className="overflow-hidden rounded-md border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left">Desglose del mes</th>
                          <th className="px-3 py-2 text-right">Registros</th>
                          <th className="px-3 py-2 text-right">Base imponible</th>
                          <th className="px-3 py-2 text-right">Retenciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {[...month]
                          .sort((x, y) => x.tramo - y.tramo)
                          .map((s) => {
                            const t = s.tramo;
                            const generated = !!s.filingId;
                            return (
                              <tr key={t} className={t === tramo ? "bg-primary/5 font-medium" : ""}>
                                <td className="px-3 py-2">{tierLabel(t, s.desde, s.hasta)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {generated ? n(s.registros ?? 0) : "—"}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {generated ? money(s.totalBase ?? 0) : "—"}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {generated ? money(s.totalRetenido ?? 0) : "—"}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {warnings.length > 0 && (
                <ul className="space-y-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {warnings.map((w) => (
                    <li key={w} className="flex items-start gap-1.5">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}
                    </li>
                  ))}
                </ul>
              )}

              {!empty && <IibbReconciliation periodo={periodo} tramo={tramo} />}

              {!empty && (
                <ol className="space-y-5">
                  <Step num={1} title="Descargá el archivo" done={!!current}>
                    {canEdit ? (
                      <BtnPrimary onClick={() => void generateAndDownload()} disabled={generating}>
                        {generating ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <FileArchive size={14} />
                        )}
                        Descargar .zip para SIRCUPA
                      </BtnPrimary>
                    ) : current ? (
                      <BtnPrimary
                        onClick={() => void downloads.run(current, "zip")}
                        disabled={downloads.isBusy(current)}
                      >
                        <FileArchive size={14} /> Descargar .zip para SIRCUPA
                      </BtnPrimary>
                    ) : (
                      <p className="text-xs text-muted-foreground">Todavía no se generó.</p>
                    )}
                    {outdated && (
                      <p className="flex items-center gap-1 text-xs text-amber-700">
                        <RefreshCw size={12} /> Hubo cambios desde la última descarga: volvé a
                        descargarlo.
                      </p>
                    )}
                  </Step>

                  <Step
                    num={2}
                    title="Subilo a SIRCUPA y registrá la presentación y el pago"
                    done={!!current?.pagadoAt}
                  >
                    {current ? (
                      <FilingStatusControls
                        key={`${current.id}:${current.presentadoAt}:${current.pagadoAt}`}
                        r={current}
                        puedeEditar={canEdit}
                        onCambio={refresh}
                      />
                    ) : (
                      <p className="text-xs text-muted-foreground">Primero descargá el archivo.</p>
                    )}
                  </Step>
                </ol>
              )}

              {/* Lo secundario, a pedido */}
              {current && !empty && (
                <details className="rounded-md border px-4 py-2 text-sm">
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                    Más opciones
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <BtnOutline
                        onClick={() => void downloads.run(current, "csv")}
                        disabled={downloads.isBusy(current)}
                      >
                        <Download size={14} /> Detalle en Excel (CSV)
                      </BtnOutline>
                      <BtnOutline onClick={() => setDetailId(current.id)}>
                        Ver operaciones
                      </BtnOutline>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Operaciones del {date(p.desde)} al {date(p.hasta)} · {n(p.movimientos)}{" "}
                      movimiento(s) · versión v{current.version} del{" "}
                      {fmtCreacion(current.generadoAt)}
                    </p>
                    {versions.length > 1 && (
                      <ul className="divide-y rounded-md border text-xs">
                        {versions.map((v) => (
                          <li key={v.id} className="flex items-center justify-between px-3 py-2">
                            <span>
                              v{v.version} {v.vigente ? "(vigente)" : "(reemplazada)"} ·{" "}
                              {fmtCreacion(v.generadoAt)}
                            </span>
                            <button
                              type="button"
                              className="font-medium text-primary hover:underline"
                              onClick={() => setDetailId(v.id)}
                            >
                              Ver
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </details>
              )}
            </>
          ) : null}
        </div>
      </div>
      {detail && (
        <DetailReport
          r={detail}
          puedeEditar={canEdit}
          onClose={() => setDetailId(null)}
          onCambio={refresh}
        />
      )}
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
