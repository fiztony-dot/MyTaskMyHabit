-- P15b: añade fecha_visita DATE a la tabla lugares
-- Aplica manualmente en Supabase SQL Editor
-- Los registros existentes (con solo anio) quedan con fecha_visita = NULL

ALTER TABLE lugares ADD COLUMN IF NOT EXISTS fecha_visita DATE;
