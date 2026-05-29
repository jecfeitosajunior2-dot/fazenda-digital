import { describe, it, expect } from "vitest";
import {
  computeBackoffMs,
  deriveQueueStatus,
  isStuckItem,
  MAX_AUTO_RETRIES,
} from "@/lib/sync-types";
import { compareUpdatedAt } from "@/lib/sync-types";
import { sanitizeSyncContext } from "@/lib/sync-observability";
import { buildOperationId, buildIdempotencyKey } from "@/lib/idempotency";
import { isValidFazendaSnapshot } from "@/lib/storage-health";

describe("sync-types", () => {
  it("computeBackoffMs grows exponentially capped", () => {
    expect(computeBackoffMs(0)).toBe(1000);
    expect(computeBackoffMs(3)).toBe(8000);
    expect(computeBackoffMs(10)).toBeLessThanOrEqual(30_000);
  });

  it("deriveQueueStatus marks stuck as failed", () => {
    expect(deriveQueueStatus({ tentativas: MAX_AUTO_RETRIES })).toBe("failed");
    expect(deriveQueueStatus({ status: "conflict" })).toBe("conflict");
    expect(deriveQueueStatus({ tentativas: 0 })).toBe("pending");
  });

  it("isStuckItem after max retries", () => {
    expect(isStuckItem({ tentativas: MAX_AUTO_RETRIES })).toBe(true);
    expect(isStuckItem({ tentativas: 1 })).toBe(false);
  });
});

describe("sync-conflict", () => {
  it("detects updated_at mismatch", () => {
    expect(compareUpdatedAt("2024-01-02T10:00:00", "2024-01-01T10:00:00")).toBe(true);
    expect(compareUpdatedAt("2024-01-01T10:00:00", "2024-01-01T10:00:00")).toBe(false);
  });
});

describe("sync-observability", () => {
  it("strips sensitive fields from context", () => {
    const safe = sanitizeSyncContext({
      procedure: "animais.criar",
      brinco: "1234",
      comprador: "João",
      operationId: "op-1",
    });
    expect(safe.procedure).toBe("animais.criar");
    expect(safe.operationId).toBe("op-1");
    expect(safe.brinco).toBeUndefined();
    expect(safe.comprador).toBeUndefined();
  });
});

describe("idempotency", () => {
  it("same payload yields same operationId", () => {
    const fazenda = "faz-1";
    const payload = { brinco: "100", fazenda_id: fazenda };
    const key = buildIdempotencyKey("animais.criar", fazenda, payload);
    const a = buildOperationId("animais.criar", fazenda, payload, key);
    const b = buildOperationId("animais.criar", fazenda, payload, key);
    expect(a).toBe(b);
  });
});

describe("storage-health", () => {
  it("validates snapshot shape", () => {
    expect(isValidFazendaSnapshot({ animais: [], vendas: [], custos: [], pesagens: [] })).toBe(true);
    expect(isValidFazendaSnapshot({ animais: "x" })).toBe(false);
    expect(isValidFazendaSnapshot(null)).toBe(false);
  });
});
