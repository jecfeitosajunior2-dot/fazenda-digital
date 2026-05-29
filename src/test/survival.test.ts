import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import { runStorageHealthCheck, isValidFazendaSnapshot } from "@/lib/storage-health";
import { getSyncConfidence } from "@/lib/sync-confidence";

describe("survival scenarios", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.stubGlobal("navigator", {
      onLine: true,
      userAgent: "vitest",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("duplicate enqueue não duplica fila", async () => {
    const payload = { fazenda_id: "f1", brinco: "7", sexo: "macho", categoria: "Boi" };
    const a = await enqueueMutation("animais.criar", payload, { fazendaId: "f1" });
    const b = await enqueueMutation("animais.criar", payload, { fazendaId: "f1" });
    expect(a.deduped).toBe(false);
    expect(b.deduped).toBe(true);
    expect(await db.pendingMutations.count()).toBe(1);
  });

  it("health check repara snapshot inválido", async () => {
    await db.cache.put({
      key: "fazenda-snapshot:f1",
      data: { invalid: true },
      atualizadoEm: Date.now(),
    });
    const report = await runStorageHealthCheck();
    expect(report.fixes.some((f) => f.includes("invalid_snapshot"))).toBe(true);
    expect(isValidFazendaSnapshot({ animais: [], vendas: [], custos: [], pesagens: [] })).toBe(
      true,
    );
  });

  it("sync confidence em fila vazia", async () => {
    const c = await getSyncConfidence();
    expect(c.tone).toBe("ok");
    expect(c.headline).toContain("sincronizados");
  });

  it("sync confidence offline", async () => {
    vi.stubGlobal("navigator", { onLine: false, userAgent: "vitest" });
    const c = await getSyncConfidence();
    expect(c.tone).toBe("offline");
    expect(c.headline).toContain("sem internet");
  });
});
