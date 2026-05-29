import React, { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Trash2, X, Radio, ScanLine, LineChart, Flame, Calendar, Cake, Pencil, Copy, GitBranch, Layers, Syringe, FileDown, StickyNote, AlertTriangle } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import AnimalDetalhe from "@/components/AnimalDetalhe";
import { HerdGridIcon } from "@/components/icons/CattleIcons";
import { toast } from "@/hooks/use-toast";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { cn } from "@/lib/utils";
import { useRfidReader } from "@/hooks/useRfidReader";
import { formatDateBR, useFazendaLocalData, type AnimalLocal, type AnimalSexoLocal } from "@/lib/local-store";
import SyncPendingBadge from "@/components/SyncPendingBadge";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

const CATEGORIAS = ["Boi", "Vaca", "Novilho", "Novilha", "Bezerro", "Bezerra"];

const RACAS = [
  // Zebuínas (corte) — predominantes no Brasil
  "Nelore",
  "Nelore Mocho",
  "Anelorada",
  "Brahman",
  "Guzerá",
  "Gir",
  "Gir Leiteiro",
  "Tabapuã",
  "Sindi",
  "Indubrasil",
  // Taurinas britânicas/continentais (corte)
  "Angus",
  "Red Angus",
  "Hereford",
  "Braford",
  "Charolês",
  "Limousin",
  "Senepol",
  "Devon",
  "Caracu",
  // Compostas / cruzadas
  "Brangus",
  "Canchim",
  "Bonsmara",
  "Montana",
  // Leiteiras
  "Holandês",
  "Jersey",
  "Pardo Suíço",
  "Girolando",
  // Outras
  "Cruzado",
  "Sem raça definida (SRD)",
];

export default function Rebanho() {
  const { data, addAnimal, removeAnimal, updateAnimal, addMarca, removeMarca, updateMarca, addLote, removeLote, updateLote, addPesagem, isMutating } = useFazendaLocalData();
  const { data: fazendaAtual } = useFazendaAtual();
  const [searchParams, setSearchParams] = useSearchParams();
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("Todos");
  const [somenteComObs, setSomenteComObs] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState<AnimalLocal | null>(null);
  const [confirmarDuplicado, setConfirmarDuplicado] = useState<{ existente: AnimalLocal; payload: Record<string, unknown> } | null>(null);
  const [animalSelecionado, setAnimalSelecionado] = useState<AnimalLocal | null>(null);
  const [novaMarca, setNovaMarca] = useState({ sigla: "", descricao: "" });
  const [marcaPickerOpen, setMarcaPickerOpen] = useState(false);
  const [novoLote, setNovoLote] = useState({ nome: "", descricao: "" });
  const [lotePickerOpen, setLotePickerOpen] = useState(false);
  const [editandoLote, setEditandoLote] = useState<{ id: string; nome: string; descricao: string } | null>(null);
  const [editandoMarca, setEditandoMarca] = useState<{ id: string; sigla: string; descricao: string } | null>(null);
  const [confirmarLote, setConfirmarLote] = useState<{ id: string; nome: string } | null>(null);
  const [confirmarMarca, setConfirmarMarca] = useState<{ id: string; sigla: string } | null>(null);
  const [previewPDF, setPreviewPDF] = useState<{ url: string; nomeArquivo: string; total: number } | null>(null);
  const [form, setForm] = useState({
    brinco: "",
    rfid_brinco: "",
    marca_id: "" as string,
    sexo: "macho" as AnimalSexoLocal,
    categoria: "Boi",
    raca: "Nelore",
    peso_atual: "",
    data_pesagem: new Date().toISOString().slice(0, 10),
    data_nascimento: "",
    cor_pelagem: "",
    lote: "",
    pai_brinco: "",
    pai_nome: "",
    pai_registro: "",
    mae_brinco: "",
    mae_nome: "",
    mae_registro: "",
    status_reprodutivo: "" as "" | "lactante" | "prenha" | "vazia" | "inapta",
    data_protocolo: "",
    iatf: false,
    data_iatf: "",
    iatf_touro_nome: "",
    iatf_touro_registro: "",
    iatf_semen_partida: "",
    iatf_semen_central: "",
    iatf_inseminador: "",
    data_diagnostico1: "",
    resultado_diagnostico1: "" as "" | "prenha" | "vazia",
    data_iatf2: "",
    iatf2_touro_nome: "",
    iatf2_touro_registro: "",
    iatf2_semen_partida: "",
    iatf2_semen_central: "",
    iatf2_inseminador: "",
    data_diagnostico2: "",
    resultado_diagnostico2: "" as "" | "prenha" | "vazia",
    monta_natural: false,
    data_monta: "",
    monta_touro_nome: "",
    monta_touro_brinco: "",
    data_diagnostico3: "",
    resultado_diagnostico3: "" as "" | "prenha" | "vazia",
    observacao: "",
  });

  // Hook RFID — captura leitura via bastão BLE/HID enquanto o form estiver aberto
  const { lastRead, onRead, status: bleStatus, connect, bleAvailable } = useRfidReader();

  useEffect(() => {
    if (!formOpen) return;
    onRead((ev) => {
      const tag = ev.parsed?.canonical ?? ev.raw;
      if (!tag) return;
      setForm((c) => ({ ...c, rfid_brinco: tag, brinco: c.brinco || tag.slice(-6) }));
      toast({ title: "RFID capturado", description: tag });
    });
  }, [formOpen, onRead]);

  // Pré-preenchimento via querystring (vindo de /rfid/leitura)
  useEffect(() => {
    if (searchParams.get("novo") !== "1") return;
    const brincoQs = searchParams.get("brinco");
    const rfidQs = searchParams.get("rfid");
    setFormOpen(true);
    if (brincoQs || rfidQs) {
      setForm((c) => ({
        ...c,
        brinco: brincoQs ?? (rfidQs ? rfidQs.slice(-6) : c.brinco),
        rfid_brinco: rfidQs ?? c.rfid_brinco,
      }));
    }
    if (rfidQs) toast({ title: "RFID vinculado", description: rfidQs });
    const next = new URLSearchParams(searchParams);
    next.delete("novo"); next.delete("brinco"); next.delete("rfid");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const animais = useMemo(() => {
    const term = busca.trim().toLowerCase();
    const filtrados = data.animais.filter((animal) => {
      const matchBusca =
        !term ||
        [animal.brinco, animal.raca, animal.categoria, animal.rfid_brinco]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term));
      const matchCategoria = categoria === "Todos" || animal.categoria === categoria;
      const matchObs = !somenteComObs || !!animal.observacao?.trim();
      return matchBusca && matchCategoria && matchObs;
    });
    // Ordena por número de brinco (crescente). Brincos sem número vão para o fim.
    const numeroBrinco = (b: string | null | undefined) => {
      const m = String(b ?? "").match(/\d+/);
      return m ? parseInt(m[0], 10) : Number.POSITIVE_INFINITY;
    };
    return [...filtrados].sort((a, b) => {
      const na = numeroBrinco(a.brinco);
      const nb = numeroBrinco(b.brinco);
      if (na !== nb) return na - nb;
      return String(a.brinco ?? "").localeCompare(String(b.brinco ?? ""));
    });
  }, [busca, categoria, somenteComObs, data.animais]);

  const pesagensPorAnimal = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.pesagens) map.set(p.animal_id, (map.get(p.animal_id) ?? 0) + 1);
    return map;
  }, [data.pesagens]);

  // Para cada animal: peso da pesagem mais recente + delta vs pesagem anterior.
  // Usamos sempre o histórico (não confiamos em peso_atual, que pode ficar desatualizado).
  const pesoInfoPorAnimal = useMemo(() => {
    const porAnimal = new Map<string, { data: string; peso: number }[]>();
    for (const p of data.pesagens) {
      const arr = porAnimal.get(p.animal_id) ?? [];
      arr.push({ data: p.data, peso: Number(p.peso) });
      porAnimal.set(p.animal_id, arr);
    }
    const out = new Map<string, { peso: number | null; delta: number | null }>();
    for (const [id, arr] of porAnimal) {
      arr.sort((a, b) => a.data.localeCompare(b.data));
      const last = arr[arr.length - 1];
      // Procura a pesagem anterior mais recente que tenha peso DIFERENTE do atual,
      // assim duplicatas (ex.: backfill que repete o último peso) não zeram o delta.
      let prev: { data: string; peso: number } | null = null;
      for (let i = arr.length - 2; i >= 0; i--) {
        if (arr[i].peso !== last.peso) { prev = arr[i]; break; }
      }
      out.set(id, {
        peso: last ? last.peso : null,
        delta: prev ? Number((last.peso - prev.peso).toFixed(1)) : null,
      });
    }
    return out;
  }, [data.pesagens]);

  function sanitizeIsoDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2999 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return value;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.brinco.trim()) {
      toast({ title: "Informe o brinco do animal" });
      return;
    }
    // Evita duplicidade de RFID (ignora o próprio quando editando)
    if (form.rfid_brinco && data.animais.some((a) => a.rfid_brinco === form.rfid_brinco.trim() && a.id !== editandoId)) {
      toast({ title: "RFID já cadastrado em outro animal" });
      return;
    }
    const dataPesagemSan = sanitizeIsoDate(form.data_pesagem);
    const dataNascSan = sanitizeIsoDate(form.data_nascimento);
    if (form.data_nascimento && !dataNascSan) {
      toast({ title: "Data de nascimento inválida", description: "Use o formato dd/mm/aaaa." });
      return;
    }
    const aplicaRepro = form.sexo === "femea" && (form.categoria === "Vaca" || form.categoria === "Novilha");
    const statusRepro = aplicaRepro && form.status_reprodutivo ? form.status_reprodutivo : null;
    const dataIatfSan = aplicaRepro && form.iatf ? sanitizeIsoDate(form.data_iatf) : null;
    const reproPatch = aplicaRepro
      ? {
          iatf: form.iatf,
          data_iatf: dataIatfSan,
          iatf_touro_nome: form.iatf_touro_nome?.trim() || null,
          iatf_touro_registro: form.iatf_touro_registro?.trim() || null,
          iatf_semen_partida: form.iatf_semen_partida?.trim() || null,
          iatf_semen_central: form.iatf_semen_central?.trim() || null,
          iatf_inseminador: form.iatf_inseminador?.trim() || null,
          data_diagnostico1: sanitizeIsoDate(form.data_diagnostico1),
          resultado_diagnostico1: form.resultado_diagnostico1 || null,
          data_iatf2: sanitizeIsoDate(form.data_iatf2),
          iatf2_touro_nome: form.iatf2_touro_nome?.trim() || null,
          iatf2_touro_registro: form.iatf2_touro_registro?.trim() || null,
          iatf2_semen_partida: form.iatf2_semen_partida?.trim() || null,
          iatf2_semen_central: form.iatf2_semen_central?.trim() || null,
          iatf2_inseminador: form.iatf2_inseminador?.trim() || null,
          data_diagnostico2: sanitizeIsoDate(form.data_diagnostico2),
          resultado_diagnostico2: form.resultado_diagnostico2 || null,
          monta_natural: form.monta_natural,
          data_monta: sanitizeIsoDate(form.data_monta),
          monta_touro_nome: form.monta_touro_nome?.trim() || null,
          monta_touro_brinco: form.monta_touro_brinco?.trim() || null,
          data_diagnostico3: sanitizeIsoDate(form.data_diagnostico3),
          resultado_diagnostico3: form.resultado_diagnostico3 || null,
        }
      : {
          iatf: null, data_iatf: null,
          iatf_touro_nome: null, iatf_touro_registro: null, iatf_semen_partida: null, iatf_semen_central: null, iatf_inseminador: null,
          data_diagnostico1: null, resultado_diagnostico1: null,
          data_iatf2: null, iatf2_touro_nome: null, iatf2_touro_registro: null, iatf2_semen_partida: null, iatf2_semen_central: null, iatf2_inseminador: null,
          data_diagnostico2: null, resultado_diagnostico2: null,
          monta_natural: null, data_monta: null, monta_touro_nome: null, monta_touro_brinco: null,
          data_diagnostico3: null, resultado_diagnostico3: null,
        };
    const baseAnimal = {
      brinco: form.brinco.trim(),
      rfid_brinco: form.rfid_brinco?.trim() || null,
      marca_id: form.marca_id || null,
      sexo: form.sexo,
      categoria: form.categoria,
      raca: form.raca,
      peso_atual: form.peso_atual ? Number(form.peso_atual) : null,
      data_pesagem: form.peso_atual ? dataPesagemSan : null,
      data_nascimento: dataNascSan,
      cor_pelagem: form.cor_pelagem || null,
      lote: form.lote?.trim() || null,
      pai_brinco: form.pai_brinco?.trim() || null,
      pai_nome: form.pai_nome?.trim() || null,
      pai_registro: form.pai_registro?.trim() || null,
      mae_brinco: form.mae_brinco?.trim() || null,
      mae_nome: form.mae_nome?.trim() || null,
      mae_registro: form.mae_registro?.trim() || null,
      status_reprodutivo: statusRepro,
      data_protocolo: null,
      observacao: form.observacao?.trim() || null,
      ...reproPatch,
    };
    // Duplicidade de BRINCO ao criar novo: pergunta se quer manter antigo ou substituir
    if (!editandoId) {
      const existente = data.animais.find(
        (a) => String(a.brinco ?? "").trim() === form.brinco.trim(),
      );
      if (existente) {
        setConfirmarDuplicado({ existente, payload: baseAnimal });
        return;
      }
    }
    await finalizarSalvamento(baseAnimal, editandoId);
  }

  function resetForm() {
    setForm((c) => ({
      ...c, brinco: "", rfid_brinco: "", peso_atual: "", observacao: "",
      data_nascimento: "", cor_pelagem: "", lote: "",
      status_reprodutivo: "", data_protocolo: "",
      iatf: false, data_iatf: "",
      iatf_touro_nome: "", iatf_touro_registro: "", iatf_semen_partida: "", iatf_semen_central: "", iatf_inseminador: "",
      data_diagnostico1: "", resultado_diagnostico1: "",
      data_iatf2: "", iatf2_touro_nome: "", iatf2_touro_registro: "", iatf2_semen_partida: "", iatf2_semen_central: "", iatf2_inseminador: "",
      data_diagnostico2: "", resultado_diagnostico2: "",
      monta_natural: false, data_monta: "", monta_touro_nome: "", monta_touro_brinco: "",
      data_diagnostico3: "", resultado_diagnostico3: "",
    }));
    setEditandoId(null);
    setFormOpen(false);
  }

  async function finalizarSalvamento(payload: Record<string, unknown>, idParaAtualizar: string | null) {
    if (idParaAtualizar) {
      const outcome = await updateAnimal(
        idParaAtualizar,
        payload as Parameters<typeof updateAnimal>[1],
      );
      notifyPersistOutcome(outcome, { persistedTitle: "Animal atualizado no servidor" });
    } else {
      const outcome = await addAnimal(payload as Parameters<typeof addAnimal>[0]);
      notifyPersistOutcome(outcome, { persistedTitle: "Animal confirmado no servidor" });
    }
    resetForm();
  }


  function abrirEdicao(animal: AnimalLocal) {
    setEditandoId(animal.id);
    setForm({
      brinco: animal.brinco ?? "",
      rfid_brinco: animal.rfid_brinco ?? "",
      marca_id: animal.marca_id ?? "",
      sexo: animal.sexo,
      categoria: animal.categoria ?? "Boi",
      raca: animal.raca ?? "Nelore",
      peso_atual: animal.peso_atual != null ? String(animal.peso_atual) : "",
      data_pesagem: animal.data_pesagem ?? new Date().toISOString().slice(0, 10),
      data_nascimento: animal.data_nascimento ?? "",
      cor_pelagem: animal.cor_pelagem ?? "",
      lote: animal.lote ?? "",
      pai_brinco: animal.pai_brinco ?? "",
      pai_nome: animal.pai_nome ?? "",
      pai_registro: animal.pai_registro ?? "",
      mae_brinco: animal.mae_brinco ?? "",
      mae_nome: animal.mae_nome ?? "",
      mae_registro: animal.mae_registro ?? "",
      status_reprodutivo: (animal.status_reprodutivo ?? "") as "" | "lactante" | "prenha" | "vazia" | "inapta",
      data_protocolo: animal.data_protocolo ?? "",
      iatf: !!animal.iatf,
      data_iatf: animal.data_iatf ?? "",
      iatf_touro_nome: animal.iatf_touro_nome ?? "",
      iatf_touro_registro: animal.iatf_touro_registro ?? "",
      iatf_semen_partida: animal.iatf_semen_partida ?? "",
      iatf_semen_central: animal.iatf_semen_central ?? "",
      iatf_inseminador: animal.iatf_inseminador ?? "",
      data_diagnostico1: animal.data_diagnostico1 ?? "",
      resultado_diagnostico1: (animal.resultado_diagnostico1 ?? "") as "" | "prenha" | "vazia",
      data_iatf2: animal.data_iatf2 ?? "",
      iatf2_touro_nome: animal.iatf2_touro_nome ?? "",
      iatf2_touro_registro: animal.iatf2_touro_registro ?? "",
      iatf2_semen_partida: animal.iatf2_semen_partida ?? "",
      iatf2_semen_central: animal.iatf2_semen_central ?? "",
      iatf2_inseminador: animal.iatf2_inseminador ?? "",
      data_diagnostico2: animal.data_diagnostico2 ?? "",
      resultado_diagnostico2: (animal.resultado_diagnostico2 ?? "") as "" | "prenha" | "vazia",
      monta_natural: !!animal.monta_natural,
      data_monta: animal.data_monta ?? "",
      monta_touro_nome: animal.monta_touro_nome ?? "",
      monta_touro_brinco: animal.monta_touro_brinco ?? "",
      data_diagnostico3: animal.data_diagnostico3 ?? "",
      resultado_diagnostico3: (animal.resultado_diagnostico3 ?? "") as "" | "prenha" | "vazia",
      observacao: animal.observacao ?? "",
    });
    setFormOpen(true);
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function clonarAnimal(animal: AnimalLocal) {
    setEditandoId(null); // garante que será criado um NOVO animal
    setForm({
      brinco: "", // brinco precisa ser único
      rfid_brinco: "", // RFID também é único
      marca_id: animal.marca_id ?? "",
      sexo: animal.sexo,
      categoria: animal.categoria ?? "Boi",
      raca: animal.raca ?? "Nelore",
      peso_atual: animal.peso_atual != null ? String(animal.peso_atual) : "",
      data_pesagem: new Date().toISOString().slice(0, 10),
      data_nascimento: animal.data_nascimento ?? "",
      cor_pelagem: animal.cor_pelagem ?? "",
      lote: animal.lote ?? "",
      pai_brinco: animal.pai_brinco ?? "",
      pai_nome: animal.pai_nome ?? "",
      pai_registro: animal.pai_registro ?? "",
      mae_brinco: animal.mae_brinco ?? "",
      mae_nome: animal.mae_nome ?? "",
      mae_registro: animal.mae_registro ?? "",
      status_reprodutivo: (animal.status_reprodutivo ?? "") as "" | "lactante" | "prenha" | "vazia" | "inapta",
      data_protocolo: animal.data_protocolo ?? "",
      iatf: !!animal.iatf,
      data_iatf: animal.data_iatf ?? "",
      iatf_touro_nome: animal.iatf_touro_nome ?? "",
      iatf_touro_registro: animal.iatf_touro_registro ?? "",
      iatf_semen_partida: animal.iatf_semen_partida ?? "",
      iatf_semen_central: animal.iatf_semen_central ?? "",
      iatf_inseminador: animal.iatf_inseminador ?? "",
      data_diagnostico1: animal.data_diagnostico1 ?? "",
      resultado_diagnostico1: (animal.resultado_diagnostico1 ?? "") as "" | "prenha" | "vazia",
      data_iatf2: animal.data_iatf2 ?? "",
      iatf2_touro_nome: animal.iatf2_touro_nome ?? "",
      iatf2_touro_registro: animal.iatf2_touro_registro ?? "",
      iatf2_semen_partida: animal.iatf2_semen_partida ?? "",
      iatf2_semen_central: animal.iatf2_semen_central ?? "",
      iatf2_inseminador: animal.iatf2_inseminador ?? "",
      data_diagnostico2: animal.data_diagnostico2 ?? "",
      resultado_diagnostico2: (animal.resultado_diagnostico2 ?? "") as "" | "prenha" | "vazia",
      monta_natural: !!animal.monta_natural,
      data_monta: animal.data_monta ?? "",
      monta_touro_nome: animal.monta_touro_nome ?? "",
      monta_touro_brinco: animal.monta_touro_brinco ?? "",
      data_diagnostico3: animal.data_diagnostico3 ?? "",
      resultado_diagnostico3: (animal.resultado_diagnostico3 ?? "") as "" | "prenha" | "vazia",
      observacao: animal.observacao ?? "",
    });
    setFormOpen(true);
    toast({ title: "Animal clonado", description: "Informe um novo brinco e ajuste o que precisar." });
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function handleCriarMarca() {
    if (!novaMarca.sigla.trim()) {
      toast({ title: "Informe a sigla da marca" });
      return;
    }
    const id = addMarca({ sigla: novaMarca.sigla, descricao: novaMarca.descricao });
    if (id) {
      setForm((c) => ({ ...c, marca_id: id }));
      toast({ title: "Marca de ferro criada" });
    }
    setNovaMarca({ sigla: "", descricao: "" });
  }

  async function handleCriarLote() {
    if (!novoLote.nome.trim()) {
      toast({ title: "Informe o nome do lote" });
      return;
    }
    const id = await addLote({ nome: novoLote.nome, descricao: novoLote.descricao });
    if (id) {
      const lote = (data.lotes.find((l) => l.id === id)?.nome) || novoLote.nome.trim();
      setForm((c) => ({ ...c, lote }));
      toast({ title: "Lote criado" });
    }
    setNovoLote({ nome: "", descricao: "" });
  }

  function gerarPDF() {
    const lista = animais;
    if (lista.length === 0) {
      toast({ title: "Nenhum animal para exportar" });
      return null;
    }
    // A3 paisagem: 1190 x 842 pt — espaço suficiente para todas as colunas
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a3" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    // Grade padronizada: uma única margem rege header, cards, tabela e footer.
    // Toda largura derivada (cards, colunas) é calculada a partir de USABLE_W,
    // garantindo esquadro perfeito independente do conteúdo das células.
    const MARGIN = 30;
    const USABLE_W = pageW - MARGIN * 2;
    const HEADER_H = 73;        // faixa verde (70) + faixa dourada (3)
    const CARDS_Y = 90;
    const CARDS_H = 56;
    const TABLE_START_Y = 175;  // primeira página: header + cards + filtros
    const TABLE_TOP_REPEAT = HEADER_H + 17; // páginas seguintes: header + folga

    const fazNome = fazendaAtual?.nome || "Fazenda";
    const fazLocal = [fazendaAtual?.municipio, fazendaAtual?.uf].filter(Boolean).join(" / ");
    const fazArea = fazendaAtual?.area_ha ? `${Number(fazendaAtual.area_ha).toLocaleString("pt-BR")} ha` : "";
    const hoje = new Date();
    const hojeStr = hoje.toLocaleDateString("pt-BR");
    const hojeHora = hoje.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    // Resumo do rebanho
    const totFemeas = lista.filter((a) => a.sexo === "femea").length;
    const totMachos = lista.length - totFemeas;
    const pesoSoma = lista.reduce((s, a) => s + (Number(a.peso_atual) || 0), 0);
    const pesoMedio = lista.length ? pesoSoma / lista.length : 0;
    const lotesUnicos = new Set(lista.map((a) => a.lote).filter(Boolean)).size;

    function drawHeader(pageNum: number) {
      // Faixa verde topo
      doc.setFillColor(27, 67, 50);
      doc.rect(0, 0, pageW, 70, "F");
      // Faixa dourada decorativa
      doc.setFillColor(201, 162, 39);
      doc.rect(0, 70, pageW, 3, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.text("FAZENDA DIGITAL", MARGIN, 30);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("Relatório Oficial de Rebanho", MARGIN, 47);

      // Lado direito: nome da fazenda
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(fazNome, pageW - MARGIN, 30, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const linha2 = [fazLocal, fazArea].filter(Boolean).join("  ·  ");
      if (linha2) doc.text(linha2, pageW - MARGIN, 47, { align: "right" });
      doc.setFontSize(8);
      doc.text(`Emitido em ${hojeStr} às ${hojeHora}`, pageW - MARGIN, 62, { align: "right" });

      doc.setTextColor(0, 0, 0);

      if (pageNum === 1) {
        // Cards de resumo — distribuídos em grade exata sobre USABLE_W,
        // evitando arredondamentos que quebrariam o esquadro com a tabela.
        const gap = 10;
        const cardW = (USABLE_W - gap * 4) / 5;
        const cards: Array<[string, string]> = [
          ["Total de animais", String(lista.length)],
          ["Fêmeas", String(totFemeas)],
          ["Machos", String(totMachos)],
          ["Peso médio", `${pesoMedio.toFixed(1)} kg`],
          ["Lotes ativos", String(lotesUnicos)],
        ];
        cards.forEach(([label, value], i) => {
          const x = MARGIN + i * (cardW + gap);
          doc.setDrawColor(220, 220, 220);
          doc.setFillColor(245, 248, 246);
          doc.roundedRect(x, CARDS_Y, cardW, CARDS_H, 6, 6, "FD");
          doc.setTextColor(110, 110, 110);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.text(label.toUpperCase(), x + 12, CARDS_Y + 18);
          doc.setTextColor(27, 67, 50);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(18);
          doc.text(value, x + 12, CARDS_Y + 42);
        });
        doc.setTextColor(0, 0, 0);

        // Filtros aplicados
        const filtros: string[] = [];
        if (categoria !== "Todos") filtros.push(`Categoria: ${categoria}`);
        if (busca) filtros.push(`Busca: "${busca}"`);
        if (filtros.length) {
          doc.setFontSize(9);
          doc.setTextColor(90, 90, 90);
          doc.text(`Filtros aplicados — ${filtros.join("  ·  ")}`, MARGIN, CARDS_Y + CARDS_H + 18);
          doc.setTextColor(0, 0, 0);
        }
      }
    }

    function drawFooter(pageNum: number, pageCount: number) {
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(MARGIN, pageH - 30, pageW - MARGIN, pageH - 30);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text(`${fazNome} · Documento gerado por Fazenda Digital`, MARGIN, pageH - 16);
      doc.text(`Página ${pageNum} de ${pageCount}`, pageW - MARGIN, pageH - 16, { align: "right" });
      doc.setTextColor(0, 0, 0);
    }

    const head = [[
      "Brinco", "RFID", "Sexo", "Categoria", "Raça", "Peso (kg)", "Data Pesagem",
      "Nascimento", "Lote", "Cor pelagem", "Pai (brinco)", "Pai (nome)",
      "Mãe (brinco)", "Mãe (nome)", "Status", "Status Repro.", "Observação",
    ]];
    // Mapa lote → descrição para enriquecer a coluna "Lote" no PDF
    // (mesmo padrão usado no card do animal: "01 — Reprodutores").
    const loteDescPorNome = new Map<string, string>(
      data.lotes.map((l) => [l.nome.trim().toLowerCase(), (l.descricao || "").trim()]),
    );
    function formatarLoteCelula(nome: string | null | undefined): string {
      const n = (nome || "").trim();
      if (!n) return "";
      const desc = loteDescPorNome.get(n.toLowerCase());
      return desc ? `${n} — ${desc}` : n;
    }

    const body = lista.map((a) => [
      a.brinco ?? "",
      a.rfid_brinco ?? "",
      a.sexo === "femea" ? "Fêmea" : "Macho",
      a.categoria ?? "",
      a.raca ?? "",
      a.peso_atual != null ? String(a.peso_atual) : "",
      a.data_pesagem ? formatDateBR(a.data_pesagem) : "",
      a.data_nascimento ? formatDateBR(a.data_nascimento) : "",
      formatarLoteCelula(a.lote),
      a.cor_pelagem ?? "",
      a.pai_brinco ?? "",
      a.pai_nome ?? "",
      a.mae_brinco ?? "",
      a.mae_nome ?? "",
      a.status ?? "",
      a.status_reprodutivo ?? "",
      a.observacao ?? "",
    ]);

    // Larguras das colunas somam EXATAMENTE USABLE_W (1130pt em A3 paisagem
    // com MARGIN=30). Isso garante esquadro perfeito da tabela, sem sobras
    // nem cortes, em qualquer página e independente do conteúdo das células.
    const columnStyles: Record<number, { cellWidth: number; halign?: "left" | "center" | "right" }> = {
      0:  { cellWidth: 55,  halign: "center" }, // Brinco
      1:  { cellWidth: 70,  halign: "left"   }, // RFID
      2:  { cellWidth: 42,  halign: "center" }, // Sexo
      3:  { cellWidth: 55,  halign: "center" }, // Categoria
      4:  { cellWidth: 60,  halign: "left"   }, // Raça
      5:  { cellWidth: 50,  halign: "right"  }, // Peso
      6:  { cellWidth: 60,  halign: "center" }, // Data Pesagem
      7:  { cellWidth: 60,  halign: "center" }, // Nascimento
      8:  { cellWidth: 119, halign: "left"   }, // Lote (nome + descrição)
      9:  { cellWidth: 55,  halign: "left"   }, // Cor pelagem
      10: { cellWidth: 55,  halign: "center" }, // Pai brinco
      11: { cellWidth: 82,  halign: "left"   }, // Pai nome
      12: { cellWidth: 55,  halign: "center" }, // Mãe brinco
      13: { cellWidth: 82,  halign: "left"   }, // Mãe nome
      14: { cellWidth: 45,  halign: "center" }, // Status
      15: { cellWidth: 60,  halign: "center" }, // Status Repro.
      16: { cellWidth: 125, halign: "left"   }, // Observação
    }; // soma: 1130 = USABLE_W

    autoTable(doc, {
      head,
      body,
      startY: TABLE_START_Y,
      theme: "grid",
      tableWidth: USABLE_W,
      showHead: "everyPage",
      pageBreak: "auto",
      rowPageBreak: "avoid",
      // "styles" valem para todas as células — mantém o esquadro:
      // mesmo padding, mesma borda, mesma altura mínima de linha.
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        cellPadding: { top: 5, right: 5, bottom: 5, left: 5 },
        overflow: "linebreak",
        valign: "middle",
        halign: "left",
        lineColor: [180, 188, 184],
        lineWidth: 0.5,
        textColor: [40, 40, 40],
        minCellHeight: 22,
      },
      headStyles: {
        fillColor: [27, 67, 50],
        textColor: 255,
        fontStyle: "bold",
        halign: "center",
        valign: "middle",
        fontSize: 7.5,
        cellPadding: { top: 6, right: 5, bottom: 6, left: 5 },
        lineColor: [27, 67, 50],
        lineWidth: 0.5,
        minCellHeight: 24,
      },
      bodyStyles: {
        lineColor: [180, 188, 184],
        lineWidth: 0.5,
      },
      alternateRowStyles: { fillColor: [246, 249, 247] },
      columnStyles,
      // Margens iguais à grade global. `top` é usado nas páginas continuadas
      // (sem cards), por isso fica menor que TABLE_START_Y da primeira página.
      margin: { top: TABLE_TOP_REPEAT, left: MARGIN, right: MARGIN, bottom: 40 },
      didDrawPage: () => {
        const current = (doc as any).internal.getCurrentPageInfo().pageNumber;
        drawHeader(current);
      },
    });

    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      drawFooter(i, pageCount);
    }

    const nomeArquivo = `rebanho_${fazNome.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.pdf`;
    return { doc, nomeArquivo, total: lista.length };
  }

  function abrirPreviaPDF() {
    const r = gerarPDF();
    if (!r) return;
    // datauristring funciona em iframes sandboxed (preview do Lovable)
    const url = r.doc.output("datauristring");
    setPreviewPDF({ url, nomeArquivo: r.nomeArquivo, total: r.total });
  }

  function baixarPreviaPDF() {
    if (!previewPDF) return;
    const a = document.createElement("a");
    a.href = previewPDF.url;
    a.download = previewPDF.nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast({ title: "Relatório baixado", description: `${previewPDF.total} animais exportados.` });
  }

  function fecharPreviaPDF() {
    setPreviewPDF(null);
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground flex items-center justify-between gap-4">
          <div>
            <p className="text-sm opacity-80 font-medium">Gestão do rebanho</p>
            <h1 className="text-3xl font-extrabold leading-tight">Rebanho</h1>
            <p className="text-sm opacity-85 mt-1">{data.animais.length} animais cadastrados</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={abrirPreviaPDF}
              className="h-12 px-4 rounded-xl bg-primary-foreground/15 text-primary-foreground font-bold flex items-center gap-2 border border-primary-foreground/25 hover:bg-primary-foreground/25 transition"
              title="Exportar PDF"
            >
              <FileDown className="w-5 h-5" /> PDF
            </button>
            <button
              onClick={() => setFormOpen(true)}
              disabled={isMutating}
              className="h-12 px-4 rounded-xl bg-gold text-primary font-extrabold flex items-center gap-2 shadow-[var(--shadow-card)] active:scale-[0.98] transition"
            >
              <Plus className="w-5 h-5" /> Novo
            </button>
          </div>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        <div className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por brinco, RFID, raça ou categoria"
              className="form-input pl-10"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {["Todos", ...CATEGORIAS].map((item) => (
              <button
                key={item}
                onClick={() => setCategoria(item)}
                className={cn(
                  "h-9 px-3 rounded-full border text-sm font-semibold whitespace-nowrap transition-colors",
                  categoria === item
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:text-foreground",
                )}
              >
                {item}
              </button>
            ))}
            <button
              onClick={() => setSomenteComObs((v) => !v)}
              aria-pressed={somenteComObs}
              className={cn(
                "h-9 px-3 rounded-full border text-sm font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ml-auto",
                somenteComObs
                  ? "bg-warning text-[hsl(40_80%_18%)] border-warning shadow-[0_2px_8px_-2px_hsl(var(--warning)/0.6)]"
                  : "bg-card text-muted-foreground border-border hover:text-foreground",
              )}
              title="Mostrar apenas animais com observação"
            >
              <AlertTriangle className="w-4 h-4" strokeWidth={2.5} />
              Com observação
            </button>
          </div>
        </div>

        {formOpen && (
          <form onSubmit={handleSubmit} noValidate className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-foreground">{editandoId ? "Editar animal" : "Novo animal"}</h2>
              <button type="button" onClick={() => { setFormOpen(false); setEditandoId(null); }} className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bloco RFID */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-primary font-bold text-sm">
                  <Radio className="w-4 h-4" /> Brinco RFID (opcional)
                </div>
                <span
                  className={cn(
                    "text-[10.5px] font-bold uppercase tracking-wider px-2 py-1 rounded-md",
                    bleStatus === "conectado"
                      ? "bg-success/15 text-success"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  Bastão {bleStatus === "conectado" ? "conectado" : "aguardando"}
                </span>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    className="form-input pl-9 font-mono text-sm"
                    placeholder="Aproxime o bastão ou digite o código FDX-B"
                    value={form.rfid_brinco}
                    onChange={(e) => setForm({ ...form, rfid_brinco: e.target.value })}
                  />
                </div>
                {bleAvailable && bleStatus !== "conectado" && (
                  <button
                    type="button"
                    onClick={() => connect().catch(() => toast({ title: "Falha ao conectar bastão" }))}
                    className="h-11 px-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm whitespace-nowrap"
                  >
                    Conectar
                  </button>
                )}
              </div>
              {lastRead && (
                <p className="text-[11px] text-muted-foreground">
                  Última leitura: <span className="font-mono font-bold">{lastRead.parsed?.canonical ?? lastRead.raw}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="form-input" placeholder="Brinco visual *" value={form.brinco} onChange={(e) => setForm({ ...form, brinco: e.target.value })} />
              <select className="form-input" value={form.raca} onChange={(e) => setForm({ ...form, raca: e.target.value })}>
                <optgroup label="Zebuínas (corte)">
                  {["Nelore","Nelore Mocho","Anelorada","Brahman","Guzerá","Gir","Gir Leiteiro","Tabapuã","Sindi","Indubrasil"].map((r) => <option key={r}>{r}</option>)}
                </optgroup>
                <optgroup label="Taurinas (corte)">
                  {["Angus","Red Angus","Hereford","Braford","Charolês","Limousin","Senepol","Devon","Caracu"].map((r) => <option key={r}>{r}</option>)}
                </optgroup>
                <optgroup label="Compostas / cruzadas">
                  {["Brangus","Canchim","Bonsmara","Montana"].map((r) => <option key={r}>{r}</option>)}
                </optgroup>
                <optgroup label="Leiteiras">
                  {["Holandês","Jersey","Pardo Suíço","Girolando"].map((r) => <option key={r}>{r}</option>)}
                </optgroup>
                <optgroup label="Outras">
                  {["Cruzado","Sem raça definida (SRD)"].map((r) => <option key={r}>{r}</option>)}
                </optgroup>
              </select>
              <select className="form-input" value={form.categoria} onChange={(e) => {
                const cat = e.target.value;
                const femeaForcada = cat === "Vaca" || cat === "Novilha" || cat === "Bezerra";
                const machoForcado = cat === "Boi" || cat === "Novilho" || cat === "Bezerro";
                setForm((c) => ({
                  ...c,
                  categoria: cat,
                  sexo: femeaForcada ? "femea" : machoForcado ? "macho" : c.sexo,
                }));
              }}>
                {CATEGORIAS.map((item) => <option key={item}>{item}</option>)}
              </select>
              <select className="form-input" value={form.sexo} onChange={(e) => setForm({ ...form, sexo: e.target.value as AnimalSexoLocal })}>
                <option value="macho">Macho</option>
                <option value="femea">Fêmea</option>
              </select>
            </div>

            {/* Cor da pelagem */}
            <select
              className="form-input"
              value={form.cor_pelagem}
              onChange={(e) => setForm({ ...form, cor_pelagem: e.target.value })}
            >
              <option value="">Cor da pelagem</option>
              {CORES_PELAGEM.map((c) => (
                <option key={c.nome} value={c.nome}>{c.nome}</option>
              ))}
            </select>

            {/* Status reprodutivo + IATF — só para fêmeas em idade reprodutiva */}
            {/* Bloco LOTE — mesmo padrão da Marca de ferro */}
            <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <Layers className="w-4 h-4 text-primary" /> Lote
                </div>
                <button
                  type="button"
                  onClick={() => setLotePickerOpen((v) => !v)}
                  aria-label={lotePickerOpen ? "Fechar criação de lote" : "Criar novo lote"}
                  className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center text-white font-extrabold shadow-md ring-2 ring-success/30 transition-transform hover:scale-105 active:scale-95",
                    lotePickerOpen ? "bg-danger rotate-45" : "bg-success",
                  )}
                >
                  <Plus className="w-5 h-5" strokeWidth={3} />
                </button>
              </div>

              {data.lotes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhum lote cadastrado. Crie o primeiro lote abaixo para reaproveitar nos próximos lançamentos.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, lote: "" })}
                    className={cn(
                      "h-9 px-3 rounded-full border text-xs font-bold transition-colors",
                      !form.lote
                        ? "bg-foreground text-background border-foreground"
                        : "bg-card text-muted-foreground border-border",
                    )}
                  >
                    Sem lote
                  </button>
                  {data.lotes.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setForm({ ...form, lote: l.nome })}
                      className={cn(
                        "h-9 px-3 rounded-full border text-xs font-extrabold tracking-wider transition-colors flex items-center gap-1.5",
                        form.lote === l.nome
                          ? "bg-[hsl(18_85%_55%)] text-white border-[hsl(18_85%_55%)] shadow-sm"
                          : "bg-card text-foreground border-border hover:border-[hsl(18_85%_55%)]/60",
                      )}
                      title={l.descricao || l.nome}
                    >
                      <Layers className="w-3 h-3" /> {l.nome}
                    </button>
                  ))}
                </div>
              )}

              {lotePickerOpen && (
                <div className="pt-2 border-t border-primary/15 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr_auto] gap-2">
                    <input
                      className="form-input"
                      placeholder="Nome (ex.: Lote 01)"
                      maxLength={40}
                      value={novoLote.nome}
                      onChange={(e) => setNovoLote({ ...novoLote, nome: e.target.value })}
                    />
                    <input
                      className="form-input"
                      placeholder="Descrição (opcional)"
                      value={novoLote.descricao}
                      onChange={(e) => setNovoLote({ ...novoLote, descricao: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={handleCriarLote}
                      className="h-11 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-sm whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 inline -mt-0.5" /> Criar
                    </button>
                  </div>
                  {data.lotes.length > 0 && (
                    <ul className="space-y-1.5">
                      {data.lotes.map((l) => {
                        const emEdicao = editandoLote?.id === l.id;
                        return (
                        <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-card border border-border">
                          {emEdicao ? (
                            <>
                              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  className="form-input h-9"
                                  placeholder="Nome"
                                  value={editandoLote!.nome}
                                  onChange={(e) => setEditandoLote({ ...editandoLote!, nome: e.target.value })}
                                />
                                <input
                                  className="form-input h-9"
                                  placeholder="Descrição"
                                  value={editandoLote!.descricao}
                                  onChange={(e) => setEditandoLote({ ...editandoLote!, descricao: e.target.value })}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!editandoLote!.nome.trim()) {
                                    toast({ title: "Informe o nome do lote" });
                                    return;
                                  }
                                  updateLote(editandoLote!.id, { nome: editandoLote!.nome, descricao: editandoLote!.descricao });
                                  setEditandoLote(null);
                                  toast({ title: "Lote atualizado" });
                                }}
                                className="h-9 px-3 rounded-lg bg-success text-white text-xs font-bold"
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditandoLote(null)}
                                className="w-8 h-8 rounded-lg bg-muted text-foreground flex items-center justify-center"
                                aria-label="Cancelar edição"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <span className="font-extrabold text-foreground">{l.nome}</span>
                                {l.descricao && (
                                  <span className="text-xs text-muted-foreground ml-2 truncate">{l.descricao}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditandoLote({ id: l.id, nome: l.nome, descricao: l.descricao || "" })}
                                className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20"
                                aria-label="Editar lote"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmarLote({ id: l.id, nome: l.nome })}
                                className="w-8 h-8 rounded-lg bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20"
                                aria-label="Excluir lote"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Bloco MARCA DE FERRO */}
            <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <Flame className="w-4 h-4 text-primary" /> Marca de ferro
                </div>
                <button
                  type="button"
                  onClick={() => setMarcaPickerOpen((v) => !v)}
                  aria-label={marcaPickerOpen ? "Fechar criação de marca" : "Criar nova marca"}
                  className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center text-white font-extrabold shadow-md ring-2 ring-success/30 transition-transform hover:scale-105 active:scale-95",
                    marcaPickerOpen ? "bg-danger rotate-45" : "bg-success",
                  )}
                >
                  <Plus className="w-5 h-5" strokeWidth={3} />
                </button>
              </div>

              {data.marcas.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhuma marca cadastrada. Crie a primeira sigla do seu ferro abaixo.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, marca_id: "" })}
                    className={cn(
                      "h-9 px-3 rounded-full border text-xs font-bold transition-colors",
                      !form.marca_id
                        ? "bg-foreground text-background border-foreground"
                        : "bg-card text-muted-foreground border-border",
                    )}
                  >
                    Sem marca
                  </button>
                  {data.marcas.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setForm({ ...form, marca_id: m.id })}
                      className={cn(
                        "h-9 px-3 rounded-full border text-xs font-extrabold tracking-wider transition-colors flex items-center gap-1.5",
                        form.marca_id === m.id
                          ? "bg-[hsl(18_85%_55%)] text-white border-[hsl(18_85%_55%)] shadow-sm"
                          : "bg-card text-foreground border-border hover:border-[hsl(18_85%_55%)]/60",
                      )}
                      title={m.descricao || m.sigla}
                    >
                      <Flame className="w-3 h-3" /> {m.sigla}
                    </button>
                  ))}
                </div>
              )}

              {marcaPickerOpen && (
                <div className="pt-2 border-t border-primary/15 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-2">
                    <input
                      className="form-input uppercase font-mono font-bold"
                      placeholder="Sigla"
                      maxLength={8}
                      value={novaMarca.sigla}
                      onChange={(e) => setNovaMarca({ ...novaMarca, sigla: e.target.value.toUpperCase() })}
                    />
                    <input
                      className="form-input"
                      placeholder="Descrição (opcional)"
                      value={novaMarca.descricao}
                      onChange={(e) => setNovaMarca({ ...novaMarca, descricao: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={handleCriarMarca}
                      className="h-11 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-sm whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 inline -mt-0.5" /> Criar
                    </button>
                  </div>
                  {data.marcas.length > 0 && (
                    <ul className="space-y-1.5">
                      {data.marcas.map((m) => {
                        const emEdicao = editandoMarca?.id === m.id;
                        return (
                        <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-card border border-border">
                          {emEdicao ? (
                            <>
                              <div className="flex-1 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2">
                                <input
                                  className="form-input h-9 uppercase font-mono font-bold"
                                  placeholder="Sigla"
                                  maxLength={8}
                                  value={editandoMarca!.sigla}
                                  onChange={(e) => setEditandoMarca({ ...editandoMarca!, sigla: e.target.value.toUpperCase() })}
                                />
                                <input
                                  className="form-input h-9"
                                  placeholder="Descrição"
                                  value={editandoMarca!.descricao}
                                  onChange={(e) => setEditandoMarca({ ...editandoMarca!, descricao: e.target.value })}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!editandoMarca!.sigla.trim()) {
                                    toast({ title: "Informe a sigla da marca" });
                                    return;
                                  }
                                  updateMarca(editandoMarca!.id, { sigla: editandoMarca!.sigla, descricao: editandoMarca!.descricao });
                                  setEditandoMarca(null);
                                  toast({ title: "Marca atualizada" });
                                }}
                                className="h-9 px-3 rounded-lg bg-success text-white text-xs font-bold"
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditandoMarca(null)}
                                className="w-8 h-8 rounded-lg bg-muted text-foreground flex items-center justify-center"
                                aria-label="Cancelar edição"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <span className="font-extrabold text-foreground font-mono">{m.sigla}</span>
                                {m.descricao && (
                                  <span className="text-xs text-muted-foreground ml-2 truncate">{m.descricao}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditandoMarca({ id: m.id, sigla: m.sigla, descricao: m.descricao || "" })}
                                className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20"
                                aria-label="Editar marca"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmarMarca({ id: m.id, sigla: m.sigla })}
                                className="w-8 h-8 rounded-lg bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20"
                                aria-label="Excluir marca"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Bloco GENEALOGIA (pai e mãe) */}
            <GenealogiaCard
              pai={{
                brinco: form.pai_brinco,
                nome: form.pai_nome,
                registro: form.pai_registro,
                // Sempre usar updater funcional: o picker chama onBrinco + onNome no mesmo
                // tick, e o spread sobre `form` "stale" descartava o brinco recém-setado,
                // fazendo o ParentBlock cair em estado "externo" mesmo após escolher do rebanho.
                onBrinco: (v) => setForm((f) => ({ ...f, pai_brinco: v })),
                onNome: (v) => setForm((f) => ({ ...f, pai_nome: v })),
                onRegistro: (v) => setForm((f) => ({ ...f, pai_registro: v })),
              }}
              mae={{
                brinco: form.mae_brinco,
                nome: form.mae_nome,
                registro: form.mae_registro,
                onBrinco: (v) => setForm((f) => ({ ...f, mae_brinco: v })),
                onNome: (v) => setForm((f) => ({ ...f, mae_nome: v })),
                onRegistro: (v) => setForm((f) => ({ ...f, mae_registro: v })),
              }}
              raca={form.raca}
              animaisExistentes={data.animais}
            />

            {/* Bloco PESAGEM (data + peso juntos) */}
            <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3 space-y-2">
              <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                <Calendar className="w-4 h-4 text-primary" /> Pesagem do lançamento
              </div>
              <p className="text-[11px] text-muted-foreground -mt-1">
                Data em que o gado foi pesado e o peso registrado nesta entrada.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  className="form-input"
                  type="date"
                  value={form.data_pesagem}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setForm({ ...form, data_pesagem: e.target.value })}
                />
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="Peso atual (kg)"
                  value={form.peso_atual}
                  onChange={(e) => setForm({ ...form, peso_atual: e.target.value })}
                />
              </div>
            </div>

            {/* Bloco NASCIMENTO (opcional) */}
            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                <Cake className="w-4 h-4 text-secondary-brand" /> Nascimento do animal
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold ml-1">opcional</span>
              </div>
              <p className="text-[11px] text-muted-foreground -mt-1">
                Use apenas se souber a data exata do nascimento — independe da pesagem.
              </p>
              <input
                className="form-input"
                type="date"
                value={form.data_nascimento}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setForm({ ...form, data_nascimento: e.target.value })}
              />
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                <StickyNote className="w-4 h-4 text-secondary-brand" /> Observação
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold ml-1">opcional</span>
              </div>
              <p className="text-[11px] text-muted-foreground -mt-1">
                Anote algo sobre o animal — temperamento, defeito, marca, histórico. Aparecerá um alerta no card no rebanho.
              </p>
              <textarea className="form-input h-24 py-3" placeholder="Ex.: Valente, escapou do curral, mancando da pata traseira..." value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
            </div>
            <button
              disabled={isMutating}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors disabled:opacity-70"
            >
              {isMutating ? "Salvando..." : editandoId ? "Salvar alterações" : "Salvar animal"}
            </button>
          </form>
        )}

        <div className="space-y-3">
          {animais.length === 0 ? (
            <EmptyState icon={<HerdGridIcon size={44} />} title="Nenhum animal encontrado" message="Cadastre o primeiro animal para começar a montar o rebanho." />
          ) : animais.map((animal) => {
            const qtdPesagens = pesagensPorAnimal.get(animal.id) ?? 0;
            return (
              <article key={animal.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-center gap-3">
                <button
                  onClick={() => setAnimalSelecionado(animal)}
                  className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 hover:bg-primary/15 transition-colors"
                  aria-label="Abrir ficha do animal"
                >
                  <HerdGridIcon size={26} strokeWidth={1.6} />
                </button>
                <button
                  onClick={() => setAnimalSelecionado(animal)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-foreground">Brinco {animal.brinco}</h3>
                    <SyncPendingBadge syncStatus={animal.syncStatus} id={animal.id} />
                    <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold text-[11px] font-bold">{animal.categoria}</span>
                    {animal.rfid_brinco && (
                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold inline-flex items-center gap-1">
                        <Radio className="w-3 h-3" /> RFID
                      </span>
                    )}
                    {animal.lote && (() => {
                      const loteObj = data.lotes.find((l) => l.nome.trim().toLowerCase() === animal.lote?.trim().toLowerCase());
                      const loteLabel = loteObj?.descricao ? `${animal.lote} — ${loteObj.descricao}` : animal.lote;
                      return (
                        <span
                          className="px-2 py-0.5 rounded-full bg-secondary-brand/15 text-secondary-brand text-[11px] font-extrabold inline-flex items-center gap-1 max-w-[220px]"
                          title={loteLabel ?? ""}
                        >
                          <Layers className="w-3 h-3 shrink-0" />
                          <span className="truncate">{loteLabel}</span>
                        </span>
                      );
                    })()}
                    {animal.marca_id && (() => {
                      const m = data.marcas.find((x) => x.id === animal.marca_id);
                      return m ? (
                        <span className="px-2 py-0.5 rounded-full bg-[hsl(18_85%_55%)]/15 text-[hsl(18_85%_45%)] text-[11px] font-extrabold inline-flex items-center gap-1 font-mono">
                          <Flame className="w-3 h-3" /> {m.sigla}
                        </span>
                      ) : null;
                    })()}
                    {animal.status_reprodutivo && (() => {
                      const map = {
                        lactante: { dot: "bg-pink-500", label: "Lactante", cls: "bg-pink-500/10 text-pink-700" },
                        prenha: { dot: "bg-success", label: "Prenha", cls: "bg-success/10 text-success" },
                        vazia: { dot: "bg-yellow-400", label: "Vazia", cls: "bg-yellow-400/15 text-[hsl(40_70%_30%)]" },
                        inapta: { dot: "bg-danger", label: "Inapta", cls: "bg-danger/10 text-danger" },
                      } as const;
                      const s = map[animal.status_reprodutivo];
                      if (!s) return null;
                      return (
                        <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5", s.cls)}>
                          <span className={cn("w-2 h-2 rounded-full", s.dot)} /> {s.label}
                        </span>
                      );
                    })()}
                    {animal.iatf && (
                      <span className="px-2 py-0.5 rounded-full bg-gold/15 text-[hsl(40_70%_30%)] text-[11px] font-bold inline-flex items-center gap-1">
                        <Syringe className="w-3 h-3" /> IATF{animal.data_iatf ? ` · ${formatDateBR(animal.data_iatf)}` : ""}
                      </span>
                    )}
                    {animal.observacao?.trim() && (
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning text-[hsl(40_80%_18%)] text-[11px] font-extrabold uppercase tracking-wide ring-2 ring-warning/40 shadow-[0_4px_12px_-2px_hsl(var(--warning)/0.6)] animate-pulse"
                        title={animal.observacao}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2.8} fill="currentColor" fillOpacity={0.15} />
                        Observação
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
                    <span>
                      {animal.raca || "Sem raça"} · {animal.sexo === "macho" ? "Macho" : "Fêmea"} ·{" "}
                      {(() => {
                        const info = pesoInfoPorAnimal.get(animal.id);
                        const peso = info?.peso ?? animal.peso_atual ?? null;
                        return peso != null ? `${peso} kg` : "Sem peso";
                      })()}
                    </span>
                    {(() => {
                      const info = pesoInfoPorAnimal.get(animal.id);
                      if (!info || info.delta == null) return null;
                      const positivo = info.delta >= 0;
                      return (
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums",
                            positivo ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
                          )}
                          title="Variação em relação à pesagem anterior"
                        >
                          {positivo ? "+" : ""}{info.delta.toFixed(1).replace(".", ",")} kg
                        </span>
                      );
                    })()}
                  </p>
                  {animal.data_nascimento && <p className="text-xs text-muted-foreground mt-1">Nascimento: {formatDateBR(animal.data_nascimento)}</p>}
                </button>
                <div className="flex flex-col gap-2 shrink-0">
                  <button
                    onClick={() => abrirEdicao(animal)}
                    className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/15 transition-colors"
                    aria-label="Editar animal"
                    title="Editar animal"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => clonarAnimal(animal)}
                    className="w-10 h-10 rounded-xl bg-secondary-brand/15 text-secondary-brand flex items-center justify-center hover:bg-secondary-brand/25 transition-colors"
                    aria-label="Clonar animal"
                    title="Clonar animal — cria um novo já com as informações deste"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmarExclusao(animal)}
                    className="w-10 h-10 rounded-xl bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/15 transition-colors"
                    aria-label="Excluir animal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {animalSelecionado && (
        <AnimalDetalhe animal={animalSelecionado} onClose={() => setAnimalSelecionado(null)} />
      )}

      <AlertDialog open={!!confirmarExclusao} onOpenChange={(open) => !open && setConfirmarExclusao(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza que quer excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmarExclusao && (
                <>
                  O animal <strong>Brinco {confirmarExclusao.brinco}</strong> será removido junto com todo
                  o histórico de pesagens vinculado. Essa ação não pode ser desfeita.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-danger-foreground hover:bg-danger/90"
              onClick={() => {
                if (confirmarExclusao) {
                  removeAnimal(confirmarExclusao.id);
                  toast({ title: "Animal excluído" });
                }
                setConfirmarExclusao(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação — BRINCO duplicado ao criar novo cadastro */}
      <AlertDialog open={!!confirmarDuplicado} onOpenChange={(open) => !open && setConfirmarDuplicado(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-warning" />
              Brinco já cadastrado
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              {confirmarDuplicado ? (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    Já existe um animal com o brinco{" "}
                    <strong className="text-foreground">#{confirmarDuplicado.existente.brinco}</strong>
                    {confirmarDuplicado.existente.categoria ? ` (${confirmarDuplicado.existente.categoria})` : ""}.
                  </p>
                  <p>O que você deseja fazer?</p>
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    <li><strong className="text-foreground">Manter antigo</strong>: cancela este cadastro e preserva o animal existente.</li>
                    <li><strong className="text-foreground">Substituir</strong>: sobrescreve o cadastro antigo com os novos dados (histórico de pesagens é preservado).</li>
                  </ul>
                </div>
              ) : <span />}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-muted text-foreground hover:bg-muted/80"
              onClick={() => {
                setConfirmarDuplicado(null);
                resetForm();
                toast({ title: "Cadastro antigo mantido" });
              }}
            >
              Manter antigo
            </AlertDialogAction>
            <AlertDialogAction
              className="bg-warning text-[hsl(40_80%_18%)] hover:bg-warning/90"
              onClick={async () => {
                if (!confirmarDuplicado) return;
                const { existente, payload } = confirmarDuplicado;
                setConfirmarDuplicado(null);
                await finalizarSalvamento(payload, existente.id);
              }}
            >
              Substituir pelo novo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação — excluir LOTE */}
      <AlertDialog open={!!confirmarLote} onOpenChange={(open) => !open && setConfirmarLote(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza que quer excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmarLote && (
                <>
                  O lote <strong>{confirmarLote.nome}</strong> será removido. Os animais vinculados ficarão sem lote, mas não serão excluídos.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                if (confirmarLote) {
                  removeLote(confirmarLote.id);
                  toast({ title: "Lote excluído" });
                  setConfirmarLote(null);
                }
              }}
            >
              Excluir lote
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação — excluir MARCA */}
      <AlertDialog open={!!confirmarMarca} onOpenChange={(open) => !open && setConfirmarMarca(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza que quer excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmarMarca && (
                <>
                  A marca <strong>{confirmarMarca.sigla}</strong> será removida. Os animais marcados com ela ficarão sem marca, mas não serão excluídos.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                if (confirmarMarca) {
                  removeMarca(confirmarMarca.id);
                  toast({ title: "Marca excluída" });
                  setConfirmarMarca(null);
                }
              }}
            >
              Excluir marca
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* FAB — Novo animal (fixo, acima do BottomNav) */}
      {!formOpen && (
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          aria-label="Novo animal"
          className="fixed right-5 z-40 w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-[0_10px_24px_-8px_hsl(var(--primary)/0.55)] ring-4 ring-primary/15 hover:bg-primary-light active:scale-95 transition-all"
          style={{ bottom: "calc(80px + env(safe-area-inset-bottom))" }}
        >
          <Plus className="w-7 h-7" strokeWidth={2.6} />
        </button>
      )}

      <BottomNav />

      {previewPDF && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-2 sm:p-4"
          onClick={fecharPreviaPDF}
        >
          <div
            className="bg-card w-full max-w-6xl h-[92vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-card">
              <div className="min-w-0">
                <h3 className="font-extrabold text-foreground truncate">Prévia do relatório</h3>
                <p className="text-xs text-muted-foreground truncate">
                  {previewPDF.total} animais · {previewPDF.nomeArquivo}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={baixarPreviaPDF}
                  className="h-10 px-4 rounded-xl bg-primary text-primary-foreground font-bold flex items-center gap-2 hover:bg-primary/90 transition"
                >
                  <FileDown className="w-4 h-4" /> Baixar PDF
                </button>
                <button
                  onClick={fecharPreviaPDF}
                  className="h-10 w-10 rounded-xl bg-muted text-foreground flex items-center justify-center hover:bg-muted/70 transition"
                  aria-label="Fechar prévia"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              src={previewPDF.url}
              title="Prévia do relatório de rebanho"
              className="flex-1 w-full bg-muted"
            />
          </div>
        </div>
      )}

    </main>
  );
}

/* ──────────────── Cor da pelagem ──────────────── */

const CORES_PELAGEM: { nome: string; hex: string; ring?: string }[] = [
  { nome: "Branco",      hex: "#F5F5F0" },
  { nome: "Cinza",       hex: "#9CA3AF" },
  { nome: "Bege",        hex: "#D9C5A0" },
  { nome: "Caramelo",    hex: "#C68E4A" },
  { nome: "Vermelho",    hex: "#A0411E" },
  { nome: "Marrom",      hex: "#5E3A1E" },
  { nome: "Preto",       hex: "#1A1A1A" },
  { nome: "Malhado P&B", hex: "linear-gradient(135deg,#1A1A1A 50%,#F5F5F0 50%)" },
  { nome: "Malhado V&B", hex: "linear-gradient(135deg,#A0411E 50%,#F5F5F0 50%)" },
  { nome: "Pampa",       hex: "linear-gradient(135deg,#5E3A1E 50%,#F5F5F0 50%)" },
];

function CorPelagemPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-foreground font-bold text-sm">
          <span
            className="w-4 h-4 rounded-full border border-foreground/20"
            style={{
              background: value
                ? CORES_PELAGEM.find((c) => c.nome === value)?.hex ?? "transparent"
                : "conic-gradient(#A0411E,#1A1A1A,#F5F5F0,#C68E4A,#A0411E)",
            }}
          />
          Cor da pelagem
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
          >
            Limpar
          </button>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground -mt-1">
        Selecione a pelagem predominante do animal — ajuda na identificação visual no campo.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        {CORES_PELAGEM.map((c) => {
          const ativo = value === c.nome;
          return (
            <button
              key={c.nome}
              type="button"
              onClick={() => onChange(c.nome)}
              aria-pressed={ativo}
              className={cn(
                "h-9 px-3 rounded-full border text-xs font-extrabold tracking-wider transition-colors flex items-center gap-2 min-h-[40px]",
                ativo
                  ? "bg-[hsl(18_85%_55%)] text-white border-[hsl(18_85%_55%)] shadow-sm"
                  : "bg-card text-foreground border-border hover:border-[hsl(18_85%_55%)]/60",
              )}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-foreground/15 shrink-0"
                style={{ background: c.hex }}
                aria-hidden="true"
              />
              {c.nome}
            </button>
          );
        })}
      </div>
      {value && (
        <p className="text-[11px] font-bold text-primary pt-1">
          Selecionada: <span className="text-foreground">{value}</span>
        </p>
      )}
    </div>
  );
}

/* ──────────────── Genealogia (Pai e Mãe) ──────────────── */

type ParentField = {
  brinco: string;
  nome: string;
  registro: string;
  onBrinco: (v: string) => void;
  onNome: (v: string) => void;
  onRegistro: (v: string) => void;
};

function calcularIdade(nasc?: string | null): string | null {
  if (!nasc) return null;
  const d = new Date(nasc);
  if (Number.isNaN(d.getTime())) return null;
  const meses = Math.max(
    0,
    Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24 * 30.4375)),
  );
  if (meses < 24) return `${meses} m`;
  const anos = Math.floor(meses / 12);
  const rest = meses % 12;
  return rest === 0 ? `${anos} a` : `${anos}a ${rest}m`;
}

function GenealogiaCard({
  pai, mae, raca, animaisExistentes,
}: {
  pai: ParentField;
  mae: ParentField;
  raca: string;
  animaisExistentes: AnimalLocal[];
}) {
  const machosCadastrados = useMemo(
    () => animaisExistentes.filter((a) => a.sexo === "macho"),
    [animaisExistentes],
  );
  const femeasCadastradas = useMemo(
    () => animaisExistentes.filter((a) => a.sexo === "femea"),
    [animaisExistentes],
  );

  const paiAnimal = useMemo(
    () => (pai.brinco ? machosCadastrados.find((a) => a.brinco === pai.brinco) ?? null : null),
    [pai.brinco, machosCadastrados],
  );
  const maeAnimal = useMemo(
    () => (mae.brinco ? femeasCadastradas.find((a) => a.brinco === mae.brinco) ?? null : null),
    [mae.brinco, femeasCadastradas],
  );

  // Detecção de consanguinidade: pai e mãe compartilham ascendente direto
  const consanguinidade = useMemo<{ tipo: string; detalhe: string } | null>(() => {
    if (!paiAnimal || !maeAnimal) return null;
    if (paiAnimal.id === maeAnimal.id) return { tipo: "Mesmo animal", detalhe: "Pai e mãe não podem ser o mesmo animal." };
    const paiPai = paiAnimal.pai_brinco?.trim() || null;
    const paiMae = paiAnimal.mae_brinco?.trim() || null;
    const maePai = maeAnimal.pai_brinco?.trim() || null;
    const maeMae = maeAnimal.mae_brinco?.trim() || null;
    if (paiPai && maePai && paiPai === maePai) return { tipo: "Meio-irmãos", detalhe: `Compartilham o mesmo pai (brinco ${paiPai}).` };
    if (paiMae && maeMae && paiMae === maeMae) return { tipo: "Meio-irmãos", detalhe: `Compartilham a mesma mãe (brinco ${paiMae}).` };
    if (paiAnimal.brinco === maeMae) return { tipo: "Pai × filha", detalhe: "O reprodutor é pai da matriz selecionada." };
    if (maeAnimal.brinco === paiMae) return { tipo: "Mãe × filho", detalhe: "A matriz é mãe do reprodutor selecionado." };
    return null;
  }, [paiAnimal, maeAnimal]);

  const linhagem = [
    paiAnimal ? `♂ ${paiAnimal.brinco}` : pai.brinco ? `♂ ${pai.brinco}` : null,
    maeAnimal ? `♀ ${maeAnimal.brinco}` : mae.brinco ? `♀ ${mae.brinco}` : null,
  ].filter(Boolean).join(" × ");

  return (
    <div className="rounded-xl border border-primary/15 bg-primary/[0.04] p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-foreground font-bold text-sm">
          <GitBranch className="w-4 h-4 text-primary" /> Genealogia
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
            Opcional
          </span>
        </div>
        {linhagem && (
          <span className="text-[11px] font-bold text-primary truncate max-w-[55%]" title={linhagem}>
            {linhagem}
          </span>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground -mt-1">
        Registre a linhagem do animal — útil para rastreabilidade, melhoramento genético e emissão de DAP/CGA.
      </p>

      {consanguinidade && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-2.5 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div className="text-[11.5px] leading-snug">
            <p className="font-extrabold text-warning">Atenção: {consanguinidade.tipo}</p>
            <p className="text-foreground/80">{consanguinidade.detalhe}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ParentBlock
          titulo="Pai (Reprodutor)"
          icone="♂"
          tone="azul"
          field={pai}
          listaSugestoes={machosCadastrados}
          selecionado={paiAnimal}
          racaPadrao={raca}
        />
        <ParentBlock
          titulo="Mãe (Matriz)"
          icone="♀"
          tone="rosa"
          field={mae}
          listaSugestoes={femeasCadastradas}
          selecionado={maeAnimal}
          racaPadrao={raca}
        />
      </div>
    </div>
  );
}

function ParentBlock({
  titulo, icone, tone, field, listaSugestoes, selecionado,
}: {
  titulo: string;
  icone: string;
  tone: "azul" | "rosa";
  field: ParentField;
  listaSugestoes: AnimalLocal[];
  selecionado: AnimalLocal | null;
  racaPadrao: string;
}) {
  const cores = tone === "azul"
    ? { bg: "hsl(206 85% 96%)", chip: "hsl(206 75% 42%)", border: "hsl(206 75% 80%)" }
    : { bg: "hsl(340 80% 97%)", chip: "hsl(340 70% 48%)", border: "hsl(340 75% 85%)" };

  const [picker, setPicker] = useState(false);
  const [busca, setBusca] = useState("");
  // Modo "externo" = reprodutor/matriz não cadastrada (touro de fora, sêmen importado etc.)
  const [externo, setExterno] = useState(false);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return listaSugestoes;
    return listaSugestoes.filter((a) =>
      a.brinco.toLowerCase().includes(q) ||
      (a.raca ?? "").toLowerCase().includes(q) ||
      (a.categoria ?? "").toLowerCase().includes(q) ||
      (a.lote ?? "").toLowerCase().includes(q),
    );
  }, [busca, listaSugestoes]);

  function selecionarDoRebanho(a: AnimalLocal) {
    field.onBrinco(a.brinco);
    // Só preenche nome se o animal tiver nome REAL — não inventa "Raça + Brinco"
    field.onNome((a as any).nome ?? "");
    setPicker(false);
    setBusca("");
    setExterno(false);
  }

  function limpar() {
    field.onBrinco("");
    field.onNome("");
    field.onRegistro("");
    setExterno(false);
  }

  // 3 estados: vazio, cadastrado (com objeto), externo (manual)
  const estado: "vazio" | "cadastrado" | "externo" =
    selecionado ? "cadastrado" : (field.brinco || externo) ? "externo" : "vazio";

  return (
    <div
      className="rounded-lg p-3 space-y-2.5 border"
      style={{ background: cores.bg, borderColor: cores.border }}
    >
      <div className="flex items-center gap-2">
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center text-base font-extrabold text-white shrink-0"
          style={{ background: cores.chip }}
        >
          {icone}
        </span>
        <span className="text-[12px] font-extrabold uppercase tracking-wider" style={{ color: cores.chip }}>
          {titulo}
        </span>
        {estado !== "vazio" && (
          <button
            type="button"
            onClick={limpar}
            className="ml-auto text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-danger flex items-center gap-1"
          >
            <X className="w-3 h-3" /> Limpar
          </button>
        )}
      </div>

      {estado === "vazio" && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setPicker(true)}
            className="w-full h-11 rounded-md border bg-card text-left px-3 text-sm font-bold flex items-center justify-between gap-2 hover:bg-accent transition-colors"
            style={{ borderColor: cores.border }}
          >
            <span style={{ color: cores.chip }}>
              Selecionar do rebanho ({listaSugestoes.length})
            </span>
            <Search className="w-4 h-4 shrink-0 opacity-70" />
          </button>
          <button
            type="button"
            onClick={() => { setExterno(true); }}
            className="w-full h-9 rounded-md text-xs font-bold text-muted-foreground hover:text-foreground border border-dashed border-muted-foreground/30 hover:border-foreground/50 transition-colors"
          >
            + {tone === "azul" ? "Touro externo / sêmen" : "Matriz externa"} (não cadastrado)
          </button>
        </div>
      )}

      {estado === "cadastrado" && selecionado && (
        <div className="rounded-md bg-card border p-2.5 space-y-2" style={{ borderColor: cores.border }}>
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Brinco</p>
              <p className="text-2xl font-extrabold tabular-nums leading-none" style={{ color: cores.chip }}>
                {selecionado.brinco}
              </p>
            </div>
            <span
              className="text-[10px] font-bold uppercase px-2 py-0.5 rounded"
              style={{ background: cores.chip, color: "white" }}
            >
              {selecionado.categoria}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {selecionado.raca && (
              <span className="px-1.5 py-0.5 rounded bg-muted text-foreground font-semibold">
                {selecionado.raca}
              </span>
            )}
            {calcularIdade(selecionado.data_nascimento) && (
              <span className="px-1.5 py-0.5 rounded bg-muted text-foreground font-semibold">
                {calcularIdade(selecionado.data_nascimento)}
              </span>
            )}
            {selecionado.lote && (
              <span className="px-1.5 py-0.5 rounded bg-muted text-foreground font-semibold truncate max-w-[120px]">
                {selecionado.lote}
              </span>
            )}
            {selecionado.peso_atual != null && (
              <span className="px-1.5 py-0.5 rounded bg-muted text-foreground font-semibold tabular-nums">
                {Number(selecionado.peso_atual).toLocaleString("pt-BR")} kg
              </span>
            )}
            {selecionado.rfid_brinco && (
              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold inline-flex items-center gap-0.5">
                <Radio className="w-2.5 h-2.5" /> RFID
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPicker(true)}
            className="w-full h-8 rounded-md text-[11px] font-bold border bg-background hover:bg-accent transition-colors"
            style={{ borderColor: cores.border, color: cores.chip }}
          >
            Trocar seleção
          </button>
          <input
            className="form-input h-9 text-xs font-mono"
            placeholder="Registro genealógico (RGN/RGD) — opcional"
            value={field.registro}
            onChange={(e) => field.onRegistro(e.target.value)}
          />
        </div>
      )}

      {estado === "externo" && (
        <div className="rounded-md bg-card border p-2.5 space-y-2" style={{ borderColor: cores.border }}>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: cores.chip }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: cores.chip }} />
            {tone === "azul" ? "Reprodutor externo" : "Matriz externa"}
          </div>
          <input
            className="form-input h-9 text-sm"
            placeholder={`Brinco/identificação${tone === "azul" ? " do touro" : ""}`}
            value={field.brinco}
            onChange={(e) => field.onBrinco(e.target.value)}
            autoFocus={!field.brinco}
          />
          <input
            className="form-input h-9 text-sm"
            placeholder="Nome (ex: Tabaco da Fazenda Boa Vista)"
            value={field.nome}
            onChange={(e) => field.onNome(e.target.value)}
          />
          <input
            className="form-input h-9 text-xs font-mono"
            placeholder="Registro genealógico (RGN/RGD)"
            value={field.registro}
            onChange={(e) => field.onRegistro(e.target.value)}
          />
          {listaSugestoes.length > 0 && (
            <button
              type="button"
              onClick={() => { setExterno(false); setPicker(true); }}
              className="w-full h-8 rounded-md text-[11px] font-bold text-muted-foreground hover:text-foreground"
            >
              ↩ Voltar a selecionar do rebanho
            </button>
          )}
        </div>
      )}

      <Dialog open={picker} onOpenChange={(o) => { setPicker(o); if (!o) setBusca(""); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-base font-extrabold text-white"
                style={{ background: cores.chip }}
              >
                {icone}
              </span>
              Selecionar {tone === "azul" ? "pai" : "mãe"}
            </DialogTitle>
          </DialogHeader>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por brinco, raça, categoria ou lote..."
              className="form-input h-11 pl-9 w-full"
            />
          </div>

          <div className="text-xs text-muted-foreground">
            {filtrados.length} {filtrados.length === 1 ? "animal disponível" : "animais disponíveis"}
            {listaSugestoes.length === 0 && (
              <span className="ml-1">— nenhum {tone === "azul" ? "macho" : "fêmea"} cadastrado ainda.</span>
            )}
          </div>

          <div className="overflow-y-auto -mx-1 px-1">
            {filtrados.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Nenhum animal encontrado.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {filtrados.map((a) => {
                  const isSelecionado = field.brinco === a.brinco;
                  const idade = calcularIdade(a.data_nascimento);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => selecionarDoRebanho(a)}
                      className={cn(
                        "rounded-lg border p-2.5 text-left transition-all hover:shadow-md",
                        isSelecionado ? "ring-2 ring-offset-1" : "bg-card",
                      )}
                      style={{
                        borderColor: isSelecionado ? cores.chip : "hsl(var(--border))",
                        background: isSelecionado ? cores.bg : undefined,
                        ...(isSelecionado ? { ["--tw-ring-color" as any]: cores.chip } : {}),
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-sm text-foreground tabular-nums">
                          {a.brinco}
                        </span>
                        <span
                          className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                          style={{ background: cores.chip, color: "white" }}
                        >
                          {a.categoria ?? (tone === "azul" ? "Macho" : "Fêmea")}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1 truncate">
                        {a.raca ?? "Sem raça"}{idade ? ` · ${idade}` : ""}
                      </p>
                      {a.lote && (
                        <p className="text-[10px] text-muted-foreground/80 truncate">{a.lote}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


