import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, CalendarDays, ChevronRight, Filter, Layers, List, Map as MapIcon, Plus, Search,
  Syringe, TrendingUp, Users, Warehouse,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import AplicacaoCard from "@/components/sanitario/AplicacaoCard";
import AplicacaoManejoDialog from "@/components/sanitario/AplicacaoManejoDialog";
import BrincoPickerDialog from "@/components/sanitario/BrincoPickerDialog";
import CalendarioSanitario from "@/components/sanitario/CalendarioSanitario";
import MapaSanitario from "@/components/sanitario/MapaSanitario";
import { EmptyState } from "@/components/States";
import ConfirmDelete from "@/components/ConfirmDelete";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { moedaSanitario } from "@/lib/sanitario-utils";

type Unidade = "ml" | "dose";
const CATEGORIAS = ["Vacina", "Vermífugo", "Antibiótico", "Carrapaticida", "Suplemento", "Outro"];
const STATUS_OPCOES = ["Aplicado", "Agendado", "Em carência", "Concluído"];

interface Produto {
  id: string;
  nome: string;
  categoria: string;
  unidade: Unidade;
  volume_embalagem: number;
  preco_embalagem: number;
  saldo_atual: number;
  custo_unitario: number;
  lote_fabricante: string | null;
  data_compra: string | null;
  validade: string | null;
  fornecedor: string | null;
  ativo: boolean;
}

interface AnimalLite { id: string; brinco: string; categoria: string | null; lote_id: string | null }
interface Aplicacao {
  id: string;
  produto_id: string | null;
  produto_nome: string;
  categoria: string | null;
  data: string;
  dose_por_animal: number;
  unidade: Unidade;
  qtd_animais: number;
  total_consumido: number;
  custo_total: number;
  custo_por_animal: number;
  carencia_dias: number;
  proxima_aplicacao: string | null;
  status: string;
  brincos_resumo: string | null;
  animais_ids: string[];
  observacao: string | null;
}

const moeda = moedaSanitario;
const normalizarProduto = (valor: string | null | undefined) => (valor ?? "").trim().toLowerCase();
const chaveProduto = (nome: string, categoria: string | null | undefined, unidade: Unidade) =>
  `${normalizarProduto(nome)}|${normalizarProduto(categoria)}|${unidade}`;
const chaveDeProduto = (p: Produto) => chaveProduto(p.nome, p.categoria, p.unidade);
const chaveDeAplicacao = (a: Aplicacao) => chaveProduto(a.produto_nome, a.categoria, a.unidade);

export default function Sanitario() {
  const { data: fazenda } = useFazendaAtual();
  const qc = useQueryClient();
  const fazendaId = fazenda?.id ?? null;

  // ============ QUERIES ============
  const { data: produtos = [] } = useQuery({
    queryKey: ["sanitario-produtos", fazendaId],
    enabled: !!fazendaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("produtos_sanitarios" as never)
        .select("*")
        .eq("fazenda_id", fazendaId)
        .eq("ativo", true)
        .order("data_compra", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Produto[];
    },
  });

  const { data: aplicacoes = [] } = useQuery({
    queryKey: ["sanitario-aplicacoes", fazendaId],
    enabled: !!fazendaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("aplicacoes_sanitarias" as never)
        .select("*")
        .eq("fazenda_id", fazendaId)
        .order("data", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Aplicacao[];
    },
  });

  const { data: animais = [] } = useQuery({
    queryKey: ["sanitario-animais", fazendaId],
    enabled: !!fazendaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("animais")
        .select("id, brinco, categoria, lote_id")
        .eq("fazenda_id", fazendaId!)
        .eq("status", "ativo")
        .order("brinco");
      if (error) throw error;
      return (data ?? []) as AnimalLite[];
    },
  });

  const mapaAnimais = useMemo(() => {
    const m = new Map<string, AnimalLite>();
    for (const a of animais) m.set(a.id, a);
    return m;
  }, [animais]);

  const resumoProdutoPorChave = useMemo(() => {
    const m = new Map<string, { saldo: number; custoUnitario: number; compras: number }>();
    for (const p of produtos) {
      const chave = chaveDeProduto(p);
      const atual = m.get(chave) ?? { saldo: 0, custoUnitario: 0, compras: 0 };
      const saldo = Number(p.saldo_atual ?? 0);
      const saldoAnterior = atual.saldo;
      const saldoTotal = saldoAnterior + saldo;
      const custoUnitario = saldoTotal > 0
        ? ((saldoAnterior * atual.custoUnitario) + (saldo * Number(p.custo_unitario ?? 0))) / saldoTotal
        : Number(p.custo_unitario ?? atual.custoUnitario ?? 0);
      m.set(chave, { saldo: saldoTotal, custoUnitario, compras: atual.compras + 1 });
    }
    return m;
  }, [produtos]);

  const opcoesProdutos = useMemo(() => {
    const vistos = new Set<string>();
    return produtos.filter((p) => {
      const chave = chaveDeProduto(p);
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
  }, [produtos]);

  // ============ APLICAÇÃO (manejo: vários produtos no mesmo dia) ============
  type ItemApl = { produto_id: string; dose: string; carencia: string; proxima: string };
  const [aplOpen, setAplOpen] = useState(false);
  const [editandoAplId, setEditandoAplId] = useState<string | null>(null);
  const [aplForm, setAplForm] = useState({
    data: new Date().toISOString().slice(0, 10),
    status: "Aplicado", observacao: "",
  });
  const [aplItens, setAplItens] = useState<ItemApl[]>([{ produto_id: "", dose: "", carencia: "", proxima: "" }]);
  const [aplBrincos, setAplBrincos] = useState<string[]>([]);

  function atualizarItem(idx: number, patch: Partial<ItemApl>) {
    setAplItens((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }
  function adicionarItem() {
    setAplItens((prev) => [...prev, { produto_id: "", dose: "", carencia: "", proxima: "" }]);
  }
  function removerItem(idx: number) {
    setAplItens((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  const aplicacaoOriginalEditando = useMemo(() => (
    editandoAplId ? (aplicacoes as Aplicacao[]).find((a) => a.id === editandoAplId) ?? null : null
  ), [editandoAplId, aplicacoes]);

  const previaItens = useMemo(() => {
    const qtd = aplBrincos.length;
    // Em modo edição: o saldo atual já tem o consumo da aplicação descontado.
    // Para validar cobertura corretamente, somamos de volta o total_consumido
    // da aplicação original (por produto) — pois ao salvar fazemos revert antes.
    const bonusPorProduto = new Map<string, number>();
    if (aplicacaoOriginalEditando?.produto_id) {
      const chaveOriginal = chaveDeAplicacao(aplicacaoOriginalEditando);
      bonusPorProduto.set(chaveOriginal, Number(aplicacaoOriginalEditando.total_consumido ?? 0));
    }
    const linhas = aplItens.map((it) => {
      const prod = produtos.find((p) => p.id === it.produto_id) ?? null;
      const dose = Number(it.dose || 0);
      const resumo = prod ? resumoProdutoPorChave.get(chaveDeProduto(prod)) : null;
      const bonus = prod ? (bonusPorProduto.get(chaveDeProduto(prod)) ?? 0) : 0;
      const saldoEfetivo = (resumo?.saldo ?? prod?.saldo_atual ?? 0) + bonus;
      const custoUnitarioEfetivo = resumo?.custoUnitario ?? prod?.custo_unitario ?? 0;
      if (!prod || !dose || qtd === 0)
        return { prod, dose, total: 0, custoTotal: 0, custoCabeca: 0, cobertura: true, saldoApos: saldoEfetivo };
      const total = dose * qtd;
      const custoTotal = total * custoUnitarioEfetivo;
      return {
        prod, dose, total, custoTotal,
        custoCabeca: dose * custoUnitarioEfetivo,
        cobertura: saldoEfetivo >= total,
        saldoApos: saldoEfetivo - total,
      };
    });
    const custoTotalManejo = linhas.reduce((s, l) => s + l.custoTotal, 0);
    const custoCabecaManejo = qtd > 0 ? custoTotalManejo / qtd : 0;
    const tudoCoberto = linhas.every((l) => l.cobertura);
    return { linhas, custoTotalManejo, custoCabecaManejo, tudoCoberto };
  }, [aplItens, aplBrincos, produtos, resumoProdutoPorChave, aplicacaoOriginalEditando]);

  function abrirNovaAplicacao() {
    setEditandoAplId(null);
    setAplForm({
      data: new Date().toISOString().slice(0, 10),
      status: "Aplicado", observacao: "",
    });
    setAplItens([{ produto_id: "", dose: "", carencia: "", proxima: "" }]);
    setAplBrincos([]);
    setAplOpen(true);
  }

  function abrirEdicaoAplicacao(a: Aplicacao) {
    setEditandoAplId(a.id);
    setAplForm({
      data: a.data,
      status: a.status || "Aplicado",
      observacao: a.observacao ?? "",
    });
    setAplItens([{
      produto_id: a.produto_id ?? "",
      dose: String(a.dose_por_animal ?? ""),
      carencia: String(a.carencia_dias ?? ""),
      proxima: a.proxima_aplicacao ?? "",
    }]);
    setAplBrincos(a.animais_ids ?? []);
    setAplOpen(true);
  }

  const salvarAplicacao = useMutation({
    mutationFn: async () => {
      if (aplBrincos.length === 0) throw new Error("Selecione ao menos um animal");
      const itensValidos = aplItens.filter((it) => it.produto_id && Number(it.dose) > 0);
      if (itensValidos.length === 0) throw new Error("Adicione ao menos um produto com dose");

      // Em modo edição: reverte primeiro (devolve estoque, apaga custo/movimentações/aplicação)
      // para que a verificação de saldo abaixo já considere o estoque restituído.
      if (editandoAplId) {
        const { error: errRev } = await supabase.rpc("reverter_aplicacao_sanitaria" as never, {
          p_aplicacao_id: editandoAplId,
        } as never);
        if (errRev) throw errRev;
        // Atualiza saldos locais para validar cobertura corretamente.
        await qc.invalidateQueries({ queryKey: ["sanitario-produtos"] });
        await qc.refetchQueries({ queryKey: ["sanitario-produtos"] });
      } else {
        const semCobertura = previaItens.linhas.find((l) => l.prod && !l.cobertura);
        if (semCobertura) throw new Error(`Saldo insuficiente para ${semCobertura.prod?.nome}`);
      }

      // Um RPC por produto — mesmos animais, mesma data, mesmo manejo
      for (const it of itensValidos) {
        const { error } = await supabase.rpc("registrar_aplicacao_sanitaria" as never, {
          p_produto_id: it.produto_id,
          p_dose_por_animal: Number(it.dose),
          p_animais_ids: aplBrincos,
          p_data: aplForm.data,
          p_carencia_dias: Number(it.carencia || 0),
          p_proxima_aplicacao: it.proxima || null,
          p_status: aplForm.status,
          p_observacao: aplForm.observacao || null,
        } as never);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sanitario-aplicacoes"] });
      qc.invalidateQueries({ queryKey: ["sanitario-produtos"] });
      toast({
        title: editandoAplId ? "Aplicação atualizada" : "Manejo registrado",
        description: "Estoque e custos recalculados",
      });
      setEditandoAplId(null);
      setAplOpen(false);
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message }),
  });

  // ============ PICKER de brincos ============
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerBusca, setPickerBusca] = useState("");
  const [pickerSet, setPickerSet] = useState<Set<string>>(new Set());

  const animaisFiltrados = useMemo(() => {
    const t = pickerBusca.trim().toLowerCase();
    const base = !t
      ? animais
      : animais.filter((a) =>
          a.brinco.toLowerCase().includes(t) || (a.categoria ?? "").toLowerCase().includes(t),
        );
    // Ordena numericamente quando o brinco é número; senão, alfabético natural.
    return [...base].sort((a, b) =>
      a.brinco.localeCompare(b.brinco, "pt-BR", { numeric: true, sensitivity: "base" }),
    );
  }, [animais, pickerBusca]);

  function abrirPicker() {
    setPickerSet(new Set(aplBrincos));
    setPickerBusca("");
    setPickerOpen(true);
  }
  function confirmarPicker() {
    setAplBrincos(Array.from(pickerSet));
    setPickerOpen(false);
  }

  // ============ LISTAGEM: filtros, visão e agrupamento ============
  type VisaoSanitario = "lista" | "mapa" | "calendario";
  const [visao, setVisao] = useState<VisaoSanitario>("lista");
  const [busca, setBusca] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState<string>("");

  const brincosPorAplicacao = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of aplicacoes) {
      const lista = (a.animais_ids ?? [])
        .map((id) => mapaAnimais.get(id)?.brinco)
        .filter((b): b is string => !!b);
      if (lista.length === 0 && a.brincos_resumo) {
        m.set(a.id, a.brincos_resumo.split(",").map((s) => s.trim()).filter(Boolean));
      } else {
        m.set(a.id, lista);
      }
    }
    return m;
  }, [aplicacoes, mapaAnimais]);

  const brincosPorAnimal = useMemo(
    () => new Map(animais.map((a) => [a.id, a.brinco])),
    [animais],
  );

  const stats = useMemo(() => {
    const mesAtual = new Date().toISOString().slice(0, 7);
    const doMes = aplicacoes.filter((a) => a.data?.startsWith(mesAtual));
    const animaisUnicos = new Set(aplicacoes.flatMap((a) => a.animais_ids ?? []));
    return {
      totalCusto: aplicacoes.reduce((s, a) => s + Number(a.custo_total ?? 0), 0),
      totalAplicacoes: aplicacoes.length,
      animaisAtendidos: animaisUnicos.size,
      custoMes: doMes.reduce((s, a) => s + Number(a.custo_total ?? 0), 0),
      aplicacoesMes: doMes.length,
    };
  }, [aplicacoes]);

  const aplicacoesFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return aplicacoes.filter((a) => {
      if (filtroCategoria && a.categoria !== filtroCategoria) return false;
      if (!t) return true;
      const brincos = brincosPorAplicacao.get(a.id)?.join(" ") ?? "";
      return (
        a.produto_nome.toLowerCase().includes(t)
        || (a.categoria ?? "").toLowerCase().includes(t)
        || brincos.toLowerCase().includes(t)
        || (a.data ?? "").includes(t)
      );
    });
  }, [aplicacoes, busca, filtroCategoria, brincosPorAplicacao]);

  const aplicacoesPorMes = useMemo(() => {
    const grupos = new Map<string, Aplicacao[]>();
    for (const a of aplicacoesFiltradas) {
      if (!a.data) continue;
      const d = new Date(a.data + "T00:00:00");
      const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const lista = grupos.get(chave) ?? [];
      lista.push(a);
      grupos.set(chave, lista);
    }
    return Array.from(grupos.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([chave, lista]) => {
        const [ano, mes] = chave.split("-");
        const titulo = new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-BR", {
          month: "long",
          year: "numeric",
        });
        const custoMes = lista.reduce((s, a) => s + Number(a.custo_total ?? 0), 0);
        return { chave, titulo, lista, custoMes };
      });
  }, [aplicacoesFiltradas]);

  const categoriasAtivas = useMemo(() => {
    const s = new Set<string>();
    for (const a of aplicacoes) if (a.categoria) s.add(a.categoria);
    return Array.from(s).sort();
  }, [aplicacoes]);

  // ============ EXCLUSÕES ============
  const [confirmarApl, setConfirmarApl] = useState<{ id: string; nome: string } | null>(null);

  const deletarAplicacao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("aplicacoes_sanitarias" as never).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sanitario-aplicacoes"] });
      toast({ title: "Registro excluído" });
      setConfirmarApl(null);
    },
  });



  // ============ RENDER ============
  return (
    <main className="min-h-screen bg-background pb-28">
      {/* Header premium */}
      <header className="relative overflow-hidden" style={{ background: "var(--gradient-primary)" }}>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(201,162,39,0.18),transparent_55%)]" />
        <div className="relative px-6 pt-9 pb-8 sm:px-10 max-w-4xl mx-auto">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-14 h-14 rounded-2xl bg-white/12 backdrop-blur-sm text-gold flex items-center justify-center shrink-0 ring-1 ring-white/20">
                <Syringe className="w-7 h-7" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 text-primary-foreground">
                <p className="text-xs uppercase tracking-[0.2em] font-bold opacity-75">Manejo sanitário</p>
                <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight">Sanitário</h1>
              </div>
            </div>
            <button
              onClick={abrirNovaAplicacao}
              disabled={produtos.length === 0}
              className="shrink-0 h-11 px-4 rounded-xl bg-gold text-primary font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-black/10 hover:brightness-105 active:scale-[0.98] transition disabled:opacity-40"
            >
              <Plus className="w-5 h-5" />
              <span className="hidden sm:inline">Nova aplicação</span>
            </button>
          </div>

          {/* KPI strip */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            {[
              { label: "Aplicações", value: String(stats.totalAplicacoes), sub: `${stats.aplicacoesMes} este mês`, icon: Syringe },
              { label: "Investimento", value: moeda(stats.totalCusto), sub: moeda(stats.custoMes) + " no mês", icon: TrendingUp, small: true },
              { label: "Animais", value: String(stats.animaisAtendidos), sub: "atendidos no total", icon: Users },
              { label: "Produtos", value: String(opcoesProdutos.length), sub: "disponíveis", icon: Layers },
            ].map(({ label, value, sub, icon: KpiIcon, small }) => (
              <div
                key={label}
                className="rounded-xl bg-white/10 backdrop-blur-sm ring-1 ring-white/15 px-3 py-2.5 sm:py-3"
              >
                <KpiIcon className="w-3.5 h-3.5 text-gold/90 mb-1" />
                <p className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-primary-foreground/60">{label}</p>
                <p className={`font-extrabold text-primary-foreground tabular-nums leading-tight ${small ? "text-sm sm:text-base" : "text-lg sm:text-xl"}`}>
                  {value}
                </p>
                <p className="text-[10px] text-primary-foreground/55 mt-0.5 truncate">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        {/* Link estoque — compacto */}
        <Link
          to="/estoque"
          className="flex items-center gap-3 rounded-2xl bg-card ring-1 ring-border/80 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition p-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center shrink-0">
            <Warehouse className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground">Produtos e compras</p>
            <p className="text-xs text-muted-foreground">Gerencie estoque antes de aplicar no rebanho</p>
          </div>
          <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
        </Link>

        {/* Toggle de visão */}
        {aplicacoes.length > 0 && (
          <div className="flex rounded-2xl bg-muted/40 ring-1 ring-border/60 p-1">
            {([
              { id: "lista" as const, label: "Lista", icon: List },
              { id: "mapa" as const, label: "Mapa", icon: MapIcon },
              { id: "calendario" as const, label: "Calendário", icon: CalendarDays },
            ]).map(({ id, label, icon: VisIcon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setVisao(id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                  visao === id
                    ? "bg-card text-primary shadow-sm ring-1 ring-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <VisIcon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Busca e filtros (lista) */}
        {aplicacoes.length > 0 && visao === "lista" && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                className="form-input pl-10 h-11 rounded-xl bg-card ring-1 ring-border/80 shadow-sm"
                placeholder="Buscar produto, brinco ou data..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            {categoriasAtivas.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setFiltroCategoria("")}
                  className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold transition ${
                    !filtroCategoria ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Filter className="w-3 h-3" /> Todos
                </button>
                {categoriasAtivas.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFiltroCategoria(filtroCategoria === cat ? "" : cat)}
                    className={`shrink-0 h-8 px-3 rounded-full text-xs font-bold transition ${
                      filtroCategoria === cat ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile CTA quando header button hidden on very small - already in header */}

        {produtos.length === 0 && (
          <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200/80 px-4 py-3 text-sm text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p>Cadastre produtos e lance compras em <Link to="/estoque" className="font-bold underline">Estoque</Link> antes de registrar aplicações.</p>
          </div>
        )}

        {aplicacoes.length === 0 ? (
          <EmptyState
            icon={<Syringe className="w-10 h-10" />}
            title="Nenhuma aplicação registrada"
            message="Registre manejos sanitários por animal — custo, carência e consumo calculados automaticamente."
          />
        ) : visao === "mapa" ? (
          <MapaSanitario
            aplicacoes={aplicacoes}
            animais={animais}
            brincosPorAnimal={brincosPorAnimal}
          />
        ) : visao === "calendario" ? (
          <CalendarioSanitario aplicacoes={aplicacoes} />
        ) : aplicacoesFiltradas.length === 0 ? (
          <EmptyState
            icon={<Search className="w-10 h-10" />}
            title="Nenhum resultado"
            message="Tente outro termo de busca ou remova os filtros."
          />
        ) : (
          <div className="space-y-6">
            {aplicacoesPorMes.map(({ chave, titulo, lista, custoMes }) => (
              <div key={chave}>
                <div className="flex items-end justify-between gap-3 mb-3 px-1">
                  <div>
                    <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-muted-foreground">Período</p>
                    <h2 className="text-lg font-extrabold text-foreground capitalize">{titulo}</h2>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">{lista.length} manejo{lista.length === 1 ? "" : "s"}</p>
                    <p className="text-sm font-extrabold text-primary tabular-nums">{moeda(custoMes)}</p>
                  </div>
                </div>
                <div className="space-y-3">
                  {lista.map((a) => (
                    <AplicacaoCard
                      key={a.id}
                      aplicacao={a}
                      brincos={brincosPorAplicacao.get(a.id) ?? []}
                      onEdit={() => abrirEdicaoAplicacao(a)}
                      onDelete={() => setConfirmarApl({ id: a.id, nome: a.produto_nome })}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AplicacaoManejoDialog
        open={aplOpen}
        onOpenChange={(o) => { setAplOpen(o); if (!o) setEditandoAplId(null); }}
        editando={!!editandoAplId}
        form={aplForm}
        setForm={(patch) => setAplForm((prev) => ({ ...prev, ...patch }))}
        itens={aplItens}
        atualizarItem={atualizarItem}
        adicionarItem={adicionarItem}
        removerItem={removerItem}
        brincosCount={aplBrincos.length}
        onAbrirPicker={abrirPicker}
        previaItens={previaItens}
        opcoesProdutos={opcoesProdutos}
        resumoProdutoPorChave={resumoProdutoPorChave}
        chaveDeProduto={chaveDeProduto}
        chaveDeAplicacao={chaveDeAplicacao}
        aplicacaoOriginalEditando={aplicacaoOriginalEditando}
        statusOpcoes={STATUS_OPCOES}
        onSubmit={() => salvarAplicacao.mutate()}
        isPending={salvarAplicacao.isPending}
      />

      <BrincoPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        animais={animais}
        animaisFiltrados={animaisFiltrados}
        pickerSet={pickerSet}
        setPickerSet={setPickerSet}
        pickerBusca={pickerBusca}
        setPickerBusca={setPickerBusca}
        onConfirm={confirmarPicker}
      />

      <ConfirmDelete
        open={!!confirmarApl}
        onOpenChange={(o) => !o && setConfirmarApl(null)}
        description={confirmarApl ? <>A aplicação de <strong>{confirmarApl.nome}</strong> será removida (estoque e custo não retornam automaticamente).</> : null}
        confirmLabel="Excluir aplicação"
        onConfirm={() => confirmarApl && deletarAplicacao.mutate(confirmarApl.id)}
      />

      <BottomNav />
    </main>
  );
}
