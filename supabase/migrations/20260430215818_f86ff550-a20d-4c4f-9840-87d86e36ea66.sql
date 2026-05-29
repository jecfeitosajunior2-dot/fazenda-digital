-- ============================================================
-- 1. EXTENSÕES DE animais
-- ============================================================
ALTER TABLE public.animais
  ADD COLUMN IF NOT EXISTS peso_nascimento numeric,
  ADD COLUMN IF NOT EXISTS foto_url text;

CREATE INDEX IF NOT EXISTS idx_animais_fazenda_brinco ON public.animais (fazenda_id, brinco);
CREATE INDEX IF NOT EXISTS idx_animais_fazenda_rfid ON public.animais (fazenda_id, rfid_brinco) WHERE rfid_brinco IS NOT NULL;

-- ============================================================
-- 2. TABELA vacinas
-- ============================================================
CREATE TABLE IF NOT EXISTS public.vacinas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  animal_id uuid NOT NULL,
  produto text NOT NULL,
  data date NOT NULL DEFAULT CURRENT_DATE,
  dose text,
  lote_produto text,
  carencia_dias integer NOT NULL DEFAULT 0,
  observacao text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vacinas_animal ON public.vacinas(animal_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_vacinas_fazenda ON public.vacinas(fazenda_id, data DESC);

ALTER TABLE public.vacinas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem vacinas" ON public.vacinas
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria vacina" ON public.vacinas
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza vacina" ON public.vacinas
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta vacina" ON public.vacinas
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

CREATE TRIGGER tr_vacinas_updated_at BEFORE UPDATE ON public.vacinas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 3. TABELA coberturas (reprodução)
-- ============================================================
DO $$ BEGIN
  CREATE TYPE public.cobertura_status AS ENUM ('vazia','prenhe','parida','perdida');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.cobertura_tipo AS ENUM ('monta_natural','inseminacao','transferencia');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.coberturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id uuid NOT NULL,
  matriz_id uuid NOT NULL,
  tipo public.cobertura_tipo NOT NULL DEFAULT 'monta_natural',
  touro_identificacao text,
  data date NOT NULL DEFAULT CURRENT_DATE,
  status public.cobertura_status NOT NULL DEFAULT 'vazia',
  data_diagnostico date,
  data_prevista_parto date,
  observacao text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coberturas_matriz ON public.coberturas(matriz_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_coberturas_fazenda ON public.coberturas(fazenda_id, status);

ALTER TABLE public.coberturas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros leem coberturas" ON public.coberturas
  FOR SELECT TO authenticated USING (is_fazenda_member(fazenda_id));
CREATE POLICY "Vaqueiro+ cria cobertura" ON public.coberturas
  FOR INSERT TO authenticated WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Vaqueiro+ atualiza cobertura" ON public.coberturas
  FOR UPDATE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role))
  WITH CHECK (has_fazenda_role_min(fazenda_id, 'vaqueiro'::fazenda_role));
CREATE POLICY "Gerente+ deleta cobertura" ON public.coberturas
  FOR DELETE TO authenticated USING (has_fazenda_role_min(fazenda_id, 'gerente'::fazenda_role));

CREATE TRIGGER tr_coberturas_updated_at BEFORE UPDATE ON public.coberturas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 4. STORAGE BUCKET: animais-fotos
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('animais-fotos', 'animais-fotos', false)
ON CONFLICT (id) DO NOTHING;

-- Políticas: pasta = fazenda_id (primeiro segmento do path)
CREATE POLICY "Membros veem fotos da fazenda"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'animais-fotos'
  AND public.is_fazenda_member( ((storage.foldername(name))[1])::uuid )
);

CREATE POLICY "Vaqueiro+ envia fotos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'animais-fotos'
  AND public.has_fazenda_role_min( ((storage.foldername(name))[1])::uuid, 'vaqueiro'::fazenda_role )
);

CREATE POLICY "Vaqueiro+ atualiza fotos"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'animais-fotos'
  AND public.has_fazenda_role_min( ((storage.foldername(name))[1])::uuid, 'vaqueiro'::fazenda_role )
);

CREATE POLICY "Gerente+ deleta fotos"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'animais-fotos'
  AND public.has_fazenda_role_min( ((storage.foldername(name))[1])::uuid, 'gerente'::fazenda_role )
);

-- ============================================================
-- 5. FUNÇÃO popular_fazenda_demo()
-- ============================================================
CREATE OR REPLACE FUNCTION public.popular_fazenda_demo()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  v_user uuid := auth.uid();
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
  v_count int := 0;
  v_pesagem_data date;
  v_pesagem_peso numeric;
  v_animal_ids uuid[] := ARRAY[]::uuid[];
  v_matrizes_ids uuid[] := ARRAY[]::uuid[];
  v_lote_nome text;
  v_lote_cor text;
  v_lote_data RECORD;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  -- Cria a fazenda demo
  INSERT INTO public.fazendas (owner_id, nome, municipio, uf, area_ha, observacao)
  VALUES (v_user, 'Fazenda Demo Agrishow', 'Ribeirão Preto', 'SP', 1250, 'Fazenda de demonstração com dados realistas')
  RETURNING id INTO v_fazenda;

  INSERT INTO public.fazenda_membros (fazenda_id, user_id, role)
  VALUES (v_fazenda, v_user, 'owner');

  -- Cria 5 lotes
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

  -- Cria 500 animais com perfis realistas
  FOR v_brinco IN 1..500 LOOP
    -- Distribuição por lote
    v_lote_idx := 1 + (v_brinco % 5);
    v_lote := v_lotes[v_lote_idx];

    -- Sexo e categoria conforme lote
    IF v_lote_idx = 4 THEN -- Matrizes
      v_sexo := 'femea';
      v_categoria := 'Matriz';
      v_idade_meses := 36 + (random() * 60)::int;
    ELSIF v_lote_idx = 5 THEN -- Bezerros
      v_sexo := CASE WHEN random() < 0.5 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Bezerra' ELSE 'Bezerro' END;
      v_idade_meses := 1 + (random() * 7)::int;
    ELSIF v_lote_idx = 2 THEN -- Recria
      v_sexo := CASE WHEN random() < 0.4 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Novilha' ELSE 'Garrote' END;
      v_idade_meses := 8 + (random() * 16)::int;
    ELSIF v_lote_idx = 3 THEN -- Engorda
      v_sexo := 'macho';
      v_categoria := 'Boi de corte';
      v_idade_meses := 24 + (random() * 12)::int;
    ELSE -- Pasto sede (misto)
      v_sexo := CASE WHEN random() < 0.5 THEN 'femea'::animal_sexo ELSE 'macho'::animal_sexo END;
      v_categoria := CASE WHEN v_sexo = 'femea' THEN 'Vaca' ELSE 'Boi' END;
      v_idade_meses := 18 + (random() * 30)::int;
    END IF;

    -- Raça
    v_raca := (ARRAY['Nelore','Angus','Brahman','Senepol','Brangus','Tabapuã','Guzerá'])[1 + (random() * 6)::int];

    -- Peso baseado em idade
    v_peso := CASE
      WHEN v_idade_meses < 8 THEN 60 + v_idade_meses * 25 + (random() * 30)
      WHEN v_idade_meses < 24 THEN 200 + (v_idade_meses - 8) * 18 + (random() * 40)
      ELSE 420 + (random() * 180)
    END;
    v_peso := round(v_peso::numeric, 1);

    v_nasc := (CURRENT_DATE - (v_idade_meses * 30 || ' days')::interval)::date;

    -- RFID FDX-B brasileiro (país 076 + 12 dígitos nacionais)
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
    IF v_categoria = 'Matriz' OR v_categoria = 'Vaca' THEN
      v_matrizes_ids := array_append(v_matrizes_ids, v_animal);
    END IF;

    -- Pesagens históricas para os primeiros 100 animais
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

    v_count := v_count + 1;
  END LOOP;

  -- Vacinas: 200 doses recentes (algumas ainda em carência)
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

  -- Coberturas: 50 lançadas, 30 prenhes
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
$func$;

REVOKE ALL ON FUNCTION public.popular_fazenda_demo() FROM public;
GRANT EXECUTE ON FUNCTION public.popular_fazenda_demo() TO authenticated;
