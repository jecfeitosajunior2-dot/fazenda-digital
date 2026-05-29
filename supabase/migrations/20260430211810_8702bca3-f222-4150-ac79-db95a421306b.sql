-- 1. Adicionar coluna rfid_brinco na tabela animais (único por fazenda, nullable)
ALTER TABLE public.animais
  ADD COLUMN IF NOT EXISTS rfid_brinco TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS animais_fazenda_rfid_unique
  ON public.animais (fazenda_id, rfid_brinco)
  WHERE rfid_brinco IS NOT NULL;

CREATE INDEX IF NOT EXISTS animais_rfid_brinco_idx
  ON public.animais (rfid_brinco)
  WHERE rfid_brinco IS NOT NULL;

-- 2. Tabela de leituras RFID (histórico de tudo que foi feito no pasto)
CREATE TABLE IF NOT EXISTS public.rfid_leituras (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fazenda_id UUID NOT NULL,
  animal_id UUID,
  rfid_brinco TEXT NOT NULL,
  tipo_acao TEXT NOT NULL DEFAULT 'leitura',
  dados_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  gps_lat NUMERIC,
  gps_long NUMERIC,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rfid_leituras_fazenda_idx ON public.rfid_leituras (fazenda_id, created_at DESC);
CREATE INDEX IF NOT EXISTS rfid_leituras_animal_idx ON public.rfid_leituras (animal_id);
CREATE INDEX IF NOT EXISTS rfid_leituras_brinco_idx ON public.rfid_leituras (rfid_brinco);

ALTER TABLE public.rfid_leituras ENABLE ROW LEVEL SECURITY;

-- RLS espelhando o padrão do projeto
CREATE POLICY "Membros leem leituras RFID"
  ON public.rfid_leituras FOR SELECT
  TO authenticated
  USING (public.is_fazenda_member(fazenda_id));

CREATE POLICY "Vaqueiro+ cria leitura RFID"
  ON public.rfid_leituras FOR INSERT
  TO authenticated
  WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));

CREATE POLICY "Vaqueiro+ atualiza leitura RFID"
  ON public.rfid_leituras FOR UPDATE
  TO authenticated
  USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));

CREATE POLICY "Gerente+ deleta leitura RFID"
  ON public.rfid_leituras FOR DELETE
  TO authenticated
  USING (public.has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

-- Trigger updated_at
CREATE TRIGGER rfid_leituras_updated_at
  BEFORE UPDATE ON public.rfid_leituras
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();