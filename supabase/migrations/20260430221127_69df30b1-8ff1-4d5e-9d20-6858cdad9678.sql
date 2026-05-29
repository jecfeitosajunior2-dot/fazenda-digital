CREATE OR REPLACE FUNCTION public.popular_fazenda_demo(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := p_user_id;
  v_fazenda uuid;
  v_lotes uuid[] := ARRAY[]::uuid[];
  v_lote uuid;
  v_animal uuid;
  v_brinco int;
  v_rfid text;
  v_sexo animal_sexo;
  v_categoria text;
  v_raca text;
  v_idade_meses int;
  v_peso numeric;
  v_nasc date;
  v_lote_idx int;
  v_pesagem_data date;
  v_pesagem_peso numeric;
  v_animal_ids uuid[] := ARRAY[]::uuid[];
  v_matrizes_ids uuid[] := ARRAY[]::uuid[];
  v_lote_data RECORD;
  v_tem_animais int := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  SELECT f.id INTO v_fazenda
  FROM public.fazendas f
  JOIN public.fazenda_membros fm ON fm.fazenda_id = f.id
  WHERE fm.user_id = v_user
    AND f.nome = 'Fazenda Demo Agrishow'
  ORDER BY f.created_at DESC
  LIMIT 1;

  IF v_fazenda IS NOT NULL THEN
    UPDATE public.profiles
    SET fazenda_atual_id = v_fazenda, updated_at = now()
    WHERE id = v_user;

    SELECT count(*) INTO v_tem_animais
    FROM public.animais
    WHERE fazenda_id = v_fazenda;

    IF v_tem_animais >= 500 THEN
      RETURN v_fazenda;
    END IF;

    DELETE FROM public.coberturas WHERE fazenda_id = v_fazenda;
    DELETE FROM public.vacinas WHERE fazenda_id = v_fazenda;
    DELETE FROM public.pesagens WHERE fazenda_id = v_fazenda;
    DELETE FROM public.animais WHERE fazenda_id = v_fazenda;
    DELETE FROM public.lotes WHERE fazenda_id = v_fazenda;
  ELSE
    INSERT INTO public.fazendas (owner_id, nome, municipio, uf, area_ha, observacao)
    VALUES (v_user, 'Fazenda Demo Agrishow', 'Ribeirão Preto', 'SP', 1250, 'Fazenda de demonstração com dados realistas')
    RETURNING id INTO v_fazenda;

    INSERT INTO public.fazenda_membros (fazenda_id, user_id, role)
    VALUES (v_fazenda, v_user, 'owner');
  END IF;

  UPDATE public.profiles
  SET fazenda_atual_id = v_fazenda, updated_at = now()
  WHERE id = v_user;

  INSERT INTO public.categorias (fazenda_id, nome, tipo, icone, cor, is_padrao)
  SELECT v_fazenda, c.nome, c.tipo::categoria_tipo, c.icone, c.cor, true
  FROM (VALUES
    ('Ração', 'custo', 'wheat', 'hsl(35 80% 50%)'),
    ('Sal mineral', 'custo', 'package', 'hsl(200 60% 50%)'),
    ('Vacina', 'custo', 'syringe', 'hsl(0 70% 55%)'),
    ('Vermifugação', 'custo', 'pill', 'hsl(280 60% 55%)'),
    ('Medicamentos', 'custo', 'cross', 'hsl(0 60% 50%)'),
    ('Combustível', 'custo', 'fuel', 'hsl(25 90% 50%)'),
    ('Mão de obra', 'custo', 'users', 'hsl(220 60% 55%)'),
    ('Frete', 'custo', 'truck', 'hsl(45 85% 50%)'),
    ('Manutenção', 'custo', 'wrench', 'hsl(210 50% 50%)'),
    ('Energia', 'custo', 'zap', 'hsl(50 95% 55%)'),
    ('Arrendamento', 'custo', 'landmark', 'hsl(160 30% 40%)'),
    ('Inseminação', 'custo', 'test-tube', 'hsl(330 60% 55%)'),
    ('Confinamento', 'custo', 'warehouse', 'hsl(30 70% 45%)'),
    ('Suplementos', 'custo', 'beaker', 'hsl(180 60% 45%)'),
    ('Outros custos', 'custo', 'more-horizontal', 'hsl(220 15% 50%)'),
    ('Venda gado gordo', 'receita', 'beef', 'hsl(160 60% 40%)'),
    ('Venda bezerro', 'receita', 'baby', 'hsl(140 60% 45%)'),
    ('Venda matriz', 'receita', 'venus', 'hsl(330 50% 50%)'),
    ('Venda touro', 'receita', 'mars', 'hsl(210 60% 45%)'),
    ('Venda descarte', 'receita', 'tag', 'hsl(40 70% 50%)'),
    ('Outras receitas', 'receita', 'wallet', 'hsl(160 40% 50%)')
  ) AS c(nome, tipo, icone, cor)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.categorias existing
    WHERE existing.fazenda_id = v_fazenda AND existing.nome = c.nome
  );

  FOR v_lote_data IN
    SELECT * FROM (VALUES
      ('Pasto Sede',  'hsl(160 60% 35%)'),
      ('Recria',      'hsl(35 80% 50%)'),
      ('Engorda',     'hsl(0 70% 50%)'),
      ('Matrizes',    'hsl(330 60% 50%)'),
      ('Bezerros',    'hsl(200 70% 50%)')
    ) AS t(nome, cor)
  LOOP
    INSERT INTO public.lotes (fazenda_id, nome, cor, descricao)
    VALUES (v_fazenda, v_lote_data.nome, v_lote_data.cor, 'Lote demo')
    RETURNING id INTO v_lote;
    v_lotes := array_append(v_lotes, v_lote);
  END LOOP;

  FOR v_brinco IN 1..500 LOOP
    v_lote_idx := 1 + (v_brinco % 5);
    v_lote := v_lotes[v_lote_idx];

    IF v_lote_idx = 4 THEN
      v_sexo := 'femea'; v_categoria := 'Matriz';
      v_idade_meses := 36 + (random() * 60)::int;
    ELSIF v_lote_idx = 5 THEN
      v_sexo := CASE WHEN random() < 0.5 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Bezerra' ELSE 'Bezerro' END;
      v_idade_meses := 1 + (random() * 7)::int;
    ELSIF v_lote_idx = 2 THEN
      v_sexo := CASE WHEN random() < 0.4 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Novilha' ELSE 'Garrote' END;
      v_idade_meses := 8 + (random() * 16)::int;
    ELSIF v_lote_idx = 3 THEN
      v_sexo := 'macho'; v_categoria := 'Boi de corte';
      v_idade_meses := 24 + (random() * 12)::int;
    ELSE
      v_sexo := CASE WHEN random() < 0.5 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Vaca' ELSE 'Boi' END;
      v_idade_meses := 18 + (random() * 30)::int;
    END IF;

    v_raca := (ARRAY['Nelore','Angus','Brahman','Senepol','Brangus','Tabapuã','Guzerá'])[1 + (random() * 6)::int];

    v_peso := CASE
      WHEN v_idade_meses < 8 THEN 60 + v_idade_meses * 25 + (random() * 30)
      WHEN v_idade_meses < 24 THEN 200 + (v_idade_meses - 8) * 18 + (random() * 40)
      ELSE 420 + (random() * 180)
    END;
    v_peso := round(v_peso::numeric, 1);

    v_nasc := (CURRENT_DATE - (v_idade_meses * 30 || ' days')::interval)::date;
    v_rfid := '076' || lpad((900000000000 + v_brinco)::text, 12, '0');

    INSERT INTO public.animais (
      fazenda_id, lote_id, brinco, rfid_brinco, sexo, categoria, raca,
      peso_atual, peso_nascimento, data_nascimento, status
    ) VALUES (
      v_fazenda, v_lote,
      lpad(v_brinco::text, 4, '0'),
      v_rfid, v_sexo, v_categoria, v_raca,
      v_peso, 32 + (random() * 8)::numeric, v_nasc, 'ativo'::animal_status
    )
    RETURNING id INTO v_animal;

    v_animal_ids := array_append(v_animal_ids, v_animal);
    IF v_categoria IN ('Matriz','Vaca') THEN
      v_matrizes_ids := array_append(v_matrizes_ids, v_animal);
    END IF;

    IF v_brinco <= 100 THEN
      FOR i IN 1..6 LOOP
        v_pesagem_data := (CURRENT_DATE - (i * 30 || ' days')::interval)::date;
        v_pesagem_peso := round((v_peso - (i * (1.0 + random() * 0.6) * 30))::numeric, 1);
        IF v_pesagem_peso > 50 THEN
          INSERT INTO public.pesagens (fazenda_id, animal_id, data, peso)
          VALUES (v_fazenda, v_animal, v_pesagem_data, v_pesagem_peso);
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  FOR i IN 1..200 LOOP
    v_animal := v_animal_ids[1 + (random() * (array_length(v_animal_ids,1)-1))::int];
    INSERT INTO public.vacinas (
      fazenda_id, animal_id, produto, data, dose, carencia_dias
    ) VALUES (
      v_fazenda, v_animal,
      (ARRAY['Aftosa','Brucelose','Clostridiose','IBR/BVD','Raiva'])[1 + (random()*4)::int],
      (CURRENT_DATE - ((random() * 60)::int || ' days')::interval)::date,
      '5 mL',
      (ARRAY[0, 21, 30, 45, 60])[1 + (random()*4)::int]
    );
  END LOOP;

  IF array_length(v_matrizes_ids, 1) >= 50 THEN
    FOR i IN 1..50 LOOP
      v_animal := v_matrizes_ids[1 + (random() * (array_length(v_matrizes_ids,1)-1))::int];
      INSERT INTO public.coberturas (
        fazenda_id, matriz_id, tipo, touro_identificacao, data, status, data_diagnostico, data_prevista_parto
      ) VALUES (
        v_fazenda, v_animal,
        (ARRAY['monta_natural','inseminacao','inseminacao'])[1 + (random()*2)::int]::cobertura_tipo,
        'Touro #' || lpad((100 + (random()*20)::int)::text, 3, '0'),
        (CURRENT_DATE - ((random() * 200)::int || ' days')::interval)::date,
        CASE WHEN i <= 30 THEN 'prenhe'::cobertura_status ELSE 'vazia'::cobertura_status END,
        CASE WHEN i <= 30 THEN (CURRENT_DATE - ((random() * 100)::int || ' days')::interval)::date ELSE NULL END,
        CASE WHEN i <= 30 THEN (CURRENT_DATE + ((random() * 200)::int || ' days')::interval)::date ELSE NULL END
      );
    END LOOP;
  END IF;

  RETURN v_fazenda;
END;
$function$;

DROP FUNCTION IF EXISTS public.popular_fazenda_demo();
REVOKE ALL ON FUNCTION public.popular_fazenda_demo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.popular_fazenda_demo(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.popular_fazenda_demo(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.popular_fazenda_demo(uuid) TO service_role;