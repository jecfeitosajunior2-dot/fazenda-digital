
CREATE TABLE public.notificacoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fazenda_id UUID NOT NULL,
  aviso_key TEXT NOT NULL,
  categoria TEXT NOT NULL,
  severidade TEXT NOT NULL,
  titulo TEXT NOT NULL,
  descricao TEXT,
  link TEXT,
  qtd INTEGER DEFAULT 0,
  lida_por UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  dia DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notificacoes_fazenda_data ON public.notificacoes(fazenda_id, created_at DESC);
CREATE UNIQUE INDEX idx_notificacoes_dedup ON public.notificacoes(fazenda_id, aviso_key, dia);

ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem notificacoes"
ON public.notificacoes FOR SELECT TO authenticated
USING (is_fazenda_member(fazenda_id));

CREATE POLICY "Vaqueiro+ cria notificacao"
ON public.notificacoes FOR INSERT TO authenticated
WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));

CREATE POLICY "Membros marcam como lida"
ON public.notificacoes FOR UPDATE TO authenticated
USING (is_fazenda_member(fazenda_id))
WITH CHECK (is_fazenda_member(fazenda_id));

CREATE POLICY "Gerente+ deleta notificacao"
ON public.notificacoes FOR DELETE TO authenticated
USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

ALTER PUBLICATION supabase_realtime ADD TABLE public.notificacoes;
ALTER TABLE public.notificacoes REPLICA IDENTITY FULL;
