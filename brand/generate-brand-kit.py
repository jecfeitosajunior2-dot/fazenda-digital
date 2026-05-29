#!/usr/bin/env python3
"""Gera ícone, SVG e PDF do kit de marca Fazenda Digital."""

import base64
from pathlib import Path

from fpdf import FPDF
from PIL import Image

ROOT = Path(__file__).resolve().parent
SRC = ROOT.parent / "src" / "assets" / "fazenda-logo.png"

OUT_FULL = ROOT / "fazenda-logo-completa.png"
OUT_ICON = ROOT / "fazenda-icone.png"
OUT_ICON_SQ = ROOT / "fazenda-icone-quadrado.png"
OUT_SVG_FULL = ROOT / "fazenda-logo-completa.svg"
OUT_SVG_ICON = ROOT / "fazenda-icone.svg"
OUT_PDF = ROOT / "fazenda-digital-brand-kit.pdf"


def png_to_b64(path: Path) -> str:
    return base64.b64encode(path.read_bytes()).decode("ascii")


def write_svg(png: Path, svg: Path, w: int, h: int) -> None:
    b64 = png_to_b64(png)
    svg.write_text(
        f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img"
     aria-label="Fazenda Digital">
  <title>Fazenda Digital</title>
  <image width="{w}" height="{h}" preserveAspectRatio="xMidYMid meet"
         xlink:href="data:image/png;base64,{b64}"/>
</svg>''',
        encoding="utf-8",
    )


def crop_assets() -> None:
    img = Image.open(SRC).convert("RGBA")
    img.save(OUT_FULL)

    # Ícone: parte superior (touro, sem wordmark)
    icon_h = 1380
    icon = img.crop((0, 0, 2048, icon_h))
    icon.save(OUT_ICON)

    # Quadrado para favicon / app icon
    sq = 1024
    scale = sq / min(icon.size)
    resized = icon.resize((int(icon.width * scale), int(icon.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (sq, sq), (255, 255, 255, 255))
    ox = (sq - resized.width) // 2
    oy = (sq - resized.height) // 2
    canvas.paste(resized, (ox, oy), resized if resized.mode == "RGBA" else None)
    canvas.save(OUT_ICON_SQ)


def build_pdf() -> None:
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header bar
    pdf.set_fill_color(27, 67, 50)
    pdf.rect(0, 0, 210, 42, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 22)
    pdf.set_xy(15, 12)
    pdf.cell(0, 10, "Fazenda Digital - Brand Kit")

    pdf.set_text_color(30, 30, 30)
    pdf.set_font("Helvetica", "", 11)
    pdf.set_xy(15, 50)
    pdf.multi_cell(
        0, 6,
        "Gestao Pecuaria Inteligente\n"
        "Site: appfazendadigital.com\n"
        "Fonte UI oficial: Manrope (Google Fonts) - pesos 400 a 800\n"
        "Titulos: Manrope ExtraBold (800), letter-spacing 0.03em",
    )

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "Logomarca completa")
    pdf.ln(2)
    pdf.image(str(OUT_FULL), x=25, w=160)

    pdf.add_page()
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "Icone (sem texto)")
    pdf.ln(2)
    pdf.image(str(OUT_ICON), x=30, w=150)

    pdf.ln(8)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "Icone quadrado (app / favicon)")
    pdf.ln(2)
    pdf.image(str(OUT_ICON_SQ), x=55, w=100)

    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, "Paleta de cores")
    pdf.ln(6)

    colors = [
        ("Verde primario", "#1B4332", (27, 67, 50)),
        ("Verde claro", "#2D6A4F", (45, 106, 79)),
        ("Verde secundario", "#40916C", (64, 145, 108)),
        ("Dourado", "#C9A227", (201, 162, 39)),
        ("Bege quente", "#D4A574", (212, 165, 116)),
        ("Fundo app", "#F8F9FA", (248, 249, 250)),
        ("Texto", "#212529", (33, 37, 41)),
    ]

    y = pdf.get_y()
    for i, (name, hex_code, rgb) in enumerate(colors):
        row = i // 2
        col = i % 2
        x = 15 + col * 95
        yy = y + row * 38
        pdf.set_fill_color(*rgb)
        pdf.rect(x, yy, 18, 18, "F")
        pdf.set_xy(x + 22, yy + 2)
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(70, 6, name)
        pdf.set_xy(x + 22, yy + 9)
        pdf.set_font("Helvetica", "", 10)
        pdf.cell(70, 6, hex_code)

    pdf.ln(90)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, "Tipografia")
    pdf.ln(4)
    pdf.set_font("Helvetica", "", 10)
    pdf.multi_cell(
        0, 6,
        "Manrope: https://fonts.google.com/specimen/Manrope\n"
        "Fraunces (display): https://fonts.google.com/specimen/Fraunces\n"
        "JetBrains Mono (dados): https://fonts.google.com/specimen/JetBrains+Mono\n\n"
        "Nome da marca: Fazenda Digital (sempre com F maiusculo em ambas as palavras)",
    )

    pdf.output(str(OUT_PDF))


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    crop_assets()
    write_svg(OUT_FULL, OUT_SVG_FULL, 2048, 2048)
    write_svg(OUT_ICON, OUT_SVG_ICON, 2048, 1380)
    build_pdf()
    print("Gerado em:", ROOT)
    for p in sorted(ROOT.glob("fazenda-*")):
        print(" ", p.name)


if __name__ == "__main__":
    main()
