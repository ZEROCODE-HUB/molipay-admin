import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Input, Label, Select } from "@/shared/ui/form-controls";
import { ErrorNotice } from "@/shared/ui/error-notice";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import {
  createTestLink,
  createTestMerchant,
  getMerchantTemplate,
  listTestMerchants,
  simulateTestPayment,
} from "@/features/payment-links/batch-test.supabase";

type MerchantResult = {
  nombre: string;
  siteId?: string;
  ok: number;
  failed: number;
  total: number;
  error?: string;
  lastError?: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const randomAmount = (min: number, max: number) => round2(min + Math.random() * (max - min));

/**
 * Prueba masiva: crea N comercios nuevos copiando un comercio modelo (cliente, rubro,
 * nivel y banderas activas, con un site ID nuevo y unico) y en cada uno hace M pagos de link con montos al azar,
 * por la misma ruta de simulacion que el checkout. Termina en el pago: los lotes se
 * arman despues con el flujo normal.
 */
export function BulkTestModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const merchants = useQuery({ queryKey: ["batch-test", "merchants"], queryFn: listTestMerchants });
  const [templateId, setTemplateId] = useState("");
  const [count, setCount] = useState("3");
  const [ops, setOps] = useState("5");
  const [min, setMin] = useState("1000");
  const [max, setMax] = useState("50000");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<MerchantResult[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: "" });
  const cancel = useRef(false);

  const nCount = Math.floor(Number(count));
  const nOps = Math.floor(Number(ops));
  const nMin = Number(min);
  const nMax = Number(max);
  const invalid =
    !templateId ||
    !(nCount >= 1 && nCount <= 50) ||
    !(nOps >= 1 && nOps <= 100) ||
    !(nMin > 0 && nMax >= nMin);

  const run = async () => {
    setRunning(true);
    setDone(false);
    setError(null);
    setResults([]);
    cancel.current = false;
    const stamp = new Date().toISOString().replace(/\D/g, "").slice(2, 12);
    const total = nCount * nOps;
    let step = 0;
    try {
      const template = await getMerchantTemplate(templateId);
      if (template.brands.length === 0)
        throw new Error("El comercio modelo no tiene banderas activas para copiar.");

      for (let i = 1; i <= nCount && !cancel.current; i++) {
        const nombre = `Prueba ${stamp} #${i}`;
        const res: MerchantResult = { nombre, ok: 0, failed: 0, total: 0 };
        setProgress({ current: step, total, label: `Creando ${nombre}` });
        let created: Awaited<ReturnType<typeof createTestMerchant>>;
        try {
          created = await createTestMerchant(template, nombre);
        } catch (e) {
          res.error = userMessage(e);
          res.failed = nOps;
          step += nOps;
          setResults((r) => [...r, res]);
          continue;
        }
        res.siteId = created.siteId;
        setResults((r) => [...r, res]);

        for (let j = 1; j <= nOps && !cancel.current; j++) {
          step++;
          setProgress({ current: step, total, label: `${nombre}: operación ${j} de ${nOps}` });
          const brand = created.brands[(j - 1) % created.brands.length];
          const monto = randomAmount(nMin, nMax);
          const ref = `TEST-MASIVA-${stamp}-${i}-${j}`;
          try {
            const link = await createTestLink({
              merchant: created.merchant,
              brand,
              products: [],
              monto,
              reference: ref,
            });
            const pay = await simulateTestPayment({
              code: link.code,
              brandId: brand.id,
              monto,
              siteTransactionId: ref,
            });
            res.ok++;
            res.total = round2(res.total + pay.amount);
          } catch (e) {
            res.failed++;
            res.lastError = userMessage(e);
          }
          setResults((r) => r.map((x) => (x.nombre === nombre ? { ...res } : x)));
        }
      }
      setProgress((p) => ({ ...p, current: cancel.current ? p.current : total, label: "" }));
      setDone(true);
      void qc.invalidateQueries();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setRunning(false);
    }
  };

  const okOps = results.reduce((a, r) => a + r.ok, 0);
  const failedOps = results.reduce((a, r) => a + r.failed, 0);
  const cobrado = results.reduce((a, r) => a + r.total, 0);
  const pct = progress.total ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <Modal open onClose={onClose} dismissible={!running} size="lg">
      <ModalHeader
        title="Prueba masiva de comercios"
        description="Crea varios comercios y hace pagos de link en cada uno, hasta el pago"
        onClose={running ? undefined : onClose}
      />
      <ModalBody>
        <div className="space-y-4 text-sm">
          <div>
            <Label htmlFor="bt-template">Comercio modelo</Label>
            <Select
              id="bt-template"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              disabled={running}
            >
              <option value="">
                {merchants.isLoading ? "Cargando comercios…" : "Elegí un comercio activo…"}
              </option>
              {(merchants.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre} · {m.legajo}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Los comercios nuevos copian su cliente, rubro, nivel y banderas activas. Cada uno
              recibe un site ID nuevo y único.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="bt-count">Comercios</Label>
              <Input
                id="bt-count"
                type="number"
                min={1}
                max={50}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                disabled={running}
              />
            </div>
            <div>
              <Label htmlFor="bt-ops">Operaciones por comercio</Label>
              <Input
                id="bt-ops"
                type="number"
                min={1}
                max={100}
                value={ops}
                onChange={(e) => setOps(e.target.value)}
                disabled={running}
              />
            </div>
            <div>
              <Label htmlFor="bt-min">Monto mínimo</Label>
              <Input
                id="bt-min"
                type="number"
                min={1}
                value={min}
                onChange={(e) => setMin(e.target.value)}
                disabled={running}
              />
            </div>
            <div>
              <Label htmlFor="bt-max">Monto máximo</Label>
              <Input
                id="bt-max"
                type="number"
                min={1}
                value={max}
                onChange={(e) => setMax(e.target.value)}
                disabled={running}
              />
            </div>
          </div>
          {!invalid && (
            <p className="text-xs text-muted-foreground">
              Se van a crear {nCount} comercio{nCount === 1 ? "" : "s"} y {nCount * nOps} pagos
              aprobados (simulados, sin pasar por Payway), alternando las banderas del modelo.
            </p>
          )}

          {(running || done) && (
            <div className="space-y-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{running ? progress.label : cancel.current ? "Cancelado" : "Terminado"}</span>
                <span className="tabular-nums">
                  {progress.current} de {progress.total}
                </span>
              </div>
            </div>
          )}

          {results.length > 0 && (
            <div className="overflow-hidden rounded-md border">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-left">Comercio</th>
                    <th className="px-3 py-2 text-right">Pagos OK</th>
                    <th className="px-3 py-2 text-right">Con error</th>
                    <th className="px-3 py-2 text-right">Cobrado</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.nombre}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          {r.error || r.failed > 0 ? (
                            <XCircle size={12} className="text-red-600" />
                          ) : (
                            <CheckCircle2 size={12} className="text-emerald-600" />
                          )}
                          {r.nombre}
                          {r.siteId && (
                            <span className="font-mono text-muted-foreground">
                              · site {r.siteId}
                            </span>
                          )}
                        </div>
                        {(r.error ?? r.lastError) && (
                          <div className="mt-0.5 text-[11px] text-red-700">
                            {r.error ?? r.lastError}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.ok}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.failed}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.total)}</td>
                    </tr>
                  ))}
                  <tr className="font-medium">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{okOps}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{failedOps}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(cobrado)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {done && (
            <p className="text-xs text-muted-foreground">
              Los pagos quedan aprobados como ventas de Link de Pago. Para seguir el flujo, cargá o
              simulá la liquidación de Payway y armá los lotes como siempre.
            </p>
          )}
          {error && <ErrorNotice>{error}</ErrorNotice>}
        </div>
      </ModalBody>
      <ModalFooter>
        {running ? (
          <BtnOutline onClick={() => (cancel.current = true)}>Cancelar</BtnOutline>
        ) : (
          <BtnOutline onClick={onClose}>Cerrar</BtnOutline>
        )}
        <BtnPrimary onClick={() => void run()} disabled={running || invalid}>
          {running && <Loader2 size={14} className="animate-spin" />}
          {done ? "Correr de nuevo" : "Iniciar prueba"}
        </BtnPrimary>
      </ModalFooter>
    </Modal>
  );
}
