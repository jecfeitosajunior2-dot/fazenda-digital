import { describe, expect, it } from "vitest";
import { mergeNonConflictingFields } from "@/lib/conflict-resolution";

describe("conflict-resolution", () => {
  it("mergeNonConflictingFields preserva campos seguros", () => {
    const server = { observacao: "velha", status: "ativo" };
    const patch = { observacao: "nova", status: "vendido" };
    const merged = mergeNonConflictingFields(server, patch, new Set(["observacao"]));
    expect(merged.observacao).toBe("nova");
    expect(merged.status).toBeUndefined();
  });
});
