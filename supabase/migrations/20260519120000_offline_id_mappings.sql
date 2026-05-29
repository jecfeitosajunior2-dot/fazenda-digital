-- P2.2: Mapeamentos offline local_id → server_id (aditivo, idempotente)
CREATE TABLE IF NOT EXISTS public.offline_id_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  local_id text NOT NULL,
  server_id uuid NOT NULL,
  device_id text NOT NULL DEFAULT 'unknown',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS offline_id_mappings_unique_local
  ON public.offline_id_mappings (fazenda_id, entity_type, local_id);

CREATE INDEX IF NOT EXISTS idx_offline_id_mappings_fazenda_created
  ON public.offline_id_mappings (fazenda_id, created_at DESC);

ALTER TABLE public.offline_id_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem offline_id_mappings" ON public.offline_id_mappings
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));

CREATE POLICY "Vaqueiro+ publica offline_id_mappings" ON public.offline_id_mappings
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));

-- Sem UPDATE/DELETE para membros: mappings são imutáveis (nunca sobrescrever)
