-- Revogar EXECUTE de anon e public; manter apenas authenticated
REVOKE EXECUTE ON FUNCTION public.is_fazenda_member(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_fazenda_role(uuid, public.fazenda_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_fazenda_role_min(uuid, public.fazenda_role) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_fazenda_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_fazenda_role(uuid, public.fazenda_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_fazenda_role_min(uuid, public.fazenda_role) TO authenticated;