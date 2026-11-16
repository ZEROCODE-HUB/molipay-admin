import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import {
  markFiled,
  markPaid,
  receiptUrl,
  uploadReceipt,
  type Filing,
} from "@/features/taxes/iibb-reports.supabase";
import { userMessage } from "@/shared/lib/errors";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Input, Label } from "@/shared/ui/form-controls";
import { fmtCreacion } from "@/features/taxes/tax-reports.rules";

/**
 * Presentado (con acuse: numero y archivo opcionales) y pagado de la version
 * vigente. El pago requiere la presentacion.
 */
export function FilingStatusControls({
  r,
  puedeEditar: canEdit,
  onCambio: onChange,
}: {
  r: Filing;
  puedeEditar: boolean;
  onCambio: () => void;
}) {
  const [acuse, setAcuse] = useState(r.acuseNumero ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [referencia, setReferencia] = useState(r.referenciaPago ?? "");
  const [saving, setSaving] = useState(false);
  const editable = canEdit && r.vigente;

  const run = async (fn: () => Promise<void>, ok: string) => {
    setSaving(true);
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const fileWithReceipt = async () => {
    const path = file ? await uploadReceipt(r, file) : undefined;
    await markFiled(r.id, true, { numero: acuse, path });
  };

  const openReceipt = async () => {
    try {
      window.open(await receiptUrl(r.acusePath as string), "_blank", "noopener");
    } catch (e) {
      toast.error(userMessage(e));
    }
  };

  if (r.archivo === "Sin archivo") {
    return (
      <p className="text-xs text-muted-foreground border rounded px-3 py-2">
        El tramo no tuvo retenciones: no hay archivo para presentar ni pago.
      </p>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <Label>Presentación</Label>
        {r.presentadoAt ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="success">Presentado</Badge>
              <span className="text-muted-foreground">{fmtCreacion(r.presentadoAt)}</span>
              {r.acuseNumero && <span className="font-mono">Acuse {r.acuseNumero}</span>}
              {r.acusePath && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  onClick={() => void openReceipt()}
                >
                  Ver acuse <ExternalLink size={12} />
                </button>
              )}
            </div>
            {editable && !r.pagadoAt && (
              <BtnOutline
                disabled={saving}
                onClick={() => run(() => markFiled(r.id, false), "Presentación desmarcada")}
              >
                Desmarcar presentado
              </BtnOutline>
            )}
          </>
        ) : editable ? (
          <div className="space-y-2">
            <Input
              value={acuse}
              onChange={(e) => setAcuse(e.target.value)}
              placeholder="N° de acuse de SIRCUPA (opcional)"
              disabled={saving}
            />
            <input
              type="file"
              accept="application/pdf,image/*,text/plain"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={saving}
              className="block w-full text-xs file:mr-2 file:rounded file:border file:bg-muted file:px-2 file:py-1 file:text-xs"
            />
            <BtnPrimary
              disabled={saving}
              onClick={() => run(fileWithReceipt, "Marcado como presentado")}
            >
              Marcar como presentado
            </BtnPrimary>
          </div>
        ) : (
          <Badge tone="neutral">Sin presentar</Badge>
        )}
      </div>

      <div className="space-y-2">
        <Label>Pago al fisco</Label>
        {r.pagadoAt ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="success">Pagado</Badge>
              <span className="text-muted-foreground">
                {fmtCreacion(r.pagadoAt)}
                {r.referenciaPago ? ` · ref. ${r.referenciaPago}` : ""}
              </span>
            </div>
            {editable && (
              <BtnOutline
                disabled={saving}
                onClick={() => run(() => markPaid(r.id, false), "Pago desmarcado")}
              >
                Desmarcar pago
              </BtnOutline>
            )}
          </>
        ) : editable ? (
          <div className="space-y-2">
            <Input
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="Referencia de la transferencia (opcional)"
              disabled={!r.presentadoAt || saving}
            />
            <BtnPrimary
              disabled={!r.presentadoAt || saving}
              title={!r.presentadoAt ? "Primero marcalo como presentado" : undefined}
              onClick={() => run(() => markPaid(r.id, true, referencia), "Pago registrado")}
            >
              Registrar pago
            </BtnPrimary>
          </div>
        ) : (
          <Badge tone="neutral">Sin pagar</Badge>
        )}
      </div>
    </div>
  );
}
