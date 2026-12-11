-- ============================================================================
-- Limpieza para pruebas: lotes, movimientos, ledger y recaudadora a cero
--
-- NO es una migracion: no va en supabase/migrations porque borraria produccion
-- en el proximo despliegue. Se corre a mano en el SQL Editor de Supabase, en un
-- proyecto de PRUEBAS, cuando se quiere empezar de cero.
--
-- Borra:
--   * Lotes de acreditacion y sus ventas, importaciones del archivo de Payway,
--     conciliaciones con la recaudadora y ejecuciones de acreditacion.
--   * Adelantos, compensaciones, deudas, recuperos y contracargos.
--   * Todos los movimientos (transactions), su historial de estados, sus
--     impuestos y los pagos de links (cliente_links_pago_pagos).
--   * Todo el ledger (asientos): la recaudadora de Payway, liquidaciones por
--     acreditar, adelantos y deudas quedan en 0.
--   * Pone en 0 los saldos de todas las subcuentas.
--   * Y cualquier otra tabla que apunte a esas (se listan antes de borrar).
--
-- No toca: clientes, comercios, subcuentas, links de pago, tasas, impuestos,
-- parametros, usuarios, permisos ni auditoria de seguridad.
--
-- Para correrlo: cambiar 'NO' por 'BORRAR TODO' en v_confirmar (abajo).
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '10min';

DO $$
DECLARE
    v_confirmar CONSTANT text := 'BORRAR TODO';   -- <- escribir 'BORRAR TODO' para ejecutar

    -- Raiz de lo que se borra (las que no existan se saltean).
    v_raiz CONSTANT text[] := ARRAY[
        'lote_movimientos', 'lotes_acreditacion',
        'liquidaciones_renglones', 'liquidaciones_importaciones', 'liquidacion_conciliaciones',
        'acreditacion_ejecucion_items', 'acreditacion_ejecuciones',
        'adelanto_compensaciones', 'adelanto_operaciones', 'adelantos',
        'deuda_recuperaciones', 'deudas_comercio', 'contracargos', 'conciliaciones',
        'transaction_taxes', 'transaction_status_history', 'ledger_entries',
        'transactions', 'cliente_links_pago_pagos'];

    -- Si el borrado en cascada llega a alguna de estas, se cancela todo.
    v_protegidas CONSTANT text[] := ARRAY[
        'clientes', 'comercios', 'subaccounts', 'subaccount_balances', 'ledger_accounts',
        'cliente_links_pago', 'comercio_banderas', 'comercio_establecimientos', 'banderas',
        'taxes', 'tax_assignments', 'parametros_globales', 'backoffice_users', 'admin_users',
        'security_events', 'people', 'company_profiles', 'customer_team_members'];

    v_tablas  text[];
    v_lista   text;
    v_tabla   text;
    v_filas   bigint;
BEGIN
    IF v_confirmar <> 'BORRAR TODO' THEN
        RAISE EXCEPTION 'Limpieza cancelada: cambiá v_confirmar a ''BORRAR TODO'' para ejecutarla';
    END IF;

    -- Tablas raiz + todas las que las referencian (recursivo), solo de public.
    WITH RECURSIVE dep(rel) AS (
        SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = ANY (v_raiz) AND c.relkind = 'r'
        UNION
        SELECT con.conrelid FROM pg_constraint con JOIN dep ON con.confrelid = dep.rel
         WHERE con.contype = 'f'
    )
    SELECT array_agg(DISTINCT c.relname ORDER BY c.relname) INTO v_tablas
      FROM dep JOIN pg_class c ON c.oid = dep.rel
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public';

    IF v_tablas && v_protegidas THEN
        RAISE EXCEPTION 'Limpieza cancelada: el borrado alcanzaría tablas de configuración (%)',
            array_to_string(ARRAY(SELECT unnest(v_tablas) INTERSECT SELECT unnest(v_protegidas)), ', ');
    END IF;

    FOREACH v_tabla IN ARRAY v_tablas LOOP
        EXECUTE format('SELECT count(*) FROM public.%I', v_tabla) INTO v_filas;
        RAISE NOTICE 'Se vacía public.% (% filas)', v_tabla, v_filas;
    END LOOP;

    -- El ledger es inmutable por diseño: se apagan sus guardas solo para esto.
    ALTER TABLE public.ledger_entries DISABLE TRIGGER ledger_entries_no_truncate;
    ALTER TABLE public.ledger_entries DISABLE TRIGGER ledger_entries_guard;

    SELECT string_agg(format('public.%I', t), ', ') INTO v_lista FROM unnest(v_tablas) t;
    EXECUTE 'TRUNCATE ' || v_lista || ' RESTART IDENTITY';

    ALTER TABLE public.ledger_entries ENABLE TRIGGER ledger_entries_guard;
    ALTER TABLE public.ledger_entries ENABLE TRIGGER ledger_entries_no_truncate;

    -- Saldos en 0 (la guarda de subaccount_balances solo deja moverlos al ledger).
    PERFORM set_config('molipay.ledger_posting', 'on', true);
    UPDATE public.subaccount_balances
       SET saldo_disponible = 0, saldo_retenido = 0, saldo_conciliado = 0
     WHERE saldo_disponible <> 0 OR saldo_retenido <> 0 OR saldo_conciliado <> 0;
    GET DIAGNOSTICS v_filas = ROW_COUNT;
    PERFORM set_config('molipay.ledger_posting', 'off', true);
    RAISE NOTICE 'Subcuentas puestas en 0: %', v_filas;

    RAISE NOTICE 'Listo: % tablas vacías. Recaudadora, liquidaciones por acreditar, adelantos y deudas en 0.',
        cardinality(v_tablas);
END;
$$;

COMMIT;
