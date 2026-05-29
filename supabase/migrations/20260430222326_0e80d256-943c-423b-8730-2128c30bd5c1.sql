
-- 1) Popular dados demo para o usuário já cadastrado
SELECT public.popular_fazenda_demo('4841f525-6460-4073-b77f-ea7344ce413a'::uuid);

-- 2) Trigger que popula automaticamente para emails da lista demo no signup
CREATE OR REPLACE FUNCTION public.auto_popular_demo_para_emails_alvo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.email IN ('jecfeitosajunior2@icloud.com', 'pngomes1@gmail.com') THEN
    -- Roda em background-safe: ignora qualquer erro pra não bloquear o signup
    BEGIN
      PERFORM public.popular_fazenda_demo(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao popular demo para %: %', NEW.email, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_popular_demo ON auth.users;
CREATE TRIGGER trg_auto_popular_demo
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.auto_popular_demo_para_emails_alvo();
