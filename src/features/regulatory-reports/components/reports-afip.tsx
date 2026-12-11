import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "@/shared/ui/card";
import { Input, Label } from "@/shared/ui/form-controls";
import { BtnPrimary } from "@/shared/ui/button";
import { userMessage } from "@/shared/lib/errors";
import { useAuth } from "@/features/auth/auth.hooks";
import { privateScope } from "@/shared/lib/query-scope";
import {
  getAfipParams,
  saveAfipParams,
  type AfipParams,
} from "@/features/regulatory-reports/afip.supabase";
import { AfipTable } from "./afip-table";

/* ---------- Reportes AFIP (F.8125 / F.8126) ---------- */

export function ReportsAFIP() {
  const userId = useAuth().user?.id ?? "";
  const queryClient = useQueryClient();
  const key = [...privateScope(userId), "afip", "params"] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getAfipParams({ signal }),
    enabled: !!userId,
  });
  const [params, setParams] = useState<AfipParams>({
    umbralMovimientos: "",
    umbralSaldo: "",
    denominacion: "",
    cuit: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (q.data) setParams(q.data);
  }, [q.data]);

  const saveParams = async () => {
    setSaving(true);
    try {
      await saveAfipParams(params);
      await queryClient.invalidateQueries({ queryKey: key });
      toast.success("Parámetros para reportes actualizados");
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h4 className="font-display text-xs font-medium text-muted-foreground mb-4">
          Parámetros para reportes
        </h4>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="afip-monto-txn">Monto de transacción por mes</Label>
            <Input
              id="afip-monto-txn"
              value={params.umbralMovimientos}
              onChange={(e) => setParams({ ...params, umbralMovimientos: e.target.value })}
              placeholder="Ej: 500000"
            />
          </div>
          <div>
            <Label htmlFor="afip-monto-saldo">Monto de saldo a fin de mes</Label>
            <Input
              id="afip-monto-saldo"
              value={params.umbralSaldo}
              onChange={(e) => setParams({ ...params, umbralSaldo: e.target.value })}
              placeholder="Ej: 100000"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="afip-denominacion">Denominación del informante</Label>
            <Input
              id="afip-denominacion"
              value={params.denominacion}
              onChange={(e) => setParams({ ...params, denominacion: e.target.value })}
              placeholder="Razón social que va en la cabecera del archivo"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              CUIT informante: {params.cuit || "sin cargar"} (se toma de Reportes BCRA → Partidas y
              parámetros).
            </p>
          </div>
        </div>
        {q.error ? <p className="mt-3 text-sm text-red-600">{userMessage(q.error)}</p> : null}
        <div className="mt-4">
          <BtnPrimary
            className="h-8 text-xs px-3"
            onClick={() => void saveParams()}
            disabled={saving}
          >
            {saving ? "Guardando…" : "Guardar"}
          </BtnPrimary>
        </div>
      </Card>

      <AfipTable />
    </div>
  );
}
