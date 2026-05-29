-- =====================================================
-- MÓDULO ESTOQUE SANITÁRIO
-- =====================================================

-- Enum de unidade (ml ou dose)
CREATE TYPE public.unidade_sanitaria AS ENUM ('ml', 'dose');

-- Enum de tipo de movimentação
CREATE TYPE public.tipo_movimentacao_estoque AS ENUM ('entrada', 'saida', 'ajuste', 'descarte');

-- Tabela de produtos sanitários (catálogo + saldo)
CREATE TABLE public.produtos_sanitarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  nome text NOT NULL,
  categoria text NOT NULL DEFAULT 'Vacina', -- Vacina, Vermífugo, Antibiótico, Carrapaticida, Suplemento, Outro
  unidade public.unidade_sanitaria NOT NULL DEFAULT 'ml',
  volume_embalagem numeric NOT NULL CHECK (volume_embalagem > 0), -- ex: 1000 (ml) ou 50 (doses)
  preco_embalagem numeric NOT NULL DEFAULT 0 CHECK (preco_embalagem >= 0),
  saldo_atual numeric NOT NULL DEFAULT 0 CHECK (saldo_atual >= 0),
  custo_unitario numeric GENERATED ALWAYS AS (
    CASE WHEN volume_embalagem > 0 THEN preco_embalagem / volume_embalagem ELSE 0 END
  ) STORED,
  lote_fabricante text,
  validade date,
  fornecedor text,
  observacao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_produtos_sanitarios_fazenda ON public.produtos_sanitarios(fazenda_id);
CREATE INDEX idx_produtos_sanitarios_ativo ON public.produtos_sanitarios(fazenda_id, ativo);

ALTER TABLE public.produtos_sanitarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem produtos sanitarios" ON public.produtos_sanitarios
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria produto sanitario" ON public.produtos_sanitarios
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza produto sanitario" ON public.produtos_sanitarios
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta produto sanitario" ON public.produtos_sanitarios
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

CREATE TRIGGER trg_produtos_sanitarios_updated_at
  BEFORE UPDATE ON public.produtos_sanitarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Tabela de movimentações de estoque (rastreabilidade)
CREATE TABLE public.movimentacoes_estoque (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  produto_id uuid NOT NULL,
  tipo public.tipo_movimentacao_estoque NOT NULL,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  custo_total numeric NOT NULL DEFAULT 0,
  data date NOT NULL DEFAULT CURRENT_DATE,
  ref_aplicacao_id uuid, -- referência à aplicação sanitária (se for saída)
  ref_custo_id uuid,     -- referência ao custo gerado (se for entrada)
  qtd_animais integer,   -- nº de animais atendidos (apenas saída)
  dose_por_animal numeric, -- dose usada por animal (apenas saída)
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_movimentacoes_fazenda ON public.movimentacoes_estoque(fazenda_id, data DESC);
CREATE INDEX idx_movimentacoes_produto ON public.movimentacoes_estoque(produto_id, data DESC);

ALTER TABLE public.movimentacoes_estoque ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem movimentacoes" ON public.movimentacoes_estoque
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria movimentacao" ON public.movimentacoes_estoque
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta movimentacao" ON public.movimentacoes_estoque
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

-- =====================================================
-- APLICAÇÕES SANITÁRIAS (substitui texto livre por produto do estoque)
-- =====================================================
CREATE TABLE public.aplicacoes_sanitarias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  produto_id uuid, -- pode ser null (registro avulso sem estoque)
  produto_nome text NOT NULL, -- snapshot do nome
  categoria text,
  data date NOT NULL DEFAULT CURRENT_DATE,
  dose_por_animal numeric NOT NULL DEFAULT 0,
  unidade public.unidade_sanitaria NOT NULL DEFAULT 'ml',
  qtd_animais integer NOT NULL DEFAULT 0,
  total_consumido numeric NOT NULL DEFAULT 0,
  custo_unitario numeric NOT NULL DEFAULT 0,
  custo_total numeric NOT NULL DEFAULT 0,
  custo_por_animal numeric NOT NULL DEFAULT 0,
  carencia_dias integer NOT NULL DEFAULT 0,
  proxima_aplicacao date,
  status text NOT NULL DEFAULT 'Aplicado',
  animais_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  brincos_resumo text,
  observacao text,
  ref_custo_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX idx_aplicacoes_sanitarias_fazenda ON public.aplicacoes_sanitarias(fazenda_id, data DESC);
CREATE INDEX idx_aplicacoes_sanitarias_produto ON public.aplicacoes_sanitarias(produto_id);

ALTER TABLE public.aplicacoes_sanitarias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem aplicacoes" ON public.aplicacoes_sanitarias
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria aplicacao" ON public.aplicacoes_sanitarias
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza aplicacao" ON public.aplicacoes_sanitarias
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta aplicacao" ON public.aplicacoes_sanitarias
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

CREATE TRIGGER trg_aplicacoes_sanitarias_updated_at
  BEFORE UPDATE ON public.aplicacoes_sanitarias
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================
-- RPC: registrar compra (entrada de estoque + lançamento de custo)
-- =====================================================
CREATE OR REPLACE FUNCTION public.registrar_compra_sanitaria(
  p_produto_id uuid,
  p_quantidade numeric,
  p_preco_total numeric,
  p_data date DEFAULT CURRENT_DATE,
  p_fornecedor text DEFAULT NULL,
  p_observacao text DEFAULT NULL,
  p_lote text DEFAULT NULL,
  p_validade date DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fazenda uuid;
  v_nome text;
  v_categoria text;
  v_custo_id uuid;
  v_categoria_id uuid;
BEGIN
  SELECT fazenda_id, nome, categoria INTO v_fazenda, v_nome, v_categoria
  FROM produtos_sanitarios WHERE id = p_produto_id;

  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado';
  END IF;

  IF NOT has_fazenda_role_min(v_fazenda, 'vaqueiro'::fazenda_role) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  -- Atualiza saldo e preço (recompõe custo unitário com base na última compra)
  UPDATE produtos_sanitarios
  SET saldo_atual = saldo_atual + p_quantidade,
      preco_embalagem = p_preco_total,
      volume_embalagem = p_quantidade,
      lote_fabricante = COALESCE(p_lote, lote_fabricante),
      validade = COALESCE(p_validade, validade),
      fornecedor = COALESCE(p_fornecedor, fornecedor),
      updated_at = now()
  WHERE id = p_produto_id;

  -- Lança custo automático na tabela custos
  SELECT id INTO v_categoria_id FROM categorias
  WHERE fazenda_id = v_fazenda AND nome = v_categoria AND tipo = 'custo'
  LIMIT 1;

  INSERT INTO custos (fazenda_id, descricao, valor, data, categoria_id, categoria_nome, fornecedor, observacao)
  VALUES (
    v_fazenda,
    'Compra: ' || v_nome,
    p_preco_total,
    p_data,
    v_categoria_id,
    v_categoria,
    p_fornecedor,
    p_observacao
  ) RETURNING id INTO v_custo_id;

  -- Registra movimentação
  INSERT INTO movimentacoes_estoque (
    fazenda_id, produto_id, tipo, quantidade, custo_total, data,
    ref_custo_id, observacao, created_by
  ) VALUES (
    v_fazenda, p_produto_id, 'entrada', p_quantidade, p_preco_total, p_data,
    v_custo_id, p_observacao, auth.uid()
  );

  RETURN v_custo_id;
END;
$$;

-- =====================================================
-- RPC: registrar aplicação (saída de estoque + custo + aplicação)
-- =====================================================
CREATE OR REPLACE FUNCTION public.registrar_aplicacao_sanitaria(
  p_produto_id uuid,
  p_dose_por_animal numeric,
  p_animais_ids uuid[],
  p_data date DEFAULT CURRENT_DATE,
  p_carencia_dias integer DEFAULT 0,
  p_proxima_aplicacao date DEFAULT NULL,
  p_status text DEFAULT 'Aplicado',
  p_observacao text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fazenda uuid;
  v_nome text;
  v_categoria text;
  v_unidade unidade_sanitaria;
  v_saldo numeric;
  v_custo_unit numeric;
  v_total_consumido numeric;
  v_custo_total numeric;
  v_qtd integer := array_length(p_animais_ids, 1);
  v_aplicacao_id uuid;
  v_custo_id uuid;
  v_categoria_id uuid;
  v_brincos text;
BEGIN
  IF v_qtd IS NULL OR v_qtd = 0 THEN
    RAISE EXCEPTION 'Selecione ao menos um animal';
  END IF;

  SELECT fazenda_id, nome, categoria, unidade, saldo_atual, custo_unitario
  INTO v_fazenda, v_nome, v_categoria, v_unidade, v_saldo, v_custo_unit
  FROM produtos_sanitarios WHERE id = p_produto_id;

  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado';
  END IF;

  IF NOT has_fazenda_role_min(v_fazenda, 'vaqueiro'::fazenda_role) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  v_total_consumido := p_dose_por_animal * v_qtd;

  IF v_total_consumido > v_saldo THEN
    RAISE EXCEPTION 'Saldo insuficiente. Disponível: %, necessário: %', v_saldo, v_total_consumido;
  END IF;

  v_custo_total := v_total_consumido * v_custo_unit;

  -- Snapshot dos brincos
  SELECT string_agg(brinco, ', ') INTO v_brincos
  FROM animais WHERE id = ANY(p_animais_ids);

  -- Cria aplicação
  INSERT INTO aplicacoes_sanitarias (
    fazenda_id, produto_id, produto_nome, categoria, data,
    dose_por_animal, unidade, qtd_animais, total_consumido,
    custo_unitario, custo_total, custo_por_animal,
    carencia_dias, proxima_aplicacao, status,
    animais_ids, brincos_resumo, observacao, created_by
  ) VALUES (
    v_fazenda, p_produto_id, v_nome, v_categoria, p_data,
    p_dose_por_animal, v_unidade, v_qtd, v_total_consumido,
    v_custo_unit, v_custo_total, v_custo_unit * p_dose_por_animal,
    p_carencia_dias, p_proxima_aplicacao, p_status,
    p_animais_ids, v_brincos, p_observacao, auth.uid()
  ) RETURNING id INTO v_aplicacao_id;

  -- Lança custo automático
  SELECT id INTO v_categoria_id FROM categorias
  WHERE fazenda_id = v_fazenda AND nome = v_categoria AND tipo = 'custo'
  LIMIT 1;

  IF v_custo_total > 0 THEN
    INSERT INTO custos (fazenda_id, descricao, valor, data, categoria_id, categoria_nome, observacao)
    VALUES (
      v_fazenda,
      'Aplicação: ' || v_nome || ' (' || v_qtd || ' cab.)',
      v_custo_total, p_data, v_categoria_id, v_categoria,
      'Aplicação sanitária — dose ' || p_dose_por_animal || ' ' || v_unidade || '/animal'
    ) RETURNING id INTO v_custo_id;

    UPDATE aplicacoes_sanitarias SET ref_custo_id = v_custo_id WHERE id = v_aplicacao_id;
  END IF;

  -- Atualiza saldo
  UPDATE produtos_sanitarios
  SET saldo_atual = saldo_atual - v_total_consumido, updated_at = now()
  WHERE id = p_produto_id;

  -- Registra movimentação
  INSERT INTO movimentacoes_estoque (
    fazenda_id, produto_id, tipo, quantidade, custo_total, data,
    ref_aplicacao_id, ref_custo_id, qtd_animais, dose_por_animal,
    observacao, created_by
  ) VALUES (
    v_fazenda, p_produto_id, 'saida', v_total_consumido, v_custo_total, p_data,
    v_aplicacao_id, v_custo_id, v_qtd, p_dose_por_animal,
    p_observacao, auth.uid()
  );

  RETURN v_aplicacao_id;
END;
$$;