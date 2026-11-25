import { useState } from "react";
import { Ban, Check, Copy, History, Lock, Pause, Play, Trash2, UserX } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { ActionsDropdown, type ActionItem } from "@/shared/ui/actions-dropdown";
import { StatItem, StatStrip } from "@/shared/ui/stat-strip";
import { formatMoney } from "@/shared/lib/format";
import { formatCuit } from "@/features/customers/customers.supabase";
import { statusLabel, statusTone } from "@/features/customers/customer-detail.rules";

import type { CustomerDetailPageVm } from "./use-customer-detail-page";

const RISK_DOT: Record<string, string> = {
  bajo: "bg-emerald-500",
  medio: "bg-amber-500",
  alto: "bg-red-500",
  critico: "bg-red-600",
};

function CopyValue({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title={`Copiar ${label}`}
      aria-label={`Copiar ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
      className="group inline-flex items-center gap-1 rounded px-0.5 hover:text-foreground"
    >
      <span className="font-mono tabular-nums">{value}</span>
      {done ? (
        <Check size={12} className="text-emerald-600" />
      ) : (
        <Copy size={12} className="opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

/**
 * Encabezado de la ficha: navegacion, identidad, estado, acciones y cifras clave.
 * La accion principal depende del estado; el resto queda en "Más acciones".
 */
export function CustomerActionBar({
  customer,
  canUpdate,
  setConfirmAction,
  changeStatusHomologado,
  can,
  setActiveTab,
  backToList,
  balanceAvailable,
  balanceHeld,
  subaccountsQuery,
  riskEffective,
  setNewBlock,
  setExemptionOpen,
  onOpenHistory,
}: Pick<
  CustomerDetailPageVm,
  | "customer"
  | "canUpdate"
  | "setConfirmAction"
  | "changeStatusHomologado"
  | "can"
  | "setActiveTab"
  | "backToList"
  | "balanceAvailable"
  | "balanceHeld"
  | "subaccountsQuery"
  | "riskEffective"
  | "setNewBlock"
  | "setExemptionOpen"
> & { onOpenHistory: () => void }) {
  const norm = (customer.estado as string).toLowerCase();
  const isRegistered = norm === "registrado";
  const isPreactivado = norm === "preactivado";
  const isActivado = norm === "activado" || norm === "activo";
  const isSuspendido = norm === "suspendido";
  const isTerminal = norm === "deshabilitado" || norm === "eliminado" || norm === "rechazado";

  const confirm = (
    title: string,
    message: string,
    confirmLabel: string,
    variant: "default" | "danger",
    action: Parameters<typeof changeStatusHomologado>[1],
  ) =>
    setConfirmAction({
      title,
      message,
      confirmLabel,
      variant,
      onConfirm: () => {
        setConfirmAction(null);
        void changeStatusHomologado(customer, action);
      },
    });

  // Accion principal segun el estado (la que hace avanzar el alta o la recupera).
  let primary: { label: string; onClick: () => void } | null = null;
  if (canUpdate && isRegistered && customer.tipoPersona === "juridica")
    primary = { label: "Revisar onboarding", onClick: () => setActiveTab("onboarding") };
  else if (canUpdate && isRegistered)
    primary = {
      label: "Aprobar documentación",
      onClick: () =>
        confirm(
          "Aprobar documentación",
          `¿Aprobar la documentación de ${customer.nombre}? Pasará a Preactivado.`,
          "Aprobar",
          "default",
          "aprobar",
        ),
    };
  else if (canUpdate && isPreactivado)
    primary = {
      label: "Activar",
      onClick: () =>
        confirm(
          "Activar usuario",
          `¿Activar a ${customer.nombre}? Requiere CVU y comisión cargados.`,
          "Activar",
          "default",
          "activar",
        ),
    };
  else if (canUpdate && isSuspendido)
    primary = {
      label: "Reactivar",
      onClick: () =>
        confirm(
          "Reactivar cliente",
          `¿Reactivar a ${customer.nombre}?`,
          "Reactivar",
          "default",
          "reactivar",
        ),
    };

  const more: ActionItem[] = [];
  if (isActivado && canUpdate)
    more.push({
      label: "Suspender",
      icon: Pause,
      onClick: () =>
        confirm(
          "Suspender cliente",
          `¿Suspender a ${customer.nombre}? Se conservará su historial.`,
          "Suspender",
          "danger",
          "suspender",
        ),
    });
  if (isSuspendido && canUpdate && primary?.label !== "Reactivar")
    more.push({
      label: "Reactivar",
      icon: Play,
      onClick: () =>
        confirm(
          "Reactivar cliente",
          `¿Reactivar a ${customer.nombre}?`,
          "Reactivar",
          "default",
          "reactivar",
        ),
    });
  more.push({ label: "Nuevo bloqueo preventivo", icon: Lock, onClick: () => setNewBlock(true) });
  more.push({ label: "Eximir créditos", icon: Ban, onClick: () => setExemptionOpen(true) });
  if (!isTerminal && canUpdate)
    more.push({
      label: "Deshabilitar",
      icon: UserX,
      variant: "danger",
      onClick: () =>
        confirm(
          "Deshabilitar usuario",
          `¿Deshabilitar a ${customer.nombre}? Se cancelará su CVU y se conservará el historial (auditoría BCRA).`,
          "Deshabilitar",
          "danger",
          "deshabilitar",
        ),
    });
  if (!isTerminal)
    more.push({
      label: "Eliminar",
      icon: Trash2,
      variant: "danger",
      disabled: !can("borrar", "usuarios"),
      onClick: () =>
        confirm(
          "Eliminar usuario",
          `¿Eliminar a ${customer.nombre}? Solo permitido si nunca tuvo movimientos.`,
          "Eliminar",
          "danger",
          "eliminar",
        ),
    });

  const cvus = subaccountsQuery.data?.length;
  const altaFecha = (customer as { fechaAlta?: string | null }).fechaAlta;

  return (
    <div>
      <nav
        className="mb-3 flex items-center gap-1.5 text-sm text-muted-foreground"
        aria-label="Ruta"
      >
        <button
          type="button"
          onClick={backToList}
          className="hover:text-foreground hover:underline"
        >
          Usuarios
        </button>
        <span aria-hidden>/</span>
        <span className="truncate text-foreground">{customer.nombre}</span>
      </nav>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-xl font-semibold tracking-tight text-foreground md:text-2xl">
              {customer.nombre}
            </h1>
            <Badge
              tone={
                (statusTone[customer.estado] ?? "neutral") as
                  | "success"
                  | "danger"
                  | "warn"
                  | "neutral"
              }
            >
              {statusLabel[customer.estado] ?? customer.estado}
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <CopyValue value={customer.legajo} label="legajo" />
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1">
              CUIT <CopyValue value={formatCuit(customer.cuit)} label="CUIT" />
            </span>
            <span aria-hidden>·</span>
            <CopyValue value={customer.correo} label="email" />
            <span aria-hidden>·</span>
            <span>
              {customer.tipoPersona === "juridica" ? "Persona jurídica" : "Persona física"}
            </span>
            {altaFecha && (
              <>
                <span aria-hidden>·</span>
                <span>Alta {altaFecha.slice(0, 10).split("-").reverse().join("/")}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <History size={14} /> Historial
          </button>
          <ActionsDropdown label="Más acciones" actions={more} />
          {primary && (
            <button
              type="button"
              onClick={primary.onClick}
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-moli-red-dark"
            >
              {primary.label}
            </button>
          )}
        </div>
      </div>

      <StatStrip>
        <StatItem
          loading={subaccountsQuery.isLoading}
          label="Saldo disponible"
          value={formatMoney(balanceAvailable)}
          sub="Suma de sus subcuentas"
        />
        <StatItem
          loading={subaccountsQuery.isLoading}
          label="Retenido"
          value={formatMoney(balanceHeld)}
          sub={balanceHeld > 0 ? "Bloqueado preventivamente" : "Sin retenciones"}
        />
        <StatItem
          loading={subaccountsQuery.isLoading}
          label="CVUs"
          value={cvus ?? "—"}
          sub={
            <button
              type="button"
              className="hover:text-foreground hover:underline"
              onClick={() => setActiveTab("subcuentas")}
            >
              Ver cuentas
            </button>
          }
        />
        <StatItem
          label="Nivel de riesgo"
          value={
            <span className="flex items-center gap-2">
              {riskEffective && (
                <span
                  className={`h-2 w-2 rounded-full ${RISK_DOT[riskEffective.nivel] ?? "bg-slate-400"}`}
                />
              )}
              <span className="capitalize">{riskEffective?.nivel ?? "Sin evaluar"}</span>
            </span>
          }
          sub={
            <button
              type="button"
              className="hover:text-foreground hover:underline"
              onClick={() => setActiveTab("riesgo")}
            >
              Ver riesgo
            </button>
          }
        />
      </StatStrip>
    </div>
  );
}
