import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { STALE } from "@/app/query-client";
import { privateScope } from "@/shared/lib/query-scope";
import { getFinanceMonth, getProfitability } from "./finance.supabase";

export const financeKeys = {
  all: (userId: string) => [...privateScope(userId), "finance"] as const,
  month: (userId: string, period: string) => [...financeKeys.all(userId), "month", period] as const,
  profitability: (userId: string, year: number) =>
    [...financeKeys.all(userId), "profitability", year] as const,
};

export const financeQueries = {
  month: (userId: string, period: string) =>
    queryOptions({
      queryKey: financeKeys.month(userId, period),
      queryFn: ({ signal }) => getFinanceMonth(period, { signal }),
      placeholderData: keepPreviousData,
      staleTime: STALE.moderate,
    }),
  profitability: (userId: string, year: number) =>
    queryOptions({
      queryKey: financeKeys.profitability(userId, year),
      queryFn: ({ signal }) => getProfitability(year, { signal }),
      placeholderData: keepPreviousData,
      staleTime: STALE.moderate,
    }),
};
