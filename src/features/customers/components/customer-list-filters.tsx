import { memo, useEffect, useState } from "react";
import { FILTER_STATUSES_OPTIONS } from "@/features/customers/customer-status.rules";
import { useDebouncedValue } from "@/shared/hooks/use-debounced-value";
import {
  ClearFiltersButton,
  FilterBar,
  FilterField,
  SearchInput,
  filterControlCls,
} from "@/shared/ui/filter-bar";

/**
 * Filtros de las listas de clientes. Viven fuera de la tabla y guardan lo que se escribe
 * en su propio estado: tipear no vuelve a dibujar la tabla ni pierde el foco. La pagina
 * recibe la busqueda recien cuando el usuario deja de escribir.
 */
export const CustomerListFilters = memo(function CustomerListFilters({
  placeholder,
  status,
  onSearchChange,
  onStatusChange,
}: {
  placeholder: string;
  status: string;
  onSearchChange: (search: string) => void;
  onStatusChange: (status: string) => void;
}) {
  const [text, setText] = useState("");
  const debounced = useDebouncedValue(text.trim(), 350);

  useEffect(() => {
    onSearchChange(debounced);
  }, [debounced, onSearchChange]);

  const hasFilters = !!text || !!status;

  return (
    <FilterBar>
      <SearchInput value={text} onChange={setText} placeholder={placeholder} className="max-w-xl" />
      <FilterField label="Estado">
        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          aria-label="Estado"
          className={`${filterControlCls} sm:w-56`}
        >
          <option value="">Todos los estados</option>
          {FILTER_STATUSES_OPTIONS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </FilterField>
      {hasFilters && (
        <ClearFiltersButton
          onClick={() => {
            setText("");
            onStatusChange("");
          }}
        />
      )}
    </FilterBar>
  );
});
