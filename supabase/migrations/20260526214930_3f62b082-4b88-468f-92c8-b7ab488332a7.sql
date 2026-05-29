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
  v_restante numeric;
  v_baixa numeric;
  v_custo_total numeric;
  v_qtd integer := array_length(p_animais_ids, 1);
  v_aplicacao_id uuid;
  v_custo_id uuid;
  v_categoria_id uuid;
  v_brincos text;
  v_linha record;
BEGIN
  IF v_qtd IS NULL OR v_qtd = 0 THEN
    RAISE EXCEPTION 'Selecione ao menos um animal';
  END IF;

  SELECT fazenda_id, nome, categoria, unidade
  INTO v_fazenda, v_nome, v_categoria, v_unidade
  FROM produtos_sanitarios
  WHERE id = p_produto_id;

  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado';
  END IF;

  IF NOT has_fazenda_role_min(v_fazenda, 'vaqueiro'::fazenda_role) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  SELECT
    COALESCE(sum(saldo_atual), 0),
    CASE
      WHEN COALESCE(sum(saldo_atual), 0) > 0 THEN COALESCE(sum(saldo_atual * custo_unitario), 0) / sum(saldo_atual)
      ELSE COALESCE(max(custo_unitario), 0)
    END
  INTO v_saldo, v_custo_unit
  FROM produtos_sanitarios
  WHERE fazenda_id = v_fazenda
    AND ativo = true
    AND unidade = v_unidade
    AND categoria = v_categoria
    AND lower(trim(nome)) = lower(trim(v_nome));

  v_total_consumido := p_dose_por_animal * v_qtd;

  IF v_total_consumido > v_saldo THEN
    RAISE EXCEPTION 'Saldo insuficiente. Disponível: %, necessário: %', v_saldo, v_total_consumido;
  END IF;

  v_custo_total := v_total_consumido * v_custo_unit;

  SELECT string_agg(brinco, ', ') INTO v_brincos
  FROM animais WHERE id = ANY(p_animais_ids);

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

  v_restante := v_total_consumido;

  FOR v_linha IN
    SELECT id, saldo_atual
    FROM produtos_sanitarios
    WHERE fazenda_id = v_fazenda
      AND ativo = true
      AND unidade = v_unidade
      AND categoria = v_categoria
      AND lower(trim(nome)) = lower(trim(v_nome))
      AND saldo_atual > 0
    ORDER BY CASE WHEN id = p_produto_id THEN 0 ELSE 1 END, created_at
    FOR UPDATE
  LOOP
    EXIT WHEN v_restante <= 0;
    v_baixa := LEAST(v_linha.saldo_atual, v_restante);

    UPDATE produtos_sanitarios
    SET saldo_atual = saldo_atual - v_baixa, updated_at = now()
    WHERE id = v_linha.id;

    v_restante := v_restante - v_baixa;
  END LOOP;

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