import { useEffect, useState } from "react";
import { UploadCloud, Loader2, Database } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { backfillDataToCloud } from "@/lib/cloud-store";
import { readFazendaLocalData, writeFazendaLocalData, type FazendaLocalData } from "@/lib/local-store";
import { listarSnapshots, type BackupSnapshot } from "@/lib/local-backup";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { toast } from "@/hooks/use-toast";

/**
 * Banner que aparece automaticamente quando há lançamentos antigos no navegador
 * (localStorage ou snapshots IndexedDB) que ainda não foram enviados pro servidor.
 *
 * Estratégia em camadas:
 * 1) Lê o que está vivo no localStorage agora.
 * 2) Lê os snapshots de backup automático (IndexedDB) e escolhe o MAIS RICO
 *    (mais animais + pesagens + lotes) — isso resgata o caso em que uma
 *    recuperação anterior limpou o localStorage e perdeu pesagens/lotes.
 */
export default function RecuperarLocalBanner() {
  const { data: fazenda } = useFazendaAtual();
  const queryClient = useQueryClient();
  const [counts, setCounts] = useState({ animais: 0, vendas: 0, custos: 0, pesagens: 0, lotes: 0, registros: 0 });
  const [enviando, setEnviando] = useState(false);
  const [dadosRecuperaveis, setDadosRecuperaveis] = useState<FazendaLocalData | null>(null);
  const [temBackup, setTemBackup] = useState(false);

  function tamanho(d: FazendaLocalData) {
    return d.animais.length + d.vendas.length + d.custos.length + (d.pesagens?.length ?? 0) + (d.lotes?.length ?? 0) + (d.registros?.length ?? 0);
  }

  function mergeDados(fontes: FazendaLocalData[]) {
    const merged: FazendaLocalData = { animais: [], vendas: [], custos: [], registros: [], pesagens: [], marcas: [], lotes: [] };
    const seen = { animais: new Set<string>(), vendas: new Set<string>(), custos: new Set<string>(), registros: new Set<string>(), pesagens: new Set<string>(), marcas: new Set<string>(), lotes: new Set<string>() };
    for (const fonte of fontes) {
      for (const a of fonte.animais ?? []) if (!seen.animais.has(a.brinco || a.id)) { seen.animais.add(a.brinco || a.id); merged.animais.push(a); }
      for (const p of fonte.pesagens ?? []) { const k = `${p.animal_id}|${p.data}|${p.peso}`; if (!seen.pesagens.has(k)) { seen.pesagens.add(k); merged.pesagens.push(p); } }
      for (const l of fonte.lotes ?? []) { const k = (l.nome ?? l.id).trim().toLowerCase(); if (!seen.lotes.has(k)) { seen.lotes.add(k); merged.lotes.push(l); } }
      for (const r of fonte.registros ?? []) if (!seen.registros.has(r.id)) { seen.registros.add(r.id); merged.registros.push(r); }
      for (const v of fonte.vendas ?? []) if (!seen.vendas.has(v.id)) { seen.vendas.add(v.id); merged.vendas.push(v); }
      for (const c of fonte.custos ?? []) if (!seen.custos.has(c.id)) { seen.custos.add(c.id); merged.custos.push(c); }
      for (const m of fonte.marcas ?? []) if (!seen.marcas.has(m.id)) { seen.marcas.add(m.id); merged.marcas.push(m); }
    }
    return merged;
  }

  async function recontar() {
    const local = readFazendaLocalData();
    let snaps: BackupSnapshot[] = [];
    try {
      snaps = await listarSnapshots();
    } catch {
      // ignore
    }

    const fonte = mergeDados([local, ...snaps.map((s) => s.data)]);

    setDadosRecuperaveis(fonte);
    setTemBackup(snaps.some((s) => tamanho(s.data) > 0));
    setCounts({
      animais: fonte.animais.length,
      vendas: fonte.vendas.length,
      custos: fonte.custos.length,
      pesagens: fonte.pesagens?.length ?? 0,
      lotes: fonte.lotes?.length ?? 0,
      registros: fonte.registros?.length ?? 0,
    });
  }

  useEffect(() => {
    void recontar();
  }, []);

  const total = counts.animais + counts.vendas + counts.custos + counts.pesagens + counts.lotes + counts.registros;
  if (total === 0) return null;

  async function recuperar() {
    if (!fazenda?.id) {
      toast({ title: "Selecione uma fazenda primeiro", variant: "destructive" });
      return;
    }
    setEnviando(true);
    try {
      if (dadosRecuperaveis) {
        writeFazendaLocalData(dadosRecuperaveis);
      }
      const n = await backfillDataToCloud(fazenda.id, dadosRecuperaveis ?? readFazendaLocalData());
      if (n === 0) {
        toast({ title: "Nada novo encontrado", description: "Os registros já estavam no servidor." });
      } else {
        toast({ title: "Recuperação concluída", description: `${n} registro(s) enviados.` });
      }
      await recontar();
      queryClient.invalidateQueries({ queryKey: ["cloud-store"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      toast({
        title: "Falha ao recuperar",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
      <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/20 text-[#92400E] flex items-center justify-center shrink-0">
        {temBackup ? <Database className="w-5 h-5" /> : <UploadCloud className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-extrabold text-[#92400E] text-[14px]">
          {temBackup ? "Backup local com dados recuperáveis" : "Lançamentos pendentes neste navegador"}
        </p>
        <p className="text-[12.5px] text-[#78350F] mt-0.5">
          Encontramos <strong>{counts.animais}</strong> animal(is),{" "}
          <strong>{counts.pesagens}</strong> pesagem(ns), <strong>{counts.lotes}</strong> lote(s),{" "}
          <strong>{counts.vendas}</strong> venda(s), <strong>{counts.custos}</strong> custo(s) e <strong>{counts.registros}</strong> registro(s)
          {temBackup ? " combinando os backups automáticos." : " guardados aqui."}
        </p>
        <button
          onClick={recuperar}
          disabled={enviando}
          className="mt-3 inline-flex items-center gap-2 bg-[#1B4332] text-white px-4 py-2 rounded-xl font-bold text-[12.5px] disabled:opacity-50"
        >
          {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
          {enviando ? "Enviando…" : "Recuperar agora"}
        </button>
      </div>
    </div>
  );
}
