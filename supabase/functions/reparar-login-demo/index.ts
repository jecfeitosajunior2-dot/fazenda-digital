import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      throw new Error("Configuração do backend incompleta.");
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const email = "pngomes1@gmail.com";
    const password = "12345678";

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("id, email, fazenda_atual_id")
      .ilike("email", email)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile?.id) throw new Error("Perfil da conta demo não encontrado.");

    const { error: updateError } = await adminClient.auth.admin.updateUserById(profile.id, {
      password,
      email_confirm: true,
    });

    if (updateError) throw updateError;

    const publicClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: signInData, error: signInError } = await publicClient.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) throw signInError;

    const { count, error: animalError } = await adminClient
      .from("animais")
      .select("id", { count: "exact", head: true })
      .eq("fazenda_id", profile.fazenda_atual_id);

    if (animalError) throw animalError;

    return new Response(
      JSON.stringify({
        ok: true,
        userId: signInData.user?.id,
        email,
        fazendaAtualId: profile.fazenda_atual_id,
        totalAnimais: count ?? 0,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Erro ao reparar login demo", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro inesperado." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});