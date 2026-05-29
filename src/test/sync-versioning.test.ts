import { describe, expect, it } from "vitest";
import {
  buildBaseSnapshot,
  buildBaseSnapshotFromPayload,
} from "@/lib/sync-versioning";

describe("sync-versioning", () => {
  it("buildBaseSnapshot gera versão estável", () => {
    const a = buildBaseSnapshot("2026-05-19T12:00:00.000Z");
    const b = buildBaseSnapshot("2026-05-19T12:00:00.000Z");
    expect(a.baseVersion).toBe(b.baseVersion);
    expect(a.baseUpdatedAt).toBe("2026-05-19T12:00:00");
  });

  it("buildBaseSnapshotFromPayload lê patch", () => {
    const snap = buildBaseSnapshotFromPayload({
      patch: { baseUpdatedAt: "2026-05-19T10:00:00Z", observacao: "x" },
    });
    expect(snap?.baseUpdatedAt).toBe("2026-05-19T10:00:00");
    expect(snap?.baseVersion).toBeTruthy();
  });
});
