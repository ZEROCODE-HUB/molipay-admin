import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { FormDialog } from "@/shared/ui/form-dialog";
import { Input, Label } from "@/shared/ui/form-controls";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import {
  generateAfip,
  markAfipFiled,
  previewAfip,
  type AfipFiling,
  type AfipForm,
  type AfipPreview,
} from "@/features/regulatory-reports/afip.supabase";

const TOTAL_LABEL: Record<string, string> = {
  registros: "Registros del archivo",
  vendedores: "Vendedores / prestadores",
  monto_operaciones: "Monto de las operaciones",
  comisiones: "Comisiones cobradas",
  titulares: "Titulares informados",
  cuentas: "Cuentas (CVU)",
  ingresos: "Ingresos del mes",
  egresos: "Egresos del mes",
  saldos: "Saldos a fin de mes",
  detalles_transferencias: "Detalles de transferencias (reg. 06)",
  umbral_movimientos: "Umbral de movimientos usado",
  umbral_saldo: "Umbral de saldo usado",
};
const MONEY = new Set([
  "monto_operaciones",
  "comisiones",
  "ingresos",
  "egresos",
  "saldos",
  "umbral_movimientos",
  "umbral_saldo",
]);

/** Vista previa con totales reales; desde aca se genera (o rectifica) el archivo. */
export function AfipPreviewModal({
  form,
  period,
  filing,
  onClose,
  onDone,
}: {
  form: AfipForm;
  period: string;
  filing: AfipFiling | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [data, setData] = useState<AfipPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const rectificativa = filing?.estado === "presentada";

  useEffect(() => {
    previewAfip(form, period)
      .then(setData)
      .catch((e) => setError(userMessage(e)));
  }, [form, period]);

  const generate = async () => {
    if (rectificativa && !reason.trim()) {
      toast.error("Indicá el motivo de la rectificativa");
      return;
    }
    setBusy(true);
    try {
      await generateAfip(form, period, reason);
      toast.success(rectificativa ? "Rectificativa generada" : "Archivo generado");
      onDone();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cols = data?.filas[0] ? Object.keys(data.filas[0]) : [];
  const title = `F.${form} · ${period.slice(5, 7)}/${period.slice(0, 4)}`;

  return (
    <Modal open onClose={onClose} size="2xl">
      <ModalHeader
        title={`Vista previa ${title}`}
        description={
          rectificativa
            ? `Ya presentado (secuencia ${String(filing?.secuencia ?? 0).padStart(2, "0")}): se genera una rectificativa.`
            : "Totales calculados con los datos reales del mes. Revisalos antes de generar el archivo."
        }
        onClose={onClose}
      />
      <ModalBody className="space-y-4">
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {!data && !error ? <p className="text-sm text-muted-foreground">Calculando…</p> : null}
        {data ? (
          <>
            <dl className="grid sm:grid-cols-2 gap-x-6 rounded-md border border-border divide-y sm:divide-y-0 text-sm">
              {Object.entries(data.totales).map(([k, v]) => (
                <div key={k} className="flex justify-between px-3 py-1.5 border-b border-border">
                  <dt className="text-muted-foreground">{TOTAL_LABEL[k] ?? k}</dt>
                  <dd className="font-mono tabular-nums">
                    {MONEY.has(k) ? formatMoney(Number(v)) : Number(v).toLocaleString("es-AR")}
                  </dd>
                </div>
              ))}
            </dl>
            {data.totales.registros === 1 ? (
              <p className="text-sm text-amber-700">
                Sin movimientos a informar: el archivo lleva solo la cabecera (presentación SIN
                MOVIMIENTOS).
              </p>
            ) : null}
            {cols.length > 0 ? (
              <div className="overflow-auto max-h-72 rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 sticky top-0">
                    <tr>
                      {cols.map((c) => (
                        <th key={c} className="text-left px-2 py-1.5 font-medium whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.filas.map((row, i) => (
                      <tr key={i} className="border-t border-border">
                        {cols.map((c) => (
                          <td key={c} className="px-2 py-1 whitespace-nowrap tabular-nums">
                            {String(row[c] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {data.totalFilas > data.filas.length ? (
              <p className="text-xs text-muted-foreground">
                Se muestran {data.filas.length} de {data.totalFilas} filas; el Excel de control trae
                todas.
              </p>
            ) : null}
            {rectificativa ? (
              <div>
                <Label htmlFor="afip-motivo">Motivo de la rectificativa</Label>
                <Input
                  id="afip-motivo"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ej.: se corrigió el saldo de una cuenta"
                />
              </div>
            ) : null}
          </>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <BtnOutline className="h-9 text-sm px-3" onClick={onClose}>
          Cerrar
        </BtnOutline>
        <BtnPrimary
          className="h-9 text-sm px-3"
          disabled={!data || busy}
          onClick={() => void generate()}
        >
          {busy ? "Generando…" : rectificativa ? "Generar rectificativa" : "Generar archivo"}
        </BtnPrimary>
      </ModalFooter>
    </Modal>
  );
}

/** Marca la presentacion con el acuse de ARCA y congela el periodo. */
export function AfipFiledDialog({
  filing,
  onClose,
  onDone,
}: {
  filing: AfipFiling;
  onClose: () => void;
  onDone: () => void;
}) {
  const [receipt, setReceipt] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!receipt.trim()) {
      toast.error("Indicá el número de transacción o acuse de ARCA");
      return;
    }
    setBusy(true);
    try {
      await markAfipFiled(filing.id, receipt, notes);
      toast.success("Presentación marcada como presentada: el período quedó congelado");
      onDone();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormDialog
      open
      onClose={() => (busy ? null : onClose())}
      title="Marcar como presentado"
      description={`${filing.nombre}. Después solo se puede corregir con una rectificativa.`}
      onSubmit={() => void submit()}
      submitLabel={busy ? "Guardando…" : "Marcar como presentado"}
      isSubmitting={busy}
    >
      <div>
        <Label htmlFor="afip-acuse">Número de transacción / acuse de recibo de ARCA</Label>
        <Input
          id="afip-acuse"
          value={receipt}
          onChange={(e) => setReceipt(e.target.value)}
          placeholder="Ej.: 123456789"
        />
      </div>
      <div>
        <Label htmlFor="afip-notas">Notas (opcional)</Label>
        <Input
          id="afip-notas"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej.: presentado por Clave Fiscal el 05/01"
        />
      </div>
    </FormDialog>
  );
}
