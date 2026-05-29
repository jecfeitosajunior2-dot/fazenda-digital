import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMinhasFazendas } from "@/hooks/useMinhasFazendas";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/**
 * Cartão para criar a Fazenda Demo Agrishow (500 animais, lotes, pesagens,
 * vacinas e coberturas) para o usuário logado. Aparece quando ele ainda
 * não tem nenhuma fazenda — ou pode ser exibido sempre, com texto adaptado.
 */
export default function DemoSeedCard() {
  const [loading, setLoading] = useState(false);
  const { data: fazendas = [], refetch } = useMinhasFazendas();
  const qc = useQueryClient();

  const jaTemDemo = fazendas.some((f) =>
    f.nome.toLowerCase().includes("demo agrishow"),
  );

  async function handleSeed() {
    if (loading) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("criar-fazenda-demo", {
        method: "POST",
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success("Fazenda Demo Agrishow criada", {
        description: "500 animais, vacinas e coberturas prontos para teste.",
      });
      await refetch();
      qc.invalidateQueries();
    } catch (e: any) {
      toast.error("Não foi possível criar a Fazenda Demo", {
        description: e?.message ?? String(e),
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSeed}
      disabled={loading}
      className="w-full text-left rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/10 to-gold/5 hover:from-gold/15 hover:to-gold/10 transition-colors p-4 flex items-center gap-3 disabled:opacity-60"
    >
      <div className="w-11 h-11 rounded-xl bg-gold/20 text-gold flex items-center justify-center shrink-0">
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <Sparkles className="w-5 h-5" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-foreground">
          {jaTemDemo
            ? "Recriar Fazenda Demo Agrishow"
            : "Carregar dados de demonstração"}
        </p>
        <p className="text-xs text-muted-foreground">
          {loading
            ? "Gerando 500 animais com pesagens, vacinas e coberturas…"
            : "Cria uma fazenda completa pra explorar o app de ponta a ponta."}
        </p>
      </div>
    </button>
  );
}
