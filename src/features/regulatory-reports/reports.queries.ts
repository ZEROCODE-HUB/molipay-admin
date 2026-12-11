import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { STALE } from "@/app/query-client";
import { privateScope } from "@/shared/lib/query-scope";
import {
  listActivity,
  listBlpFiles,
  listBusinessUnits,
  listFees,
  listMovementsByCuit,
  listTaxFilings,
} from "./reports.supabase";

export const reportKeys = {
  all: (userId: string) => [...privateScope(userId), "reports"] as const,
  fees: (userId: string, months: number) => [...reportKeys.all(userId), "fees", months] as const,
  units: (userId: string, period: string) => [...reportKeys.all(userId), "units", period] as const,
  movements: (userId: string, cuit: string) =>
    [...reportKeys.all(userId), "movements", cuit] as const,
  activity: (userId: string, legajo: string, from: string, to: string) =>
    [...reportKeys.all(userId), "activity", legajo, from, to] as const,
  blp: (userId: string) => [...reportKeys.all(userId), "blp"] as const,
  taxFilings: (userId: string) => [...reportKeys.all(userId), "tax-filings"] as const,
};

export const reportQueries = {
  fees: (userId: string, months: number) =>
    queryOptions({
      queryKey: reportKeys.fees(userId, months),
      queryFn: ({ signal }) => listFees(months, { signal }),
      staleTime: STALE.moderate,
    }),
  units: (userId: string, period: string) =>
    queryOptions({
      queryKey: reportKeys.units(userId, period),
      queryFn: ({ signal }) => listBusinessUnits(period, { signal }),
      placeholderData: keepPreviousData,
      staleTime: STALE.moderate,
    }),
  movements: (userId: string, cuit: string) =>
    queryOptions({
      queryKey: reportKeys.movements(userId, cuit),
      queryFn: ({ signal }) => listMovementsByCuit(cuit, { signal }),
      staleTime: STALE.moderate,
    }),
  activity: (userId: string, legajo: string, from: string, to: string) =>
    queryOptions({
      queryKey: reportKeys.activity(userId, legajo, from, to),
      queryFn: ({ signal }) => listActivity(legajo, from, to, { signal }),
      staleTime: STALE.short,
    }),
  blp: (userId: string) =>
    queryOptions({
      queryKey: reportKeys.blp(userId),
      queryFn: ({ signal }) => listBlpFiles({ signal }),
      staleTime: STALE.moderate,
    }),
  taxFilings: (userId: string) =>
    queryOptions({
      queryKey: reportKeys.taxFilings(userId),
      queryFn: ({ signal }) => listTaxFilings({ signal }),
      staleTime: STALE.moderate,
    }),
};
