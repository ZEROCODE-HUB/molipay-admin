import { Modal } from "@/shared/ui/modal";
import { useState } from "react";
import { toast } from "sonner";
import { Input, Label } from "@/shared/ui/form-controls";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { useQuery } from "@tanstack/react-query";
import { configFor, monthEnCurso, selectCls, tiersFor } from "@/features/taxes/tax-reports.rules";
import { QK_SEGMENT_CONFIGS, listSegmentConfigs } from "@/features/taxes/iibb-reports.supabase";

/** Elegir periodo y tramo: abre el panel del tramo (vista previa, ZIP y presentacion). */
export function GenerateReportDialog({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (periodo: string, tramo: number) => void;
}) {
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const day = Number(today.slice(8, 10));
  const [period, setPeriod] = useState(monthEnCurso());
  const configs = useQuery({ queryKey: QK_SEGMENT_CONFIGS, queryFn: listSegmentConfigs });
  const ends = configFor(configs.data, period)?.ends;
  const tiers = tiersFor(ends);
  // Tramo de hoy segun la configuracion del periodo.
  const todayTier =
    (ends ?? [10, 20]).findIndex((e) => day <= e) + 1 || (ends ?? [10, 20]).length + 1;
  const [picked, setTier] = useState<number | null>(null);
  const tier = Math.min(picked ?? todayTier, tiers.length);

  const pick = () => {
    if (!/^\d{4}-\d{2}$/.test(period)) return toast.error("Elegí un período válido.");
    onPick(period, tier);
  };

  return (
    <Modal open onClose={onClose} size="custom" className="max-w-md">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b px-6 py-4">
          <h3 className="font-display text-lg font-medium">Generar reporte</h3>
          <p className="text-sm text-muted-foreground">
            Elegí el tramo: vas a ver qué se informa antes de generar y descargar el .zip.
          </p>
        </div>
        <div className="p-6 grid grid-cols-2 gap-4">
          <div>
            <Label>Período</Label>
            <Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </div>
          <div>
            <Label>Tramo</Label>
            <select
              className={`w-full ${selectCls}`}
              value={tier}
              onChange={(e) => setTier(Number(e.target.value) as number)}
            >
              {tiers.map((t) => (
                <option key={t.n} value={t.n}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="border-t px-6 py-3 flex justify-end gap-2">
          <BtnOutline onClick={onClose}>Cancelar</BtnOutline>
          <BtnPrimary onClick={pick}>Continuar</BtnPrimary>
        </div>
      </div>
    </Modal>
  );
}
