import { useConfirm } from "@/shared/ui/confirm-provider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  QK_REGISTRIES,
  confirmRegistry,
  descartarRegistry,
  exportRegistryTxt,
  listErrorsRegistry,
  listRegistriesIibb,
  type RegistryIibb,
} from "@/features/taxes/iibb-registry.supabase";
import { useTaxesForAssignment } from "@/features/taxes/taxes.hooks";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { userMessage } from "@/shared/lib/errors";
import { Badge } from "@/shared/ui/badge";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { createZip } from "@/shared/lib/zip-store";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { CheckCircle2, Download, Search, X } from "lucide-react";
import { Input } from "@/shared/ui/form-controls";
import { downloadErrors, n } from "@/features/taxes/iibb-registry.rules";
import {
  download as downloadBlob,
  periodLabel,
  selectCls,
} from "@/features/taxes/tax-reports.rules";
import { fmtCreacion as dateHour } from "@/features/taxes/tax-reports.rules";
import { RegistryDetail } from "./registry-detail";

// ---------------------------------------------------------------------------
// Lista de padrones
// ---------------------------------------------------------------------------

export function RegistriesIibbTable({
  puedeEditar: canEdit,
  limite: limit,
  vacio: empty = "Todavía no hay padrones cargados.",
}: {
  puedeEditar: boolean;
  /** Muestra solo las ultimas N cargas, sin filtros ni paginado. */
  limite?: number;
  vacio?: string;
}) {
  const q = useQuery({
    queryKey: QK_REGISTRIES,
    queryFn: listRegistriesIibb,
    // Mientras haya una carga en curso, refrescar el progreso.
    refetchInterval: (query) =>
      (query.state.data ?? []).some((p) => p.estado === "Cargando") ? 3000 : false,
  });
  const { rows: taxes } = useTaxesForAssignment();
  const [detail, setDetail] = useState<RegistryIibb | null>(null);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("");
  const [status, setStatus] = useState("");
  const all = useMemo(() => q.data ?? [], [q.data]);
  const periods = useMemo(
    () => [...new Set(all.map((p) => p.periodo).filter((x): x is string => !!x))].sort().reverse(),
    [all],
  );
  const statuses = useMemo(() => [...new Set(all.map((p) => p.estado))], [all]);
  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    return all
      .filter((p) => !period || p.periodo === period)
      .filter((p) => !status || p.estado === status)
      .filter(
        (p) =>
          !text ||
          [p.nombre, p.archivo, p.organismo ?? ""].some((v) => v.toLowerCase().includes(text)),
      );
  }, [all, search, period, status]);
  const hasFilters = !!(search || period || status);

  // Version por organismo y periodo (v1, v2...), igual que los reportes.
  const versiones = useMemo(() => {
    const m = new Map<string, number>();
    const grupos = new Map<string, RegistryIibb[]>();
    for (const p of q.data ?? []) {
      if (!["Borrador", "Vigente", "Reemplazado"].includes(p.estado)) continue;
      const k = `${p.organismo}|${p.periodo}`;
      grupos.set(k, [...(grupos.get(k) ?? []), p]);
    }
    for (const list of grupos.values()) {
      list
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .forEach((p, i) => m.set(p.id, i + 1));
    }
    return m;
  }, [q.data]);
  const codeTax = useMemo(() => new Map(taxes.map((i) => [i.id, i.codigo])), [taxes]);

  const versionCelda = (p: RegistryIibb) => {
    const v = versiones.get(p.id);
    if (p.estado === "Cargando") return <Badge tone="warn">cargando {p.progreso}%</Badge>;
    if (p.estado === "Error") return <Badge tone="danger">error</Badge>;
    if (!v) return <span className="text-muted-foreground">—</span>;
    if (p.estado === "Vigente") return <Badge tone="success">v{v} vigente</Badge>;
    if (p.estado === "Reemplazado") return <Badge tone="neutral">v{v} reemplazada</Badge>;
    return <Badge tone="warn">v{v} borrador</Badge>;
  };
  const siNo = (v: boolean) =>
    v ? <Badge tone="success">Sí</Badge> : <Badge tone="neutral">No</Badge>;

  const columns: Column<RegistryIibb>[] = [
    {
      key: "periodo",
      label: "Periodo",
      render: (p) => <span className="font-mono tabular-nums">{p.periodo ?? "—"}</span>,
    },
    {
      key: "impuesto",
      label: "Impuesto",
      render: (p) => (
        <span className="font-mono text-xs">
          {(p.impuestoId && codeTax.get(p.impuestoId)) || "IIBB"}
        </span>
      ),
    },
    {
      key: "archivo",
      label: "Archivo",
      render: (p) => (
        <div className="min-w-0">
          <div className="truncate">{p.archivo || "Sin archivo"}</div>
          <div className="text-[11px] text-muted-foreground truncate">
            {p.organismo ?? "—"} · {p.nombre}
          </div>
        </div>
      ),
    },
    { key: "tramo", label: "Tramo", render: () => "Mensual" },
    { key: "version", label: "Versión", render: versionCelda },
    {
      key: "filasValidas",
      label: "Registros",
      render: (p) => <span className="font-mono tabular-nums">{n(p.filasValidas)}</span>,
    },
    {
      key: "createdAt",
      label: "Creación",
      render: (p) => <span className="text-xs whitespace-nowrap">{dateHour(p.createdAt)}</span>,
    },
    {
      key: "confirmado",
      label: "Presentado",
      render: (p) => siNo(p.estado === "Vigente" || p.estado === "Reemplazado"),
    },
  ];

  const txtDe = async (p: RegistryIibb) => {
    const id = toast.loading("Armando el TXT del padrón…");
    try {
      const content = await exportRegistryTxt(p, (k) =>
        toast.loading(`Armando el TXT del padrón… ${n(k)} CUITs`, { id }),
      );
      toast.dismiss(id);
      return content;
    } catch (e) {
      toast.error(userMessage(e), { id });
      throw e;
    }
  };
  const nameFile = (p: RegistryIibb) =>
    `padron-${(p.organismo ?? "iibb").toLowerCase()}-${p.periodo ?? "sin-periodo"}-v${versiones.get(p.id) ?? 0}`;

  const downloadTxt = async (p: RegistryIibb) => {
    if (p.filasValidas === 0) return toast.info("El padrón no tiene CUITs cargados.");
    const content = await txtDe(p).catch(() => null);
    if (content)
      downloadBlob(`${nameFile(p)}.txt`, new Blob([content], { type: "text/plain;charset=utf-8" }));
  };

  const downloadZip = async (p: RegistryIibb) => {
    if (p.filasValidas === 0 && p.filasError === 0) return toast.info("El padrón no tiene datos.");
    try {
      const files: { nombre: string; contenido: string }[] = [];
      if (p.filasValidas > 0) {
        const content = await txtDe(p);
        files.push({ nombre: `${nameFile(p)}.txt`, contenido: content });
      }
      if (p.filasError > 0) {
        const errs = await listErrorsRegistry(p.id);
        files.push({
          nombre: `${nameFile(p)}-errores.csv`,
          contenido:
            "\ufeffLínea;Motivo;Contenido\n" +
            errs
              .map((e) =>
                [e.linea, e.motivo, e.contenido]
                  .map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`)
                  .join(";"),
              )
              .join("\n"),
        });
      }
      downloadBlob(`${nameFile(p)}.zip`, createZip(files));
    } catch (e) {
      toast.error(userMessage(e));
    }
  };

  const actions = (p: RegistryIibb) => (
    <div className="flex items-center gap-3 text-xs font-medium text-primary">
      <button type="button" className="hover:underline" onClick={() => setDetail(p)}>
        Ver
      </button>
      <button type="button" className="hover:underline" onClick={() => void downloadTxt(p)}>
        TXT
      </button>
      <button type="button" className="hover:underline" onClick={() => void downloadZip(p)}>
        ZIP
      </button>
    </div>
  );

  return (
    <>
      {q.isError && <p className="mb-3 text-sm text-red-600">{userMessage(q.error)}</p>}
      {!limit && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3">
          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre o archivo"
              className="pl-8"
              aria-label="Buscar padrón"
            />
          </div>
          <select
            className={selectCls}
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Período"
          >
            <option value="">Todos los períodos</option>
            {periods.map((x) => (
              <option key={x} value={x}>
                {periodLabel(x)}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Estado"
          >
            <option value="">Todos los estados</option>
            {statuses.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPeriod("");
                setStatus("");
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <X size={12} /> Limpiar
            </button>
          )}
        </div>
      )}
      <DataTable
        columns={columns}
        data={limit ? all.slice(0, limit) : filtered}
        loading={q.isLoading}
        keyExtractor={(p) => p.id}
        pageSize={limit ?? 10}
        showDownloadButton={false}
        showGlobalFilter={false}
        dateFilterColumns={[]}
        emptyMessage={hasFilters ? "No hay padrones con esos filtros." : empty}
        actions={actions}
      />
      {detail && (
        <RegistryDetailDialog p={detail} puedeEditar={canEdit} onClose={() => setDetail(null)} />
      )}
    </>
  );
}

/**
 * Detalle de un padron con sus acciones: confirmar un borrador, eliminar uno
 * que no quedo vigente y bajar los errores de lectura.
 */
export function RegistryDetailDialog({
  p,
  puedeEditar: canEdit,
  onClose,
}: {
  p: RegistryIibb;
  puedeEditar: boolean;
  onClose: () => void;
}) {
  const askConfirm = useConfirm();
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: QK_REGISTRIES });

  const remove = async () => {
    const ok = await askConfirm({
      title: "Eliminar padrón",
      message: `¿Eliminar "${p.nombre}"? Se borran sus ${n(p.filasValidas)} filas.`,
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await descartarRegistry(p.id);
      toast.success("Padrón eliminado.");
      refresh();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    }
  };

  const confirm = async () => {
    try {
      const r = await confirmRegistry(p.id);
      toast.success(
        r.reemplazado
          ? `Padrón ${p.periodo} vigente. El anterior quedó como Reemplazado.`
          : `Padrón ${p.periodo} vigente.`,
      );
      refresh();
      onClose();
    } catch (e) {
      toast.error(userMessage(e));
    }
  };

  return (
    <RegistryDetail
      p={p}
      onClose={onClose}
      acciones={
        <>
          {p.filasError > 0 && (
            <BtnOutline onClick={() => void downloadErrors(p)}>
              <Download size={14} /> Errores
            </BtnOutline>
          )}
          {canEdit && !["Vigente", "Reemplazado"].includes(p.estado) && (
            <BtnOutline className="text-red-600" onClick={() => void remove()}>
              Eliminar
            </BtnOutline>
          )}
          {p.estado === "Borrador" && canEdit && (
            <BtnPrimary onClick={() => void confirm()}>
              <CheckCircle2 size={14} /> Confirmar carga
            </BtnPrimary>
          )}
        </>
      }
    />
  );
}
