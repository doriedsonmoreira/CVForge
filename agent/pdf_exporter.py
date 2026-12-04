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


def _get_layout_metrics(cv: Dict[str, Any]) -> Tuple[float, float, float, float, float]:
    layout = cv.get("layout_settings") if isinstance(cv.get("layout_settings"), dict) else {}
    font_pt = max(8.0, min(12.0, float(layout.get("font_pt", 10.0))))
    margin_y = max(6.0, min(25.0, float(layout.get("margin_y_mm", 14.0))))
    margin_x = max(8.0, min(26.0, float(layout.get("margin_x_mm", 16.0))))
    line_lh = max(1.12, min(1.60, float(layout.get("line_spacing", 1.38))))
    f_scale = font_pt / 10.0
    gap_scale = max(0.55, min(1.30, 1.0 - (1.38 - line_lh) * 1.6))
    return f_scale, margin_y, margin_x, line_lh, gap_scale


def render_sarah_chen_html(cv: Dict[str, Any], lang: str = "pt-BR", single_page: bool = False) -> str:
    """Gera o documento HTML autossuficiente no padrão ATS (STAR + XYZ + Tech Stack) sincronizado 1:1 com o Preview."""
    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    experiences: List[Dict[str, Any]] = cv.get("experiences") or []
    projects: List[Dict[str, Any]] = cv.get("projects") or []
    education: List[Dict[str, Any]] = cv.get("education") or []
    language_line = str(cv.get("language_line") or "").strip()
    f_scale, margin_y, margin_x, line_lh, gap_scale = _get_layout_metrics(cv)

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

    def pt(val: float) -> str:
        return f"{val * f_scale:.2f}pt"

    def gap(val: float) -> str:
        return f"{val * gap_scale:.2f}pt"

    if single_page:
        page_css = "@page { size: A4; margin: 0; }"
        body_box_css = "width: 210mm; max-height: 296.8mm; overflow: hidden;"
        container_css = f"width: 210mm; padding: {margin_y:.2f}mm {margin_x:.2f}mm;"
        entry_break_css = "auto"
        autofit_script = """
  <div id="pdfPageRuler" style="position:absolute;top:0;left:0;width:1px;height:296.6mm;visibility:hidden;pointer-events:none;"></div>
  <script>
    (function() {
      var c = document.querySelector('.cv-container');
      var r = document.getElementById('pdfPageRuler');
      if (c && r) {
        var maxH = r.offsetHeight;
        var curH = c.scrollHeight;
        if (maxH > 100 && curH > maxH) {
          c.style.zoom = (maxH / curH).toFixed(4);
        }
      }
    })();
  </script>"""
    else:
        page_css = f"@page {{ size: A4; margin: {margin_y:.2f}mm {margin_x:.2f}mm; }}"
        body_box_css = "width: 100%;"
        container_css = "max-width: 100%; margin: 0 auto;"
        entry_break_css = "avoid"
        autofit_script = ""

    return f"""<!DOCTYPE html>
<html lang="{esc(lang)}">
<head>
<meta charset="UTF-8">
<title>{esc(header.get("full_name", "Curriculo"))}</title>
<style>
  @font-face {{
    font-family: "Geist";
    src: local("Geist"), local("Fira Sans"), local("Noto Sans"), local("DejaVu Sans");
    font-weight: 400 700;
  }}
  @font-face {{
    font-family: "JetBrains Mono";
    src: local("JetBrains Mono"), local("Fira Mono"), local("DejaVu Sans Mono"), local("monospace");
    font-weight: 400 700;
  }}
  {page_css}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    font-family: "Geist", "Fira Sans", -apple-system, BlinkMacSystemFont, "DejaVu Sans", sans-serif;
    color: #111318; background: #ffffff; font-size: {pt(10.2)}; line-height: {line_lh:.2f};
    -webkit-print-color-adjust: exact;
    {body_box_css}
  }}
  .cv-container {{ {container_css} }}
  .cv-header {{ margin-bottom: {gap(11.0)}; }}
  .header-name {{ font-size: {pt(20.0)}; font-weight: 700; color: #0a0b0d; line-height: 1.18; letter-spacing: -0.02em; }}
  .header-role {{ font-size: {pt(10.5)}; font-weight: 600; color: #1f232b; margin-bottom: {gap(4.0)}; }}
  .header-contact {{ font-size: {pt(9.5)}; color: #3f4451; line-height: {max(1.18, line_lh - 0.02):.2f}; }}
  .cv-section {{ margin-top: {gap(11.0)}; }}
  .section-title {{
    font-size: {pt(10.0)}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #0a0b0d;
    border-bottom: 1.4px solid #181a20; padding-bottom: {gap(2.5)}; margin-bottom: {gap(6.0)};
  }}
  .summary-text {{ font-size: {pt(9.8)}; color: #181a20; margin-bottom: {gap(4.0)}; }}
  .entry {{ margin-bottom: {gap(9.0)}; page-break-inside: {entry_break_css}; }}
  .entry-header {{ display: flex; justify-content: space-between; align-items: baseline; flex-wrap: nowrap; gap: 14px; margin-bottom: {gap(2.5)}; }}
  .entry-title {{ flex: 1 1 auto; min-width: 0; font-weight: 700; font-size: {pt(10.2)}; color: #0a0b0d; }}
  .entry-period {{ flex: 0 0 auto; font-family: "JetBrains Mono", "DejaVu Sans Mono", monospace; font-size: {pt(9.2)}; color: #3f4451; white-space: nowrap; text-align: right; }}
  .entry-bullets {{ list-style-type: disc; margin-left: 15pt; margin-bottom: {gap(3.0)}; }}
  .entry-bullets li {{ margin-bottom: {gap(2.5)}; font-size: {pt(9.8)}; color: #181a20; }}
  .tech-stack {{ font-size: {pt(9.4)}; color: #3f4451; margin-top: {gap(2.0)}; }}
  .edu-entry {{ margin-bottom: {gap(5.0)}; }}
  .edu-main {{ font-size: {pt(10.0)}; color: #0a0b0d; }}
  .edu-details {{ font-size: {pt(9.5)}; color: #3f4451; margin-top: {gap(1.0)}; }}
  .language-line {{ font-size: {pt(9.6)}; font-weight: 500; color: #181a20; margin-top: {gap(5.0)}; }}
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
  </div>{autofit_script}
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


def generate_pdf_bytes(cv: Dict[str, Any], lang: str = "pt-BR", single_page: bool = False) -> bytes:
    """
    Compila o currículo em um PDF A4 vetorial 100% legível por ATS em qualquer OS,
    respeitando 1:1 os controles de layout (fonte, margens e espaçamento):
    1. Tenta Chromium/Edge/Chrome Headless primeiro (mesmo motor CSS do Live Preview!).
    2. Tenta PangoCairo nativo (Linux).
    3. Fallback universal: Gerador PDF 1.4 Vetorial em Python Puro (Zero dependências!).
    """
    browser_bin = find_chromium_binary()
    if browser_bin:
        try:
            return _generate_pdf_headless_browser(browser_bin, cv, lang, single_page=single_page)
        except Exception:
            pass

    if HAS_PANGOCAIRO:
        try:
            return _generate_pdf_pangocairo(cv, lang, single_page=single_page)
        except Exception:
            pass
    elif os.name == "posix" and Path("/usr/bin/python3").is_file():
        try:
            import json as _json
            payload = _json.dumps({"cv": cv, "lang": lang, "single_page": single_page}).encode("utf-8")
            helper = (
                "import sys, json; "
                "from agent.pdf_exporter import HAS_PANGOCAIRO, _generate_pdf_pangocairo; "
                "assert HAS_PANGOCAIRO; "
                "d = json.loads(sys.stdin.buffer.read().decode('utf-8')); "
                "sys.stdout.buffer.write(_generate_pdf_pangocairo(d['cv'], d['lang'], single_page=d['single_page']))"
            )
            res = subprocess.run(
                ["/usr/bin/python3", "-c", helper],
                input=payload,
                capture_output=True,
                timeout=15,
                cwd=str(Path(__file__).resolve().parent.parent),
            )
            if res.returncode == 0 and res.stdout.startswith(b"%PDF-"):
                return res.stdout
        except Exception:
            pass

    return _generate_pdf_pure_python(cv, lang)


def _generate_pdf_headless_browser(
    browser_bin: str,
    cv: Dict[str, Any],
    lang: str,
    single_page: bool = False,
) -> bytes:
    html_content = render_sarah_chen_html(cv, lang=lang, single_page=single_page)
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


def _generate_pdf_pangocairo(cv: Dict[str, Any], lang: str = "pt-BR", single_page: bool = False) -> bytes:
    """
    Renderiza o currículo em PangoCairo aplicando `layout_settings` do usuário
    (e Auto-Fit adicional caso `single_page=True` e ainda ultrapasse 1 folha A4).
    """
    if not single_page:
        final_bytes, _ = _try_render_pangocairo_single_page(cv, lang, 1.0, dry_run=False, allow_multipage=True)
        return final_bytes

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
    allow_multipage: bool = False,
) -> Tuple[bytes, bool]:
    PAGE_W = 595.28
    PAGE_H = 841.89
    f_user, margin_y_mm, margin_x_mm, line_lh, gap_user = _get_layout_metrics(cv)
    mm_to_pt = 72.0 / 25.4
    MARGIN_X = max(20.0, margin_x_mm * mm_to_pt * scale)
    MARGIN_TOP = max(18.0, margin_y_mm * mm_to_pt * scale)
    MARGIN_BOTTOM = max(18.0, margin_y_mm * mm_to_pt * scale)
    CONTENT_W = PAGE_W - (2 * MARGIN_X)
    eff_font_scale = f_user * scale
    eff_gap_scale = gap_user * scale

    buf = io.BytesIO()
    surface = cairo.PDFSurface(buf, PAGE_W, PAGE_H)
    ctx = cairo.Context(surface)
    y = MARGIN_TOP

    def fs(base_pt: float) -> str:
        return f"{base_pt * eff_font_scale:.2f}"

    pango_lh = max(0.88, (line_lh / 1.32) * (0.94 + 0.06 * scale))

    def make_layout(font_desc: str, width: Optional[float] = None, align: Any = Pango.Alignment.LEFT) -> Any:
        layout = PangoCairo.create_layout(ctx)
        PangoCairo.context_set_resolution(layout.get_context(), 72.0)
        layout.set_font_description(Pango.FontDescription(font_desc))
        if width is not None:
            layout.set_width(int(width * Pango.SCALE))
            layout.set_wrap(Pango.WrapMode.WORD_CHAR)
        layout.set_alignment(align)
        if hasattr(layout, "set_line_spacing"):
            layout.set_line_spacing(pango_lh)
        return layout

    def ensure_space(needed_h: float) -> None:
        nonlocal y
        if allow_multipage and y + needed_h > PAGE_H - MARGIN_BOTTOM and y > MARGIN_TOP + 10:
            if not dry_run:
                ctx.show_page()
            y = MARGIN_TOP

    def draw_markup(
        markup: str,
        font_desc: str = "Sans 10",
        width: float = CONTENT_W,
        x_offset: float = 0.0,
        align: Any = Pango.Alignment.LEFT,
        color: Tuple[float, float, float] = (0.07, 0.07, 0.07),
        extra_after: float = 0.0,
        advance_y: bool = True,
    ) -> float:
        nonlocal y
        layout = make_layout(font_desc, width=width, align=align)
        layout.set_markup(markup, -1)

        _, logical_rect = layout.get_extents()
        h = float(logical_rect.height) / Pango.SCALE
        if advance_y:
            ensure_space(h)

        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(*color)
            ctx.move_to(MARGIN_X + x_offset, y)
            PangoCairo.show_layout(ctx, layout)
            ctx.restore()

        if advance_y:
            y = y + h + extra_after
        return h

    def draw_bullet_item(text_str: str) -> None:
        nonlocal y
        layout = make_layout(f"Sans {fs(9.8)}", width=CONTENT_W - 14.0)
        layout.set_markup(esc(text_str), -1)
        _, logical_rect = layout.get_extents()
        h = float(logical_rect.height) / Pango.SCALE

        ensure_space(h)
        draw_markup("•", font_desc=f"Sans Bold {fs(9.8)}", width=12.0, x_offset=2.0, advance_y=False)
        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(0.09, 0.10, 0.12)
            ctx.move_to(MARGIN_X + 14.0, y)
            PangoCairo.show_layout(ctx, layout)
            ctx.restore()
        y = y + h + (2.4 * eff_gap_scale)

    def draw_section_header(title: str) -> None:
        nonlocal y
        y = y + (8.5 * eff_gap_scale)
        ensure_space(28.0)
        draw_markup(f"<b>{esc(title.upper())}</b>", font_desc=f"Sans Bold {fs(10.0)}", color=(0.0, 0.0, 0.0), extra_after=2.2 * eff_gap_scale)
        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(0.1, 0.1, 0.1)
            ctx.set_line_width(1.1)
            ctx.move_to(MARGIN_X, y)
            ctx.line_to(PAGE_W - MARGIN_X, y)
            ctx.stroke()
            ctx.restore()
        y = y + (5.8 * eff_gap_scale)

    def draw_entry_row(left_title: str, right_period: str) -> None:
        nonlocal y
        layout_right = make_layout(f"Monospace {fs(9.2)}")
        layout_right.set_markup(esc(right_period), -1)
        _, r_rect = layout_right.get_extents()
        r_w = float(r_rect.width) / Pango.SCALE

        left_w = max(150.0, CONTENT_W - r_w - 14.0)
        layout_left = make_layout(f"Sans Bold {fs(10.2)}", width=left_w)
        layout_left.set_markup(f"<b>{esc(left_title)}</b>", -1)
        _, l_rect = layout_left.get_extents()
        row_h = max(float(l_rect.height) / Pango.SCALE, float(r_rect.height) / Pango.SCALE)

        ensure_space(row_h + 16.0)
        if not dry_run:
            ctx.save()
            ctx.set_source_rgb(0.24, 0.27, 0.32)
            ctx.move_to(PAGE_W - MARGIN_X - r_w, y + 0.5)
            PangoCairo.show_layout(ctx, layout_right)
            ctx.set_source_rgb(0.04, 0.04, 0.05)
            ctx.move_to(MARGIN_X, y)
            PangoCairo.show_layout(ctx, layout_left)
            ctx.restore()

        y = y + row_h + (2.5 * eff_gap_scale)

    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    experiences: List[Dict[str, Any]] = cv.get("experiences") or []
    projects: List[Dict[str, Any]] = cv.get("projects") or []
    education: List[Dict[str, Any]] = cv.get("education") or []
    language_line = str(cv.get("language_line") or "").strip()

    lbl_summary = "RESUMO PROFISSIONAL"

    full_name = header.get("full_name") or "Seu Nome"
    draw_markup(f"<b>{esc(full_name)}</b>", font_desc=f"Sans Bold {fs(20.0)}", color=(0.04, 0.04, 0.05), extra_after=1.8 * eff_gap_scale)

    if header.get("target_role"):
        draw_markup(f"<b>{esc(header['target_role'])}</b>", font_desc=f"Sans Bold {fs(10.5)}", color=(0.12, 0.14, 0.17), extra_after=2.5 * eff_gap_scale)

    line1_str = str(header.get("contact_line_1") or "").strip()
    if not line1_str:
        c1 = []
        if header.get("email"):
            c1.append(f"Email: {header['email']}")
        if header.get("location"):
            c1.append(str(header["location"]))
        line1_str = " | ".join(c1)
    if line1_str:
        draw_markup(esc(line1_str), font_desc=f"Sans {fs(9.5)}", color=(0.24, 0.27, 0.32), extra_after=1.4 * eff_gap_scale)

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
        draw_markup(esc(line2_str), font_desc=f"Sans {fs(9.5)}", color=(0.24, 0.27, 0.32), extra_after=2.5 * eff_gap_scale)

    section_order = cv.get("section_order") or ["summary", "experiences", "projects", "education"]

    for sec_key in section_order:
        if sec_key == "summary" and summary.get("enabled") and str(summary.get("text") or "").strip():
            draw_section_header(lbl_summary)
            draw_markup(esc(summary.get("text")), font_desc=f"Sans {fs(9.8)}", extra_after=3.5 * eff_gap_scale)

        elif sec_key == "experiences" and experiences:
            draw_section_header("EXPERIÊNCIA")
            for exp in experiences:
                role_company = str(exp.get("role") or "").strip()
                if exp.get("company"):
                    role_company += f" - {exp['company']}"
                draw_entry_row(role_company, str(exp.get("period") or ""))
                for b in exp.get("bullets") or []:
                    b_str = str(b).strip()
                    if b_str:
                        draw_bullet_item(b_str)
                techs = [str(t).strip() for t in (exp.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    draw_markup(f"<i>Tech Stack: {esc(', '.join(techs))}</i>", font_desc=f"Sans Italic {fs(9.4)}", color=(0.24, 0.27, 0.32), extra_after=1.8 * eff_gap_scale)
                y = y + (5.5 * eff_gap_scale)

        elif sec_key == "projects" and projects:
            draw_section_header("PROJETOS")
            for proj in projects:
                name_ctx = str(proj.get("name") or "").strip()
                if proj.get("role_or_context"):
                    name_ctx += f" - {proj['role_or_context']}"
                draw_entry_row(name_ctx, str(proj.get("period") or ""))
                for b in proj.get("bullets") or []:
                    b_str = str(b).strip()
                    if b_str:
                        draw_bullet_item(b_str)
                techs = [str(t).strip() for t in (proj.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    draw_markup(f"<i>Tech Stack: {esc(', '.join(techs))}</i>", font_desc=f"Sans Italic {fs(9.4)}", color=(0.24, 0.27, 0.32), extra_after=1.8 * eff_gap_scale)
                y = y + (5.5 * eff_gap_scale)

        elif sec_key == "education" and (education or language_line):
            draw_section_header("EDUCAÇÃO")
            for edu in education:
                parts = [f"<b>{esc(edu.get('degree'))}</b>"]
                if edu.get("institution"):
                    parts.append(esc(edu.get("institution")))
                if edu.get("period"):
                    parts.append(esc(edu.get("period")))
                draw_markup(" - ".join(parts), font_desc=f"Sans {fs(10.0)}", extra_after=1.5 * eff_gap_scale)
                if edu.get("details"):
                    draw_markup(esc(edu.get("details")), font_desc=f"Sans {fs(9.5)}", color=(0.24, 0.27, 0.32), extra_after=3.0 * eff_gap_scale)
            if language_line:
                y = y + (2.0 * eff_gap_scale)
                draw_markup(esc(language_line), font_desc=f"Sans {fs(9.6)}", extra_after=1.8 * eff_gap_scale)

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
    f_scale, margin_y_mm, margin_x_mm, line_lh, gap_scale = _get_layout_metrics(cv)
    mm_to_pt = 72.0 / 25.4
    MARGIN_X = margin_x_mm * mm_to_pt
    y = PAGE_H - (margin_y_mm * mm_to_pt) - (14.0 * f_scale)
    step_line = 12.0 * f_scale * (line_lh / 1.38)
    wrap_chars = max(72, int(92 * (45.0 / max(22.0, MARGIN_X)) / f_scale))
    cmds: List[bytes] = []

    def add_text(txt: str, font: str, size: float, x: float, cur_y: float) -> None:
        esc_bytes = _pdf_escape_winansi(txt)
        cmds.append(
            f"BT /{font} {size * f_scale:.2f} Tf 1 0 0 1 {x:.2f} {cur_y:.2f} Tm (".encode("ascii")
            + esc_bytes
            + b") Tj ET"
        )

    def add_line(y_pos: float) -> None:
        cmds.append(f"1.0 w {MARGIN_X:.2f} {y_pos:.2f} m {PAGE_W - MARGIN_X:.2f} {y_pos:.2f} l S".encode("ascii"))

    def add_section(title: str) -> None:
        nonlocal y
        y -= 10.0 * gap_scale
        add_text(title.upper(), "F2", 10.2, MARGIN_X, y)
        y -= 4.0 * gap_scale
        add_line(y)
        y -= 11.5 * gap_scale

    header = cv.get("header") or {}
    summary = cv.get("summary") or {}
    add_text(str(header.get("full_name") or "Seu Nome"), "F2", 20.0, MARGIN_X, y)
    y -= 14.5 * gap_scale
    if header.get("target_role"):
        add_text(str(header.get("target_role")), "F2", 10.2, MARGIN_X, y)
        y -= 12.5 * gap_scale

    c1 = str(header.get("contact_line_1") or "").strip() or " | ".join(
        p for p in [f"Email: {header.get('email')}" if header.get("email") else "", str(header.get("location") or "")] if p
    )
    if c1:
        add_text(c1, "F1", 9.2, MARGIN_X, y)
        y -= step_line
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
        y -= 9.5 * gap_scale

    section_order = cv.get("section_order") or ["summary", "experiences", "projects", "education"]
    edus = cv.get("education") or []
    lang_line = str(cv.get("language_line") or "").strip()

    for sec_key in section_order:
        if sec_key == "summary" and summary.get("enabled") and summary.get("text"):
            add_section("RESUMO PROFISSIONAL")
            for line in textwrap.wrap(str(summary["text"]), width=wrap_chars):
                add_text(line, "F1", 9.5, MARGIN_X, y)
                y -= step_line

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
                    add_text(per, "F3", 9.2, PAGE_W - MARGIN_X - (len(per) * 4.6 * f_scale), y)
                y -= step_line + 1.0
                for b in item.get("bullets") or []:
                    wrapped = textwrap.wrap(str(b), width=wrap_chars)
                    for idx, wline in enumerate(wrapped):
                        prefix = "- " if idx == 0 else "  "
                        add_text(prefix + wline, "F1", 9.5, MARGIN_X + 6, y)
                        y -= step_line
                techs = [str(t).strip() for t in (item.get("tech_stack") or []) if str(t).strip()]
                if techs:
                    add_text("Tech Stack: " + ", ".join(techs), "F3", 9.2, MARGIN_X, y)
                    y -= step_line + (2.5 * gap_scale)

        elif sec_key == "education" and (edus or lang_line):
            add_section("EDUCAÇÃO")
            for edu in edus:
                main_e = " - ".join(p for p in [str(edu.get("degree") or ""), str(edu.get("institution") or ""), str(edu.get("period") or "")] if p)
                add_text(main_e, "F2", 9.6, MARGIN_X, y)
                y -= step_line
                if edu.get("details"):
                    add_text(str(edu.get("details")), "F1", 9.2, MARGIN_X, y)
                    y -= step_line + 1.0
            if lang_line:
                add_text(lang_line, "F1", 9.5, MARGIN_X, y)
                y -= step_line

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
