import { StatusMessage } from "@/shared/ui/status-message";
import { TableSkeleton } from "@/shared/ui/table-skeleton";
import { isAppError } from "@/shared/lib/errors";

export function CustomerSection({
  titulo: title,
  loading,
  error,
  onRetry,
  vacio: empty,
  actions,
  vacioMensaje: emptyMessage = "Sin registros",
  children,
}: {
  titulo: string;
  loading: boolean;
  error: Error | null;
  onRetry?: () => void;
  vacio: boolean;
  /** Botones de la seccion: se muestran siempre, aun sin registros (p. ej. "Cargar"). */
  actions?: React.ReactNode;
  vacioMensaje?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-medium text-foreground">{title}</h2>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {loading ? (
        <TableSkeleton rows={4} label={`Cargando ${title.toLowerCase()}…`} />
      ) : error ? (
        <StatusMessage
          kind="error"
          message={isAppError(error) ? error.message : "Error al cargar los datos."}
          onRetry={onRetry}
        />
      ) : empty ? (
        <StatusMessage kind="empty" message={emptyMessage} />
      ) : (
        children
      )}
    </section>
  );
}
