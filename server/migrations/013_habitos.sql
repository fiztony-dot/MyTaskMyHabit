-- Ejecutar en el proyecto clpowitmhoibiuszetpg (mytaskmyhabit)
--
-- Migración 013: tablas de Hábitos (ver docs/HABITOS_MIGRACION.md)
--
-- NO ejecutar automáticamente. Pegar el fichero entero en el SQL Editor de Supabase.
-- Todo va en una transacción: si algo no encaja, no se aplica nada.
-- Es idempotente. No modifica ninguna tabla existente. No depende de la 007.
--
-- Rollback (solo si las tablas están vacías o ya respaldadas):
--   DROP FUNCTION IF EXISTS habitos_aplicar_cambios(BIGINT, JSONB);
--   DROP TABLE IF EXISTS habitos_tareas_registros, habitos_registros, habitos_tareas,
--     habitos_versiones, habitos_pausas, habitos, habitos_categorias;
--   DROP FUNCTION IF EXISTS habitos_marcar_actualizado();

BEGIN;

-- ── 1. Tablas ────────────────────────────────────────────────────────────────
-- Los ids son los de Room, asignados por el móvil. cliente_en: cuándo cambió en el
-- móvil. eliminado_en: borrado lógico. id_local: id de la fila en Room, para
-- decidir entre dos filas del mismo día (manda la más alta, como en la app).

CREATE TABLE IF NOT EXISTS habitos_categorias (
  usuario_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  id             BIGINT      NOT NULL,
  nombre         TEXT        NOT NULL,
  icono          TEXT        NOT NULL,
  color          TEXT        NOT NULL,
  orden          INTEGER     NOT NULL,
  cliente_en     TIMESTAMPTZ NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, id)
);

CREATE TABLE IF NOT EXISTS habitos (
  usuario_id                   BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  id                           BIGINT      NOT NULL,
  nombre                       TEXT        NOT NULL,
  descripcion                  TEXT,
  categoria_id                 BIGINT      NOT NULL,  -- sin FK: en Room puede ser 0 o huérfana
  fecha_inicio                 DATE        NOT NULL,
  frecuencia                   TEXT        NOT NULL CHECK (frecuencia IN ('DIARIA','SEMANAL','MENSUAL')),
  tipo_objetivo                TEXT        NOT NULL CHECK (tipo_objetivo IN ('FRECUENCIA','CUANTITATIVO','LIMITE_MAXIMO')),
  veces_por_dia                INTEGER     NOT NULL,
  objetivo_valor               INTEGER,
  unidad                       TEXT,
  es_compuesto_por_tareas      BOOLEAN     NOT NULL,
  criterio_cumplimiento_tareas TEXT        NOT NULL CHECK (criterio_cumplimiento_tareas IN ('TODAS','PARCIAL')),
  minimo_tareas_cumplimiento   INTEGER,
  objetivo_racha_semanas       INTEGER     NOT NULL,
  recordatorios_activos        BOOLEAN     NOT NULL,
  hora_recordatorio            TIME,
  alerta_activada              BOOLEAN     NOT NULL,
  hora_alerta                  TIME,
  icono                        TEXT        NOT NULL,
  color_hex                    TEXT        NOT NULL,
  activo                       BOOLEAN     NOT NULL,
  fecha_modificacion           DATE,
  pausado                      BOOLEAN     NOT NULL,
  fecha_inicio_pausa           DATE,
  fecha_fin_pausa              DATE,
  objetivo_porcentaje_dias     INTEGER,
  dias_semana                  TEXT,
  puede_superar_100            BOOLEAN     NOT NULL,
  tipo_medicion                TEXT        NOT NULL CHECK (tipo_medicion IN ('BINARIO','PROPORCIONAL_CON_TOPE','PROPORCIONAL_SIN_TOPE')),
  dificultad                   INTEGER     NOT NULL CHECK (dificultad BETWEEN 1 AND 5),
  limite_maximo                DOUBLE PRECISION,
  tramos_limite                JSONB,
  ube_activo                   BOOLEAN     NOT NULL,
  orden                        INTEGER     NOT NULL,
  archivado                    BOOLEAN     NOT NULL,
  cliente_en                   TIMESTAMPTZ NOT NULL,
  actualizado_en               TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en                 TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, id)
);

CREATE TABLE IF NOT EXISTS habitos_tareas (
  usuario_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  id             BIGINT      NOT NULL,
  habito_id      BIGINT      NOT NULL,
  nombre         TEXT        NOT NULL,
  descripcion    TEXT,
  completada     BOOLEAN     NOT NULL,
  cliente_en     TIMESTAMPTZ NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, id),
  FOREIGN KEY (usuario_id, habito_id) REFERENCES habitos (usuario_id, id) ON DELETE CASCADE
);

-- Un único registro por hábito y día
CREATE TABLE IF NOT EXISTS habitos_registros (
  usuario_id     BIGINT           NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  habito_id      BIGINT           NOT NULL,
  fecha          DATE             NOT NULL,
  valor_progreso INTEGER          NOT NULL,
  completado     BOOLEAN          NOT NULL,
  valor_decimal  DOUBLE PRECISION NOT NULL,
  id_local       BIGINT           NOT NULL,
  cliente_en     TIMESTAMPTZ      NOT NULL,
  actualizado_en TIMESTAMPTZ      NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, habito_id, fecha),
  FOREIGN KEY (usuario_id, habito_id) REFERENCES habitos (usuario_id, id) ON DELETE CASCADE
);

-- Sin FK a la tarea: el histórico sobrevive a su borrado
CREATE TABLE IF NOT EXISTS habitos_tareas_registros (
  usuario_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tarea_id       BIGINT      NOT NULL,
  fecha          DATE        NOT NULL,
  habito_id      BIGINT      NOT NULL,
  completada     BOOLEAN     NOT NULL,
  id_local       BIGINT      NOT NULL,
  cliente_en     TIMESTAMPTZ NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, tarea_id, fecha),
  FOREIGN KEY (usuario_id, habito_id) REFERENCES habitos (usuario_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS habitos_versiones (
  usuario_id                 BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  habito_id                  BIGINT      NOT NULL,
  fecha_inicio               DATE        NOT NULL,
  frecuencia                 TEXT        NOT NULL CHECK (frecuencia IN ('DIARIA','SEMANAL','MENSUAL')),
  tipo_objetivo              TEXT        NOT NULL CHECK (tipo_objetivo IN ('FRECUENCIA','CUANTITATIVO','LIMITE_MAXIMO')),
  veces_por_dia              INTEGER     NOT NULL,
  objetivo_valor             INTEGER,
  unidad                     TEXT,
  es_compuesto_por_tareas    BOOLEAN     NOT NULL,
  minimo_tareas_cumplimiento INTEGER,
  objetivo_porcentaje_dias   INTEGER,
  puede_superar_100          BOOLEAN     NOT NULL,
  dias_semana                TEXT,
  tipo_medicion              TEXT        NOT NULL CHECK (tipo_medicion IN ('BINARIO','PROPORCIONAL_CON_TOPE','PROPORCIONAL_SIN_TOPE')),
  limite_maximo              DOUBLE PRECISION,
  tramos_limite              JSONB,
  id_local                   BIGINT      NOT NULL,
  cliente_en                 TIMESTAMPTZ NOT NULL,
  actualizado_en             TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en               TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, habito_id, fecha_inicio),
  FOREIGN KEY (usuario_id, habito_id) REFERENCES habitos (usuario_id, id) ON DELETE CASCADE
);

-- Intervalo [fecha_inicio, fecha_fin). Sin CHECK de orden: se migra lo que haya
CREATE TABLE IF NOT EXISTS habitos_pausas (
  usuario_id     BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  id             BIGINT      NOT NULL,
  habito_id      BIGINT      NOT NULL,
  fecha_inicio   DATE        NOT NULL,
  fecha_fin      DATE,
  cliente_en     TIMESTAMPTZ NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  eliminado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, id),
  FOREIGN KEY (usuario_id, habito_id) REFERENCES habitos (usuario_id, id) ON DELETE CASCADE
);

-- ── 2. Índices ───────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_habitos_registros_fecha        ON habitos_registros (usuario_id, fecha);
CREATE INDEX IF NOT EXISTS idx_habitos_tareas_registros_fecha ON habitos_tareas_registros (usuario_id, fecha);

-- ── 3. actualizado_en, RLS y permisos ────────────────────────────────────────

CREATE OR REPLACE FUNCTION habitos_marcar_actualizado() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['habitos_categorias','habitos','habitos_tareas','habitos_registros',
                           'habitos_tareas_registros','habitos_versiones','habitos_pausas']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_actualizado ON %I', t);
    EXECUTE format('CREATE TRIGGER trg_actualizado BEFORE INSERT OR UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION habitos_marcar_actualizado()', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (usuario_id, actualizado_en)', 'idx_' || t || '_actualizado', t);
    -- RLS sin políticas: solo entra la service_role del Worker
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE %I FROM anon, authenticated', t);
  END LOOP;
END $$;

-- ── 4. Aplicación de un lote de cambios ──────────────────────────────────────
-- p_ops: [{ i, tabla, accion: 'upsert'|'delete', cliente_en, datos: {...} }]
-- Repetir un lote no duplica. Un cambio más antiguo que el guardado se ignora.
-- Cada operación va en su propio bloque: una mala no anula las demás.

CREATE OR REPLACE FUNCTION habitos_aplicar_cambios(p_usuario_id BIGINT, p_ops JSONB)
RETURNS JSONB
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  op         JSONB;
  tabla      TEXT;
  clave      TEXT[];
  fila       JSONB;
  sets       TEXT;
  filtro     TEXT;
  condicion  TEXT;
  aplicadas  INTEGER := 0;
  rechazadas JSONB := '[]'::jsonb;
BEGIN
  FOR op IN SELECT value FROM jsonb_array_elements(p_ops)
  LOOP
    BEGIN
      tabla := op->>'tabla';
      clave := CASE tabla
        WHEN 'habitos_categorias'       THEN ARRAY['usuario_id','id']
        WHEN 'habitos'                  THEN ARRAY['usuario_id','id']
        WHEN 'habitos_tareas'           THEN ARRAY['usuario_id','id']
        WHEN 'habitos_pausas'           THEN ARRAY['usuario_id','id']
        WHEN 'habitos_registros'        THEN ARRAY['usuario_id','habito_id','fecha']
        WHEN 'habitos_tareas_registros' THEN ARRAY['usuario_id','tarea_id','fecha']
        WHEN 'habitos_versiones'        THEN ARRAY['usuario_id','habito_id','fecha_inicio']
      END;
      IF clave IS NULL THEN RAISE EXCEPTION USING ERRCODE = '22023'; END IF;

      -- usuario_id lo pone el servidor y pisa cualquier valor de los datos
      fila := (op->'datos') || jsonb_build_object(
        'usuario_id', p_usuario_id, 'cliente_en', op->>'cliente_en', 'eliminado_en', NULL);

      IF op->>'accion' = 'delete' THEN
        SELECT string_agg(format('t.%I = r.%I', c, c), ' AND ') INTO filtro FROM unnest(clave) AS c;
        EXECUTE format(
          'UPDATE %I AS t SET eliminado_en = r.cliente_en, cliente_en = r.cliente_en
             FROM jsonb_populate_record(NULL::%I, $1) AS r
            WHERE %s AND t.cliente_en <= r.cliente_en', tabla, tabla, filtro) USING fila;
      ELSIF op->>'accion' = 'upsert' THEN
        SELECT string_agg(format('%I = excluded.%I', attname, attname), ', ') INTO sets
          FROM pg_attribute
         WHERE attrelid = format('public.%I', tabla)::regclass
           AND attnum > 0 AND NOT attisdropped AND NOT (attname::text = ANY (clave));
        condicion := CASE WHEN tabla IN ('habitos_registros','habitos_tareas_registros','habitos_versiones')
          THEN '(excluded.cliente_en, excluded.id_local) >= (t.cliente_en, t.id_local)'
          ELSE 'excluded.cliente_en >= t.cliente_en' END;
        EXECUTE format(
          'INSERT INTO %I AS t SELECT * FROM jsonb_populate_record(NULL::%I, $1)
             ON CONFLICT (%s) DO UPDATE SET %s WHERE %s',
          tabla, tabla, array_to_string(clave, ', '), sets, condicion) USING fila;
      ELSE
        RAISE EXCEPTION USING ERRCODE = '22023';
      END IF;

      aplicadas := aplicadas + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Solo el código: el mensaje de Postgres puede contener datos del hábito
      rechazadas := rechazadas || jsonb_build_object('i', op->'i', 'codigo', SQLSTATE);
    END;
  END LOOP;

  RETURN jsonb_build_object('aplicadas', aplicadas, 'rechazadas', rechazadas);
END $$;

REVOKE ALL ON FUNCTION habitos_aplicar_cambios(BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION habitos_aplicar_cambios(BIGINT, JSONB) TO service_role;

-- ── 5. Comprobación antes de confirmar ───────────────────────────────────────
-- Si ya existía una tabla con otra forma, se aborta todo.

DO $$
DECLARE r RECORD; n INTEGER;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('habitos_categorias', 9), ('habitos', 39), ('habitos_tareas', 9), ('habitos_registros', 10),
      ('habitos_tareas_registros', 9), ('habitos_versiones', 20), ('habitos_pausas', 8)) AS v(tabla, columnas)
  LOOP
    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = r.tabla;
    IF n <> r.columnas THEN
      RAISE EXCEPTION '013: la tabla % tiene % columnas y se esperaban %', r.tabla, n, r.columnas;
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = format('public.%I', r.tabla)::regclass) THEN
      RAISE EXCEPTION '013: la tabla % no tiene RLS', r.tabla;
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Comprobación final: deben salir 8 filas (7 tablas y la función) con
-- anon_puede = false y authenticated_puede = false. En las tablas, detalle =
-- 'RLS activado'; en la función, 'SECURITY INVOKER, search_path=public'.
SELECT c.relname AS objeto,
       CASE WHEN c.relrowsecurity THEN 'RLS activado' ELSE 'SIN RLS' END AS detalle,
       has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')          AS anon_puede,
       has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS authenticated_puede,
       has_table_privilege('service_role', c.oid, 'SELECT, INSERT, UPDATE')          AS service_role_puede
  FROM pg_class c
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname LIKE 'habitos%'
UNION ALL
SELECT p.proname || '()',
       CASE WHEN p.prosecdef THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END
         || ', ' || COALESCE(array_to_string(p.proconfig, ', '), 'SIN search_path'),
       has_function_privilege('anon', p.oid, 'EXECUTE'),
       has_function_privilege('authenticated', p.oid, 'EXECUTE'),
       has_function_privilege('service_role', p.oid, 'EXECUTE')
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'habitos_aplicar_cambios'
 ORDER BY 1;
