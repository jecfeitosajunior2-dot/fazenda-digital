import type { AnimalLocal, PesagemLocal, RegistroOperacionalLocal } from "@/lib/local-store";
import type { AplicacaoSanitariaRow, CoberturaRow, VacinaRow } from "@/hooks/useAnimalHistorico";
import { formatarDoseSanitaria } from "@/lib/animal-sanitario";

export type TimelineEventKind =
  | "cadastro"
  | "pesagem"
  | "vacina"
  | "aplicacao"
  | "sanitario"
  | "cobertura"
  | "reproducao"
  | "iatf"
  | "diagnostico"
  | "monta";

export type TimelineEvent = {
  id: string;
  data: string;
  kind: TimelineEventKind;
  titulo: string;
  detalhe?: string;
  status?: string;
};

function registroIncluiAnimal(
  r: RegistroOperacionalLocal,
  animalId: string,
  brinco: string,
): boolean {
  const idsRaw = r.campos.animais_ids;
  if (typeof idsRaw === "string" && idsRaw) {
    if (idsRaw.split(",").filter(Boolean).includes(animalId)) return true;
  }
  const brincoNorm = brinco.trim().toLowerCase();
  if (r.brinco?.toLowerCase().includes(brincoNorm)) return true;
  if (r.titulo?.toLowerCase().includes(brincoNorm)) return true;
  return false;
}

function addIatfEvents(events: TimelineEvent[], animal: AnimalLocal) {
  const push = (
    id: string,
    data: string | null | undefined,
    kind: TimelineEventKind,
    titulo: string,
    detalhe?: string,
    status?: string,
  ) => {
    if (!data) return;
    events.push({ id, data, kind, titulo, detalhe, status });
  };

  if (animal.data_iatf) {
    push(
      "iatf-1",
      animal.data_iatf,
      "iatf",
      "1ª Inseminação (IATF)",
      [
        animal.iatf_touro_nome && `Touro: ${animal.iatf_touro_nome}`,
        animal.iatf_inseminador && `Inseminador: ${animal.iatf_inseminador}`,
      ].filter(Boolean).join(" · ") || undefined,
    );
  }
  if (animal.data_diagnostico1) {
    push(
      "diag-1",
      animal.data_diagnostico1,
      "diagnostico",
      "Diagnóstico 1",
      undefined,
      animal.resultado_diagnostico1 === "prenha" ? "Prenha" : animal.resultado_diagnostico1 === "vazia" ? "Vazia" : undefined,
    );
  }
  if (animal.data_iatf2) {
    push(
      "iatf-2",
      animal.data_iatf2,
      "iatf",
      "2ª Inseminação (Repescagem)",
      [
        animal.iatf2_touro_nome && `Touro: ${animal.iatf2_touro_nome}`,
        animal.iatf2_inseminador && `Inseminador: ${animal.iatf2_inseminador}`,
      ].filter(Boolean).join(" · ") || undefined,
    );
  }
  if (animal.data_diagnostico2) {
    push(
      "diag-2",
      animal.data_diagnostico2,
      "diagnostico",
      "Diagnóstico 2",
      undefined,
      animal.resultado_diagnostico2 === "prenha" ? "Prenha" : animal.resultado_diagnostico2 === "vazia" ? "Vazia" : undefined,
    );
  }
  if (animal.data_monta) {
    push(
      "monta",
      animal.data_monta,
      "monta",
      "Monta natural",
      [
        animal.monta_touro_nome && `Touro: ${animal.monta_touro_nome}`,
        animal.monta_touro_brinco && `Brinco: ${animal.monta_touro_brinco}`,
      ].filter(Boolean).join(" · ") || undefined,
    );
  }
  if (animal.data_diagnostico3) {
    push(
      "diag-3",
      animal.data_diagnostico3,
      "diagnostico",
      "Diagnóstico 3",
      undefined,
      animal.resultado_diagnostico3 === "prenha" ? "Prenha" : animal.resultado_diagnostico3 === "vazia" ? "Vazia" : undefined,
    );
  }
}

export function buildAnimalTimeline(input: {
  animal: AnimalLocal;
  pesagens: PesagemLocal[];
  vacinas: VacinaRow[];
  aplicacoes?: AplicacaoSanitariaRow[];
  coberturas: CoberturaRow[];
  registros: RegistroOperacionalLocal[];
}): TimelineEvent[] {
  const { animal, pesagens, vacinas, aplicacoes = [], coberturas, registros } = input;
  const events: TimelineEvent[] = [];

  events.push({
    id: "cadastro",
    data: animal.created_at.slice(0, 10),
    kind: "cadastro",
    titulo: "Cadastro no rebanho",
    detalhe: `Brinco ${animal.brinco} · ${animal.categoria}`,
  });

  for (const p of pesagens) {
    events.push({
      id: `pesagem-${p.id}`,
      data: p.data,
      kind: "pesagem",
      titulo: `Pesagem — ${p.peso.toLocaleString("pt-BR")} kg`,
      detalhe: p.observacao ?? undefined,
    });
  }

  for (const v of vacinas) {
    const carencia =
      v.carencia_dias > 0
        ? `Carência: ${v.carencia_dias} dia${v.carencia_dias === 1 ? "" : "s"}`
        : undefined;
    events.push({
      id: `vacina-${v.id}`,
      data: v.data,
      kind: "vacina",
      titulo: v.produto,
      detalhe: [v.dose, carencia, v.lote_produto && `Lote ${v.lote_produto}`].filter(Boolean).join(" · ") || undefined,
    });
  }

  for (const a of aplicacoes) {
    events.push({
      id: `apl-${a.id}`,
      data: a.data,
      kind: "aplicacao",
      titulo: a.produto_nome,
      detalhe: [
        formatarDoseSanitaria(a.dose_por_animal, a.unidade),
        a.categoria,
        a.proxima_aplicacao && `Próxima: ${a.proxima_aplicacao}`,
      ].filter(Boolean).join(" · ") || undefined,
      status: a.status,
    });
  }

  for (const r of registros) {
    if (r.modulo === "sanitario" && registroIncluiAnimal(r, animal.id, animal.brinco)) {
      const cat = r.campos.categoria;
      events.push({
        id: `san-${r.id}`,
        data: r.data,
        kind: "sanitario",
        titulo: r.titulo,
        detalhe: typeof cat === "string" && cat ? cat : undefined,
        status: r.status ?? undefined,
      });
    }
    if (r.modulo === "reproducao" && registroIncluiAnimal(r, animal.id, animal.brinco)) {
      const tipo = r.campos.tipo;
      events.push({
        id: `rep-${r.id}`,
        data: r.data,
        kind: "reproducao",
        titulo: r.titulo,
        detalhe: typeof tipo === "string" && tipo ? tipo : undefined,
        status: r.status ?? undefined,
      });
    }
  }

  for (const c of coberturas) {
    events.push({
      id: `cob-${c.id}`,
      data: c.data,
      kind: "cobertura",
      titulo: `Cobertura — ${c.tipo}`,
      detalhe: [
        c.touro_identificacao && `Touro: ${c.touro_identificacao}`,
        c.data_prevista_parto && `Parto previsto`,
      ].filter(Boolean).join(" · ") || undefined,
      status: c.status,
    });
    if (c.data_diagnostico) {
      events.push({
        id: `cob-diag-${c.id}`,
        data: c.data_diagnostico,
        kind: "diagnostico",
        titulo: "Diagnóstico de gestação",
        detalhe: c.touro_identificacao ? `Matriz ${animal.brinco}` : undefined,
        status: c.status,
      });
    }
  }

  addIatfEvents(events, animal);

  return events.sort((a, b) => b.data.localeCompare(a.data));
}

export function filtrarRegistrosSanitario(
  registros: RegistroOperacionalLocal[],
  animalId: string,
  brinco: string,
) {
  return registros
    .filter((r) => r.modulo === "sanitario" && registroIncluiAnimal(r, animalId, brinco))
    .sort((a, b) => b.data.localeCompare(a.data));
}

export function filtrarRegistrosReproducao(
  registros: RegistroOperacionalLocal[],
  animalId: string,
  brinco: string,
) {
  return registros
    .filter((r) => r.modulo === "reproducao" && registroIncluiAnimal(r, animalId, brinco))
    .sort((a, b) => b.data.localeCompare(a.data));
}

export function calcularIdade(dataNascimento: string | null | undefined): string {
  if (!dataNascimento) return "—";
  const nascimento = new Date(`${dataNascimento}T12:00:00`);
  const agora = new Date();
  const meses =
    (agora.getFullYear() - nascimento.getFullYear()) * 12 +
    (agora.getMonth() - nascimento.getMonth());
  if (meses < 0) return "—";
  if (meses < 24) return `${meses} meses`;
  return `${Math.floor(meses / 12)}a ${meses % 12}m`;
}

export function diasCarenciaRestantes(dataVacina: string, carenciaDias: number): number | null {
  if (!carenciaDias || carenciaDias <= 0) return null;
  const fim = new Date(`${dataVacina}T12:00:00`);
  fim.setDate(fim.getDate() + carenciaDias);
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  return Math.ceil((fim.getTime() - hoje.getTime()) / 86_400_000);
}
