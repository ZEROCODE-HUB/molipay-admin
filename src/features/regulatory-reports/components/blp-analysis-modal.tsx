import { Modal } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { formatIsoDate, formatMoney } from "@/shared/lib/format";
import { type BlpFile } from "@/features/regulatory-reports/reports.types";
import { downloadBlpDetail } from "./reports-parts";

/** Totales del archivo antes de descargar: bruto → costos → neto a comercios. */
export function BlpAnalysisModal({
  archivo: file,
  onClose,
}: {
  archivo: BlpFile;
  onClose: () => void;
}) {
  const lines: [string, number][] = [
    ["Total bruto", file.bruto],
    ["Costo de servicio Payway", -file.costoServicio],
    ["Impuestos Payway", -file.impuestos],
    ["Neto Payway", file.neto],
    ["Comisión MoliPay", -file.comisionMolipay],
    ["Comisión cierre de lote", -file.comisionCierre],
    ["Neto a comercios", file.netoFinal],
  ];
  return (
    <Modal open onClose={onClose} size="custom" className="max-w-md">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="p-6 space-y-4">
          <h3 className="font-display font-medium text-lg">Analizar conciliación</h3>
          <div className="text-sm text-muted-foreground space-y-1">
            <div>
              <span className="text-foreground font-medium">Archivo:</span>{" "}
              <span className="font-mono">{file.archivo}</span>
            </div>
            <div>
              <span className="text-foreground font-medium">Fecha:</span>{" "}
              <span className="font-mono">{file.fecha}</span>
              {file.desde ? (
                <span>
                  {" "}
                  · liquida del {formatIsoDate(file.desde)} al {formatIsoDate(file.hasta)}
                </span>
              ) : null}
            </div>
            <div>
              <span className="text-foreground font-medium">Estado:</span> {file.estado} ·{" "}
              {file.renglones} renglones
            </div>
          </div>
          <dl className="rounded-md border border-border divide-y divide-border text-sm">
            {lines.map(([label, value]) => (
              <div key={label} className="flex justify-between px-3 py-1.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-mono tabular-nums">{formatMoney(value)}</dd>
              </div>
            ))}
          </dl>
          {file.excepciones > 0 && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 text-sm px-3 py-2">
              {file.excepciones} renglones en excepción: se resuelven en Link de Pago → Excepciones.
            </div>
          )}
          <div className="flex justify-end gap-2">
            <BtnOutline className="h-9 text-sm px-3" onClick={onClose}>
              Cerrar
            </BtnOutline>
            <BtnPrimary className="h-9 text-sm px-3" onClick={() => void downloadBlpDetail(file)}>
              Descargar detalle
            </BtnPrimary>
          </div>
        </div>
      </div>
    </Modal>
  );
}
