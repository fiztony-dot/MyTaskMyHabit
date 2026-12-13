-- Ejecutar en el proyecto clpowitmhoibiuszetpg (mytaskmyhabit)
-- Migración 012: añade columna tipo a la tabla lugares.
-- Todos los registros existentes quedan como 'ciudad'.

ALTER TABLE public.lugares ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'ciudad';
ALTER TABLE public.lugares DROP CONSTRAINT IF EXISTS lugares_tipo_check;
ALTER TABLE public.lugares ADD CONSTRAINT lugares_tipo_check CHECK (tipo IN ('ciudad','pais'));

-- Verificación (ejecutar por separado para confirmar)
-- SELECT tipo, COUNT(*) FROM public.lugares GROUP BY tipo;
-- SELECT column_name, is_nullable, column_default
-- FROM information_schema.columns
-- WHERE table_schema='public' AND table_name='lugares' AND column_name='tipo';
