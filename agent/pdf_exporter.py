"""
Módulo 3.1: Compilador Multi-Plataforma de PDF Vetorial ATS (agent/pdf_exporter.py)
-----------------------------------------------------------------------------------
Funciona em QUALQUER Sistema Operacional (Linux, Windows e macOS) através de
uma arquitetura em cascata de 3 motores vetoriais:

1. Motor 1 (PangoCairo Nativo - Linux): Se `cairo` e `gi` (PangoCairo) estiverem
   disponíveis no sistema, gera o PDF vetorial A4 em ~15ms.
2. Motor 2 (Chromium / Edge / Chrome / Brave Headless - Windows, macOS e Linux):
   Converte o HTML/CSS tipográfico ATS (STAR + XYZ + Tech Stack) diretamente em PDF vetorial.
3. Motor 3 (Pure-Python Standard Library PDF 1.4 - Universal): Gerador PDF
   escrito 100% em Python puro (usando as fontes nativas PDF Helvetica,
   Helvetica-Bold e Helvetica-Oblique com suporte a acentuação em Português),
   garantindo que o projeto funcione em qualquer máquina sem instalar nada!
"""

from __future__ import annotations
import html
import io
import os
import platform
import shutil
import subprocess
import tempfile
import textwrap
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

HAS_PANGOCAIRO = False
try:
    import cairo  # type: ignore
    import gi  # type: ignore

    gi.require_version("Pango", "1.0")
    gi.require_version("PangoCairo", "1.0")
    from gi.repository import Pango, PangoCairo  # type: ignore

    HAS_PANGOCAIRO = True
except Exception:
    HAS_PANGOCAIRO = False


def esc(val: Any) -> str:
    return html.escape(str(val or "").strip())


def render_sarah_chen_html(cv: Dict[str, Any], lang: str = "pt-BR") -> str:
    """Gera o documento HTML autossuficiente no padrão ATS (STAR + XYZ + Tech Stack recomendado por Augusto Galego)."""
    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    experiences: List[Dict[str, Any]] = cv.get("experiences") or []
    projects: List[Dict[str, Any]] = cv.get("projects") or []
    education: List[Dict[str, Any]] = cv.get("education") or []
    language_line = str(cv.get("language_line") or "").strip()

    lbl_summary = "RESUMO PROFISSIONAL"
    lbl_exp = "EXPERIÊNCIA"
    lbl_proj = "PROJETOS"
    lbl_edu = "EDUCAÇÃO"

    if header.get("contact_line_1"):
        contact_line_1 = esc(header["contact_line_1"])
    else:
        contact_line_1_parts = []
        if header.get("email"):
            contact_line_1_parts.append(f"Email: {esc(header['email'])}")
        if header.get("location"):
            contact_line_1_parts.append(esc(header["location"]))
        contact_line_1 = " | ".join(contact_line_1_parts)

    if header.get("contact_line_2"):
        contact_line_2 = esc(header["contact_line_2"])
    else:
        contact_line_2_parts = []
        if header.get("linkedin"):
            contact_line_2_parts.append(f"LinkedIn: {esc(header['linkedin'])}")
        if header.get("github"):
            contact_line_2_parts.append(f"GitHub: {esc(header['github'])}")
        if header.get("phone"):
            contact_line_2_parts.append(f"Contato: {esc(header['phone'])}")
        contact_line_2 = " | ".join(contact_line_2_parts)

    summary_html = ""
    if summary.get("enabled") and str(summary.get("text") or "").strip():
        summary_html = f"""
        <section class="cv-section">
            <h2 class="section-title">{lbl_summary}</h2>
            <p class="summary-text">{esc(summary.get("text"))}</p>
        </section>
        """

    exp_items_html = ""
    for exp in experiences:
        bullets_html = "".join(f"<li>{esc(b)}</li>" for b in (exp.get("bullets") or []) if str(b).strip())
        techs = ", ".join(esc(t) for t in (exp.get("tech_stack") or []) if str(t).strip())
        tech_html = f'<div class="tech-stack"><em>Tech Stack: {techs}</em></div>' if techs else ""
        title_left = esc(exp.get("role"))
        if exp.get("company"):
            title_left += f" - {esc(exp.get('company'))}"
        exp_items_html += f"""
        <div class="entry">
            <div class="entry-header">
                <span class="entry-title">{title_left}</span>
                <span class="entry-period">{esc(exp.get("period"))}</span>
            </div>
            <ul class="entry-bullets">{bullets_html}</ul>
            {tech_html}
        </div>
        """

    exp_section_html = (
        f'<section class="cv-section"><h2 class="section-title">{lbl_exp}</h2>{exp_items_html}</section>'
        if exp_items_html
        else ""
    )

    proj_items_html = ""
    for proj in projects:
        bullets_html = "".join(f"<li>{esc(b)}</li>" for b in (proj.get("bullets") or []) if str(b).strip())
        techs = ", ".join(esc(t) for t in (proj.get("tech_stack") or []) if str(t).strip())
        tech_html = f'<div class="tech-stack"><em>Tech Stack: {techs}</em></div>' if techs else ""
        title_left = esc(proj.get("name"))
        if proj.get("role_or_context"):
            title_left += f" - {esc(proj.get('role_or_context'))}"
        proj_items_html += f"""
        <div class="entry">
            <div class="entry-header">
                <span class="entry-title">{title_left}</span>
                <span class="entry-period">{esc(proj.get("period"))}</span>
            </div>
            <ul class="entry-bullets">{bullets_html}</ul>
            {tech_html}
        </div>
        """

    proj_section_html = (
        f'<section class="cv-section"><h2 class="section-title">{lbl_proj}</h2>{proj_items_html}</section>'
        if proj_items_html
        else ""
    )

    edu_items_html = ""
    for edu in education:
        line_main = f"<strong>{esc(edu.get('degree'))}</strong>"
        if edu.get("institution"):
            line_main += f" - {esc(edu.get('institution'))}"
        if edu.get("period"):
            line_main += f" - {esc(edu.get('period'))}"
        details_html = f'<div class="edu-details">{esc(edu.get("details"))}</div>' if edu.get("details") else ""
        edu_items_html += f"""
        <div class="edu-entry">
            <div class="edu-main">{line_main}</div>
            {details_html}
        </div>
        """

    lang_html = f'<div class="language-line">{esc(language_line)}</div>' if language_line else ""
    target_role_subtitle = (
        f'<div class="header-role">{esc(header.get("target_role"))}</div>'
        if header.get("target_role")
        else ""
    )

    edu_section_html = f"""
    <section class="cv-section">
      <h2 class="section-title">{lbl_edu}</h2>
      {edu_items_html}
      {lang_html}
    </section>
    """

    sections_map = {
        "summary": summary_html,
        "experiences": exp_section_html,
        "projects": proj_section_html,
        "education": edu_section_html,
    }
    section_order = cv.get("section_order") or ["summary", "experiences", "projects", "education"]
    ordered_sections_html = "".join(sections_map.get(k, "") for k in section_order)

    return f"""<!DOCTYPE html>
<html lang="{esc(lang)}">
<head>
<meta charset="UTF-8">
<title>{esc(header.get("full_name", "Curriculo"))}</title>
<style>
  @page {{ size: A4; margin: 14mm 16mm 14mm 16mm; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    font-family: "Inter", "Helvetica Neue", Arial, Calibri, sans-serif;
    color: #111111; background: #ffffff; font-size: 10.2pt; line-height: 1.38;
  }}
  .cv-header {{ margin-bottom: 11pt; }}
  .header-name {{ font-size: 21pt; font-weight: 700; color: #000; line-height: 1.15; margin-bottom: 2pt; }}
  .header-role {{ font-size: 10.5pt; font-weight: 600; color: #222; margin-bottom: 3pt; }}
  .header-contact {{ font-size: 9.5pt; color: #1f1f1f; line-height: 1.35; }}
  .cv-section {{ margin-top: 10pt; }}
  .section-title {{
    font-size: 10.8pt; font-weight: 700; text-transform: uppercase;
    border-bottom: 1.2px solid #222; padding-bottom: 2pt; margin-bottom: 6pt;
  }}
  .summary-text {{ font-size: 9.8pt; color: #181818; margin-bottom: 4pt; }}
  .entry {{ margin-bottom: 8.5pt; page-break-inside: avoid; }}
  .entry-header {{ display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2.5pt; }}
  .entry-title {{ font-weight: 700; font-size: 10.3pt; color: #000; }}
  .entry-period {{ font-style: italic; font-size: 9.6pt; color: #222; white-space: nowrap; margin-left: 12px; }}
  .entry-bullets {{ list-style-type: disc; margin-left: 15pt; margin-bottom: 2.5pt; }}
  .entry-bullets li {{ margin-bottom: 2pt; font-size: 9.9pt; }}
  .tech-stack {{ font-size: 9.5pt; color: #222; margin-top: 1.5pt; }}
  .edu-entry {{ margin-bottom: 4.5pt; }}
  .edu-main {{ font-size: 10pt; }}
  .edu-details {{ font-size: 9.5pt; color: #222; margin-top: 1pt; }}
  .language-line {{ font-size: 9.7pt; font-weight: 500; margin-top: 4pt; }}
</style>
</head>
<body>
  <div class="cv-container">
    <header class="cv-header">
      <h1 class="header-name">{esc(header.get("full_name", "Seu Nome"))}</h1>
      {target_role_subtitle}
      <div class="header-contact">{contact_line_1}</div>
      <div class="header-contact">{contact_line_2}</div>
    </header>
    {ordered_sections_html}
  </div>
</body>
</html>"""


def find_chromium_binary() -> Optional[str]:
    """Localiza um navegador baseado em Chromium em Linux, Windows ou macOS."""
    sys_name = platform.system().lower()
    candidates: List[str] = []

    if sys_name == "windows":
        prog_files = [
            os.environ.get("ProgramFiles", r"C:\Program Files"),
            os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"),
            os.environ.get("LocalAppData", ""),
        ]
        rel_paths = [
            r"Google\Chrome\Application\chrome.exe",
            r"Microsoft\Edge\Application\msedge.exe",
            r"BraveSoftware\Brave-Browser\Application\brave.exe",
        ]
        for base in prog_files:
            if not base:
                continue
            for rel in rel_paths:
                candidates.append(str(Path(base) / rel))
    elif sys_name == "darwin":
        candidates.extend([
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ])

    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "brave", "msedge"):
        found = shutil.which(name)
        if found:
            candidates.append(found)

    for c in candidates:
        if c and Path(c).is_file():
            return c
    return None


def generate_pdf_bytes(cv: Dict[str, Any], lang: str = "pt-BR") -> bytes:
    """
    Compila o currículo em um PDF A4 vetorial 100% legível por ATS em qualquer OS:
    1. Tenta PangoCairo nativo (Linux).
    2. Tenta Chromium/Edge/Chrome Headless (Windows, macOS, Linux).
    3. Fallback universal: Gerador PDF 1.4 Vetorial em Python Puro (Zero dependências!).
    """
    if HAS_PANGOCAIRO:
        try:
            return _generate_pdf_pangocairo(cv, lang)
        except Exception:
            pass

    browser_bin = find_chromium_binary()
    if browser_bin:
        try:
            return _generate_pdf_headless_browser(browser_bin, cv, lang)
        except Exception:
            pass

    return _generate_pdf_pure_python(cv, lang)


def _generate_pdf_headless_browser(browser_bin: str, cv: Dict[str, Any], lang: str) -> bytes:
    html_content = render_sarah_chen_html(cv, lang=lang)
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        html_file = tmp_path / "resume.html"
        pdf_file = tmp_path / "resume.pdf"
        user_data_dir = tmp_path / "profile"
        html_file.write_text(html_content, encoding="utf-8")

        cmd = [
            browser_bin,
            "--headless",
            "--disable-gpu",
            "--no-sandbox",
            f"--user-data-dir={user_data_dir}",
            "--no-pdf-header-footer",
            f"--print-to-pdf={pdf_file}",
            html_file.as_uri(),
        ]
        subprocess.run(cmd, capture_output=True, text=True, timeout=25, check=False)
        if pdf_file.exists() and pdf_file.stat().st_size > 0:
            return pdf_file.read_bytes()
    raise RuntimeError("Headless browser failed")


def _generate_pdf_pangocairo(cv: Dict[str, Any], lang: str = "pt-BR") -> bytes:
    """
    Renderiza o currículo em PangoCairo com motor Auto-Fit de Página Única:
    Testa a escala padrão (1.0) e, caso o conteúdo ultrapasse 1 folha A4,
    reduz proporcionalmente fontes, margens e espaçamentos até caber 100%
    em 1 única página A4 sem nunca quebrar para uma segunda folha.
    """
    for scale in (1.0, 0.94, 0.88, 0.82, 0.76, 0.70, 0.64):
        pdf_bytes, fits = _try_render_pangocairo_single_page(cv, lang, scale, dry_run=(scale > 0.64))
        if fits:
            if scale > 0.64:
                final_bytes, _ = _try_render_pangocairo_single_page(cv, lang, scale, dry_run=False)
                return final_bytes
            return pdf_bytes
    final_bytes, _ = _try_render_pangocairo_single_page(cv, lang, 0.64, dry_run=False)
    return final_bytes


def _try_render_pangocairo_single_page(
    cv: Dict[str, Any],
    lang: str,
    scale: float,
    dry_run: bool = False,
) -> Tuple[bytes, bool]:
    PAGE_W = 595.28
    PAGE_H = 841.89
    MARGIN_X = max(28.0, 42.0 * scale)
    MARGIN_TOP = max(22.0, 36.0 * scale)
    MARGIN_BOTTOM = max(22.0, 34.0 * scale)
    CONTENT_W = PAGE_W - (2 * MARGIN_X)

    buf = io.BytesIO()
    surface = cairo.PDFSurface(buf, PAGE_W, PAGE_H)
    ctx = cairo.Context(surface)
    y = MARGIN_TOP

    def fs(base_pt: float) -> str:
        return f"{base_pt * scale:.2f}"

    def draw_markup(
        markup: str,
        font_desc: str = "Sans 10",
        width: float = CONTENT_W,
        x_offset: float = 0.0,
        align: Any = Pango.Alignment.LEFT,
        line_spacing: float = 1.15,
        color: Tuple[float, float, float] = (0.07, 0.07, 0.07),
    ) -> float:
        layout = PangoCairo.create_layout(ctx)
        layout.set_font_description(Pango.FontDescription(font_desc))
        layout.set_width(int(width * Pango.SCALE))
        layout.set_wrap(Pango.WrapMode.WORD_CHAR)
        layout.set_alignment(align)
        if hasattr(layout, "set_line_spacing"):
            layout.set_line_spacing(max(1.02, line_spacing * (0.92 + 0.08 * scale)))
        layout.set_markup(markup, -1)

        _, logical_rect = layout.get_pixel_extents()
        h = float(logical_rect.height)

        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(*color)
            ctx.move_to(MARGIN_X + x_offset, y)
            PangoCairo.show_layout(ctx, layout)
            ctx.restore()
        return h

    def draw_section_header(title: str) -> None:
        nonlocal y
        y += 7.5 * scale
        h = draw_markup(f"<b>{esc(title.upper())}</b>", font_desc=f"Sans Bold {fs(10.5)}", color=(0.0, 0.0, 0.0))
        y += h + (2.0 * scale)
        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(0.1, 0.1, 0.1)
            ctx.set_line_width(1.1)
            ctx.move_to(MARGIN_X, y)
            ctx.line_to(PAGE_W - MARGIN_X, y)
            ctx.stroke()
            ctx.restore()
        y += 5.5 * scale

    def draw_entry_row(left_title: str, right_period: str) -> None:
        nonlocal y
        layout_right = PangoCairo.create_layout(ctx)
        layout_right.set_font_description(Pango.FontDescription(f"Sans Italic {fs(9.5)}"))
        layout_right.set_markup(f"<i>{esc(right_period)}</i>", -1)
        _, r_rect = layout_right.get_pixel_extents()
        r_w = float(r_rect.width)

        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(0.15, 0.15, 0.15)
            ctx.move_to(PAGE_W - MARGIN_X - r_w, y)
            PangoCairo.show_layout(ctx, layout_right)
            ctx.restore()

        left_w = max(150.0, CONTENT_W - r_w - 12.0)
        h_left = draw_markup(
            f"<b>{esc(left_title)}</b>",
            font_desc=f"Sans Bold {fs(10.0)}",
            width=left_w,
            color=(0.0, 0.0, 0.0),
        )
        y += max(h_left, float(r_rect.height)) + (2.2 * scale)

    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    experiences: List[Dict[str, Any]] = cv.get("experiences") or []
    projects: List[Dict[str, Any]] = cv.get("projects") or []
    education: List[Dict[str, Any]] = cv.get("education") or []
    language_line = str(cv.get("language_line") or "").strip()

    lbl_summary = "RESUMO PROFISSIONAL"

    full_name = header.get("full_name") or "Seu Nome"
    y += draw_markup(f"<b>{esc(full_name)}</b>", font_desc=f"Sans Bold {fs(20.0)}", color=(0.0, 0.0, 0.0)) + (1.8 * scale)

    if header.get("target_role"):
        y += draw_markup(f"<b>{esc(header['target_role'])}</b>", font_desc=f"Sans Bold {fs(10.0)}", color=(0.15, 0.15, 0.15)) + (2.2 * scale)

    line1_str = str(header.get("contact_line_1") or "").strip()
    if not line1_str:
        c1 = []
        if header.get("email"):
            c1.append(f"Email: {header['email']}")
        if header.get("location"):
            c1.append(str(header["location"]))
        line1_str = " | ".join(c1)
    if line1_str:
        y += draw_markup(esc(line1_str), font_desc=f"Sans {fs(9.2)}", color=(0.12, 0.12, 0.12)) + (1.4 * scale)

    line2_str = str(header.get("contact_line_2") or "").strip()
    if not line2_str:
        c2 = []
        if header.get("linkedin"):
            c2.append(f"LinkedIn: {header['linkedin']}")
        if header.get("github"):
            c2.append(f"GitHub: {header['github']}")
        if header.get("phone"):
            c2.append(f"Contato: {header['phone']}")
        line2_str = " | ".join(c2)
    if line2_str:
        y += draw_markup(esc(line2_str), font_desc=f"Sans {fs(9.2)}", color=(0.12, 0.12, 0.12)) + (2.5 * scale)

    section_order = cv.get("section_order") or ["summary", "experiences", "projects", "education"]

    for sec_key in section_order:
        if sec_key == "summary" and summary.get("enabled") and str(summary.get("text") or "").strip():
            draw_section_header(lbl_summary)
            y += draw_markup(esc(summary.get("text")), font_desc=f"Sans {fs(9.5)}") + (3.5 * scale)

        elif sec_key == "experiences" and experiences:
            draw_section_header("EXPERIÊNCIA")
            for exp in experiences:
                role_company = str(exp.get("role") or "").strip()
                if exp.get("company"):
                    role_company += f" - {exp['company']}"
                draw_entry_row(role_company, str(exp.get("period") or ""))
                for b in exp.get("bullets") or []:
                    b_str = str(b).strip()
                    if not b_str:
                        continue
                    draw_markup("•", font_desc=f"Sans Bold {fs(9.5)}", width=12.0, x_offset=2.0)
                    y += draw_markup(esc(b_str), font_desc=f"Sans {fs(9.5)}", width=CONTENT_W - 14.0, x_offset=14.0) + (2.2 * scale)
                techs = [str(t).strip() for t in (exp.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    y += draw_markup(f"<i>Tech Stack: {esc(', '.join(techs))}</i>", font_desc=f"Sans Italic {fs(9.2)}") + (1.8 * scale)
                y += 4.5 * scale

        elif sec_key == "projects" and projects:
            draw_section_header("PROJETOS")
            for proj in projects:
                name_ctx = str(proj.get("name") or "").strip()
                if proj.get("role_or_context"):
                    name_ctx += f" - {proj['role_or_context']}"
                draw_entry_row(name_ctx, str(proj.get("period") or ""))
                for b in proj.get("bullets") or []:
                    b_str = str(b).strip()
                    if not b_str:
                        continue
                    draw_markup("•", font_desc=f"Sans Bold {fs(9.5)}", width=12.0, x_offset=2.0)
                    y += draw_markup(esc(b_str), font_desc=f"Sans {fs(9.5)}", width=CONTENT_W - 14.0, x_offset=14.0) + (2.2 * scale)
                techs = [str(t).strip() for t in (proj.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    y += draw_markup(f"<i>Tech Stack: {esc(', '.join(techs))}</i>", font_desc=f"Sans Italic {fs(9.2)}") + (1.8 * scale)
                y += 4.5 * scale

        elif sec_key == "education" and (education or language_line):
            draw_section_header("EDUCAÇÃO")
            for edu in education:
                parts = [f"<b>{esc(edu.get('degree'))}</b>"]
                if edu.get("institution"):
                    parts.append(esc(edu.get("institution")))
                if edu.get("period"):
                    parts.append(esc(edu.get("period")))
                y += draw_markup(" - ".join(parts), font_desc=f"Sans {fs(9.6)}") + (1.4 * scale)
                if edu.get("details"):
                    y += draw_markup(esc(edu.get("details")), font_desc=f"Sans {fs(9.2)}") + (3.0 * scale)
            if language_line:
                y += 1.8 * scale
                y += draw_markup(esc(language_line), font_desc=f"Sans {fs(9.5)}") + (1.8 * scale)

    fits_single_page = y <= (PAGE_H - MARGIN_BOTTOM)
    surface.finish()
    surface.flush()
    return (b"" if dry_run else buf.getvalue()), fits_single_page


def _pdf_escape_winansi(text: str) -> bytes:
    """Codifica string UTF-8 para literal PDF WinAnsiEncoding (cp1252) com suporte a acentos."""
    raw = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return raw.encode("cp1252", errors="replace")


def _generate_pdf_pure_python(cv: Dict[str, Any], lang: str = "pt-BR") -> bytes:
    """
    Motor Universal de Fallback (Zero Dependências Externas):
    Gera um arquivo PDF 1.4 Vetorial real usando apenas biblioteca padrão Python,
    com fontes Type1 Helvetica (/F1 Regular, /F2 Bold, /F3 Italic) e WinAnsiEncoding.
    """
    PAGE_W = 595.28
    PAGE_H = 841.89
    MARGIN_X = 42.0
    y = PAGE_H - 42.0
    cmds: List[bytes] = []

    def add_text(txt: str, font: str, size: float, x: float, cur_y: float) -> None:
        esc_bytes = _pdf_escape_winansi(txt)
        cmds.append(
            f"BT /{font} {size:.1f} Tf 1 0 0 1 {x:.2f} {cur_y:.2f} Tm (".encode("ascii")
            + esc_bytes
            + b") Tj ET"
        )

    def add_line(y_pos: float) -> None:
        cmds.append(f"1.0 w {MARGIN_X:.2f} {y_pos:.2f} m {PAGE_W - MARGIN_X:.2f} {y_pos:.2f} l S".encode("ascii"))

    def add_section(title: str) -> None:
        nonlocal y
        y -= 10
        add_text(title.upper(), "F2", 10.5, MARGIN_X, y)
        y -= 4
        add_line(y)
        y -= 12

    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    add_text(str(header.get("full_name") or "Seu Nome"), "F2", 20.0, MARGIN_X, y)
    y -= 15
    if header.get("target_role"):
        add_text(str(header.get("target_role")), "F2", 10.2, MARGIN_X, y)
        y -= 13

    c1 = str(header.get("contact_line_1") or "").strip() or " | ".join(
        p for p in [f"Email: {header.get('email')}" if header.get("email") else "", str(header.get("location") or "")] if p
    )
    if c1:
        add_text(c1, "F1", 9.2, MARGIN_X, y)
        y -= 12
    c2 = str(header.get("contact_line_2") or "").strip() or " | ".join(
        p
        for p in [
            f"LinkedIn: {header.get('linkedin')}" if header.get("linkedin") else "",
            f"GitHub: {header.get('github')}" if header.get("github") else "",
            f"Contato: {header.get('phone')}" if header.get("phone") else "",
        ]
        if p
    )
    if c2:
        add_text(c2, "F1", 9.2, MARGIN_X, y)
        y -= 10

    section_order = cv.get("section_order") or ["summary", "experiences", "projects", "education"]
    edus = cv.get("education") or []
    lang_line = str(cv.get("language_line") or "").strip()

    for sec_key in section_order:
        if sec_key == "summary" and summary.get("enabled") and summary.get("text"):
            add_section("RESUMO PROFISSIONAL")
            for line in textwrap.wrap(str(summary["text"]), width=95):
                add_text(line, "F1", 9.5, MARGIN_X, y)
                y -= 12

        elif sec_key in ("experiences", "projects"):
            is_exp = sec_key == "experiences"
            sec_title = "EXPERIÊNCIA" if is_exp else "PROJETOS"
            items = (cv.get("experiences") if is_exp else cv.get("projects")) or []
            title_key = "role" if is_exp else "name"
            sub_key = "company" if is_exp else "role_or_context"
            if not items:
                continue
            add_section(sec_title)
            for item in items:
                left_t = str(item.get(title_key) or "")
                if item.get(sub_key):
                    left_t += f" - {item[sub_key]}"
                add_text(left_t, "F2", 10.0, MARGIN_X, y)
                per = str(item.get("period") or "")
                if per:
                    add_text(per, "F3", 9.5, PAGE_W - MARGIN_X - (len(per) * 4.8), y)
                y -= 13
                for b in item.get("bullets") or []:
                    wrapped = textwrap.wrap(str(b), width=92)
                    for idx, wline in enumerate(wrapped):
                        prefix = "- " if idx == 0 else "  "
                        add_text(prefix + wline, "F1", 9.5, MARGIN_X + 6, y)
                        y -= 12
                techs = [str(t).strip() for t in (item.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    add_text("Tech Stack: " + ", ".join(techs), "F3", 9.2, MARGIN_X, y)
                    y -= 15

        elif sec_key == "education" and (edus or lang_line):
            add_section("EDUCAÇÃO")
            for edu in edus:
                main_e = " - ".join(p for p in [str(edu.get("degree") or ""), str(edu.get("institution") or ""), str(edu.get("period") or "")] if p)
                add_text(main_e, "F2", 9.6, MARGIN_X, y)
                y -= 12
                if edu.get("details"):
                    add_text(str(edu.get("details")), "F1", 9.2, MARGIN_X, y)
                    y -= 13
            if lang_line:
                add_text(lang_line, "F1", 9.5, MARGIN_X, y)
                y -= 12

    stream_data = b"\n".join(cmds)
    objs: List[bytes] = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
        (
            b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] "
            b"/Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >> endobj"
        ),
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> endobj",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >> endobj",
        b"6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >> endobj",
        f"7 0 obj << /Length {len(stream_data)} >> stream\n".encode("ascii") + stream_data + b"\nendstream endobj",
    ]

    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets: List[int] = []
    for o in objs:
        offsets.append(out.tell())
        out.write(o + b"\n")
    xref_pos = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode("ascii"))
    out.write(
        f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return out.getvalue()
