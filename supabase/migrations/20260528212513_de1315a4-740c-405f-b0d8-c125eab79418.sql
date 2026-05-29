CREATE TYPE public.unidade_insumo AS ENUM ('kg', 'saco', 'un', 'L', 'ton', 'ml', 'dose');
CREATE TYPE public.tipo_movimentacao_insumo AS ENUM ('entrada', 'saida', 'ajuste');

-- Fornecedores
CREATE TABLE public.fornecedores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  nome text NOT NULL,
  documento text,
  telefone text,
  email text,
  cidade text,
  observacao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_fornecedores_fazenda ON public.fornecedores(fazenda_id, ativo);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fornecedores TO authenticated;
GRANT ALL ON public.fornecedores TO service_role;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros leem fornecedores" ON public.fornecedores
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria fornecedor" ON public.fornecedores
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza fornecedor" ON public.fornecedores
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta fornecedor" ON public.fornecedores
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));
CREATE TRIGGER trg_fornecedores_updated_at
BEFORE UPDATE ON public.fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Produtos insumo
CREATE TABLE public.produtos_insumo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  nome text NOT NULL,
  categoria text NOT NULL DEFAULT 'Ração',
  unidade public.unidade_insumo NOT NULL DEFAULT 'kg',
  saldo_atual numeric NOT NULL DEFAULT 0 CHECK (saldo_atual >= 0),
  estoque_minimo numeric NOT NULL DEFAULT 0 CHECK (estoque_minimo >= 0),
  codigo text,
  observacao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_produtos_insumo_fazenda ON public.produtos_insumo(fazenda_id, ativo);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.produtos_insumo TO authenticated;
GRANT ALL ON public.produtos_insumo TO service_role;
ALTER TABLE public.produtos_insumo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros leem produtos insumo" ON public.produtos_insumo
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria produto insumo" ON public.produtos_insumo
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza produto insumo" ON public.produtos_insumo
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta produto insumo" ON public.produtos_insumo
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));
CREATE TRIGGER trg_produtos_insumo_updated_at
BEFORE UPDATE ON public.produtos_insumo
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Compras
CREATE TABLE public.compras_insumo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  fornecedor_nome text,
  data date NOT NULL DEFAULT CURRENT_DATE,
  numero_nf text,
  valor_total numeric NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
  observacao text,
  ref_custo_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX idx_compras_insumo_fazenda ON public.compras_insumo(fazenda_id, data DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compras_insumo TO authenticated;
GRANT ALL ON public.compras_insumo TO service_role;
ALTER TABLE public.compras_insumo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros leem compras insumo" ON public.compras_insumo
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria compra insumo" ON public.compras_insumo
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta compra insumo" ON public.compras_insumo
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

-- Itens
CREATE TABLE public.compra_insumo_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  compra_id uuid NOT NULL REFERENCES public.compras_insumo(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos_insumo(id),
  produto_nome text NOT NULL,
  categoria text,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  preco_unitario numeric NOT NULL DEFAULT 0 CHECK (preco_unitario >= 0),
  preco_total numeric NOT NULL DEFAULT 0 CHECK (preco_total >= 0),
  unidade public.unidade_insumo NOT NULL
);
CREATE INDEX idx_compra_insumo_itens_compra ON public.compra_insumo_itens(compra_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compra_insumo_itens TO authenticated;
GRANT ALL ON public.compra_insumo_itens TO service_role;
ALTER TABLE public.compra_insumo_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros leem itens compra insumo" ON public.compra_insumo_itens
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.compras_insumo c WHERE c.id = compra_id AND is_fazenda_member(c.fazenda_id))
  );
CREATE POLICY "Vaqueiro+ cria item compra insumo" ON public.compra_insumo_itens
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.compras_insumo c WHERE c.id = compra_id AND has_fazenda_role_min(c.fazenda_id, 'vaqueiro'::fazenda_role))
  );

-- Movimentações
CREATE TABLE public.movimentacoes_insumo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  produto_id uuid NOT NULL REFERENCES public.produtos_insumo(id),
  tipo public.tipo_movimentacao_insumo NOT NULL,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  custo_total numeric NOT NULL DEFAULT 0,
  data date NOT NULL DEFAULT CURRENT_DATE,
  ref_compra_id uuid REFERENCES public.compras_insumo(id) ON DELETE SET NULL,
  ref_custo_id uuid,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX idx_movimentacoes_insumo_fazenda ON public.movimentacoes_insumo(fazenda_id, data DESC);
CREATE INDEX idx_movimentacoes_insumo_produto ON public.movimentacoes_insumo(produto_id, data DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.movimentacoes_insumo TO authenticated;
GRANT ALL ON public.movimentacoes_insumo TO service_role;
ALTER TABLE public.movimentacoes_insumo ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros leem movimentacoes insumo" ON public.movimentacoes_insumo
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria movimentacao insumo" ON public.movimentacoes_insumo
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));

-- Custos: vínculo
ALTER TABLE public.custos
  ADD COLUMN IF NOT EXISTS ref_compra_insumo_id uuid REFERENCES public.compras_insumo(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_custos_ref_compra_insumo ON public.custos(ref_compra_insumo_id);

-- RPC
CREATE OR REPLACE FUNCTION public.registrar_compra_insumo(
  p_fornecedor_id uuid,
  p_data date DEFAULT CURRENT_DATE,
  p_numero_nf text DEFAULT NULL,
  p_observacao text DEFAULT NULL,
  p_itens jsonb DEFAULT '[]'::jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fazenda uuid;
  v_fornecedor_nome text;
  v_compra_id uuid;
  v_custo_id uuid;
  v_categoria_id uuid;
  v_valor_total numeric := 0;
  v_item jsonb;
  v_produto_id uuid;
  v_quantidade numeric;
  v_preco_unit numeric;
  v_preco_total numeric;
  v_prod_nome text;
  v_prod_categoria text;
  v_prod_unidade unidade_insumo;
  v_categoria_custo text := 'Outros';
BEGIN
  IF jsonb_array_length(p_itens) = 0 THEN
    RAISE EXCEPTION 'Adicione ao menos um item na compra';
  END IF;
  SELECT fazenda_id, nome INTO v_fazenda, v_fornecedor_nome
  FROM fornecedores WHERE id = p_fornecedor_id AND ativo = true;
  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Fornecedor não encontrado';
  END IF;
  IF NOT has_fazenda_role_min(v_fazenda, 'vaqueiro'::fazenda_role) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;
  INSERT INTO compras_insumo (
    fazenda_id, fornecedor_id, fornecedor_nome, data, numero_nf, observacao, created_by
  ) VALUES (
    v_fazenda, p_fornecedor_id, v_fornecedor_nome, p_data, p_numero_nf, p_observacao, auth.uid()
  ) RETURNING id INTO v_compra_id;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    v_produto_id := (v_item->>'produto_id')::uuid;
    v_quantidade := (v_item->>'quantidade')::numeric;
    v_preco_unit := COALESCE((v_item->>'preco_unitario')::numeric, 0);
    IF v_quantidade IS NULL OR v_quantidade <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida para produto %', v_produto_id;
    END IF;
    SELECT nome, categoria, unidade INTO v_prod_nome, v_prod_categoria, v_prod_unidade
    FROM produtos_insumo WHERE id = v_produto_id AND fazenda_id = v_fazenda AND ativo = true;
    IF v_prod_nome IS NULL THEN
      RAISE EXCEPTION 'Produto não encontrado: %', v_produto_id;
    END IF;
    v_preco_total := v_quantidade * v_preco_unit;
    v_valor_total := v_valor_total + v_preco_total;
    IF v_categoria_custo = 'Outros' AND v_prod_categoria IS NOT NULL THEN
      v_categoria_custo := v_prod_categoria;
    END IF;
    INSERT INTO compra_insumo_itens (
      compra_id, produto_id, produto_nome, categoria, quantidade, preco_unitario, preco_total, unidade
    ) VALUES (
      v_compra_id, v_produto_id, v_prod_nome, v_prod_categoria, v_quantidade, v_preco_unit, v_preco_total, v_prod_unidade
    );
    UPDATE produtos_insumo SET saldo_atual = saldo_atual + v_quantidade, updated_at = now() WHERE id = v_produto_id;
    INSERT INTO movimentacoes_insumo (
      fazenda_id, produto_id, tipo, quantidade, custo_total, data, ref_compra_id, observacao, created_by
    ) VALUES (
      v_fazenda, v_produto_id, 'entrada', v_quantidade, v_preco_total, p_data, v_compra_id, p_observacao, auth.uid()
    );
  END LOOP;
  UPDATE compras_insumo SET valor_total = v_valor_total WHERE id = v_compra_id;
  SELECT id INTO v_categoria_id FROM categorias
  WHERE fazenda_id = v_fazenda AND nome = v_categoria_custo AND tipo = 'custo' LIMIT 1;
  IF v_valor_total > 0 THEN
    INSERT INTO custos (
      fazenda_id, descricao, valor, data, categoria_id, categoria_nome,
      fornecedor, fornecedor_id, ref_compra_insumo_id, observacao
    ) VALUES (
      v_fazenda,
      'Compra: ' || v_fornecedor_nome || COALESCE(' NF ' || p_numero_nf, ''),
      v_valor_total, p_data, v_categoria_id, v_categoria_custo,
      v_fornecedor_nome, p_fornecedor_id, v_compra_id, p_observacao
    ) RETURNING id INTO v_custo_id;
    UPDATE compras_insumo SET ref_custo_id = v_custo_id WHERE id = v_compra_id;
    UPDATE movimentacoes_insumo SET ref_custo_id = v_custo_id WHERE ref_compra_id = v_compra_id;
  END IF;
  RETURN v_compra_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_compra_insumo(uuid, date, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_compra_insumo(uuid, date, text, text, jsonb) TO authenticated, service_role;