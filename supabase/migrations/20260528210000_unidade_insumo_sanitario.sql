-- Unidades para produtos sanitários (ml, dose) no estoque unificado
ALTER TYPE public.unidade_insumo ADD VALUE IF NOT EXISTS 'ml';
ALTER TYPE public.unidade_insumo ADD VALUE IF NOT EXISTS 'dose';
