import type { ReactNode } from "react";

/** Id del lugar del encabezado donde los listados (DataTable) ubican sus botones de exportar. */
export const PAGE_HEADER_ACTIONS_ID = "page-header-actions";

/**
 * Encabezado de pagina: titulo y descripcion a la izquierda; acciones (agregar,
 * exportar…) a la derecha, en la misma fila y siempre por encima de los filtros.
 */
export function PageHeader({
  title,
  description,
  action,
  large,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Titulo mas grande, para pantallas que lo piden (p. ej. Ingresos Brutos). */
  large?: boolean;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1
          className={`font-display font-medium tracking-tight text-foreground ${
            large ? "text-2xl md:text-3xl" : "text-xl md:text-2xl"
          }`}
        >
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        <div id={PAGE_HEADER_ACTIONS_ID} className="contents" />
        {action}
      </div>
    </div>
  );
}
