import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  createSubaccount,
  deleteSubaccount,
  listSubaccounts,
  type Subaccount,
  type SubaccountKind,
  type SubaccountStatus,
  type SubaccountUpdate,
  updateSubaccount,
} from "@/features/customers/subaccounts.supabase";
import { toast } from "sonner";
import { userMessage } from "@/shared/lib/errors";
import { Ban, FileUp, Plus } from "lucide-react";
import { SubaccountDetailModal } from "@/features/customers/components/subaccounts-tab";
import { TableSubaccounts } from "@/features/customers/components/table-subaccounts";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { CustomerSection } from "./customer-section";
import { FormDialog } from "@/shared/ui/form-dialog";
import { ErrorNotice } from "@/shared/ui/error-notice";
import { BulkSubaccountsUpload } from "./bulk-subaccounts-upload";

export function SubaccountsTab({
  legajo,
  onEximirCuit,
}: {
  legajo: string;
  onEximirCuit: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [masivaOpen, setMasivaOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    nombre: "",
    apellido: "",
    email: "",
    cbu: "",
    tipo: "Operativa" as SubaccountKind,
    estado: "Activa" as SubaccountStatus,
  });

  const query = useQuery({
    queryKey: ["subcuentas", legajo],
    queryFn: () => listSubaccounts(legajo),
    enabled: !!legajo,
  });

  const subaccounts = query.data ?? [];
  const totalSubaccounts = subaccounts.length;

  const [subDetail, setSubDetail] = useState<Subaccount | null>(null);
  const [subARemove, setSubARemove] = useState<Subaccount | null>(null);

  const applyChange = async (sub: Subaccount, patch: SubaccountUpdate) => {
    try {
      await updateSubaccount(legajo, sub.id, patch);
      await queryClient.invalidateQueries({ queryKey: ["subcuentas", legajo] });
    } catch (e) {
      toast.error(userMessage(e));
    }
  };

  const onVerDetails = (sub: Subaccount) => setSubDetail(sub);
  const onValidate = async (sub: Subaccount) => {
    await applyChange(sub, { validada: true });
    toast.success(`Subcuenta "${sub.nombre}" validada`);
  };
  const onSuspend = async (sub: Subaccount) => {
    await applyChange(sub, { estado: "Pausada" });
    toast.success(`Subcuenta "${sub.nombre}" suspendida`);
  };
  const onReactivate = async (sub: Subaccount) => {
    await applyChange(sub, { estado: "Activa" });
    toast.success(`Subcuenta "${sub.nombre}" reactivada`);
  };
  const onRemove = (sub: Subaccount) => setSubARemove(sub);
  const confirmRemove = async () => {
    if (!subARemove) return;
    try {
      await deleteSubaccount(legajo, subARemove.id);
      await queryClient.invalidateQueries({ queryKey: ["subcuentas", legajo] });
      toast.success("Subcuenta eliminada");
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setSubARemove(null);
    }
  };

  const save = async () => {
    if (!form.nombre.trim() || !form.email.trim()) {
      setErr("Nombre y email son obligatorios.");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await createSubaccount(legajo, {
        nombre: form.nombre,
        apellido: form.apellido,
        email: form.email,
        cbu: form.cbu,
        tipo: form.tipo,
        estado: form.estado,
      });
      await queryClient.invalidateQueries({ queryKey: ["subcuentas", legajo] });
      setOpen(false);
      setForm({
        nombre: "",
        apellido: "",
        email: "",
        cbu: "",
        tipo: "Operativa",
        estado: "Activa",
      });
    } catch (e) {
      setErr(userMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const activas = subaccounts.filter((s) => s.estado === "Activa").length;
  const validadas = subaccounts.filter((s) => s.validada).length;
  const inputCls =
    "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20";
  const field = (label: string, control: React.ReactNode) => (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-foreground/80">{label}</span>
      {control}
    </label>
  );

  return (
    <>
      <CustomerSection
        titulo="Subcuentas y CVUs"
        loading={query.isLoading}
        error={query.isError ? query.error : null}
        onRetry={() => query.refetch()}
        vacio={!query.isLoading && (query.data?.length ?? 0) === 0}
        vacioMensaje="Este cliente todavía no tiene subcuentas"
        actions={
          <>
            <button
              type="button"
              onClick={onEximirCuit}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Ban size={14} /> Eximir CUIT principal
            </button>
            <button
              type="button"
              onClick={() => setMasivaOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              <FileUp size={14} /> Carga masiva
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-moli-red-dark"
            >
              <Plus size={14} /> Cargar subcuenta
            </button>
          </>
        }
      >
        <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>
            CVUs{" "}
            <span className="font-medium tabular-nums text-foreground">{totalSubaccounts}</span>
          </span>
          <span>
            Activas <span className="font-medium tabular-nums text-foreground">{activas}</span>
          </span>
          <span>
            Validadas <span className="font-medium tabular-nums text-foreground">{validadas}</span>
          </span>
        </div>

        <TableSubaccounts
          rows={query.data ?? []}
          onVerDetalles={onVerDetails}
          onValidar={onValidate}
          onSuspender={onSuspend}
          onReactivar={onReactivate}
          onEliminar={onRemove}
        />
      </CustomerSection>

      {subDetail && (
        <SubaccountDetailModal
          subcuenta={subDetail}
          legajo={legajo}
          onClose={() => setSubDetail(null)}
          onValidar={onValidate}
          onSuspender={onSuspend}
          onReactivar={onReactivate}
          onEliminar={onRemove}
        />
      )}

      <ConfirmDialog
        open={!!subARemove}
        title="Eliminar subcuenta"
        message={`¿Estás seguro de eliminar la subcuenta "${subARemove?.nombre}"? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        onConfirm={confirmRemove}
        onClose={() => setSubARemove(null)}
      />

      <BulkSubaccountsUpload
        open={masivaOpen}
        legajo={legajo}
        onClose={() => setMasivaOpen(false)}
        onDone={() => {
          setMasivaOpen(false);
          queryClient.invalidateQueries({ queryKey: ["subcuentas", legajo] });
        }}
      />

      {open && (
        <FormDialog
          open
          onClose={() => {
            setOpen(false);
            setErr(null);
          }}
          title="Cargar subcuenta"
          description={`Nueva subcuenta del legajo ${legajo}`}
          onSubmit={() => void save()}
          submitLabel={saving ? "Guardando…" : "Guardar"}
          isSubmitting={saving}
        >
          {err && (
            <ErrorNotice className="mb-3">
              <span>{err}</span>
            </ErrorNotice>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field(
              "Nombre *",
              <input
                className={inputCls}
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              />,
            )}
            {field(
              "Apellido",
              <input
                className={inputCls}
                value={form.apellido}
                onChange={(e) => setForm({ ...form, apellido: e.target.value })}
              />,
            )}
            {field(
              "Email *",
              <input
                type="email"
                className={inputCls}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />,
            )}
            {field(
              "CVU",
              <input
                className={`${inputCls} font-mono`}
                inputMode="numeric"
                placeholder="22 dígitos"
                value={form.cbu}
                onChange={(e) => setForm({ ...form, cbu: e.target.value })}
              />,
            )}
            {field(
              "Tipo",
              <select
                className={inputCls}
                value={form.tipo}
                onChange={(e) => setForm({ ...form, tipo: e.target.value as SubaccountKind })}
              >
                <option value="Operativa">Operativa</option>
                <option value="Recaudacion">Recaudación</option>
                <option value="Garantias">Garantías</option>
                <option value="Sueldos">Sueldos</option>
              </select>,
            )}
            {field(
              "Estado",
              <select
                className={inputCls}
                value={form.estado}
                onChange={(e) => setForm({ ...form, estado: e.target.value as SubaccountStatus })}
              >
                <option value="Activa">Activa</option>
                <option value="Pausada">Pausada</option>
              </select>,
            )}
          </div>
        </FormDialog>
      )}
    </>
  );
}
