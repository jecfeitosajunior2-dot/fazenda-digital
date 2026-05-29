-- Coluna para guardar campos extras dos animais (pai/mãe, cor, reprodução, lote como texto, etc.)
ALTER TABLE public.animais ADD COLUMN IF NOT EXISTS dados_extra jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Coluna para guardar o nome da categoria do custo (legado, sem fk)
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS categoria_nome text;