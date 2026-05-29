CREATE OR REPLACE FUNCTION public.reverter_aplicacao_sanitaria(p_aplicacao_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_fazenda uuid;
  v_produto_id uuid;
  v_total numeric;
  v_custo_id uuid;
BEGIN
  SELECT fazenda_id, produto_id, total_consumido, ref_custo_id
    INTO v_fazenda, v_produto_id, v_total, v_custo_id
  FROM aplicacoes_sanitarias WHERE id = p_aplicacao_id;

  IF v_fazenda IS NULL THEN
    RAISE EXCEPTION 'Aplicação não encontrada';
  END IF;

  IF NOT has_fazenda_role_min(v_fazenda, 'vaqueiro'::fazenda_role) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  -- Restitui saldo do produto
  IF v_produto_id IS NOT NULL AND v_total > 0 THEN
    UPDATE produtos_sanitarios
       SET saldo_atual = saldo_atual + v_total,
           updated_at = now()
     WHERE id = v_produto_id;
  END IF;

  -- Remove movimentações vinculadas
  DELETE FROM movimentacoes_estoque WHERE ref_aplicacao_id = p_aplicacao_id;

  -- Remove custo vinculado
  IF v_custo_id IS NOT NULL THEN
    DELETE FROM custos WHERE id = v_custo_id;
  END IF;

  -- Remove a aplicação
  DELETE FROM aplicacoes_sanitarias WHERE id = p_aplicacao_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.reverter_aplicacao_sanitaria(uuid) TO authenticated;