-- ============================================================
-- F1: FUNDAÇÃO DO FAZENDA DIGITAL (espelhado em MoneyFlow)
-- ============================================================

-- 0. Trigger genérico set_updated_at (caso ainda não exista)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- 1. ENUM de papéis dentro de uma fazenda
-- ============================================================
DO $$ BEGIN
  CREATE TYPE public.fazenda_role AS ENUM ('owner', 'gerente', 'vaqueiro', 'leitor');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.categoria_tipo AS ENUM ('receita', 'custo');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.animal_sexo AS ENUM ('macho', 'femea');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.animal_status AS ENUM ('ativo', 'vendido', 'morto', 'transferido');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============================================================
-- 2. profiles: adicionar fazenda_atual_id
-- ============================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS fazenda_atual_id uuid;

-- ============================================================
-- 3. TABELA fazendas
-- ============================================================
CREATE TABLE IF NOT EXISTS public.fazendas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  area_ha numeric(12,2) DEFAULT 0,
  municipio text,
  uf char(2),
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fazendas ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_fazendas_owner ON public.fazendas(owner_id);

DROP TRIGGER IF EXISTS trg_fazendas_updated ON public.fazendas;
CREATE TRIGGER trg_fazendas_updated BEFORE UPDATE ON public.fazendas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 4. TABELA fazenda_membros
-- ============================================================
CREATE TABLE IF NOT EXISTS public.fazenda_membros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.fazenda_role NOT NULL DEFAULT 'vaqueiro',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(fazenda_id, user_id)
);

ALTER TABLE public.fazenda_membros ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_membros_fazenda ON public.fazenda_membros(fazenda_id);
CREATE INDEX IF NOT EXISTS idx_membros_user ON public.fazenda_membros(user_id);

-- ============================================================
-- 5. SECURITY DEFINER: is_fazenda_member, has_fazenda_role
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_fazenda_member(_fazenda_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.fazenda_membros
    WHERE fazenda_id = _fazenda_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_fazenda_role(_fazenda_id uuid, _role public.fazenda_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.fazenda_membros
    WHERE fazenda_id = _fazenda_id AND user_id = auth.uid() AND role = _role
  );
$$;

-- has_fazenda_role_min: hierarquia owner > gerente > vaqueiro > leitor
CREATE OR REPLACE FUNCTION public.has_fazenda_role_min(_fazenda_id uuid, _min_role public.fazenda_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH lvl AS (
    SELECT CASE _min_role
      WHEN 'leitor' THEN 1
      WHEN 'vaqueiro' THEN 2
      WHEN 'gerente' THEN 3
      WHEN 'owner' THEN 4
    END AS min_lvl
  )
  SELECT EXISTS (
    SELECT 1
    FROM public.fazenda_membros m, lvl
    WHERE m.fazenda_id = _fazenda_id
      AND m.user_id = auth.uid()
      AND CASE m.role
        WHEN 'leitor' THEN 1
        WHEN 'vaqueiro' THEN 2
        WHEN 'gerente' THEN 3
        WHEN 'owner' THEN 4
      END >= lvl.min_lvl
  );
$$;

-- ============================================================
-- 6. POLICIES fazendas e fazenda_membros
-- ============================================================
DROP POLICY IF EXISTS "Membros leem fazendas" ON public.fazendas;
CREATE POLICY "Membros leem fazendas" ON public.fazendas
  FOR SELECT TO authenticated
  USING (public.is_fazenda_member(id));

DROP POLICY IF EXISTS "Owner cria fazenda" ON public.fazendas;
CREATE POLICY "Owner cria fazenda" ON public.fazendas
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner atualiza fazenda" ON public.fazendas;
CREATE POLICY "Owner atualiza fazenda" ON public.fazendas
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owner deleta fazenda" ON public.fazendas;
CREATE POLICY "Owner deleta fazenda" ON public.fazendas
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- membros
DROP POLICY IF EXISTS "Membros leem outros membros" ON public.fazenda_membros;
CREATE POLICY "Membros leem outros membros" ON public.fazenda_membros
  FOR SELECT TO authenticated
  USING (public.is_fazenda_member(fazenda_id));

DROP POLICY IF EXISTS "Gerente+ adiciona membro" ON public.fazenda_membros;
CREATE POLICY "Gerente+ adiciona membro" ON public.fazenda_membros
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_fazenda_role_min(fazenda_id, 'gerente')
    OR (
      -- bootstrap: ninguém ainda é membro desta fazenda E é o owner do registro fazendas
      NOT EXISTS (SELECT 1 FROM public.fazenda_membros WHERE fazenda_id = fazenda_membros.fazenda_id)
      AND EXISTS (SELECT 1 FROM public.fazendas f WHERE f.id = fazenda_membros.fazenda_id AND f.owner_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owner gerencia papeis" ON public.fazenda_membros;
CREATE POLICY "Owner gerencia papeis" ON public.fazenda_membros
  FOR UPDATE TO authenticated
  USING (public.has_fazenda_role(fazenda_id, 'owner'))
  WITH CHECK (public.has_fazenda_role(fazenda_id, 'owner'));

DROP POLICY IF EXISTS "Owner remove membro" ON public.fazenda_membros;
CREATE POLICY "Owner remove membro" ON public.fazenda_membros
  FOR DELETE TO authenticated
  USING (public.has_fazenda_role(fazenda_id, 'owner'));

-- ============================================================
-- 7. TABELA categorias
-- ============================================================
CREATE TABLE IF NOT EXISTS public.categorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  tipo public.categoria_tipo NOT NULL,
  icone text DEFAULT 'tag',
  cor text DEFAULT 'hsl(160 50% 35%)',
  is_padrao boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_categorias_fazenda ON public.categorias(fazenda_id);

DROP POLICY IF EXISTS "Membros leem categorias" ON public.categorias;
CREATE POLICY "Membros leem categorias" ON public.categorias
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria categoria" ON public.categorias;
CREATE POLICY "Vaqueiro+ cria categoria" ON public.categorias
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ atualiza categoria" ON public.categorias;
CREATE POLICY "Gerente+ atualiza categoria" ON public.categorias
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'gerente'));
DROP POLICY IF EXISTS "Gerente+ deleta categoria" ON public.categorias;
CREATE POLICY "Gerente+ deleta categoria" ON public.categorias
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 8. TABELA lotes
-- ============================================================
CREATE TABLE IF NOT EXISTS public.lotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text,
  cor text DEFAULT 'hsl(160 50% 35%)',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lotes ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lotes_fazenda ON public.lotes(fazenda_id);

DROP TRIGGER IF EXISTS trg_lotes_updated ON public.lotes;
CREATE TRIGGER trg_lotes_updated BEFORE UPDATE ON public.lotes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Membros leem lotes" ON public.lotes;
CREATE POLICY "Membros leem lotes" ON public.lotes
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria lote" ON public.lotes;
CREATE POLICY "Vaqueiro+ cria lote" ON public.lotes
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Vaqueiro+ atualiza lote" ON public.lotes;
CREATE POLICY "Vaqueiro+ atualiza lote" ON public.lotes
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ deleta lote" ON public.lotes;
CREATE POLICY "Gerente+ deleta lote" ON public.lotes
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 9. TABELA animais
-- ============================================================
CREATE TABLE IF NOT EXISTS public.animais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  lote_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL,
  brinco text NOT NULL,
  sexo public.animal_sexo NOT NULL DEFAULT 'macho',
  categoria text,
  raca text,
  data_nascimento date,
  peso_atual numeric(8,2),
  status public.animal_status NOT NULL DEFAULT 'ativo',
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(fazenda_id, brinco)
);

ALTER TABLE public.animais ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_animais_fazenda ON public.animais(fazenda_id);
CREATE INDEX IF NOT EXISTS idx_animais_lote ON public.animais(lote_id);
CREATE INDEX IF NOT EXISTS idx_animais_status ON public.animais(fazenda_id, status);

DROP TRIGGER IF EXISTS trg_animais_updated ON public.animais;
CREATE TRIGGER trg_animais_updated BEFORE UPDATE ON public.animais
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Membros leem animais" ON public.animais;
CREATE POLICY "Membros leem animais" ON public.animais
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria animal" ON public.animais;
CREATE POLICY "Vaqueiro+ cria animal" ON public.animais
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Vaqueiro+ atualiza animal" ON public.animais;
CREATE POLICY "Vaqueiro+ atualiza animal" ON public.animais
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ deleta animal" ON public.animais;
CREATE POLICY "Gerente+ deleta animal" ON public.animais
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 10. TABELA pesagens
-- ============================================================
CREATE TABLE IF NOT EXISTS public.pesagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  animal_id uuid NOT NULL REFERENCES public.animais(id) ON DELETE CASCADE,
  data date NOT NULL DEFAULT CURRENT_DATE,
  peso numeric(8,2) NOT NULL,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pesagens ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_pesagens_animal_data ON public.pesagens(animal_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_pesagens_fazenda ON public.pesagens(fazenda_id);

DROP POLICY IF EXISTS "Membros leem pesagens" ON public.pesagens;
CREATE POLICY "Membros leem pesagens" ON public.pesagens
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria pesagem" ON public.pesagens;
CREATE POLICY "Vaqueiro+ cria pesagem" ON public.pesagens
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Vaqueiro+ atualiza pesagem" ON public.pesagens;
CREATE POLICY "Vaqueiro+ atualiza pesagem" ON public.pesagens
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ deleta pesagem" ON public.pesagens;
CREATE POLICY "Gerente+ deleta pesagem" ON public.pesagens
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 11. TABELA vendas
-- ============================================================
CREATE TABLE IF NOT EXISTS public.vendas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  data date NOT NULL DEFAULT CURRENT_DATE,
  comprador text NOT NULL,
  qtd_cabecas integer NOT NULL DEFAULT 0,
  peso_total_kg numeric(12,2) NOT NULL DEFAULT 0,
  preco_arroba numeric(10,2) NOT NULL DEFAULT 0,
  valor_total numeric(14,2) NOT NULL DEFAULT 0,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendas ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_vendas_fazenda_data ON public.vendas(fazenda_id, data DESC);

DROP TRIGGER IF EXISTS trg_vendas_updated ON public.vendas;
CREATE TRIGGER trg_vendas_updated BEFORE UPDATE ON public.vendas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Membros leem vendas" ON public.vendas;
CREATE POLICY "Membros leem vendas" ON public.vendas
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria venda" ON public.vendas;
CREATE POLICY "Vaqueiro+ cria venda" ON public.vendas
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Vaqueiro+ atualiza venda" ON public.vendas;
CREATE POLICY "Vaqueiro+ atualiza venda" ON public.vendas
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ deleta venda" ON public.vendas;
CREATE POLICY "Gerente+ deleta venda" ON public.vendas
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 12. TABELA custos
-- ============================================================
CREATE TABLE IF NOT EXISTS public.custos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL REFERENCES public.fazendas(id) ON DELETE CASCADE,
  categoria_id uuid REFERENCES public.categorias(id) ON DELETE SET NULL,
  lote_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL,
  data date NOT NULL DEFAULT CURRENT_DATE,
  descricao text NOT NULL,
  valor numeric(14,2) NOT NULL DEFAULT 0,
  fornecedor text,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.custos ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_custos_fazenda_data ON public.custos(fazenda_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_custos_categoria ON public.custos(categoria_id);

DROP TRIGGER IF EXISTS trg_custos_updated ON public.custos;
CREATE TRIGGER trg_custos_updated BEFORE UPDATE ON public.custos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Membros leem custos" ON public.custos;
CREATE POLICY "Membros leem custos" ON public.custos
  FOR SELECT TO authenticated USING (public.is_fazenda_member(fazenda_id));
DROP POLICY IF EXISTS "Vaqueiro+ cria custo" ON public.custos;
CREATE POLICY "Vaqueiro+ cria custo" ON public.custos
  FOR INSERT TO authenticated WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Vaqueiro+ atualiza custo" ON public.custos;
CREATE POLICY "Vaqueiro+ atualiza custo" ON public.custos
  FOR UPDATE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'vaqueiro')) WITH CHECK (public.has_fazenda_role_min(fazenda_id, 'vaqueiro'));
DROP POLICY IF EXISTS "Gerente+ deleta custo" ON public.custos;
CREATE POLICY "Gerente+ deleta custo" ON public.custos
  FOR DELETE TO authenticated USING (public.has_fazenda_role_min(fazenda_id, 'gerente'));

-- ============================================================
-- 13. handle_new_user — onboarding completo
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fazenda_id uuid;
  v_nome text;
BEGIN
  -- 1. Profile
  INSERT INTO public.profiles (id, nome, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'nome', NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Fazenda inicial
  v_nome := COALESCE(NEW.raw_user_meta_data ->> 'fazenda', 'Minha Fazenda');
  INSERT INTO public.fazendas (owner_id, nome)
  VALUES (NEW.id, v_nome)
  RETURNING id INTO v_fazenda_id;

  -- 3. Owner membership
  INSERT INTO public.fazenda_membros (fazenda_id, user_id, role)
  VALUES (v_fazenda_id, NEW.id, 'owner');

  -- 4. Marcar como fazenda atual
  UPDATE public.profiles SET fazenda_atual_id = v_fazenda_id WHERE id = NEW.id;

  -- 5. Seed categorias padrão de pecuária
  INSERT INTO public.categorias (fazenda_id, nome, tipo, icone, cor, is_padrao) VALUES
    (v_fazenda_id, 'Ração',           'custo',   'wheat',         'hsl(35 80% 50%)',  true),
    (v_fazenda_id, 'Sal mineral',     'custo',   'package',       'hsl(200 60% 50%)', true),
    (v_fazenda_id, 'Vacina',          'custo',   'syringe',       'hsl(0 70% 55%)',   true),
    (v_fazenda_id, 'Vermifugação',    'custo',   'pill',          'hsl(280 60% 55%)', true),
    (v_fazenda_id, 'Medicamentos',    'custo',   'cross',         'hsl(0 60% 50%)',   true),
    (v_fazenda_id, 'Combustível',     'custo',   'fuel',          'hsl(25 90% 50%)',  true),
    (v_fazenda_id, 'Mão de obra',     'custo',   'users',         'hsl(220 60% 55%)', true),
    (v_fazenda_id, 'Frete',           'custo',   'truck',         'hsl(45 85% 50%)',  true),
    (v_fazenda_id, 'Manutenção',      'custo',   'wrench',        'hsl(210 50% 50%)', true),
    (v_fazenda_id, 'Energia',         'custo',   'zap',           'hsl(50 95% 55%)',  true),
    (v_fazenda_id, 'Arrendamento',    'custo',   'landmark',      'hsl(160 30% 40%)', true),
    (v_fazenda_id, 'Inseminação',     'custo',   'test-tube',     'hsl(330 60% 55%)', true),
    (v_fazenda_id, 'Confinamento',    'custo',   'warehouse',     'hsl(30 70% 45%)',  true),
    (v_fazenda_id, 'Suplementos',     'custo',   'beaker',        'hsl(180 60% 45%)', true),
    (v_fazenda_id, 'Outros custos',   'custo',   'more-horizontal','hsl(220 15% 50%)', true),
    (v_fazenda_id, 'Venda gado gordo','receita', 'beef',          'hsl(160 60% 40%)', true),
    (v_fazenda_id, 'Venda bezerro',   'receita', 'baby',          'hsl(140 60% 45%)', true),
    (v_fazenda_id, 'Venda matriz',    'receita', 'venus',         'hsl(330 50% 50%)', true),
    (v_fazenda_id, 'Venda touro',     'receita', 'mars',          'hsl(210 60% 45%)', true),
    (v_fazenda_id, 'Venda descarte',  'receita', 'tag',           'hsl(40 70% 50%)',  true),
    (v_fazenda_id, 'Outras receitas', 'receita', 'wallet',        'hsl(160 40% 50%)', true);

  RETURN NEW;
END;
$$;

-- Garantir trigger em auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 14. profiles trigger updated_at (caso ainda não tenha)
-- ============================================================
DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();