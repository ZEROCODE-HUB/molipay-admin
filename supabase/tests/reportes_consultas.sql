-- ============================================================================
-- Pruebas de consultas del modulo de Reportes (y regla de un comercio).
--
-- Corre dentro de una transaccion que NO se confirma: nada queda guardado.
-- Necesita las migraciones de reportes (20261207100000..20261207130000)
-- aplicadas o cargadas antes en la misma transaccion.
-- Cada prueba deja una fila en _t (prueba, ok, detalle). Al final: SELECT * FROM _t.
-- ============================================================================

CREATE TEMP TABLE _t (n serial, prueba text, ok boolean, detalle text);

-- Sesion como operador de backoffice (permisos reports.*).
SELECT set_config('request.jwt.claim.sub', (SELECT id::text FROM public.backoffice_users WHERE staff_code = 'andres'), true);
SELECT set_config('request.jwt.claims',
       jsonb_build_object('sub', (SELECT id FROM public.backoffice_users WHERE staff_code = 'andres'), 'role', 'authenticated')::text, true);

DO $$
DECLARE
    v_n      bigint;
    v_txt    text;
    v_bad    text;
    v_id     uuid;
    v_mes    date := (date_trunc('month', public._hoy_ar()) - interval '1 month')::date;
    v_cuit   text;
    v_staff  text;
    v_leg    text;
    v_r      record;
    v_err    text;
BEGIN
    -- 1. Comisiones
    BEGIN
        SELECT count(*) INTO v_n FROM public.reporte_comisiones(12);
        SELECT string_agg(DISTINCT tipo, ', ') INTO v_txt FROM public.reporte_comisiones(12);
        INSERT INTO _t (prueba, ok, detalle) VALUES ('comisiones: responde', true, v_n || ' filas; tipos: ' || coalesce(v_txt, '-'));
        SELECT count(*) INTO v_n FROM public.reporte_comisiones(12) WHERE comision < 0 OR iva < 0 OR cantidad <= 0;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('comisiones: sin negativos ni cantidades en 0', v_n = 0, v_n || ' filas raras');
        SELECT count(*) INTO v_n FROM public.reporte_comisiones(12) WHERE en_curso AND periodo <> to_char(public._hoy_ar(), 'YYYY-MM');
        INSERT INTO _t (prueba, ok, detalle) VALUES ('comisiones: "en curso" solo el mes actual', v_n = 0, v_n || ' filas mal marcadas');
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('comisiones', false, SQLERRM);
    END;

    -- 2. Unidad de negocio
    BEGIN
        SELECT count(*), string_agg(unidad, ', ') INTO v_n, v_txt FROM public.reporte_unidad_negocio(to_char(public._hoy_ar(), 'YYYY-MM'));
        INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad: 3 unidades (CVU, Link de Pago, E-commerce)', v_n = 3, v_txt);
        SELECT count(*) INTO v_n FROM public.reporte_unidad_negocio(to_char(public._hoy_ar(), 'YYYY-MM')) WHERE neto <> genera_molipay;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad: neto = lo que genera MoliPay', v_n = 0, v_n || ' diferencias');
        SELECT string_agg(format('%s gen=%s pw=%s tot=%s', unidad, genera_molipay, payway, volumen), ' | ') INTO v_txt
          FROM public.reporte_unidad_negocio(to_char(v_mes, 'YYYY-MM'));
        INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad: mes anterior', true, v_txt);
        BEGIN
            PERFORM * FROM public.reporte_unidad_negocio('2026-13');
            INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad: rechaza periodo invalido', false, 'no dio error');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad: rechaza periodo invalido', true, SQLERRM);
        END;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('unidad', false, SQLERRM);
    END;

    -- 3. Movimientos por CUIT (cliente con mas operaciones)
    BEGIN
        SELECT c.cuit INTO v_cuit FROM public.transactions t JOIN public.clientes c ON c.id = t.cliente_id
         WHERE t.tipo IN ('deposito', 'transferencia', 'retiro') GROUP BY c.cuit ORDER BY count(*) DESC LIMIT 1;
        IF v_cuit IS NULL THEN
            -- La base no tiene depositos ni transferencias: se prueba con un cliente cualquiera.
            SELECT c.cuit INTO v_cuit FROM public.clientes c ORDER BY c.created_at LIMIT 1;
            SELECT count(*) INTO v_n FROM public.reporte_movimientos_cuit(v_cuit);
            INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: responde (base sin depósitos ni transferencias)', v_n = 0, 'CUIT ' || v_cuit || ': ' || v_n || ' movimientos');
        ELSE
            SELECT count(*) INTO v_n FROM public.reporte_movimientos_cuit(v_cuit);
            INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: CUIT con operaciones', v_n > 0, 'CUIT ' || v_cuit || ': ' || v_n || ' movimientos');
        END IF;
        SELECT count(*) INTO v_n FROM public.reporte_movimientos_cuit(v_cuit) WHERE tipo NOT IN ('Depósito', 'Retiro');
        INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: tipo Depósito/Retiro', v_n = 0, v_n || ' con otro tipo');
        SELECT count(*) INTO v_n FROM public.reporte_movimientos_cuit(v_cuit) WHERE tipo = 'Depósito' AND cuit_contraparte IS NOT NULL;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: depósitos con CUIT del ordenante', true, v_n || ' depósitos con CUIT de origen');
        BEGIN
            PERFORM * FROM public.reporte_movimientos_cuit('123');
            INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: rechaza CUIT invalido', false, 'no dio error');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos: rechaza CUIT invalido', true, SQLERRM);
        END;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('movimientos', false, SQLERRM);
    END;

    -- 4. Actividad + auditoria por campo (solo agregar)
    BEGIN
        SELECT c.legajo INTO v_leg FROM public.clientes c ORDER BY c.created_at DESC LIMIT 1;
        UPDATE public.clientes SET nombre = nombre || ' (prueba)' WHERE legajo = v_leg;
        SELECT count(*) INTO v_n FROM public.auditoria_cambios WHERE cliente_legajo = v_leg AND campo = 'nombre';
        INSERT INTO _t (prueba, ok, detalle) VALUES ('auditoria: registra cambio de campo', v_n > 0, v_leg || ': ' || v_n || ' cambio(s) de nombre');
        SELECT count(*) INTO v_n FROM public.reporte_actividad(v_leg, NULL, NULL) WHERE campo LIKE 'clientes · nombre%';
        INSERT INTO _t (prueba, ok, detalle) VALUES ('actividad: legajo de cliente muestra el cambio', v_n > 0, v_n || ' fila(s)');
        SELECT count(*) INTO v_n FROM public.reporte_actividad('andres', NULL, NULL);
        INSERT INTO _t (prueba, ok, detalle) VALUES ('actividad: legajo de operador', v_n > 0, 'andres: ' || v_n || ' registros');
        BEGIN
            DELETE FROM public.auditoria_cambios WHERE cliente_legajo = v_leg;
            INSERT INTO _t (prueba, ok, detalle) VALUES ('auditoria: no se puede borrar', false, 'se borró');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('auditoria: no se puede borrar', true, SQLERRM);
        END;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('actividad', false, SQLERRM);
    END;

    -- 5. BLP
    BEGIN
        SELECT count(*) INTO v_n FROM public.reporte_blp();
        INSERT INTO _t (prueba, ok, detalle) VALUES ('blp: responde', true, v_n || ' archivos importados');
        SELECT count(*) INTO v_n FROM public.reporte_blp()
         WHERE estado NOT IN ('Liquidada', 'En proceso', 'Con error', 'Pendiente');
        INSERT INTO _t (prueba, ok, detalle) VALUES ('blp: estados validos', v_n = 0, v_n || ' con estado raro');
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('blp', false, SQLERRM);
    END;

    -- 6. Impuestos
    BEGIN
        SELECT count(*), string_agg(DISTINCT impuesto, ', ') INTO v_n, v_txt FROM public.reporte_presentaciones_impuestos();
        INSERT INTO _t (prueba, ok, detalle) VALUES ('impuestos: responde', true, v_n || ' presentaciones; ' || coalesce(v_txt, '-'));
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('impuestos', false, SQLERRM);
    END;

    -- 7. AFIP: generar y validar el largo de cada registro contra el manual
    BEGIN
        IF coalesce(public._afip_texto_param('bcra_cuit_entidad'), '') !~ '^\d{11}$' THEN
            INSERT INTO public.parametros_globales (clave, valor, descripcion) VALUES ('bcra_cuit_entidad', '30999999995', 'prueba')
            ON CONFLICT (clave) DO UPDATE SET valor = '30999999995';
        END IF;
        PERFORM public.afip_guardar_parametros(1, 1, 'MONEY LIFE SRL PRUEBA');   -- umbral bajo: entra todo

        SELECT count(*) INTO v_n FROM public.afip_periodos();
        INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: lista meses cerrados', v_n > 0, v_n || ' meses');

        FOREACH v_txt IN ARRAY ARRAY['8125', '8126'] LOOP
            IF v_txt = '8126' AND v_mes < '2026-04-01' THEN CONTINUE; END IF;
            v_id := public.afip_generar(v_txt, v_mes, NULL);
            SELECT string_agg(DISTINCT left(l, 2) || '=' || length(l), ' ') INTO v_bad
              FROM public.afip_presentaciones p, regexp_split_to_table(rtrim(p.contenido, E'\r\n'), E'\r\n') l
             WHERE p.id = v_id
               AND length(l) <> CASE v_txt
                    WHEN '8125' THEN CASE left(l, 2) WHEN '01' THEN 261 WHEN '02' THEN 42 WHEN '03' THEN 41 END
                    ELSE CASE left(l, 2) WHEN '01' THEN 259 WHEN '02' THEN 203 WHEN '03' THEN 540
                                         WHEN '04' THEN 102 WHEN '05' THEN 34 WHEN '06' THEN 36 END END;
            SELECT p.cantidad_registros, p.nombre_archivo,
                   (SELECT count(*) FROM regexp_split_to_table(rtrim(p.contenido, E'\r\n'), E'\r\n') l) AS lineas,
                   substr(p.contenido, 252, 10) AS cant8125, substr(p.contenido, 250, 10) AS cant8126
              INTO v_r FROM public.afip_presentaciones p WHERE p.id = v_id;
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip F.' || v_txt || ': largo de cada registro', v_bad IS NULL,
                coalesce('registros con largo mal: ' || v_bad, 'ok') || ' · ' || v_r.nombre_archivo || ' · ' || v_r.lineas || ' líneas');
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip F.' || v_txt || ': cantidad de registros en cabecera',
                (CASE v_txt WHEN '8125' THEN v_r.cant8125 ELSE v_r.cant8126 END)::int = v_r.lineas
                AND v_r.cantidad_registros = v_r.lineas,
                'cabecera=' || CASE v_txt WHEN '8125' THEN v_r.cant8125 ELSE v_r.cant8126 END || ' líneas=' || v_r.lineas);
        END LOOP;

        -- Presentado -> congelado -> rectificativa
        v_id := (SELECT id FROM public.afip_presentaciones WHERE formulario = '8125' AND periodo = v_mes AND estado = 'generada');
        PERFORM public.afip_marcar_presentado(v_id, 'ACUSE-PRUEBA', NULL);
        BEGIN
            UPDATE public.afip_presentaciones SET contenido = 'x' WHERE id = v_id;
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: presentada queda congelada', false, 'se pudo modificar');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: presentada queda congelada', true, SQLERRM);
        END;
        BEGIN
            PERFORM public.afip_generar('8125', v_mes, NULL);
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: rectificativa exige motivo', false, 'generó sin motivo');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: rectificativa exige motivo', true, SQLERRM);
        END;
        v_id := public.afip_generar('8125', v_mes, 'prueba de rectificativa');
        SELECT secuencia, substr(contenido, 20, 2), nombre_archivo INTO v_r FROM public.afip_presentaciones WHERE id = v_id;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: rectificativa sube la secuencia',
            v_r.secuencia = 1 AND v_r.substr = '01' AND v_r.nombre_archivo LIKE '%.0001.txt', v_r.nombre_archivo);
        BEGIN
            PERFORM public.afip_generar('8125', date_trunc('month', public._hoy_ar())::date, NULL);
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: no genera el mes en curso', false, 'generó');
        EXCEPTION WHEN OTHERS THEN
            INSERT INTO _t (prueba, ok, detalle) VALUES ('afip: no genera el mes en curso', true, SQLERRM);
        END;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('afip', false, SQLERRM);
    END;

    -- 8. Tareas manuales
    BEGIN
        SELECT string_agg(x ->> 'tarea' || ' ' || coalesce(x ->> 'referencia', '') || ': ' || (x ->> 'resultado'), ' | ')
          INTO v_txt FROM jsonb_array_elements(public.reportes_ejecutar_tarea('mensual')) x;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('tarea mensual', true, coalesce(v_txt, 'nada pendiente'));
        SELECT count(*) INTO v_n FROM public.comisiones_cierres WHERE periodo = to_char(v_mes, 'YYYY-MM');
        INSERT INTO _t (prueba, ok, detalle) VALUES ('tarea mensual: mes anterior cerrado', v_n > 0, v_n || ' filas en el cierre');
        SELECT count(*) INTO v_n FROM public.reporte_comisiones(12) WHERE periodo = to_char(v_mes, 'YYYY-MM') AND en_curso;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('comisiones: mes cerrado sale de la foto', v_n = 0, v_n || ' filas en curso');
        SELECT string_agg(x ->> 'tarea' || ' ' || coalesce(x ->> 'referencia', '') || ': ' || (x ->> 'resultado') || ' ' || coalesce(x ->> 'detalle', ''), ' | ')
          INTO v_txt FROM jsonb_array_elements(public.reportes_ejecutar_tarea('diaria')) x;
        INSERT INTO _t (prueba, ok, detalle) VALUES ('tarea diaria (tramos)', v_txt IS NULL OR v_txt NOT LIKE '%: error%', coalesce(v_txt, 'nada pendiente'));
        SELECT string_agg(x ->> 'tarea' || ': ' || (x ->> 'resultado') || ' ' || coalesce(x ->> 'detalle', ''), ' | ')
          INTO v_txt FROM jsonb_array_elements(public.reportes_ejecutar_tarea('fondos')) x;
        SELECT count(*) INTO v_n FROM public.fondos_fotos WHERE fecha = public._hoy_ar();
        INSERT INTO _t (prueba, ok, detalle) VALUES ('tarea fondos: foto del día', v_n = 1, coalesce(v_txt, 'sin alerta'));
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('tareas', false, SQLERRM);
    END;

    -- 9. Un comercio por cliente
    BEGIN
        SELECT co.legajo INTO v_leg FROM public.comercios co GROUP BY co.legajo HAVING count(*) = 1 LIMIT 1;
        BEGIN
            INSERT INTO public.comercios (usuario, legajo, nombre_comercio, estado)
            SELECT usuario, legajo, 'Segundo comercio (prueba)', estado FROM public.comercios WHERE legajo = v_leg LIMIT 1;
            INSERT INTO _t (prueba, ok, detalle) VALUES ('un comercio por cliente', false, 'permitió un segundo comercio');
        EXCEPTION WHEN OTHERS THEN
            v_err := SQLERRM;
            INSERT INTO _t (prueba, ok, detalle) VALUES ('un comercio por cliente', v_err LIKE '%ya tiene un comercio%', v_err);
        END;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO _t (prueba, ok, detalle) VALUES ('un comercio por cliente', false, SQLERRM);
    END;
END;
$$;

SELECT n, prueba, ok, detalle FROM _t ORDER BY n;
