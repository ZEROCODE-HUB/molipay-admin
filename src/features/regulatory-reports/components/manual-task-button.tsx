import { useState } from "react";
import { toast } from "sonner";
import { Play } from "lucide-react";
import { BtnOutline } from "@/shared/ui/button";
import { callRpc } from "@/infrastructure/supabase/rpc";
import { userMessage } from "@/shared/lib/errors";

export type ReportTask = "diaria" | "mensual" | "fondos";

type LogRow = {
  tarea: string;
  referencia: string | null;
  resultado: string;
  detalle: string | null;
};

const WHAT: Record<ReportTask, string> = {
  diaria: "Genera los tramos ya cerrados de Ingresos Brutos y Débitos y Créditos que falten.",
  mensual: "Cierra las comisiones del mes anterior y genera los borradores BCRA que falten.",
  fondos: "Guarda la foto del día de Total de Fondos y marca alerta si no cuadra.",
};

/**
 * Tarea de cierre que en el futuro corre sola (pg_cron, pendiente: el plan
 * actual de Supabase no lo trae). Mientras tanto se ejecuta con este boton.
 */
export function ManualTaskButton({
  task,
  label,
  onDone,
}: {
  task: ReportTask;
  label: string;
  onDone?: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const log = await callRpc<LogRow[]>(
        "reportes_ejecutar_tarea",
        { p_tarea: task },
        { context: { feature: "regulatory-reports", operation: `task:${task}` } },
      );
      const rows = log ?? [];
      const errors = rows.filter((r) => r.resultado === "error");
      const ok = rows.filter((r) => r.resultado === "ok");
      if (errors.length > 0) {
        toast.error(
          errors.map((r) => `${r.tarea} ${r.referencia ?? ""}: ${r.detalle ?? ""}`).join("\n"),
        );
      } else if (ok.length > 0) {
        toast.success(
          ok.map((r) => `${r.tarea} ${r.referencia ?? ""}: ${r.detalle ?? ""}`).join("\n"),
        );
      } else {
        toast.message("No había nada pendiente");
      }
      onDone?.();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BtnOutline
      type="button"
      className="h-9 text-sm"
      disabled={busy}
      onClick={() => void run()}
      title={`${WHAT[task]} Automático: pendiente (por ahora manual).`}
    >
      <Play size={14} /> {busy ? "Ejecutando…" : label}
    </BtnOutline>
  );
}
