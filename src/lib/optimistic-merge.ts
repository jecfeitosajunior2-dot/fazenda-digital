import type {
  AnimalLocal,
  CustoLocal,
  EntitySyncStatus,
  FazendaLocalData,
  PesagemLocal,
  VendaLocal,
} from "@/lib/local-store";
import { isLocalTempId } from "@/lib/idempotency";

export type WithSyncMeta<T> = T & {
  syncStatus?: EntitySyncStatus;
  _operationId?: string;
  _clientRequestId?: string;
};

function brincoKey(brinco: string | null | undefined) {
  return (brinco ?? "").trim().toLowerCase();
}

/** Mescla snapshot do servidor com entidades locais ainda não confirmadas. */
export function mergeServerSnapshotWithPending(
  server: FazendaLocalData,
  localOverlay: FazendaLocalData | null | undefined,
): FazendaLocalData {
  if (!localOverlay) return server;

  const pendingAnimais = localOverlay.animais.filter(
    (a) => isLocalTempId(a.id) || a.syncStatus === "pending",
  );
  const serverBrincos = new Set(server.animais.map((a) => brincoKey(a.brinco)));
  const animaisExtra = pendingAnimais.filter((a) => !serverBrincos.has(brincoKey(a.brinco)));

  const pendingVendas = localOverlay.vendas.filter(
    (v) => isLocalTempId(v.id) || v.syncStatus === "pending",
  );
  const serverVendaIds = new Set(server.vendas.map((v) => v.id));
  const vendasExtra = pendingVendas.filter((v) => !serverVendaIds.has(v.id));

  const pendingCustos = localOverlay.custos.filter(
    (c) => isLocalTempId(c.id) || c.syncStatus === "pending",
  );
  const serverCustoIds = new Set(server.custos.map((c) => c.id));
  const custosExtra = pendingCustos.filter((c) => !serverCustoIds.has(c.id));

  const pendingPesagens = localOverlay.pesagens.filter(
    (p) => isLocalTempId(p.id) || p.syncStatus === "pending",
  );
  const pesagemKeys = new Set(
    server.pesagens.map((p) => `${p.animal_id}|${p.data}|${p.peso}`),
  );
  const pesagensExtra = pendingPesagens.filter(
    (p) => !pesagemKeys.has(`${p.animal_id}|${p.data}|${p.peso}`),
  );

  return {
    ...server,
    animais: [...animaisExtra, ...server.animais],
    vendas: [...vendasExtra, ...server.vendas],
    custos: [...custosExtra, ...server.custos],
    pesagens: [...pesagensExtra, ...server.pesagens],
    marcas: localOverlay.marcas.length > 0 ? localOverlay.marcas : server.marcas,
    registros: server.registros,
    lotes: server.lotes.length > 0 ? server.lotes : localOverlay.lotes,
  };
}

export function markAnimalPending(
  animal: AnimalLocal,
  operationId: string,
  clientRequestId: string,
  tempId: string,
): AnimalLocal {
  return {
    ...animal,
    id: tempId,
    syncStatus: "pending",
    _operationId: operationId,
    _clientRequestId: clientRequestId,
    created_at: animal.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function markVendaPending(
  venda: VendaLocal,
  operationId: string,
  clientRequestId: string,
  tempId: string,
): VendaLocal {
  return {
    ...venda,
    id: tempId,
    syncStatus: "pending",
    _operationId: operationId,
    _clientRequestId: clientRequestId,
  };
}

export function markCustoPending(
  custo: CustoLocal,
  operationId: string,
  clientRequestId: string,
  tempId: string,
): CustoLocal {
  return {
    ...custo,
    id: tempId,
    syncStatus: "pending",
    _operationId: operationId,
    _clientRequestId: clientRequestId,
  };
}

export function markPesagemPending(
  pesagem: PesagemLocal,
  operationId: string,
  clientRequestId: string,
  tempId: string,
): PesagemLocal {
  return {
    ...pesagem,
    id: tempId,
    syncStatus: "pending",
    _operationId: operationId,
    _clientRequestId: clientRequestId,
  };
}
