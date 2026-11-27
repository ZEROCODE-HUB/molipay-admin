import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, Loader2, Search, XCircle } from "lucide-react";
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
  listTestBrands,
  listTestMerchants,
  simulateTestPayment,
  type TestBrand,
  type TestMerchant,
} from "@/features/payment-links/batch-test.supabase";
import { Segmented } from "@/shared/ui/segmented";
import { BrandCsvDialog } from "./brand-csv-dialog";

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

// Nombres de comercio de prueba: rubro + nombre, sin repetir dentro de una corrida.
const KINDS = [
  "Panadería",
  "Ferretería",
  "Librería",
  "Farmacia",
  "Almacén",
  "Verdulería",
  "Kiosco",
  "Pinturería",
  "Óptica",
  "Veterinaria",
  "Heladería",
  "Carnicería",
  "Bazar",
  "Lavandería",
  "Gomería",
  "Florería",
  "Juguetería",
  "Perfumería",
  "Zapatería",
  "Cafetería",
];
const NAMES = [
  "La Esquina",
  "Don Carlos",
  "El Progreso",
  "San Martín",
  "Los Andes",
  "La Estrella",
  "El Sol",
  "Santa Rita",
  "La Familia",
  "Del Centro",
  "El Puente",
  "Las Rosas",
  "Mi Barrio",
  "La Placita",
  "El Faro",
  "Belgrano",
  "La Victoria",
  "Del Parque",
  "El Roble",
  "La Amistad",
];

function merchantNames(count: number): string[] {
  const all = KINDS.flatMap((k) => NAMES.map((n) => `${k} ${n}`));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, count);
}
const randomAmount = (min: number, max: number) => round2(min + Math.random() * (max - min));

/**
 * Prueba masiva: crea N comercios nuevos copiando un comercio modelo (cliente, rubro,
 * nivel y banderas activas, con un site ID nuevo y unico) o reutiliza comercios elegidos,
 * y en cada uno hace M pagos de link con montos al azar,
 * por la misma ruta de simulacion que el checkout. Termina en el pago: los lotes se
 * arman despues con el flujo normal.
 */
export function BulkTestModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const merchants = useQuery({ queryKey: ["batch-test", "merchants"], queryFn: listTestMerchants });
  const [mode, setMode] = useState<"nuevos" | "existentes">("nuevos");
  const [templateId, setTemplateId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [runMerchantIds, setRunMerchantIds] = useState<string[]>([]);
  const [csvOpen, setCsvOpen] = useState(false);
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
  const targets = mode === "nuevos" ? nCount : picked.length;
  const invalid =
    (mode === "nuevos" ? !templateId || !(nCount >= 1 && nCount <= 50) : picked.length === 0) ||
    !(nOps >= 1 && nOps <= 100) ||
    !(nMin > 0 && nMax >= nMin);

  const run = async () => {
    setRunning(true);
    setDone(false);
    setError(null);
    setResults([]);
    setRunMerchantIds([]);
    cancel.current = false;
    const stamp = new Date().toISOString().replace(/\D/g, "").slice(2, 12);
    const names = merchantNames(nCount);
    const existing = (merchants.data ?? []).filter((m) => picked.includes(m.id));
    const total = targets * nOps;
    let step = 0;
    try {
      const template = mode === "nuevos" ? await getMerchantTemplate(templateId) : null;
      if (template && template.brands.length === 0)
        throw new Error("El comercio modelo no tiene banderas activas para copiar.");

      for (let i = 1; i <= targets && !cancel.current; i++) {
        const nombre = template ? names[i - 1] : existing[i - 1].nombre;
        const res: MerchantResult = { nombre, ok: 0, failed: 0, total: 0 };
        setProgress({
          current: step,
          total,
          label: template ? `Creando ${nombre}` : `Preparando ${nombre}`,
        });
        let created: { merchant: TestMerchant; brands: TestBrand[]; siteId?: string };
        try {
          if (template) {
            created = await createTestMerchant(template, nombre);
          } else {
            const merchant = existing[i - 1];
            const brands = await listTestBrands(merchant.id);
            if (brands.length === 0) throw new Error("El comercio no tiene banderas activas.");
            created = { merchant, brands };
          }
        } catch (e) {
          res.error = userMessage(e);
          res.failed = nOps;
          step += nOps;
          setResults((r) => [...r, res]);
          continue;
        }
        res.siteId = created.siteId;
        setResults((r) => [...r, res]);
        setRunMerchantIds((ids) => [...ids, created.merchant.id]);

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
        description="Pagos de link en varios comercios, nuevos o existentes, hasta el pago"
        onClose={running ? undefined : onClose}
      />
      <ModalBody>
        <div className="space-y-4 text-sm">
          <Segmented
            value={mode}
            onChange={(k) => !running && setMode(k)}
            options={[
              { key: "nuevos", label: "Crear comercios nuevos" },
              {
                key: "existentes",
                label: "Usar comercios existentes",
                count: picked.length || undefined,
              },
            ]}
          />

          {mode === "nuevos" ? (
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
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <Label>Comercios ({picked.length} elegidos)</Label>
                {picked.length > 0 && !running && (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => setPicked([])}
                  >
                    Quitar todos
                  </button>
                )}
              </div>
              <div className="relative mb-2">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  className="pl-9"
                  placeholder="Buscar por nombre o legajo"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  disabled={running}
                />
              </div>
              <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
                {merchants.isLoading ? (
                  <li className="px-3 py-2 text-xs text-muted-foreground">Cargando comercios…</li>
                ) : (
                  (merchants.data ?? [])
                    .filter((m) =>
                      `${m.nombre} ${m.legajo}`.toLowerCase().includes(search.trim().toLowerCase()),
                    )
                    .map((m) => (
                      <li key={m.id}>
                        <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs hover:bg-muted/50">
                          <input
                            type="checkbox"
                            className="accent-primary"
                            checked={picked.includes(m.id)}
                            disabled={running}
                            onChange={() =>
                              setPicked((p) =>
                                p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id],
                              )
                            }
                          />
                          <span className="min-w-0 flex-1 truncate text-foreground">
                            {m.nombre}
                          </span>
                          <span className="font-mono text-muted-foreground">{m.legajo}</span>
                        </label>
                      </li>
                    ))
                )}
              </ul>
              <p className="mt-1 text-xs text-muted-foreground">
                Se usan tal cual, con sus banderas activas y su site ID.
              </p>
            </div>
          )}

          <div className={`grid gap-3 ${mode === "nuevos" ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
            {mode === "nuevos" && (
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
            )}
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
              {mode === "nuevos"
                ? `Se van a crear ${nCount} comercio${nCount === 1 ? "" : "s"} y ${nCount * nOps} pagos`
                : `Se van a hacer ${targets * nOps} pagos en ${targets} comercio${targets === 1 ? "" : "s"}`}{" "}
              aprobados (simulados, sin pasar por Payway), alternando las banderas de cada comercio.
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2.5">
              <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                Los pagos quedan aprobados como ventas de Link de Pago. Bajá el CSV de prueba de
                Payway con los lotes Programados de estos comercios y subilo con «Subir CSV de
                Payway».
              </p>
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                disabled={runMerchantIds.length === 0}
                className="h-9 px-4 rounded-md text-sm font-medium bg-card border text-foreground hover:bg-muted disabled:opacity-50"
              >
                <FileUp size={14} className="inline mr-1.5" /> Descargar CSV de prueba
              </button>
            </div>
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
      {csvOpen && <BrandCsvDialog merchantIds={runMerchantIds} onClose={() => setCsvOpen(false)} />}
    </Modal>
  );
}
