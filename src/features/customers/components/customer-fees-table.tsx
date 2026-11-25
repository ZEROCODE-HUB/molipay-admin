import { DataTable } from "@/shared/ui/data-table";
import { ActionsDropdown } from "@/shared/ui/actions-dropdown";
import { StatusMessage } from "@/shared/ui/status-message";
import { Pagination } from "@/shared/ui/pagination";
import { PAGE_SIZES } from "@/features/customers/customer-fees.rules";
import { columns } from "./customer-fees-parts";
import { FilterField, SearchInput, filterControlCls } from "@/shared/ui/filter-bar";

import type { CustomerFeesPageVm } from "./use-customer-fees-page";

export function CustomerFeesTable({
  isLoading,
  isError,
  err,
  refetch,
  data,
  getActions,
  setPage,
  accountFilter,
  setAccountFilter,
  scope,
  setScope,
  filtersPanel,
  applyFilters,
  total,
  page,
  totalPages,
  pageSize,
  isFetching,
  setPageSize,
}: Pick<
  CustomerFeesPageVm,
  | "isLoading"
  | "isError"
  | "err"
  | "refetch"
  | "data"
  | "getActions"
  | "setPage"
  | "accountFilter"
  | "setAccountFilter"
  | "scope"
  | "setScope"
  | "filtersPanel"
  | "applyFilters"
  | "total"
  | "page"
  | "totalPages"
  | "pageSize"
  | "isFetching"
  | "setPageSize"
>) {
  return (
    <>
      {isError ? (
        <StatusMessage
          kind={err?.kind === "permission" ? "permission" : "error"}
          errorTitle="Ocurrió un error al cargar las comisiones"
          message={err?.message ?? "Error desconocido"}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <DataTable
            loading={isLoading}
            refreshing={isFetching && !isLoading}
            columns={columns}
            data={data}
            keyExtractor={(r) => r.rowKey ?? r.id}
            actions={(r) => <ActionsDropdown actions={getActions(r)} />}
            hidePagination
            showGlobalFilter={false}
            extraFilters={
              <>
                <SearchInput
                  value={accountFilter}
                  onChange={(v) => {
                    setAccountFilter(v);
                    setPage(0);
                  }}
                  placeholder="Legajo, CVU, email o CUIT"
                  className="max-w-md"
                />
                <FilterField label="Aplica a">
                  <select
                    value={scope}
                    onChange={(e) => {
                      setScope(e.target.value as typeof scope);
                      setPage(0);
                    }}
                    className={`${filterControlCls} min-w-[170px]`}
                  >
                    <option value="">Todas</option>
                    <option value="cvu">Un CVU</option>
                    <option value="cuenta">General (todos sus CVU)</option>
                  </select>
                </FilterField>
              </>
            }
            serverFilterState={filtersPanel}
            onServerFilterChange={applyFilters}
            serverResultCount={total}
            emptyMessage="No hay comisiones que coincidan con los filtros."
          />
          <Pagination
            page={page + 1}
            totalPages={totalPages}
            pageSize={pageSize}
            total={total}
            countLabel="comisión(es)"
            pageSizes={PAGE_SIZES}
            disabled={isFetching}
            onPageChange={(p) => setPage(p - 1)}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(0);
            }}
          />
        </>
      )}
    </>
  );
}
