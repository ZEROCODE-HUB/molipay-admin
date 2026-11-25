import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/shared/ui/modal";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Segmented } from "@/shared/ui/segmented";
import { ErrorNotice } from "@/shared/ui/error-notice";
import { invokeEdgeFunction } from "@/infrastructure/supabase/edge-functions";
import { userMessage } from "@/shared/lib/errors";

type Tipo = "fisica" | "juridica";
type Step = {
  key: string;
  label: string;
  ok: boolean;
  detail?: string;
  ms: number;
  created?: Record<string, string>;
};
type Result = {
  ok: boolean;
  tipo: Tipo;
  email: string;
  password: string;
  legajo: string | null;
  estado: string | null;
  steps: Step[];
  data?: {
    foto: string;
    cuenta: Record<string, string>;
    persona?: Record<string, string>;
    empresa?: Record<string, string>;
    representante?: Record<string, string>;
    documentos: { label: string; archivo: string }[];
  };
};

const DEFAULT_PHOTO_URL = "https://picsum.photos/seed/molipay-kyc/800/500.jpg";

/** Lo que se va a cargar, antes de correr (los CUIT y el email se generan en el servidor). */
const PREVIEW: Record<Tipo, { title: string; items: string[] }[]> = {
  fisica: [
    {
      title: "Cuenta",
      items: ["Email @molipay-test.local", "Contraseña aleatoria", "CUIL válido generado"],
    },
    {
      title: "Datos personales",
      items: [
        "Juan Prueba · DNI del CUIL",
        "Nacido 20/08/1990",
        "Av. Corrientes 1234, CABA (1043)",
        "Empleado · Sueldo · no PEP",
      ],
    },
    { title: "Documentos", items: ["DNI frente y dorso", "Servicio (domicilio)", "Selfie"] },
  ],
  juridica: [
    {
      title: "Cuenta",
      items: ["Email @molipay-test.local", "Contraseña aleatoria", "CUIT de empresa (30) generado"],
    },
    {
      title: "Empresa",
      items: [
        "Empresa de Prueba SA (Prueba)",
        "Actividad CLAE del catálogo",
        "Domicilio legal en CABA",
        "IGJ · Resp. inscripto · Ganancias inscripto",
      ],
    },
    {
      title: "Representante legal",
      items: [
        "Ana Representante · Presidente",
        "CUIL y DNI coherentes",
        "Mayor de edad · soltera · no PEP",
      ],
    },
    {
      title: "Documentos",
      items: [
        "DNI frente/dorso, servicio y selfie del representante",
        "Estatuto, acta de autoridades y constancia AFIP",
      ],
    },
  ],
};

function DataGroup({ title, values }: { title: string; values: Record<string, string> }) {
  return (
    <details className="group rounded-md border border-border" open>
      <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-foreground">
        {title}
      </summary>
      <dl className="grid gap-x-6 gap-y-1.5 border-t border-border px-3 py-2.5 sm:grid-cols-2">
        {Object.entries(values).map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">{k}</dt>
            <dd className="truncate text-xs text-foreground" title={v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const PLANNED: Record<Tipo, string[]> = {
  fisica: [
    "Registro de la cuenta",
    "Verificación del email",
    "Inicio de sesión del cliente",
    "Datos personales y KYC",
  ],
  juridica: [
    "Registro de la cuenta",
    "Verificación del email",
    "Inicio de sesión del cliente",
    "Datos de la empresa, representante y KYC",
    "Documentos de la empresa",
    "Envío de la solicitud de la empresa",
  ],
};

function CopyText({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        })
      }
      className="inline-flex items-center gap-1.5 font-mono text-xs text-foreground hover:text-primary"
      title="Copiar"
    >
      {value}
      {done ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
    </button>
  );
}

/**
 * Prueba de punta a punta del onboarding: crea un cliente de prueba (email validado
 * automaticamente) y recorre el alta real paso a paso, mostrando en cual falla y por que.
 */
export function OnboardingTestModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<Tipo>("fisica");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [photoUrl, setPhotoUrl] = useState(DEFAULT_PHOTO_URL);

  const run = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const r = await invokeEdgeFunction<Result>("probar-onboarding", {
        action: "run",
        tipo,
        photoUrl: photoUrl.trim() || undefined,
      });
      setResult(r);
      void qc.invalidateQueries({ queryKey: ["clientes"] });
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setRunning(false);
    }
  };

  const cleanup = async () => {
    if (!result) return;
    setDeleting(true);
    try {
      await invokeEdgeFunction("probar-onboarding", { action: "cleanup", email: result.email });
      toast.success("Cliente de prueba eliminado");
      setResult(null);
      void qc.invalidateQueries({ queryKey: ["clientes"] });
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  const steps: (Step | { label: string; pending: true })[] = result
    ? [
        ...result.steps,
        ...PLANNED[result.tipo]
          .slice(result.steps.length)
          .map((label) => ({ label, pending: true as const })),
      ]
    : PLANNED[tipo].map((label) => ({ label, pending: true as const }));

  return (
    <Modal open onClose={onClose} size="lg" dismissible={!running}>
      <ModalHeader
        title="Probar onboarding"
        description="Crea un cliente de prueba y recorre el alta real, con el email validado automáticamente"
        onClose={running ? undefined : onClose}
      />
      <ModalBody>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              value={tipo}
              onChange={(k) => {
                setTipo(k);
                setResult(null);
              }}
              options={[
                { key: "fisica", label: "Persona física" },
                { key: "juridica", label: "Persona jurídica" },
              ]}
            />
            <span className="text-xs text-muted-foreground">
              Usa correos <span className="font-mono">@molipay-test.local</span>
            </span>
          </div>

          <div>
            <label
              htmlFor="test-photo"
              className="mb-1.5 block text-xs font-medium text-foreground/80"
            >
              Foto de los documentos
            </label>
            <div className="flex items-center gap-3">
              {photoUrl && (
                <img
                  src={photoUrl}
                  alt=""
                  className="h-10 w-16 shrink-0 rounded border border-border object-cover"
                  onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                  onLoad={(e) => (e.currentTarget.style.visibility = "visible")}
                />
              )}
              <input
                id="test-photo"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder={DEFAULT_PHOTO_URL}
                className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-xs outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Se usa para todos los archivos (DNI, selfie, servicio y documentos de la empresa). Si
              no se puede descargar, se usa una imagen mínima.
            </p>
          </div>

          {!result && (
            <div className="grid gap-3 sm:grid-cols-2">
              {PREVIEW[tipo].map((g) => (
                <div
                  key={g.title}
                  className="rounded-md border border-border bg-muted/30 px-3 py-2.5"
                >
                  <div className="text-xs font-medium text-foreground">{g.title}</div>
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {g.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <ol className="divide-y rounded-lg border border-border">
            {steps.map((s, i) => {
              const pending = "pending" in s;
              const isRunning = running && i === 0 && !result;
              return (
                <li key={s.label} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-medium ${
                      pending
                        ? "bg-muted text-muted-foreground"
                        : s.ok
                          ? "bg-emerald-600 text-white"
                          : "bg-red-600 text-white"
                    }`}
                  >
                    {isRunning ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : pending ? (
                      i + 1
                    ) : s.ok ? (
                      <Check size={12} />
                    ) : (
                      <X size={12} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        className={`text-sm ${pending ? "text-muted-foreground" : "text-foreground"}`}
                      >
                        {s.label}
                      </span>
                      {!pending && (
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {s.ms} ms
                        </span>
                      )}
                    </div>
                    {!pending && s.detail && (
                      <p
                        className={`mt-0.5 break-words text-xs ${s.ok ? "text-muted-foreground" : "text-red-700"}`}
                      >
                        {s.detail}
                      </p>
                    )}
                    {!pending && s.ok && s.created && Object.keys(s.created).length > 0 && (
                      <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-md bg-muted/40 px-3 py-2 sm:grid-cols-2">
                        {Object.entries(s.created).map(([k, v]) => (
                          <div key={k} className="min-w-0">
                            <dt className="text-[11px] text-muted-foreground">{k}</dt>
                            <dd
                              className="truncate font-mono text-[11px] text-foreground"
                              title={v}
                            >
                              {v}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {pending && result && (
                      <p className="mt-0.5 text-xs text-muted-foreground">No se ejecutó</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {error && <ErrorNotice>{error}</ErrorNotice>}

          {result?.data && (
            <section className="space-y-2">
              <h4 className="font-display text-sm font-medium text-foreground">Datos cargados</h4>
              <DataGroup title="Cuenta" values={result.data.cuenta} />
              {result.data.persona && (
                <DataGroup title="Datos personales" values={result.data.persona} />
              )}
              {result.data.empresa && <DataGroup title="Empresa" values={result.data.empresa} />}
              {result.data.representante && (
                <DataGroup title="Representante legal" values={result.data.representante} />
              )}
              <details className="rounded-md border border-border" open>
                <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-foreground">
                  Documentos ({result.data.documentos.length})
                </summary>
                <ul className="divide-y border-t border-border">
                  {result.data.documentos.map((d) => (
                    <li
                      key={d.label}
                      className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs"
                    >
                      <span className="text-foreground">{d.label}</span>
                      <span className="font-mono text-muted-foreground">{d.archivo}</span>
                    </li>
                  ))}
                </ul>
                <p className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
                  Foto: <span className="break-all font-mono">{result.data.foto}</span>
                </p>
              </details>
            </section>
          )}

          {result && (
            <div
              className={`rounded-lg border px-4 py-3 text-sm ${
                result.ok ? "border-emerald-200 bg-emerald-50/60" : "border-red-200 bg-red-50/40"
              }`}
            >
              <p className="font-medium text-foreground">
                {result.ok
                  ? "Alta completa"
                  : `Falló en: ${result.steps.find((s) => !s.ok)?.label ?? "—"}`}
              </p>
              <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd>
                    <CopyText value={result.email} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Contraseña (para entrar al portal)
                  </dt>
                  <dd>
                    <CopyText value={result.password} />
                  </dd>
                </div>
                {result.legajo && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Legajo</dt>
                    <dd className="font-mono text-xs">{result.legajo}</dd>
                  </div>
                )}
                {result.estado && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Estado</dt>
                    <dd className="text-xs">{result.estado}</dd>
                  </div>
                )}
              </dl>
              {result.legajo && !result.legajo.includes("-99") && (
                <Link
                  to="/admin/general/usuarios/$legajo"
                  params={{ legajo: result.legajo }}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Ver ficha del cliente <ArrowRight size={12} />
                </Link>
              )}
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter className="justify-between">
        <div>
          {result && (
            <button
              type="button"
              onClick={() => void cleanup()}
              disabled={deleting}
              className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <Trash2 size={14} /> {deleting ? "Eliminando…" : "Eliminar cliente de prueba"}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <BtnOutline onClick={onClose} disabled={running}>
            Cerrar
          </BtnOutline>
          <BtnPrimary onClick={() => void run()} disabled={running}>
            {running ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Probando…
              </>
            ) : result ? (
              "Probar de nuevo"
            ) : (
              "Iniciar prueba"
            )}
          </BtnPrimary>
        </div>
      </ModalFooter>
    </Modal>
  );
}
