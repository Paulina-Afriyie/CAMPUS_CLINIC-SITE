"""Render all Week 8 submission Markdown files to A4 PDFs with ReportLab."""

from __future__ import annotations

import html
import os
import re
from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Image,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parent.parent
SUB_DIR = ROOT / "docs" / "submission"
PDF_DIR = SUB_DIR / "pdf"
PDF_DIR.mkdir(parents=True, exist_ok=True)

MAROON = colors.HexColor("#8C003B")
MAROON_DARK = colors.HexColor("#66012B")
BLUSH_BG = colors.HexColor("#FCEBF2")
ALT_ROW = colors.HexColor("#FFF9FB")
BORDER = colors.HexColor("#E2D4DA")
TEXT_MAIN = colors.HexColor("#18181B")
TEXT_MUTED = colors.HexColor("#52525B")
CODE_BG = colors.HexColor("#F4F4F5")
CONTENT_W = A4[0] - 30 * mm


def format_inline(text: str) -> str:
    """Escape HTML and convert basic Markdown inline formatting to ReportLab XML tags."""
    tokens: list[str] = []

    def stash_code(match: re.Match[str]) -> str:
        idx = len(tokens)
        escaped = html.escape(match.group(1), quote=False)
        tokens.append(f'<font name="Courier" size="8.5" color="#66012B">{escaped}</font>')
        return f"\x00CODE{idx}\x00"

    text = re.sub(r"`([^`]+)`", stash_code, text)
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", text)
    text = html.escape(text, quote=False)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", text)
    for idx, tok in enumerate(tokens):
        text = text.replace(f"\x00CODE{idx}\x00", tok)
    return text


def build_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "banner_kicker": ParagraphStyle(
            "BannerKicker",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#F8D7E4"),
        ),
        "banner_title": ParagraphStyle(
            "BannerTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=19,
            textColor=colors.white,
        ),
        "h2": ParagraphStyle(
            "H2",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12.5,
            leading=16,
            textColor=MAROON,
            spaceBefore=10,
            spaceAfter=4,
            keepWithNext=True,
        ),
        "h3": ParagraphStyle(
            "H3",
            parent=base["Heading3"],
            fontName="Helvetica-Bold",
            fontSize=10.5,
            leading=14,
            textColor=MAROON_DARK,
            spaceBefore=8,
            spaceAfter=3,
            keepWithNext=True,
        ),
        "h4": ParagraphStyle(
            "H4",
            parent=base["Heading4"],
            fontName="Helvetica-Bold",
            fontSize=9.5,
            leading=13,
            textColor=TEXT_MAIN,
            spaceBefore=6,
            spaceAfter=2,
            keepWithNext=True,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13.5,
            textColor=TEXT_MAIN,
            alignment=TA_LEFT,
            spaceAfter=4,
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13.5,
            leftIndent=12,
            firstLineIndent=-8,
            textColor=TEXT_MAIN,
            spaceAfter=2.5,
        ),
        "quote": ParagraphStyle(
            "Quote",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=9,
            leading=13,
            leftIndent=10,
            textColor=MAROON_DARK,
            backColor=BLUSH_BG,
            borderPadding=(5, 6, 5, 6),
            spaceBefore=4,
            spaceAfter=6,
        ),
        "code": ParagraphStyle(
            "CodeBlock",
            parent=base["Code"],
            fontName="Courier",
            fontSize=8,
            leading=10.5,
            textColor=TEXT_MAIN,
            backColor=CODE_BG,
            leftIndent=6,
            rightIndent=6,
            spaceBefore=4,
            spaceAfter=6,
        ),
        "caption": ParagraphStyle(
            "Caption",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=MAROON_DARK,
            alignment=1,
            spaceBefore=3,
            spaceAfter=8,
        ),
        "th": ParagraphStyle(
            "TH",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.2,
            leading=10.5,
            textColor=colors.white,
        ),
        "td": ParagraphStyle(
            "TD",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.0,
            leading=10.5,
            textColor=TEXT_MAIN,
        ),
    }


def parse_table_row(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def is_separator_row(line: str) -> bool:
    cells = parse_table_row(line)
    return bool(cells) and all(re.match(r"^:?-{2,}:?$", c) for c in cells)


def build_table(rows: list[list[str]], styles: dict[str, ParagraphStyle]) -> Table:
    cols = max(len(r) for r in rows)
    normalized = [r + [""] * (cols - len(r)) for r in rows]
    data = []
    for r_idx, row in enumerate(normalized):
        st = styles["th"] if r_idx == 0 else styles["td"]
        data.append([Paragraph(format_inline(cell), st) for cell in row])
    col_w = CONTENT_W / cols
    tbl = Table(data, colWidths=[col_w] * cols, repeatRows=1)
    tbl_style = [
        ("BACKGROUND", (0, 0), (-1, 0), MAROON),
        ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]
    for r_idx in range(1, len(data)):
        if r_idx % 2 == 0:
            tbl_style.append(("BACKGROUND", (0, r_idx), (-1, r_idx), ALT_ROW))
    tbl.setStyle(TableStyle(tbl_style))
    return tbl


def make_header_banner(title: str, styles: dict[str, ParagraphStyle]) -> Table:
    content = [
        [Paragraph("Y&#603;nCare &#8226; USTED Campus Health Platform &#8226; Week 8 Submission", styles["banner_kicker"])],
        [Paragraph(format_inline(title), styles["banner_title"])],
    ]
    banner = Table(content, colWidths=[CONTENT_W])
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), MAROON),
                ("TOPPADDING", (0, 0), (-1, 0), 8),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
                ("TOPPADDING", (0, 1), (-1, 1), 0),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    return banner


def draw_footer(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(15 * mm, 10 * mm, "YenCare - USTED Group Project (Week 8)")
    canvas.drawRightString(A4[0] - 15 * mm, 10 * mm, f"Page {doc.page}")
    canvas.restoreState()


def render_markdown_to_pdf(md_path: Path, pdf_path: Path, styles: dict[str, ParagraphStyle]) -> None:
    lines = md_path.read_text(encoding="utf-8").splitlines()
    title_match = next((m.group(1).strip() for ln in lines if (m := re.match(r"^#\s+(.+)$", ln))), md_path.stem)

    story = [make_header_banner(title_match, styles), Spacer(1, 8)]
    i = 0
    seen_h1 = False
    while i < len(lines):
        line = lines[i]
        trimmed = line.strip()

        if not trimmed:
            i += 1
            continue

        if not seen_h1 and re.match(r"^#\s+", trimmed):
            seen_h1 = True
            i += 1
            continue

        if trimmed.startswith("```"):
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            story.append(Preformatted("\n".join(code_lines), styles["code"]))
            continue

        img_match = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", trimmed)
        if img_match:
            alt, rel = img_match.group(1), img_match.group(2)
            img_path = (md_path.parent / rel).resolve()
            if img_path.exists():
                with PILImage.open(img_path) as im:
                    w_px, h_px = im.size
                max_w = CONTENT_W
                max_h = 195 * mm
                scale = min(max_w / w_px, max_h / h_px)
                story.append(Image(str(img_path), width=w_px * scale, height=h_px * scale))
                if alt:
                    story.append(Paragraph(format_inline(alt), styles["caption"]))
            i += 1
            continue

        if trimmed in ("---", "***"):
            story.append(Spacer(1, 3))
            story.append(HRFlowable(width="100%", thickness=0.6, color=BORDER))
            story.append(Spacer(1, 5))
            i += 1
            continue

        if m := re.match(r"^####\s+(.+)$", trimmed):
            story.append(Paragraph(format_inline(m.group(1)), styles["h4"]))
            i += 1
            continue
        if m := re.match(r"^###\s+(.+)$", trimmed):
            story.append(Paragraph(format_inline(m.group(1)), styles["h3"]))
            i += 1
            continue
        if m := re.match(r"^##\s+(.+)$", trimmed):
            story.append(Paragraph(format_inline(m.group(1)), styles["h2"]))
            story.append(HRFlowable(width="100%", thickness=0.8, color=BLUSH_BG))
            story.append(Spacer(1, 3))
            i += 1
            continue

        if trimmed.startswith("|"):
            raw_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                if not is_separator_row(lines[i]):
                    raw_rows.append(parse_table_row(lines[i]))
                i += 1
            if raw_rows:
                story.append(Spacer(1, 3))
                story.append(build_table(raw_rows, styles))
                story.append(Spacer(1, 6))
            continue

        if trimmed.startswith(">"):
            q_lines = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q_lines.append(lines[i].strip()[1:].strip())
                i += 1
            story.append(Paragraph(format_inline(" ".join(q_lines)), styles["quote"]))
            continue

        if re.match(r"^(?:-|\*)\s+", trimmed):
            while i < len(lines) and re.match(r"^(?:-|\*)\s+", lines[i].strip()):
                item = re.sub(r"^(?:-|\*)\s+", "", lines[i].strip())
                item = item.replace("[x]", "[DONE]").replace("[ ]", "[TODO]")
                story.append(Paragraph(f"&#8226; {format_inline(item)}", styles["bullet"]))
                i += 1
            story.append(Spacer(1, 2))
            continue

        if re.match(r"^\d+\.\s+", trimmed):
            while i < len(lines) and re.match(r"^\d+\.\s+", lines[i].strip()):
                m_num = re.match(r"^(\d+\.)\s+(.+)$", lines[i].strip())
                if m_num:
                    story.append(
                        Paragraph(f"<b>{m_num.group(1)}</b> {format_inline(m_num.group(2))}", styles["bullet"])
                    )
                i += 1
            story.append(Spacer(1, 2))
            continue

        para_lines = [trimmed]
        i += 1
        while (
            i < len(lines)
            and lines[i].strip()
            and not re.match(r"^(?:#|>|\||```|---|\*\*\*|!\[|(?:-|\*)\s+|\d+\.\s+)", lines[i].strip())
        ):
            para_lines.append(lines[i].strip())
            i += 1
        story.append(Paragraph(format_inline(" ".join(para_lines)), styles["body"]))

    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=14 * mm,
        bottomMargin=16 * mm,
        title=title_match,
    )
    doc.build(story, onFirstPage=draw_footer, onLaterPages=draw_footer)


def main() -> None:
    styles = build_styles()
    for md_file in sorted(SUB_DIR.glob("*.md")):
        out_pdf = PDF_DIR / f"{md_file.stem}.pdf"
        render_markdown_to_pdf(md_file, out_pdf, styles)
        print(f"[PDF] Generated {out_pdf.relative_to(ROOT)} ({out_pdf.stat().st_size} bytes)")


if __name__ == "__main__":
    main()

