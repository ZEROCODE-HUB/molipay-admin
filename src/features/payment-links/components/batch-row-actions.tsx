import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  FileUp,
  Gavel,
  Receipt as ReceiptIcon,
} from "lucide-react";
import { type BatchCredit } from "@/infrastructure/supabase/legacy/types";
import {
  esContracargoDefinitivo,
  sinNadaQueAcreditar,
  statusMostrado,
} from "@/features/payment-links/batches.rules";
import { type ActionItem } from "@/shared/ui/actions-dropdown";

export type BatchRowHandlers = {
  canManage: boolean;
  onDetail: (batch: BatchCredit) => void;
  onUploadCsv: (batch: BatchCredit) => void;
  onCredit: (batch: BatchCredit) => void;
  onReconcile: (batch: BatchCredit) => void;
  onChargeback: () => void;
};

export function batchRowActions(r: BatchCredit, h: BatchRowHandlers): ActionItem[] {
  const base: ActionItem[] = [
    {
      label: r.estado === "Acreditado" ? "Ver liquidacion" : "Ver detalle",
      icon: Eye,
      onClick: () => h.onDetail(r),
    },
  ];
  if (r.estado === "Programado") {
    base.push({
      label: "Subir CSV",
      icon: FileUp,
      disabled: !h.canManage,
      onClick: () => h.onUploadCsv(r),
    });
  }
  if (r.estado === "Pendiente" && !r.legacy && !sinNadaQueAcreditar(r)) {
    base.push({
      label: "Acreditar",
      icon: ArrowUpRight,
      disabled: !h.canManage || !r.elegible,
      onClick: () => {
        if (!h.canManage || !r.elegible) return;
        h.onCredit(r);
      },
    });
  }
  if (statusMostrado(r) !== "Acreditado" && (esContracargoDefinitivo(r) || r.contracargos > 0)) {
    base.push({
      label: "Ver contracargo",
      icon: Gavel,
      onClick: h.onChargeback,
    });
  }
  return base;
}

/** Boton principal segun estado: Subir CSV, Acreditar o Ver liquidacion. Al acreditar, la base concilia el lote. */
export function BatchRowButton({ r, h }: { r: BatchCredit; h: BatchRowHandlers }) {
  if (!h.canManage) return null;
  if (r.estado === "Programado") {
    return (
      <button
        onClick={() => h.onUploadCsv(r)}
        className="h-8 px-3 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 inline-flex items-center gap-1"
      >
        <FileUp size={13} /> Subir CSV
      </button>
    );
  }
  if (sinNadaQueAcreditar(r)) {
    return (
      <span
        title={
          esContracargoDefinitivo(r)
            ? "Payway ya debitó este contracargo: no se acredita, se descuenta al comercio"
            : "El contracargo definitivo se lleva todo el neto del lote: no queda nada que acreditar"
        }
        className="h-8 px-3 rounded-md text-xs font-medium border border-red-200 bg-red-50 text-red-700 inline-flex items-center gap-1"
      >
        <Gavel size={13} /> Contracargo definitivo
      </span>
    );
  }
  if (r.estado === "Pendiente" && !r.legacy) {
    return (
      <button
        onClick={() => h.onCredit(r)}
        disabled={!r.elegible}
        title={r.elegible ? undefined : (r.motivoNoElegible ?? undefined)}
        className="h-8 px-3 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1 disabled:opacity-50"
      >
        <CheckCircle2 size={13} /> Acreditar
      </button>
    );
  }
  if (r.estado === "Acreditado") {
    return (
      <button
        onClick={() => h.onDetail(r)}
        className="h-8 px-3 rounded-md text-xs font-medium bg-card border text-foreground hover:bg-muted inline-flex items-center gap-1"
      >
        <ReceiptIcon size={13} /> Ver liquidación
      </button>
    );
  }
  return null;
}
