import { useMemo, useState } from "react";
import {
  listChargebacks,
  statusUiToDb,
  type Contra,
  type StatusContra,
} from "@/features/payment-links/chargebacks.supabase";
import { useCan } from "@/features/rbac/rbac.hooks";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useRealtimeInvalidation } from "@/infrastructure/supabase/use-realtime-invalidation";
import { ActionsDropdown, type ActionItem } from "@/shared/ui/actions-dropdown";
import { AlertTriangle, ArrowRight, Download, Eye, Plus, UploadCloud } from "lucide-react";
import { Segmented } from "@/shared/ui/segmented";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { formatMoney } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { PageHeader } from "@/shared/ui/page-header";
import { ImportarChargebacksModal } from "@/features/payment-links/components/import-chargebacks-modal";
import { SimulateChargebacksModal } from "@/features/payment-links/components/simulate-chargebacks-modal";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import {
  ORIGIN_LABEL,
  RETENTION_LABEL,
  STATUS_LABEL,
  STATUS_OPTIONS_UI,
  tone,
} from "@/features/payment-links/chargebacks.rules";
import { Detail } from "./chargebacks-detail";
import { CreateModal } from "./create-modal";

// ---------------------------------------------------------------------------
// ChargebacksPage
// ---------------------------------------------------------------------------

export function ChargebacksPage() {
  const [detail, setDetail] = useState<Contra | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showImportar, setShowImportar] = useState(false);
  const [showSimulate, setShowSimulate] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusContra | "">("");
  const { can } = useCan();
  const canGestionar = can("modificar", "comercios");
  const qc = useQueryClient();

  const filterStatus = useMemo<StatusContra | undefined>(() => {
    if (!statusFilter) return undefined;
    return statusFilter;
  }, [statusFilter]);

  const { data: rows = [], isLoading } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ["contracargos", filterStatus ? statusUiToDb(filterStatus) : undefined],
    queryFn: () => listChargebacks(filterStatus ? { estado: filterStatus } : undefined),
  });

  // Realtime: cualquier cambio en contracargos (incluso desde Enterprise)
  // invalida esta query y la de lotes (por si cambió contracargo_monto).
  useRealtimeInvalidation([{ table: "contracargos" }], [["contracargos"], ["lotes"]]);

  const getActions = (r: Contra): ActionItem[] => {
    const base: ActionItem[] = [
      { label: "Ver / gestionar", icon: Eye, onClick: () => setDetail(r) },
    ];
    if (r.estado === "Simulado" && canGestionar) {
      base.push({
        label: "Confirmar (Aplicar)",
        icon: AlertTriangle,
        onClick: () => setDetail(r),
      });
    }
    return base;
  };

  const columns: Column<Contra>[] = [
    {
      key: "comercioNombre",
      label: "Comercio",
      filterable: true,
      render: (r) => (
        <div className="min-w-0">
          <div className="max-w-[200px] truncate text-sm font-medium" title={r.comercioNombre}>
            {r.comercioNombre}
          </div>
          <div className="font-mono text-xs text-muted-foreground">{r.comercioLegajo}</div>
        </div>
      ),
    },
    {
      key: "siteTransactionId",
      label: "Venta",
      filterable: true,
      render: (r) => (
        <div className="space-y-0.5">
          {r.siteTransactionId ? (
            <span
              className="block max-w-[170px] truncate font-mono text-xs"
              title={r.siteTransactionId}
            >
              {r.siteTransactionId}
            </span>
          ) : (
            <span className="text-xs text-amber-700">Sin identificar</span>
          )}
          <span className="block text-[11px] text-muted-foreground">
            {[r.marcaTarjeta, r.nroTarjetaMasked].filter(Boolean).join(" · ") || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "importe",
      label: "Importe",
      render: (r) => (
        <span className="font-mono font-medium tabular-nums text-foreground">
          − {formatMoney(r.importe)}
        </span>
      ),
    },
    {
      key: "origen",
      label: "Origen",
      render: (r) =>
        r.esSimulacion ? (
          <Badge tone="neutral">Simulación</Badge>
        ) : (
          <span className="text-xs">{(r.origen && ORIGIN_LABEL[r.origen]) ?? "—"}</span>
        ),
    },
    {
      key: "estado",
      label: "Estado",
      filterable: "enum",
      filterOptions: STATUS_OPTIONS_UI.map((s) => STATUS_LABEL[s]),
      render: (r) => {
        const retention = RETENTION_LABEL[r.retencionEstado];
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone={tone(r.estado)}>{STATUS_LABEL[r.estado]}</Badge>
              {r.tipo === "devolucion" && <Badge tone="neutral">Devolución</Badge>}
            </div>
            {!r.esSimulacion && retention && (
              <span className="block text-[11px] text-muted-foreground">{retention.label}</span>
            )}
          </div>
        );
      },
    },
    {
      key: "createdAt",
      label: "Fecha",
      render: (r) => (
        <span className="font-mono text-xs">
          {new Date(r.createdAt).toLocaleDateString("es-AR")}
        </span>
      ),
    },
  ];

  // KPIs: usar la lista completa que ya cargamos
  const kpis: Record<StatusContra, number> = {
    Simulado: 0,
    Abierto: 0,
    En_mediación: 0,
    En_mediacion: 0,
    Cerrado_acreditado: 0,
    Cerrado_retenido: 0,
  };
  for (const r of rows) kpis[r.estado] = (kpis[r.estado] ?? 0) + 1;

  return (
    <PermissionGuard recurso="comercios">
      <PageHeader
        title="Contracargos"
        description="Reclamos y devoluciones de ventas con link de pago: el monto se retiene en el lote de la venta"
        action={
          canGestionar && (
            <div className="flex items-center gap-2">
              <ActionsDropdown
                label="Simular"
                actions={[
                  {
                    label: "Simular un contracargo",
                    icon: Plus,
                    onClick: () => setShowCreate(true),
                  },
                  {
                    label: "Generar reporte de prueba (CSV)",
                    icon: Download,
                    onClick: () => setShowSimulate(true),
                  },
                ]}
              />
              <button
                type="button"
                onClick={() => setShowImportar(true)}
                title="Importar el reporte de Contracargos y Devoluciones de Payway"
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-moli-red-dark"
              >
                <UploadCloud size={14} /> Importar reporte
              </button>
            </div>
          )
        }
      />

      <ol className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
        {[
          "Reporte de Payway",
          "Se retiene en el lote de la venta",
          "En mediación",
          "A favor: vuelve al comercio · Definitivo: se descuenta",
        ].map((step, i, all) => (
          <li key={step} className="flex items-center gap-2">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-muted font-mono text-[11px] text-foreground">
              {i + 1}
            </span>
            {step}
            {i < all.length - 1 && <ArrowRight size={12} className="text-muted-foreground/60" />}
          </li>
        ))}
        <li className="ml-auto text-muted-foreground/80">Las simulaciones no mueven plata</li>
      </ol>

      <Segmented
        className="mb-3"
        value={statusFilter || "todos"}
        onChange={(k) => setStatusFilter(k === "todos" ? "" : (k as StatusContra))}
        options={[
          { key: "todos", label: "Todos", count: statusFilter ? undefined : rows.length },
          ...STATUS_OPTIONS_UI.map((s) => ({
            key: s as string,
            label: STATUS_LABEL[s],
            count: statusFilter ? undefined : (kpis[s] ?? 0),
          })),
        ]}
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={isLoading}
        keyExtractor={(r) => r.id}
        actions={(r) => <ActionsDropdown actions={getActions(r)} />}
      />

      {detail && <Detail c={detail} onClose={() => setDetail(null)} />}
      {showCreate && <CreateModal onClose={() => setShowCreate(false)} />}
      {showImportar && <ImportarChargebacksModal onClose={() => setShowImportar(false)} />}
      {showSimulate && <SimulateChargebacksModal onClose={() => setShowSimulate(false)} />}
      {confirm && (
        <ConfirmDialog
          open={!!confirm}
          onClose={() => setConfirm(null)}
          title={confirm.title}
          message={confirm.message}
          confirmLabel="Cerrar"
          variant="default"
          onConfirm={() => {
            confirm.onConfirm();
            setConfirm(null);
          }}
        />
      )}
    </PermissionGuard>
  );
}
