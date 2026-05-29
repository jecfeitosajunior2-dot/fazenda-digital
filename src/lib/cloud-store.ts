/**
 * cloud-store: implementação da mesma API exposta por `useFazendaLocalData`,
 * mas usando o Supabase (Lovable Cloud) como fonte de verdade.
 *
 * Objetivo: as telas (Rebanho, Vendas, Custos, AnimalDetalhe, Relatorios)
 * continuam chamando `useFazendaLocalData()` exatamente como antes, mas os
 * dados ficam no servidor — visíveis para o dono da fazenda em qualquer
 * dispositivo, inclusive os lançamentos feitos pelo colaborador.
 *
 * Comportamento offline: se o navegador estiver sem internet, a mutação é
 * enfileirada via `enqueueMutation` (Dexie) e re-tentada depois.
 *
 * Backfill: no primeiro mount de uma fazenda, lemos o localStorage antigo
 * (chave `fazenda-digital-customizacao-v1`) e, se ele tiver registros que
 * ainda não existem no servidor, sobimos automaticamente. Isso recupera
 * os dados do colaborador que estavam presos no navegador dele.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { enqueueMutation } from "@/lib/offline-db";
import { hydrateMappingsOnBoot } from "@/lib/distributed-mappings";
import { scheduleFlush } from "@/lib/sync";
import { buildBaseSnapshot } from "@/lib/sync-versioning";
import { toast } from "@/hooks/use-toast";
import { logger } from "@/lib/logger";
import type { PersistOutcome } from "@/lib/persist-outcome";
import { PERSIST_SKIPPED_LOCK } from "@/lib/persist-outcome";
import { buildOperationId, isLocalTempId, makeLocalTempId } from "@/lib/idempotency";
import { readFazendaSnapshotCache, writeFazendaSnapshotCache } from "@/lib/offline-cache";
import {
  markAnimalPending,
  markCustoPending,
  markPesagemPending,
  markVendaPending,
  mergeServerSnapshotWithPending,
} from "@/lib/optimistic-merge";
import { onEntityReconciled, RECONCILE_EVENT } from "@/lib/reconciliation-engine";
import { validatePesoEnqueue } from "@/lib/peso/peso-queue";
import { buildPesoCausalKey } from "@/lib/peso/peso-operation-model";
import { appUiActions, useAppUiStore } from "@/store/app-ui-store";
import {
  buildDashboardFromLocal,
  readFazendaLocalData,
  writeFazendaLocalData,
  type AnimalLocal,
  type CustoLocal,
  type FazendaLocalData,
  type LoteLocal,
  type MarcaFerroLocal,
  type PesagemLocal,
  type RegistroOperacionalLocal,
  type VendaLocal,
} from "@/lib/local-store";

const EMPTY_DATA: FazendaLocalData = {
  animais: [],
  vendas: [],
  custos: [],
  registros: [],
  pesagens: [],
  marcas: [],
  lotes: [],
};

function nowIso() {
  return new Date().toISOString();
}
function today() {
  return new Date().toISOString().slice(0, 10);
}
function toNum(v: unknown, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}
function isUuid(v: string | null | undefined) {
  return !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

function keyNome(v: string | null | undefined) {
  return (v ?? "").trim().toLowerCase();
}

// Marcas de ferro: armazenadas localmente por fazenda (não há tabela no servidor ainda).
const MARCAS_KEY_PREFIX = "fazenda-digital-marcas-v1:";
function readMarcasLocal(fazendaId: string | null): MarcaFerroLocal[] {
  if (typeof window === "undefined" || !fazendaId) return [];
  try {
    const raw = window.localStorage.getItem(MARCAS_KEY_PREFIX + fazendaId);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeMarcasLocal(fazendaId: string | null, marcas: MarcaFerroLocal[]) {
  if (typeof window === "undefined" || !fazendaId) return;
  try {
    window.localStorage.setItem(MARCAS_KEY_PREFIX + fazendaId, JSON.stringify(marcas));
  } catch {
    // best-effort
  }
}
function makeMarcaId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `marca-${crypto.randomUUID()}`
    : `marca-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Tombstones: brincos de animais excluídos no servidor.
// Sem isso, o backfill automático reinsere o animal a partir do localStorage.
const TOMBSTONE_KEY = "fazenda-digital-tombstones-v1";
type Tombstones = { animaisBrincos: string[] };
function readTombstones(): Tombstones {
  if (typeof window === "undefined") return { animaisBrincos: [] };
  try {
    const raw = window.localStorage.getItem(TOMBSTONE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return { animaisBrincos: Array.isArray(parsed?.animaisBrincos) ? parsed.animaisBrincos : [] };
  } catch {
    return { animaisBrincos: [] };
  }
}
function addAnimalTombstone(brinco: string | null | undefined) {
  if (typeof window === "undefined" || !brinco) return;
  const t = readTombstones();
  const k = keyNome(brinco);
  if (!t.animaisBrincos.includes(k)) {
    t.animaisBrincos.push(k);
    window.localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(t));
  }
}
function removeAnimalFromLocal(id: string, brinco: string | null | undefined) {
  if (typeof window === "undefined") return;
  try {
    const local = readFazendaLocalData();
    const bk = keyNome(brinco);
    const next = {
      ...local,
      animais: local.animais.filter((a) => a.id !== id && keyNome(a.brinco) !== bk),
      pesagens: local.pesagens.filter((p) => p.animal_id !== id),
    };
    writeFazendaLocalData(next);
  } catch {
    // best-effort
  }
}

function extrairBrinco(texto: string | null | undefined) {
  const raw = (texto ?? "").trim();
  if (!raw) return null;
  const direto = raw.match(/(?:brinco|animal)\s*[:#-]?\s*([\w.-]+)/i)?.[1];
  if (direto) return direto.trim();
  const unico = raw.match(/^([\w.-]+)$/)?.[1];
  return unico?.trim() || null;
}

function pesoDeRegistro(r: RegistroOperacionalLocal) {
  const campos = r.campos ?? {};
  for (const key of ["peso", "pesoReal", "pesoEstimado", "pesoKg", "peso_atual"]) {
    const n = Number(campos[key]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

type AnimalRow = {
  id: string;
  fazenda_id: string;
  brinco: string;
  rfid_brinco: string | null;
  sexo: "macho" | "femea";
  categoria: string | null;
  raca: string | null;
  peso_atual: number | null;
  peso_nascimento: number | null;
  data_nascimento: string | null;
  status: "ativo" | "vendido" | "morto";
  lote_id: string | null;
  observacao: string | null;
  foto_url: string | null;
  created_at: string;
  updated_at: string;
  dados_extra: Record<string, unknown> | null;
};

function rowToAnimal(row: AnimalRow, lotesById: Map<string, string>): AnimalLocal {
  const extra = (row.dados_extra ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    brinco: row.brinco,
    rfid_brinco: row.rfid_brinco,
    marca_id: (extra.marca_id as string) ?? null,
    sexo: row.sexo,
    categoria: row.categoria ?? "Boi",
    raca: row.raca,
    peso_atual: row.peso_atual != null ? Number(row.peso_atual) : null,
    data_pesagem: (extra.data_pesagem as string) ?? null,
    data_nascimento: row.data_nascimento,
    cor_pelagem: (extra.cor_pelagem as string) ?? null,
    lote: row.lote_id ? lotesById.get(row.lote_id) ?? null : (extra.lote as string) ?? null,
    pai_brinco: (extra.pai_brinco as string) ?? null,
    pai_nome: (extra.pai_nome as string) ?? null,
    pai_registro: (extra.pai_registro as string) ?? null,
    mae_brinco: (extra.mae_brinco as string) ?? null,
    mae_nome: (extra.mae_nome as string) ?? null,
    mae_registro: (extra.mae_registro as string) ?? null,
    observacao: row.observacao,
    status_reprodutivo: (extra.status_reprodutivo as AnimalLocal["status_reprodutivo"]) ?? null,
    data_protocolo: (extra.data_protocolo as string) ?? null,
    iatf: (extra.iatf as boolean) ?? null,
    data_iatf: (extra.data_iatf as string) ?? null,
    iatf_touro_nome: (extra.iatf_touro_nome as string) ?? null,
    iatf_touro_registro: (extra.iatf_touro_registro as string) ?? null,
    iatf_semen_partida: (extra.iatf_semen_partida as string) ?? null,
    iatf_semen_central: (extra.iatf_semen_central as string) ?? null,
    iatf_inseminador: (extra.iatf_inseminador as string) ?? null,
    data_diagnostico1: (extra.data_diagnostico1 as string) ?? null,
    resultado_diagnostico1: (extra.resultado_diagnostico1 as AnimalLocal["resultado_diagnostico1"]) ?? null,
    data_iatf2: (extra.data_iatf2 as string) ?? null,
    iatf2_touro_nome: (extra.iatf2_touro_nome as string) ?? null,
    iatf2_touro_registro: (extra.iatf2_touro_registro as string) ?? null,
    iatf2_semen_partida: (extra.iatf2_semen_partida as string) ?? null,
    iatf2_semen_central: (extra.iatf2_semen_central as string) ?? null,
    iatf2_inseminador: (extra.iatf2_inseminador as string) ?? null,
    data_diagnostico2: (extra.data_diagnostico2 as string) ?? null,
    resultado_diagnostico2: (extra.resultado_diagnostico2 as AnimalLocal["resultado_diagnostico2"]) ?? null,
    monta_natural: (extra.monta_natural as boolean) ?? null,
    data_monta: (extra.data_monta as string) ?? null,
    monta_touro_nome: (extra.monta_touro_nome as string) ?? null,
    monta_touro_brinco: (extra.monta_touro_brinco as string) ?? null,
    data_diagnostico3: (extra.data_diagnostico3 as string) ?? null,
    resultado_diagnostico3: (extra.resultado_diagnostico3 as AnimalLocal["resultado_diagnostico3"]) ?? null,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const EXTRA_KEYS: (keyof AnimalLocal)[] = [
  "marca_id","data_pesagem","cor_pelagem","pai_brinco","pai_nome","pai_registro",
  "mae_brinco","mae_nome","mae_registro","status_reprodutivo","data_protocolo","iatf",
  "data_iatf","iatf_touro_nome","iatf_touro_registro","iatf_semen_partida","iatf_semen_central","iatf_inseminador",
  "data_diagnostico1","resultado_diagnostico1","data_iatf2","iatf2_touro_nome","iatf2_touro_registro",
  "iatf2_semen_partida","iatf2_semen_central","iatf2_inseminador","data_diagnostico2","resultado_diagnostico2",
  "monta_natural","data_monta","monta_touro_nome","monta_touro_brinco","data_diagnostico3","resultado_diagnostico3",
];

function pickExtra(input: Partial<AnimalLocal>) {
  const out: Record<string, unknown> = {};
  for (const k of EXTRA_KEYS) {
    if (input[k] !== undefined) out[k] = input[k] ?? null;
  }
  if (input.lote !== undefined) out.lote = input.lote ?? null;
  return out;
}

function buildAnimalInsert(input: Partial<AnimalLocal>, fazendaId: string, loteId: string | null) {
  return {
    fazenda_id: fazendaId,
    brinco: (input.brinco ?? "").trim(),
    rfid_brinco: input.rfid_brinco?.trim() || null,
    sexo: input.sexo ?? "macho",
    categoria: (input.categoria ?? "Boi").trim() || "Boi",
    raca: input.raca?.trim() || null,
    peso_atual: input.peso_atual != null ? Number(input.peso_atual) : null,
    data_nascimento: input.data_nascimento || null,
    observacao: input.observacao?.trim() || null,
    status: input.status ?? "ativo",
    lote_id: loteId,
    dados_extra: pickExtra(input),
  };
}

function makeTempId(prefix: string) {
  return `${prefix}-tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function fetchAll(fazendaId: string): Promise<FazendaLocalData> {
  const [animaisRes, vendasRes, custosRes, pesagensRes, lotesRes] = await Promise.all([
    supabase.from("animais").select("*").eq("fazenda_id", fazendaId).order("created_at", { ascending: false }),
    supabase.from("vendas").select("*").eq("fazenda_id", fazendaId).order("data", { ascending: false }),
    supabase.from("custos").select("*").eq("fazenda_id", fazendaId).order("data", { ascending: false }),
    supabase.from("pesagens").select("*").eq("fazenda_id", fazendaId).order("data", { ascending: false }),
    supabase.from("lotes").select("*").eq("fazenda_id", fazendaId).order("nome"),
  ]);

  const lotes: LoteLocal[] = (lotesRes.data ?? []).map((l: any) => ({
    id: l.id, nome: l.nome, descricao: l.descricao, created_at: l.created_at,
  }));
  const lotesById = new Map(lotes.map((l) => [l.id, l.nome] as const));

  const animais: AnimalLocal[] = ((animaisRes.data ?? []) as AnimalRow[]).map((r) => rowToAnimal(r, lotesById));
  const vendas: VendaLocal[] = (vendasRes.data ?? []).map((v: any) => ({
    id: v.id, data: v.data, comprador: v.comprador, qtd_cabecas: Number(v.qtd_cabecas ?? 0),
    peso_total_kg: Number(v.peso_total_kg ?? 0), preco_arroba: Number(v.preco_arroba ?? 0),
    valor_total: Number(v.valor_total ?? 0), observacao: v.observacao,
    created_at: v.created_at, updated_at: v.updated_at,
  }));
  const custos: CustoLocal[] = (custosRes.data ?? []).map((c: any) => ({
    id: c.id, data: c.data, categoria: c.categoria_nome ?? "Outros",
    descricao: c.descricao, fornecedor: c.fornecedor, valor: Number(c.valor ?? 0),
    observacao: c.observacao, created_at: c.created_at, updated_at: c.updated_at,
  }));
  const pesagens: PesagemLocal[] = (pesagensRes.data ?? []).map((p: any) => ({
    id: p.id, animal_id: p.animal_id, data: p.data, peso: Number(p.peso ?? 0),
    observacao: p.observacao, created_at: p.created_at,
  }));

  return { animais, vendas, custos, pesagens, lotes, marcas: [], registros: [] };
}

/** Backfill silencioso: empurra para o servidor o que ainda só existe no localStorage.
 *  Roda sempre — a deduplicação é feita pelo brinco (animais) e pela contagem
 *  do servidor (vendas/custos), evitando duplicar registros já enviados. */
export async function backfillFromLocal(fazendaId: string): Promise<number> {
  if (typeof window === "undefined") return 0;

  return backfillDataToCloud(fazendaId, readFazendaLocalData());
}

export async function backfillDataToCloud(fazendaId: string, local: FazendaLocalData): Promise<number> {
  if (
    local.animais.length === 0 &&
    local.vendas.length === 0 &&
    local.custos.length === 0 &&
    (local.pesagens?.length ?? 0) === 0 &&
    (local.lotes?.length ?? 0) === 0 &&
    (local.registros?.length ?? 0) === 0
  ) {
    return 0;
  }
  let migrados = 0;

  // Garante lotes no servidor (cria os que faltam, casando por nome — case-insensitive)
  const lotesNomeId = new Map<string, string>(); // nome lowercase -> id no servidor
  const lotesServidorPorNome = new Map<string, { id: string; nome: string; descricao: string | null }>();
  {
    const { data: lotesServidor } = await supabase
      .from("lotes").select("id, nome, descricao").eq("fazenda_id", fazendaId);
    for (const l of (lotesServidor ?? []) as { id: string; nome: string; descricao: string | null }[]) {
      lotesNomeId.set(keyNome(l.nome), l.id);
      lotesServidorPorNome.set(keyNome(l.nome), l);
    }
    // Coleta nomes de lote referenciados pelos animais locais e ainda inexistentes
    const lotesLocais = new Map<string, { nome: string; descricao: string | null }>();
    for (const l of local.lotes ?? []) {
      if (l?.nome?.trim()) lotesLocais.set(keyNome(l.nome), { nome: l.nome.trim(), descricao: l.descricao?.trim() || null });
    }
    for (const a of local.animais) {
      if (a.lote?.trim() && !lotesLocais.has(keyNome(a.lote))) lotesLocais.set(keyNome(a.lote), { nome: a.lote.trim(), descricao: null });
    }
    const faltantes = Array.from(lotesLocais.values()).filter((l) => !lotesNomeId.has(keyNome(l.nome)));
    if (faltantes.length > 0) {
      const { data: novosLotes } = await supabase
        .from("lotes")
        .insert(faltantes.map((l) => ({ fazenda_id: fazendaId, nome: l.nome, descricao: l.descricao })))
        .select("id, nome, descricao");
      for (const l of (novosLotes ?? []) as { id: string; nome: string; descricao: string | null }[]) {
        lotesNomeId.set(keyNome(l.nome), l.id);
        lotesServidorPorNome.set(keyNome(l.nome), l);
      }
      migrados += faltantes.length;
    }
    for (const [nomeKey, loteLocal] of lotesLocais) {
      const loteServidor = lotesServidorPorNome.get(nomeKey);
      if (loteServidor && !loteServidor.descricao && loteLocal.descricao) {
        await supabase.from("lotes").update({ descricao: loteLocal.descricao }).eq("id", loteServidor.id);
        loteServidor.descricao = loteLocal.descricao;
        migrados += 1;
      }
    }
  }

  // Animais (compara por brinco — chave natural usada pelo usuário)
  // Mantém o mapa brinco -> id no servidor pra subir as pesagens depois.
  const brincoParaIdServidor = new Map<string, string>();
  const animaisServidor = new Map<string, { id: string; brinco: string; peso_atual: number | null; lote_id: string | null; dados_extra: Record<string, unknown> | null }>();
  const { data: existentes } = await supabase
    .from("animais").select("id, brinco, peso_atual, lote_id, dados_extra").eq("fazenda_id", fazendaId);
  for (const r of (existentes ?? []) as { id: string; brinco: string; peso_atual: number | null; lote_id: string | null; dados_extra: Record<string, unknown> | null }[]) {
    const brinco = String(r.brinco).trim();
    brincoParaIdServidor.set(brinco, r.id);
    animaisServidor.set(brinco, r);
  }
  const tombstoneBrincos = new Set(readTombstones().animaisBrincos);
  if (local.animais.length > 0) {
    const novos = local.animais.filter(
      (a) => a.brinco && !brincoParaIdServidor.has(a.brinco.trim()) && !tombstoneBrincos.has(keyNome(a.brinco)),
    );
    if (novos.length > 0) {
      const inserts = novos.map((a) => {
        const loteId = a.lote ? lotesNomeId.get(keyNome(a.lote)) ?? null : null;
        return buildAnimalInsert(a, fazendaId, loteId);
      });
      const { data: inseridos, error } = await supabase
        .from("animais").insert(inserts as any).select("id, brinco, peso_atual, lote_id, dados_extra");
      if (!error) {
        migrados += novos.length;
        for (const r of (inseridos ?? []) as { id: string; brinco: string; peso_atual: number | null; lote_id: string | null; dados_extra: Record<string, unknown> | null }[]) {
          const brinco = String(r.brinco).trim();
          brincoParaIdServidor.set(brinco, r.id);
          animaisServidor.set(brinco, r);
        }
      } else {
        throw new Error(`Falha ao recuperar animais: ${error.message}`);
      }
    }
    for (const a of local.animais) {
      const existente = a.brinco ? animaisServidor.get(a.brinco.trim()) : null;
      const loteId = a.lote ? lotesNomeId.get(keyNome(a.lote)) ?? null : null;
      if (existente && loteId && existente.lote_id !== loteId) {
        await supabase
          .from("animais")
          .update({ lote_id: loteId, dados_extra: { ...(existente.dados_extra ?? {}), lote: a.lote } })
          .eq("id", existente.id);
        existente.lote_id = loteId;
        migrados += 1;
      }
    }
  }

  // Pesagens (histórico) — sobe todas as pesagens locais cujo animal já existe no servidor.
  // Também reaproveita registros antigos dos módulos Peso/Peso IA quando eles têm brinco e peso.
  const idLocalParaBrinco = new Map<string, string>();
  for (const a of local.animais) {
    if (a.id && a.brinco) idLocalParaBrinco.set(a.id, a.brinco.trim());
  }

  const { data: pesServidor } = await supabase
    .from("pesagens").select("animal_id, data, peso").eq("fazenda_id", fazendaId);
  const chaveExistente = new Set(
    ((pesServidor ?? []) as { animal_id: string; data: string; peso: number }[])
      .map((p) => `${p.animal_id}|${p.data}|${Number(p.peso)}`),
  );

  const insertsPes: Array<{ fazenda_id: string; animal_id: string; data: string; peso: number; observacao: string | null }> = [];
  const adicionarPesagem = (animalIdServidor: string | undefined, data: string | null | undefined, peso: number | null, observacao: string | null) => {
    if (!animalIdServidor || !peso || !Number.isFinite(peso) || peso <= 0) return;
    const dataPesagem = data || today();
    const chave = `${animalIdServidor}|${dataPesagem}|${peso}`;
    if (chaveExistente.has(chave)) return;
    chaveExistente.add(chave);
    insertsPes.push({ fazenda_id: fazendaId, animal_id: animalIdServidor, data: dataPesagem, peso, observacao });
  };

  for (const p of local.pesagens ?? []) {
    const brinco = idLocalParaBrinco.get(p.animal_id) ?? (isUuid(p.animal_id) ? null : p.animal_id.trim());
    adicionarPesagem(brinco ? brincoParaIdServidor.get(brinco) : undefined, p.data, Number(p.peso), p.observacao ?? null);
  }
  for (const a of local.animais) {
    const animalIdServidor = a.brinco ? brincoParaIdServidor.get(a.brinco.trim()) : undefined;
    adicionarPesagem(
      animalIdServidor,
      a.data_pesagem,
      a.peso_atual != null ? Number(a.peso_atual) : null,
      "Pesagem recuperada do cadastro do animal",
    );
  }
  for (const row of animaisServidor.values()) {
    const extra = row.dados_extra ?? {};
    adicionarPesagem(
      row.id,
      typeof extra.data_pesagem === "string" ? extra.data_pesagem : null,
      row.peso_atual != null ? Number(row.peso_atual) : null,
      "Pesagem recuperada do servidor",
    );
  }
  for (const r of local.registros ?? []) {
    if (r.modulo !== "peso" && r.modulo !== "peso-ia") continue;
    const brinco = extrairBrinco(r.brinco) ?? extrairBrinco(r.titulo);
    adicionarPesagem(brinco ? brincoParaIdServidor.get(brinco) : undefined, r.data, pesoDeRegistro(r), r.observacao ?? `Recuperado de ${r.modulo}`);
  }

  if (insertsPes.length > 0) {
    const { error } = await supabase.from("pesagens").insert(insertsPes);
    if (error) throw new Error(`Falha ao recuperar pesagens: ${error.message}`);
    migrados += insertsPes.length;
    const ultimasPorAnimal = new Map<string, { data: string; peso: number }>();
    for (const p of [...((pesServidor ?? []) as { animal_id: string; data: string; peso: number }[]), ...insertsPes]) {
      const cur = ultimasPorAnimal.get(p.animal_id);
      if (!cur || p.data > cur.data) ultimasPorAnimal.set(p.animal_id, { data: p.data, peso: Number(p.peso) });
    }
    for (const [animalId, ult] of ultimasPorAnimal) {
      await supabase.from("animais").update({ peso_atual: ult.peso }).eq("id", animalId);
    }
  }

  // Vendas (sem chave natural — só sobe se servidor estiver vazio)
  if (local.vendas.length > 0) {
    const { count } = await supabase.from("vendas").select("id", { head: true, count: "exact" }).eq("fazenda_id", fazendaId);
    if ((count ?? 0) === 0) {
      const inserts = local.vendas.map((v) => ({
        fazenda_id: fazendaId, data: v.data, comprador: v.comprador,
        qtd_cabecas: v.qtd_cabecas, peso_total_kg: v.peso_total_kg,
        preco_arroba: v.preco_arroba, valor_total: v.valor_total, observacao: v.observacao,
      }));
      const { error } = await supabase.from("vendas").insert(inserts);
      if (!error) migrados += inserts.length;
    }
  }

  // Custos (idem)
  if (local.custos.length > 0) {
    const { count } = await supabase.from("custos").select("id", { head: true, count: "exact" }).eq("fazenda_id", fazendaId);
    if ((count ?? 0) === 0) {
      const inserts = local.custos.map((c) => ({
        fazenda_id: fazendaId, data: c.data, categoria_nome: c.categoria, descricao: c.descricao,
        fornecedor: c.fornecedor, valor: c.valor, observacao: c.observacao,
      }));
      const { error } = await supabase.from("custos").insert(inserts);
      if (!error) migrados += inserts.length;
    }
  }

  if (migrados > 0) {
    toast({ title: "Dados recuperados", description: `${migrados} registro(s) enviados ao servidor.` });
    // NÃO limpamos mais o localStorage: a deduplicação por brinco (animais) e
    // pela tripla (animal_id, data, peso) (pesagens) já evita reenvio duplicado,
    // e manter os dados locais permite reexecutar a recuperação caso falte algo.
  }
  return migrados;
}

/** Hook drop-in com a mesma API de useFazendaLocalData. */
export function useFazendaLocalData() {
  const queryClient = useQueryClient();
  const { data: fazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;
  const entityLocksRef = useRef<Set<string>>(new Set());
  const pendingByScope = useAppUiStore((s) => s.pendingByScope);

  const queryKey = ["cloud-store", fazendaId] as const;

  // Hidrata cache IndexedDB ao abrir (offline / após kill do app).
  useEffect(() => {
    if (!fazendaId) return;
    void readFazendaSnapshotCache(fazendaId).then((cached) => {
      if (cached) {
        queryClient.setQueryData<FazendaLocalData>(queryKey, cached);
      }
    });
    void hydrateMappingsOnBoot(fazendaId).finally(() => scheduleFlush());
  }, [fazendaId, queryClient, queryKey]);

  const persistSnapshot = useCallback(
    async (next: FazendaLocalData) => {
      if (!fazendaId) return;
      await writeFazendaSnapshotCache(fazendaId, next);
    },
    [fazendaId],
  );

  const { data: snapshot, isFetching, isPlaceholderData } = useQuery({
    queryKey,
    enabled: !!fazendaId,
    staleTime: 30_000,
    gcTime: 1000 * 60 * 60 * 24,
    networkMode: "offlineFirst",
    placeholderData: (prev) => prev ?? undefined,
    refetchOnReconnect: true,
    queryFn: async () => {
      if (!fazendaId) return EMPTY_DATA;

      const inMemory = queryClient.getQueryData<FazendaLocalData>(queryKey);
      const cached = await readFazendaSnapshotCache(fazendaId);
      const overlay = inMemory ?? cached;

      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      if (offline) {
        if (overlay) return { ...overlay, marcas: readMarcasLocal(fazendaId) };
        return { ...EMPTY_DATA, marcas: readMarcasLocal(fazendaId) };
      }

      try {
        await backfillFromLocal(fazendaId);
      } catch (err) {
        logger.warn("cloud_store_backfill_failed", { fazendaId, error: String(err) });
      }

      try {
        const server = await fetchAll(fazendaId);
        const merged = mergeServerSnapshotWithPending(server, overlay);
        const next = { ...merged, marcas: readMarcasLocal(fazendaId) };
        await writeFazendaSnapshotCache(fazendaId, next);
        return next;
      } catch (err) {
        logger.warn("cloud_store_fetch_failed", { fazendaId, error: String(err) });
        if (overlay) {
          return { ...overlay, marcas: readMarcasLocal(fazendaId) };
        }
        throw err;
      }
    },
  });

  const data = snapshot ?? EMPTY_DATA;
  const isShowingCachedData =
    isPlaceholderData || (typeof navigator !== "undefined" && !navigator.onLine && !!snapshot);

  const setCloudSnapshot = useCallback(
    (updater: (current: FazendaLocalData) => FazendaLocalData) => {
      queryClient.setQueryData<FazendaLocalData>(queryKey, (current) => {
        const next = updater(current ?? EMPTY_DATA);
        void persistSnapshot(next);
        return next;
      });
    },
    [queryClient, queryKey, persistSnapshot],
  );

  const refetch = useCallback(async () => {
    const current = queryClient.getQueryData<FazendaLocalData>(queryKey);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", fazendaId] }),
    ]);
    if (current && fazendaId) {
      await writeFazendaSnapshotCache(fazendaId, current);
    }
  }, [queryClient, queryKey, fazendaId]);

  const withEntityLock = useCallback(async (lockKey: string, run: () => Promise<void>): Promise<boolean> => {
    if (entityLocksRef.current.has(lockKey)) {
      toast({
        title: "Operação em andamento",
        description: "Aguarde a conclusão da atualização para evitar inconsistências.",
      });
      return false;
    }
    entityLocksRef.current.add(lockKey);
    appUiActions.startOperation("cloud-store");
    try {
      await run();
      return true;
    } finally {
      appUiActions.finishOperation("cloud-store");
      entityLocksRef.current.delete(lockKey);
    }
  }, []);

  const runMutation = useCallback(
    async (scope: string, run: () => Promise<PersistOutcome>): Promise<PersistOutcome> => {
      let outcome: PersistOutcome = PERSIST_SKIPPED_LOCK;
      const ran = await withEntityLock(scope, async () => {
        try {
          outcome = await run();
        } catch (error) {
          logger.error("cloud_store_mutation_failed", { scope, error: String(error) });
          outcome = {
            status: "failed",
            message: "Não foi possível concluir a operação agora. Tente novamente.",
          };
        } finally {
          await refetch();
        }
      });
      if (!ran) return PERSIST_SKIPPED_LOCK;
      return outcome;
    },
    [refetch, withEntityLock],
  );

  // Ao trocar de fazenda, recarrega
  useEffect(() => {
    if (fazendaId) void queryClient.invalidateQueries({ queryKey });
  }, [fazendaId, queryClient, queryKey]);

  useEffect(() => {
    if (!fazendaId) return;
    const onReconciled = (ev: Event) => {
      const detail = (ev as CustomEvent<{ fazendaId?: string }>).detail;
      if (detail?.fazendaId && detail.fazendaId !== fazendaId) return;
      void queryClient.invalidateQueries({ queryKey });
    };
    window.addEventListener(RECONCILE_EVENT, onReconciled);
    return () => window.removeEventListener(RECONCILE_EVENT, onReconciled);
  }, [fazendaId, queryClient, queryKey]);

  const ensureLoteId = useCallback(async (nome: string | null | undefined): Promise<string | null> => {
    if (!fazendaId) return null;
    const trimmed = (nome ?? "").trim();
    if (!trimmed) return null;
    const lote = data.lotes.find((l) => l.nome.toLowerCase() === trimmed.toLowerCase());
    if (lote && isUuid(lote.id)) return lote.id;
    const { data: novo, error } = await supabase
      .from("lotes").insert({ fazenda_id: fazendaId, nome: trimmed }).select("id").single();
    if (error || !novo) return null;
    return novo.id;
  }, [fazendaId, data.lotes]);

  const addAnimal = useCallback(
    async (
      input: Omit<AnimalLocal, "id" | "created_at" | "updated_at" | "status"> &
        Partial<Pick<AnimalLocal, "status">>,
    ): Promise<PersistOutcome> => {
      if (!fazendaId) {
        return { status: "failed", message: "Fazenda não selecionada." };
      }
      let outcome: PersistOutcome = { status: "failed", message: "Operação não concluída." };
      const ran = await withEntityLock(`animal:new:${(input.brinco ?? "").trim().toLowerCase()}`, async () => {
        const loteId = await ensureLoteId(input.lote);
        const insert = buildAnimalInsert(input as Partial<AnimalLocal>, fazendaId, loteId);
        const operationId = buildOperationId("animais.criar", fazendaId, insert);
        const tempId = makeLocalTempId("animal", operationId);

        const optimisticBase: AnimalLocal = {
          id: tempId,
          brinco: (input.brinco ?? "").trim(),
          rfid_brinco: input.rfid_brinco ?? null,
          marca_id: input.marca_id ?? null,
          sexo: input.sexo ?? "macho",
          categoria: (input.categoria ?? "Boi").trim() || "Boi",
          raca: input.raca ?? null,
          peso_atual: input.peso_atual != null ? Number(input.peso_atual) : null,
          data_pesagem: input.data_pesagem ?? null,
          data_nascimento: input.data_nascimento ?? null,
          cor_pelagem: input.cor_pelagem ?? null,
          lote: input.lote ?? null,
          observacao: input.observacao ?? null,
          status: input.status ?? "ativo",
          created_at: nowIso(),
          updated_at: nowIso(),
        };
        const optimistic = markAnimalPending(optimisticBase, operationId, "", tempId);

        setCloudSnapshot((current) => ({
          ...current,
          animais: [optimistic, ...current.animais.filter((a) => a.brinco !== optimistic.brinco)],
        }));

        const { data: novo, error } = await supabase.from("animais").insert(insert as any).select("*").single();
        if (error) {
          const enq = await enqueueMutation(
            "animais.criar",
            { fazenda_id: fazendaId, ...insert, _localTempId: tempId },
            { fazendaId, operationId },
          );
          setCloudSnapshot((current) => ({
            ...current,
            animais: current.animais.map((a) =>
              a.id === tempId
                ? markAnimalPending(a, operationId, enq.clientRequestId, tempId)
                : a,
            ),
          }));
          outcome = enq.alreadyProcessed ? { status: "persisted" } : { status: "queued" };
        } else {
          outcome = { status: "persisted" };
          if (novo?.id) {
            await onEntityReconciled("animal", tempId, novo.id, fazendaId);
            setCloudSnapshot((current) => ({
              ...current,
              animais: current.animais.map((a) =>
                a.id === tempId ? { ...a, id: novo.id, syncStatus: "synced" } : a,
              ),
              pesagens: current.pesagens.map((p) =>
                p.animal_id === tempId ? { ...p, animal_id: novo.id } : p,
              ),
            }));
          }
          if (novo && (input.peso_atual ?? 0) > 0) {
            const { error: pesagemError } = await supabase.from("pesagens").insert({
              fazenda_id: fazendaId,
              animal_id: novo.id,
              data: input.data_pesagem || today(),
              peso: Number(input.peso_atual),
              observacao: "Pesagem inicial do lançamento",
            });
            if (pesagemError) {
              await enqueueMutation(
                "pesagens.criar",
                {
                  fazenda_id: fazendaId,
                  animal_id: novo.id,
                  data: input.data_pesagem || today(),
                  peso: Number(input.peso_atual),
                  observacao: "Pesagem inicial do lançamento",
                },
                { fazendaId },
              );
            }
          }
          await refetch();
        }
      });
      return ran ? outcome : PERSIST_SKIPPED_LOCK;
    },
    [fazendaId, ensureLoteId, refetch, withEntityLock, setCloudSnapshot],
  );

  const updateAnimal = useCallback(
    async (id: string, patch: Partial<Omit<AnimalLocal, "id" | "created_at">>): Promise<PersistOutcome> => {
    if (!fazendaId) return { status: "failed", message: "Fazenda não selecionada." };

    if (isLocalTempId(id)) {
      setCloudSnapshot((current) => ({
        ...current,
        animais: current.animais.map((a) =>
          a.id === id
            ? { ...a, ...patch, syncStatus: "pending", updated_at: nowIso() }
            : a,
        ),
      }));
      return { status: "queued" };
    }

    setCloudSnapshot((current) => ({
      ...current,
      animais: current.animais.map((a) =>
        a.id === id ? { ...a, ...patch, syncStatus: "pending", updated_at: nowIso() } : a,
      ),
    }));

    let outcome: PersistOutcome = { status: "persisted" };
    const ran = await withEntityLock(`animal:${id}`, async () => {
      let loteId: string | null | undefined = undefined;
      if (patch.lote !== undefined) loteId = await ensureLoteId(patch.lote);
      const update: Record<string, unknown> = {};
    if (patch.brinco !== undefined) update.brinco = patch.brinco.trim();
    if (patch.rfid_brinco !== undefined) update.rfid_brinco = patch.rfid_brinco?.trim() || null;
    if (patch.sexo !== undefined) update.sexo = patch.sexo;
    if (patch.categoria !== undefined) update.categoria = patch.categoria.trim() || "Boi";
    if (patch.raca !== undefined) update.raca = patch.raca?.trim() || null;
    if (patch.peso_atual !== undefined) update.peso_atual = patch.peso_atual != null ? Number(patch.peso_atual) : null;
    if (patch.data_nascimento !== undefined) update.data_nascimento = patch.data_nascimento || null;
    if (patch.observacao !== undefined) update.observacao = patch.observacao?.trim() || null;
    if (patch.status !== undefined) update.status = patch.status;
    if (loteId !== undefined) update.lote_id = loteId;

    // Mescla os campos extras com o que já estava lá
    const extraPatch = pickExtra(patch);
    if (Object.keys(extraPatch).length > 0) {
      const atual = data.animais.find((a) => a.id === id);
      const mergedExtra = { ...(atual ? pickExtra(atual) : {}), ...extraPatch };
      update.dados_extra = mergedExtra;
    }

      const atual = data.animais.find((a) => a.id === id);
      const baseSnap = buildBaseSnapshot(atual?.updated_at);
      const patchWithBase = { ...update, baseUpdatedAt: baseSnap.baseUpdatedAt, baseVersion: baseSnap.baseVersion };
      const operationId = buildOperationId("animais.atualizar", fazendaId, { id, patch: patchWithBase });
      const { error } = await supabase.from("animais").update(update as any).eq("id", id);
      if (error) {
        await enqueueMutation(
          "animais.atualizar",
          { id, patch: patchWithBase, fazenda_id: fazendaId },
          {
            fazendaId,
            operationId,
            baseUpdatedAt: baseSnap.baseUpdatedAt,
            baseVersion: baseSnap.baseVersion,
          },
        );
        outcome = { status: "queued" };
      } else {
        outcome = { status: "persisted" };
        setCloudSnapshot((current) => ({
          ...current,
          animais: current.animais.map((a) =>
            a.id === id ? { ...a, syncStatus: "synced" } : a,
          ),
        }));
      }

    // Se o peso_atual mudou no update, garantimos que vire UMA pesagem no histórico.
    // Sem isso, edições de peso ficavam só no campo do animal e nunca apareciam no histórico.
      if (patch.peso_atual !== undefined && patch.peso_atual != null) {
        const novoPeso = Number(patch.peso_atual);
        if (Number.isFinite(novoPeso) && novoPeso > 0) {
          const atual = data.animais.find((a) => a.id === id);
          const pesoAnterior = atual?.peso_atual != null ? Number(atual.peso_atual) : null;
          const dataPes = (patch as any).data_pesagem || today();
          // Evita duplicar: só cria se realmente mudou ou se o animal não tem pesagem nessa data
          const jaTem = data.pesagens.some((p) => p.animal_id === id && p.data === dataPes && Number(p.peso) === novoPeso);
          if (!jaTem && pesoAnterior !== novoPeso) {
            const { error: pErr } = await supabase.from("pesagens").insert({
              fazenda_id: fazendaId, animal_id: id,
              data: dataPes, peso: novoPeso,
              observacao: "Pesagem registrada na edição do animal",
            });
            if (pErr) {
              await enqueueMutation(
                "pesagens.criar",
                {
                  fazenda_id: fazendaId,
                  animal_id: id,
                  data: dataPes,
                  peso: novoPeso,
                  observacao: "Pesagem registrada na edição do animal",
                },
                { fazendaId },
              );
            }
          }
        }
      }
      await refetch();
    });
    return ran ? outcome : PERSIST_SKIPPED_LOCK;
  }, [fazendaId, data.animais, data.pesagens, ensureLoteId, refetch, withEntityLock, setCloudSnapshot]);

  const removeAnimal = useCallback(async (id: string) => {
    await withEntityLock(`animal:${id}`, async () => {
      const animal = data.animais.find((a) => a.id === id);
      addAnimalTombstone(animal?.brinco ?? null);
      removeAnimalFromLocal(id, animal?.brinco ?? null);
      setCloudSnapshot((current) => ({
        ...current,
        animais: current.animais.filter((a) => a.id !== id),
        pesagens: current.pesagens.filter((p) => p.animal_id !== id),
      }));
      if (isLocalTempId(id)) {
        await refetch();
        return;
      }
      const operationId = buildOperationId("animais.excluir", fazendaId!, { id });
      const { error } = await supabase.from("animais").delete().eq("id", id);
      if (error) await enqueueMutation("animais.excluir", { id }, { fazendaId: fazendaId!, operationId });
      await refetch();
    });
  }, [data.animais, fazendaId, refetch, withEntityLock, setCloudSnapshot]);

  const addPesagem = useCallback(
    async (input: {
      animal_id: string;
      data: string;
      peso: number;
      observacao?: string | null;
    }): Promise<PersistOutcome> => {
      if (!fazendaId) return { status: "failed", message: "Fazenda não selecionada." };

      if (isLocalTempId(input.animal_id)) {
        const peso = toNum(input.peso);
        const dataPesagem = input.data || today();
        const animal = data.animais.find((a) => a.id === input.animal_id);
        const pesagemOpId = buildOperationId("pesagens.criar", fazendaId, {
          animal_id: input.animal_id,
          data: dataPesagem,
          peso,
        });
        setCloudSnapshot((current) => ({
          ...current,
          animais: current.animais.map((a) =>
            a.id === input.animal_id
              ? { ...a, peso_atual: peso, data_pesagem: dataPesagem, syncStatus: "pending" }
              : a,
          ),
          pesagens: [
            markPesagemPending(
              {
                id: makeLocalTempId("pesagem", `${input.animal_id}|${dataPesagem}|${peso}`),
                animal_id: input.animal_id,
                data: dataPesagem,
                peso,
                observacao: input.observacao ?? null,
                created_at: nowIso(),
              },
              buildOperationId("pesagens.criar", fazendaId, {
                animal_id: input.animal_id,
                data: dataPesagem,
                peso,
              }),
              "",
              makeLocalTempId("pesagem", `${input.animal_id}|${dataPesagem}|${peso}`),
            ),
            ...current.pesagens,
          ],
        }));
        const pesoPayload = {
          fazenda_id: fazendaId,
          animal_id: input.animal_id,
          _localAnimalId: input.animal_id,
          _brinco: animal?.brinco ?? "",
          data: dataPesagem,
          peso,
          observacao: input.observacao?.trim() || null,
          _causalKey: buildPesoCausalKey({
            animalId: input.animal_id,
            data: dataPesagem,
            peso,
            enqueuedAt: Date.now(),
          }),
        };
        const valid = await validatePesoEnqueue(pesoPayload, "pesagens.criar");
        if (!valid.ok) return { status: "failed", message: valid.reason };
        await enqueueMutation("pesagens.criar", pesoPayload, {
          fazendaId,
          operationId: pesagemOpId,
        });
        scheduleFlush();
        return { status: "queued" };
      }

      return runMutation(`animal:${input.animal_id}:pesagem`, async () => {
        const peso = toNum(input.peso);
        const dataPesagem = input.data || today();
        const { error } = await supabase.from("pesagens").insert({
          fazenda_id: fazendaId,
          animal_id: input.animal_id,
          data: dataPesagem,
          peso,
          observacao: input.observacao?.trim() || null,
        });
        if (error) {
          const pesoPayload = {
            fazenda_id: fazendaId,
            ...input,
            peso,
            data: dataPesagem,
            _causalKey: buildPesoCausalKey({
              animalId: input.animal_id,
              data: dataPesagem,
              peso,
              enqueuedAt: Date.now(),
            }),
          };
          const valid = await validatePesoEnqueue(pesoPayload, "pesagens.criar");
          if (!valid.ok) return { status: "failed", message: valid.reason };
          await enqueueMutation("pesagens.criar", pesoPayload, { fazendaId });
          scheduleFlush();
          return { status: "queued" };
        }
        const todas = data.pesagens
          .filter((p) => p.animal_id === input.animal_id)
          .concat([
            {
              id: "tmp",
              animal_id: input.animal_id,
              data: dataPesagem,
              peso,
              observacao: null,
              created_at: nowIso(),
            },
          ])
          .sort((a, b) => a.data.localeCompare(b.data));
        const ultima = todas[todas.length - 1];
        if (ultima && ultima.data === dataPesagem) {
          await supabase.from("animais").update({ peso_atual: peso }).eq("id", input.animal_id);
        }
        return { status: "persisted" };
      });
    },
    [fazendaId, data.animais, data.pesagens, runMutation, setCloudSnapshot],
  );

  const removePesagem = useCallback(async (id: string) => {
    const removida = data.pesagens.find((p) => p.id === id);
    await withEntityLock(`animal:${removida?.animal_id ?? `pesagem:${id}`}`, async () => {
      await supabase.from("pesagens").delete().eq("id", id);
      if (removida) {
        const restantes = data.pesagens.filter((p) => p.animal_id === removida.animal_id && p.id !== id)
          .sort((a, b) => a.data.localeCompare(b.data));
        const last = restantes[restantes.length - 1];
        await supabase.from("animais").update({ peso_atual: last?.peso ?? null }).eq("id", removida.animal_id);
      }
      await refetch();
    });
  }, [data.pesagens, refetch, withEntityLock]);

  const updatePesagem = useCallback(
    async (
      id: string,
      patch: Partial<Pick<PesagemLocal, "data" | "peso" | "observacao">>,
    ): Promise<PersistOutcome> => {
      const update: Record<string, unknown> = {};
      if (patch.data !== undefined) update.data = patch.data;
      if (patch.peso !== undefined) update.peso = toNum(patch.peso);
      if (patch.observacao !== undefined) update.observacao = patch.observacao?.trim() || null;
      const { error } = await supabase.from("pesagens").update(update as any).eq("id", id);
      await refetch();
      if (error) return { status: "failed", message: error.message };
      return { status: "persisted" };
    },
    [refetch],
  );

  const addVenda = useCallback(async (input: Omit<VendaLocal, "id" | "created_at" | "updated_at">): Promise<PersistOutcome> => {
    if (!fazendaId) return { status: "failed", message: "Fazenda não selecionada." };
    const timestamp = nowIso();
    const payload = {
      fazenda_id: fazendaId, data: input.data || today(),
      comprador: input.comprador.trim(),
      qtd_cabecas: toNum(input.qtd_cabecas), peso_total_kg: toNum(input.peso_total_kg),
      preco_arroba: toNum(input.preco_arroba), valor_total: toNum(input.valor_total),
      observacao: input.observacao?.trim() || null,
    };
    const operationId = buildOperationId("vendas.criar", fazendaId, payload);
    const tempId = makeLocalTempId("venda", operationId);
    const optimistic = markVendaPending(
      {
        id: tempId,
        data: payload.data as string,
        comprador: payload.comprador as string,
        qtd_cabecas: payload.qtd_cabecas as number,
        peso_total_kg: payload.peso_total_kg as number,
        preco_arroba: payload.preco_arroba as number,
        valor_total: payload.valor_total as number,
        observacao: payload.observacao as string | null,
        created_at: timestamp,
        updated_at: timestamp,
      },
      operationId,
      "",
      tempId,
    );
    setCloudSnapshot((current) => ({
      ...current,
      vendas: [optimistic, ...current.vendas],
    }));
    return runMutation(`venda:new:${payload.data}:${payload.comprador.toLowerCase()}`, async () => {
      const { error } = await supabase.from("vendas").insert(payload);
      if (error) {
        const enq = await enqueueMutation("vendas.criar", payload, { fazendaId, operationId });
        if (!enq.deduped) {
          setCloudSnapshot((current) => ({
            ...current,
            vendas: current.vendas.map((v) =>
              v.id === tempId ? markVendaPending(v, operationId, enq.clientRequestId, tempId) : v,
            ),
          }));
        }
        return enq.alreadyProcessed ? { status: "persisted" } : { status: "queued" };
      }
      return { status: "persisted" };
    });
  }, [fazendaId, runMutation, setCloudSnapshot]);

  const updateVenda = useCallback(async (id: string, patch: Partial<Omit<VendaLocal, "id" | "created_at">>): Promise<PersistOutcome> => {
    setCloudSnapshot((current) => ({
      ...current,
      vendas: current.vendas.map((v) =>
        v.id === id ? { ...v, ...patch, syncStatus: "pending", updated_at: nowIso() } : v,
      ),
    }));
    if (isLocalTempId(id)) return { status: "queued" };
    const update: Record<string, unknown> = { ...patch };
    if (update.observacao !== undefined) update.observacao = (update.observacao as string)?.trim() || null;
    return runMutation(`venda:${id}`, async () => {
      const { error } = await supabase.from("vendas").update(update as any).eq("id", id);
      if (error) {
        return { status: "failed", message: error.message };
      }
      return { status: "persisted" };
    });
  }, [runMutation, setCloudSnapshot]);

  const removeVenda = useCallback(async (id: string) => {
    setCloudSnapshot((current) => ({
      ...current,
      vendas: current.vendas.filter((v) => v.id !== id),
    }));
    if (isLocalTempId(id)) return { status: "persisted" };
    return runMutation(`venda:${id}`, async () => {
      const { error } = await supabase.from("vendas").delete().eq("id", id);
      if (error) return { status: "failed", message: error.message };
      return { status: "persisted" };
    });
  }, [runMutation, setCloudSnapshot]);

  const addCusto = useCallback(async (input: Omit<CustoLocal, "id" | "created_at" | "updated_at">): Promise<PersistOutcome> => {
    if (!fazendaId) return { status: "failed", message: "Fazenda não selecionada." };
    const timestamp = nowIso();
    const payload = {
      fazenda_id: fazendaId, data: input.data || today(),
      categoria_nome: (input.categoria || "Outros").trim(),
      descricao: input.descricao.trim(),
      fornecedor: input.fornecedor?.trim() || null,
      valor: toNum(input.valor), observacao: input.observacao?.trim() || null,
    };
    const operationId = buildOperationId("custos.criar", fazendaId, payload);
    const tempId = makeLocalTempId("custo", operationId);
    const optimistic = markCustoPending(
      {
        id: tempId,
        data: payload.data as string,
        categoria: payload.categoria_nome as string,
        descricao: payload.descricao as string,
        fornecedor: payload.fornecedor as string | null,
        valor: payload.valor as number,
        observacao: payload.observacao as string | null,
        created_at: timestamp,
        updated_at: timestamp,
      },
      operationId,
      "",
      tempId,
    );
    setCloudSnapshot((current) => ({
      ...current,
      custos: [optimistic, ...current.custos],
    }));
    return runMutation(`custo:new:${payload.data}:${payload.descricao.toLowerCase()}`, async () => {
      const { error } = await supabase.from("custos").insert(payload);
      if (error) {
        const enq = await enqueueMutation("custos.criar", payload, { fazendaId, operationId });
        if (!enq.deduped) {
          setCloudSnapshot((current) => ({
            ...current,
            custos: current.custos.map((c) =>
              c.id === tempId ? markCustoPending(c, operationId, enq.clientRequestId, tempId) : c,
            ),
          }));
        }
        return enq.alreadyProcessed ? { status: "persisted" } : { status: "queued" };
      }
      return { status: "persisted" };
    });
  }, [fazendaId, runMutation, setCloudSnapshot]);

  const updateCusto = useCallback(
    async (id: string, patch: Partial<Omit<CustoLocal, "id" | "created_at">>): Promise<PersistOutcome> => {
    setCloudSnapshot((current) => ({
      ...current,
      custos: current.custos.map((c) =>
        c.id === id ? { ...c, ...patch, syncStatus: "pending", updated_at: nowIso() } : c,
      ),
    }));
    if (isLocalTempId(id)) return { status: "queued" };
    const update: Record<string, unknown> = {};
    if (patch.data !== undefined) update.data = patch.data;
    if (patch.categoria !== undefined) update.categoria_nome = patch.categoria;
    if (patch.descricao !== undefined) update.descricao = patch.descricao;
    if (patch.fornecedor !== undefined) update.fornecedor = patch.fornecedor?.trim() || null;
    if (patch.valor !== undefined) update.valor = toNum(patch.valor);
    if (patch.observacao !== undefined) update.observacao = patch.observacao?.trim() || null;
    return runMutation(`custo:${id}`, async () => {
      const { error } = await supabase.from("custos").update(update as any).eq("id", id);
      if (error) return { status: "failed", message: error.message };
      return { status: "persisted" };
    });
  }, [runMutation, setCloudSnapshot]);

  const removeCusto = useCallback(async (id: string) => {
    setCloudSnapshot((current) => ({
      ...current,
      custos: current.custos.filter((c) => c.id !== id),
    }));
    if (isLocalTempId(id)) return { status: "persisted" };
    return runMutation(`custo:${id}`, async () => {
      const { error } = await supabase.from("custos").delete().eq("id", id);
      if (error) return { status: "failed", message: error.message };
      return { status: "persisted" };
    });
  }, [runMutation, setCloudSnapshot]);

  const addLote = useCallback(async (input: { nome: string; descricao?: string | null }) => {
    if (!fazendaId) return null;
    const nome = input.nome.trim();
    if (!nome) return null;
    const existing = data.lotes.find((l) => l.nome.toLowerCase() === nome.toLowerCase());
    if (existing) return existing.id;
    let createdId: string | null = null;
    await runMutation(`lote:new:${nome.toLowerCase()}`, async () => {
      const { data: novo } = await supabase.from("lotes").insert({
        fazenda_id: fazendaId, nome, descricao: input.descricao?.trim() || null,
      }).select("id").single();
      if (!novo) {
        await enqueueMutation(
          "lotes.criar",
          { fazenda_id: fazendaId, nome, descricao: input.descricao?.trim() || null },
          { fazendaId },
        );
      }
      createdId = novo?.id ?? null;
      return { status: "persisted" };
    });
    return createdId;
  }, [fazendaId, data.lotes, runMutation]);

  const removeLote = useCallback(async (id: string) => {
    return runMutation(`lote:${id}`, async () => {
      const { error } = await supabase.from("lotes").delete().eq("id", id);
      if (error) {
        await enqueueMutation("lotes.excluir", { id }, { fazendaId: fazendaId! });
        return { status: "queued" };
      }
      return { status: "persisted" };
    });
  }, [runMutation]);

  const updateLote = useCallback(async (id: string, patch: { nome?: string; descricao?: string | null }) => {
    const update: Record<string, unknown> = {};
    if (patch.nome !== undefined) update.nome = patch.nome.trim();
    if (patch.descricao !== undefined) update.descricao = patch.descricao?.trim() || null;
    return runMutation(`lote:${id}`, async () => {
      const { error } = await supabase.from("lotes").update(update as any).eq("id", id);
      if (error) {
        await enqueueMutation("lotes.atualizar", { id, patch: update }, { fazendaId: fazendaId! });
        return { status: "queued" };
      }
      return { status: "persisted" };
    });
  }, [runMutation]);

  // Marcas e registros operacionais permanecem locais por enquanto (cosméticos / aguardando backend)
  const addMarca = useCallback((input: { sigla: string; descricao?: string | null; cor?: string | null }) => {
    if (!fazendaId) return null;
    const sigla = input.sigla.trim().toUpperCase();
    if (!sigla) return null;
    const atuais = readMarcasLocal(fazendaId);
    const existing = atuais.find((m) => m.sigla === sigla);
    if (existing) {
      refetch();
      return existing.id;
    }
    const novo: MarcaFerroLocal = {
      id: makeMarcaId(),
      sigla,
      descricao: input.descricao?.trim() || null,
      cor: input.cor || null,
      created_at: nowIso(),
    };
    writeMarcasLocal(fazendaId, [...atuais, novo]);
    refetch();
    return novo.id;
  }, [fazendaId, refetch]);
  const removeMarca = useCallback((id: string) => {
    if (!fazendaId) return;
    writeMarcasLocal(fazendaId, readMarcasLocal(fazendaId).filter((m) => m.id !== id));
    refetch();
  }, [fazendaId, refetch]);
  const updateMarca = useCallback((id: string, patch: { sigla?: string; descricao?: string | null }) => {
    if (!fazendaId) return;
    const atuais = readMarcasLocal(fazendaId);
    const next = atuais.map((m) => {
      if (m.id !== id) return m;
      const novaSigla = patch.sigla !== undefined ? patch.sigla.trim().toUpperCase() : m.sigla;
      if (!novaSigla) return m;
      return {
        ...m,
        sigla: novaSigla,
        descricao: patch.descricao !== undefined ? (patch.descricao?.trim() || null) : m.descricao,
      };
    });
    writeMarcasLocal(fazendaId, next);
    refetch();
  }, [fazendaId, refetch]);
  const addRegistro = useCallback((_input: Omit<RegistroOperacionalLocal, "id" | "created_at" | "updated_at">) => {}, []);
  const removeRegistro = useCallback((_id: string) => {}, []);
  const updateRegistro = useCallback((_id: string, _patch: Partial<Omit<RegistroOperacionalLocal, "id" | "created_at">>) => {}, []);

  const dashboard = useMemo(() => buildDashboardFromLocal(data), [data]);
  const isMutating = (pendingByScope["cloud-store"] ?? 0) > 0;

  return {
    isMutating,
    isFetching,
    isShowingCachedData,
    data,
    dashboard,
    addAnimal,
    removeAnimal,
    updateAnimal,
    addPesagem, removePesagem, updatePesagem,
    addVenda, updateVenda, removeVenda,
    addCusto, updateCusto, removeCusto,
    addRegistro, removeRegistro, updateRegistro,
    addMarca, removeMarca, updateMarca,
    addLote, removeLote, updateLote,
  };
}

// Re-exporta os formatadores pra manter a API
export { formatBRL, formatDateBR } from "@/lib/local-store";
