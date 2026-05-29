import { useEffect, useRef, useState } from "react";
import { User, MapPin, Lock, LogOut, Save, X, Database, Download, Upload, RotateCcw, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { supabase } from "@/integrations/supabase/client";
import { LoadingState } from "@/components/States";
import { toast } from "sonner";
import BottomNav from "@/components/BottomNav";
import {
  criarSnapshot,
  excluirSnapshot,
  exportarBackupJSON,
  exportarSnapshotJSON,
  formatarDataHora,
  importarBackupJSON,
  restaurarSnapshot,
  useSnapshots,
} from "@/lib/local-backup";
import ConfirmDelete from "@/components/ConfirmDelete";

export default function Configuracoes() {
  const { usuario, logout } = useAuth();
  const qc = useQueryClient();
  const { data: fazenda, isLoading: carregandoFazenda } = useFazendaAtual();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [fazendaNome, setFazendaNome] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [uf, setUf] = useState("");
  const [hectares, setHectares] = useState("");

  // Modal alterar senha
  const [showSenha, setShowSenha] = useState(false);
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmaSenha, setConfirmaSenha] = useState("");

  const perfilQuery = useQuery({
    queryKey: ["profile-self", usuario?.id],
    enabled: !!usuario?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("nome, email")
        .eq("id", usuario!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    setNome(perfilQuery.data?.nome ?? usuario?.nome ?? "");
    setEmail(perfilQuery.data?.email ?? usuario?.email ?? "");
  }, [perfilQuery.data, usuario]);

  useEffect(() => {
    if (fazenda) {
      setFazendaNome(fazenda.nome ?? "");
      setMunicipio(fazenda.municipio ?? "");
      setUf(fazenda.uf ?? "");
      setHectares(fazenda.area_ha != null ? String(fazenda.area_ha) : "");
    }
  }, [fazenda]);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!usuario) throw new Error("Sessão inválida");
      const { error: e1 } = await supabase
        .from("profiles")
        .update({ nome })
        .eq("id", usuario.id);
      if (e1) throw e1;
      if (fazenda?.id) {
        const { error: e2 } = await supabase
          .from("fazendas")
          .update({
            nome: fazendaNome,
            municipio: municipio || null,
            uf: uf || null,
            area_ha: hectares ? Number(hectares) : 0,
          })
          .eq("id", fazenda.id);
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      toast.success("Configurações salvas com sucesso.");
      qc.invalidateQueries({ queryKey: ["profile-self"] });
      qc.invalidateQueries({ queryKey: ["fazenda-atual"] });
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível salvar."),
  });

  const trocarSenha = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({ password: novaSenha });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Senha alterada.");
      setShowSenha(false);
      setNovaSenha(""); setConfirmaSenha("");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível alterar a senha."),
  });

  function submitSalvar(e: React.FormEvent) {
    e.preventDefault();
    salvar.mutate();
  }

  function submitSenha(e: React.FormEvent) {
    e.preventDefault();
    if (novaSenha.length < 6) return toast.error("Senha mínima de 6 caracteres.");
    if (novaSenha !== confirmaSenha) return toast.error("Senhas não conferem.");
    trocarSenha.mutate();
  }

  const carregando = perfilQuery.isLoading || carregandoFazenda;

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-8 pb-4 sm:px-10 bg-card border-b border-border">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-extrabold text-foreground">Configurações</h1>
          <p className="text-sm text-muted-foreground mt-1">Perfil, fazenda e segurança</p>
        </div>
      </header>

      {carregando ? (
        <LoadingState label="Carregando perfil..." />
      ) : (
        <form onSubmit={submitSalvar} className="max-w-3xl mx-auto px-4 sm:px-8 pt-4 space-y-5">
          <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="flex items-center gap-2 font-bold text-foreground">
              <User className="w-5 h-5 text-primary" /> Perfil
            </h2>
            <Field label="Nome">
              <input value={nome} onChange={(e) => setNome(e.target.value)} className="form-input" />
            </Field>
            <Field label="Email">
              <input type="email" value={email} disabled className="form-input opacity-60" />
            </Field>
          </section>

          <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="flex items-center gap-2 font-bold text-foreground">
              <MapPin className="w-5 h-5 text-primary" /> Fazenda
            </h2>
            <Field label="Nome da fazenda">
              <input value={fazendaNome} onChange={(e) => setFazendaNome(e.target.value)} className="form-input" />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Field label="Município">
                  <input value={municipio} onChange={(e) => setMunicipio(e.target.value)} className="form-input" />
                </Field>
              </div>
              <Field label="UF">
                <input value={uf} maxLength={2} onChange={(e) => setUf(e.target.value.toUpperCase())} className="form-input" />
              </Field>
            </div>
            <Field label="Área (hectares)">
              <input type="number" inputMode="decimal" value={hectares} onChange={(e) => setHectares(e.target.value)} className="form-input" />
            </Field>
          </section>

          <section className="bg-card border border-border rounded-2xl p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-bold text-foreground mb-3">
              <Lock className="w-5 h-5 text-primary" /> Segurança
            </h2>
            <button
              type="button"
              onClick={() => setShowSenha(true)}
              className="w-full h-11 rounded-xl border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Alterar senha
            </button>
          </section>

          <BackupSection />

          <button
            type="submit"
            disabled={salvar.isPending}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary-light transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Save className="w-5 h-5" /> {salvar.isPending ? "Salvando..." : "Salvar alterações"}
          </button>

          <button
            type="button"
            onClick={() => logout()}
            className="w-full h-12 rounded-xl border border-danger/30 bg-danger/5 text-danger font-bold hover:bg-danger/10 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="w-5 h-5" /> Sair da conta
          </button>
        </form>
      )}

      {showSenha && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowSenha(false)}
        >
          <form
            onSubmit={submitSenha}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card rounded-2xl p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-foreground">Alterar senha</h3>
              <button type="button" onClick={() => setShowSenha(false)} aria-label="Fechar">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <Field label="Nova senha">
              <input type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} className="form-input" required minLength={6} />
            </Field>
            <Field label="Confirmar nova senha">
              <input type="password" value={confirmaSenha} onChange={(e) => setConfirmaSenha(e.target.value)} className="form-input" required minLength={6} />
            </Field>
            <button
              type="submit"
              disabled={trocarSenha.isPending}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary-light transition-colors disabled:opacity-60"
            >
              {trocarSenha.isPending ? "Alterando..." : "Confirmar"}
            </button>
          </form>
        </div>
      )}

      <BottomNav />
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-foreground mb-1.5">{label}</span>
      {children}
    </label>
  );
}

function BackupSection() {
  const { snapshots, loading } = useSnapshots();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState<number | null>(null);

  async function handleCriar() {
    setBusy(true);
    try {
      await criarSnapshot("manual");
      toast.success("Backup criado.");
    } catch (err) {
      toast.error((err as Error).message || "Falha ao criar backup.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestaurar(id: number) {
    if (!confirm("Restaurar este backup vai sobrescrever seus dados atuais. Continuar?")) return;
    setBusy(true);
    try {
      await criarSnapshot("manual"); // segurança antes de restaurar
      await restaurarSnapshot(id);
      toast.success("Backup restaurado.");
    } catch (err) {
      toast.error((err as Error).message || "Falha ao restaurar.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExcluir(id: number) {
    try {
      await excluirSnapshot(id);
      toast.success("Backup excluído.");
    } catch (err) {
      toast.error((err as Error).message || "Falha ao excluir.");
    }
  }

  async function handleImportar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!confirm(`Importar "${file.name}"? Isso vai sobrescrever seus dados atuais (um backup automático será criado antes).`)) return;
    setBusy(true);
    try {
      await importarBackupJSON(file);
      toast.success("Backup importado.");
    } catch (err) {
      toast.error((err as Error).message || "Arquivo inválido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-foreground">
            <Database className="w-5 h-5 text-primary" /> Backup dos dados
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Cópias automáticas dos seus registros (até 10) ficam guardadas neste dispositivo. Baixe um arquivo JSON para guardar fora do navegador.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleCriar}
          disabled={busy}
          className="h-11 rounded-xl bg-primary text-primary-foreground font-bold flex items-center justify-center gap-2 disabled:opacity-60 hover:bg-primary-light transition"
        >
          <Database className="w-4 h-4" /> Backup agora
        </button>
        <button
          type="button"
          onClick={() => exportarBackupJSON()}
          disabled={busy}
          className="h-11 rounded-xl border border-border text-foreground font-semibold flex items-center justify-center gap-2 disabled:opacity-60 hover:border-primary hover:text-primary transition"
        >
          <Download className="w-4 h-4" /> Baixar JSON
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="h-11 rounded-xl border border-border text-foreground font-semibold flex items-center justify-center gap-2 disabled:opacity-60 hover:border-primary hover:text-primary transition"
        >
          <Upload className="w-4 h-4" /> Importar JSON
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportar} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-foreground">Backups locais</p>
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : snapshots.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum backup ainda — clique em "Backup agora".</p>
        ) : (
          <ul className="divide-y divide-border border border-border rounded-xl overflow-hidden">
            {snapshots.map((s) => (
              <li key={s.id} className="p-3 flex items-center gap-3 bg-background/40">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground truncate">
                    {formatarDataHora(s.criadoEm)}
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground uppercase">
                      {s.origem}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {s.resumo.animais} animais · {s.resumo.vendas} vendas · {s.resumo.custos} custos · {s.resumo.registros} registros
                  </p>
                </div>
                <button
                  type="button"
                  title="Baixar"
                  onClick={() => exportarSnapshotJSON(s.id!)}
                  className="w-9 h-9 rounded-lg bg-muted text-foreground flex items-center justify-center hover:bg-primary/10 hover:text-primary transition"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Restaurar"
                  onClick={() => handleRestaurar(s.id!)}
                  className="w-9 h-9 rounded-lg bg-muted text-foreground flex items-center justify-center hover:bg-primary/10 hover:text-primary transition"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Excluir"
                  onClick={() => setConfirmarExclusao(s.id!)}
                  className="w-9 h-9 rounded-lg bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDelete
        open={confirmarExclusao !== null}
        onOpenChange={(o) => !o && setConfirmarExclusao(null)}
        description="Este backup será excluído permanentemente. Essa ação não pode ser desfeita."
        confirmLabel="Excluir backup"
        onConfirm={() => {
          if (confirmarExclusao === null) return;
          void handleExcluir(confirmarExclusao);
          setConfirmarExclusao(null);
        }}
      />
    </section>
  );
}
