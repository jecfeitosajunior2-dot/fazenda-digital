import type { Pesagem } from "@/types/app-router";

/**
 * Cálculo de Ganho Médio Diário (GMD) entre pesagens consecutivas
 * do mesmo brinco. GMD = (peso_atual - peso_anterior) / dias_decorridos.
 *
 * Retorna null quando não há pesagem anterior válida.
 */
export interface PesagemComGMD extends Pesagem {
  gmd: number | null;          // kg/dia
  diasIntervalo: number | null;
  diferencaKg: number | null;
}

function diasEntre(a: string, b: string): number {
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  return Math.max(1, Math.round((db - da) / 86_400_000));
}

export function calcularGMD(pesagens: Pesagem[]): PesagemComGMD[] {
  // Agrupa por brinco e ordena por data crescente
  const porBrinco = new Map<string, Pesagem[]>();
  for (const p of pesagens) {
    const arr = porBrinco.get(p.brinco) ?? [];
    arr.push(p);
    porBrinco.set(p.brinco, arr);
  }
  for (const arr of porBrinco.values()) {
    arr.sort((a, b) => (a.data < b.data ? -1 : 1));
  }

  // Mapeia cada pesagem ao seu GMD vs a pesagem anterior do mesmo brinco
  const result: PesagemComGMD[] = [];
  for (const arr of porBrinco.values()) {
    arr.forEach((p, i) => {
      const anterior = i > 0 ? arr[i - 1] : null;
      if (!anterior) {
        result.push({ ...p, gmd: null, diasIntervalo: null, diferencaKg: null });
        return;
      }
      const dias = diasEntre(anterior.data, p.data);
      const dif = p.pesoKg - anterior.pesoKg;
      result.push({
        ...p,
        gmd: dif / dias,
        diasIntervalo: dias,
        diferencaKg: dif,
      });
    });
  }
  return result;
}

/** GMD médio de todo o rebanho (média simples dos GMDs disponíveis). */
export function gmdMedio(pesagens: Pesagem[]): number {
  const com = calcularGMD(pesagens).filter((p) => p.gmd !== null);
  if (com.length === 0) return 0;
  return com.reduce((s, p) => s + (p.gmd ?? 0), 0) / com.length;
}
