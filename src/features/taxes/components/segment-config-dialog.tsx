import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/form-controls";
import { ErrorNotice } from "@/shared/ui/error-notice";
import { LoadingLines } from "@/shared/ui/table-skeleton";
import { Badge } from "@/shared/ui/badge";
import { userMessage } from "@/shared/lib/errors";
import {
  QK_FILINGS,
  QK_SEGMENTS,
  QK_SEGMENT_CONFIGS,
  listSegmentConfigs,
  saveSegmentConfig,
} from "@/features/taxes/iibb-reports.supabase";
import {
  DEFAULT_ENDS,
  configFor,
  monthEnCurso,
  periodLabel,
  tiersFor,
} from "@/features/taxes/tax-reports.rules";

/** "1-10 · 11-20 · 21-fin" */
const rangesText = (ends: number[]) =>
  tiersFor(ends)
    .map((t) => t.range)
    .join(" · ");

/** Validacion local (la regla final la aplica la base al guardar). */
function validate(ends: number[], due: number): string | null {
  if (ends.length > 8) return "Se permiten hasta 9 tramos.";
  for (let i = 0; i < ends.length; i++) {
    if (!Number.isInteger(ends[i]) || ends[i] < 1 || ends[i] > 27)
      return "Cada día de fin tiene que estar entre 1 y 27, para que el tramo exista en todos los meses.";
    if (i > 0 && ends[i] <= ends[i - 1]) return "Los días de fin tienen que ir en orden creciente.";
  }
  if (!Number.isInteger(due) || due < 0 || due > 30)
    return "Los días hábiles de vencimiento van de 0 a 30.";
  return null;
}

/**
 * Tramos de IIBB parametrizables: cada configuracion rige desde un periodo.
 * Los reportes ya generados conservan sus fechas; por eso solo se puede fijar
 * una vigencia en meses sin reportes.
 */
export function SegmentConfigDialog({
  canEdit,
  onClose,
}: {
  canEdit: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: QK_SEGMENT_CONFIGS, queryFn: listSegmentConfigs });
  const current = configFor(q.data, monthEnCurso());

  const nextMonth = useMemo(() => {
    const [y, m] = monthEnCurso().split("-").map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }, []);

  const [validFrom, setValidFrom] = useState(nextMonth);
  const [ends, setEnds] = useState<number[]>(current?.ends ?? DEFAULT_ENDS);
  const [due, setDue] = useState<number>(current?.dueBusinessDays ?? 3);
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  // Al llegar la configuracion vigente, el formulario arranca con sus valores.
  if (!touched && current) {
    setEnds(current.ends);
    setDue(current.dueBusinessDays);
    setTouched(true);
  }

  const error = validate(ends, due);

  const save = useMutation({
    mutationFn: () => saveSegmentConfig({ validFrom, ends, dueBusinessDays: due, note }),
    onSuccess: () => {
      toast.success(`Tramos guardados: rigen desde ${periodLabel(validFrom)}`);
      void qc.invalidateQueries({ queryKey: QK_SEGMENT_CONFIGS });
      void qc.invalidateQueries({ queryKey: QK_SEGMENTS });
      void qc.invalidateQueries({ queryKey: QK_FILINGS });
      onClose();
    },
    onError: (e) => toast.error(userMessage(e)),
  });

  const setEnd = (i: number, v: string) => {
    setTouched(true);
    setEnds((prev) => prev.map((x, j) => (j === i ? Number(v) : x)));
  };

  return (
    <Modal open onClose={onClose} size="lg">
      <ModalHeader
        title="Tramos de presentación"
        description="Cómo se divide cada mes y cuándo vence cada tramo"
        onClose={onClose}
      />
      <ModalBody>
        {q.isLoading ? (
          <LoadingLines label="Cargando configuración…" />
        ) : q.isError ? (
          <ErrorNotice>{userMessage(q.error)}</ErrorNotice>
        ) : (
          <div className="space-y-6">
            {current && (
              <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                <div className="text-xs text-muted-foreground">Vigente este mes</div>
                <div className="mt-1 font-mono text-sm tabular-nums text-foreground">
                  {rangesText(current.ends)}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Vence {current.dueBusinessDays} día{current.dueBusinessDays === 1 ? "" : "s"}{" "}
                  hábil{current.dueBusinessDays === 1 ? "" : "es"} después del cierre de cada tramo
                </div>
              </div>
            )}

            {canEdit ? (
              <section className="space-y-4">
                <h4 className="font-display text-sm font-medium text-foreground">
                  Nueva configuración
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="seg-from">Rige desde</Label>
                    <Input
                      id="seg-from"
                      type="month"
                      min={monthEnCurso()}
                      value={validFrom}
                      onChange={(e) => setValidFrom(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Solo meses sin reportes generados
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="seg-due">Vencimiento (días hábiles tras el cierre)</Label>
                    <Input
                      id="seg-due"
                      type="number"
                      min={0}
                      max={30}
                      value={due}
                      onChange={(e) => {
                        setTouched(true);
                        setDue(Number(e.target.value));
                      }}
                    />
                  </div>
                </div>

                <div>
                  <Label>Tramos del mes</Label>
                  <div className="space-y-2">
                    {tiersFor(ends).map((t, i) => {
                      const last = i === ends.length;
                      const from = i === 0 ? 1 : ends[i - 1] + 1;
                      return (
                        <div
                          key={t.n}
                          className="flex items-center gap-3 rounded-md border border-border px-3 py-2"
                        >
                          <span className="w-16 text-sm font-medium text-foreground">
                            Tramo {t.n}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            del día{" "}
                            <span className="font-mono tabular-nums text-foreground">{from}</span>{" "}
                            al
                          </span>
                          {last ? (
                            <span className="text-sm font-medium text-foreground">fin de mes</span>
                          ) : (
                            <input
                              type="number"
                              min={from}
                              max={27}
                              aria-label={`Día de fin del tramo ${t.n}`}
                              value={ends[i]}
                              onChange={(e) => setEnd(i, e.target.value)}
                              className="h-8 w-20 rounded-md border border-input bg-background px-2 font-mono text-sm tabular-nums outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
                            />
                          )}
                          {!last && ends.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setTouched(true);
                                setEnds((prev) => prev.filter((_, j) => j !== i));
                              }}
                              className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              aria-label={`Quitar tramo ${t.n}`}
                              title="Unir con el siguiente"
                            >
                              <Minus size={14} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={ends.length >= 8 || (ends.at(-1) ?? 0) >= 27}
                    onClick={() => {
                      setTouched(true);
                      setEnds((prev) => [...prev, Math.min((prev.at(-1) ?? 0) + 5, 27)]);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    <Plus size={12} /> Agregar tramo
                  </button>
                </div>

                <div>
                  <Label htmlFor="seg-note">Motivo (opcional)</Label>
                  <Input
                    id="seg-note"
                    placeholder="Resolución o norma que lo dispone"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <div className="rounded-lg border border-border px-4 py-3 text-sm">
                  <span className="text-muted-foreground">Desde {periodLabel(validFrom)}: </span>
                  <span className="font-mono tabular-nums text-foreground">{rangesText(ends)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · vence a {due} día{due === 1 ? "" : "s"} hábil{due === 1 ? "" : "es"}
                  </span>
                </div>
                {error && <ErrorNotice>{error}</ErrorNotice>}
              </section>
            ) : (
              <p className="text-sm text-muted-foreground">
                Solo un administrador puede cambiar los tramos.
              </p>
            )}

            {(q.data?.length ?? 0) > 0 && (
              <section>
                <h4 className="mb-2 font-display text-sm font-medium text-foreground">Historial</h4>
                <ul className="divide-y rounded-lg border border-border">
                  {q.data!.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
                    >
                      <span className="w-32 shrink-0 text-foreground">
                        {c.validFrom === "2000-01"
                          ? "Inicial"
                          : `Desde ${periodLabel(c.validFrom)}`}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-foreground">
                        {rangesText(c.ends)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        vence a {c.dueBusinessDays} días hábiles
                      </span>
                      {c === current && <Badge tone="success">Vigente</Badge>}
                      {c.note && (
                        <span className="w-full text-xs text-muted-foreground">{c.note}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </ModalBody>
      <ModalFooter className="justify-end">
        <BtnOutline onClick={onClose}>{canEdit ? "Cancelar" : "Cerrar"}</BtnOutline>
        {canEdit && (
          <BtnPrimary
            disabled={!!error || save.isPending || q.isLoading}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "Guardando…" : "Guardar tramos"}
          </BtnPrimary>
        )}
      </ModalFooter>
    </Modal>
  );
}
