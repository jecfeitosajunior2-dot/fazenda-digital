import { FormEvent, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowDownToLine, Building2, Package, Pencil, Plus, ShoppingCart, Trash2, Truck,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import ConfirmDelete from "@/components/ConfirmDelete";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { friendlySupabaseError, isSchemaMissingError } from "@/lib/supabase-errors";

type Unidade = "kg" | "saco" | "un" | "L" | "ton" | "ml" | "dose";
type Aba = "produtos" | "fornecedores" | "compras";

const CATEGORIAS = ["Ração", "Sal mineral", "Vacina", "Vermífugo", "Antibiótico", "Carrapaticida", "Medicamentos", "Combustível", "Suplementos", "Manutenção", "Outros"];
const UNIDADES: Unidade[] = ["kg", "saco", "un", "L", "ton", "ml", "dose"];

interface Fornecedor {
  id: string;
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  observacao: string | null;
  ativo: boolean;
}

interface ProdutoInsumo {
  id: string;
  nome: string;
  categoria: string;
  unidade: Unidade;
  saldo_atual: number;
  estoque_minimo: number;
  codigo: string | null;
  observacao: string | null;
  ativo: boolean;
}

interface CompraInsumo {
  id: string;
  fornecedor_id: string | null;
  fornecedor_nome: string | null;
  data: string;
  numero_nf: string | null;
  valor_total: number;
  observacao: string | null;
  ref_custo_id: string | null;
}

interface CompraItem {
  id: string;
  compra_id: string;
  produto_id: string;
  produto_nome: string;
  quantidade: number;
  preco_unitario: number;
  preco_total: number;
  unidade: Unidade;
}

type ItemCompraForm = { produto_id: string; quantidade: string; preco_unitario: string };

const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
const formatDate = (s: string | null) =>
  s ? new Date(s + "T00:00:00").toLocaleDateString("pt-BR") : "—";

export default function Estoque() {
  const { data: fazenda } = useFazendaAtual();
  const qc = useQueryClient();
  const fazendaId = fazenda?.id ?? null;
  const [aba, setAba] = useState<Aba>("produtos");

  // ============ QUERIES ============
  const fornecedoresQuery = useQuery({
    queryKey: ["estoque-fornecedores", fazendaId],
    enabled: !!fazendaId,
    retry: (count, error) => !isSchemaMissingError(error) && count < 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fornecedores" as never)
        .select("*")
        .eq("fazenda_id", fazendaId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as unknown as Fornecedor[];
    },
  });

  const produtosQuery = useQuery({
    queryKey: ["estoque-produtos", fazendaId],
    enabled: !!fazendaId,
    retry: (count, error) => !isSchemaMissingError(error) && count < 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("produtos_insumo" as never)
        .select("*")
        .eq("fazenda_id", fazendaId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as unknown as ProdutoInsumo[];
    },
  });

  const comprasQuery = useQuery({
    queryKey: ["estoque-compras", fazendaId],
    enabled: !!fazendaId,
    retry: (count, error) => !isSchemaMissingError(error) && count < 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("compras_insumo" as never)
        .select("*")
        .eq("fazenda_id", fazendaId)
        .order("data", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as CompraInsumo[];
    },
  });

  const fornecedores = fornecedoresQuery.data ?? [];
  const produtos = produtosQuery.data ?? [];
  const compras = comprasQuery.data ?? [];

  const schemaError = [fornecedoresQuery.error, produtosQuery.error, comprasQuery.error]
    .find((e) => e && isSchemaMissingError(e));
  const moduloIndisponivel = !!schemaError;

  const { data: itensCompra = [] } = useQuery({
    queryKey: ["estoque-compra-itens", fazendaId, compras.map((c) => c.id).join(",")],
    enabled: !!fazendaId && compras.length > 0,
    queryFn: async () => {
      const ids = compras.map((c) => c.id);
      const { data, error } = await supabase
        .from("compra_insumo_itens" as never)
        .select("*")
        .in("compra_id", ids);
      if (error) throw error;
      return (data ?? []) as unknown as CompraItem[];
    },
  });

  const itensPorCompra = useMemo(() => {
    const m = new Map<string, CompraItem[]>();
    for (const it of itensCompra) {
      const lista = m.get(it.compra_id) ?? [];
      lista.push(it);
      m.set(it.compra_id, lista);
    }
    return m;
  }, [itensCompra]);

  // ============ FORNECEDOR CRUD ============
  const [fornOpen, setFornOpen] = useState(false);
  const [editForn, setEditForn] = useState<Fornecedor | null>(null);
  const [fornForm, setFornForm] = useState({
    nome: "", documento: "", telefone: "", email: "", cidade: "", observacao: "",
  });

  function abrirNovoFornecedor() {
    setEditForn(null);
    setFornForm({ nome: "", documento: "", telefone: "", email: "", cidade: "", observacao: "" });
    setFornOpen(true);
  }

  function abrirEdicaoFornecedor(f: Fornecedor) {
    setEditForn(f);
    setFornForm({
      nome: f.nome,
      documento: f.documento ?? "",
      telefone: f.telefone ?? "",
      email: f.email ?? "",
      cidade: f.cidade ?? "",
      observacao: f.observacao ?? "",
    });
    setFornOpen(true);
  }

  const salvarFornecedor = useMutation({
    mutationFn: async () => {
      if (!fazendaId) throw new Error("Sem fazenda");
      const payload = {
        fazenda_id: fazendaId,
        nome: fornForm.nome.trim(),
        documento: fornForm.documento || null,
        telefone: fornForm.telefone || null,
        email: fornForm.email || null,
        cidade: fornForm.cidade || null,
        observacao: fornForm.observacao || null,
      };
      if (editForn) {
        const { error } = await supabase.from("fornecedores" as never).update(payload as never).eq("id", editForn.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("fornecedores" as never).insert(payload as never);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["estoque-fornecedores"] });
      toast({ title: editForn ? "Fornecedor atualizado" : "Fornecedor cadastrado" });
      setFornOpen(false);
    },
    onError: (e: Error) => toast({ title: "Erro", description: friendlySupabaseError(e) }),
  });

  const [confirmarForn, setConfirmarForn] = useState<{ id: string; nome: string } | null>(null);
  const desativarFornecedor = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fornecedores" as never).update({ ativo: false } as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["estoque-fornecedores"] });
      toast({ title: "Fornecedor removido" });
      setConfirmarForn(null);
    },
    onError: (e: Error) => toast({ title: "Erro", description: friendlySupabaseError(e) }),
  });

  // ============ PRODUTO CRUD ============
  const [prodOpen, setProdOpen] = useState(false);
  const [editProd, setEditProd] = useState<ProdutoInsumo | null>(null);
  const [prodForm, setProdForm] = useState({
    nome: "", categoria: "Ração", unidade: "kg" as Unidade,
    estoque_minimo: "0", codigo: "", observacao: "",
  });

  function abrirNovoProduto() {
    setEditProd(null);
    setProdForm({ nome: "", categoria: "Ração", unidade: "kg", estoque_minimo: "0", codigo: "", observacao: "" });
    setProdOpen(true);
  }

  function abrirEdicaoProduto(p: ProdutoInsumo) {
    setEditProd(p);
    setProdForm({
      nome: p.nome,
      categoria: p.categoria,
      unidade: p.unidade,
      estoque_minimo: String(p.estoque_minimo),
      codigo: p.codigo ?? "",
      observacao: p.observacao ?? "",
    });
    setProdOpen(true);
  }

  const salvarProduto = useMutation({
    mutationFn: async () => {
      if (!fazendaId) throw new Error("Sem fazenda");
      const payload = {
        fazenda_id: fazendaId,
        nome: prodForm.nome.trim(),
        categoria: prodForm.categoria,
        unidade: prodForm.unidade,
        estoque_minimo: Number(prodForm.estoque_minimo || 0),
        codigo: prodForm.codigo || null,
        observacao: prodForm.observacao || null,
      };
      if (editProd) {
        const { error } = await supabase.from("produtos_insumo" as never).update(payload as never).eq("id", editProd.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("produtos_insumo" as never).insert({ ...payload, saldo_atual: 0 } as never);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["estoque-produtos"] });
      toast({ title: editProd ? "Produto atualizado" : "Produto cadastrado" });
      setProdOpen(false);
    },
    onError: (e: Error) => toast({ title: "Erro", description: friendlySupabaseError(e) }),
  });

  const [confirmarProd, setConfirmarProd] = useState<{ id: string; nome: string } | null>(null);
  const desativarProduto = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("produtos_insumo" as never).update({ ativo: false } as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["estoque-produtos"] });
      toast({ title: "Produto removido" });
      setConfirmarProd(null);
    },
    onError: (e: Error) => toast({ title: "Erro", description: friendlySupabaseError(e) }),
  });

  // ============ COMPRA ============
  const [compraOpen, setCompraOpen] = useState(false);
  const [compraForm, setCompraForm] = useState({
    fornecedor_id: "",
    data: new Date().toISOString().slice(0, 10),
    numero_nf: "",
    observacao: "",
  });
  const [compraItens, setCompraItens] = useState<ItemCompraForm[]>([
    { produto_id: "", quantidade: "", preco_unitario: "" },
  ]);

  function abrirNovaCompra(produtoId?: string) {
    setCompraForm({
      fornecedor_id: fornecedores[0]?.id ?? "",
      data: new Date().toISOString().slice(0, 10),
      numero_nf: "",
      observacao: "",
    });
    setCompraItens([{ produto_id: produtoId ?? produtos[0]?.id ?? "", quantidade: "", preco_unitario: "" }]);
    setCompraOpen(true);
  }

  function atualizarItemCompra(idx: number, patch: Partial<ItemCompraForm>) {
    setCompraItens((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  const previaCompra = useMemo(() => {
    const linhas = compraItens.map((it) => {
      const prod = produtos.find((p) => p.id === it.produto_id);
      const qtd = Number(it.quantidade || 0);
      const preco = Number(it.preco_unitario || 0);
      return { prod, qtd, preco, total: qtd * preco };
    });
    const total = linhas.reduce((s, l) => s + l.total, 0);
    const valido = linhas.some((l) => l.prod && l.qtd > 0);
    return { linhas, total, valido };
  }, [compraItens, produtos]);

  const registrarCompra = useMutation({
    mutationFn: async () => {
      if (!compraForm.fornecedor_id) throw new Error("Selecione o fornecedor");
      const itensValidos = compraItens
        .filter((it) => it.produto_id && Number(it.quantidade) > 0)
        .map((it) => ({
          produto_id: it.produto_id,
          quantidade: Number(it.quantidade),
          preco_unitario: Number(it.preco_unitario || 0),
        }));
      if (itensValidos.length === 0) throw new Error("Adicione ao menos um item");

      const { error } = await supabase.rpc("registrar_compra_insumo" as never, {
        p_fornecedor_id: compraForm.fornecedor_id,
        p_data: compraForm.data,
        p_numero_nf: compraForm.numero_nf || null,
        p_observacao: compraForm.observacao || null,
        p_itens: itensValidos,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["estoque-compras"] });
      qc.invalidateQueries({ queryKey: ["estoque-compra-itens"] });
      qc.invalidateQueries({ queryKey: ["estoque-produtos"] });
      toast({
        title: "Compra registrada",
        description: "Estoque atualizado e custo lançado no financeiro",
      });
      setCompraOpen(false);
    },
    onError: (e: Error) => toast({ title: "Erro", description: friendlySupabaseError(e) }),
  });

  const totalCompras = useMemo(
    () => compras.reduce((s, c) => s + Number(c.valor_total ?? 0), 0),
    [compras],
  );

  // ============ RENDER ============
  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground">
          <p className="text-sm opacity-80 font-medium">Financeiro · Fase 1</p>
          <h1 className="text-3xl font-extrabold leading-tight">Estoque</h1>
          <p className="text-sm opacity-85 mt-1">
            {fornecedores.length} fornecedor{fornecedores.length === 1 ? "" : "es"} ·{" "}
            {produtos.length} produto{produtos.length === 1 ? "" : "s"} ·{" "}
            {compras.length} compra{compras.length === 1 ? "" : "s"}
          </p>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 mt-4 space-y-3">
        {moduloIndisponivel && (
          <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200/80 px-4 py-3 text-sm text-amber-950 flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Módulo Estoque não ativado no banco</p>
              <p className="mt-1 text-amber-900/90">
                As tabelas <code className="text-xs bg-amber-100 px-1 rounded">produtos_insumo</code>,{" "}
                <code className="text-xs bg-amber-100 px-1 rounded">fornecedores</code> e{" "}
                <code className="text-xs bg-amber-100 px-1 rounded">compras_insumo</code> ainda não existem no Supabase de produção.
                No Lovable, vá em <strong>Database → SQL</strong> e execute os arquivos de migration em{" "}
                <code className="text-xs bg-amber-100 px-1 rounded">supabase/migrations/20260528200000_*</code> e{" "}
                <code className="text-xs bg-amber-100 px-1 rounded">20260528210000_*</code>.
              </p>
            </div>
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-1 flex gap-1">
          {([
            { id: "produtos" as Aba, icon: Package, label: "Produtos" },
            { id: "fornecedores" as Aba, icon: Truck, label: "Fornecedores" },
            { id: "compras" as Aba, icon: ShoppingCart, label: "Compras" },
          ]).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => setAba(id)}
              className={`flex-1 h-11 rounded-lg font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 ${
                aba === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted/40"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ============ ABA PRODUTOS ============ */}
      {aba === "produtos" && (
        <section className="max-w-4xl mx-auto px-4 sm:px-8 mt-4 space-y-3">
          <button
            onClick={abrirNovoProduto}
            disabled={moduloIndisponivel}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold flex items-center justify-center gap-2 hover:bg-primary-light transition disabled:opacity-40"
          >
            <Plus className="w-5 h-5" /> Cadastrar produto
          </button>
          <p className="text-xs text-muted-foreground px-1">
            Cadastre ração, sal mineral, vacinas e medicamentos. O saldo entra ao registrar uma compra na aba Compras.
          </p>

          {produtos.length === 0 ? (
            <EmptyState
              icon={<Package className="w-10 h-10" />}
              title="Nenhum produto cadastrado"
              message="Cadastre insumos gerais e sanitários (vacinas, vermífugos) — depois lance compras."
            />
          ) : produtos.map((p) => {
            const baixo = p.saldo_atual > 0 && p.estoque_minimo > 0 && p.saldo_atual <= p.estoque_minimo;
            const zerado = p.saldo_atual <= 0;
            return (
              <article key={p.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Package className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-foreground">{p.nome}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">{p.categoria}</span>
                      {baixo && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Estoque baixo
                        </span>
                      )}
                      {zerado && (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">Sem estoque</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <div className="rounded-lg bg-muted/40 px-2.5 py-1.5">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Saldo</p>
                        <p className="text-sm font-extrabold text-foreground">{Number(p.saldo_atual ?? 0).toFixed(1)} {p.unidade}</p>
                      </div>
                      <div className="rounded-lg bg-muted/40 px-2.5 py-1.5">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Mínimo</p>
                        <p className="text-sm font-extrabold text-foreground">{Number(p.estoque_minimo ?? 0).toFixed(1)} {p.unidade}</p>
                      </div>
                    </div>
                    {p.codigo && <p className="text-xs text-muted-foreground mt-2"><strong>Código:</strong> {p.codigo}</p>}
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => { setAba("compras"); abrirNovaCompra(p.id); }}
                    className="flex-1 h-10 rounded-lg bg-gold/15 text-gold font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-gold/25"
                  >
                    <ArrowDownToLine className="w-4 h-4" /> Comprar
                  </button>
                  <button onClick={() => abrirEdicaoProduto(p)} className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20" aria-label="Editar">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={() => setConfirmarProd({ id: p.id, nome: p.nome })} className="w-10 h-10 rounded-lg bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20" aria-label="Remover">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* ============ ABA FORNECEDORES ============ */}
      {aba === "fornecedores" && (
        <section className="max-w-4xl mx-auto px-4 sm:px-8 mt-4 space-y-3">
          <button
            onClick={abrirNovoFornecedor}
            disabled={moduloIndisponivel}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold flex items-center justify-center gap-2 hover:bg-primary-light transition disabled:opacity-40"
          >
            <Plus className="w-5 h-5" /> Cadastrar fornecedor
          </button>

          {fornecedores.length === 0 ? (
            <EmptyState
              icon={<Truck className="w-10 h-10" />}
              title="Nenhum fornecedor cadastrado"
              message="Cadastre cooperativas, casas agropecuárias e outros fornecedores da fazenda."
            />
          ) : fornecedores.map((f) => (
            <article key={f.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-extrabold text-foreground">{f.nome}</h3>
                <div className="mt-1 text-xs text-muted-foreground space-y-0.5">
                  {f.documento && <p><strong>Doc:</strong> {f.documento}</p>}
                  {f.telefone && <p><strong>Tel:</strong> {f.telefone}</p>}
                  {f.cidade && <p><strong>Cidade:</strong> {f.cidade}</p>}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => abrirEdicaoFornecedor(f)} className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20" aria-label="Editar">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => setConfirmarForn({ id: f.id, nome: f.nome })} className="w-10 h-10 rounded-lg bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20" aria-label="Remover">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* ============ ABA COMPRAS ============ */}
      {aba === "compras" && (
        <section className="max-w-4xl mx-auto px-4 sm:px-8 mt-4 space-y-3">
          <button
            onClick={abrirNovaCompra}
            disabled={moduloIndisponivel || fornecedores.length === 0 || produtos.length === 0}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold flex items-center justify-center gap-2 hover:bg-primary-light transition disabled:opacity-40"
          >
            <Plus className="w-5 h-5" />
            {fornecedores.length === 0
              ? "Cadastre um fornecedor primeiro"
              : produtos.length === 0
                ? "Cadastre um produto primeiro"
                : "Nova compra"}
          </button>

          {compras.length > 0 && (
            <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
              <p className="text-xs text-muted-foreground font-semibold uppercase">Total em compras</p>
              <p className="text-2xl font-extrabold text-danger mt-1">{moeda(totalCompras)}</p>
            </article>
          )}

          {compras.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="w-10 h-10" />}
              title="Nenhuma compra registrada"
              message="Lance compras de insumos — o estoque e o custo financeiro são gerados automaticamente."
            />
          ) : compras.map((c) => {
            const itens = itensPorCompra.get(c.id) ?? [];
            return (
              <article key={c.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-foreground">{c.fornecedor_nome ?? "Fornecedor"}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {formatDate(c.data)}
                      {c.numero_nf && <> · NF {c.numero_nf}</>}
                    </p>
                  </div>
                  <p className="text-lg font-extrabold text-danger shrink-0">{moeda(c.valor_total)}</p>
                </div>
                {itens.length > 0 && (
                  <div className="mt-3 rounded-xl border border-border/70 bg-muted/20 p-2 space-y-1">
                    {itens.map((it) => (
                      <div key={it.id} className="text-xs text-muted-foreground flex justify-between gap-2 px-1">
                        <span>{it.produto_nome} — {it.quantidade} {it.unidade}</span>
                        <span className="font-bold text-foreground">{moeda(it.preco_total)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {c.ref_custo_id && (
                  <p className="text-[10px] text-success font-bold mt-2">Custo financeiro lançado automaticamente</p>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* ============ DIALOG: FORNECEDOR ============ */}
      <Dialog open={fornOpen} onOpenChange={setFornOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editForn ? "Editar fornecedor" : "Cadastrar fornecedor"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); salvarFornecedor.mutate(); }} className="space-y-3">
            <input className="form-input" placeholder="Nome / Razão social *" required value={fornForm.nome} onChange={(e) => setFornForm({ ...fornForm, nome: e.target.value })} />
            <input className="form-input" placeholder="CPF / CNPJ" value={fornForm.documento} onChange={(e) => setFornForm({ ...fornForm, documento: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input className="form-input" placeholder="Telefone" value={fornForm.telefone} onChange={(e) => setFornForm({ ...fornForm, telefone: e.target.value })} />
              <input className="form-input" placeholder="Cidade" value={fornForm.cidade} onChange={(e) => setFornForm({ ...fornForm, cidade: e.target.value })} />
            </div>
            <input className="form-input" placeholder="E-mail" type="email" value={fornForm.email} onChange={(e) => setFornForm({ ...fornForm, email: e.target.value })} />
            <textarea className="form-input h-16 py-2" placeholder="Observações" value={fornForm.observacao} onChange={(e) => setFornForm({ ...fornForm, observacao: e.target.value })} />
            <button type="submit" disabled={salvarFornecedor.isPending} className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-extrabold disabled:opacity-50">
              {salvarFornecedor.isPending ? "Salvando..." : editForn ? "Salvar" : "Cadastrar"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ============ DIALOG: PRODUTO ============ */}
      <Dialog open={prodOpen} onOpenChange={setProdOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editProd ? "Editar produto" : "Cadastrar produto"}</DialogTitle>
            <p className="text-xs text-muted-foreground">Saldo inicial zero — entra via compra.</p>
          </DialogHeader>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); salvarProduto.mutate(); }} className="space-y-3">
            <input className="form-input" placeholder="Nome do produto *" required value={prodForm.nome} onChange={(e) => setProdForm({ ...prodForm, nome: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="form-input" value={prodForm.categoria} onChange={(e) => setProdForm({ ...prodForm, categoria: e.target.value })}>
                {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className="form-input" value={prodForm.unidade} onChange={(e) => setProdForm({ ...prodForm, unidade: e.target.value as Unidade })}>
                {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Estoque mínimo</span>
                <input className="form-input mt-1" type="number" step="0.01" min="0" value={prodForm.estoque_minimo} onChange={(e) => setProdForm({ ...prodForm, estoque_minimo: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Código interno</span>
                <input className="form-input mt-1" value={prodForm.codigo} onChange={(e) => setProdForm({ ...prodForm, codigo: e.target.value })} />
              </label>
            </div>
            <textarea className="form-input h-16 py-2" placeholder="Observações" value={prodForm.observacao} onChange={(e) => setProdForm({ ...prodForm, observacao: e.target.value })} />
            <button type="submit" disabled={salvarProduto.isPending} className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-extrabold disabled:opacity-50">
              {salvarProduto.isPending ? "Salvando..." : editProd ? "Salvar" : "Cadastrar"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ============ DIALOG: COMPRA ============ */}
      <Dialog open={compraOpen} onOpenChange={setCompraOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova compra</DialogTitle>
            <p className="text-xs text-muted-foreground">Atualiza estoque e lança custo no financeiro automaticamente.</p>
          </DialogHeader>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); registrarCompra.mutate(); }} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">Fornecedor *</span>
              <select className="form-input mt-1" required value={compraForm.fornecedor_id} onChange={(e) => setCompraForm({ ...compraForm, fornecedor_id: e.target.value })}>
                <option value="">Selecione</option>
                {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Data *</span>
                <input className="form-input mt-1" type="date" required value={compraForm.data} onChange={(e) => setCompraForm({ ...compraForm, data: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Nº NF</span>
                <input className="form-input mt-1" value={compraForm.numero_nf} onChange={(e) => setCompraForm({ ...compraForm, numero_nf: e.target.value })} />
              </label>
            </div>

            <div className="rounded-xl border-2 border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase font-extrabold text-primary">Itens da compra</p>
                <button
                  type="button"
                  onClick={() => setCompraItens((prev) => [...prev, { produto_id: produtos[0]?.id ?? "", quantidade: "", preco_unitario: "" }])}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-primary text-primary-foreground text-xs font-extrabold"
                >
                  <Plus className="w-3 h-3" /> Item
                </button>
              </div>
              {compraItens.map((it, idx) => (
                <div key={idx} className="rounded-lg bg-card border border-border p-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-muted-foreground">Item #{idx + 1}</span>
                    {compraItens.length > 1 && (
                      <button type="button" onClick={() => setCompraItens((prev) => prev.filter((_, i) => i !== idx))} className="text-red-600 w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-red-50">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select className="form-input" required value={it.produto_id} onChange={(e) => atualizarItemCompra(idx, { produto_id: e.target.value })}>
                    <option value="">Produto</option>
                    {produtos.map((p) => (
                      <option key={p.id} value={p.id}>{p.nome} ({p.unidade}) — saldo {Number(p.saldo_atual ?? 0).toFixed(1)}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="form-input" type="number" step="0.01" min="0.01" required placeholder="Quantidade" value={it.quantidade} onChange={(e) => atualizarItemCompra(idx, { quantidade: e.target.value })} />
                    <input className="form-input" type="number" step="0.01" min="0" placeholder="Preço unit. (R$)" value={it.preco_unitario} onChange={(e) => atualizarItemCompra(idx, { preco_unitario: e.target.value })} />
                  </div>
                </div>
              ))}
            </div>

            {previaCompra.total > 0 && (
              <div className="rounded-lg bg-gold/10 border border-gold/30 px-3 py-2">
                <span className="text-xs font-bold text-gold/80">Total da compra: </span>
                <strong className="text-lg">{moeda(previaCompra.total)}</strong>
              </div>
            )}

            <textarea className="form-input h-16 py-2" placeholder="Observações" value={compraForm.observacao} onChange={(e) => setCompraForm({ ...compraForm, observacao: e.target.value })} />
            <button
              type="submit"
              disabled={registrarCompra.isPending || !previaCompra.valido || !compraForm.fornecedor_id}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-extrabold disabled:opacity-50"
            >
              {registrarCompra.isPending ? "Salvando..." : "Registrar compra e lançar custo"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!confirmarForn}
        onOpenChange={(o) => !o && setConfirmarForn(null)}
        description={confirmarForn ? <>O fornecedor <strong>{confirmarForn.nome}</strong> será removido.</> : null}
        confirmLabel="Remover fornecedor"
        onConfirm={() => confirmarForn && desativarFornecedor.mutate(confirmarForn.id)}
      />
      <ConfirmDelete
        open={!!confirmarProd}
        onOpenChange={(o) => !o && setConfirmarProd(null)}
        description={confirmarProd ? <>O produto <strong>{confirmarProd.nome}</strong> será removido do catálogo.</> : null}
        confirmLabel="Remover produto"
        onConfirm={() => confirmarProd && desativarProduto.mutate(confirmarProd.id)}
      />

      <BottomNav />
    </main>
  );
}
