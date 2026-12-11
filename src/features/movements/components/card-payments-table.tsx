import { useState } from "react";
import { toast } from "sonner";
import { listMovements } from "@/features/movements/movements.supabase";
import { useMovements } from "@/features/movements/movements.hooks";
import { statusBadge } from "@/features/movements/components/movement-detail";
import { PAGE_SIZES } from "@/features/movements/movement-lines-table.rules";
import { STATUSES_MOVEMENT, type Movement } from "@/infrastructure/supabase/legacy/types";
import { useDebouncedValue } from "@/shared/hooks/use-debounced-value";
import { downloadXlsx } from "@/shared/lib/download";
import { userMessage } from "@/shared/lib/errors";
import { formatDateTime, formatMoney } from "@/shared/lib/format";
import {
  DataTable,
  EMPTY_TABLE_FILTERS,
  type Column,
  type TableServerFilters,
} from "@/shared/ui/data-table";
import { Pagination } from "@/shared/ui/pagination";
import { StatusMessage } from "@/shared/ui/status-message";

/*
 * Pagos con tarjeta: una fila por cobro (transactions.tipo = 'tarjeta').
 * No sale del ledger (v_transaction_lines) porque el cobro no se asienta en la
 * cuenta del cliente: la plata le llega despues, en la acreditacion del lote.
 */

const EXPORT_LIMIT = 5000;

/** Limites del dia elegido en hora de Argentina. */
const dayStart = (d: string) => `${d}T00:00:00-03:00`;
const dayEnd = (d: string) => `${d}T23:59:59.999-03:00`;

const columns: Column<Movement>[] = [
  {
    key: "fecha",
    label: "Fecha",
    filterable: "date",
    minWidth: 160,
    render: (r) => <span className="font-mono tabular-nums">{formatDateTime(r.fecha)}</span>,
  },
  {
    key: "idTxn",
    label: "TXID",
    minWidth: 170,
    render: (r) => <span className="font-mono text-xs">{r.idTxn}</span>,
  },
  {
    key: "cliente",
    label: "Cliente",
    minWidth: 180,
    maxWidth: 260,
    render: (r) => r.cliente?.nombre ?? r.legajo,
  },
  {
    key: "comercio",
    label: "Comercio",
    minWidth: 160,
    maxWidth: 240,
    render: (r) => r.comercioNombre ?? "—",
  },
  { key: "bandera", label: "Bandera", minWidth: 110, render: (r) => r.bandera ?? "—" },
  {
    key: "monto",
    label: "Monto",
    minWidth: 120,
    render: (r) => (
      <span className="font-mono tabular-nums">{formatMoney(r.montoOperacion)}</span>
    ),
  },
  {
    key: "comision",
    label: "Comisión",
    minWidth: 110,
    render: (r) => <span className="font-mono tabular-nums">{formatMoney(r.comision)}</span>,
  },
  {
    key: "estado",
    label: "Estado",
    filterable: "enum",
    filterOptions: [...STATUSES_MOVEMENT],
    minWidth: 120,
    render: (r) => statusBadge(r.estadoCodigo ?? ""),
  },
];

export function CardPaymentsTable() {
  const [filters, setFilters] = useState<TableServerFilters>(EMPTY_TABLE_FILTERS);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[1] ?? 20);
  const search = useDebouncedValue(filters.global.trim(), 350);
  const range = filters.dates.fecha;

  const query = {
    tipo: "tarjeta",
    search: search || undefined,
    estadoCodigo: filters.enums.estado || undefined,
    fechaDesde: range?.from ? dayStart(range.from) : undefined,
    fechaHasta: range?.to ? dayEnd(range.to) : undefined,
    countMode: "exact" as const,
  };
  const q = useMovements({ ...query, page, pageSize });
  const totalPages = Math.max(1, Math.ceil((q.total || 0) / pageSize));

  const applyFilters = (f: TableServerFilters) => {
    setFilters(f);
    setPage(0);
  };

  // Exporta todo lo filtrado (no solo la pagina), con montos como numero.
  const exportExcel = async () => {
    try {
      const all = await listMovements({ ...query, page: 0, pageSize: EXPORT_LIMIT });
      downloadXlsx(
        `pagos-tarjeta-${new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })}.xlsx`,
        all.rows.map((r) => ({
          Fecha: formatDateTime(r.fecha),
          TXID: r.idTxn,
          Legajo: r.legajo,
          Cliente: r.cliente?.nombre ?? "",
          Comercio: r.comercioNombre ?? "",
          Bandera: r.bandera ?? "",
          Monto: r.montoOperacion,
          Comisión: r.comision,
          Estado: r.estadoNombre ?? r.estadoCodigo ?? "",
        })),
        { sheetName: "Pagos con tarjeta" },
      );
      if (all.total > EXPORT_LIMIT)
        toast.warning(`Se exportaron ${EXPORT_LIMIT} de ${all.total}: acotá las fechas.`);
      else toast.success("Excel descargado");
    } catch (e) {
      toast.error(userMessage(e, "No se pudo exportar"));
    }
  };

  if (q.isError) {
    return (
      <StatusMessage
        kind="error"
        errorTitle="Ocurrió un error al cargar los pagos con tarjeta"
        message={userMessage(q.error)}
        onRetry={() => q.refetch()}
      />
    );
  }

  return (
    <>
      <DataTable
        loading={q.isLoading}
        refreshing={q.isFetching && !q.isLoading}
        columns={columns}
        data={q.rows}
        keyExtractor={(r) => r.id}
        hidePagination
        serverFilterState={filters}
        onServerFilterChange={applyFilters}
        serverResultCount={q.total}
        downloadExcel={() => void exportExcel()}
        emptyMessage="No hay pagos con tarjeta que coincidan con los filtros."
      />
      <Pagination
        page={page + 1}
        totalPages={totalPages}
        pageSize={pageSize}
        total={q.total}
        countLabel="pago(s)"
        pageSizes={PAGE_SIZES}
        disabled={q.isFetching}
        onPageChange={(p) => setPage(p - 1)}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(0);
        }}
      />
    </>
  );
}
