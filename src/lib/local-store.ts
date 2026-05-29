import { useCallback, useEffect, useMemo, useState } from "react";
import type { DashboardData } from "@/types/app-router";

export type AnimalSexoLocal = "macho" | "femea";
export type AnimalStatusLocal = "ativo" | "vendido" | "morto";
export type AnimalReprodutivoLocal = "lactante" | "prenha" | "vazia" | "inapta";

/** Metadados de sincronização (apenas UI/local — não persistidos no Supabase). */
export type EntitySyncStatus = "synced" | "pending" | "failed";

export interface AnimalLocal {
  id: string;
  /** Pendente de envio ao servidor (optimistic / fila offline). */
  syncStatus?: EntitySyncStatus;
  _operationId?: string;
  _clientRequestId?: string;
  brinco: string;
  rfid_brinco?: string | null;
  marca_id?: string | null;
  sexo: AnimalSexoLocal;
  categoria: string;
  raca?: string | null;
  peso_atual?: number | null;
  data_pesagem?: string | null;
  data_nascimento?: string | null;
  cor_pelagem?: string | null;
  lote?: string | null;
  pai_brinco?: string | null;
  pai_nome?: string | null;
  pai_registro?: string | null;
  mae_brinco?: string | null;
  mae_nome?: string | null;
  mae_registro?: string | null;
  observacao?: string | null;
  status_reprodutivo?: AnimalReprodutivoLocal | null;
  data_protocolo?: string | null;
  iatf?: boolean | null;
  // 1ª IATF
  data_iatf?: string | null;
  iatf_touro_nome?: string | null;
  iatf_touro_registro?: string | null;
  iatf_semen_partida?: string | null;
  iatf_semen_central?: string | null;
  iatf_inseminador?: string | null;
  data_diagnostico1?: string | null;
  resultado_diagnostico1?: "prenha" | "vazia" | null;
  // 2ª IATF (repescagem)
  data_iatf2?: string | null;
  iatf2_touro_nome?: string | null;
  iatf2_touro_registro?: string | null;
  iatf2_semen_partida?: string | null;
  iatf2_semen_central?: string | null;
  iatf2_inseminador?: string | null;
  data_diagnostico2?: string | null;
  resultado_diagnostico2?: "prenha" | "vazia" | null;
  // 3ª tentativa — monta natural
  monta_natural?: boolean | null;
  data_monta?: string | null;
  monta_touro_nome?: string | null;
  monta_touro_brinco?: string | null;
  data_diagnostico3?: string | null;
  resultado_diagnostico3?: "prenha" | "vazia" | null;
  status: AnimalStatusLocal;
  created_at: string;
  updated_at: string;
}

export interface MarcaFerroLocal {
  id: string;
  sigla: string;
  descricao?: string | null;
  cor?: string | null;
  created_at: string;
}

export interface PesagemLocal {
  id: string;
  syncStatus?: EntitySyncStatus;
  _operationId?: string;
  _clientRequestId?: string;
  animal_id: string;
  data: string;
  peso: number;
  observacao?: string | null;
  created_at: string;
}

export interface VendaLocal {
  id: string;
  syncStatus?: EntitySyncStatus;
  _operationId?: string;
  _clientRequestId?: string;
  data: string;
  comprador: string;
  qtd_cabecas: number;
  peso_total_kg: number;
  preco_arroba: number;
  valor_total: number;
  observacao?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustoLocal {
  id: string;
  syncStatus?: EntitySyncStatus;
  _operationId?: string;
  _clientRequestId?: string;
  data: string;
  categoria: string;
  descricao: string;
  fornecedor?: string | null;
  valor: number;
  observacao?: string | null;
  created_at: string;
  updated_at: string;
}

export type ModuloOperacionalLocal =
  | "curral"
  | "peso"
  | "sanitario"
  | "reproducao"
  | "gta"
  | "admin"
  | "curral-ia"
  | "peso-ia";

export interface RegistroOperacionalLocal {
  id: string;
  modulo: ModuloOperacionalLocal;
  data: string;
  titulo: string;
  status?: string | null;
  brinco?: string | null;
  observacao?: string | null;
  campos: Record<string, string | number | null>;
  created_at: string;
  updated_at: string;
}

export interface LoteLocal {
  id: string;
  nome: string;
  descricao?: string | null;
  created_at: string;
}

export interface FazendaLocalData {
  animais: AnimalLocal[];
  vendas: VendaLocal[];
  custos: CustoLocal[];
  registros: RegistroOperacionalLocal[];
  pesagens: PesagemLocal[];
  marcas: MarcaFerroLocal[];
  lotes: LoteLocal[];
}

const STORAGE_KEY = "fazenda-digital-customizacao-v1";
const CHANGE_EVENT = "fazenda-digital-local-change";

const EMPTY_DATA: FazendaLocalData = {
  animais: [],
  vendas: [],
  custos: [],
  registros: [],
  pesagens: [],
  marcas: [],
  lotes: [],
};

function hasStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function makeId(prefix: string) {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalize(raw: Partial<FazendaLocalData> | null | undefined): FazendaLocalData {
  return {
    animais: Array.isArray(raw?.animais) ? raw.animais : [],
    vendas: Array.isArray(raw?.vendas) ? raw.vendas : [],
    custos: Array.isArray(raw?.custos) ? raw.custos : [],
    registros: Array.isArray(raw?.registros) ? raw.registros : [],
    pesagens: Array.isArray(raw?.pesagens) ? raw.pesagens : [],
    marcas: Array.isArray(raw?.marcas) ? raw.marcas : [],
    lotes: Array.isArray(raw?.lotes) ? raw.lotes : [],
  };
}

export function readFazendaLocalData(): FazendaLocalData {
  if (!hasStorage()) return EMPTY_DATA;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_DATA;
    return normalize(JSON.parse(raw));
  } catch {
    return EMPTY_DATA;
  }
}

export function writeFazendaLocalData(data: FazendaLocalData) {
  if (!hasStorage()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalize(data)));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function buildDashboardFromLocal(data: FazendaLocalData): DashboardData {
  const animaisAtivos = data.animais.filter((animal) => animal.status === "ativo");
  const pesoTotal = animaisAtivos.reduce((sum, animal) => sum + toNumber(animal.peso_atual), 0);
  const faturamentoTotal = data.vendas.reduce((sum, venda) => sum + toNumber(venda.valor_total), 0);
  const custosTotal = data.custos.reduce((sum, custo) => sum + toNumber(custo.valor), 0);

  const categorias = new Map<string, number>();
  for (const animal of animaisAtivos) {
    const categoria = animal.categoria?.trim() || "Sem categoria";
    categorias.set(categoria, (categorias.get(categoria) ?? 0) + 1);
  }

  const colors = [
    "hsl(152 56% 15%)",
    "hsl(151 39% 41%)",
    "hsl(30 50% 65%)",
    "hsl(44 70% 47%)",
    "hsl(206 38% 44%)",
  ];

  return {
    totalAnimais: animaisAtivos.length,
    totalArrobas: Math.round(pesoTotal / 30),
    faturamentoTotal,
    custosTotal,
    lucroTotal: faturamentoTotal - custosTotal,
    mediaPeso: animaisAtivos.length ? Math.round(pesoTotal / animaisAtivos.length) : 0,
    vendas: data.vendas.length,
    composicao: Array.from(categorias.entries()).map(([label, value], index) => ({
      label,
      value,
      color: colors[index % colors.length],
    })),
  };
}

// Implementação legada (localStorage). Mantida para fallback/backfill.
// As telas agora usam `useFazendaLocalData` re-exportado de @/lib/cloud-store
// (veja export no final deste arquivo) — gravando no servidor.
function useFazendaLocalDataLegacy() {
  const [data, setData] = useState<FazendaLocalData>(() => readFazendaLocalData());

  useEffect(() => {
    const refresh = () => setData(readFazendaLocalData());
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const update = useCallback((updater: (current: FazendaLocalData) => FazendaLocalData) => {
    setData(() => {
      const next = normalize(updater(readFazendaLocalData()));
      writeFazendaLocalData(next);
      return next;
    });
  }, []);

  const addAnimal = useCallback((input: Omit<AnimalLocal, "id" | "created_at" | "updated_at" | "status"> & Partial<Pick<AnimalLocal, "status">>) => {
    const timestamp = nowIso();
    const animalId = makeId("animal");
    const pesoInicial = input.peso_atual != null ? toNumber(input.peso_atual) : null;
    const dataPesagem = input.data_pesagem || (pesoInicial != null ? today() : null);
    update((current) => {
      const novaPesagem: PesagemLocal | null =
        pesoInicial != null && pesoInicial > 0
          ? {
              id: makeId("pesagem"),
              animal_id: animalId,
              data: dataPesagem || today(),
              peso: pesoInicial,
              observacao: "Pesagem inicial do lançamento",
              created_at: timestamp,
            }
          : null;
      return {
        ...current,
        animais: [
          {
            id: animalId,
            brinco: input.brinco.trim(),
            rfid_brinco: input.rfid_brinco?.trim() || null,
            marca_id: input.marca_id || null,
            sexo: input.sexo,
            categoria: input.categoria.trim() || "Boi",
            raca: input.raca?.trim() || null,
            peso_atual: pesoInicial,
            data_pesagem: dataPesagem,
            data_nascimento: input.data_nascimento || null,
            cor_pelagem: input.cor_pelagem ?? null,
            lote: input.lote ?? null,
            pai_brinco: input.pai_brinco ?? null,
            pai_nome: input.pai_nome ?? null,
            pai_registro: input.pai_registro ?? null,
            mae_brinco: input.mae_brinco ?? null,
            mae_nome: input.mae_nome ?? null,
            mae_registro: input.mae_registro ?? null,
            status_reprodutivo: input.status_reprodutivo ?? null,
            data_protocolo: input.data_protocolo ?? null,
            iatf: input.iatf ?? null,
            data_iatf: input.data_iatf ?? null,
            iatf_touro_nome: input.iatf_touro_nome ?? null,
            iatf_touro_registro: input.iatf_touro_registro ?? null,
            iatf_semen_partida: input.iatf_semen_partida ?? null,
            iatf_semen_central: input.iatf_semen_central ?? null,
            iatf_inseminador: input.iatf_inseminador ?? null,
            data_diagnostico1: input.data_diagnostico1 ?? null,
            resultado_diagnostico1: input.resultado_diagnostico1 ?? null,
            data_iatf2: input.data_iatf2 ?? null,
            iatf2_touro_nome: input.iatf2_touro_nome ?? null,
            iatf2_touro_registro: input.iatf2_touro_registro ?? null,
            iatf2_semen_partida: input.iatf2_semen_partida ?? null,
            iatf2_semen_central: input.iatf2_semen_central ?? null,
            iatf2_inseminador: input.iatf2_inseminador ?? null,
            data_diagnostico2: input.data_diagnostico2 ?? null,
            resultado_diagnostico2: input.resultado_diagnostico2 ?? null,
            monta_natural: input.monta_natural ?? null,
            data_monta: input.data_monta ?? null,
            monta_touro_nome: input.monta_touro_nome ?? null,
            monta_touro_brinco: input.monta_touro_brinco ?? null,
            data_diagnostico3: input.data_diagnostico3 ?? null,
            resultado_diagnostico3: input.resultado_diagnostico3 ?? null,
            observacao: input.observacao?.trim() || null,
            status: input.status ?? "ativo",
            created_at: timestamp,
            updated_at: timestamp,
          },
          ...current.animais,
        ],
        pesagens: novaPesagem ? [novaPesagem, ...current.pesagens] : current.pesagens,
      };
    });
  }, [update]);

  const removeAnimal = useCallback((id: string) => {
    update((current) => ({
      ...current,
      animais: current.animais.filter((animal) => animal.id !== id),
      pesagens: current.pesagens.filter((p) => p.animal_id !== id),
    }));
  }, [update]);

  const updateAnimal = useCallback((id: string, patch: Partial<Omit<AnimalLocal, "id" | "created_at">>) => {
    const timestamp = nowIso();
    update((current) => ({
      ...current,
      animais: current.animais.map((a) =>
        a.id === id ? { ...a, ...patch, updated_at: timestamp } : a,
      ),
    }));
  }, [update]);

  const addPesagem = useCallback((input: { animal_id: string; data: string; peso: number; observacao?: string | null }) => {
    const timestamp = nowIso();
    update((current) => {
      const pesagem: PesagemLocal = {
        id: makeId("pesagem"),
        animal_id: input.animal_id,
        data: input.data || today(),
        peso: toNumber(input.peso),
        observacao: input.observacao?.trim() || null,
        created_at: timestamp,
      };
      // Atualiza peso_atual do animal com a pesagem mais recente
      const animais = current.animais.map((a) => {
        if (a.id !== input.animal_id) return a;
        const todasPesagens = [...current.pesagens.filter((p) => p.animal_id === a.id), pesagem]
          .sort((x, y) => x.data.localeCompare(y.data));
        const ultima = todasPesagens[todasPesagens.length - 1];
        return { ...a, peso_atual: ultima.peso, data_pesagem: ultima.data, updated_at: timestamp };
      });
      return { ...current, pesagens: [pesagem, ...current.pesagens], animais };
    });
  }, [update]);

  const removePesagem = useCallback((id: string) => {
    update((current) => {
      const removida = current.pesagens.find((p) => p.id === id);
      const pesagens = current.pesagens.filter((p) => p.id !== id);
      if (!removida) return { ...current, pesagens };
      const recentes = pesagens.filter((p) => p.animal_id === removida.animal_id).sort((a, b) => a.data.localeCompare(b.data));
      const last = recentes[recentes.length - 1];
      const animais = current.animais.map((a) =>
        a.id === removida.animal_id ? { ...a, peso_atual: last?.peso ?? null, data_pesagem: last?.data ?? null, updated_at: nowIso() } : a,
      );
      return { ...current, pesagens, animais };
    });
  }, [update]);

  const updatePesagem = useCallback((id: string, patch: Partial<Pick<PesagemLocal, "data" | "peso" | "observacao">>) => {
    update((current) => {
      const pesagens = current.pesagens.map((p) => p.id === id ? { ...p, ...patch } : p);
      // Atualiza peso_atual do animal se for a pesagem mais recente
      const pes = pesagens.find((p) => p.id === id);
      let animais = current.animais;
      if (pes) {
        const recentes = pesagens.filter((p) => p.animal_id === pes.animal_id).sort((a, b) => a.data.localeCompare(b.data));
        const last = recentes[recentes.length - 1];
        if (last) {
          animais = current.animais.map((a) => a.id === pes.animal_id ? { ...a, peso_atual: last.peso, data_pesagem: last.data } : a);
        }
      }
      return { ...current, pesagens, animais };
    });
  }, [update]);

  const addVenda = useCallback((input: Omit<VendaLocal, "id" | "created_at" | "updated_at">) => {
    const timestamp = nowIso();
    update((current) => ({
      ...current,
      vendas: [
        {
          id: makeId("venda"),
          data: input.data || today(),
          comprador: input.comprador.trim(),
          qtd_cabecas: toNumber(input.qtd_cabecas),
          peso_total_kg: toNumber(input.peso_total_kg),
          preco_arroba: toNumber(input.preco_arroba),
          valor_total: toNumber(input.valor_total),
          observacao: input.observacao?.trim() || null,
          created_at: timestamp,
          updated_at: timestamp,
        },
        ...current.vendas,
      ],
    }));
  }, [update]);

  const updateVenda = useCallback((id: string, patch: Partial<Omit<VendaLocal, "id" | "created_at">>) => {
    update((current) => ({
      ...current,
      vendas: current.vendas.map((v) => v.id === id ? { ...v, ...patch, updated_at: nowIso() } : v),
    }));
  }, [update]);

  const removeVenda = useCallback((id: string) => {
    update((current) => ({ ...current, vendas: current.vendas.filter((venda) => venda.id !== id) }));
  }, [update]);

  const addCusto = useCallback((input: Omit<CustoLocal, "id" | "created_at" | "updated_at">) => {
    const timestamp = nowIso();
    update((current) => ({
      ...current,
      custos: [
        {
          id: makeId("custo"),
          data: input.data || today(),
          categoria: input.categoria.trim() || "Outros",
          descricao: input.descricao.trim(),
          fornecedor: input.fornecedor?.trim() || null,
          valor: toNumber(input.valor),
          observacao: input.observacao?.trim() || null,
          created_at: timestamp,
          updated_at: timestamp,
        },
        ...current.custos,
      ],
    }));
  }, [update]);

  const removeCusto = useCallback((id: string) => {
    update((current) => ({ ...current, custos: current.custos.filter((custo) => custo.id !== id) }));
  }, [update]);

  const updateCusto = useCallback((id: string, patch: Partial<Omit<CustoLocal, "id" | "created_at">>) => {
    update((current) => ({
      ...current,
      custos: current.custos.map((c) => c.id === id ? { ...c, ...patch, updated_at: nowIso() } : c),
    }));
  }, [update]);

  const addRegistro = useCallback((input: Omit<RegistroOperacionalLocal, "id" | "created_at" | "updated_at">) => {
    const timestamp = nowIso();
    update((current) => ({
      ...current,
      registros: [
        {
          id: makeId(input.modulo),
          modulo: input.modulo,
          data: input.data || today(),
          titulo: input.titulo.trim(),
          status: input.status?.trim() || null,
          brinco: input.brinco?.trim() || null,
          observacao: input.observacao?.trim() || null,
          campos: input.campos,
          created_at: timestamp,
          updated_at: timestamp,
        },
        ...current.registros,
      ],
    }));
  }, [update]);

  const removeRegistro = useCallback((id: string) => {
    update((current) => ({ ...current, registros: current.registros.filter((registro) => registro.id !== id) }));
  }, [update]);

  const updateRegistro = useCallback((id: string, patch: Partial<Omit<RegistroOperacionalLocal, "id" | "created_at">>) => {
    update((current) => ({
      ...current,
      registros: current.registros.map((r) => r.id === id ? { ...r, ...patch, updated_at: nowIso() } : r),
    }));
  }, [update]);

  const addMarca = useCallback((input: { sigla: string; descricao?: string | null; cor?: string | null }) => {
    const sigla = input.sigla.trim().toUpperCase();
    if (!sigla) return null;
    const timestamp = nowIso();
    let createdId: string | null = null;
    update((current) => {
      const existing = current.marcas.find((m) => m.sigla === sigla);
      if (existing) {
        createdId = existing.id;
        return current;
      }
      const novo: MarcaFerroLocal = {
        id: makeId("marca"),
        sigla,
        descricao: input.descricao?.trim() || null,
        cor: input.cor || null,
        created_at: timestamp,
      };
      createdId = novo.id;
      return { ...current, marcas: [...current.marcas, novo] };
    });
    return createdId;
  }, [update]);

  const removeMarca = useCallback((id: string) => {
    update((current) => ({
      ...current,
      marcas: current.marcas.filter((m) => m.id !== id),
      animais: current.animais.map((a) => (a.marca_id === id ? { ...a, marca_id: null } : a)),
    }));
  }, [update]);

  const addLote = useCallback((input: { nome: string; descricao?: string | null }) => {
    const nome = input.nome.trim();
    if (!nome) return null;
    const timestamp = nowIso();
    let createdId: string | null = null;
    update((current) => {
      const existing = current.lotes.find((l) => l.nome.toLowerCase() === nome.toLowerCase());
      if (existing) {
        createdId = existing.id;
        return current;
      }
      const novo: LoteLocal = {
        id: makeId("lote"),
        nome,
        descricao: input.descricao?.trim() || null,
        created_at: timestamp,
      };
      createdId = novo.id;
      return { ...current, lotes: [...current.lotes, novo] };
    });
    return createdId;
  }, [update]);

  const removeLote = useCallback((id: string) => {
    update((current) => {
      const lote = current.lotes.find((l) => l.id === id);
      const nome = lote?.nome ?? null;
      return {
        ...current,
        lotes: current.lotes.filter((l) => l.id !== id),
        animais: nome ? current.animais.map((a) => (a.lote === nome ? { ...a, lote: null } : a)) : current.animais,
      };
    });
  }, [update]);

  const updateMarca = useCallback((id: string, patch: { sigla?: string; descricao?: string | null }) => {
    update((current) => {
      const oldMarca = current.marcas.find((m) => m.id === id);
      if (!oldMarca) return current;
      const novaSigla = patch.sigla !== undefined ? patch.sigla.trim().toUpperCase() : oldMarca.sigla;
      if (!novaSigla) return current;
      return {
        ...current,
        marcas: current.marcas.map((m) =>
          m.id === id
            ? { ...m, sigla: novaSigla, descricao: patch.descricao !== undefined ? (patch.descricao?.trim() || null) : m.descricao }
            : m,
        ),
      };
    });
  }, [update]);

  const updateLote = useCallback((id: string, patch: { nome?: string; descricao?: string | null }) => {
    update((current) => {
      const oldLote = current.lotes.find((l) => l.id === id);
      if (!oldLote) return current;
      const novoNome = patch.nome !== undefined ? patch.nome.trim() : oldLote.nome;
      if (!novoNome) return current;
      const renamed = novoNome !== oldLote.nome;
      return {
        ...current,
        lotes: current.lotes.map((l) =>
          l.id === id
            ? { ...l, nome: novoNome, descricao: patch.descricao !== undefined ? (patch.descricao?.trim() || null) : l.descricao }
            : l,
        ),
        animais: renamed
          ? current.animais.map((a) => (a.lote === oldLote.nome ? { ...a, lote: novoNome } : a))
          : current.animais,
      };
    });
  }, [update]);

  const dashboard = useMemo(() => buildDashboardFromLocal(data), [data]);

  return {
    data,
    dashboard,
    addAnimal,
    removeAnimal,
    updateAnimal,
    addPesagem,
    removePesagem,
    addVenda,
    removeVenda,
    addCusto,
    removeCusto,
    addRegistro,
    removeRegistro,
    updateRegistro,
    updateVenda,
    updateCusto,
    updatePesagem,
    addMarca,
    removeMarca,
    updateMarca,
    addLote,
    removeLote,
    updateLote,
  };
}

export function formatBRL(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDateBR(value: string) {
  if (!value) return "—";
  return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR");
}

// === Re-export do cloud-store ===
// As telas continuam importando `useFazendaLocalData` daqui, mas agora os
// dados vêm do servidor (Lovable Cloud) — visíveis em qualquer dispositivo.
export { useFazendaLocalData } from "@/lib/cloud-store";
