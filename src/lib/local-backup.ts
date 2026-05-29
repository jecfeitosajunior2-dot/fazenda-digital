import { useEffect, useState, useCallback } from "react";
import Dexie, { type Table } from "dexie";
import {
  readFazendaLocalData,
  writeFazendaLocalData,
  type FazendaLocalData,
} from "@/lib/local-store";

/**
 * Backup automático dos dados locais da Fazenda Digital.
 *
 * Estratégia:
 * - Snapshot completo do localStorage gravado em IndexedDB (sobrevive a
 *   limpeza parcial de cache do navegador / "Limpar cookies e dados de site"
 *   em alguns navegadores; não sobrevive a reset total do perfil).
 * - Rotação: mantém apenas os últimos N snapshots para não estourar quota.
 * - Auto-snapshot debounced ao detectar mudança no local-store.
 * - Export/import JSON manual para backup externo (Drive, e-mail, pendrive).
 */

const MAX_SNAPSHOTS = 10;
const AUTO_DEBOUNCE_MS = 1500;
const CHANGE_EVENT = "fazenda-digital-local-change";
const BACKUP_CHANGE_EVENT = "fazenda-digital-backup-change";

export interface BackupSnapshot {
  id?: number;
  criadoEm: number;
  origem: "auto" | "manual";
  resumo: { animais: number; vendas: number; custos: number; registros: number };
  data: FazendaLocalData;
}

class BackupDB extends Dexie {
  snapshots!: Table<BackupSnapshot, number>;
  constructor() {
    super("fazenda-digital-backup");
    this.version(1).stores({
      snapshots: "++id, criadoEm, origem",
    });
  }
}

const db = new BackupDB();

function resumoOf(data: FazendaLocalData) {
  return {
    animais: data.animais.length,
    vendas: data.vendas.length,
    custos: data.custos.length,
    registros: data.registros.length,
  };
}

function notify() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(BACKUP_CHANGE_EVENT));
  }
}

export async function listarSnapshots(): Promise<BackupSnapshot[]> {
  return db.snapshots.orderBy("criadoEm").reverse().toArray();
}

export async function criarSnapshot(origem: "auto" | "manual" = "manual"): Promise<BackupSnapshot> {
  const data = readFazendaLocalData();
  const snapshot: BackupSnapshot = {
    criadoEm: Date.now(),
    origem,
    resumo: resumoOf(data),
    data,
  };
  const id = await db.snapshots.add(snapshot);
  // Rotaciona — mantém apenas os MAX_SNAPSHOTS mais recentes
  const todos = await db.snapshots.orderBy("criadoEm").reverse().toArray();
  const excedentes = todos.slice(MAX_SNAPSHOTS);
  if (excedentes.length) {
    await db.snapshots.bulkDelete(excedentes.map((s) => s.id!).filter(Boolean));
  }
  notify();
  return { ...snapshot, id };
}

export async function restaurarSnapshot(id: number): Promise<void> {
  const snap = await db.snapshots.get(id);
  if (!snap) throw new Error("Backup não encontrado");
  writeFazendaLocalData(snap.data);
}

export async function excluirSnapshot(id: number): Promise<void> {
  await db.snapshots.delete(id);
  notify();
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportarBackupJSON(data?: FazendaLocalData) {
  const payload = {
    aplicativo: "fazenda-digital",
    versao: 1,
    exportadoEm: new Date().toISOString(),
    data: data ?? readFazendaLocalData(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  triggerDownload(blob, `fazenda-digital-backup-${stamp}.json`);
}

export async function exportarSnapshotJSON(id: number) {
  const snap = await db.snapshots.get(id);
  if (!snap) throw new Error("Backup não encontrado");
  exportarBackupJSON(snap.data);
}

export async function importarBackupJSON(file: File): Promise<FazendaLocalData> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Arquivo inválido (não é um JSON).");
  }
  const obj = parsed as { aplicativo?: string; data?: FazendaLocalData } | FazendaLocalData;
  const data: FazendaLocalData | undefined =
    "data" in (obj as Record<string, unknown>) && (obj as { data?: FazendaLocalData }).data
      ? (obj as { data: FazendaLocalData }).data
      : (obj as FazendaLocalData);
  if (!data || typeof data !== "object") throw new Error("Backup sem campo 'data' válido.");
  // Snapshot do estado atual antes de sobrescrever (rede de segurança)
  await criarSnapshot("manual");
  writeFazendaLocalData(data);
  return data;
}

/**
 * Hook usado no App raíz: cria um snapshot inicial e, a cada mudança nos
 * dados locais, agenda um snapshot automático debounced.
 */
export function useAutoBackup() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Snapshot de boot — garante 1 cópia ao abrir o app
    (async () => {
      try {
        const ultimos = await db.snapshots.orderBy("criadoEm").reverse().limit(1).toArray();
        const data = readFazendaLocalData();
        const totalLinhas =
          data.animais.length + data.vendas.length + data.custos.length + data.registros.length;
        const ultimo = ultimos[0];
        const passouMuito = !ultimo || Date.now() - ultimo.criadoEm > 6 * 60 * 60 * 1000; // 6h
        if (totalLinhas > 0 && passouMuito) {
          await criarSnapshot("auto");
        }
      } catch (err) {
        console.warn("[backup] falha no snapshot inicial", err);
      }
    })();

    function onChange() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        criarSnapshot("auto").catch((err) => console.warn("[backup] auto falhou", err));
      }, AUTO_DEBOUNCE_MS);
    }

    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      if (timer) clearTimeout(timer);
    };
  }, []);
}

export function useSnapshots() {
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSnapshots(await listarSnapshots());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    window.addEventListener(BACKUP_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(BACKUP_CHANGE_EVENT, onChange);
  }, [refresh]);

  return { snapshots, loading, refresh };
}

export function formatarDataHora(timestamp: number): string {
  return new Date(timestamp).toLocaleString("pt-BR");
}
