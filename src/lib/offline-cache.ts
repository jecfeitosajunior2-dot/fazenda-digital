import { getCache, setCache } from "@/lib/offline-db";
import { isValidFazendaSnapshot, repairFazendaSnapshotCache } from "@/lib/storage-health";
import type { FazendaLocalData } from "@/lib/local-store";

const SNAPSHOT_PREFIX = "fazenda-snapshot:";

export function snapshotCacheKey(fazendaId: string): string {
  return `${SNAPSHOT_PREFIX}${fazendaId}`;
}

export async function readFazendaSnapshotCache(
  fazendaId: string,
): Promise<FazendaLocalData | undefined> {
  const raw = await getCache<unknown>(snapshotCacheKey(fazendaId));
  if (!raw) return undefined;
  if (!isValidFazendaSnapshot(raw)) {
    await repairFazendaSnapshotCache(fazendaId);
    return undefined;
  }
  return raw;
}

export async function writeFazendaSnapshotCache(
  fazendaId: string,
  data: FazendaLocalData,
): Promise<void> {
  if (!isValidFazendaSnapshot(data)) return;
  await setCache(snapshotCacheKey(fazendaId), data);
}
