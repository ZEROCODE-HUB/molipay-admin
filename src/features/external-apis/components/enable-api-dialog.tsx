import { useState } from "react";
import { Check, Search } from "lucide-react";
import { toast } from "sonner";
import { useDebouncedValue } from "@/shared/hooks/use-debounced-value";
import { userMessage } from "@/shared/lib/errors";
import { FormDialog } from "@/shared/ui/form-dialog";
import { Label } from "@/shared/ui/form-controls";
import { useApiClientOptions, useExternalApiActions } from "../external-apis.hooks";
import { INTEGRATION_STATUS_LABEL } from "../external-apis.rules";
import type { ApiClientOption } from "../external-apis.types";

/** Se puede habilitar si no tiene integracion, la tiene pendiente o revocada. */
const canEnable = (c: ApiClientOption) =>
  c.apiStatus == null || c.apiStatus === "pending_validation" || c.apiStatus === "revoked";

/**
 * Habilitar la API a un cliente desde el backoffice: queda aprobada en
 * Homologacion y la empresa genera sus llaves en el portal.
 */
export function EnableApiDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { enableApi } = useExternalApiActions();
  const [q, setQ] = useState("");
  const search = useDebouncedValue(q, 250);
  const [selected, setSelected] = useState<ApiClientOption | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clients = useApiClientOptions(search, open);

  const close = () => {
    setQ("");
    setSelected(null);
    setNote("");
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!selected) return setError("Elegí un cliente.");
    setSaving(true);
    setError(null);
    try {
      await enableApi(selected.legajo, note.trim() || undefined);
      toast.success(
        `API habilitada para ${selected.name}. Ya puede generar sus llaves de Homologación.`,
      );
      close();
    } catch (e) {
      setError(userMessage(e, "No se pudo habilitar la API."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={close}
      title="Habilitar API a un cliente"
      description="Queda aprobada en Homologación (pruebas, sin dinero real). La empresa genera su API key y su Secret Key en el portal; Producción se aprueba cuando pida el pase."
      submitLabel="Habilitar API"
      onSubmit={() => void submit()}
      isSubmitting={saving}
      size="lg"
    >
      <div>
        <Label htmlFor="api-cli-q">Cliente</Label>
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="api-cli-q"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, legajo o CUIT"
            className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <ul className="mt-2 max-h-64 overflow-auto rounded-xl border p-1">
          {clients.isLoading ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">Buscando…</li>
          ) : (clients.data ?? []).length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              No hay clientes que coincidan.
            </li>
          ) : (
            clients.data!.map((c) => {
              const enabled = canEnable(c);
              const active = selected?.legajo === c.legajo;
              return (
                <li key={c.legajo}>
                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => setSelected(c)}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      active ? "bg-primary/10" : "hover:bg-muted"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {c.legajo} · CUIT {c.taxId} · {c.merchants} comercio
                        {c.merchants === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {c.apiStatus ? INTEGRATION_STATUS_LABEL[c.apiStatus] : "Sin API"}
                    </span>
                    {active && <Check size={14} className="shrink-0 text-primary" />}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
      <div>
        <Label htmlFor="api-cli-note">Nota (opcional)</Label>
        <input
          id="api-cli-note"
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ej.: integración con su ERP, aprobado por Compliance"
          className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </FormDialog>
  );
}
