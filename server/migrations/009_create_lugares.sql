-- P15: Tabla de lugares visitados (países y ciudades)
-- NO ejecutar directamente: aplicar manualmente en Supabase SQL Editor
-- Acceso: solo service_role vía Worker (anon y authenticated revocados)

CREATE TABLE IF NOT EXISTS lugares (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id       BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nombre           TEXT NOT NULL,
  pais_codigo      TEXT NOT NULL,  -- ISO 3166-1 alpha-2 (ej. 'ES', 'FR')
  pais_nombre      TEXT NOT NULL,
  anio             INTEGER NOT NULL CHECK (anio BETWEEN 1900 AND 2100),
  lat              NUMERIC(9,6),
  lng              NUMERIC(9,6),
  etiqueta         TEXT,
  notas            TEXT,
  creado_en        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lugares_usuario ON lugares(usuario_id);
CREATE INDEX IF NOT EXISTS idx_lugares_pais    ON lugares(usuario_id, pais_codigo);

ALTER TABLE lugares ENABLE ROW LEVEL SECURITY;

-- Solo el Worker con service_role puede acceder
REVOKE ALL ON TABLE lugares FROM anon;
REVOKE ALL ON TABLE lugares FROM authenticated;
