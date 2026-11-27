import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth.hooks";
import { financeKeys, financeQueries } from "./finance.queries";
import * as api from "./finance.supabase";
import type { ExpenseInput } from "./finance.types";

function useSessionUserId(): string {
  return useAuth().user?.id ?? "";
}

/** Datos del mes para Financiero, Por cliente e Impuestos (periodo AAAA-MM). */
export function useFinanceMonth(period: string) {
  const userId = useSessionUserId();
  return useQuery({ ...financeQueries.month(userId, period), enabled: !!userId && !!period });
}

export function useProfitability(year: number) {
  const userId = useSessionUserId();
  return useQuery({ ...financeQueries.profitability(userId, year), enabled: !!userId });
}

/** Gastos y categorias: cada escritura refresca solo la rentabilidad. */
export function useExpenseActions() {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const after =
      <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
      async (...args: A) => {
        await fn(...args);
        await queryClient.invalidateQueries({
          queryKey: [...financeKeys.all(userId), "profitability"],
        });
      };
    return {
      saveExpense: after((e: ExpenseInput) => api.saveExpense(e)),
      deleteExpense: after((id: string) => api.deleteExpense(id)),
      saveCategory: after(api.saveExpenseCategory),
    };
  }, [queryClient, userId]);
}
