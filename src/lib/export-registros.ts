import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateBR, type RegistroOperacionalLocal } from "@/lib/local-store";
import type { OperationalField } from "@/components/OperationalModule";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",;\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function fileBase(modulo: string) {
  const stamp = new Date().toISOString().slice(0, 10);
  return `fazenda-digital-${modulo}-${stamp}`;
}

export function exportRegistrosCSV(
  modulo: string,
  registros: RegistroOperacionalLocal[],
  fields: OperationalField[],
) {
  const headers = ["Data", "Título", "Status", "Brinco/Lote", ...fields.map((f) => f.label), "Observações"];
  const rows = registros.map((r) => [
    formatDateBR(r.data),
    r.titulo,
    r.status ?? "",
    r.brinco ?? "",
    ...fields.map((f) => r.campos[f.key] ?? ""),
    r.observacao ?? "",
  ]);
  const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(";")).join("\r\n");
  // BOM para Excel reconhecer UTF-8
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `${fileBase(modulo)}.csv`);
}

export interface FazendaInfoPDF {
  nome?: string | null;
  municipio?: string | null;
  uf?: string | null;
  area_ha?: number | null;
}

export function exportRegistrosPDF(
  modulo: string,
  titulo: string,
  registros: RegistroOperacionalLocal[],
  fields: OperationalField[],
  fazenda?: FazendaInfoPDF | null,
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const now = new Date();
  const dataEmissao = now.toLocaleDateString("pt-BR");
  const horaEmissao = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  // Faixa superior verde (cabeçalho)
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, pageWidth, 70, "F");
  // Faixa dourada fina
  doc.setFillColor(201, 162, 39);
  doc.rect(0, 70, pageWidth, 3, "F");

  // Nome da fazenda
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(fazenda?.nome ?? "Fazenda Digital", 40, 32);

  // Localização e área
  const localizacao = [fazenda?.municipio, fazenda?.uf].filter(Boolean).join(" / ");
  const areaTxt = fazenda?.area_ha ? `${fazenda.area_ha} ha` : "";
  const subInfo = [localizacao, areaTxt].filter(Boolean).join(" · ");
  if (subInfo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(220, 230, 222);
    doc.text(subInfo, 40, 50);
  }

  // Bloco direito: data de emissão
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text("Emitido em", pageWidth - 40, 28, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`${dataEmissao} · ${horaEmissao}`, pageWidth - 40, 46, { align: "right" });

  // Título do relatório
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(27, 67, 50);
  doc.text(`Relatório · ${titulo}`, 40, 100);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`${registros.length} registro(s)`, pageWidth - 40, 100, { align: "right" });

  const headers = ["Data", "Título", "Status", "Brinco", ...fields.map((f) => f.label), "Observações"];
  const body = registros.map((r) => [
    formatDateBR(r.data),
    r.titulo,
    r.status ?? "",
    r.brinco ?? "",
    ...fields.map((f) => (r.campos[f.key] ?? "").toString()),
    r.observacao ?? "",
  ]);

  autoTable(doc, {
    head: [headers],
    body,
    startY: 115,
    styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak", lineColor: [180, 188, 184], lineWidth: 0.5 },
    headStyles: { fillColor: [27, 67, 50], textColor: 255, fontStyle: "bold", halign: "left" },
    alternateRowStyles: { fillColor: [245, 247, 245] },
    margin: { left: 40, right: 40 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      const current = data.pageNumber;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(
        `${fazenda?.nome ?? "Fazenda Digital"} · ${titulo} · ${dataEmissao}`,
        40,
        doc.internal.pageSize.getHeight() - 20,
      );
      doc.text(
        `Página ${current} de ${pageCount}`,
        pageWidth - 40,
        doc.internal.pageSize.getHeight() - 20,
        { align: "right" },
      );
    },
  });

  doc.save(`${fileBase(modulo)}.pdf`);
}
