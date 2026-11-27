import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal, ModalBody, ModalHeader } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { LoadingLines } from "@/shared/ui/table-skeleton";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { listProgrammedBatches } from "@/features/payment-links/batches.supabase";
import type { BatchCredit } from "@/infrastructure/supabase/legacy/types";
import { establishmentDeBatch } from "@/features/payment-links/credits.supabase";
import { generateCsvSettlementTestForBrand } from "@/features/payment-links/settlements-parse";

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * CSV de liquidacion de prueba por bandera: junta todos los lotes Programados de esa
 * bandera (de todos los comercios) en un solo archivo, una fila por lote con el
 * establecimiento de su comercio. Se sube despues con "Subir CSV de Payway".
 */
export function BrandCsvDialog({
  onClose,
  merchantIds,
}: {
  onClose: () => void;
  /** Solo los lotes de estos comercios (p. ej. los de una prueba masiva). */
  merchantIds?: string[];
}) {
  const q = useQuery({ queryKey: ["lotes", "programados"], queryFn: listProgrammedBatches });
  const [busy, setBusy] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, BatchCredit[]>();
    const only = merchantIds ? new Set(merchantIds) : null;
    for (const b of (q.data ?? []).filter((x) => !only || only.has(x.comercioId)))
      map.set(b.bandera, [...(map.get(b.bandera) ?? []), b]);
    return [...map.entries()]
      .map(([bandera, batches]) => ({
        bandera,
        batches,
        comercios: new Set(batches.map((b) => b.comercioId)).size,
        bruto: batches.reduce((a, b) => a + b.importeBruto, 0),
      }))
      .sort((a, b) => a.bandera.localeCompare(b.bandera));
  }, [q.data, merchantIds]);

  const all = useMemo(
    () => ({
      bandera: "Todas las banderas",
      batches: groups.flatMap((g) => g.batches),
      comercios: new Set(groups.flatMap((g) => g.batches.map((b) => b.comercioId))).size,
      bruto: groups.reduce((a, g) => a + g.bruto, 0),
    }),
    [groups],
  );

  const downloadBrand = async (g: (typeof groups)[number]) => {
    setBusy(g.bandera);
    try {
      const withEst = await Promise.all(
        g.batches.map(async (b) => {
          const est = await establishmentDeBatch(b.id).catch(() => null);
          return {
            codigo: b.codigo,
            fecha: b.fecha,
            bandera: b.bandera,
            importeBruto: b.importeBruto,
            tasaPaywayPct: Number(b.tasaPaywayPct) || 0,
            impuestos: b.impuestos,
            costoPaywayPagoUnico: b.costoPaywayPagoUnico,
            establecimiento: est?.establecimiento?.trim() || b.comercio?.siteId?.trim() || "",
          };
        }),
      );
      const missing = withEst.filter((b) => !b.establecimiento).length;
      const ready = withEst.filter((b) => b.establecimiento);
      if (ready.length === 0) {
        toast.error("Ningún lote tiene establecimiento o site ID.");
        return;
      }
      if (missing > 0)
        toast.warning(`${missing} lote(s) sin establecimiento ni site ID quedaron afuera.`);
      const csv = generateCsvSettlementTestForBrand(g.bandera, ready);
      download(csv.filename, csv.contenido);
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={onClose}>
      <ModalHeader
        title="Descargar CSV de prueba"
        description={
          merchantIds
            ? "Un archivo por bandera con los lotes Programados de los comercios de la prueba"
            : "Un archivo por bandera con todos sus lotes Programados, de todos los comercios"
        }
        onClose={onClose}
      />
      <ModalBody>
        {q.isLoading ? (
          <LoadingLines label="Cargando lotes programados…" />
        ) : q.isError ? (
          <p className="text-sm text-red-700">{userMessage(q.error)}</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay lotes Programados. Hacé pagos de link (por ejemplo con «Prueba masiva») y volvé.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-foreground">Todo junto</div>
                <div className="text-xs text-muted-foreground">
                  {all.batches.length} lote{all.batches.length === 1 ? "" : "s"} de {groups.length}{" "}
                  bandera{groups.length === 1 ? "" : "s"} · {all.comercios} comercio
                  {all.comercios === 1 ? "" : "s"} ·{" "}
                  <span className="font-mono tabular-nums">{formatMoney(all.bruto)}</span>
                </div>
              </div>
              <BtnPrimary onClick={() => void downloadBrand(all)} disabled={busy !== null}>
                {busy === all.bandera ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Descargar todo
              </BtnPrimary>
            </div>
            <ul className="divide-y rounded-lg border border-border">
              {groups.map((g) => (
                <li key={g.bandera} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-foreground">{g.bandera}</div>
                    <div className="text-xs text-muted-foreground">
                      {g.batches.length} lote{g.batches.length === 1 ? "" : "s"} · {g.comercios}{" "}
                      comercio{g.comercios === 1 ? "" : "s"} ·{" "}
                      <span className="font-mono tabular-nums">{formatMoney(g.bruto)}</span>
                    </div>
                  </div>
                  <BtnOutline onClick={() => void downloadBrand(g)} disabled={busy !== null}>
                    {busy === g.bandera ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Download size={14} />
                    )}
                    Descargar CSV
                  </BtnOutline>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Cada fila es un lote: fecha de pago, marca, establecimiento (site ID del comercio),
              bruto, arancel e impuestos de Payway y neto. «Descargar todo» junta todas las banderas
              en un solo archivo. Subilo con «Subir CSV de Payway».
            </p>
          </div>
        )}
      </ModalBody>
    </Modal>
  );
}
