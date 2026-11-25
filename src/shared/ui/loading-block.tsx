import { TableSkeleton } from "./table-skeleton";

/** Bloque de carga de una seccion o tabla: skeleton con la forma de un listado. */
export function LoadingBlock({ label, rows = 6 }: { label: string; rows?: number }) {
  return <TableSkeleton label={label} rows={rows} />;
}
