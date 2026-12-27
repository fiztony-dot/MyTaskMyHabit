-- Ejecutar en el proyecto clpowitmhoibiuszetpg (mytaskmyhabit)
--
-- Migración 015: bitácora de natación (ver docs/EJERCICIO_HEALTH_CONNECT.md)
--
-- NO ejecutar automáticamente. Pegar el fichero entero en el SQL Editor de Supabase.
-- Todo va en una transacción: si algo no encaja, no se aplica nada.
-- Es idempotente. No modifica ninguna tabla existente (tampoco las de la 014).
--
-- Rollback (solo si la tabla está vacía o ya respaldada):
--   DROP TABLE IF EXISTS ejercicio_natacion_bitacora;

BEGIN;

-- ── 1. Tabla ─────────────────────────────────────────────────────────────────
-- Datos escritos a mano que Health Connect no entrega. No se mezcla con
-- ejercicio_sesiones: se relaciona con ellas solo por fecha, al mostrarlos.
-- Un valor que falta es NULL, nunca 0. Piscina de 25 m; largos = «vueltas»;
-- tiempo_seg = tiempo total menos pausado; cadencia en ciclos por minuto.

CREATE TABLE IF NOT EXISTS ejercicio_natacion_bitacora (
  usuario_id            BIGINT      NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  numero                INTEGER     NOT NULL CHECK (numero > 0),
  fecha                 DATE        NOT NULL,
  enfoque               TEXT,
  distancia_m           NUMERIC     CHECK (distancia_m >= 0),
  tiempo_seg            NUMERIC     CHECK (tiempo_seg >= 0),
  ritmo_medio_seg_100m  NUMERIC     CHECK (ritmo_medio_seg_100m >= 0),
  swolf                 NUMERIC     CHECK (swolf >= 0),
  largos                NUMERIC     CHECK (largos >= 0),
  tiempo_total_seg      NUMERIC     CHECK (tiempo_total_seg >= 0),
  pausado_seg           NUMERIC     CHECK (pausado_seg >= 0),
  nado_efectivo_seg     NUMERIC     CHECK (nado_efectivo_seg >= 0),
  descanso_seg          NUMERIC     CHECK (descanso_seg >= 0),
  ciclos                NUMERIC     CHECK (ciclos >= 0),
  ciclos_por_largo      NUMERIC     CHECK (ciclos_por_largo >= 0),
  mov_brazo_por_largo   NUMERIC     CHECK (mov_brazo_por_largo >= 0),
  m_por_ciclo           NUMERIC     CHECK (m_por_ciclo >= 0),
  cadencia_media        NUMERIC     CHECK (cadencia_media >= 0),
  cadencia_max          NUMERIC     CHECK (cadencia_max >= 0),
  pulso_medio           NUMERIC     CHECK (pulso_medio >= 0),
  pulso_max             NUMERIC     CHECK (pulso_max >= 0),
  mejor_ritmo_seg_100m  NUMERIC     CHECK (mejor_ritmo_seg_100m >= 0),
  te_aerobico           NUMERIC     CHECK (te_aerobico >= 0),
  kcal                  NUMERIC     CHECK (kcal >= 0),
  observaciones         TEXT,
  actualizado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, numero)
);

-- ── 2. Índice ────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_ejercicio_natacion_bitacora_fecha
  ON ejercicio_natacion_bitacora (usuario_id, fecha);

-- ── 3. RLS y permisos ────────────────────────────────────────────────────────
-- RLS sin políticas: solo entra la service_role. El Worker solo lee; las filas
-- se cargan a mano desde el SQL Editor.

ALTER TABLE ejercicio_natacion_bitacora ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE ejercicio_natacion_bitacora FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE ejercicio_natacion_bitacora TO service_role;

-- ── 4. Comprobación antes de confirmar ───────────────────────────────────────

DO $$
DECLARE n INTEGER; clave TEXT;
  t CONSTANT REGCLASS := 'public.ejercicio_natacion_bitacora'::regclass;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'ejercicio_natacion_bitacora';
  IF n <> 26 THEN
    RAISE EXCEPTION '015: la tabla tiene % columnas y se esperaban 26', n;
  END IF;
  SELECT pg_get_constraintdef(oid) INTO clave FROM pg_constraint WHERE conrelid = t AND contype = 'p';
  IF clave IS DISTINCT FROM 'PRIMARY KEY (usuario_id, numero)' THEN
    RAISE EXCEPTION '015: la tabla no tiene la clave primaria esperada';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = t) THEN
    RAISE EXCEPTION '015: la tabla no tiene RLS';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = t) THEN
    RAISE EXCEPTION '015: la tabla tiene políticas y no debería';
  END IF;
  IF has_table_privilege('anon', t, 'SELECT, INSERT, UPDATE, DELETE')
     OR has_table_privilege('authenticated', t, 'SELECT, INSERT, UPDATE, DELETE') THEN
    RAISE EXCEPTION '015: anon o authenticated tienen permisos';
  END IF;
  IF NOT (has_table_privilege('service_role', t, 'SELECT')
          AND has_table_privilege('service_role', t, 'INSERT')
          AND has_table_privilege('service_role', t, 'UPDATE')) THEN
    RAISE EXCEPTION '015: service_role no tiene permisos';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Comprobación final: debe salir 1 fila con 'RLS activado', anon_puede = false,
-- authenticated_puede = false y service_role_puede = true.
SELECT c.relname AS objeto,
       CASE WHEN c.relrowsecurity THEN 'RLS activado' ELSE 'SIN RLS' END AS detalle,
       has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')          AS anon_puede,
       has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS authenticated_puede,
       has_table_privilege('service_role', c.oid, 'SELECT, INSERT, UPDATE')          AS service_role_puede
  FROM pg_class c
 WHERE c.oid = 'public.ejercicio_natacion_bitacora'::regclass;
