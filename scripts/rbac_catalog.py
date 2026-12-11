"""Fuente unica del catalogo RBAC del backoffice.

Genera supabase/seeds/rbac_catalog.sql (seed idempotente) y src/features/rbac/permission-codes.ts
(codigos tipados del front). Uso: python scripts/rbac_catalog.py
"""

from pathlib import Path

# (code, name, description, icon, sort)
MODULES = [
    ("dashboard", "Dashboard", "Panel de inicio con indicadores.", "layout-dashboard", 10),
    ("finance", "Finanzas", "Dashboards financieros, por cliente, impuestos y rentabilidad.", "line-chart", 15),
    ("customers", "Usuarios", "Clientes: ficha, estado, documentos, comisiones y cuentas.", "users", 20),
    ("movements", "Movimientos", "Depósitos, retiros, pagos con tarjeta, comisiones e impuestos.", "activity", 30),
    ("alerts", "Alertas y bloqueos", "Monitoreo transaccional, alertas, bloqueos y reglas.", "bell", 40),
    ("merchants", "Comercios", "Gestión de comercios, categorías y métodos de pago.", "store", 50),
    ("payment_links", "Enlaces de pago", "Lotes, liquidaciones, acreditaciones, adelantos y contracargos.", "link-2", 60),
    ("taxes", "Impuestos", "Catálogo, asignaciones, padrones, normalización, reportes y exenciones.", "receipt", 70),
    ("apis", "APIs externas", "Credenciales, endpoints, resolvers, restricciones y webhooks.", "code-2", 80),
    ("backoffice", "Usuarios backoffice", "Usuarios del panel, roles, permisos y actividad.", "user-cog", 90),
    ("reports", "Reportes", "Reportes regulatorios y presentaciones (BCRA).", "file-bar-chart-2", 100),
    ("records", "Registros", "Registros y totales de operaciones.", "book-open", 110),
    ("support", "Soporte", "Atención y desbloqueos.", "headphones", 120),
    ("system", "Sistema", "Salud de módulos, integraciones, centro de alertas, notificaciones y comunicación.", "puzzle", 130),
]

# (code, module, name, description, sensitive)
P = []


def add(module, items):
    for i, (code, name, desc, *sens) in enumerate(items):
        P.append((f"{module}.{code}", module, name, desc, bool(sens and sens[0]), (i + 1) * 10))


add("dashboard", [
    ("view", "Ver dashboard", "Indicadores generales del inicio."),
])
add("finance", [
    ("dashboards.read", "Ver dashboards financieros", "Flujo total, dashboard por cliente e impuestos."),
    ("profitability.read", "Ver rentabilidad", "Comisiones contra gastos, margen y resumen mensual.", True),
    ("expenses.manage", "Cargar gastos", "Alta, edición y baja de gastos y de sus categorías.", True),
])
add("customers", [
    ("read", "Ver clientes", "Listado y ficha de clientes."),
    ("update", "Editar clientes", "Modificar datos de la ficha."),
    ("status.update", "Cambiar estado", "Activar, suspender o deshabilitar clientes.", True),
    ("delete", "Eliminar clientes", "Baja definitiva de un cliente y su acceso.", True),
    ("documents.read", "Ver documentos", "Documentación e imágenes del cliente."),
    ("commissions.read", "Ver comisiones", "Comisiones configuradas por cliente."),
    ("commissions.manage", "Gestionar comisiones", "Cargar y editar comisiones.", True),
    ("cvu.read", "Ver CVU y subcuentas", "Cuentas virtuales y saldos."),
    ("cvu.manage", "Gestionar CVU y subcuentas", "Alta y edición de subcuentas."),
    ("balance.adjust", "Ajustar saldo", "Ajustes manuales de saldo.", True),
    ("legal_entities.read", "Ver personas jurídicas", "Listado de personas jurídicas."),
    ("kyc.review", "Revisar KYC", "Vincular personas y revisar documentos y solicitudes.", True),
    ("compliance.review", "Revisar compliance", "Registrar controles y decidir casos.", True),
])
add("movements", [
    ("read", "Ver movimientos", "Movimientos por línea y su detalle."),
    ("export", "Exportar movimientos", "Descargar movimientos."),
    ("status.update", "Cambiar estado", "Cambiar el estado de un movimiento.", True),
])
add("alerts", [
    ("read", "Ver alertas", "Alertas transaccionales y su detalle."),
    ("manage", "Gestionar alertas", "Aceptar, asignar, comentar y resolver alertas."),
    ("blocks.read", "Ver bloqueos", "Bloqueos preventivos vigentes e históricos."),
    ("blocks.manage", "Gestionar bloqueos", "Crear, aceptar y liberar bloqueos.", True),
    ("rules.manage", "Parámetros", "Reglas y parámetros de alertas y bloqueos.", True),
    ("compliance.run", "Ejecutar barrido", "Barrido de compliance (PLAFT)."),
    ("simulate", "Simular operaciones", "Simular depósitos e historial (solo pruebas)."),
])
add("merchants", [
    ("read", "Ver comercios", "Listado y detalle de comercios."),
    ("create", "Crear comercios", "Alta de comercios."),
    ("update", "Editar comercios", "Modificar comercios."),
    ("categories.manage", "Gestionar categorías", "Categorías de comercio."),
    ("payment_methods.manage", "Gestionar métodos de pago", "Banderas y métodos de pago."),
])
add("payment_links", [
    ("read", "Ver enlaces de pago", "Enlaces de pago y resumen."),
    ("manage", "Gestionar enlaces de pago", "Crear y editar enlaces."),
    ("lots.read", "Ver lotes", "Lotes y lotes de venta."),
    ("lots.manage", "Gestionar lotes", "Recalcular lotes y vincular ventas."),
    ("liquidations.read", "Ver liquidaciones", "Liquidaciones importadas."),
    ("liquidations.manage", "Importar liquidaciones", "Importar y aplicar liquidaciones.", True),
    ("settlements.read", "Ver acreditaciones", "Acreditaciones, calendario y ejecuciones."),
    ("settlements.execute", "Ejecutar acreditaciones", "Acreditar lotes a los comercios.", True),
    ("advances.read", "Ver adelantos", "Solicitudes de adelanto."),
    ("advances.manage", "Gestionar adelantos", "Aprobar, rechazar y acreditar adelantos.", True),
    ("chargebacks.read", "Ver contracargos", "Contracargos y retenciones."),
    ("chargebacks.manage", "Gestionar contracargos", "Retener, liberar y resolver contracargos.", True),
    ("exceptions.manage", "Gestionar excepciones", "Excepciones de acreditación."),
    ("parameters.manage", "Parámetros", "Parámetros de acreditación e impuestos del link.", True),
])
add("taxes", [
    ("catalog.read", "Ver impuestos", "Catálogo de impuestos y alícuotas."),
    ("catalog.manage", "Gestionar impuestos", "Crear y editar impuestos y alícuotas.", True),
    ("assignments.read", "Ver asignaciones", "Impuestos asignados a cada comercio."),
    ("assignments.manage", "Gestionar asignaciones", "Asignar y desasignar impuestos.", True),
    ("registry.read", "Ver padrones", "Padrones de IIBB y su contenido."),
    ("registry.upload", "Cargar padrón", "Subir y procesar un padrón."),
    ("registry.confirm", "Confirmar padrón", "Dejar vigente un padrón.", True),
    ("registry.delete", "Descartar padrón", "Eliminar borradores o cargas fallidas."),
    ("normalization.read", "Ver normalizaciones", "Previews y corridas de normalización."),
    ("normalization.apply", "Aplicar normalización", "Aplicar ajustes retroactivos.", True),
    ("filings.read", "Ver reportes de impuestos", "Presentaciones por tramo."),
    ("filings.generate", "Generar reportes", "Generar versiones de un tramo."),
    ("filings.file", "Marcar presentado", "Registrar la presentación al fisco.", True),
    ("filings.pay", "Registrar pago", "Registrar el pago al fisco.", True),
    ("exemptions.read", "Ver exenciones", "Exenciones impositivas por CUIT."),
    ("exemptions.manage", "Gestionar exenciones", "Crear, activar y desactivar exenciones.", True),
    ("exemptions.expire", "Verificar vencidas", "Desactivar exenciones vencidas."),
])
add("apis", [
    ("read", "Ver APIs", "Credenciales, endpoints y logs."),
    ("manage", "Gestionar APIs", "Credenciales, endpoints y pases a producción.", True),
    ("resolvers.manage", "Gestionar resolvers", "Resolvers de integraciones."),
    ("restrictions.manage", "Gestionar restricciones", "Restricciones de uso."),
    ("webhooks.retry", "Reintentar webhooks", "Reenviar webhooks fallidos."),
])
add("backoffice", [
    ("users.read", "Ver usuarios", "Usuarios del backoffice."),
    ("users.invite", "Invitar usuarios", "Alta por invitación por email.", True),
    ("users.update", "Editar usuarios", "Cambiar nombre, rol y resetear contraseña.", True),
    ("users.deactivate", "Activar o desactivar usuarios", "Cortar o restablecer el acceso.", True),
    ("roles.read", "Ver roles y permisos", "Roles y su matriz de permisos."),
    ("roles.manage", "Gestionar roles y permisos", "Crear, editar, clonar y borrar roles.", True),
    ("audit.read", "Ver auditoría RBAC", "Cambios de roles, permisos y rol asignado a cada usuario."),
    ("security_events.read", "Ver eventos de seguridad", "Inicios de sesión, cambios de clave, API keys, altas y bajas de usuarios y accesos denegados.", True),
])
add("reports", [
    ("read", "Ver reportes", "Reportes y presentaciones."),
    ("generate", "Generar reportes", "Generar presentaciones regulatorias.", True),
    ("export", "Exportar reportes", "Descargar archivos."),
])
add("records", [
    ("read", "Ver registros", "Registros y totales."),
    ("export", "Exportar registros", "Descargar registros."),
])
add("support", [
    ("read", "Ver soporte", "Tickets y casos."),
    ("manage", "Gestionar soporte", "Responder y cerrar casos."),
    ("unblock", "Desbloquear accesos", "Desbloqueo de usuarios.", True),
])
add("system", [
    ("modules.read", "Ver salud de módulos", "Estado de los módulos."),
    ("integrations.read", "Ver integraciones", "Configuración e integraciones."),
    ("integrations.manage", "Gestionar integraciones", "Editar configuración e integraciones.", True),
    ("logins.read", "Ver accesos", "Registro de inicios de sesión."),
    ("alert_center.read", "Ver centro de alertas", "Avisos operativos del sistema."),
    ("notifications.read", "Ver notificaciones", "Eventos de notificación."),
    ("notifications.manage", "Gestionar notificaciones", "Configurar eventos de notificación."),
    ("incidents.read", "Ver comunicación", "Incidentes y comunicados."),
    ("incidents.manage", "Gestionar comunicación", "Publicar incidentes y comunicados."),
])

CODES = {p[0] for p in P}


def all_of(prefix, contains=None):
    return [c for c in sorted(CODES) if c.startswith(prefix) and (contains is None or contains in c)]


# Equivalencias del esquema viejo (recurso, accion) -> permisos nuevos.
# Sirven para migrar la matriz actual y para _puede / rls_tiene_permiso (transicion).
LEGACY = {
    # usados por _puede() en funciones SQL
    ("acreditaciones", "leer"): ["payment_links.settlements.read"],
    ("acreditaciones", "modificar"): ["payment_links.settlements.execute"],
    ("adelantos", "leer"): ["payment_links.advances.read"],
    ("adelantos", "modificar"): ["payment_links.advances.manage"],
    ("apis", "leer"): ["apis.read"],
    ("apis", "modificar"): ["apis.manage"],
    ("contracargos", "leer"): ["payment_links.chargebacks.read"],
    ("contracargos", "modificar"): ["payment_links.chargebacks.manage"],
    ("liquidaciones", "leer"): ["payment_links.liquidations.read"],
    ("liquidaciones", "modificar"): ["payment_links.liquidations.manage"],
    ("parametros", "modificar"): ["payment_links.parameters.manage"],
    ("movimientos", "leer"): ["movements.read", "movements.export"],
    ("movimientos", "modificar"): ["movements.status.update"],
    # codigos que usaba el front
    ("comercios", "leer"): ["merchants.read", "payment_links.read", "payment_links.lots.read",
                            "payment_links.liquidations.read", "payment_links.settlements.read",
                            "payment_links.advances.read", "payment_links.chargebacks.read"],
    ("comercios", "crear"): ["merchants.create", "payment_links.manage"],
    ("comercios", "modificar"): ["merchants.update", "merchants.categories.manage", "merchants.payment_methods.manage",
                                 "payment_links.manage", "payment_links.lots.manage",
                                 "payment_links.liquidations.manage", "payment_links.settlements.execute",
                                 "payment_links.advances.manage", "payment_links.chargebacks.manage",
                                 "payment_links.exceptions.manage", "payment_links.parameters.manage"],
    ("usuarios", "leer"): ["customers.read", "customers.documents.read", "customers.commissions.read",
                           "customers.cvu.read", "customers.legal_entities.read"],
    ("usuarios", "crear"): ["customers.cvu.manage"],
    ("usuarios", "modificar"): ["customers.update", "customers.status.update", "customers.commissions.manage",
                                "customers.cvu.manage"],
    ("usuarios", "borrar"): ["customers.delete"],
    ("impuestos", "leer"): all_of("taxes.", ".read"),
    ("impuestos", "crear"): ["taxes.catalog.manage", "taxes.assignments.manage", "taxes.registry.upload",
                             "taxes.filings.generate", "taxes.exemptions.manage"],
    ("impuestos", "modificar"): ["taxes.catalog.manage", "taxes.assignments.manage", "taxes.registry.confirm",
                                 "taxes.normalization.apply", "taxes.filings.generate", "taxes.filings.file",
                                 "taxes.filings.pay", "taxes.exemptions.manage", "taxes.exemptions.expire"],
    ("impuestos", "borrar"): ["taxes.registry.delete", "taxes.catalog.manage", "taxes.assignments.manage"],
    ("apis_externas", "leer"): ["apis.read"],
    ("apis_externas", "crear"): ["apis.manage"],
    ("apis_externas", "modificar"): ["apis.manage", "apis.restrictions.manage", "apis.webhooks.retry"],
    ("apis_externas", "borrar"): ["apis.manage"],
    ("resolvers", "leer"): ["apis.read"],
    ("resolvers", "crear"): ["apis.resolvers.manage"],
    ("resolvers", "modificar"): ["apis.resolvers.manage"],
    ("resolvers", "borrar"): ["apis.resolvers.manage"],
    ("roles_permisos", "leer"): ["backoffice.roles.read"],
    ("roles_permisos", "crear"): ["backoffice.roles.manage"],
    ("roles_permisos", "modificar"): ["backoffice.roles.manage"],
    ("roles_permisos", "borrar"): ["backoffice.roles.manage"],
    ("usuarios_backoffice", "leer"): ["backoffice.users.read"],
    ("usuarios_backoffice", "crear"): ["backoffice.users.invite"],
    ("usuarios_backoffice", "modificar"): ["backoffice.users.update", "backoffice.users.deactivate"],
    ("usuarios_backoffice", "borrar"): ["backoffice.users.deactivate"],
    ("gestor_integraciones", "leer"): ["system.integrations.read"],
    ("gestor_integraciones", "crear"): ["system.integrations.manage"],
    ("gestor_integraciones", "modificar"): ["system.integrations.manage"],
    ("gestor_integraciones", "borrar"): ["system.integrations.manage"],
}
for k, v in LEGACY.items():
    for c in v:
        assert c in CODES, (k, c)


def q(s):
    return "'" + s.replace("'", "''") + "'"


def sql_catalog():
    out = ["INSERT INTO public.permission_modules (code, name, description, icon, sort_order) VALUES"]
    out.append(",\n".join(f"    ({q(c)}, {q(n)}, {q(d)}, {q(i)}, {s})" for c, n, d, i, s in MODULES))
    out.append("ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,\n"
               "    icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order;\n")
    out.append("INSERT INTO public.permissions (code, module_code, name, description, is_sensitive, sort_order) VALUES")
    out.append(",\n".join(f"    ({q(c)}, {q(m)}, {q(n)}, {q(d)}, {'true' if s else 'false'}, {o})" for c, m, n, d, s, o in P))
    out.append("ON CONFLICT (code) DO UPDATE SET module_code = EXCLUDED.module_code, name = EXCLUDED.name,\n"
               "    description = EXCLUDED.description, is_sensitive = EXCLUDED.is_sensitive, sort_order = EXCLUDED.sort_order;\n")
    rows = [(r, a, c) for (r, a), cs in sorted(LEGACY.items()) for c in cs]
    out.append("INSERT INTO public.rbac_legacy_permission_map (resource, action, permission_code) VALUES")
    out.append(",\n".join(f"    ({q(r)}, {q(a)}, {q(c)})" for r, a, c in rows))
    out.append("ON CONFLICT DO NOTHING;")
    return "\n".join(out)


def ts_codes():
    lines = ["// GENERADO por scripts/rbac_catalog.py. No editar a mano:",
             "// para agregar un permiso, sumarlo ahi, regenerar y crear la migracion.",
             "", "export const PERMISSION_CODES = ["]
    lines += [f'  "{c}",' for c, *_ in P]
    lines += ["] as const;", "", "export type PermissionCode = (typeof PERMISSION_CODES)[number];", ""]
    lines += ["/** Esquema viejo `recurso:accion` -> permisos nuevos (transicion de useCan().can). */",
              "export const LEGACY_PERMISSION_MAP: Record<string, readonly PermissionCode[]> = {"]
    for (resource, action), codes in sorted(LEGACY.items()):
        joined = ", ".join(f'"{c}"' for c in codes)
        lines.append(f'  "{resource}:{action}": [{joined}],')
    lines += ["};", ""]
    return "\n".join(lines)


SEED_HEADER = """-- ============================================================================
-- supabase/seeds/rbac_catalog.sql  (GENERADO por scripts/rbac_catalog.py)
--
-- Catalogo RBAC del backoffice: modulos, permisos y equivalencias del esquema
-- viejo. Idempotente (upsert): sirve para levantar una base nueva despues de
-- las migraciones, o para re-sincronizar el catalogo.
--
-- Para agregar un permiso: sumarlo en scripts/rbac_catalog.py, correr
--   python scripts/rbac_catalog.py
-- y crear una migracion nueva con el bloque generado (o este seed).
-- Un permiso nuevo arranca sin asignar (minimo privilegio); el rol Admin
-- (is_superadmin) lo tiene automaticamente.
-- ============================================================================

BEGIN;

"""


def main():
    root = Path(__file__).resolve().parent.parent
    (root / "supabase" / "seeds" / "rbac_catalog.sql").write_text(
        SEED_HEADER + sql_catalog() + "\n\nCOMMIT;\n", encoding="utf-8")
    (root / "src" / "features" / "rbac" / "permission-codes.ts").write_text(ts_codes(), encoding="utf-8")
    print(len(MODULES), "modulos,", len(P), "permisos,", sum(len(v) for v in LEGACY.values()), "equivalencias")


if __name__ == "__main__":
    main()
