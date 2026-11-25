import {
  LEVELS_MERCHANT,
  STATUSES_MERCHANT,
  type LevelMerchant,
  type StatusMerchant,
} from "@/infrastructure/supabase/legacy/types";
import {
  ClearFiltersButton,
  FilterBar,
  FilterField,
  SearchInput,
  filterControlCls,
} from "@/shared/ui/filter-bar";

import type { MerchantsPageVm } from "./use-merchants-page";

export function MerchantsFilters({
  searchInput,
  setSearchInput,
  setPage,
  statusFilter,
  setStatusFilter,
  levelFilter,
  setLevelFilter,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
}: Pick<
  MerchantsPageVm,
  | "searchInput"
  | "setSearchInput"
  | "setPage"
  | "statusFilter"
  | "setStatusFilter"
  | "levelFilter"
  | "setLevelFilter"
  | "dateFrom"
  | "setDateFrom"
  | "dateTo"
  | "setDateTo"
>) {
  const active = [searchInput, statusFilter, levelFilter, dateFrom, dateTo].filter(Boolean).length;
  return (
    <FilterBar>
      <SearchInput
        id="buscar"
        value={searchInput}
        onChange={(v) => {
          setSearchInput(v);
          setPage(0);
        }}
        placeholder="Email del usuario o legajo"
        className="max-w-md"
      />
      <FilterField label="Estado" htmlFor="f-estado">
        <select
          id="f-estado"
          className={filterControlCls}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as StatusMerchant | "");
            setPage(0);
          }}
        >
          <option value="">Todos</option>
          {STATUSES_MERCHANT.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      </FilterField>
      <FilterField label="Nivel" htmlFor="f-nivel">
        <select
          id="f-nivel"
          className={filterControlCls}
          value={levelFilter}
          onChange={(e) => {
            setLevelFilter(e.target.value as LevelMerchant | "");
            setPage(0);
          }}
        >
          <option value="">Todos</option>
          {LEVELS_MERCHANT.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </FilterField>
      <FilterField label="Alta">
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Alta desde"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(0);
            }}
            className={`${filterControlCls} w-[150px] px-2`}
          />
          <span className="text-xs text-muted-foreground">a</span>
          <input
            type="date"
            aria-label="Alta hasta"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(0);
            }}
            className={`${filterControlCls} w-[150px] px-2`}
          />
        </div>
      </FilterField>
      {active > 0 && (
        <ClearFiltersButton
          count={active}
          onClick={() => {
            setSearchInput("");
            setStatusFilter("");
            setLevelFilter("");
            setDateFrom("");
            setDateTo("");
            setPage(0);
          }}
        />
      )}
    </FilterBar>
  );
}
