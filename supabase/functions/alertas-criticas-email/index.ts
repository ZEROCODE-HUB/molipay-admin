// Edge Function: emails the critical items of the back-office alert center.
//
// The list comes from the database (alertas_criticas_por_enviar), the same one
// the bell shows. Each alert key is emailed once (alertas_email_registrar);
// keys that carry an amount or count change when the situation changes and are
// sent again. A failed send is retried on the next run (up to 10 attempts) and
// the error is stored for audit.
//
// Who calls it: a scheduler (the backend worker, or pg_cron when available)
// with the header `x-cron-secret: <ALERTAS_CRON_SECRET>`. No user JWT.
//
// Secrets: ALERTAS_CRON_SECRET, ALERTAS_EMAIL_TO (comma separated),
// RESEND_API_KEY, RESEND_FROM (optional), BACKOFFICE_URL (optional, for links).

import { createClient } from "jsr:@supabase/supabase-js@2";

type CriticalAlert = {
  clave: string;
  tipo: string;
  titulo: string;
  detalle: string | null;
  fecha: string | null;
  link: string | null;
  accion: string | null;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, message: "Método no permitido" }, 405);

  const secret = Deno.env.get("ALERTAS_CRON_SECRET") ?? "";
  if (!secret || !timingSafeEqual(req.headers.get("x-cron-secret") ?? "", secret)) {
    return json({ ok: false, message: "No autorizado" }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const to = (Deno.env.get("ALERTAS_EMAIL_TO") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!url || !service) return json({ ok: false, message: "Falta configuración del servidor" }, 500);
  if (!apiKey || to.length === 0) {
    return json({ ok: false, message: "Falta RESEND_API_KEY o ALERTAS_EMAIL_TO" }, 503);
  }

  const sb = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data, error } = await sb.rpc("alertas_criticas_por_enviar", { p_limite: 50 });
  if (error) return json({ ok: false, message: `alertas_criticas_por_enviar: ${error.message}` }, 500);
  const alerts = (data ?? []) as CriticalAlert[];
  if (alerts.length === 0) return json({ ok: true, pending: 0, sent: 0 });

  const items = alerts.map((a) => ({ clave: a.clave, tipo: a.tipo, titulo: a.titulo, detalle: a.detalle }));
  try {
    await sendResend(apiKey, to, renderEmail(alerts));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await sb.rpc("alertas_email_registrar", { p_items: items, p_destinatarios: to, p_ok: false, p_error: message });
    return json({ ok: false, pending: alerts.length, sent: 0, message }, 502);
  }

  const { error: eReg } = await sb.rpc("alertas_email_registrar", {
    p_items: items,
    p_destinatarios: to,
    p_ok: true,
  });
  // Sent but not recorded: the next run may send them again (better twice than
  // never for a critical alert).
  if (eReg) console.error(`[alertas] enviadas pero sin registrar: ${eReg.message}`);
  return json({ ok: true, pending: alerts.length, sent: alerts.length });
});

const escapeHtml = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fechaAr = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }) : "";

function renderEmail(alerts: CriticalAlert[]): { subject: string; html: string; text: string } {
  const base = (Deno.env.get("BACKOFFICE_URL") ?? "").replace(/\/+$/, "");
  const subject =
    alerts.length === 1
      ? `[MoliPay] Alerta crítica: ${alerts[0].titulo}`
      : `[MoliPay] ${alerts.length} alertas críticas`;
  const rows = alerts
    .map((a) => {
      const href = base && a.link ? `${base}${a.link}` : "";
      return `<tr><td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;">
        <div style="font-weight:600;color:#b91c1c;font-size:14px;">${escapeHtml(a.titulo)}</div>
        <div style="color:#374151;font-size:13px;margin-top:4px;">${escapeHtml(a.detalle ?? "")}</div>
        <div style="color:#9ca3af;font-size:12px;margin-top:4px;">${escapeHtml(a.tipo)} · ${escapeHtml(fechaAr(a.fecha))}</div>
        ${href ? `<a href="${escapeHtml(href)}" style="display:inline-block;margin-top:8px;font-size:13px;color:#e11d48;">${escapeHtml(a.accion ?? "Ver")}</a>` : ""}
      </td></tr>`;
    })
    .join("");
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0;"><tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#0a0a0a;padding:18px 16px;color:#fff;font-weight:700;">MoliPay · Alertas críticas</td></tr>
        ${rows}
        <tr><td style="padding:14px 16px;font-size:12px;color:#9ca3af;">Requieren acción en el backoffice. Este aviso se envía una vez por alerta.</td></tr>
      </table>
    </td></tr></table></body></html>`;
  const text = alerts
    .map((a) => `- ${a.titulo}: ${a.detalle ?? ""} (${fechaAr(a.fecha)})${base && a.link ? ` ${base}${a.link}` : ""}`)
    .join("\n");
  return { subject, html, text: `Alertas críticas de MoliPay:\n${text}` };
}

async function sendResend(apiKey: string, to: string[], mail: { subject: string; html: string; text: string }) {
  const from = Deno.env.get("RESEND_FROM") || "MoliPay Alertas <alertas@molipay.com.ar>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, ...mail }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}
