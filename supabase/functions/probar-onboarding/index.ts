// Edge Function: prueba de punta a punta del onboarding (persona física o jurídica).
//
//   POST { action: "run", tipo: "fisica" | "juridica" }
//        Crea un cliente de prueba y recorre el alta real paso a paso:
//          1. Registro (usuario de Auth + fila en clientes, como registrar-cliente, sin enviar email)
//          2. Verificación del email (llama a la Edge Function real verificar-correo)
//          3. Inicio de sesión del cliente
//          4. Datos, perfil y KYC (llama a la Edge Function real crear-cliente con la sesión del cliente)
//          5. Solo jurídica: envío de la solicitud (RPC application_submit con la sesión del cliente)
//        Devuelve cada paso con ok/error y las credenciales para entrar al portal.
//
//   POST { action: "cleanup", email }
//        Borra un cliente de prueba (solo correos @molipay-test.local) y su usuario de Auth.
//
// Permiso: customers.status.update. Deploy: supabase functions deploy probar-onboarding

import { createClient } from "jsr:@supabase/supabase-js@2";

// --- Utilidades (en el mismo archivo: se puede desplegar desde el editor del dashboard) ---

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function allowedOrigins(): string[] {
  const raw = Deno.env.get("ALLOWED_ORIGINS");
  const list = raw
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : ["https://molipay-admin.vercel.app", "http://localhost:8081"];
  return list.map((o) => o.replace(/\/+$/, ""));
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get("Origin") ?? "").replace(/\/+$/, "");
  const allowed = allowedOrigins();
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "content-type": "application/json" },
  });
}

async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Body inválido");
  }
}

function serve(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
    if (req.method !== "POST") return json(req, { error: "Método no permitido" }, 405);
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
      console.error(e);
      return json(req, { error: "Error interno" }, 500);
    }
  });
}

/** Quien llama (JWT) y si tiene el permiso (has_permission en la base). */
async function requirePermission(req: Request, permission: string) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Falta la sesión");
  const url = env("SUPABASE_URL");
  const user = createClient(url, env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who, error: whoErr } = await user.auth.getUser(token);
  if (whoErr || !who.user) throw new HttpError(401, "Sesión inválida o vencida");
  const { data: ok, error } = await user.rpc("has_permission", { p_code: permission });
  if (error) throw new HttpError(500, "No se pudo verificar el permiso");
  if (ok !== true) throw new HttpError(403, "No tenés permiso para esta acción");
  const admin = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { id: who.user.id, user, admin };
}

/** created: lo que quedo en la base despues del paso (leido de la base, no supuesto). */
type Step = {
  key: string;
  label: string;
  ok: boolean;
  detail?: string;
  ms: number;
  created?: Record<string, string>;
};
type Body = { action?: string; tipo?: string; email?: string; photoUrl?: string };

const TEST_DOMAIN = "molipay-test.local";
// PNG de 1x1 para los documentos del KYC.
const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new HttpError(500, `Falta ${name}`);
  return v;
}

/** CUIT/CUIL valido: prefijo + 8 digitos + verificador (modulo 11). */
function makeCuit(prefix: "20" | "27" | "30"): string {
  for (;;) {
    const base = prefix + String(Math.floor(10_000_000 + Math.random() * 89_999_999));
    const w = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    const sum = base.split("").reduce((a, d, i) => a + Number(d) * w[i], 0);
    const mod = 11 - (sum % 11);
    if (mod === 10) continue; // ese prefijo cambia con 10: se prueba otro numero
    return base + String(mod === 11 ? 0 : mod);
  }
}

/** Foto por defecto de los documentos de prueba (se puede cambiar desde el modal o con TEST_PHOTO_URL). */
const DEFAULT_PHOTO_URL = "https://picsum.photos/seed/molipay-kyc/800/500.jpg";

type TestFile = { name: string; type: string; data: string };

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

/** Descarga la foto de la URL; si falla, usa un PNG de 1x1 para no cortar la prueba. */
async function loadPhoto(url: string): Promise<{ type: string; data: string; source: string }> {
  try {
    const res = await fetch(url, { redirect: "follow" });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !["image/jpeg", "image/png", "image/webp"].includes(type)) throw new Error(type);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 7 * 1024 * 1024) throw new Error("tamaño");
    return { type, data: toBase64(bytes), source: url };
  } catch {
    return { type: "image/png", data: PNG_1X1, source: "PNG de 1x1 (no se pudo descargar la URL)" };
  }
}

serve(async (req) => {
  const body = await readJson<Body>(req);
  const caller = await requirePermission(req, "customers.status.update");
  const admin = caller.admin;

  if (body.action === "cleanup") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email.endsWith(`@${TEST_DOMAIN}`)) throw new HttpError(400, "Solo se borran clientes de prueba");
    const { data: cli } = await admin.from("clientes").select("auth_user_id").eq("correo", email).maybeSingle();
    await admin.from("clientes").delete().eq("correo", email);
    await admin.from("verificaciones_correo").delete().eq("correo", email);
    if (cli?.auth_user_id) await admin.auth.admin.deleteUser(cli.auth_user_id);
    return json(req, { ok: true });
  }

  if (body.action !== "run") throw new HttpError(400, "Acción inválida");
  const tipo = body.tipo === "juridica" ? "juridica" : "fisica";
  const url = env("SUPABASE_URL");
  const anon = env("SUPABASE_ANON_KEY");

  const photo = await loadPhoto(
    (body.photoUrl ?? "").trim() || Deno.env.get("TEST_PHOTO_URL") || DEFAULT_PHOTO_URL,
  );
  const ext = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
  const kycFile = (name: string): TestFile => ({ name: `${name}.${ext}`, type: photo.type, data: photo.data });
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(2, 14);
  const email = `test+${tipo === "juridica" ? "pj" : "pf"}${stamp}@${TEST_DOMAIN}`;
  const password = `Test-${crypto.randomUUID().slice(0, 12)}!`;
  const cuil = makeCuit("20");
  const dni = cuil.slice(2, 10);
  const companyCuit = makeCuit("30");
  const steps: Step[] = [];
  let authId: string | null = null;
  let legajo: string | null = null;
  let userToken = "";

  const step = async (key: string, label: string, fn: () => Promise<string | void>) => {
    const t0 = Date.now();
    try {
      const detail = (await fn()) ?? undefined;
      const ms = Date.now() - t0;
      const created = await facts(key).catch(() => undefined);
      steps.push({ key, label, ok: true, detail, ms, created });
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      steps.push({ key, label, ok: false, detail: msg, ms: Date.now() - t0 });
      return false;
    }
  };

  let sessionExpires = "";
  const fmt = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }) : "—";

  /** Lo que realmente quedo en la base despues de cada paso. */
  const facts = async (key: string): Promise<Record<string, string> | undefined> => {
    const { data: cli } = await admin
      .from("clientes")
      .select("id, legajo, estado, email_verificado, onboarding_completo, auth_user_id")
      .eq("correo", email)
      .maybeSingle();
    if (key === "registro") {
      const { count } = await admin
        .from("verificaciones_correo")
        .select("token", { count: "exact", head: true })
        .eq("correo", email);
      return {
        "Usuario de Auth": authId ?? "—",
        Cliente: cli ? `${cli.legajo} (provisorio)` : "—",
        Estado: cli?.estado ?? "—",
        "Token de verificación": count ? "creado" : "—",
      };
    }
    if (key === "email") {
      const { data: u } = await admin.auth.admin.getUserById(authId ?? "");
      return {
        "Email confirmado en Auth": fmt(u?.user?.email_confirmed_at),
        "Estado del cliente": cli?.estado ?? "—",
        "Email verificado": cli?.email_verificado ? "Sí" : "No",
      };
    }
    if (key === "login") {
      return { "Sesión del cliente": "Iniciada", "Vence": sessionExpires || "—", "Usuario": authId ?? "—" };
    }
    if (!cli) return undefined;
    const { data: docs } = await admin
      .from("documentos")
      .select("tipo, submission_id, status")
      .eq("cliente_legajo", cli.legajo)
      .neq("status", "superseded");
    const docList = (docs ?? []) as { tipo: string; submission_id: string | null }[];
    if (key === "alta") {
      const { count: vals } = await admin
        .from("validaciones")
        .select("id", { count: "exact", head: true })
        .eq("cliente_legajo", cli.legajo);
      const out: Record<string, string> = {
        "Legajo definitivo": cli.legajo,
        Estado: cli.estado,
        "Onboarding completo": cli.onboarding_completo ? "Sí" : "No",
        "Documentos KYC": docList.map((d) => d.tipo).join(", ") || "—",
        "Validaciones creadas": String(vals ?? 0),
      };
      if (tipo === "juridica") {
        const [{ data: prof }, { data: rep }, { data: app }] = await Promise.all([
          admin.from("company_profiles").select("legal_name, activity_code").eq("customer_id", cli.id).maybeSingle(),
          admin
            .from("company_members")
            .select("status, submission_id, position")
            .eq("company_id", cli.id)
            .eq("role", "legal_representative")
            .maybeSingle(),
          admin.from("onboarding_applications").select("status").eq("customer_id", cli.id).eq("process", "initial_onboarding").maybeSingle(),
        ]);
        out["Perfil de la empresa"] = prof ? `${prof.legal_name} · CLAE ${prof.activity_code}` : "—";
        out["Representante legal"] = rep ? `${rep.position ?? "—"} · ${rep.status}` : "—";
        out["Solicitud"] = app?.status ?? "—";
      }
      return out;
    }
    if (key === "documentos") {
      const company = docList.filter((d) => d.submission_id === null).map((d) => d.tipo);
      return { "Documentos de la empresa": company.join(", ") || "—", "Total de documentos": String(docList.length) };
    }
    if (key === "solicitud") {
      const { data: app } = await admin
        .from("onboarding_applications")
        .select("status, submitted_at")
        .eq("customer_id", cli.id)
        .eq("process", "initial_onboarding")
        .maybeSingle();
      return { "Estado de la solicitud": app?.status ?? "—", Enviada: fmt(app?.submitted_at), "Estado del cliente": cli.estado };
    }
    return undefined;
  };

  const callFunction = async (name: string, payload: unknown, token: string) => {
    const res = await fetch(`${url}/functions/v1/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: anon, Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw new Error(data?.error ?? `HTTP ${res.status}`);
    return data;
  };

  // 1. Registro --------------------------------------------------------------------
  let verificationToken = "";
  const registered = await step("registro", "Registro de la cuenta", async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
      user_metadata: { admin_via_edge: true, test: true, tipoCuenta: tipo },
    });
    if (error || !data.user) throw new Error(error?.message ?? "No se pudo crear el usuario");
    authId = data.user.id;
    verificationToken = crypto.randomUUID();
    const { error: tErr } = await admin.from("verificaciones_correo").insert({
      token: verificationToken,
      user_id: authId,
      correo: email,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    if (tErr) throw tErr;
    const { data: cli, error: cErr } = await admin
      .from("clientes")
      .insert({
        tipo_persona: tipo,
        correo: email,
        nombre: tipo === "juridica" ? "Empresa de Prueba SA" : "Juan Prueba",
        cuit: `99${String(Date.now()).slice(-9)}`,
        estado: "pendiente_verificacion",
        estado_onboarding: "pendiente",
        email_verificado: false,
        onboarding_completo: false,
        auth_user_id: authId,
        auth_linked_at: new Date().toISOString(),
        auth_link_method: "signup",
      })
      .select("legajo")
      .single();
    if (cErr) throw cErr;
    legajo = cli.legajo;
    return `${email} · legajo provisorio ${cli.legajo}`;
  });

  // 2. Verificacion del email (funcion real) ---------------------------------------
  const verified =
    registered &&
    (await step("email", "Verificación del email", async () => {
      await callFunction("verificar-correo", { token: verificationToken }, anon);
      return "Confirmado automáticamente";
    }));

  // 3. Sesion del cliente -------------------------------------------------------------
  const logged =
    verified &&
    (await step("login", "Inicio de sesión del cliente", async () => {
      const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new Error(error?.message ?? "Sin sesión");
      userToken = data.session.access_token;
      sessionExpires = fmt(new Date((data.session.expires_at ?? 0) * 1000).toISOString());
    }));

  // 4. Datos, perfil y KYC (funcion real crear-cliente) ---------------------------------
  let activityCode = "";
  if (tipo === "juridica") {
    const { data: act } = await admin.from("economic_activities").select("code").limit(1).maybeSingle();
    activityCode = act?.code ?? "";
  }
  const representative = {
    first_name: "Ana",
    last_name: "Representante",
    gender: "F",
    document_country: "AR",
    document_type: "DNI",
    document_number: dni,
    nationality: "AR",
    birth_date: "1985-05-10",
    birth_place: "CABA",
    address_line1: "Av. Corrientes 1234",
    address_street: "Av. Corrientes 1234",
    city: "Ciudad Autónoma de Buenos Aires",
    province: "CABA",
    residence_country: "AR",
    postal_code: "1043",
    tax_id: cuil,
    email: `rep.${stamp}@${TEST_DOMAIN}`,
    phone: "1145678901",
    position: "Presidente",
    marital_status: "soltero",
    is_pep: false,
  };
  const perfil =
    tipo === "juridica"
      ? {
          direccion: "Av. Corrientes 1234",
          ciudad: "Ciudad Autónoma de Buenos Aires",
          provincia: "CABA",
          cp: "1043",
          fechaNacimiento: "1985-05-10",
          tipoSociedad: "Sociedad Anónima",
          nombreLegal: "Empresa de Prueba SA",
          nombreFantasia: "Prueba",
          fechaInscripcion: "2020-03-15",
          empresa: {
            legal_name: "Empresa de Prueba SA",
            trade_name: "Prueba",
            company_type: "sa",
            identification_type: "CUIT",
            activity_code: activityCode,
            legal_street: "Av. Corrientes 1234",
            legal_locality: "Ciudad Autónoma de Buenos Aires",
            legal_province: "C",
            legal_country: "AR",
            legal_postal_code: "1043",
            phone: "1145678901",
            email: `empresa.${stamp}@${TEST_DOMAIN}`,
            registry_body: "IGJ",
            registry_province: "C",
            constitution_date: "2020-01-10",
            registry_number: "12345",
            registration_date: "2020-03-15",
            vat_condition: "responsable_inscripto",
            income_tax_condition: "inscripto",
            iibb_number: companyCuit,
          },
          representante: representative,
        }
      : {
          direccion: "Av. Corrientes 1234",
          ciudad: "Ciudad Autónoma de Buenos Aires",
          provincia: "CABA",
          cp: "1043",
          fechaNacimiento: "1990-08-20",
          genero: "M",
          cuitCuil: cuil,
          ocupacion: "Empleado",
          origenFondos: "Sueldo",
          esPEP: false,
          persona: {
            first_name: "Juan",
            last_name: "Prueba",
            tax_id: cuil,
            birth_date: "1990-08-20",
            gender: "M",
            nationality: "AR",
            residence_country: "AR",
            document_country: "AR",
            document_type: "DNI",
            document_number: dni,
            address_line1: "Av. Corrientes 1234",
            city: "Ciudad Autónoma de Buenos Aires",
            province: "CABA",
            postal_code: "1043",
            occupation: "Empleado",
            funds_origin: "Sueldo",
            is_pep: false,
          },
        };

  const submitted =
    logged &&
    (await step("alta", tipo === "juridica" ? "Datos de la empresa, representante y KYC" : "Datos personales y KYC", async () => {
      const res = await callFunction(
        "crear-cliente",
        {
          email,
          tipoCuenta: tipo,
          nombre: tipo === "juridica" ? "Empresa de Prueba SA" : "Juan Prueba",
          cuit: tipo === "juridica" ? companyCuit : cuil,
          perfil,
          kyc: {
            dniFrente: kycFile("dni-frente"),
            dniDorso: kycFile("dni-dorso"),
            servicio: kycFile("servicio"),
            selfie: kycFile("selfie"),
          },
        },
        userToken,
      );
      legajo = res.legajo ?? legajo;
      return `Legajo ${legajo}`;
    }));

  // 5. Jurídica: documentos de la empresa (funcion real subir-documento) ----------------
  const companyDocs = [
    { tipo: "estatuto", label: "Estatuto o contrato social" },
    { tipo: "acta_autoridades", label: "Acta de designación de autoridades" },
    { tipo: "constancia_afip", label: "Constancia de inscripción en AFIP" },
  ];
  let docsOk = true;
  if (tipo === "juridica" && submitted) {
    docsOk = await step("documentos", "Documentos de la empresa", async () => {
      for (const d of companyDocs) {
        try {
          await callFunction(
            "subir-documento",
            { tipo: d.tipo, submissionId: null, file: kycFile(d.tipo.replace("_", "-")) },
            userToken,
          );
        } catch (e) {
          throw new Error(`${d.label}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      return `${companyDocs.length} documentos cargados`;
    });
  }

  // 6. Jurídica: envío de la solicitud ---------------------------------------------------
  if (tipo === "juridica" && submitted && docsOk) {
    await step("solicitud", "Envío de la solicitud de la empresa", async () => {
      const user = createClient(url, anon, {
        global: { headers: { Authorization: `Bearer ${userToken}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error } = await user.rpc("application_submit");
      if (error) throw error;
      return "Solicitud enviada a revisión";
    });
  }

  const { data: final } = await admin.from("clientes").select("legajo, estado").eq("correo", email).maybeSingle();
  return json(req, {
    ok: steps.every((s) => s.ok),
    tipo,
    email,
    password,
    legajo: final?.legajo ?? legajo,
    estado: final?.estado ?? null,
    steps,
    // Detalle de lo que se cargo, para mostrarlo en el modal.
    data: {
      foto: photo.source,
      cuenta: {
        Tipo: tipo === "juridica" ? "Persona jurídica" : "Persona física",
        Email: email,
        Contraseña: password,
        Nombre: tipo === "juridica" ? "Empresa de Prueba SA" : "Juan Prueba",
        "CUIT de la cuenta": tipo === "juridica" ? companyCuit : cuil,
      },
      ...(tipo === "juridica"
        ? {
            empresa: {
              "Razón social": "Empresa de Prueba SA",
              "Nombre de fantasía": "Prueba",
              "Tipo de sociedad": "Sociedad Anónima",
              "Actividad (CLAE)": activityCode || "—",
              "Domicilio legal": "Av. Corrientes 1234, CABA (1043)",
              Teléfono: "1145678901",
              "Email de la empresa": `empresa.${stamp}@${TEST_DOMAIN}`,
              Inscripción: "IGJ · N° 12345 · 15/03/2020",
              Constitución: "10/01/2020",
              IVA: "Responsable inscripto",
              Ganancias: "Inscripto",
              "N° IIBB": companyCuit,
            },
            representante: {
              Nombre: "Ana Representante",
              "CUIT/CUIL": cuil,
              DNI: dni,
              Nacimiento: "10/05/1985 · CABA",
              Domicilio: "Av. Corrientes 1234, CABA (1043)",
              Email: representative.email,
              Teléfono: "1145678901",
              Cargo: "Presidente",
              "Estado civil": "Soltero/a",
              PEP: "No",
            },
          }
        : {
            persona: {
              Nombre: "Juan Prueba",
              "CUIT/CUIL": cuil,
              DNI: dni,
              Nacimiento: "20/08/1990",
              Sexo: "M",
              Domicilio: "Av. Corrientes 1234, CABA (1043)",
              Ocupación: "Empleado",
              "Origen de fondos": "Sueldo",
              PEP: "No",
            },
          }),
      documentos: [
        ...[
          ["DNI frente", "dni-frente"],
          ["DNI dorso", "dni-dorso"],
          ["Servicio (domicilio)", "servicio"],
          ["Selfie", "selfie"],
        ].map(([label, name]) => ({
          label: tipo === "juridica" ? `${label} del representante` : label,
          archivo: `${name}.${ext}`,
        })),
        ...(tipo === "juridica"
          ? companyDocs.map((d) => ({ label: d.label, archivo: `${d.tipo.replace("_", "-")}.${ext}` }))
          : []),
      ],
    },
  });
});
