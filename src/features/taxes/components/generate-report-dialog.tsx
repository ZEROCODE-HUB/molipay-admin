import { Modal } from "@/shared/ui/modal";
import { useState } from "react";
import { toast } from "sonner";
import { Input, Label } from "@/shared/ui/form-controls";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { TIERS, monthEnCurso, selectCls } from "@/features/taxes/tax-reports.rules";

/** Elegir periodo y tramo: abre el panel del tramo (vista previa, ZIP y presentacion). */
export function GenerateReportDialog({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (periodo: string, tramo: 1 | 2 | 3) => void;
}) {
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const day = Number(today.slice(8, 10));
  const [period, setPeriod] = useState(monthEnCurso());
  const [tier, setTier] = useState<1 | 2 | 3>(day <= 10 ? 1 : day <= 20 ? 2 : 3);

  const pick = () => {
    if (!/^\d{4}-\d{2}$/.test(period)) return toast.error("Elegí un período válido.");
    onPick(period, tier);
  };

  return (
    <Modal open onClose={onClose} size="custom" className="max-w-md">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b px-6 py-4">
          <h3 className="font-display text-lg font-semibold">Generar reporte</h3>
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
              onChange={(e) => setTier(Number(e.target.value) as 1 | 2 | 3)}
            >
              {TIERS.map((t) => (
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
