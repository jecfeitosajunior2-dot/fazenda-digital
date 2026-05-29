/**
 * Chaves determinísticas para idempotência offline.
 * Mesma operação lógica → mesmo operationId → no máximo um enqueue/flush.
 */

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${k}:${stableStringify(obj[k])}`).join(",")}}`;
}

/** Hash curto determinístico (não criptográfico). */
export function stableHash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) {
    h = (h * 33) ^ input.charCodeAt(i);
  }
  return (h >>> 0).toString(36);
}

/** Extrai campos estáveis do payload por procedure. */
export function buildIdempotencyKey(
  procedure: string,
  fazendaId: string,
  payload: unknown,
): string {
  const p = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;

  switch (procedure) {
    case "animais.criar": {
      const brinco = String(p.brinco ?? "").trim().toLowerCase();
      return `animal:${fazendaId}:${brinco}`;
    }
    case "animais.atualizar":
      return `animal-upd:${p.id ?? ""}`;
    case "animais.excluir":
      return `animal-del:${p.id ?? ""}`;
    case "pesagens.criar":
    case "pesagens.insert": {
      const aid = p.animal_id ?? "";
      const data = p.data ?? "";
      const peso = p.peso ?? "";
      return `pesagem:${fazendaId}:${aid}:${data}:${peso}`;
    }
    case "vendas.criar": {
      return `venda:${fazendaId}:${p.data}:${String(p.comprador ?? "").trim().toLowerCase()}:${p.valor_total}:${p.qtd_cabecas}`;
    }
    case "custos.criar": {
      return `custo:${fazendaId}:${p.data}:${String(p.descricao ?? "").trim().toLowerCase()}:${p.valor}`;
    }
    case "voz.pesagem":
      return `voz-pesagem:${fazendaId}:${p.brinco}:${p.data}:${p.peso_kg}`;
    case "voz.vacina":
      return `voz-vacina:${fazendaId}:${p.brinco ?? ""}:${p.lote_nome ?? ""}:${p.produto}:${p.data}`;
    case "voz.cobertura":
      return `voz-cobertura:${fazendaId}:${p.brinco_matriz}:${p.data}:${p.tipo}`;
    case "lotes.criar":
      return `lote:${fazendaId}:${String(p.nome ?? "").trim().toLowerCase()}`;
    default:
      return `${procedure}:${fazendaId}:${stableHash(stableStringify(p))}`;
  }
}

export function buildOperationId(
  procedure: string,
  fazendaId: string,
  payload: unknown,
  explicitKey?: string,
): string {
  const key = explicitKey ?? buildIdempotencyKey(procedure, fazendaId, payload);
  return `${procedure}::${stableHash(key)}`;
}

export function isLocalTempId(id: string): boolean {
  return id.startsWith("local-");
}

export function makeLocalTempId(prefix: string, operationId: string): string {
  return `local-${prefix}-${stableHash(operationId)}`;
}
