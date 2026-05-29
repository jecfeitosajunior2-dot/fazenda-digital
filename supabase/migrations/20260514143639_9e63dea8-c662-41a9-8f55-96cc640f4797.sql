-- 1) Apaga linhas duplicadas cujo peso corresponde ao de uma pesagem posterior do mesmo animal
DELETE FROM public.pesagens p
WHERE (p.animal_id, p.data) IN (
  SELECT animal_id, data FROM public.pesagens GROUP BY animal_id, data HAVING count(*) > 1
)
AND EXISTS (
  SELECT 1 FROM public.pesagens p2
  WHERE p2.animal_id = p.animal_id AND p2.data > p.data AND p2.peso = p.peso
);

-- 2) Para qualquer duplicata residual (mesma data, sem posterior), mantém apenas a de id mais recente
DELETE FROM public.pesagens p
USING public.pesagens p2
WHERE p.animal_id = p2.animal_id
  AND p.data = p2.data
  AND p.id < p2.id;

-- 3) Índice único para prevenir novas duplicações
CREATE UNIQUE INDEX IF NOT EXISTS pesagens_animal_data_unique
  ON public.pesagens (animal_id, data);