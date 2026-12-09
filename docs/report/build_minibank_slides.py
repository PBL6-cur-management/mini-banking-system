"""Build the pure minimalist white-and-blue 15-slide MiniBank SOA defense deck.

Requires: python-pptx, Pillow, lxml.
Output:   D:\\Workspace\\Nam5\\KTHDV-Project-Banking\\mini-banking-system\\docs\\report\\SOA-MiniBank-Slide.pptx
"""
from __future__ import annotations

from io import BytesIO
import os
from pathlib import Path
from zipfile import ZipFile

from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageFont
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

# ---------------------------------------------------------------------------
# Paths & Slide Geometry (16:9 Widescreen)
# ---------------------------------------------------------------------------
ROOT = Path(r"D:\Workspace\Nam5\KTHDV-Project-Banking\mini-banking-system")
REPORT = ROOT / "docs" / "report"
ASSETS = REPORT / "assets"
DIAG = REPORT / "diagrams"
UI = ASSETS / "ui"
OUTPUT = REPORT / "SOA-MiniBank-Slide.pptx"

W = 13 + 1 / 3  # 13.3333 in
H = 7.5         # 7.5000 in
M_X = 0.60      # Left / right page margin
CONTENT_W = W - 2 * M_X  # 12.1333 in

# ---------------------------------------------------------------------------
# Pure Minimalist White + Blue Palette (Apple / Google / DUT Academic Clean)
# ---------------------------------------------------------------------------
WHITE = "FFFFFF"        # Slide background on ALL 15 slides
BLUE = "1D4ED8"         # Sole accent color (Royal / DUT Blue)
BLUE_TINT = "EFF6FF"    # Subtle tint ONLY for closing box & summary strip
BLUE_BORDER = "BFDBFE"  # Thin border for subtle light-blue box
INK = "111827"          # Titles & bold headings
BODY = "374151"         # Body prose
SCHOOL = "4B5563"       # Cover university header
MUTED = "6B7280"        # Footer, captions, MSSV
RULE = "E5E7EB"         # Thin 0.75 pt hairline dividers & screenshot frames
ROW_ALT = "F8FAFC"      # Subtle alternating table row

# ---------------------------------------------------------------------------
# Font Discovery (Segoe UI with exact TrueType metrics for zero-overflow checks)
# ---------------------------------------------------------------------------
FONT_REGULAR = "Segoe UI"
FONT_SEMIBOLD = "Segoe UI Semibold"
_WIN_FONTS = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
_TTF_REGULAR = _WIN_FONTS / "segoeui.ttf"
_TTF_BOLD = _WIN_FONTS / "segoeuib.ttf"
_TTF_SEMIBOLD = _WIN_FONTS / "seguisb.ttf"
if not _TTF_SEMIBOLD.exists():
    _TTF_SEMIBOLD = _TTF_BOLD
    FONT_SEMIBOLD = FONT_REGULAR

# Tracking lists for automated QA verification
overflow_issues: list[str] = []
orphan_issues: list[str] = []
expected_picture_count = 0


def rgb(hex_str: str) -> RGBColor:
    return RGBColor.from_string(hex_str)


def _font_file(bold: bool = False, semibold: bool = False) -> Path:
    if bold:
        return _TTF_BOLD
    if semibold:
        return _TTF_SEMIBOLD
    return _TTF_REGULAR


def _wrap_paragraphs(
    text: str,
    width_in: float,
    size_pt: float,
    bold: bool = False,
    semibold: bool = False,
    width_factor: float = 0.96,
) -> list[list[str]]:
    """Wrap text into per-paragraph line lists using 4x TrueType glyph width."""
    ft = ImageFont.truetype(str(_font_file(bold=bold, semibold=semibold)), round(size_pt * 4))
    max_px = width_in * 72 * 4 * width_factor
    wrapped_paras: list[list[str]] = []
    for para in text.split("\n"):
        if not para.strip():
            wrapped_paras.append([""])
            continue
        lines: list[str] = []
        line = ""
        for word in para.split(" "):
            if not word:
                continue
            trial = f"{line} {word}".strip()
            if line and ft.getlength(trial) > max_px:
                lines.append(line)
                line = word
            else:
                line = trial
        lines.append(line)
        wrapped_paras.append(lines)
    return wrapped_paras


def _measure_wrapped_lines(
    text: str, width_in: float, size_pt: float, bold: bool = False, semibold: bool = False
) -> int:
    """Estimate wrapped line count conservatively using 4x TrueType glyph width."""
    return sum(len(pl) for pl in _wrap_paragraphs(text, width_in, size_pt, bold=bold, semibold=semibold))


def _verify_fit(
    slide_idx: int,
    label: str,
    width_in: float,
    height_in: float,
    blocks: list[tuple[str, float, bool, bool, float, float]],
    check_orphans: bool = True,
) -> None:
    """Check vertical fit AND flag any 1-word orphan wrap on multi-line paragraphs.

    Each block: (text, size_pt, bold, semibold, line_mult, space_after_pt)
    """
    used_pt = 0.0
    for txt, sz, is_b, is_sb, lmult, after_pt in blocks:
        paras = _wrap_paragraphs(txt, width_in, sz, bold=is_b, semibold=is_sb, width_factor=0.96)
        nlines = sum(len(pl) for pl in paras)
        used_pt += nlines * sz * lmult + after_pt
        if check_orphans:
            # Check conservative (0.95, 0.97) and near-exact (0.99) PowerPoint widths
            seen_orphans: set[str] = set()
            for wf in (0.95, 0.97, 0.99):
                w_paras = paras if wf == 0.96 else _wrap_paragraphs(
                    txt, width_in, sz, bold=is_b, semibold=is_sb, width_factor=wf
                )
                for pl in w_paras:
                    if len(pl) >= 2:
                        last_line = pl[-1].strip()
                        if len(last_line.split()) == 1 and last_line not in seen_orphans:
                            seen_orphans.add(last_line)
                            orphan_issues.append(
                                f"Slide {slide_idx} [{label}] (wf={wf:.2f}): 1-word orphan '{last_line}' in \"{txt}\""
                            )
    avail_pt = height_in * 72.0
    if used_pt > avail_pt * 0.96:
        overflow_issues.append(
            f"Slide {slide_idx} [{label}]: used {used_pt:.1f}pt > avail {avail_pt:.1f}pt "
            f"(box {width_in:.2f}x{height_in:.2f} in)"
        )


def _style_run(
    run,
    size_pt: float,
    color: str = BODY,
    bold: bool = False,
    semibold: bool = False,
) -> None:
    run.font.name = FONT_SEMIBOLD if (semibold and not bold) else FONT_REGULAR
    run.font.size = Pt(size_pt)
    run.font.bold = bold
    run.font.color.rgb = rgb(color)
    rPr = run._r.get_or_add_rPr()
    rPr.set("lang", "vi-VN")
    rPr.set("noProof", "1")
    rPr.set("dirty", "0")


def _new_slide(prs: Presentation):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = rgb(WHITE)
    return slide


def _add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    fill: str | None = None,
    stroke: str | None = None,
    stroke_pt: float = 0.75,
    rounded: bool = False,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.shadow.inherit = False
    if rounded and len(shp.adjustments) > 0:
        shp.adjustments[0] = 0.04
    if fill:
        shp.fill.solid()
        shp.fill.fore_color.rgb = rgb(fill)
    else:
        shp.fill.background()
    if stroke:
        shp.line.color.rgb = rgb(stroke)
        shp.line.width = Pt(stroke_pt)
    else:
        shp.line.fill.background()
    return shp


def _add_hline(slide, x: float, y: float, w: float, color: str = RULE, height_in: float = 0.011):
    """Crisp flat horizontal hairline (0.75 pt ≈ 0.0104 in)."""
    return _add_rect(slide, x, y, w, height_in, fill=color, stroke=None)


def _add_textbox(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    size: float = 13.5,
    color: str = BODY,
    bold: bool = False,
    semibold: bool = False,
    align=PP_ALIGN.LEFT,
    anchor=MSO_ANCHOR.TOP,
    line_mult: float = 1.25,
    slide_idx: int = 0,
    label: str = "text",
):
    _verify_fit(slide_idx, label, w, h, [(text, size, bold, semibold, line_mult, 0.0)])
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tb.shadow.inherit = False
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0

    lines = text.split("\n")
    for idx, line in enumerate(lines):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = Pt(size * line_mult)
        p.space_before = Pt(0)
        p.space_after = Pt(0)
        run = p.add_run()
        run.text = line
        _style_run(run, size, color=color, bold=bold, semibold=semibold)
    return tb


def _add_chrome(slide, slide_num: int, title: str) -> None:
    """Standard minimalist header & footer for content slides 2..15."""
    assert ":" not in title, f"Title must not contain colon: {title}"
    _add_textbox(
        slide,
        M_X,
        0.38,
        CONTENT_W,
        0.55,
        title,
        size=24,
        color=INK,
        bold=True,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.MIDDLE,
        line_mult=1.12,
        slide_idx=slide_num,
        label="title",
    )
    # Full-width hairline at y=1.05" + short 0.85" royal-blue highlight on the left
    _add_hline(slide, M_X, 1.05, CONTENT_W, color=RULE, height_in=0.011)
    _add_hline(slide, M_X, 1.042, 0.85, color=BLUE, height_in=0.026)

    # Footer hairline at y=7.02"
    _add_hline(slide, M_X, 7.02, CONTENT_W, color=RULE, height_in=0.011)
    _add_textbox(
        slide,
        M_X,
        7.09,
        8.50,
        0.28,
        "MiniBank · Kiến Trúc Hướng Dịch Vụ · Nhóm 23Nh11",
        size=9,
        color=MUTED,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=slide_num,
        label="footer-left",
    )
    _add_textbox(
        slide,
        W - M_X - 1.20,
        7.09,
        1.20,
        0.28,
        f"{slide_num} / 15",
        size=9,
        color=BLUE,
        bold=True,
        align=PP_ALIGN.RIGHT,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=slide_num,
        label="footer-right",
    )


def _set_notes(slide, notes_text: str) -> None:
    notes_slide = slide.notes_slide
    tf = notes_slide.notes_text_frame
    tf.clear()
    for idx, para_txt in enumerate(notes_text.strip().split("\n")):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        run = p.add_run()
        run.text = para_txt
        rPr = run._r.get_or_add_rPr()
        rPr.set("lang", "vi-VN")
        rPr.set("noProof", "1")


def _pil_to_bytes(im: Image.Image) -> BytesIO:
    buf = BytesIO()
    im.save(buf, format="PNG", optimize=True)
    buf.seek(0)
    return buf


def _trim_white_margin(path: Path, pad_px: int = 10) -> Image.Image:
    im = Image.open(path).convert("RGB")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    diff = ImageChops.difference(im, bg)
    bbox = diff.getbbox()
    if not bbox:
        return im
    x0 = max(0, bbox[0] - pad_px)
    y0 = max(0, bbox[1] - pad_px)
    x1 = min(im.width, bbox[2] + pad_px)
    y1 = min(im.height, bbox[3] + pad_px)
    return im.crop((x0, y0, x1, y1))


def _add_image_fit(
    slide,
    img_source: Path | Image.Image,
    x: float,
    y: float,
    max_w: float,
    max_h: float,
    align_h: str = "center",
    align_v: str = "middle",
    frame: bool = False,
    trim_white: bool = False,
):
    """Place an image inside (x, y, max_w, max_h) with 100% aspect-ratio preservation."""
    global expected_picture_count
    if isinstance(img_source, Path):
        assert img_source.exists(), f"Missing image: {img_source}"
        im = _trim_white_margin(img_source) if trim_white else Image.open(img_source)
    else:
        im = img_source

    iw, ih = im.size
    ratio = iw / ih
    box_ratio = max_w / max_h
    if ratio >= box_ratio:
        draw_w = max_w
        draw_h = max_w / ratio
    else:
        draw_h = max_h
        draw_w = max_h * ratio

    if align_h == "left":
        px = x
    elif align_h == "right":
        px = x + (max_w - draw_w)
    else:
        px = x + (max_w - draw_w) / 2

    if align_v == "top":
        py = y
    elif align_v == "bottom":
        py = y + (max_h - draw_h)
    else:
        py = y + (max_h - draw_h) / 2

    stream = _pil_to_bytes(im)
    pic = slide.shapes.add_picture(stream, Inches(px), Inches(py), Inches(draw_w), Inches(draw_h))
    pic.shadow.inherit = False
    if frame:
        pic.line.color.rgb = rgb(RULE)
        pic.line.width = Pt(0.75)
    expected_picture_count += 1
    return (px, py, draw_w, draw_h)


def _add_right_points(
    slide,
    slide_idx: int,
    x: float,
    y: float,
    w: float,
    h: float,
    items: list[tuple[str, str]],
    heading_size: float = 14.0,
    body_size: float = 13.5,
    gap_after_item_pt: float = 16.0,
    numbered: bool = True,
    anchor=MSO_ANCHOR.MIDDLE,
) -> None:
    """Clean borderless vertical commentary list (NO box, NO vertical bar)."""
    blocks: list[tuple[str, float, bool, bool, float, float]] = []
    for idx, (head, body) in enumerate(items):
        prefix = f"{idx + 1}. " if numbered else ""
        blocks.append((f"{prefix}{head}", heading_size, True, False, 1.20, 4.0))
        after = gap_after_item_pt if idx < len(items) - 1 else 0.0
        blocks.append((body, body_size, False, False, 1.28, after))
    _verify_fit(slide_idx, "right-points", w, h, blocks)

    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tb.shadow.inherit = False
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0

    first = True
    for idx, (head, body) in enumerate(items):
        p_head = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p_head.alignment = PP_ALIGN.LEFT
        p_head.line_spacing = Pt(heading_size * 1.20)
        p_head.space_before = Pt(0)
        p_head.space_after = Pt(4)
        r_h = p_head.add_run()
        r_h.text = f"{idx + 1}. {head}" if numbered else head
        _style_run(r_h, heading_size, color=BLUE, bold=True)

        p_body = tf.add_paragraph()
        p_body.alignment = PP_ALIGN.LEFT
        p_body.line_spacing = Pt(body_size * 1.28)
        p_body.space_before = Pt(0)
        p_body.space_after = Pt(gap_after_item_pt if idx < len(items) - 1 else 0)
        r_b = p_body.add_run()
        r_b.text = body
        _style_run(r_b, body_size, color=BODY, bold=False)


def _add_bottom_3cols(
    slide,
    slide_idx: int,
    cols: list[tuple[str, str]],
    top_y: float = 5.36,
    height_in: float = 1.50,
) -> None:
    """Three clean borderless bottom columns with a thin top #E5E7EB hairline."""
    _add_hline(slide, M_X, top_y, CONTENT_W, color=RULE, height_in=0.011)
    gap = 0.42
    col_w = (CONTENT_W - 2 * gap) / 3.0
    text_y = top_y + 0.14
    text_h = height_in - 0.14

    for idx, (head, body) in enumerate(cols):
        cx = M_X + idx * (col_w + gap)
        blocks = [
            (f"{idx + 1}. {head}", 13.5, True, False, 1.18, 4.0),
            (body, 12.5, False, False, 1.24, 0.0),
        ]
        _verify_fit(slide_idx, f"bottom-col-{idx+1}", col_w, text_h, blocks)

        tb = slide.shapes.add_textbox(Inches(cx), Inches(text_y), Inches(col_w), Inches(text_h))
        tb.shadow.inherit = False
        tf = tb.text_frame
        tf.word_wrap = True
        tf.auto_size = MSO_AUTO_SIZE.NONE
        tf.vertical_anchor = MSO_ANCHOR.TOP
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0

        p_h = tf.paragraphs[0]
        p_h.line_spacing = Pt(13.5 * 1.18)
        p_h.space_before = Pt(0)
        p_h.space_after = Pt(4)
        rh = p_h.add_run()
        rh.text = f"{idx + 1}. {head}"
        _style_run(rh, 13.5, color=BLUE, bold=True)

        p_b = tf.add_paragraph()
        p_b.line_spacing = Pt(12.5 * 1.24)
        p_b.space_before = Pt(0)
        p_b.space_after = Pt(0)
        rb = p_b.add_run()
        rb.text = body
        _style_run(rb, 12.5, color=BODY, bold=False)


def _clear_table_style(tbl) -> None:
    """Use PowerPoint's No Style / No Grid table style so exact #E5E7EB borders render cleanly."""
    tblPr = tbl._tbl.tblPr
    style_el = tblPr.find(qn("a:tableStyleId"))
    if style_el is None:
        style_el = etree.SubElement(tblPr, qn("a:tableStyleId"))
    style_el.text = "{2D5ABB26-0587-4C30-8999-92F81FD0307C}"
    for attr in ("firstRow", "bandRow", "lastRow", "firstCol", "lastCol", "bandCol"):
        tblPr.set(attr, "0")


def _set_cell_borders(cell, color_hex: str = RULE, width_pt: float = 0.75) -> None:
    """Insert a:lnL/R/T/B in strict OOXML schema order (before fill elements)."""
    tcPr = cell._tc.get_or_add_tcPr()
    w_emu = str(int(width_pt * 12700))
    sides = ("lnL", "lnR", "lnT", "lnB")
    for side in sides:
        old = tcPr.find(qn(f"a:{side}"))
        if old is not None:
            tcPr.remove(old)
    for idx, side in enumerate(sides):
        ln = etree.Element(qn(f"a:{side}"), w=w_emu, cap="flat", cmpd="sng", algn="ctr")
        sf = etree.SubElement(ln, qn("a:solidFill"))
        etree.SubElement(sf, qn("a:srgbClr"), val=color_hex)
        etree.SubElement(ln, qn("a:prstDash"), val="solid")
        tcPr.insert(idx, ln)


def _style_table_cell(
    cell,
    text: str,
    size_pt: float,
    color: str,
    fill: str,
    bold: bool = False,
    align=PP_ALIGN.LEFT,
    pad_lr: float = 0.12,
    pad_tb: float = 0.06,
    border_color: str = RULE,
) -> None:
    cell.fill.solid()
    cell.fill.fore_color.rgb = rgb(fill)
    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
    cell.margin_left = Inches(pad_lr)
    cell.margin_right = Inches(pad_lr)
    cell.margin_top = Inches(pad_tb)
    cell.margin_bottom = Inches(pad_tb)
    _set_cell_borders(cell, color_hex=border_color, width_pt=0.75)

    tf = cell.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = Pt(size_pt * 1.22)
    p.space_before = Pt(0)
    p.space_after = Pt(0)
    run = p.add_run()
    run.text = text
    _style_run(run, size_pt, color=color, bold=bold)


def _build_ops_top_composite() -> Image.Image:
    """Crisp composite from 09-staff-soa-ops.png: 5 services + RabbitMQ card + recovery bar."""
    src = Image.open(UI / "09-staff-soa-ops.png").convert("RGB")
    matrix = src.crop((238, 232, 1416, 724))      # 1178 x 492 (+6 px top air above heading)
    rec_bar = src.crop((238, 972, 1416, 1066))    # 1178 x 94  (+17 px bottom air under button)
    sep_h = 10
    out = Image.new("RGB", (matrix.width, matrix.height + sep_h + rec_bar.height), (255, 255, 255))
    out.paste(matrix, (0, 0))
    draw = ImageDraw.Draw(out)
    line_y = matrix.height + sep_h // 2
    draw.line([(24, line_y), (matrix.width - 24, line_y)], fill=(229, 231, 235), width=2)
    out.paste(rec_bar, (0, matrix.height + sep_h))
    return out


def _build_saga_strip() -> Image.Image:
    """Restore top half of the 4 CSS-clipped timeline dots with symmetric padding."""
    src = Image.open(UI / "09-staff-soa-ops.png").convert("RGB")
    # Restore top half of the 4 CSS-clipped timeline dots by vertical mirror of y=1343..1348 -> 1337..1342
    for x0, x1 in ((309, 325), (575, 591), (841, 857), (1107, 1123)):
        bottom_half = src.crop((x0, 1343, x1, 1349)).transpose(Image.FLIP_TOP_BOTTOM)
        src.paste(bottom_half, (x0, 1337))
    # Symmetric 12 px top padding (1305-12=1293) and 12 px bottom padding (1478+12=1490)
    core = src.crop((276, 1293, 1380, 1490))  # 1104 x 197
    # Pad 24 px matching card tint left & right so ratio = 1152/197 = 5.8477 -> renders full 12.133" x 2.075"
    pad_x = 24
    out = Image.new("RGB", (core.width + 2 * pad_x, core.height), (247, 249, 253))
    out.paste(core, (pad_x, 0))
    return out


def _build_rabbitmq_crop() -> Image.Image:
    """Stitched RabbitMQ Management crop removing the empty Pagination bar."""
    src = Image.open(UI / "10-rabbitmq-management.png").convert("RGB")
    header = src.crop((16, 14, 932, 186))         # 916 x 172 (Logo + Tabs + Queues / All queues (1))
    table = src.crop((16, 286, 932, 378))         # 916 x 92  (report.events table row)
    gap_h = 10
    out = Image.new("RGB", (header.width, header.height + gap_h + table.height), (255, 255, 255))
    out.paste(header, (0, 0))
    out.paste(table, (0, header.height + gap_h))
    return out


# ---------------------------------------------------------------------------
# Slide Builders (1..15)
# ---------------------------------------------------------------------------
def build_slide_01(prs: Presentation) -> None:
    s = _new_slide(prs)
    # Thin 0.08" royal-blue accent stripe flush along the very top edge (y=0)
    _add_rect(s, 0.0, 0.0, W, 0.08, fill=BLUE)

    # Official DUT IT Faculty logo (0.95" x 0.95", top centered y=0.55")
    _add_image_fit(
        s,
        ASSETS / "dut-it-logo.png",
        (W - 0.95) / 2,
        0.55,
        0.95,
        0.95,
        align_h="center",
        align_v="middle",
        frame=False,
    )

    # Centered school header (11 pt, #4B5563)
    _add_textbox(
        s,
        1.5,
        1.64,
        W - 3.0,
        0.54,
        "TRƯỜNG ĐẠI HỌC BÁCH KHOA — ĐẠI HỌC ĐÀ NẴNG\nKHOA CÔNG NGHỆ THÔNG TIN",
        size=11,
        color=SCHOOL,
        semibold=True,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        line_mult=1.32,
        slide_idx=1,
        label="cover-school",
    )

    # Main Title (34 pt bold #111827, centered)
    _add_textbox(
        s,
        1.0,
        2.36,
        W - 2.0,
        0.72,
        "Hệ thống Ngân hàng số MiniBank",
        size=34,
        color=INK,
        bold=True,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        line_mult=1.12,
        slide_idx=1,
        label="cover-title",
    )

    # Course & Class (16 pt semibold #1D4ED8, centered)
    _add_textbox(
        s,
        1.5,
        3.18,
        W - 3.0,
        0.44,
        "Môn học: Kiến Trúc Hướng Dịch Vụ · Lớp 23Nh11",
        size=16,
        color=BLUE,
        semibold=True,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=1,
        label="cover-course",
    )

    # Instructor (14 pt, #374151, centered)
    _add_textbox(
        s,
        1.5,
        3.72,
        W - 3.0,
        0.42,
        "Giảng viên hướng dẫn: Đồng Ngọc Nguyên Thịnh",
        size=14,
        color=BODY,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=1,
        label="cover-instructor",
    )

    # Thin centered hairline #E5E7EB (x=2.2..11.13, y=4.55")
    _add_hline(s, 2.20, 4.55, 11.13 - 2.20, color=RULE, height_in=0.011)

    # Clean centered 5-student block (3 on row 1 + 2 on row 2, 12.5 pt bold name + #6B7280 MSSV)
    rows = [
        [
            ("Nguyễn Thanh Hiếu", "102230239"),
            ("Nguyễn Tạ Đình Việt", "102230277"),
            ("Nguyễn Mạnh Kiên", "102230248"),
        ],
        [
            ("Nguyễn Văn Tiến", "102230271"),
            ("Lương Công Khánh", "102230246"),
        ],
    ]
    tb = s.shapes.add_textbox(Inches(0.80), Inches(4.82), Inches(W - 1.60), Inches(1.18))
    tb.shadow.inherit = False
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0

    for r_idx, row in enumerate(rows):
        p = tf.paragraphs[0] if r_idx == 0 else tf.add_paragraph()
        p.alignment = PP_ALIGN.CENTER
        p.line_spacing = Pt(12.5 * 1.45)
        p.space_before = Pt(0)
        p.space_after = Pt(10 if r_idx == 0 else 0)
        for m_idx, (name, mssv) in enumerate(row):
            if m_idx > 0:
                sep = p.add_run()
                sep.text = "   ·   "
                _style_run(sep, 12.5, color=MUTED, bold=False)
            rn = p.add_run()
            rn.text = name
            _style_run(rn, 12.5, color=INK, bold=True)
            rm = p.add_run()
            rm.text = f" – {mssv}"
            _style_run(rm, 12.5, color=MUTED, bold=False)

    # Bottom centered date (11.5 pt, #6B7280, y=6.55")
    _add_textbox(
        s,
        2.0,
        6.55,
        W - 4.0,
        0.38,
        "Đà Nẵng, tháng 12 năm 2026",
        size=11.5,
        color=MUTED,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=1,
        label="cover-date",
    )

    _set_notes(
        s,
        "Kính chào Thầy Đồng Ngọc Nguyên Thịnh và các bạn lớp 23Nh11. "
        "Hôm nay nhóm chúng em gồm năm thành viên: Nguyễn Thanh Hiếu, Nguyễn Tạ Đình Việt, "
        "Nguyễn Mạnh Kiên, Nguyễn Văn Tiến và Lương Công Khánh xin trình bày đồ án môn học "
        "Kiến Trúc Hướng Dịch Vụ với đề tài Hệ thống Ngân hàng số MiniBank. "
        "Trong phần trình bày này, nhóm sẽ đi từ bài toán nghiệp vụ, kiến trúc dịch vụ và hạ tầng triển khai Docker, "
        "đến các cơ chế bảo toàn dữ liệu tài chính, demo giao diện trực tiếp và kết quả kiểm thử thực tế.",
    )


def build_slide_02(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 2, "Bài toán và phạm vi chức năng")

    _add_image_fit(
        s,
        DIAG / "00-usecase-minibank.png",
        M_X,
        1.28,
        8.35,
        5.50,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        2,
        M_X + 8.60,
        1.28,
        CONTENT_W - 8.60,
        5.50,
        [
            (
                "Khách hàng cá nhân",
                "Mở tài khoản thanh toán, chuyển tiền đơn hoặc theo lô, đóng hóa đơn điện nước và xem dòng tiền 14 ngày.",
            ),
            (
                "Nhân viên ngân hàng",
                "Nạp rút tiền mặt tại quầy có chống trùng phiếu, khóa tài khoản khi cần và theo dõi toàn bộ giao dịch hệ thống.",
            ),
            (
                "Mục tiêu thiết kế",
                "Giữ số dư chính xác tuyệt đối khi nhiều giao dịch diễn ra cùng lúc và cô lập lỗi giữa các dịch vụ.",
            ),
        ],
    )
    _set_notes(
        s,
        "MiniBank mô phỏng một hệ thống ngân hàng số phục vụ hai nhóm người dùng chính. "
        "Khách hàng cá nhân có thể mở tài khoản thanh toán, chuyển khoản đơn hoặc theo lô, đóng tiền điện nước và xem báo cáo dòng tiền 14 ngày. "
        "Nhân viên ngân hàng thực hiện nạp rút tại quầy có chống trùng phiếu, quản lý khóa tài khoản và giám sát toàn bộ giao dịch. "
        "Trọng tâm thiết kế của nhóm là bảo toàn số dư chính xác tuyệt đối khi có nhiều yêu cầu đồng thời và cô lập sự cố để một dịch vụ lỗi không kéo sập toàn hệ thống.",
    )


def build_slide_03(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 3, "Kiến trúc tổng thể hệ thống")

    _add_image_fit(
        s,
        DIAG / "02-c4-container.png",
        (W - 11.60) / 2,
        1.18,
        11.60,
        4.14,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_bottom_3cols(
        s,
        3,
        [
            (
                "Một cổng vào chung",
                "Mọi yêu cầu từ web khách hàng và nhân viên đều qua API Gateway để xác thực, định tuyến.",
            ),
            (
                "Năm dịch vụ độc lập",
                "Tách rời hoàn toàn Định danh, Tài khoản, Giao\u00A0dịch, Hóa đơn và Báo cáo để cô lập lỗi.",
            ),
            (
                "Hai kênh giao tiếp",
                "Giao dịch tiền gọi đồng bộ để trả kết quả ngay; báo cáo đẩy bất đồng bộ qua RabbitMQ.",
            ),
        ],
        top_y=5.50,
        height_in=1.40,
    )
    _set_notes(
        s,
        "Sơ đồ C4 Container thể hiện cấu trúc tổng thể của MiniBank. "
        "Toàn bộ lưu lượng từ ứng dụng web đều đi qua duy nhất một API Gateway để kiểm tra phiên đăng nhập và định tuyến. "
        "Phía sau là năm dịch vụ độc lập gồm Định danh, Tài khoản, Giao dịch, Hóa đơn và Báo cáo. "
        "Các thao tác ảnh hưởng trực tiếp tới tiền được gọi đồng bộ để trả kết quả ngay cho khách hàng, trong khi sự kiện phục vụ thống kê được đẩy bất đồng bộ qua hàng đợi RabbitMQ.",
    )


def build_slide_04(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 4, "Kiến trúc triển khai Docker Compose")

    _add_image_fit(
        s,
        DIAG / "07-docker-deployment.png",
        (W - 11.60) / 2,
        1.18,
        11.60,
        4.14,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_bottom_3cols(
        s,
        4,
        [
            (
                "Khởi chạy một lệnh",
                "Đóng gói trọn bộ 9 container gồm web, Gateway, 5 dịch vụ, PostgreSQL và RabbitMQ chạy ổn định trên máy 8 GB RAM.",
            ),
            (
                "Ẩn toàn bộ mạng nội bộ",
                "Chỉ mở cổng Web (:8080), Gateway (:3000) và quản trị MQ (:15672); 5 dịch vụ lõi và CSDL ẩn bên trong.",
            ),
            (
                "Tự khởi tạo dữ liệu mẫu",
                "Khi bật container lần đầu, hệ thống tự tạo 5\u00A0CSDL, hàng đợi RabbitMQ cùng tài khoản và hóa đơn mẫu.",
            ),
        ],
        top_y=5.50,
        height_in=1.40,
    )
    _set_notes(
        s,
        "Toàn bộ hệ thống MiniBank được đóng gói thành chín container và khởi chạy chỉ với một lệnh Docker Compose duy nhất, chạy nhẹ nhàng trên máy tính 8 GB RAM. "
        "Để bảo vệ mạng nội bộ, nhóm chỉ mở ra ngoài cổng Web 8080, API Gateway 3000 và giao diện quản trị RabbitMQ 15672 phục vụ theo dõi vận hành; toàn bộ năm dịch vụ lõi, PostgreSQL và kênh AMQP chỉ trao đổi bên trong mạng nội bộ Docker. "
        "Ngay lần chạy đầu tiên, các kịch bản khởi tạo tự động tạo đủ năm cơ sở dữ liệu, hàng đợi bền vững và dữ liệu tài khoản, hóa đơn mẫu sẵn sàng cho việc demo.",
    )


def build_slide_05(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 5, "Phân tách 5 cơ sở dữ liệu độc lập")

    _add_image_fit(
        s,
        DIAG / "04-db-per-service-erd.png",
        M_X,
        1.25,
        8.30,
        5.55,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        5,
        M_X + 8.55,
        1.25,
        CONTENT_W - 8.55,
        5.55,
        [
            (
                "Sổ sách tách biệt",
                "Mỗi dịch vụ sở hữu cơ sở dữ liệu và tài khoản PostgreSQL riêng, không truy vấn chéo hay đặt khóa ngoại sang nhau.",
            ),
            (
                "Một nơi duy nhất sửa số dư",
                "Mọi thao tác cộng trừ tiền đều tập trung tại dịch vụ Tài khoản để tránh lệch sổ giữa các dịch vụ.",
            ),
            (
                "Tiền tệ chuẩn xác",
                "Toàn bộ số tiền VND lưu bằng số nguyên (BIGINT) nhằm loại bỏ hoàn toàn sai số làm tròn.",
            ),
        ],
    )
    _set_notes(
        s,
        "MiniBank áp dụng nghiêm ngặt nguyên tắc mỗi dịch vụ quản lý một cơ sở dữ liệu riêng. "
        "Năm dịch vụ dùng năm database và năm tài khoản PostgreSQL tách biệt, không chia sẻ bảng và không đặt khóa ngoại xuyên dịch vụ. "
        "Mọi biến động cộng, trừ hay tạm giữ số dư chỉ được phép thực hiện tại dịch vụ Tài khoản để đảm bảo một nguồn sự thật duy nhất. "
        "Toàn bộ giá trị tiền VND được lưu ở kiểu số nguyên BIGINT để tuyệt đối không xảy ra sai số làm tròn dấu phẩy động.",
    )


def build_slide_06(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 6, "API Gateway và bảo vệ hệ thống")

    _add_image_fit(
        s,
        DIAG / "03a-c3-gateway.png",
        (W - 11.00) / 2,
        1.20,
        11.00,
        4.06,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_bottom_3cols(
        s,
        6,
        [
            (
                "Bảo vệ tại cổng vào",
                "Xác thực phiên đăng nhập, giới hạn thử sai mật khẩu tối đa 5 lần/phút và chặn mọi đường dẫn nội bộ từ bên ngoài.",
            ),
            (
                "Bộ ngắt mạch Circuit Breaker",
                "Khi một dịch vụ lỗi liên tiếp 5 lần, cổng tự ngắt mạch 10 giây rồi mới thăm dò lại để tránh làm treo cả ứng dụng.",
            ),
            (
                "Trang chủ vẫn mở khi Báo cáo lỗi",
                "Màn hình tổng quan ghép dữ liệu song song nên nếu dịch vụ Báo cáo dừng, khách vẫn xem được số dư bình thường.",
            ),
        ],
        top_y=5.46,
        height_in=1.44,
    )
    _set_notes(
        s,
        "API Gateway là tuyến phòng thủ đầu tiên của hệ thống. "
        "Tại đây mọi yêu cầu được kiểm tra phiên đăng nhập, giới hạn tốc độ thử mật khẩu tối đa năm lần mỗi phút và chặn hoàn toàn các đường dẫn nội bộ từ phía ngoài. "
        "Gateway tích hợp bộ ngắt mạch Circuit Breaker: nếu một dịch vụ phía sau gặp lỗi năm lần liên tiếp, mạch sẽ mở trong mười giây để trả lỗi nhanh rồi mới thăm dò lại. "
        "Ngoài ra, trang tổng quan khách hàng được ghép dữ liệu song song, vì vậy khi dịch vụ Báo cáo tạm ngưng, khách vẫn xem số dư và chuyển tiền bình thường.",
    )


def build_slide_07(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 7, "Chuyển tiền nội bộ an toàn")

    _add_image_fit(
        s,
        DIAG / "05a-seq-transfer.png",
        M_X,
        1.28,
        8.45,
        5.50,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        7,
        M_X + 8.70,
        1.28,
        CONTENT_W - 8.70,
        5.50,
        [
            (
                "Ghi sổ trọn gói",
                "Trừ tài khoản nguồn và cộng tài khoản đích trong một giao dịch duy nhất, không bao giờ lệch sổ.",
            ),
            (
                "Tránh khóa chéo (Deadlock)",
                "Hai tài khoản luôn được khóa theo thứ tự cố định khi hai khách hàng chuyển tiền qua lại cho nhau cùng một giây.",
            ),
            (
                "Chống gửi lặp khi mạng yếu",
                "Mạng chậm bấm gửi nhiều lần vẫn chỉ ghi sổ đúng một lần; cố đổi số tiền trên cùng lệnh sẽ bị chặn ngay.",
            ),
        ],
    )
    _set_notes(
        s,
        "Với nghiệp vụ chuyển tiền nội bộ, giao dịch trừ tài khoản nguồn và cộng tài khoản đích được thực hiện trọn gói trong cùng một transaction tại dịch vụ Tài khoản nên không bao giờ xảy ra lệch sổ. "
        "Để tránh khóa chéo deadlock khi hai khách hàng chuyển tiền ngược chiều nhau trong cùng một thời điểm, dịch vụ luôn khóa hai dòng tài khoản theo thứ tự mã định danh tăng dần. "
        "Đồng thời, khóa chống trùng Idempotency Key giúp khách bấm gửi lặp khi mạng yếu chỉ bị trừ tiền đúng một lần, còn nếu cố sửa số tiền trên cùng khóa thì hệ thống lập tức từ chối.",
    )


def build_slide_08(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 8, "Thanh toán hóa đơn và hoàn tác khi lỗi")

    _add_image_fit(
        s,
        DIAG / "05c-seq-saga-rollback.png",
        M_X,
        1.28,
        8.45,
        5.50,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        8,
        M_X + 8.70,
        1.28,
        CONTENT_W - 8.70,
        5.50,
        [
            (
                "Tạm giữ trước khi trừ thật",
                "Khi đóng tiền điện nước, hệ thống tạm giữ tiền trong số dư khả dụng trước rồi mới gửi lệnh sang đối tác.",
            ),
            (
                "Tự hoàn tiền khi EVN từ chối",
                "Khi hóa đơn kiểm thử FAIL001 (300.000\u00A0đ) bị từ chối, hệ thống tự nhả tiền tạm giữ trong ~167\u00A0ms.",
            ),
            (
                "Sao kê luôn gọn sạch",
                "Vì chưa ghi bút toán trừ sổ cái nên sao kê không phát sinh cặp dòng trừ – hoàn gây rối mắt cho khách.",
            ),
        ],
    )
    _set_notes(
        s,
        "Thanh toán hóa đơn điện nước đi qua nhiều dịch vụ nên nhóm sử dụng mẫu Saga điều phối kết hợp cơ chế tạm giữ tiền. "
        "Trước khi gọi sang nhà cung cấp, hệ thống tạm giữ đúng số tiền hóa đơn trong số dư khả dụng của khách. "
        "Khi hóa đơn kiểm thử FAIL001 trị giá 300.000 đồng bị đối tác từ chối với mã lỗi PAYMENT_DECLINED, bước bù trừ tự động nhả khoản tạm giữ và trả đủ tiền về khả dụng chỉ trong khoảng 167 mili-giây. "
        "Vì chưa ghi bút toán trừ sổ cái nên sao kê của khách hàng không phát sinh cặp dòng trừ – hoàn gây rối mắt.",
    )


def build_slide_09(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 9, "Xử lý chậm mạng và phục hồi giao dịch")

    _add_image_fit(
        s,
        DIAG / "05d-seq-timeout-recovery.png",
        M_X,
        1.28,
        8.55,
        5.50,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        9,
        M_X + 8.80,
        1.28,
        CONTENT_W - 8.80,
        5.50,
        [
            (
                "Không hủy vội khi đối tác chậm",
                "Khi EVN phản hồi chậm quá 5 giây (SLOW001), có thể họ đã gạch nợ rồi nên hệ thống không hoàn tiền ngay.",
            ),
            (
                "Tự kiểm tra định kỳ",
                "Giao dịch giữ trạng thái chờ (FUNDS_HELD); tiến trình phục hồi tự đối chiếu lại với đối tác mỗi 30 giây.",
            ),
            (
                "Chốt đúng một kết quả cuối",
                "Nếu đối tác đã thu thì trừ tiền thật; nếu chưa thu thì hoàn tiền về khách, tuyệt đối không trừ tiền hai lần.",
            ),
        ],
        body_size=13.0,
    )
    _set_notes(
        s,
        "Một tình huống thực tế khó xử lý trong ngân hàng là khi đối tác thanh toán phản hồi quá chậm dẫn đến hết thời gian chờ. "
        "Trong trường hợp hóa đơn kiểm thử SLOW001 chậm quá năm giây, hệ thống không vội hoàn tiền vì đối tác có thể đã gạch nợ thành công ở phía họ. "
        "Thay vào đó, giao dịch được giữ ở trạng thái chờ FUNDS_HELD để tiến trình phục hồi định kỳ mỗi 30 giây chủ động đối chiếu lại kết quả cuối cùng với đối tác. "
        "Nếu đối tác đã thu thì trừ tiền thật, nếu chưa thu thì hoàn tiền về khách, đảm bảo tuyệt đối không trừ tiền hai lần.",
    )


def build_slide_10(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 10, "Tách dịch vụ Báo cáo qua RabbitMQ")

    _add_image_fit(
        s,
        DIAG / "05f-seq-report-isolation.png",
        M_X,
        1.28,
        8.45,
        5.50,
        align_h="center",
        align_v="middle",
        frame=False,
        trim_white=True,
    )
    _add_right_points(
        s,
        10,
        M_X + 8.70,
        1.28,
        CONTENT_W - 8.70,
        5.50,
        [
            (
                "Giao dịch không chờ thống kê",
                "Chuyển tiền hay đóng hóa đơn xong đều trả kết quả ngay và đẩy sự kiện vào hàng đợi RabbitMQ.",
            ),
            (
                "Cô lập khi dịch vụ Báo cáo dừng",
                "Khi dịch vụ Báo cáo tạm dừng bảo trì, mọi sự kiện vẫn lưu bền vững trên hàng đợi, không gián đoạn giao dịch.",
            ),
            (
                "Tự đồng bộ bù khi chạy lại",
                "Khi Báo cáo chạy lại, hệ thống tự xử lý hết dữ liệu tồn dưới 30 giây và bỏ qua mọi sự kiện trùng lặp.",
            ),
        ],
    )
    _set_notes(
        s,
        "Để dịch vụ thống kê không ảnh hưởng đến hiệu năng hay độ sẵn sàng của luồng giao dịch tiền, nhóm tách hoàn toàn dịch vụ Báo cáo qua hàng đợi RabbitMQ. "
        "Mỗi khi giao dịch hoàn tất, dịch vụ Giao dịch trả phản hồi ngay cho khách hàng và phát một sự kiện bền vững lên hàng đợi report.events. "
        "Ngay cả khi dịch vụ Báo cáo ngừng hoạt động để bảo trì, các sự kiện vẫn được RabbitMQ lưu an toàn trên đĩa và tự động xử lý hết dưới 30 giây khi bật lại, đồng thời bỏ qua mọi sự kiện trùng lặp theo mã sự kiện.",
    )


def build_slide_11(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 11, "Demo Khách hàng — Tổng quan và dòng tiền")

    # Left: full 02-customer-dashboard.png (5.45" x 5.45", top flush y=1.26..6.71")
    _add_image_fit(
        s,
        UI / "02-customer-dashboard.png",
        M_X,
        1.26,
        5.45,
        5.45,
        align_h="left",
        align_v="top",
        frame=True,
    )

    # Right-top: crisp crop of 14-day Cashflow Chart + Daily Limit Meter (exact top flush y=1.26")
    right_x = M_X + 5.83
    right_w = CONTENT_W - 5.83  # 6.303 in
    dash_src = Image.open(UI / "02-customer-dashboard.png").convert("RGB")
    cashflow_crop = dash_src.crop((240, 448, 1418, 976))  # 1178 x 528 (ratio 2.231)
    _add_image_fit(
        s,
        cashflow_crop,
        right_x,
        1.26,
        right_w,
        2.86,
        align_h="center",
        align_v="top",
        frame=True,
    )

    # Right-bottom: 3 numbered commentary items aligned cleanly to bottom flush y=6.71"
    _add_right_points(
        s,
        11,
        right_x,
        4.30,
        right_w,
        2.41,
        [
            (
                "Số dư & thu chi",
                "Ghép dữ liệu tức thì số dư khả dụng, thu chi trong tháng và giao dịch gần đây.",
            ),
            (
                "Biểu đồ dòng tiền 14 ngày",
                "Hiển thị trực quan dòng tiền vào/ra cùng hạn mức chuyển khoản 100 triệu đồng mỗi ngày.",
            ),
            (
                "Minh bạch giao dịch lỗi",
                "Hóa đơn bị từ chối (EVN2611901) ghi rõ trạng thái Thất bại, số dư khả dụng của khách giữ nguyên.",
            ),
        ],
        heading_size=13.5,
        body_size=12.5,
        gap_after_item_pt=10.0,
        numbered=True,
        anchor=MSO_ANCHOR.TOP,
    )
    _set_notes(
        s,
        "Đây là màn hình Tổng quan thực tế của khách hàng Nguyễn Văn An trên giao diện MiniBank. "
        "Màn hình ghép dữ liệu tức thì từ nhiều dịch vụ để hiển thị số dư khả dụng, thu chi trong tháng và lịch sử giao dịch gần nhất. "
        "Phóng to ở góc phải trên là biểu đồ dòng tiền 14 ngày cùng thanh theo dõi hạn mức chuyển khoản 100 triệu đồng mỗi ngày. "
        "Ở phần giao dịch gần đây, hóa đơn điện lực bị từ chối EVN2611901 được ghi nhận rõ trạng thái Thất bại trong khi số dư khả dụng của khách hàng vẫn giữ nguyên vẹn.",
    )


def build_slide_12(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 12, "Demo Khách hàng — Chuyển theo lô và Biên lai")

    # batch_crop shows active Chuyển theo lô tab + BOTH Người nhận 1 & Người nhận 2 cleanly
    batch_crop = Image.open(UI / "03-customer-batch-transfer.png").convert("RGB").crop((0, 0, 1440, 838))
    receipt_crop = Image.open(UI / "06-customer-receipt.png").convert("RGB").crop((386, 24, 1054, 896))

    # Exact equal-height flush layout spanning M_X .. W - M_X (100% left & right flush)
    gap = 0.45
    top_y = 1.26
    r_left = batch_crop.width / batch_crop.height
    r_right = receipt_crop.width / receipt_crop.height
    img_h = (CONTENT_W - gap) / (r_left + r_right)
    left_w = img_h * r_left
    right_w = img_h * r_right
    left_x = M_X
    right_x = M_X + left_w + gap

    lx, ly, lw, lh = _add_image_fit(
        s,
        batch_crop,
        left_x,
        top_y,
        left_w,
        img_h,
        align_h="left",
        align_v="top",
        frame=True,
    )
    rx, ry, rw, rh = _add_image_fit(
        s,
        receipt_crop,
        right_x,
        top_y,
        right_w,
        img_h,
        align_h="right",
        align_v="top",
        frame=True,
    )

    cap_y = max(ly + lh, ry + rh) + 0.16
    cap_h = 0.78
    _add_textbox(
        s,
        lx,
        cap_y,
        lw,
        cap_h,
        "Chuyển một lần cho 2–5 người nhận; từng lệnh con mang khóa chống trùng độc lập.",
        size=12.5,
        color=BODY,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        line_mult=1.30,
        slide_idx=12,
        label="caption-batch",
    )
    _add_textbox(
        s,
        rx,
        cap_y,
        rw,
        cap_h,
        "Biên lai hiển thị đủ mã giao dịch, mã truy vết X-Request-Id và hỗ trợ in khổ A4.",
        size=12.5,
        color=BODY,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        line_mult=1.30,
        slide_idx=12,
        label="caption-receipt",
    )
    _set_notes(
        s,
        "Bên trái là tính năng chuyển tiền theo lô cho phép khách hàng gửi một lần từ hai đến năm người nhận khác nhau, hiển thị rõ danh sách từng người nhận với khóa chống trùng độc lập để đảm bảo an toàn khi thử lại. "
        "Bên phải là biên lai điện tử sau khi giao dịch thành công, hiển thị đầy đủ mã giao dịch, mã truy vết X-Request-Id xuyên suốt các dịch vụ và hỗ trợ in trực tiếp theo khổ A4.",
    )


def build_slide_13(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 13, "Demo Nhân viên — Giám sát vận hành")

    # Top-left: tight composite (1178 x 596, ratio 1.9765) spanning y=1.18..4.60"
    ops_top = _build_ops_top_composite()
    _add_image_fit(
        s,
        ops_top,
        M_X,
        1.18,
        7.12,
        3.42,
        align_h="left",
        align_v="top",
        frame=True,
    )

    # Top-right: 3 numbered points aligned with top composite
    _add_right_points(
        s,
        13,
        M_X + 7.42,
        1.18,
        CONTENT_W - 7.42,
        3.42,
        [
            (
                "Sức khỏe 5 dịch vụ",
                "Theo dõi trực tiếp độ trễ 9–15 ms và trạng thái đóng/mở bộ ngắt mạch từng dịch vụ.",
            ),
            (
                "Hàng đợi báo cáo",
                "Quan sát ngay lượng tin chờ trên RabbitMQ mà không cần mở công cụ quản trị riêng.",
            ),
            (
                "Xử lý giao dịch kẹt",
                "Xem tiến trình 4 bước của hóa đơn EVN bị từ chối và kích hoạt phục hồi ngay trên màn hình.",
            ),
        ],
        heading_size=13.0,
        body_size=12.5,
        gap_after_item_pt=10.0,
        numbered=True,
        anchor=MSO_ANCHOR.MIDDLE,
    )

    # Bottom full-width flush strip (y=4.82..6.895", clean 0.22" vertical breathing gap!)
    saga_strip = _build_saga_strip()
    _add_image_fit(
        s,
        saga_strip,
        M_X,
        4.82,
        CONTENT_W,
        2.08,
        align_h="center",
        align_v="top",
        frame=True,
    )
    _set_notes(
        s,
        "Ở phía nhân viên vận hành, màn hình Giám sát SOA cung cấp góc nhìn tập trung theo thời gian thực. "
        "Khối phía trên hiển thị trạng thái sống, độ trễ từ 9 đến 15 mili-giây và trạng thái bộ ngắt mạch của đủ năm dịch vụ, đi kèm thông số hàng đợi RabbitMQ và nút kích hoạt phục hồi giao dịch kẹt ngay trên màn hình. "
        "Khối phía dưới phóng to tiến trình Saga bốn bước của hóa đơn EVN bị từ chối từ lúc khởi tạo, tạm giữ tiền, chuyển sang hoàn tiền đến khi chốt thất bại với mã PAYMENT_DECLINED.",
    )


def build_slide_14(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 14, "Kết quả kiểm thử trên hệ thống chạy thật")

    # Left: clean white-and-blue 6-row table (y=1.28..6.70")
    tbl_x = M_X
    tbl_y = 1.28
    tbl_w = 7.12
    tbl_h = 5.42
    col0_w = 2.46
    col1_w = tbl_w - col0_w
    rows_data = [
        ("20 lệnh rút cùng giây", "Đúng 10 lệnh thành công, 10 lệnh báo thiếu tiền, số dư về 0 đ."),
        ("Gửi lặp khi mạng chậm", "Gửi lại 5 lần chung khóa chỉ trừ 1 lần; đổi số tiền lập tức báo lỗi 409."),
        ("EVN từ chối (FAIL001)", "Tự nhả khoản tạm giữ, hoàn đủ 300.000 đ về tài khoản trong ~167 ms."),
        ("Tắt Báo cáo / Hóa đơn", "Trang chủ hiển thị số dư, chuyển tiền ổn định; bật lại đồng bộ < 30 giây."),
        ("Dừng đột ngột khi chậm", "Bật lại Transaction Service tự đối chiếu đối tác và chốt gọn < 120 giây."),
        ("Đối chiếu toàn bộ 5 CSDL", "Tổng tiền khớp 100%, không còn khoản giữ treo, không phát sinh lỗi web."),
    ]
    tbl_shape = s.shapes.add_table(len(rows_data) + 1, 2, Inches(tbl_x), Inches(tbl_y), Inches(tbl_w), Inches(tbl_h))
    tbl = tbl_shape.table
    _clear_table_style(tbl)
    tbl.columns[0].width = Inches(col0_w)
    tbl.columns[1].width = Inches(col1_w)

    # Header row
    tbl.rows[0].height = Inches(0.50)
    _style_table_cell(tbl.rows[0].cells[0], "KỊCH BẢN KIỂM THỬ", 11.5, WHITE, BLUE, bold=True, border_color=BLUE)
    _style_table_cell(tbl.rows[0].cells[1], "KẾT QUẢ ĐO TRỰC TIẾP", 11.5, WHITE, BLUE, bold=True, border_color=BLUE)

    row_h = (tbl_h - 0.50) / len(rows_data)
    for idx, (scenario, result) in enumerate(rows_data):
        r = tbl.rows[idx + 1]
        r.height = Inches(row_h)
        bg = WHITE if idx % 2 == 0 else ROW_ALT
        _verify_fit(14, f"t14-c0-r{idx}", col0_w - 0.24, row_h - 0.10, [(scenario, 12.5, True, False, 1.20, 0.0)])
        _verify_fit(14, f"t14-c1-r{idx}", col1_w - 0.24, row_h - 0.10, [(result, 12.5, False, False, 1.22, 0.0)])
        _style_table_cell(r.cells[0], scenario, 12.5, INK, bg, bold=True)
        _style_table_cell(r.cells[1], result, 12.5, BODY, bg, bold=False)

    # Right column (w=4.683"): stitched RabbitMQ crop + caption + 2-tier metric card bottom-flush at y=6.70"
    right_x = M_X + 7.45
    right_w = CONTENT_W - 7.45
    rabbit_crop = _build_rabbitmq_crop()
    _, ry, _, rh = _add_image_fit(
        s,
        rabbit_crop,
        right_x,
        1.28,
        right_w,
        2.40,
        align_h="center",
        align_v="top",
        frame=True,
    )

    _add_textbox(
        s,
        right_x,
        ry + rh + 0.24,
        right_w,
        0.32,
        "Hàng đợi bền vững report.events",
        size=13.5,
        color=BLUE,
        bold=True,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        line_mult=1.20,
        slide_idx=14,
        label="rabbit-heading",
    )
    _add_textbox(
        s,
        right_x,
        ry + rh + 0.58,
        right_w,
        0.72,
        "Xử lý sạch toàn bộ sự\u00A0kiện giao dịch, 0\u00A0tin tồn đọng và 0\u00A0tin trùng lặp.",
        size=13.0,
        color=BODY,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        line_mult=1.32,
        slide_idx=14,
        label="rabbit-caption",
    )

    # Balanced 2-tier light-blue metric card bottom-flush with table at y=6.70"
    card_y = 4.52
    card_h = 2.18
    _add_rect(s, right_x, card_y, right_w, card_h, fill=BLUE_TINT, stroke=BLUE_BORDER, stroke_pt=0.75, rounded=True)
    _add_textbox(
        s,
        right_x + 0.26,
        card_y + 0.34,
        right_w - 0.52,
        0.56,
        "63 ms",
        size=28.0,
        color=BLUE,
        bold=True,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.MIDDLE,
        line_mult=1.08,
        slide_idx=14,
        label="perf-metric",
    )
    _add_textbox(
        s,
        right_x + 0.26,
        card_y + 1.00,
        right_w - 0.52,
        0.86,
        "Độ trễ p95 khi chuyển tiền nội bộ\n(95% giao dịch hoàn tất dưới 0,063 giây)",
        size=13.0,
        color=BODY,
        bold=False,
        align=PP_ALIGN.LEFT,
        anchor=MSO_ANCHOR.TOP,
        line_mult=1.34,
        slide_idx=14,
        label="perf-subtitle",
    )
    _set_notes(
        s,
        "Nhóm đã kiểm thử toàn bộ sáu kịch bản trọng yếu trực tiếp trên cụm chín container Docker đang chạy thật. "
        "Khi bắn đồng thời hai mươi lệnh rút tiền trong cùng một giây, đúng mười lệnh thành công và mười lệnh báo thiếu tiền, số dư về chính xác 0 đồng. "
        "Các kịch bản gửi lặp, hóa đơn kiểm thử FAIL001 bị EVN từ chối hoàn tiền trong khoảng 167 mili-giây, tắt dịch vụ Báo cáo đồng bộ lại dưới 30 giây hay dừng đột ngột Transaction Service tự chốt gọn dưới 120 giây đều vượt qua sạch sẽ và đối chiếu năm cơ sở dữ liệu khớp 100 phần trăm. "
        "Ảnh chụp RabbitMQ bên phải xác nhận hàng đợi report.events xử lý sạch toàn bộ sự kiện không tồn đọng, cùng độ trễ p95 khi chuyển tiền nội bộ đạt 63 mili-giây.",
    )


def build_slide_15(prs: Presentation) -> None:
    s = _new_slide(prs)
    _add_chrome(s, 15, "Phân công nhóm và hỏi đáp")

    # Top (y=1.32..4.86): Clean white-and-blue 5-row member table
    tbl_x = M_X
    tbl_y = 1.32
    tbl_w = CONTENT_W
    tbl_h = 3.52
    members = [
        ("Nguyễn Thanh Hiếu", "102230239", "Kiến trúc SOA, API Gateway và hạ tầng Docker Compose"),
        ("Nguyễn Tạ Đình Việt", "102230277", "Điều phối giao dịch chuyển tiền, thanh toán hóa đơn và phục hồi giao dịch kẹt"),
        ("Nguyễn Mạnh Kiên", "102230248", "Quản lý tài khoản, khóa số dư đồng thời, tạm giữ tiền và quầy giao dịch"),
        ("Nguyễn Văn Tiến", "102230271", "Dịch vụ Thanh toán hóa đơn, Báo cáo thống kê và hàng đợi RabbitMQ"),
        ("Lương Công Khánh", "102230246", "Dịch vụ Định danh xác thực và toàn bộ giao diện web MiniBank"),
    ]
    tbl_shape = s.shapes.add_table(len(members) + 1, 3, Inches(tbl_x), Inches(tbl_y), Inches(tbl_w), Inches(tbl_h))
    tbl = tbl_shape.table
    _clear_table_style(tbl)
    w_name, w_id = 2.85, 1.65
    w_role = tbl_w - w_name - w_id
    tbl.columns[0].width = Inches(w_name)
    tbl.columns[1].width = Inches(w_id)
    tbl.columns[2].width = Inches(w_role)

    tbl.rows[0].height = Inches(0.48)
    _style_table_cell(tbl.rows[0].cells[0], "THÀNH VIÊN", 11.5, WHITE, BLUE, bold=True, border_color=BLUE)
    _style_table_cell(tbl.rows[0].cells[1], "MSSV", 11.5, WHITE, BLUE, bold=True, align=PP_ALIGN.CENTER, border_color=BLUE)
    _style_table_cell(tbl.rows[0].cells[2], "PHẦN PHỤ TRÁCH", 11.5, WHITE, BLUE, bold=True, border_color=BLUE)

    row_h = (tbl_h - 0.48) / len(members)
    for idx, (name, mssv, role) in enumerate(members):
        r = tbl.rows[idx + 1]
        r.height = Inches(row_h)
        bg = WHITE if idx % 2 == 0 else ROW_ALT
        _verify_fit(15, f"t15-r{idx}", w_role - 0.24, row_h - 0.10, [(role, 13.0, False, False, 1.22, 0.0)])
        _style_table_cell(r.cells[0], name, 13.0, INK, bg, bold=True)
        _style_table_cell(r.cells[1], mssv, 12.5, MUTED, bg, bold=False, align=PP_ALIGN.CENTER)
        _style_table_cell(r.cells[2], role, 13.0, BODY, bg, bold=False)

    # Bottom (y=5.20..6.68): Clean soft light-blue box (#EFF6FF fill, thin #BFDBFE border)
    box_y = 5.20
    box_h = 1.48
    _add_rect(s, M_X, box_y, CONTENT_W, box_h, fill=BLUE_TINT, stroke=BLUE_BORDER, stroke_pt=0.75, rounded=True)

    _add_textbox(
        s,
        M_X + 0.30,
        box_y + 0.14,
        CONTENT_W - 0.60,
        0.44,
        "Cảm ơn Thầy và các bạn đã lắng nghe",
        size=19,
        color=INK,
        bold=True,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=15,
        label="closing-title",
    )
    _add_textbox(
        s,
        M_X + 0.30,
        box_y + 0.58,
        CONTENT_W - 0.60,
        0.34,
        "Nhóm 23Nh11 sẵn sàng trình bày Demo trực tiếp và trả lời câu hỏi.",
        size=13.5,
        color=BODY,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=15,
        label="closing-subtitle",
    )

    # Optically centered clickable links row around W/2 = 6.667"
    link_y = box_y + 1.00
    link_h = 0.34
    gh_tb = s.shapes.add_textbox(Inches(1.00), Inches(link_y), Inches(6.55), Inches(link_h))
    gh_tb.shadow.inherit = False
    gh_tb.click_action.hyperlink.address = "https://github.com/PBL6-cur-management/mini-banking-system"
    gh_tf = gh_tb.text_frame
    gh_tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    gh_tf.margin_left = gh_tf.margin_right = gh_tf.margin_top = gh_tf.margin_bottom = 0
    gp = gh_tf.paragraphs[0]
    gp.alignment = PP_ALIGN.RIGHT
    gr = gp.add_run()
    gr.text = "GitHub: github.com/PBL6-cur-management/mini-banking-system"
    _style_run(gr, 12.5, color=BLUE, semibold=True)

    _add_textbox(
        s,
        7.62,
        link_y,
        0.30,
        link_h,
        "|",
        size=12.5,
        color=MUTED,
        align=PP_ALIGN.CENTER,
        anchor=MSO_ANCHOR.MIDDLE,
        slide_idx=15,
        label="closing-sep",
    )

    demo_tb = s.shapes.add_textbox(Inches(7.98), Inches(link_y), Inches(4.10), Inches(link_h))
    demo_tb.shadow.inherit = False
    demo_tb.click_action.hyperlink.address = "http://localhost:8080"
    demo_tf = demo_tb.text_frame
    demo_tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    demo_tf.margin_left = demo_tf.margin_right = demo_tf.margin_top = demo_tf.margin_bottom = 0
    dp = demo_tf.paragraphs[0]
    dp.alignment = PP_ALIGN.LEFT
    dr = dp.add_run()
    dr.text = "Demo cục bộ: http://localhost:8080"
    _style_run(dr, 12.5, color=BLUE, semibold=True)

    _set_notes(
        s,
        "Bảng trên tổng hợp phân công công việc của năm thành viên trong nhóm 23Nh11, từ thiết kế kiến trúc SOA, API Gateway và Docker Compose, "
        "điều phối giao dịch và phục hồi giao dịch kẹt, quản lý tài khoản và quầy giao dịch, dịch vụ Thanh toán hóa đơn, Báo cáo thống kê và hàng đợi RabbitMQ, đến dịch vụ định danh và giao diện web MiniBank. "
        "Xin chân thành cảm ơn Thầy và các bạn đã lắng nghe. Sau đây nhóm xin phép chuyển sang phần demo trực tiếp trên hệ thống và lắng nghe câu hỏi góp ý.",
    )


# ---------------------------------------------------------------------------
# XML Post-Processing: Strip ALL Shadows + Enforce lang="vi-VN" & noProof="1"
# ---------------------------------------------------------------------------
def sanitize_presentation_xml(prs: Presentation) -> None:
    ns_a = "http://schemas.openxmlformats.org/drawingml/2006/main"
    shadow_tags = {
        f"{{{ns_a}}}outerShdw",
        f"{{{ns_a}}}innerShdw",
        f"{{{ns_a}}}prstShdw",
        f"{{{ns_a}}}glow",
        f"{{{ns_a}}}softEdge",
        f"{{{ns_a}}}reflection",
    }

    def clean_tree(root_el) -> None:
        # 1. Strip every shadow / effect element and empty every effectLst
        for eff_lst in root_el.findall(f".//{{{ns_a}}}effectLst"):
            for child in list(eff_lst):
                eff_lst.remove(child)
        for tag in shadow_tags:
            for el in root_el.findall(f".//{tag}"):
                parent = el.getparent()
                if parent is not None:
                    parent.remove(el)

        # 2. Enforce lang="vi-VN" and noProof="1" on EVERY <a:r> run
        for r in root_el.findall(f".//{{{ns_a}}}r"):
            rPr = r.find(f"{{{ns_a}}}rPr")
            if rPr is None:
                rPr = etree.Element(f"{{{ns_a}}}rPr")
                r.insert(0, rPr)
            rPr.set("lang", "vi-VN")
            rPr.set("noProof", "1")
            rPr.set("dirty", "0")

        # 3. Also enforce on endParaRPr / defRPr so PowerPoint never reverts proofing
        for tag in ("endParaRPr", "defRPr"):
            for el in root_el.findall(f".//{{{ns_a}}}{tag}"):
                el.set("lang", "vi-VN")
                el.set("noProof", "1")

    for slide in prs.slides:
        clean_tree(slide._element)
        if slide.has_notes_slide:
            clean_tree(slide.notes_slide._element)


# ---------------------------------------------------------------------------
# Strict Post-Save Verification
# ---------------------------------------------------------------------------
def verify_deck(pptx_path: Path) -> None:
    prs = Presentation(str(pptx_path))
    slide_count = len(prs.slides)
    assert slide_count == 15, f"Expected 15 slides, found {slide_count}"

    # Verify pictures, aspect ratio preservation, and speaker notes
    pic_count = 0
    bad_aspect: list[str] = []
    notes_count = 0
    for idx, slide in enumerate(prs.slides, start=1):
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip():
            notes_count += 1
        for shp in slide.shapes:
            if shp.shape_type == MSO_SHAPE_TYPE.PICTURE:
                pic_count += 1
                with Image.open(BytesIO(shp.image.blob)) as im:
                    nat_ratio = im.width / im.height
                ren_ratio = shp.width / shp.height
                diff_pct = abs(ren_ratio - nat_ratio) / nat_ratio * 100.0
                if diff_pct > 0.5:
                    bad_aspect.append(f"Slide {idx}: natural={nat_ratio:.3f}, rendered={ren_ratio:.3f} ({diff_pct:.2f}%)")

    assert pic_count == expected_picture_count, f"Expected {expected_picture_count} pictures, found {pic_count}"
    assert not bad_aspect, f"Aspect ratio distortion: {bad_aspect}"
    assert notes_count == 15, f"Expected 15 speaker notes, found {notes_count}"
    assert not overflow_issues, f"Text overflow detected: {overflow_issues}"
    assert not orphan_issues, f"1-word orphan wrap detected:\n  " + "\n  ".join(orphan_issues)

    # Inspect raw slide XMLs in the saved ZIP
    ns_a = "http://schemas.openxmlformats.org/drawingml/2006/main"
    navy_hits = 0
    shadow_hits = 0
    total_runs = 0
    valid_runs = 0
    forbidden_colors = {"0F2942"}

    with ZipFile(pptx_path, "r") as zf:
        slide_xmls = sorted(
            n for n in zf.namelist() if n.startswith("ppt/slides/slide") and n.endswith(".xml")
        )
        assert len(slide_xmls) == 15, f"Expected 15 slide XMLs, found {len(slide_xmls)}"
        for name in slide_xmls:
            raw = zf.read(name)
            txt = raw.decode("utf-8", errors="ignore").upper()
            for fc in forbidden_colors:
                navy_hits += txt.count(fc)
            root = etree.fromstring(raw)
            shadow_hits += len(root.findall(f".//{{{ns_a}}}outerShdw"))
            shadow_hits += len(root.findall(f".//{{{ns_a}}}innerShdw"))
            shadow_hits += len(root.findall(f".//{{{ns_a}}}prstShdw"))
            for r in root.findall(f".//{{{ns_a}}}r"):
                total_runs += 1
                rPr = r.find(f"{{{ns_a}}}rPr")
                if rPr is not None and rPr.get("lang") == "vi-VN" and rPr.get("noProof") == "1":
                    valid_runs += 1

    assert navy_hits == 0, f"Forbidden dark-navy #0F2942 found {navy_hits} times!"
    assert shadow_hits == 0, f"Drop shadows found {shadow_hits} times!"
    assert total_runs > 0 and valid_runs == total_runs, (
        f"Proofing mismatch: {valid_runs}/{total_runs} runs have lang=vi-VN & noProof=1"
    )

    size_kb = pptx_path.stat().st_size / 1024.0
    print("=" * 68)
    print("MINIBANK MINIMALIST 15-SLIDE DECK — VERIFICATION PASSED")
    print("=" * 68)
    print(f"Output file         : {pptx_path} ({size_kb:.1f} KB)")
    print(f"Slides              : {slide_count} / 15")
    print(f"Embedded images     : {pic_count} (0 missing, 100% aspect-ratio preserved)")
    print(f"Dark-navy (#0F2942) : {navy_hits}")
    print(f"Drop shadows        : {shadow_hits}")
    print(f"Proofing (vi-VN)    : {valid_runs} / {total_runs} runs (100% noProof='1')")
    print(f"Speaker notes       : {notes_count} / 15")
    print(f"Text overflow       : {len(overflow_issues)}")
    print(f"1-word orphans      : {len(orphan_issues)}")
    print("=" * 68)


def main() -> None:
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    builders = [
        build_slide_01,
        build_slide_02,
        build_slide_03,
        build_slide_04,
        build_slide_05,
        build_slide_06,
        build_slide_07,
        build_slide_08,
        build_slide_09,
        build_slide_10,
        build_slide_11,
        build_slide_12,
        build_slide_13,
        build_slide_14,
        build_slide_15,
    ]
    for fn in builders:
        fn(prs)

    sanitize_presentation_xml(prs)
    prs.save(str(OUTPUT))
    verify_deck(OUTPUT)


if __name__ == "__main__":
    main()
