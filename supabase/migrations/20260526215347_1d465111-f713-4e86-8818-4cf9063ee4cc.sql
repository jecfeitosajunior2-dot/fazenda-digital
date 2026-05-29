REVOKE ALL ON FUNCTION public.registrar_aplicacao_sanitaria(uuid, numeric, uuid[], date, integer, date, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.registrar_aplicacao_sanitaria(uuid, numeric, uuid[], date, integer, date, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.registrar_aplicacao_sanitaria(uuid, numeric, uuid[], date, integer, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_aplicacao_sanitaria(uuid, numeric, uuid[], date, integer, date, text, text) TO service_role;