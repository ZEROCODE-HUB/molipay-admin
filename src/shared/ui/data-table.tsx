import { useState, useMemo, useRef, useEffect, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronUp, ChevronDown, ChevronsUpDown, Download } from "lucide-react";
import { BtnOutline } from "@/shared/ui/button";
import { HeaderHint } from "./header-hint";
import { Pagination } from "./pagination";
import {
  ClearFiltersButton,
  FilterBar,
  FilterField,
  SearchInput,
  filterControlCls,
} from "./filter-bar";
import { SkeletonRows } from "./table-skeleton";
import { PAGE_HEADER_ACTIONS_ID } from "./page-header";

export type FilterType = "text" | "date" | "enum";

export type Column<T> = {
  key: string;
  label: string;
  sortable?: boolean;
  filterable?: boolean | FilterType;
  filterOptions?: string[];
  hint?: string;
  /** Ancho mínimo en píxeles (ej. 120). Si no se define, se calcula según el label. */
  minWidth?: number;
  /** Ancho máximo en píxeles (ej. 300). Si el contenido es más largo, se trunca con ellipsis. */
  maxWidth?: number;
  /** Texto para tooltip al truncar. Si no se define, usa el contenido renderizado. */
  tooltip?: (row: T) => string;
  render: (row: T) => ReactNode;
};

/** Estado de los filtros de la card. En modo client-side lo maneja el componente;
 *  en modo server-side (onServerFilterChange) lo maneja el padre y cada cambio
 *  dispara una re-consulta contra toda la base (no solo la página actual). */
export type TableServerFilters = {
  global: string;
  enums: Record<string, string>;
  dates: Record<string, { from: string; to: string }>;
};

export const EMPTY_TABLE_FILTERS: TableServerFilters = { global: "", enums: {}, dates: {} };

type DataTableProps<T> = {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string | number;
  actions?: (row: T) => ReactNode;
  /** Primera carga: muestra filas skeleton dentro de la tabla. */
  loading?: boolean;
  /** Recarga con datos previos en pantalla (buscar, filtrar, paginar): solo atenua la tabla. */
  refreshing?: boolean;
  emptyMessage?: string;
  pageSize?: number;
  selection?: {
    selected: Set<string | number>;
    onToggle: (id: string | number) => void;
    onToggleAll: () => void;
  };
  onDownloadCSV?: (rows: T[]) => void;
  downloadExcel?: (rows: T[]) => void;
  showEnumAllOption?: boolean;
  showDownloadButton?: boolean;
  dateFilterColumns?: string[];
  initialQuery?: string;
  showGlobalFilter?: boolean;
  extraFilters?: ReactNode;
  hidePagination?: boolean;
  /**
   * Filtros server-side controlados: el padre posee el estado (serverFilterState),
   * recibe cada cambio (onServerFilterChange) y debe re-consultar toda la base
   * + resetear la paginación. Desactiva el filtrado client-side y muestra
   * serverResultCount en "N resultados".
   */
  serverFilterState?: TableServerFilters;
  onServerFilterChange?: (filters: TableServerFilters) => void;
  serverResultCount?: number;
};

const PAGE_SIZES = [10, 20, 50];

function parseDateCell(text: string): Date | null {
  const dmy = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return new Date(+dmy[3], +dmy[2] - 1, +dmy[1]);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  return null;
}

function isTextFilterable<T>(col: Column<T>): boolean {
  return col.filterable === true || col.filterable === "text";
}

function isBoolOrText(val: Column<unknown>["filterable"]): val is boolean | "text" {
  return val === true || val === "text";
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  actions,
  loading = false,
  refreshing = false,
  emptyMessage = "Sin datos",
  pageSize: defaultPageSize = 10,
  selection,
  onDownloadCSV,
  downloadExcel,
  showEnumAllOption = true,
  showDownloadButton = true,
  dateFilterColumns,
  initialQuery,
  showGlobalFilter = true,
  extraFilters,
  hidePagination = false,
  serverFilterState,
  onServerFilterChange,
  serverResultCount,
}: DataTableProps<T>) {
  // Modo server-side: los filtros viven en el padre (que re-consulta la base).
  const controlled = !!onServerFilterChange;

  const emitServer = (next: TableServerFilters) => onServerFilterChange?.(next);

  const setEffectiveGlobal = (value: string) => {
    if (controlled) emitServer({ ...(serverFilterState ?? EMPTY_TABLE_FILTERS), global: value });
    else setGlobalQuery(value);
  };
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [globalQuery, setGlobalQuery] = useState(initialQuery ?? "");
  const [enumFilters, setEnumFilters] = useState<Record<string, string>>({});
  const [dateRanges, setDateRanges] = useState<Record<string, { from: string; to: string }>>({});

  const effectiveGlobal = controlled ? (serverFilterState?.global ?? "") : globalQuery;
  const effectiveEnums = controlled ? (serverFilterState?.enums ?? {}) : enumFilters;
  const effectiveDates = controlled ? (serverFilterState?.dates ?? {}) : dateRanges;

  useEffect(() => {
    if (initialQuery === undefined) return;
    setGlobalQuery(initialQuery);
    setDebouncedQuery(initialQuery);
  }, [initialQuery]);

  const textSearchableCols = useMemo(() => columns.filter((c) => isTextFilterable(c)), [columns]);

  const dateCols = useMemo(
    () =>
      columns.filter(
        (c) => c.filterable === "date" || /fecha|creado|registro|venc|vigencia/i.test(c.label),
      ),
    [columns],
  );

  const enumCols = useMemo(() => columns.filter((c) => c.filterable === "enum"), [columns]);

  const filterCols = useMemo(() => {
    if (dateFilterColumns !== undefined) {
      return dateFilterColumns
        .map((k) => columns.find((c) => c.key === k))
        .filter((c): c is Column<T> => !!c);
    }
    const first = dateCols[0];
    return first ? [first] : [];
  }, [dateFilterColumns, dateCols, columns]);

  const activeDateGroups = filterCols.filter((col) => {
    const range = effectiveDates[col.key];
    return !!(range && (range.from || range.to));
  }).length;

  const specificFilterCount =
    Object.values(effectiveEnums).filter((v) => v).length + activeDateGroups;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(globalQuery);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [globalQuery]);

  const searchPlaceholder =
    textSearchableCols.length > 0
      ? `${textSearchableCols
          .slice(0, 3)
          .map((c) => c.label)
          .join(", ")}${textSearchableCols.length > 3 ? "…" : ""}`
      : "Buscar";

  const clearAllFilters = () => {
    if (controlled) {
      emitServer(EMPTY_TABLE_FILTERS);
      return;
    }
    setGlobalQuery("");
    setDebouncedQuery("");
    setEnumFilters({});
    setDateRanges({});
    setPage(1);
  };

  const exportCSV = () => {
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const exportCols = columns.filter((c) => c.key !== "acciones");
    const header = exportCols.map((c) => escape(c.label));
    const lines = sortedData.map((row) =>
      exportCols
        .map((c) => {
          let val = (row as Record<string, unknown>)[c.key];
          if (val === undefined) {
            const rendered = c.render(row);
            val = typeof rendered === "string" || typeof rendered === "number" ? rendered : "";
          }
          return escape(val);
        })
        .join(","),
    );
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "datos.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const filteredData = useMemo(() => {
    if (controlled) return data;
    return data.filter((row) => {
      if (debouncedQuery.trim()) {
        const q = debouncedQuery.toLowerCase();
        const matched = textSearchableCols.some((col) => {
          const raw = (row as Record<string, unknown>)[col.key];
          const rendered = col.render(row);
          const renderedText =
            typeof rendered === "string" || typeof rendered === "number" ? String(rendered) : "";
          const text =
            typeof raw === "string" || typeof raw === "number" ? String(raw) : renderedText;
          return text.toLowerCase().includes(q);
        });
        if (!matched) return false;
      }
      for (const [key, value] of Object.entries(enumFilters)) {
        if (!value) continue;
        const col = columns.find((c) => c.key === key);
        if (!col) continue;
        const raw = (row as Record<string, unknown>)[col.key];
        const rendered = col.render(row);
        const renderedText =
          typeof rendered === "string" || typeof rendered === "number" ? String(rendered) : "";
        const text =
          typeof raw === "string" || typeof raw === "number" ? String(raw) : renderedText;
        if (text !== value && renderedText !== value) return false;
      }
      const dateFilterOk = filterCols.every((col) => {
        const range = dateRanges[col.key] ?? { from: "", to: "" };
        if (!range.from && !range.to) return true;
        const raw = (row as Record<string, unknown>)[col.key];
        const text =
          typeof raw === "string" || typeof raw === "number"
            ? String(raw)
            : String(col.render(row) ?? "");
        const date = parseDateCell(text);
        if (!date) return true;
        if (range.from) {
          const fromDate = new Date(range.from);
          if (date < fromDate) return false;
        }
        if (range.to) {
          const toDate = new Date(range.to);
          toDate.setDate(toDate.getDate() + 1);
          if (date >= toDate) return false;
        }
        return true;
      });
      if (!dateFilterOk) return false;
      return true;
    });
  }, [
    data,
    debouncedQuery,
    textSearchableCols,
    enumFilters,
    dateRanges,
    filterCols,
    columns,
    controlled,
  ]);

  const sortedData = useMemo(() => {
    if (!sortKey) return filteredData;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filteredData;
    return [...filteredData].sort((a, b) => {
      const aVal = String(col.render(a) ?? "");
      const bVal = String(col.render(b) ?? "");
      return sortDir === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  }, [filteredData, sortKey, sortDir, columns]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, enumFilters, dateRanges, pageSize]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedData = useMemo(() => {
    if (hidePagination) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize, hidePagination]);

  const filteredKeys = useMemo(() => filteredData.map(keyExtractor), [filteredData, keyExtractor]);
  const allFilteredSelected =
    selection && filteredKeys.length > 0 && filteredKeys.every((k) => selection.selected.has(k));
  const someSelected = selection && filteredKeys.some((k) => selection.selected.has(k));

  // Los botones de exportar van en el encabezado de la pagina (misma fila que el titulo).
  // Fuera de un modal, el primer listado de la pagina toma ese lugar; si no hay, quedan arriba de la tabla.
  const rootRef = useRef<HTMLDivElement>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!showDownloadButton) return;
    const el = rootRef.current;
    if (!el || el.closest('[role="dialog"]')) return;
    const slot = document.getElementById(PAGE_HEADER_ACTIONS_ID);
    if (!slot || slot.dataset.claimed) return;
    slot.dataset.claimed = "1";
    setHeaderSlot(slot);
    return () => {
      delete slot.dataset.claimed;
      setHeaderSlot(null);
    };
  }, [showDownloadButton]);

  const SortIcon = ({ columnKey }: { columnKey: string }) => {
    if (sortKey !== columnKey)
      return <ChevronsUpDown size={13} className="text-muted-foreground/60" />;
    return sortDir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />;
  };

  const colspan = columns.length + (selection ? 1 : 0) + (actions ? 1 : 0);
  const showSpecificFilters = filterCols.length > 0 || enumCols.length > 0;
  const showSearch = showGlobalFilter && textSearchableCols.length > 0;
  const hasFilterBar = showSearch || showSpecificFilters || !!extraFilters;
  const activeCount = specificFilterCount + (effectiveGlobal ? 1 : 0);

  const setDate = (key: string, field: "from" | "to", v: string) => {
    if (controlled) {
      const prev = serverFilterState ?? EMPTY_TABLE_FILTERS;
      const dates = { ...prev.dates };
      dates[key] = { ...(dates[key] ?? { from: "", to: "" }), [field]: v };
      emitServer({ ...prev, dates });
    } else {
      setDateRanges((prev) => ({
        ...prev,
        [key]: { ...(prev[key] ?? { from: "", to: "" }), [field]: v },
      }));
    }
  };

  const setEnum = (key: string, v: string) => {
    if (controlled) {
      const prev = serverFilterState ?? EMPTY_TABLE_FILTERS;
      const enums = { ...prev.enums };
      if (v) enums[key] = v;
      else delete enums[key];
      emitServer({ ...prev, enums });
    } else {
      setEnumFilters((prev) => {
        const next = { ...prev, [key]: v };
        if (!v) delete next[key];
        return next;
      });
    }
  };

  const downloadActions = showDownloadButton ? (
    <>
      <BtnOutline
        className="h-10"
        onClick={() => (onDownloadCSV ? onDownloadCSV(sortedData) : exportCSV())}
      >
        <Download size={14} /> CSV
      </BtnOutline>
      {downloadExcel && (
        <BtnOutline className="h-10" onClick={() => downloadExcel(sortedData)}>
          <Download size={14} /> Excel
        </BtnOutline>
      )}
    </>
  ) : null;

  const cell = "px-4 py-2.5";

  return (
    <div ref={rootRef}>
      {downloadActions &&
        (headerSlot ? (
          createPortal(downloadActions, headerSlot)
        ) : (
          <div className="mb-3 flex justify-end gap-2">{downloadActions}</div>
        ))}
      {hasFilterBar && (
        <FilterBar>
          {showSearch && (
            <SearchInput
              value={effectiveGlobal}
              onChange={(v) => {
                if (controlled || v) setEffectiveGlobal(v);
                else {
                  setGlobalQuery("");
                  setDebouncedQuery("");
                }
              }}
              placeholder={searchPlaceholder}
              className="max-w-md"
            />
          )}
          {extraFilters}
          {filterCols.map((col) => (
            <FilterField key={col.key} label={col.label}>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label={`${col.label} desde`}
                  value={effectiveDates[col.key]?.from ?? ""}
                  onChange={(e) => setDate(col.key, "from", e.target.value)}
                  className={`${filterControlCls} w-[150px] px-2`}
                />
                <span className="text-xs text-muted-foreground">a</span>
                <input
                  type="date"
                  aria-label={`${col.label} hasta`}
                  value={effectiveDates[col.key]?.to ?? ""}
                  onChange={(e) => setDate(col.key, "to", e.target.value)}
                  className={`${filterControlCls} w-[150px] px-2`}
                />
              </div>
            </FilterField>
          ))}
          {enumCols.map((col) => (
            <FilterField key={col.key} label={col.label}>
              <select
                aria-label={col.label}
                value={effectiveEnums[col.key] ?? ""}
                onChange={(e) => setEnum(col.key, e.target.value)}
                className={`${filterControlCls} min-w-[140px]`}
              >
                {showEnumAllOption && <option value="">Todos</option>}
                {(col.filterOptions ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </FilterField>
          ))}
          {activeCount > 0 && <ClearFiltersButton onClick={clearAllFilters} count={activeCount} />}
        </FilterBar>
      )}

      <div
        className="relative overflow-x-auto rounded-lg border border-border bg-card"
        aria-busy={loading || refreshing}
      >
        {refreshing && !loading && (
          <div className="absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-primary/10">
            <div className="h-full w-1/3 animate-[table-progress_1s_ease-in-out_infinite] bg-primary" />
          </div>
        )}
        <table className="w-full text-sm" style={{ tableLayout: "auto" }}>
          <thead>
            <tr className="border-b border-border bg-muted/40">
              {selection && (
                <th className={`${cell} w-10`} style={{ minWidth: 40 }}>
                  <input
                    type="checkbox"
                    className="accent-primary"
                    aria-label="Seleccionar todo"
                    checked={allFilteredSelected ?? false}
                    ref={(el) => {
                      if (el) el.indeterminate = !!(!allFilteredSelected && someSelected);
                    }}
                    onChange={selection.onToggleAll}
                  />
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`${cell} text-left whitespace-nowrap`}
                  style={{ minWidth: col.minWidth ?? 100 }}
                >
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1 text-xs font-medium text-muted-foreground ${
                      col.sortable ? "cursor-pointer hover:text-foreground" : ""
                    } ${sortKey === col.key ? "text-foreground" : ""}`}
                    onClick={() => col.sortable && handleSort(col.key)}
                    disabled={!col.sortable}
                  >
                    {col.label}
                    {col.hint && <HeaderHint title={col.label} text={col.hint} />}
                    {col.sortable && <SortIcon columnKey={col.key} />}
                  </button>
                </th>
              ))}
              {actions && (
                <th
                  className={`${cell} w-20 text-right text-xs font-medium whitespace-nowrap text-muted-foreground`}
                  style={{ minWidth: 120 }}
                >
                  Acciones
                </th>
              )}
            </tr>
          </thead>
          <tbody
            className={
              refreshing && !loading ? "opacity-60 transition-opacity" : "transition-opacity"
            }
          >
            {loading ? (
              <SkeletonRows columns={colspan} rows={Math.min(pageSize, 8)} />
            ) : paginatedData.length === 0 ? (
              <tr>
                <td
                  colSpan={colspan}
                  className="px-4 py-12 text-center text-sm text-muted-foreground"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paginatedData.map((row) => {
                const key = keyExtractor(row);
                const checked = selection?.selected.has(key) ?? false;
                return (
                  <tr
                    key={key}
                    className={`border-b border-border last:border-0 transition-colors hover:bg-muted/40 ${
                      checked ? "bg-primary/5" : ""
                    }`}
                  >
                    {selection && (
                      <td className={cell} style={{ minWidth: 40 }}>
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={checked}
                          onChange={() => selection.onToggle(key)}
                        />
                      </td>
                    )}
                    {columns.map((col) => {
                      const rendered = col.render(row);
                      const textContent =
                        typeof rendered === "string" || typeof rendered === "number"
                          ? String(rendered)
                          : "";
                      return (
                        <td
                          key={col.key}
                          className={cell}
                          style={{
                            minWidth: col.minWidth ?? 100,
                            maxWidth: col.maxWidth,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={col.tooltip ? col.tooltip(row) : textContent || undefined}
                        >
                          {rendered}
                        </td>
                      );
                    })}
                    {actions && (
                      <td className={`${cell} text-right`} style={{ minWidth: 120 }}>
                        {actions(row)}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!hidePagination && !loading && (
        <Pagination
          page={safePage}
          totalPages={totalPages}
          pageSize={pageSize}
          total={controlled ? (serverResultCount ?? data.length) : sortedData.length}
          pageSizes={PAGE_SIZES}
          countLabel={undefined}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(s) => setPageSize(s)}
        />
      )}
    </div>
  );
}
