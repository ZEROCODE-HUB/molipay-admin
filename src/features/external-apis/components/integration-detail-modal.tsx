import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { formatDateTime } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Modal, ModalBody, ModalFooter, ModalHeader, useModalTitleId } from "@/shared/ui/modal";
import { useApiIntegrationDetail, useExternalApiActions } from "../external-apis.hooks";
import {
  DELIVERY_STATUS_LABEL,
  ENVIRONMENT_LABEL,
  INTEGRATION_STATUS_LABEL,
  deliveryStatusTone,
  historyStatusLabel,
  httpStatusClass,
  integrationStatusTone,
} from "../external-apis.rules";
import type { IntegrationDetail } from "../external-apis.types";
import { ApiKeyValue } from "./copy-button";
import { ReasonDialog } from "./reason-dialog";
import { LoadingLines } from "@/shared/ui/table-skeleton";

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-medium">{value}</div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h4 className="font-display text-sm font-semibold text-foreground">{title}</h4>
      {hint && <p className="mb-3 mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </Card>
  );
}

/** Que significa el estado y que se espera que pase, en palabras simples. */
const STATUS_EXPLAINED: Record<
  IntegrationDetail["integration"]["status"],
  { title: string; text: string; tone: string }
> = {
  pending_validation: {
    title: "Pidió acceso a la API",
    text: "Todavía no puede usarla. Revisá su perfil y aprobá o rechazá la solicitud desde Credenciales.",
    tone: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200",
  },
  sandbox: {
    title: "Está en Homologación (pruebas)",
    text: "Puede probar la API con su llave de Homologación sin mover dinero real. Cuando termine de probar va a pedir el pase a Producción.",
    tone: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200",
  },
  pending_production: {
    title: "Pidió pasar a Producción",
    text: "Sigue probando en Homologación. Si aprobás el pase, va a poder operar con dinero real con su llave de Producción.",
    tone: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200",
  },
  production: {
    title: "Opera en Producción",
    text: "Usa la API con dinero real. Podés ajustar qué puede hacer en Permisos y límites, o suspenderla si hace falta.",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200",
  },
  suspended: {
    title: "Está suspendida",
    text: "Todas sus llamadas se rechazan hasta que la reactives. Sus llaves se conservan.",
    tone: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200",
  },
  revoked: {
    title: "Acceso revocado",
    text: "Sus llaves ya no funcionan. Puede volver a pedir el acceso, o lo podés habilitar de nuevo desde Credenciales.",
    tone: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200",
  },
};

function GeneralInfo({ integration: i }: { integration: IntegrationDetail["integration"] }) {
  const st = STATUS_EXPLAINED[i.status];
  return (
    <>
      <div className={`rounded-xl border px-4 py-3 ${st.tone}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={integrationStatusTone(i.status)}>{INTEGRATION_STATUS_LABEL[i.status]}</Badge>
          <span className="text-sm font-semibold">{st.title}</span>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed">{st.text}</p>
        {i.suspensionReason && (
          <p className="mt-1 text-[13px]">
            <b>Motivo de la suspensión:</b> {i.suspensionReason}
          </p>
        )}
        {i.revocationReason && (
          <p className="mt-1 text-[13px]">
            <b>Motivo:</b> {i.revocationReason}
          </p>
        )}
      </div>
      <Section title="Datos de la integración">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
          <Field label="CUIT" value={i.taxId} />
          <Field label="Pidió el acceso" value={formatDateTime(i.accessRequestedAt)} />
          <Field label="Pidió pasar a Producción" value={formatDateTime(i.productionRequestedAt)} />
          <Field label="Producción aprobada" value={formatDateTime(i.approvedAt)} />
          <Field
            label="Llamadas por minuto permitidas"
            value={`${i.sandboxRateLimit} en pruebas · ${i.productionRateLimit} en Producción`}
          />
          <Field
            label="Desde qué IPs puede llamar"
            value={i.ipWhitelist.length ? i.ipWhitelist.join(", ") : "Desde cualquier IP"}
          />
          {i.accessRequestNotes && (
            <Field label="Qué quiere integrar" value={i.accessRequestNotes} />
          )}
          {i.productionRequestNotes && (
            <Field label="Comentario del pase" value={i.productionRequestNotes} />
          )}
        </div>
      </Section>
    </>
  );
}

function KeysSection({
  keys,
  canManage,
  onRevoke,
}: {
  keys: IntegrationDetail["keys"];
  canManage: boolean;
  onRevoke: (keyId: string) => void;
}) {
  const [showRevoked, setShowRevoked] = useState(false);
  const active = keys.filter((k) => k.active);
  const revoked = keys.filter((k) => !k.active);
  const row = (k: IntegrationDetail["keys"][number]) => (
    <tr key={k.id} className={k.active ? "" : "opacity-60"}>
      <td className="py-2 pr-3 text-xs font-semibold">{ENVIRONMENT_LABEL[k.environment]}</td>
      <td className="py-2 pr-3">
        <ApiKeyValue value={k.apiKey} short />
        {!k.active && k.revokedReason && (
          <div className="text-[11px] text-muted-foreground">Revocada: {k.revokedReason}</div>
        )}
      </td>
      <td className="py-2 pr-3 text-xs text-muted-foreground">
        {k.lastUsedAt ? `Usada ${formatDateTime(k.lastUsedAt)}` : "Sin uso"}
      </td>
      <td className="py-2 text-right">
        {k.active && canManage && (
          <button
            type="button"
            className="text-xs text-red-700 hover:underline"
            onClick={() => onRevoke(k.id)}
          >
            Revocar
          </button>
        )}
      </td>
    </tr>
  );
  return (
    <Section
      title="API keys"
      hint="Identifican al cliente cuando llama a la API. La Secret Key solo la ve el cliente al generarla."
    >
      {active.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Sin llaves activas. La empresa las genera desde su portal (API e integraciones).
        </p>
      ) : (
        <table className="w-full text-sm">
          <tbody className="divide-y">{active.map(row)}</tbody>
        </table>
      )}
      {revoked.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => setShowRevoked((v) => !v)}
          >
            {showRevoked ? "Ocultar llaves revocadas" : `Ver llaves revocadas (${revoked.length})`}
          </button>
          {showRevoked && (
            <table className="mt-1 w-full text-sm">
              <tbody className="divide-y">{revoked.map(row)}</tbody>
            </table>
          )}
        </div>
      )}
    </Section>
  );
}

function WebhooksSection({ detail, canManage }: { detail: IntegrationDetail; canManage: boolean }) {
  const { retryWebhook } = useExternalApiActions();
  const retry = async (id: string) => {
    try {
      await retryWebhook(id);
      toast.success("Reintento encolado");
    } catch (e) {
      toast.error(userMessage(e, "No se pudo reintentar el webhook."));
    }
  };

  return (
    <Section
      title="Avisos automáticos (webhooks)"
      hint="La dirección del sistema del cliente a la que MoliPay avisa cuando entra un cobro, una transferencia o un contracargo."
    >
      {detail.webhooks.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no configuró a dónde avisarle.</p>
      ) : (
        <div className="space-y-2 text-sm">
          {detail.webhooks.map((w) => (
            <div
              key={w.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-xs">{w.callbackUrl}</div>
                <div className="text-[11px] text-muted-foreground">{w.events.join(" · ")}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="neutral">{ENVIRONMENT_LABEL[w.environment]}</Badge>
                <Badge tone={w.active ? "success" : "neutral"}>
                  {w.active ? "Activo" : "Inactivo"}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
      {detail.deliveries.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <thead className="text-muted-foreground">
            <tr className="">
              <th className="py-1 pr-3">Fecha</th>
              <th className="py-1 pr-3">Evento</th>
              <th className="py-1 pr-3">Estado</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {detail.deliveries.map((e) => (
              <tr key={e.id}>
                <td className="py-1 pr-3">{formatDateTime(e.createdAt)}</td>
                <td className="py-1 pr-3 font-mono">
                  {e.event}
                  {e.isTest ? " (prueba)" : ""}
                </td>
                <td
                  className="py-1 pr-3"
                  title={`${ENVIRONMENT_LABEL[e.environment]} · intento ${e.attempt} · respuesta ${e.httpStatus ?? e.error ?? "—"}`}
                >
                  <Badge tone={deliveryStatusTone(e.status)}>
                    {DELIVERY_STATUS_LABEL[e.status]}
                  </Badge>
                </td>
                <td className="py-1 text-right">
                  {e.status === "failed" && !e.isTest && canManage && (
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => void retry(e.id)}
                    >
                      Reintentar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function RequestLogsSection({ logs }: { logs: IntegrationDetail["logs"] }) {
  return (
    <Section
      title="Últimas llamadas a la API"
      hint="Qué pidió el sistema del cliente y si salió bien. Verde = correcto; amarillo o rojo = rechazado o con error. Pasá el mouse para ver más."
    >
      {logs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hizo ninguna llamada.</p>
      ) : (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr className="">
                <th className="py-1 pr-3">Fecha</th>
                <th className="py-1 pr-3">Petición</th>
                <th className="py-1 pr-3 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l, n) => (
                <tr
                  key={l.requestId ?? n}
                  title={`${l.environment ? ENVIRONMENT_LABEL[l.environment] : "—"} · IP ${l.ip ?? "—"} · ${l.latencyMs ?? "—"} ms${l.requestId ? ` · request ${l.requestId}` : ""}`}
                >
                  <td className="whitespace-nowrap py-1 pr-3">{formatDateTime(l.createdAt)}</td>
                  <td className="py-1 pr-3 font-mono">
                    <b>{l.method}</b> {l.path}
                  </td>
                  <td
                    className={`py-1 pr-3 text-right font-mono font-medium ${httpStatusClass(l.status)}`}
                  >
                    {l.status}
                    {l.errorCode ? ` · ${l.errorCode}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function HistorySection({ history }: { history: IntegrationDetail["integration"]["history"] }) {
  return (
    <Section title="Historial de cambios" hint="Cada cambio de estado, quién lo hizo y por qué.">
      <ul className="space-y-1.5 text-sm">
        {[...history].reverse().map((h, n) => (
          <li key={`${h.at}-${n}`} className="flex gap-3">
            <span className="w-32 whitespace-nowrap text-xs text-muted-foreground">
              {formatDateTime(h.at)}
            </span>
            <span>
              {h.from && h.from !== h.to ? `${historyStatusLabel(h.from)} → ` : ""}
              <b>{historyStatusLabel(h.to)}</b>
              {h.note ? <span className="text-muted-foreground"> · {h.note}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Comercios del cliente: los cobros por API usan el principal salvo que se indique otro. */
function MerchantsSection({ merchants }: { merchants: IntegrationDetail["merchants"] }) {
  return (
    <Section
      title="Comercios del cliente"
      hint="Los links de pago que crea por la API se emiten desde el comercio principal, salvo que indique otro."
    >
      {merchants.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          El cliente no tiene comercios: puede usar consultas y transferencias, no links de pago.
        </p>
      ) : (
        <ul className="space-y-1 text-sm">
          {merchants.map((m, n) => (
            <li key={m.id} className="flex items-center gap-2">
              <span className="font-medium">{m.name}</span>
              {n === 0 && <Badge tone="neutral">Principal</Badge>}
              <span className="font-mono text-xs text-muted-foreground">{m.id}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Detalle de una integracion: estado, llaves, webhooks, entregas, logs e historial. */
export function IntegrationDetailModal({
  integrationId,
  canManage,
  onClose,
}: {
  integrationId: string;
  canManage: boolean;
  onClose: () => void;
}) {
  const titleId = useModalTitleId();
  const query = useApiIntegrationDetail(integrationId);
  const { revokeKey } = useExternalApiActions();
  const [keyToRevoke, setKeyToRevoke] = useState<string | null>(null);
  const detail = query.data;
  const integration = detail?.integration;

  return (
    <Modal open onClose={onClose} size="xl" labelledBy={titleId}>
      <ModalHeader
        title={integration ? integration.clientName : "Detalle de la API"}
        description={integration ? `Acceso a la API · Legajo ${integration.legajo}` : "Cargando…"}
        titleId={titleId}
        onClose={onClose}
      />
      <ModalBody className="space-y-5">
        {query.isPending ? (
          <LoadingLines label="Cargando…" />
        ) : query.isError || !detail ? (
          <p className="text-sm text-red-700">
            {userMessage(query.error, "No se pudo cargar el detalle.")}
          </p>
        ) : (
          <>
            <GeneralInfo integration={detail.integration} />
            <MerchantsSection merchants={detail.merchants} />
            <KeysSection keys={detail.keys} canManage={canManage} onRevoke={setKeyToRevoke} />
            <WebhooksSection detail={detail} canManage={canManage} />
            <RequestLogsSection logs={detail.logs} />
            <HistorySection history={detail.integration.history} />
          </>
        )}
      </ModalBody>
      <ModalFooter className="justify-end">
        <BtnOutline type="button" onClick={onClose}>
          Cerrar
        </BtnOutline>
      </ModalFooter>

      <ReasonDialog
        open={!!keyToRevoke}
        title="Revocar llave"
        description="La llave deja de funcionar al instante. El cliente puede generar una nueva."
        submitLabel="Revocar llave"
        onSubmit={async (reason) => {
          if (keyToRevoke) await revokeKey(keyToRevoke, reason);
          toast.success("Llave revocada");
        }}
        onClose={() => setKeyToRevoke(null)}
      />
    </Modal>
  );
}
