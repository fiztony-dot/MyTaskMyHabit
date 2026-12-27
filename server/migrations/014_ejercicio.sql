-- Ejecutar en el proyecto clpowitmhoibiuszetpg (mytaskmyhabit)
--
-- Migración 014: tablas de Ejercicio (ver docs/EJERCICIO_HEALTH_CONNECT.md)
--
-- NO ejecutar automáticamente. Pegar el fichero entero en el SQL Editor de Supabase.
-- Todo va en una transacción: si algo no encaja, no se aplica nada.
-- Es idempotente. No modifica ninguna tabla existente.
--
-- Rollback (solo si las tablas están vacías o ya respaldadas):
--   DROP FUNCTION IF EXISTS ejercicio_aplicar_cambios(BIGINT, JSONB);
--   DROP TABLE IF EXISTS ejercicio_sesiones, ejercicio_pasos_diarios, ejercicio_fc_reposo;

BEGIN;

-- ── 1. Tablas ────────────────────────────────────────────────────────────────
-- cliente_en: cuándo cambió en el móvil. eliminado_en: borrado lógico.
-- fecha: día local ya calculado por Android. Un valor que falta es NULL, nunca 0.

CREATE TABLE IF NOT EXISTS ejercicio_sesiones (
  usuario_id     BIGINT           NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  origen         TEXT             NOT NULL,
  inicio         TIMESTAMPTZ      NOT NULL,
  fin            TIMESTAMPTZ      NOT NULL,
  desfase_seg    INTEGER          NOT NULL,
  fecha          DATE             NOT NULL,
  tipo           INTEGER          NOT NULL,
  titulo         TEXT,
  etiqueta       TEXT             CHECK (char_length(etiqueta) <= 40),
  duracion_seg   INTEGER          NOT NULL CHECK (duracion_seg >= 0),
  activo_seg     INTEGER          NOT NULL CHECK (activo_seg >= 0),
  distancia_m    DOUBLE PRECISION CHECK (distancia_m >= 0),
  kcal_activas   DOUBLE PRECISION CHECK (kcal_activas >= 0),
  kcal_totales   DOUBLE PRECISION CHECK (kcal_totales >= 0),
  fc_media       INTEGER          CHECK (fc_media > 0),
  fc_maxima      INTEGER          CHECK (fc_maxima > 0),
  segmentos      JSONB            NOT NULL DEFAULT '[]'::jsonb,
  cliente_en     TIMESTAMPTZ      NOT NULL,
  actualizado_en TIMESTAMPTZ      NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, origen, inicio)
);

CREATE TABLE IF NOT EXISTS ejercicio_pasos_diarios (
  usuario_id     BIGINT           NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  fecha          DATE             NOT NULL,
  pasos          INTEGER          CHECK (pasos >= 0),
  distancia_m    DOUBLE PRECISION CHECK (distancia_m >= 0),
  objetivo       INTEGER          CHECK (objetivo >= 0),
  cliente_en     TIMESTAMPTZ      NOT NULL,
  actualizado_en TIMESTAMPTZ      NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, fecha)
);

CREATE TABLE IF NOT EXISTS ejercicio_fc_reposo (
  usuario_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  fecha          DATE        NOT NULL,
  bpm            INTEGER     NOT NULL CHECK (bpm > 0),
  cliente_en     TIMESTAMPTZ NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, fecha)
);

-- ── 2. Índices ───────────────────────────────────────────────────────────────
-- En las tablas diarias, (usuario_id, fecha) ya es la clave primaria.

CREATE INDEX IF NOT EXISTS idx_ejercicio_sesiones_fecha
  ON ejercicio_sesiones (usuario_id, fecha);
CREATE INDEX IF NOT EXISTS idx_ejercicio_sesiones_actualizado
  ON ejercicio_sesiones (usuario_id, actualizado_en);
CREATE INDEX IF NOT EXISTS idx_ejercicio_pasos_diarios_actualizado
  ON ejercicio_pasos_diarios (usuario_id, actualizado_en);
CREATE INDEX IF NOT EXISTS idx_ejercicio_fc_reposo_actualizado
  ON ejercicio_fc_reposo (usuario_id, actualizado_en);

-- ── 3. RLS y permisos ────────────────────────────────────────────────────────
-- RLS sin políticas: solo entra la service_role del Worker. El borrado es lógico y
-- no necesita DELETE (en Supabase service_role lo tiene igualmente por defecto).

ALTER TABLE ejercicio_sesiones      ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejercicio_pasos_diarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE ejercicio_fc_reposo     ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE ejercicio_sesiones, ejercicio_pasos_diarios, ejercicio_fc_reposo
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE ejercicio_sesiones, ejercicio_pasos_diarios, ejercicio_fc_reposo
  TO service_role;

-- ── 4. Aplicación de un lote de cambios ──────────────────────────────────────
-- p_ops: [{ i, tipo: 'sesion'|'pasos'|'fcReposo', cliente_en, eliminada, datos: {fila} }]
-- Cada operación lleva la fila completa. Se inserta o actualiza por clave:
--   · un cliente_en más antiguo que el guardado se ignora;
--   · repetir una operación no cambia nada (ni actualizado_en);
--   · eliminada = true marca eliminado_en (si la fila no existía, se crea ya
--     marcada, para que un envío anterior que llegue tarde no la resucite);
--   · lo que no viene en el lote no se toca: la ausencia nunca borra.
-- Cada operación va en su propio bloque: una mala no anula las demás.

CREATE OR REPLACE FUNCTION ejercicio_aplicar_cambios(p_usuario_id BIGINT, p_ops JSONB)
RETURNS JSONB
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  op          JSONB;
  v_cliente   TIMESTAMPTZ;
  v_eliminado TIMESTAMPTZ;
  v_filas     INTEGER;
  aplicadas   INTEGER := 0;
  ignoradas   INTEGER := 0;
  rechazadas  JSONB := '[]'::jsonb;
BEGIN
  FOR op IN SELECT value FROM jsonb_array_elements(p_ops)
  LOOP
    BEGIN
      v_cliente := (op->>'cliente_en')::timestamptz;
      v_eliminado := CASE WHEN COALESCE((op->>'eliminada')::boolean, false) THEN v_cliente END;

      -- usuario_id lo pone el servidor: nunca se lee de los datos
      IF op->>'tipo' = 'sesion' THEN
        INSERT INTO ejercicio_sesiones AS t (
          usuario_id, origen, inicio, fin, desfase_seg, fecha, tipo, titulo, etiqueta,
          duracion_seg, activo_seg, distancia_m, kcal_activas, kcal_totales, fc_media, fc_maxima,
          segmentos, cliente_en, actualizado_en, eliminado_en)
        SELECT p_usuario_id, r.origen, r.inicio, r.fin, r.desfase_seg, r.fecha, r.tipo, r.titulo, r.etiqueta,
          r.duracion_seg, r.activo_seg, r.distancia_m, r.kcal_activas, r.kcal_totales, r.fc_media, r.fc_maxima,
          COALESCE(r.segmentos, '[]'::jsonb), v_cliente, now(), v_eliminado
          FROM jsonb_populate_record(NULL::ejercicio_sesiones, op->'datos') AS r
        ON CONFLICT (usuario_id, origen, inicio) DO UPDATE SET
          fin = excluded.fin, desfase_seg = excluded.desfase_seg, fecha = excluded.fecha,
          tipo = excluded.tipo, titulo = excluded.titulo, etiqueta = excluded.etiqueta,
          duracion_seg = excluded.duracion_seg, activo_seg = excluded.activo_seg,
          distancia_m = excluded.distancia_m, kcal_activas = excluded.kcal_activas,
          kcal_totales = excluded.kcal_totales, fc_media = excluded.fc_media,
          fc_maxima = excluded.fc_maxima, segmentos = excluded.segmentos,
          cliente_en = excluded.cliente_en, actualizado_en = excluded.actualizado_en,
          eliminado_en = excluded.eliminado_en
        WHERE excluded.cliente_en >= t.cliente_en
          AND (to_jsonb(t.*) - 'actualizado_en') IS DISTINCT FROM (to_jsonb(excluded.*) - 'actualizado_en');

      ELSIF op->>'tipo' = 'pasos' THEN
        INSERT INTO ejercicio_pasos_diarios AS t (
          usuario_id, fecha, pasos, distancia_m, objetivo, cliente_en, actualizado_en, eliminado_en)
        SELECT p_usuario_id, r.fecha, r.pasos, r.distancia_m, r.objetivo, v_cliente, now(), v_eliminado
          FROM jsonb_populate_record(NULL::ejercicio_pasos_diarios, op->'datos') AS r
        ON CONFLICT (usuario_id, fecha) DO UPDATE SET
          pasos = excluded.pasos, distancia_m = excluded.distancia_m, objetivo = excluded.objetivo,
          cliente_en = excluded.cliente_en, actualizado_en = excluded.actualizado_en,
          eliminado_en = excluded.eliminado_en
        WHERE excluded.cliente_en >= t.cliente_en
          AND (to_jsonb(t.*) - 'actualizado_en') IS DISTINCT FROM (to_jsonb(excluded.*) - 'actualizado_en');

      ELSIF op->>'tipo' = 'fcReposo' THEN
        INSERT INTO ejercicio_fc_reposo AS t (
          usuario_id, fecha, bpm, cliente_en, actualizado_en, eliminado_en)
        SELECT p_usuario_id, r.fecha, r.bpm, v_cliente, now(), v_eliminado
          FROM jsonb_populate_record(NULL::ejercicio_fc_reposo, op->'datos') AS r
        ON CONFLICT (usuario_id, fecha) DO UPDATE SET
          bpm = excluded.bpm, cliente_en = excluded.cliente_en,
          actualizado_en = excluded.actualizado_en, eliminado_en = excluded.eliminado_en
        WHERE excluded.cliente_en >= t.cliente_en
          AND (to_jsonb(t.*) - 'actualizado_en') IS DISTINCT FROM (to_jsonb(excluded.*) - 'actualizado_en');

      ELSE
        RAISE EXCEPTION USING ERRCODE = '22023';
      END IF;

      GET DIAGNOSTICS v_filas = ROW_COUNT;
      IF v_filas > 0 THEN
        aplicadas := aplicadas + 1;
      ELSE
        ignoradas := ignoradas + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Solo el código: el mensaje de Postgres puede contener datos de salud
      rechazadas := rechazadas || jsonb_build_object('i', op->'i', 'codigo', SQLSTATE);
    END;
  END LOOP;

  RETURN jsonb_build_object('aplicadas', aplicadas, 'ignoradas', ignoradas, 'rechazadas', rechazadas);
END $$;

REVOKE ALL ON FUNCTION ejercicio_aplicar_cambios(BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ejercicio_aplicar_cambios(BIGINT, JSONB) TO service_role;

-- ── 5. Comprobación antes de confirmar ───────────────────────────────────────
-- Si ya existía una tabla con otra forma o algún permiso no es el esperado, se
-- aborta todo.

DO $$
DECLARE r RECORD; n INTEGER; t REGCLASS; clave TEXT;
  f CONSTANT TEXT := 'public.ejercicio_aplicar_cambios(bigint, jsonb)';
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('ejercicio_sesiones',      20, 'PRIMARY KEY (usuario_id, origen, inicio)'),
      ('ejercicio_pasos_diarios',  8, 'PRIMARY KEY (usuario_id, fecha)'),
      ('ejercicio_fc_reposo',      6, 'PRIMARY KEY (usuario_id, fecha)')) AS v(tabla, columnas, pk)
  LOOP
    t := format('public.%I', r.tabla)::regclass;
    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = r.tabla;
    IF n <> r.columnas THEN
      RAISE EXCEPTION '014: la tabla % tiene % columnas y se esperaban %', r.tabla, n, r.columnas;
    END IF;
    SELECT pg_get_constraintdef(oid) INTO clave FROM pg_constraint WHERE conrelid = t AND contype = 'p';
    IF clave IS DISTINCT FROM r.pk THEN
      RAISE EXCEPTION '014: la tabla % no tiene la clave primaria esperada', r.tabla;
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = t) THEN
      RAISE EXCEPTION '014: la tabla % no tiene RLS', r.tabla;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = t) THEN
      RAISE EXCEPTION '014: la tabla % tiene políticas y no debería', r.tabla;
    END IF;
    IF has_table_privilege('anon', t, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('authenticated', t, 'SELECT, INSERT, UPDATE, DELETE') THEN
      RAISE EXCEPTION '014: anon o authenticated tienen permisos sobre %', r.tabla;
    END IF;
    IF NOT (has_table_privilege('service_role', t, 'SELECT')
            AND has_table_privilege('service_role', t, 'INSERT')
            AND has_table_privilege('service_role', t, 'UPDATE')) THEN
      RAISE EXCEPTION '014: service_role no tiene permisos sobre %', r.tabla;
    END IF;
  END LOOP;

  IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
    RAISE EXCEPTION '014: anon o authenticated pueden ejecutar la función';
  END IF;
  IF NOT has_function_privilege('service_role', f, 'EXECUTE') THEN
    RAISE EXCEPTION '014: service_role no puede ejecutar la función';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Comprobación final: deben salir 4 filas (3 tablas y la función) con
-- anon_puede = false, authenticated_puede = false y service_role_puede = true.
-- En las tablas, detalle = 'RLS activado'; en la función,
-- 'SECURITY INVOKER, search_path=public'.
SELECT c.relname AS objeto,
       CASE WHEN c.relrowsecurity THEN 'RLS activado' ELSE 'SIN RLS' END AS detalle,
       has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')          AS anon_puede,
       has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS authenticated_puede,
       has_table_privilege('service_role', c.oid, 'SELECT, INSERT, UPDATE')          AS service_role_puede
  FROM pg_class c
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname LIKE 'ejercicio%'
UNION ALL
SELECT p.proname || '()',
       CASE WHEN p.prosecdef THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END
         || ', ' || COALESCE(array_to_string(p.proconfig, ', '), 'SIN search_path'),
       has_function_privilege('anon', p.oid, 'EXECUTE'),
       has_function_privilege('authenticated', p.oid, 'EXECUTE'),
       has_function_privilege('service_role', p.oid, 'EXECUTE')
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'ejercicio_aplicar_cambios'
 ORDER BY 1;
