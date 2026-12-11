import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth.hooks";
import { reportQueries } from "./reports.queries";
import { listCuitOptions, listLegajoOptions } from "./reports.supabase";
import { privateScope } from "@/shared/lib/query-scope";
import { STALE } from "@/app/query-client";

function useSessionUserId(): string {
  return useAuth().user?.id ?? "";
}

/** Comisiones de los ultimos `months` meses, por tipo de operacion. */
export function useFees(months = 12) {
  const userId = useSessionUserId();
  return useQuery({ ...reportQueries.fees(userId, months), enabled: !!userId });
}

/** Unidades de negocio del mes (AAAA-MM). */
export function useBusinessUnits(period: string) {
  const userId = useSessionUserId();
  return useQuery({ ...reportQueries.units(userId, period), enabled: !!userId && !!period });
}

/** Movimientos de un CUIT; vacio hasta que se busca. */
export function useMovementsByCuit(cuit: string) {
  const userId = useSessionUserId();
  return useQuery({ ...reportQueries.movements(userId, cuit), enabled: !!userId && !!cuit });
}

/** Actividad de un legajo; `enabled` la dispara el boton Buscar. */
export function useActivity(legajo: string, from: string, to: string, enabled: boolean) {
  const userId = useSessionUserId();
  return useQuery({
    ...reportQueries.activity(userId, legajo, from, to),
    enabled: !!userId && !!legajo && enabled,
  });
}

export function useBlpFiles() {
  const userId = useSessionUserId();
  return useQuery({ ...reportQueries.blp(userId), enabled: !!userId });
}

export function useTaxFilings() {
  const userId = useSessionUserId();
  return useQuery({ ...reportQueries.taxFilings(userId), enabled: !!userId });
}

/** Opciones del buscador de legajos (Actividad). */
export function useLegajoOptions() {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: [...privateScope(userId), "reports", "legajo-options"],
    queryFn: listLegajoOptions,
    enabled: !!userId,
    staleTime: STALE.long,
  });
}

/** Opciones del buscador de CUIT (Movimientos). */
export function useCuitOptions() {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: [...privateScope(userId), "reports", "cuit-options"],
    queryFn: listCuitOptions,
    enabled: !!userId,
    staleTime: STALE.long,
  });
}
