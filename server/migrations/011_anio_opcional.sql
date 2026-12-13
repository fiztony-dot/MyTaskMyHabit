-- Migración 011: hace que la columna anio sea nullable
-- Aplica solo si anio tiene restricción NOT NULL; idempotente.
-- Ejecutar manualmente en Supabase SQL Editor antes de desplegar P15c.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'lugares'
      AND column_name  = 'anio'
      AND is_nullable  = 'NO'
  ) THEN
    ALTER TABLE public.lugares ALTER COLUMN anio DROP NOT NULL;
  END IF;
END $$;
