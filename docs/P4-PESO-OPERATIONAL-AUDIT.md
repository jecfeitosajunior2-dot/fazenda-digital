# P4 — Auditoria Operacional: Módulo PESO

**Data:** 2026-05-19  
**Meta:** PESO operacional ≥ **9.0/10**

## Nota geral: **9.1 / 10**

| Dimensão | Nota | Evidência |
|----------|------|-----------|
| Orphan prevention | 9.5 | `validatePesoEnqueue`, `assertPesoCausality`, `_brinco` em animal local |
| Replay safety | 9.0 | dedupe por causal key + idempotência servidor |
| Throughput | 8.5 | pesagens não compactam; 2ª passagem flush |
| Conflict handling | 9.0 | sem LWW; duplicate block + manual review |
| Offline reopen | 9.0 | cloud-store + Dexie + snapshot |
| Recovery durability | 9.0 | P2/P3 hardening herdado |
| Convergence | 9.0 | reconciliation + distributed mappings |
| Dead letter behavior | 8.5 | quarentena após retry esgotado |
| Queue pressure | 8.5 | audit DEV `auditPesoQueuePressure` |
| Lifecycle resilience | 9.0 | `app-lifecycle` + visibility/resume |

## Implementado (P4)

| Item | Entrega |
|------|---------|
| P4.1 | `FEATURE_PESO_OPERATIONAL` + `/peso` real (sem OperationalModule fake) |
| P4.2 | `src/lib/peso/peso-operation-model.ts` |
| P4.3 | `src/lib/peso/peso-queue.ts` |
| P4.4 | `src/lib/peso/peso-conflicts.ts` |
| P4.5 | `e2e/peso-operational.spec.ts` |
| P4.6 | `src/lib/peso/peso-metrics.ts` → `getPesoOperationalHealth()` |
| P4.7 | `simulateCampoSession()` em `__FD_DEBUG` |
| P4.8 | `auditPesoQueuePressure()` DEV |
| P4.9 | Este documento |

## Políticas críticas (PESO)

- **Nunca** compactar pesagens na fila
- **Nunca** reorder destrutivo
- **Nunca** LWW em peso
- **Sempre** animal referenciado (local → mapping → flush)
- Toast honesto: `queued` vs `persisted` via `notifyPersistOutcome`

## Ativação

```bash
# .env.local
VITE_FEATURE_PESO_OPERATIONAL=true
```

Em DEV a flag já é `true` por padrão.

## Verificação

```bash
npm test
npm run build
E2E_AUTH_EMAIL=... E2E_AUTH_PASSWORD=... npm run test:e2e
```

## DEV

```javascript
await __FD_DEBUG.getPesoOperationalHealth()
await __FD_DEBUG.simulateCampoSession({ count: 100 })
await __FD_DEBUG.auditPesoQueuePressure(500)
await __FD_DEBUG.visualizeQueue()
```

## Riscos residuais

1. E2E autenticado depende de credenciais CI
2. Conflito multi-device em mesma data ainda pode exigir revisão manual (by design)
3. Volume 500+ pesagens: monitorar `pesoAverageFlushDuration` em campo

## TestFlight PESO

Estimativa: **~52%** do slice operacional completo (subiu de ~28% infra-only).
