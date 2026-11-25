import { userMessage } from "@/shared/lib/errors";
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, RefreshCw } from "lucide-react";
import { FilterBar, FilterField, SearchInput, filterControlCls } from "@/shared/ui/filter-bar";
import { skeletonCls } from "@/shared/ui/table-skeleton";
import { PageHeader } from "@/shared/ui/page-header";
import { Card } from "@/shared/ui/card";
import { BtnOutline } from "@/shared/ui/button";
import { RowAlert, ESTILO_SEVERITY } from "@/features/alerts/components/alerts-header";
import {
  QK_ALERTS_CENTRO,
  SEVERITY_LABEL,
  KIND_ALERT_LABEL,
  getCentroAlerts,
  markAlertsLeidas,
  type AlertCentro,
  type SeverityAlert,
} from "@/features/alerts/alert-center.supabase";

/**
 * Centro de alertas: todo lo que requiere accion en el backoffice, de todos
 * los modulos, con filtros. Las alertas desaparecen solas cuando se resuelve
 * la causa; "leida" es solo para el administrador de la sesion.
 */
export function AlertCenterPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [severity, setSeverity] = useState<SeverityAlert | "">("");
  const [kind, setKind] = useState("");
  const [onlyNoLeidas, setOnlyNoLeidas] = useState(false);
  const [search, setSearch] = useState("");

  const q = useQuery({
    queryKey: [...QK_ALERTS_CENTRO, "pagina"],
    queryFn: () => getCentroAlerts(1000),
    refetchInterval: 60_000,
  });
  const all = q.data?.alertas ?? [];
  const kinds = useMemo(() => Array.from(new Set(all.map((a) => a.tipo))).sort(), [all]);
  const rows = all.filter(
    (a) =>
      (!severity || a.severidad === severity) &&
      (!kind || a.tipo === kind) &&
      (!onlyNoLeidas || !a.leida) &&
      (!search.trim() ||
        `${a.titulo} ${a.detalle}`.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const res = q.data?.resumen;

  const mark = async (keys: string[]) => {
    try {
      await markAlertsLeidas(keys);
    } finally {
      void qc.invalidateQueries({ queryKey: QK_ALERTS_CENTRO });
    }
  };
  const ir = (a: AlertCentro) => {
    if (!a.leida) void mark([a.clave]);
    void navigate({ to: a.link } as never);
  };

  return (
    <div>
      <PageHeader
        title="Centro de alertas"
        description="Lo que requiere acción en todos los módulos; cada alerta se cierra sola al resolver su causa"
        action={
          <div className="flex gap-2">
            <BtnOutline onClick={() => void q.refetch()} disabled={q.isFetching}>
              <RefreshCw size={14} className={q.isFetching ? "animate-spin" : ""} /> Actualizar
            </BtnOutline>
            <BtnOutline
              disabled={!rows.some((a) => !a.leida)}
              onClick={() => void mark(rows.filter((a) => !a.leida).map((a) => a.clave))}
            >
              <CheckCheck size={14} /> Marcar leídas ({rows.filter((a) => !a.leida).length})
            </BtnOutline>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {(
          [
            ["", "Todas", res?.total ?? 0, "bg-black-400"],
            ["critica", "Críticas", res?.critica ?? 0, ESTILO_SEVERITY.critica.punto],
            [
              "advertencia",
              "Advertencias",
              res?.advertencia ?? 0,
              ESTILO_SEVERITY.advertencia.punto,
            ],
            ["info", "Informativas", res?.info ?? 0, ESTILO_SEVERITY.info.punto],
          ] as const
        ).map(([k, label, n, point]) => (
          <button
            key={k || "todas"}
            type="button"
            onClick={() => setSeverity(k)}
            className={`rounded-lg border p-4 text-left transition-colors ${severity === k ? "border-foreground/25 bg-muted/40" : "bg-card hover:bg-muted/30"}`}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className={`h-2 w-2 rounded-full ${point}`} /> {label}
            </div>
            <div className="font-display text-2xl font-medium mt-1 tabular-nums">{n}</div>
          </button>
        ))}
      </div>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Comercio, cliente, marca"
          className="max-w-md"
        />
        <FilterField label="Módulo">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className={`${filterControlCls} min-w-[180px]`}
          >
            <option value="">Todos los módulos</option>
            {kinds.map((t) => (
              <option key={t} value={t}>
                {KIND_ALERT_LABEL[t] ?? t}
              </option>
            ))}
          </select>
        </FilterField>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 text-sm text-foreground/80">
          <input
            type="checkbox"
            className="accent-primary"
            checked={onlyNoLeidas}
            onChange={(e) => setOnlyNoLeidas(e.target.checked)}
          />
          Solo no leídas
        </label>
      </FilterBar>

      <Card className="p-0 overflow-hidden">
        <div className="divide-y">
          {q.isLoading ? (
            <ListSkeleton />
          ) : q.isError ? (
            <p className="px-4 py-8 text-sm text-red-700">
              {userMessage(q.error)} (¿se aplicó la migración 20261030180000?)
            </p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No hay alertas con estos filtros.
            </p>
          ) : (
            rows.map((a) => (
              <RowAlert
                key={a.clave}
                a={a}
                onIr={() => ir(a)}
                extra={
                  <>
                    <span className="text-[11px] text-muted-foreground">
                      {SEVERITY_LABEL[a.severidad]}
                    </span>
                    {!a.leida && (
                      <button
                        type="button"
                        onClick={() => void mark([a.clave])}
                        className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Marcar leída
                      </button>
                    )}
                  </>
                }
              />
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando alertas…</span>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 px-4 py-3">
          <div className={`mt-1 h-2 w-2 rounded-full ${skeletonCls}`} />
          <div className="flex-1 space-y-2">
            <div className={`h-3.5 ${skeletonCls} ${i % 2 ? "w-1/2" : "w-2/3"}`} />
            <div className={`h-3 w-1/3 ${skeletonCls}`} />
          </div>
        </div>
      ))}
    </div>
  );
}
