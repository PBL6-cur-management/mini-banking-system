"""Build the executive Vietnamese MiniBank SOA defense deck. Requires python-pptx and Pillow."""
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from collections import Counter
from hashlib import sha256
import os
from PIL import Image, ImageFont
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE

ROOT = Path(r'D:\Workspace\Nam5\KTHDV-Project-Banking\mini-banking-system')
REPORT = ROOT / 'docs/report'
DIAG, UI = REPORT / 'diagrams', REPORT / 'assets/ui'
OUTPUT = REPORT / 'SOA-MiniBank-Slide.pptx'

deck = Presentation()
W, H = 13 + 1 / 3, 7.5
I = Inches
deck.slide_width, deck.slide_height = I(W), I(H)

# Executive Banking Palette — Zero gradients, zero shadows, zero pastel pills
NAVY = '0F2942'       # Deep Banking Navy
NAVY_RULE = '26425E'  # Subtle hairline on Deep Navy
BLUE = '3048D9'       # MiniBank Cobalt
ICE = '93C5FD'        # High-contrast eyebrow on Deep Navy
MINT = '6EE7B7'       # High-contrast KPI accent on Deep Navy
SLATE_LT = 'CBD5E1'   # Secondary text on Deep Navy
GREEN = '1D6A49'      # Emerald
RED = 'AC342F'        # Crimson
AMBER = '865B12'      # Amber
BODY = '334155'       # Crisp slate body
MUTED = '64748B'      # Muted caption/footer
EDGE = 'E2E8F0'       # Hairline divider
FRAME = 'CBD5E1'      # Crisp screenshot frame stroke
SOFT = 'F8FAFC'       # Alternating table stripe only
WHITE = 'FFFFFF'      # Pure white canvas

FONT = 'Segoe UI'
font_dir = Path(os.environ['WINDIR']) / 'Fonts'
font_paths = [font_dir / 'segoeui.ttf', font_dir / 'segoeuib.ttf']
for folder in [font_dir, Path(os.environ['LOCALAPPDATA']) / 'Microsoft/Windows/Fonts']:
    regular = list(folder.glob('BeVietnamPro-Regular.ttf'))
    bold = list(folder.glob('BeVietnamPro-Bold.ttf'))
    if regular and bold:
        FONT, font_paths = 'Be Vietnam Pro', [regular[0], bold[0]]
        break

expected_images = []
slide_titles = []
body_points = []
text_metrics = []


def rgb(s):
    return RGBColor.from_string(s)


def box(s, x, y, w, h, fill=None, stroke=None, stroke_pt=0.65):
    q = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, I(x), I(y), I(w), I(h))
    q.shadow.inherit = False
    if fill:
        q.fill.solid()
        q.fill.fore_color.rgb = rgb(fill)
    else:
        q.fill.background()
    if stroke:
        q.line.color.rgb = rgb(stroke)
        q.line.width = Pt(stroke_pt)
    else:
        q.line.fill.background()
    return q


def text(s, x, y, w, h, value, size=15, color=BODY, bold=False,
         align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.MIDDLE, fixed=False, line_mult=1.28):
    # Measure at 4x point resolution with >= 15% vertical slack to guarantee 0 overflow.
    req_size = size
    while size >= 8:
        ft = ImageFont.truetype(str(font_paths[int(bold)]), round(size * 4))
        lines = []
        for paragraph in value.split('\n'):
            line = ''
            for word in paragraph.split():
                trial = (line + ' ' + word).strip()
                if line and ft.getlength(trial) > w * 72 * 4 * 0.96:
                    lines.append(line)
                    line = word
                else:
                    line = trial
            lines.append(line)
        leading = size * line_mult
        if leading * len(lines) <= h * 72 * 0.85 and max(ft.getlength(a) for a in lines) <= w * 72 * 4 * 0.96:
            break
        if fixed:
            raise ValueError(f'{size} pt text ({len(lines)} lines, {leading * len(lines):.1f} pt) exceeds 85% of {w:.2f} x {h:.2f} in ({h * 72 * 0.85:.1f} pt): {value}')
        size -= 0.5
    else:
        raise ValueError(f'Text overflow: {value}')

    used_h = leading * len(lines)
    box_h = h * 72
    text_metrics.append((len(deck.slides), value, req_size, size, len(lines), used_h, box_h, 1.0 - used_h / box_h))

    q = s.shapes.add_textbox(I(x), I(y), I(w), I(h))
    q.shadow.inherit = False
    f = q.text_frame
    f.word_wrap = True
    f.auto_size = MSO_AUTO_SIZE.NONE
    f.vertical_anchor = anchor
    f.margin_top = f.margin_bottom = f.margin_left = f.margin_right = 0
    p = f.paragraphs[0]
    p.text = '\v'.join(lines)
    p.alignment = align
    p.line_spacing = Pt(leading)
    p.space_before = p.space_after = Pt(0)
    p.font.name = FONT
    p.font.size = Pt(size)
    p.font.bold = bold
    p.font.color.rgb = rgb(color)
    return q


def picture(s, path, x, y, w, h, region=None, trim=0, frame=None):
    with Image.open(path) as im:
        iw, ih = im.size
        src = str(path)
        crop_box = region
        if crop_box is None and trim > 0:
            crop_box = (trim, trim, iw - trim, ih - trim)
        if crop_box:
            assert 0 <= crop_box[0] < crop_box[2] <= iw and 0 <= crop_box[1] < crop_box[3] <= ih
            detail = im.crop(crop_box)
            iw, ih = detail.size
            src = BytesIO()
            detail.save(src, format='PNG')
            src.seek(0)
    scale = min(w / iw, h / ih)
    pw, ph = iw * scale, ih * scale
    px, py = x + (w - pw) / 2, y + (h - ph) / 2
    q = s.shapes.add_picture(src, I(px), I(py), I(pw), I(ph))
    q.shadow.inherit = False
    q.name = path.name + (' · chi tiết' if region else '')
    if frame:
        box(s, px, py, pw, ph, fill=None, stroke=frame, stroke_pt=0.75)
    expected_images.append((len(deck.slides), q.name, sha256(q.image.blob).digest()))
    return q, (px, py, pw, ph)


def base(title=None, section=None, preserve_case=False, compact=False):
    s = deck.slides.add_slide(deck.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(WHITE)
    if title:
        assert ':' not in title, f'Title must not contain colon: {title}'
        slide_titles.append((len(deck.slides), title))
        eyebrow_y = 0.22 if compact else 0.32
        title_y = 0.45 if compact else 0.58
        text(s, 0.55, eyebrow_y, 12.23, 0.24,
             section if preserve_case else section.upper(), 10.5, BLUE, True)
        text(s, 0.55, title_y, 12.23, 0.56, title, 27, NAVY, True, line_mult=1.20)
        box(s, 0.55, 7.05, 12.23, 0.012, EDGE)
        text(s, 0.55, 7.11, 10.2, 0.24,
             'MiniBank · Kiến Trúc Hướng Dịch Vụ (SOA) · Nhóm 23Nh11', 9, MUTED)
        text(s, 11.66, 7.11, 1.12, 0.24,
             f'{len(deck.slides)} / 17', 9, BLUE, True, PP_ALIGN.RIGHT)
    return s


def notes(s, value):
    s.notes_slide.notes_text_frame.text = value


def track_point(label, body):
    wc = len(body.split())
    assert wc <= 26, f'Body point exceeds 26 words ({wc} words): {body}'
    body_points.append((len(deck.slides), label, body, wc))


# Layout 3 — Full-Width Big Diagram + Bottom 3-Column Hairline-Top Takeaway Strip (y=5.45..6.90, h=1.45")
def wide_fig(title, tag, asset, items, accent=BLUE, trim=36):
    s = base(title, tag, compact=True)
    picture(s, DIAG / (asset + '.png'), 0.55, 1.08, 12.23, 4.22, trim=trim)
    col_w = 3.85
    gap = (12.23 - 3 * col_w) / 2
    for j, (head, body) in enumerate(items):
        track_point(head, body)
        x = 0.55 + j * (col_w + gap)
        box(s, x, 5.45, col_w, 0.015, EDGE)
        box(s, x, 5.45, 0.65, 0.04, accent)
        text(s, x, 5.56, col_w, 0.30, head, 13.5, accent, True, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.22)
        text(s, x, 5.90, col_w, 1.00, body, 13.5, BODY, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.26)
    return s


# Layout 4 — Clean White Canvas Left Diagram + Right Borderless Accent-Bar Callouts
def accent_callouts(s, x, y, w, h, items, accent=BLUE, body_size=14, head_size=14.5, gap=0.24, line_mult=1.26):
    n = len(items)
    item_h = (h - gap * (n - 1)) / n
    head_h = 0.32 if head_size <= 14 else 0.34
    for j, (head, body) in enumerate(items):
        track_point(head, body)
        top = y + j * (item_h + gap)
        box(s, x, top + 0.05, 0.05, item_h - 0.12, accent)
        text(s, x + 0.20, top + 0.02, w - 0.22, head_h, head, head_size, accent, True,
             anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.20)
        text(s, x + 0.20, top + head_h + 0.04, w - 0.22, item_h - head_h - 0.06, body, body_size, BODY,
             anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=line_mult)


def accent_fig(title, tag, asset, items, accent=BLUE, width=8.18, trim=36, region=None):
    s = base(title, tag)
    picture(s, DIAG / (asset + '.png'), 0.55, 1.32, width, 5.48, region=region, trim=0 if region else trim)
    rx = 0.55 + width + 0.32
    accent_callouts(s, rx, 1.38, 12.78 - rx, 5.38, items, accent=accent, body_size=14, head_size=14.5, gap=0.24)
    return s


def table(s, x, y, w, headers, rows, widths, rh=0.52, th=0.40, font_size=12.5):
    for i, row in enumerate([headers] + rows):
        top = y if i == 0 else y + th + (i - 1) * rh
        height = th if i == 0 else rh
        box(s, x, top, w, height, NAVY if i == 0 else (WHITE if i % 2 else SOFT))
        offset = 0
        for j, (v, frac) in enumerate(zip(row, widths)):
            cw = frac * w
            text(s, x + offset + 0.12, top + 0.02, cw - 0.24, height - 0.04, v,
                 11.5 if i == 0 else font_size,
                 WHITE if i == 0 else (NAVY if j == 0 else BODY),
                 i == 0 or j == 0)
            offset += cw
        if i:
            box(s, x, top + height - 0.012, w, 0.012, EDGE)


team = [
    ('Nguyễn Thanh Hiếu', '102230239', 'Kiến trúc SOA, API Gateway và đóng gói Docker Compose'),
    ('Nguyễn Tạ Đình Việt', '102230277', 'Luồng Saga thanh toán hóa đơn và phục hồi đơn kẹt'),
    ('Nguyễn Mạnh Kiên', '102230248', 'Quản lý tài khoản, khóa số dư đồng thời và sao kê'),
    ('Nguyễn Văn Tiến', '102230271', 'Kết nối đối tác thanh toán, Báo cáo và hàng đợi RabbitMQ'),
    ('Lương Công Khánh', '102230246', 'Xác thực định danh và toàn bộ giao diện web MiniBank'),
]

# ==============================================================================
# SLIDE 1 — LAYOUT 1: Deep Navy Executive Hero Cover
# ==============================================================================
s = base()
slide_titles.append((1, 'Hệ thống Ngân hàng số MiniBank'))

# Left Deep Banking Navy Hero Panel (0..8.60")
box(s, 0, 0, 8.60, 7.50, NAVY)
box(s, 8.60, 0, 0.055, 7.50, BLUE)

text(s, 0.72, 0.56, 7.40, 0.30,
     'ĐẠI HỌC BÁCH KHOA — ĐẠI HỌC ĐÀ NẴNG · KHOA CNTT', 10.5, ICE, True)
box(s, 0.72, 1.06, 0.90, 0.055, BLUE)
text(s, 0.72, 1.32, 7.45, 1.78,
     'Hệ thống Ngân hàng số\nMiniBank', 40, WHITE, True, anchor=MSO_ANCHOR.TOP, line_mult=1.18)
text(s, 0.72, 3.24, 7.40, 0.78,
     'Kiến Trúc Hướng Dịch Vụ (SOA) · Lớp 23Nh11\nBảo toàn tiền & cô lập sự cố',
     15.5, SLATE_LT, anchor=MSO_ANCHOR.TOP)
text(s, 0.72, 4.26, 7.20, 0.38, 'GVHD: Đồng Ngọc Nguyên Thịnh', 15.5, WHITE, True)

box(s, 0.72, 4.86, 7.20, 0.012, NAVY_RULE)
text(s, 0.72, 5.02, 7.20, 0.24, 'Nhóm 23Nh11 · Thành viên thực hiện', 10.5, ICE, True)

for idx, (name, mssv, _) in enumerate(team):
    col = idx % 3
    row = idx // 3
    mx = 0.72 + col * 2.46
    my = 5.38 + row * 0.64
    text(s, mx, my, 2.38, 0.28, name, 12.5, WHITE, True)
    text(s, mx, my + 0.27, 2.38, 0.24, mssv, 10.5, SLATE_LT)

text(s, 0.72, 6.86, 5.0, 0.28, 'Đà Nẵng · 12/2026', 11, SLATE_LT)

# Right White Architecture Summary Stack (8.65..13.33")
text(s, 9.10, 0.88, 3.70, 0.26, 'KIẾN TRÚC TỔNG QUAN', 10.5, BLUE, True)
arch_stack = [
    ('5', BLUE, 'Dịch vụ lõi độc lập', 'Định danh · Tài khoản · Giao dịch\nThanh toán hóa đơn · Báo cáo'),
    ('5', NAVY, 'CSDL độc lập', 'PostgreSQL riêng · tiền VND số nguyên'),
    ('1', GREEN, 'Cổng kiểm soát chung', 'Xác thực JWT · giới hạn gọi · ngắt mạch'),
    ('9', NAVY, 'Container Docker', 'Chạy một lệnh trên laptop 8 GB RAM'),
]
for j, (num, col_hex, heading, desc) in enumerate(arch_stack):
    top = 1.40 + j * 1.24
    if j:
        box(s, 9.10, top - 0.10, 3.68, 0.012, EDGE)
    text(s, 9.10, top, 0.68, 0.88, num, 34, col_hex, True, align=PP_ALIGN.LEFT)
    text(s, 9.88, top + 0.04, 2.92, 0.32, heading, 14, NAVY, True, anchor=MSO_ANCHOR.TOP)
    text(s, 9.88, top + 0.39, 2.92, 0.56, desc, 11.5, MUTED, anchor=MSO_ANCHOR.TOP)

box(s, 9.10, 6.42, 0.055, 0.44, GREEN)
text(s, 9.28, 6.42, 3.50, 0.44, '14/14 kịch bản an toàn tiền đạt chuẩn', 12, GREEN, True)

notes(s, (
    'Em xin chào Thầy và các bạn. Hôm nay nhóm 23Nh11 xin trình bày đồ án môn Kiến Trúc Hướng Dịch Vụ với hệ thống ngân hàng số MiniBank. '
    'Toàn bộ hệ thống được tổ chức gồm 5 dịch vụ lõi độc lập, 5 cơ sở dữ liệu riêng, 1 cổng kiểm soát chung và đóng gói gọn trong 9 container Docker. '
    'Trong phần trình bày này, nhóm tập trung chứng minh cách bảo toàn từng đồng tiền khi giao dịch đồng thời, cô lập sự cố để một phân hệ lỗi không kéo sập toàn ngân hàng, và cung cấp màn hình vận hành trực quan cho nhân viên.'
))

# ==============================================================================
# SLIDE 2 — LAYOUT 2: Clean Editorial Columns with Bold Number Anchors
# ==============================================================================
s = base('Ba nguyên tắc an toàn dòng tiền', 'Bài toán ngân hàng số')
pillars = [
    ('01', BLUE, 'Giữ đúng từng đồng\ncủa khách hàng', [
        'Mạng chập chờn bấm chuyển lặp nhiều lần, hệ thống vẫn chỉ trừ đúng một lần.',
        'Nhiều lệnh rút cùng giây được khóa chặt số dư, không bao giờ âm tài khoản.',
        'Toàn bộ số tiền VND lưu kiểu số nguyên chuẩn xác, tránh mọi sai số làm tròn.',
    ]),
    ('02', NAVY, 'Một khâu gặp lỗi,\nngân hàng vẫn chạy', [
        'Đối tác từ chối hóa đơn, hệ thống tự nhả tiền tạm giữ ngay lập tức.',
        'Phân hệ Báo cáo tạm dừng bảo trì, khách vẫn xem số dư và chuyển khoản mượt.',
        'Một dịch vụ chậm hay lỗi liên tiếp sẽ tự ngắt mạch, không kéo treo toàn web.',
    ]),
    ('03', GREEN, 'Nhân viên kiểm soát\nngay khi có sự cố', [
        'Màn hình vận hành báo ngay độ trễ và trạng thái ngắt mạch từng dịch vụ.',
        'Nhân viên theo dõi tồn đọng hàng đợi RabbitMQ và tra cứu dấu vết đơn lỗi.',
        'Hóa đơn kẹt vì đối tác chậm được tự kiểm tra hoặc bấm phục hồi ngay.',
    ]),
]
col_w = 3.85
gap = (12.23 - 3 * col_w) / 2
for j, (num, accent, heading, bullets) in enumerate(pillars):
    x = 0.55 + j * (col_w + gap)
    box(s, x, 1.32, col_w, 0.015, EDGE)
    box(s, x, 1.32, 0.85, 0.05, accent)
    text(s, x, 1.44, 1.20, 0.52, num, 26, accent, True, line_mult=1.18)
    text(s, x, 2.00, col_w, 0.78, heading, 18.5, NAVY, True, anchor=MSO_ANCHOR.TOP, line_mult=1.20)
    box(s, x, 2.86, col_w, 0.012, EDGE)
    for k, b in enumerate(bullets):
        track_point(heading, b)
        by = 3.04 + k * 0.96
        box(s, x, by + 0.11, 0.075, 0.075, accent)
        text(s, x + 0.22, by, col_w - 0.22, 0.88, b, 13.5, BODY, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.26)

box(s, 0.55, 6.02, 12.23, 0.78, NAVY)
box(s, 0.55, 6.02, 0.07, 0.78, BLUE)
text(s, 0.75, 6.06, 11.83, 0.70,
     '5 dịch vụ độc lập   ·   5 CSDL riêng   ·   1 cổng kiểm soát   ·   14/14 kịch bản an toàn đạt',
     15, WHITE, True, PP_ALIGN.CENTER)

notes(s, (
    'Khi xây dựng ứng dụng ngân hàng số, nỗi lo lớn nhất của khách hàng là mạng chập chờn bấm gửi lại bị trừ tiền hai lần, rút tiền cùng lúc làm sai số dư hoặc không thể chuyển khoản chỉ vì màn hình thống kê đang bảo trì. '
    'Xuất phát từ bài toán thực tế đó, nhóm đặt ra ba nguyên tắc sống còn: giữ đúng từng đồng tiền của khách, cô lập lỗi để một bộ phận trục trặc không làm gián đoạn cả ngân hàng, và cho phép nhân viên quan sát lẫn xử lý đơn kẹt ngay tại quầy. '
    'Toàn bộ ba nguyên tắc này đã được kiểm chứng thực tế qua 14 trên 14 kịch bản an toàn tiền.'
))

# ==============================================================================
# SLIDE 3 — LAYOUT 3: Full-Width Big Diagram + Bottom 3-Column Strip (C4 Container)
# ==============================================================================
s = wide_fig(
    'Chia nhỏ hệ thống theo nghiệp vụ',
    'Kiến trúc tổng thể',
    '02-c4-container',
    [
        ('Một cổng vào chung', 'Mọi yêu cầu từ web khách hàng và nhân viên đều qua API Gateway để xác thực và điều phối.'),
        ('Năm dịch vụ tách biệt', 'Năm dịch vụ Định danh, Tài khoản, Giao dịch, Hóa đơn và Báo cáo tách riêng để lỗi không lan rộng.'),
        ('Hai kênh trao đổi', 'Cộng trừ tiền gọi trực tiếp để trả kết quả ngay; dữ liệu thống kê đẩy qua RabbitMQ để không làm chậm.'),
    ],
    accent=BLUE,
)
notes(s, (
    'Thay vì dồn toàn bộ chức năng vào một khối ứng dụng duy nhất, nhóm tách MiniBank thành 5 dịch vụ tương ứng với 5 phòng ban nghiệp vụ ngân hàng: Định danh, Tài khoản, Giao dịch, Thanh toán hóa đơn và Báo cáo. '
    'Mọi yêu cầu từ khách hàng và nhân viên đều đi qua một cổng vào chung API Gateway để xác thực và định tuyến. '
    'Những thao tác đụng trực tiếp đến số dư được gọi đồng bộ để trả kết quả ngay lập tức, trong khi dữ liệu thống kê được đẩy qua hàng đợi RabbitMQ để không làm chậm trải nghiệm chuyển tiền.'
))

# ==============================================================================
# SLIDE 4 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (ERD)
# ==============================================================================
s = accent_fig(
    'Năm sổ dữ liệu độc lập',
    'Quản lý dữ liệu',
    '04-db-per-service-erd',
    [
        ('Mỗi phòng ban một sổ', 'Mỗi dịch vụ sở hữu một CSDL PostgreSQL riêng, tuyệt đối không truy vấn thẳng vào bảng dịch vụ khác.'),
        ('Một nơi ghi nhận số dư', 'Chỉ dịch vụ Tài khoản được phép cộng trừ tiền khách hàng, loại bỏ rủi ro nhiều phân hệ ghi đè lệch sổ.'),
        ('Chính xác từng đồng VND', 'Mọi khoản tiền lưu bằng kiểu số nguyên VND thay vì số thực, đảm bảo không bao giờ phát sinh sai số lẻ.'),
    ],
    accent=BLUE,
    width=8.18,
)
notes(s, (
    'Ở tầng dữ liệu, MiniBank áp dụng nghiêm ngặt mô hình mỗi dịch vụ sở hữu một cơ sở dữ liệu PostgreSQL riêng biệt, không một dịch vụ nào được truy vấn thẳng vào bảng của dịch vụ khác. '
    'Chỉ duy nhất dịch vụ Tài khoản có thẩm quyền cập nhật số dư khách hàng, qua đó loại bỏ hoàn toàn nguy cơ nhiều phân hệ ghi đè làm lệch sổ cái. '
    'Ngoài ra, toàn bộ số tiền Việt Nam Đồng đều được lưu trữ bằng kiểu số nguyên chuẩn xác nhằm tránh tuyệt đối sai số làm tròn dấu phẩy động.'
))

# ==============================================================================
# SLIDE 5 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (Gateway)
# ==============================================================================
s = base('Cổng vào chung và cơ chế tự ngắt', 'Cổng kiểm soát chung')
picture(s, DIAG / '03a-c3-gateway.png', 0.55, 1.32, 8.18, 4.10, trim=36)
box(s, 0.55, 5.72, 8.18, 0.78, NAVY)
box(s, 0.55, 5.72, 0.06, 0.78, BLUE)
text(s, 0.76, 5.76, 7.78, 0.70,
     'Gắn mã tra cứu   →   Kiểm tra đăng nhập   →   Chặn gọi dồn   →   Định tuyến',
     13.5, WHITE, True, PP_ALIGN.CENTER)
accent_callouts(
    s, 9.05, 1.38, 3.73, 5.38,
    [
        ('Chặn truy cập và dò mật khẩu', 'Kiểm tra thẻ phiên JWT trên mọi yêu cầu, giới hạn 5 lần đăng nhập sai mỗi phút và ẩn tuyến nội bộ.'),
        ('Tự ngắt mạch sau lỗi liên tiếp', 'Khi một dịch vụ trục trặc liên tục, Gateway tự ngắt mạch 10 giây để tránh treo toàn bộ giao diện web.'),
        ('Khách vẫn giao dịch khi bảo trì', 'Nhờ ngắt mạch riêng từng phân hệ, mảng Báo cáo bảo trì nhưng khách vẫn chuyển tiền bình thường.'),
    ],
    accent=BLUE,
    body_size=14,
    head_size=14.5,
    gap=0.24,
)
notes(s, (
    'Cổng vào chung API Gateway đóng vai trò như trạm kiểm soát an ninh và điều phối ngay trước cửa ngân hàng. '
    'Mỗi yêu cầu đi qua đều được gắn một mã tra cứu duy nhất, kiểm tra phiên đăng nhập JWT, giới hạn tốc độ để chặn dò mật khẩu quá 5 lần mỗi phút và che giấu hoàn toàn các tuyến nội bộ phía sau. '
    'Khi một phân hệ gặp lỗi liên tiếp, bộ ngắt mạch tự mở trong 10 giây để tránh kéo treo toàn bộ ứng dụng, giúp khách vẫn xem số dư và chuyển khoản mượt ngay cả khi mảng Báo cáo đang bảo trì.'
))

# ==============================================================================
# SLIDE 6 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (Transfer)
# ==============================================================================
s = accent_fig(
    'Chuyển tiền đồng thời không lệch sổ',
    'Chuyển khoản nội bộ',
    '05a-seq-transfer',
    [
        ('Trừ và cộng trọn gói một lượt', 'Thao tác trừ bên gửi và cộng bên nhận nằm chung giao dịch, hoặc xong cả hai hoặc hủy bỏ hoàn toàn.'),
        ('Khóa theo thứ tự tránh kẹt chéo', 'Khóa hai tài khoản theo thứ tự cố định giúp hai người chuyển chéo cùng giây không bao giờ kẹt.'),
        ('Chống bấm gửi lặp khi mạng yếu', 'Mỗi lệnh gắn khóa Idempotency Key riêng nên khách bấm gửi lặp 5 lần khi mạng lag vẫn chỉ trừ đúng 1 lần.'),
    ],
    accent=BLUE,
    width=8.18,
)
notes(s, (
    'Chuyển khoản nội bộ là nghiệp vụ chịu áp lực đồng thời cao nhất trong ngân hàng. '
    'Để giữ tổng tiền luôn khớp tuyệt đối, thao tác trừ bên gửi và cộng bên nhận diễn ra trong cùng một giao dịch trọn gói, kèm khóa hai tài khoản theo thứ tự định danh cố định nên hai khách chuyển tiền chéo cho nhau trong cùng một giây cũng không bao giờ gặp deadlock. '
    'Bên cạnh đó, mỗi lệnh đều gắn khóa chống trùng Idempotency Key giúp khách bấm gửi lặp khi mạng yếu vẫn chỉ bị trừ tiền đúng một lần duy nhất.'
))

# ==============================================================================
# SLIDE 7 — LAYOUT 3: Full-Width Big Diagram + Bottom 3-Column Strip (Saga Success)
# ==============================================================================
s = wide_fig(
    'Thanh toán hóa đơn theo 3 bước',
    'Thanh toán hóa đơn · Saga',
    '05b-seq-saga-success',
    [
        ('Bước 1 · Tạm giữ tiền', 'Hệ thống tạm khóa 450.000 đ trong số dư khả dụng để khách không chi tiêu trùng số tiền đang chờ.'),
        ('Bước 2 · Gạch nợ đối tác', 'Dịch vụ gửi lệnh thanh toán kèm mã giao dịch duy nhất sang EVN để đối tác xác nhận gạch nợ.'),
        ('Bước 3 · Chốt trừ vào sổ', 'Chỉ khi EVN xác nhận thành công, hệ thống mới chốt trừ khoản tạm giữ và ghi nhận vào sao kê.'),
    ],
    accent=GREEN,
)
notes(s, (
    'Khác với chuyển khoản nội bộ, thanh toán hóa đơn điện nước phải gọi sang hệ thống đối tác bên ngoài nên không thể dùng giao dịch cơ sở dữ liệu đơn lẻ. '
    'Nhóm triển khai quy trình Saga điều phối gồm ba bước rõ ràng: đầu tiên tạm giữ đúng 450 nghìn đồng trong số dư khả dụng để khách không tiêu trùng, tiếp theo gửi lệnh gạch nợ sang nhà cung cấp EVN, và chỉ khi EVN xác nhận thành công mới chốt trừ số dư thật và ghi sao kê. '
    'Nhờ tách bạch bước tạm giữ và bước trừ thật, tiền của khách luôn được bảo vệ xuyên suốt mọi chặng gọi mạng.'
))

# ==============================================================================
# SLIDE 8 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (FAIL001)
# ==============================================================================
s = accent_fig(
    'Hoàn tiền tức thì khi EVN từ chối',
    'Tình huống lỗi · FAIL001',
    '05c-seq-saga-rollback',
    [
        ('Tình huống lỗi FAIL001', 'Khách đóng hóa đơn 300.000 đ, tiền đã tạm giữ nhưng phía đối tác EVN từ chối gạch nợ hóa đơn này.'),
        ('Tự nhả tạm giữ trong ~167 ms', 'Bộ điều phối Saga lập tức kích hoạt bước bù trừ, hoàn đủ 300.000 đ về số dư khả dụng cho khách.'),
        ('Sao kê gọn sạch, dễ hiểu', 'Do tiền chưa hề trừ khỏi sổ cái, sao kê không hiện hai dòng trừ rồi hoàn thừa gây hoang mang cho khách.'),
    ],
    accent=RED,
    width=8.18,
)
notes(s, (
    'Kịch bản thực tế tiếp theo là FAIL001: khách hàng đóng hóa đơn tiền điện 300 nghìn đồng, ngân hàng đã tạm giữ tiền xong nhưng phía EVN lại từ chối gạch nợ. '
    'Ngay lập tức, bộ điều phối Saga kích hoạt bước bù trừ để nhả khoản tạm giữ và trả đủ 300 nghìn đồng về số dư khả dụng của khách chỉ trong khoảng 167 mili-giây. '
    'Đặc biệt vì tiền chưa hề bị trừ thật khỏi sổ cái, sao kê của khách rất gọn sạch, không xuất hiện cặp dòng trừ rồi hoàn thừa khiến người dùng hoang mang.'
))

# ==============================================================================
# SLIDE 9 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (SLOW001)
# ==============================================================================
s = accent_fig(
    'Xử lý an toàn khi đối tác chậm',
    'Tình huống lỗi · SLOW001',
    '05d-seq-timeout-recovery',
    [
        ('Không vội hủy khi EVN chậm', 'Mạng sang EVN nghẽn quá 5 giây thì chưa biết đối tác đã thu hay chưa, hủy vội dễ làm thất thoát tiền.'),
        ('Giữ tiền và tự kiểm tra lại', 'Hệ thống chuyển đơn sang Đang xử lý, giữ nguyên khoản tạm giữ rồi tự hỏi lại EVN mỗi 30 giây.'),
        ('Chốt duy nhất một kết quả', 'Khi đối tác phản hồi, hệ thống chốt trừ thật nếu EVN đã thu hoặc hoàn đủ tiền nếu hóa đơn chưa gạch.'),
    ],
    accent=AMBER,
    width=8.18,
)
notes(s, (
    'Tình huống hóc búa nhất trong thanh toán phân tán là SLOW001, khi mạng sang đối tác EVN bị nghẽn quá 5 giây và ngân hàng không biết đối tác đã thu tiền hay chưa. '
    'Hệ thống tuyệt đối không tự ý hủy vội để tránh rủi ro khách vừa được gạch nợ vừa được hoàn tiền làm thất thoát ngân hàng. '
    'Thay vào đó, giao dịch chuyển sang trạng thái Đang xử lý, giữ an toàn khoản tạm giữ rồi tiến trình nền tự động truy vấn lại EVN mỗi 30 giây — hoặc nhân viên bấm phục hồi ngay tại quầy — để chốt duy nhất một kết quả chuẩn xác.'
))

# ==============================================================================
# SLIDE 10 — LAYOUT 3: Full-Width Big Diagram + Bottom 3-Column Strip (State Machine)
# ==============================================================================
s = wide_fig(
    'Quy trình trạng thái khép kín',
    'Vòng đời nghiệp vụ',
    '06-state-saga-account',
    [
        ('Mọi giao dịch đều về đích', 'Dù mất mạng hay khởi động lại dịch vụ, đơn thanh toán luôn kết thúc ở Thành công hoặc Thất bại.'),
        ('Chặn xử lý đè lên nhau', 'Mỗi bước chuyển chỉ hợp lệ khi khớp trạng thái hiện tại, tránh hai tiến trình cùng xử lý một đơn.'),
        ('Đóng tài khoản an toàn', 'Tài khoản tạm khóa sẽ chặn mọi tiền ra vào và chỉ đóng hẳn khi số dư 0 đ, hết tạm giữ.'),
    ],
    accent=BLUE,
)
notes(s, (
    'Để không có bất kỳ giao dịch nào bị treo lơ lửng hay bị hai tiến trình xử lý đè lên nhau, nhóm thiết kế máy trạng thái khép kín cho cả chuỗi Saga lẫn vòng đời tài khoản. '
    'Mọi lệnh thanh toán dù gặp lỗi mạng hay tắt dịch vụ đột ngột cuối cùng đều phải đi tới đúng một trạng thái kết thúc là Thành công hoặc Thất bại. '
    'Tương tự, tài khoản khách hàng có thể tạm khóa để chặn tiền ra vào khi nghi vấn, và chỉ được phép đóng hẳn khi số dư đã về 0 đồng và không còn khoản tạm giữ nào.'
))

# ==============================================================================
# SLIDE 11 — LAYOUT 4: Left Diagram + Right Borderless Accent-Bar Callouts (RabbitMQ)
# ==============================================================================
s = accent_fig(
    'Tách báo cáo để cô lập sự cố',
    'Cô lập mảng báo cáo',
    '05f-seq-report-isolation',
    [
        ('Chuyển tiền không chờ báo cáo', 'Ngay khi giao dịch thành công, hệ thống báo xong cho khách ngay và gửi sự kiện thống kê qua RabbitMQ.'),
        ('Báo cáo tắt vẫn giao dịch mượt', 'Nếu dịch vụ Báo cáo bảo trì hoặc gặp lỗi, tin nhắn vẫn lưu bền trên hàng đợi và không làm gián đoạn.'),
        ('Tự đọc bù không trùng dữ liệu', 'Khi Báo cáo hoạt động lại, toàn bộ tin tồn tự đồng bộ đủ dưới 30 giây và kiểm tra mã tránh trùng.'),
    ],
    accent=GREEN,
    width=8.18,
)
notes(s, (
    'Một lợi ích thiết thực khác của kiến trúc hướng dịch vụ thể hiện rõ ở cách tách rời phân hệ Báo cáo khỏi luồng chuyển tiền chính. '
    'Ngay khi khách chuyển khoản thành công, dịch vụ Giao dịch trả kết quả tức thì và chỉ phát một sự kiện bất đồng bộ vào hàng đợi RabbitMQ. '
    'Nhờ vậy, dù phân hệ Báo cáo có tạm dừng để bảo trì thì khách vẫn giao dịch bình thường, và ngay khi bật lại, toàn bộ tin tồn sẽ tự động được đọc bù đầy đủ dưới 30 giây mà không bị trùng dữ liệu.'
))

# ==============================================================================
# SLIDE 12 — LAYOUT 3: Full-Width Big Diagram + Bottom 3-Column Strip (Docker)
# ==============================================================================
s = wide_fig(
    'Hạ tầng 9 container Docker Compose',
    'Đóng gói & triển khai',
    '07-docker-deployment',
    [
        ('Khởi chạy trọn bộ một lệnh', 'Đóng gói đủ 9 container gồm web, Gateway, 5 dịch vụ, PostgreSQL và RabbitMQ chạy gọn trên máy 8 GB RAM.'),
        ('Cô lập mạng nội bộ', 'Chỉ mở cổng truy cập cho giao diện web và API Gateway; 5 dịch vụ lõi cùng CSDL nằm kín bên trong.'),
        ('Sẵn dữ liệu để kiểm thử', 'Khi khởi động tự tạo 5 CSDL, tài khoản khách hàng mẫu cùng các mã hóa đơn lỗi FAIL001 và SLOW001.'),
    ],
    accent=NAVY,
)
notes(s, (
    'Về mặt triển khai, toàn bộ 9 thành phần của MiniBank được đóng gói gọn nhẹ trong một file Docker Compose để khởi chạy trọn bộ chỉ bằng một câu lệnh trên máy cá nhân 8 GB RAM. '
    'Về an ninh mạng, hệ thống chỉ mở cổng ra ngoài cho giao diện Web và API Gateway, còn toàn bộ 5 dịch vụ xử lý nghiệp vụ và cơ sở dữ liệu nằm tách biệt trong mạng nội bộ. '
    'Khi khởi động, hệ thống tự động nạp sẵn 5 sổ dữ liệu, tài khoản mẫu và các mã hóa đơn thử nghiệm như FAIL001, SLOW001 để sẵn sàng demo ngay.'
))

# ==============================================================================
# SLIDE 13 — LAYOUT 5: Live UI Showcase — Customer Dashboard
# ==============================================================================
s = base('Dashboard khách hàng và dòng tiền', 'Demo khách hàng · Tổng quan')
dashboard = UI / '02-customer-dashboard.png'
picture(s, dashboard, 0.55, 1.32, 4.75, 5.50, frame=FRAME)

text(s, 5.60, 1.30, 7.18, 0.34, 'Biểu đồ dòng tiền 14 ngày & hạn mức chuyển khoản', 15, NAVY, True)
picture(s, dashboard, 5.60, 1.68, 7.18, 2.98, region=(263, 456, 1391, 968), frame=FRAME)

# Highlighted Deep Navy Metric Anchor + 3 sharp borderless self-explanatory callouts
box(s, 5.60, 4.84, 2.15, 2.02, NAVY)
box(s, 5.60, 4.84, 0.06, 2.02, BLUE)
text(s, 5.80, 5.06, 1.82, 0.58, '100 Tr/ngày', 21, MINT, True)
text(s, 5.80, 5.72, 1.82, 0.96, 'Hạn mức chuyển khoản\ntheo dõi trực quan\ntheo ngày', 11.5, SLATE_LT, anchor=MSO_ANCHOR.TOP)

dash_points = [
    ('Tổng quan', 'Hiển thị tức thì số dư khả dụng, tổng thu chi trong tháng và tài khoản chính.'),
    ('Dòng tiền', 'Biểu đồ 14 ngày tách rõ tiền vào và tiền ra để khách dễ theo dõi chi tiêu.'),
    ('Đơn lỗi rõ', 'Hóa đơn EVN từ chối như FAIL001 báo Thất bại, khẳng định số dư nguyên vẹn.'),
]
for j, (head, body) in enumerate(dash_points):
    track_point(head, body)
    py = 4.84 + j * 0.69
    box(s, 7.98, py + 0.06, 0.045, 0.54, BLUE)
    text(s, 8.14, py + 0.02, 1.18, 0.60, head, 12.5, NAVY, True, fixed=True)
    text(s, 9.38, py + 0.02, 3.40, 0.60, body, 12.5, BODY, fixed=True, line_mult=1.22)

notes(s, (
    'Bây giờ nhóm xin giới thiệu giao diện thực tế dành cho khách hàng trên MiniBank. '
    'Ngay tại màn hình Dashboard chính, khách nắm trọn số dư khả dụng, tổng thu chi trong tháng, biểu đồ dòng tiền 14 ngày và thanh theo dõi hạn mức chuyển khoản 100 triệu đồng mỗi ngày. '
    'Những hóa đơn bị đối tác từ chối như FAIL001 cũng hiển thị minh bạch trạng thái Thất bại để khách yên tâm rằng số dư của mình vẫn nguyên vẹn.'
))

# ==============================================================================
# SLIDE 14 — LAYOUT 5: Live UI Showcase — Batch Transfer & Receipt
# ==============================================================================
s = base('Chuyển tiền theo lô và Biên lai số', 'Demo khách hàng · Tiện ích thực tế')

# Left showcase: Batch Transfer
text(s, 0.55, 1.30, 4.95, 0.34, 'Chuyển tiền theo lô nhiều người nhận', 16, NAVY, True)
text(s, 5.55, 1.30, 2.10, 0.34, '2–5 người/lô', 14.5, BLUE, True, PP_ALIGN.RIGHT)
picture(s, UI / '03-customer-batch-transfer.png', 0.55, 1.72, 7.10, 3.74,
        region=(263, 247, 1398, 687), frame=FRAME)
b1_head = 'Chống gửi trùng cho từng lệnh con'
b1_body = 'Khách chuyển một lần cho 2–5 người nhận; mỗi lệnh con gắn khóa chống trùng riêng nên mạng yếu không bị trừ lặp.'
track_point(b1_head, b1_body)
box(s, 0.55, 5.66, 0.05, 1.18, BLUE)
text(s, 0.74, 5.66, 6.90, 0.32, b1_head, 14.5, NAVY, True, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.20)
text(s, 0.74, 6.02, 6.90, 0.84, b1_body, 13.5, BODY, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.26)

# Right showcase: Digital Receipt
text(s, 7.96, 1.30, 3.05, 0.34, 'Biên lai điện tử', 16, NAVY, True)
text(s, 11.00, 1.30, 1.78, 0.34, 'Chuẩn in A4', 14.5, GREEN, True, PP_ALIGN.RIGHT)
picture(s, UI / '06-customer-receipt.png', 7.96, 1.72, 4.82, 3.74,
        region=(427, 63, 1011, 882), frame=FRAME)
b2_head = 'Đầy đủ mã đối chiếu khi tra soát'
b2_body = 'Xuất ngay biên lai chuẩn in A4 kèm mã giao dịch và mã X-Request-Id giúp nhân viên tra soát nhanh.'
track_point(b2_head, b2_body)
box(s, 7.96, 5.66, 0.05, 1.18, GREEN)
text(s, 8.15, 5.66, 4.62, 0.32, b2_head, 14.5, NAVY, True, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.20)
text(s, 8.15, 6.02, 4.62, 0.84, b2_body, 13.5, BODY, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.26)

notes(s, (
    'Bên cạnh chuyển khoản lẻ, khách hàng có thể thực hiện chuyển tiền theo lô cho từ 2 đến 5 người nhận trong cùng một thao tác, trong đó từng lệnh con vẫn có khóa chống trùng riêng để bảo đảm an toàn. '
    'Sau mỗi giao dịch thành công, hệ thống xuất ngay biên lai điện tử hiển thị đầy đủ số tiền, mã giao dịch và mã truy vết X-Request-Id. '
    'Khách có thể in biên lai chuẩn khổ A4 hoặc gửi mã truy vết này cho nhân viên ngân hàng khi cần tra soát sự cố.'
))

# ==============================================================================
# SLIDE 15 — LAYOUT 5: Live UI Showcase — Staff SOA Ops Dashboard
# ==============================================================================
s = base('Màn hình vận hành cho nhân viên', 'Demo nhân viên · Giám sát SOA', compact=True)
ops = UI / '09-staff-soa-ops.png'
picture(s, ops, 0.55, 1.10, 6.46, 4.38, region=(248, 238, 1407, 1058), frame=FRAME)

# Right top: Two crisp Deep Navy Metric Anchor tiles (9–15 ms & 167 ms)
for idx, (val, lbl, accent_col) in enumerate([
    ('9–15 ms', 'Độ trễ thực tế 5 dịch vụ', MINT),
    ('167 ms', 'Hoàn tiền tự động FAIL001', WHITE),
]):
    tx = 7.30 + idx * 2.82
    box(s, tx, 1.10, 2.66, 0.98, NAVY)
    box(s, tx, 1.10, 0.055, 0.98, BLUE if idx == 0 else RED)
    text(s, tx + 0.18, 1.18, 2.36, 0.48, val, 22, accent_col, True)
    text(s, tx + 0.18, 1.68, 2.36, 0.34, lbl, 11, SLATE_LT)

# Right middle: 3 borderless accent-bar callouts directly on white canvas
accent_callouts(
    s, 7.30, 2.24, 5.48, 3.24,
    [
        ('Giám sát sức khỏe 5 dịch vụ', 'Theo dõi trực tiếp độ trễ 9–15 ms và trạng thái đóng mở bộ ngắt mạch từng dịch vụ lõi.'),
        ('Quan sát hàng đợi RabbitMQ', 'Hiển thị ngay số lượng sự kiện báo cáo đang chờ xử lý mà không cần mở công cụ kỹ thuật.'),
        ('Theo dõi dấu vết và phục hồi', 'Xem rõ 4 bước hoàn tiền FAIL001 và bấm Chạy phục hồi ngay tại quầy khi có đơn chậm.'),
    ],
    accent=BLUE,
    body_size=13.5,
    head_size=14,
    gap=0.14,
    line_mult=1.24,
)

# Bottom full-width 4-step Saga trace strip
text(s, 0.55, 5.62, 12.23, 0.28,
     'Dấu vết 4 bước hoàn tiền của hóa đơn bị từ chối (FAIL001)', 13, NAVY, True)
picture(s, ops, 0.55, 5.94, 12.23, 0.96, region=(290, 1339, 1378, 1407), frame=FRAME)

notes(s, (
    'Dành riêng cho nhân viên vận hành, màn hình Giám sát SOA cho phép quan sát tức thì độ trễ thực tế của cả 5 dịch vụ lõi chỉ từ 9 đến 15 mili-giây cùng trạng thái đóng mở của từng bộ ngắt mạch. '
    'Nhân viên cũng thấy ngay số tin nhắn đang chờ xử lý trên hàng đợi RabbitMQ mà không cần mở công cụ kỹ thuật phức tạp. '
    'Phía dưới màn hình hiển thị trọn vẹn dấu vết 4 bước hoàn tiền chỉ mất khoảng 167 mili-giây của hóa đơn FAIL001, kèm nút Chạy phục hồi ngay tại quầy cho các giao dịch bị chậm.'
))

# ==============================================================================
# SLIDE 16 — LAYOUT 5: Dark-Navy KPI Proof Strip + Table + RabbitMQ Evidence
# ==============================================================================
s = base('Kết quả kiểm chứng thực tế', 'Kiểm thử hệ thống chạy thật')

# Deep Navy Top KPI Strip (4 high-contrast anchors)
box(s, 0.55, 1.24, 12.23, 1.34, NAVY)
box(s, 0.55, 1.24, 0.07, 1.34, BLUE)
kpis = [
    ('20/20', WHITE, 'Lệnh rút đồng thời:\n10 qua, 10 thiếu tiền'),
    ('0,063 s', MINT, 'Thời gian chuyển tiền\ncho 95% giao dịch'),
    ('100%', MINT, 'Tổng tiền toàn hệ thống\nkhớp sau mọi bài thử'),
    ('0 lỗi', WHITE, 'Kiểm thử tự động đạt\ntrên 10 màn hình web'),
]
kw = 12.16 / 4
for j, (metric, mcol, desc) in enumerate(kpis):
    kx = 0.62 + j * kw
    if j:
        box(s, kx, 1.42, 0.012, 0.98, NAVY_RULE)
    text(s, kx + 0.22, 1.34, kw - 0.36, 0.58, metric, 27, mcol, True)
    text(s, kx + 0.22, 1.96, kw - 0.36, 0.56, desc, 11.5, SLATE_LT, anchor=MSO_ANCHOR.TOP)

# Bottom Left: Clean white self-explanatory verification table
verify_rows = [
    ('20 lệnh rút cùng giây', 'Đủ 10 lệnh: đúng 10 lệnh qua, 10 lệnh thiếu tiền, số dư về 0 đ.'),
    ('Bấm gửi lặp khi lag', 'Gửi lại nhiều lần chung khóa chống trùng, chỉ trừ tiền đúng 1 lần.'),
    ('EVN từ chối hóa đơn', 'Mã lỗi FAIL001 tự nhả tạm giữ, trả đủ 300.000 đ trong 0,17 giây.'),
    ('Tắt Báo cáo / Hóa đơn', 'Cổng vào tự ngắt mạch phân hệ lỗi; khách vẫn chuyển khoản mượt.'),
    ('Tắt giữa giao dịch', 'Bật lại tiến trình tự kiểm tra đối tác và chốt đúng một kết quả.'),
    ('Đối chiếu 5 CSDL', 'Sau 14 kịch bản: tổng tiền toàn ngân hàng khớp 100%, không lệch đồng.'),
]
for k_lbl, k_res in verify_rows:
    track_point(k_lbl, k_res)
table(s, 0.55, 2.76, 6.72, ['TÌNH HUỐNG KIỂM THỬ', 'KẾT QUẢ KIỂM CHỨNG THỰC TẾ'], verify_rows,
      [0.33, 0.67], rh=0.62, th=0.38, font_size=12)

# Bottom Right: Tight RabbitMQ Proof Crop + crisp borderless self-explanatory caption
text(s, 7.52, 2.76, 5.26, 0.32, 'Bằng chứng hàng đợi sự kiện RabbitMQ', 15, NAVY, True)
picture(s, UI / '10-rabbitmq-management.png', 7.52, 3.16, 5.26, 2.24,
        region=(35, 138, 655, 379), frame=FRAME)
rmq_head = 'Không thất lạc sự kiện báo cáo'
rmq_body = 'Hàng đợi report.events tiếp nhận và xử lý sạch mọi sự kiện sau toàn bộ 14 kịch bản mà không trùng dữ liệu.'
track_point(rmq_head, rmq_body)
box(s, 7.52, 5.60, 0.05, 1.24, GREEN)
text(s, 7.72, 5.60, 5.06, 0.32, rmq_head, 14, NAVY, True, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.20)
text(s, 7.72, 5.96, 5.06, 0.90, rmq_body, 13.5, BODY, anchor=MSO_ANCHOR.TOP, fixed=True, line_mult=1.26)

notes(s, (
    'Nhóm đã chạy bộ kiểm thử tự động trực tiếp trên hệ thống triển khai thật để kiểm chứng toàn bộ kịch bản rủi ro. '
    'Khi gửi 20 lệnh rút tiền đồng thời từ một tài khoản, hệ thống cho qua đúng 10 lệnh và từ chối 10 lệnh thiếu tiền, với độ trễ p95 chỉ đạt 0,063 giây và tuyệt đối không âm số dư. '
    'Sau mọi bài thử tắt đột ngột phân hệ Báo cáo, Thanh toán hay giả lập đối tác từ chối, tổng tiền trên cả 5 cơ sở dữ liệu vẫn khớp 100% và hàng đợi RabbitMQ xử lý sạch không rơi một sự kiện nào.'
))

# ==============================================================================
# SLIDE 17 — LAYOUT 5: Team Table + Deep Navy Closing Banner
# ==============================================================================
s = base('Phân công nhóm 23Nh11', 'Nhóm 23Nh11', preserve_case=True)
for m_name, _, m_role in team:
    track_point(m_name, m_role)
table(s, 0.55, 1.44, 12.23,
      ['THÀNH VIÊN', 'MSSV', 'PHẦN NGHIỆP VỤ & KỸ THUẬT PHỤ TRÁCH'],
      team, [0.24, 0.14, 0.62], rh=0.62, th=0.42, font_size=13.5)

box(s, 0.55, 5.24, 12.23, 1.54, NAVY)
box(s, 0.55, 5.24, 0.07, 1.54, BLUE)
text(s, 0.88, 5.38, 11.55, 0.48, 'Cảm ơn Thầy và các bạn đã lắng nghe', 22, WHITE, True, line_mult=1.20)
text(s, 0.88, 5.88, 11.55, 0.34, 'Xin mời chuyển sang phần Demo trực tiếp & Hỏi đáp', 14, SLATE_LT)

# Pure #FFFFFF GitHub & Demo links using shape-level click_action (zero blue hyperlink override)
for lx, lw, label, url in [
    (0.88, 7.20, 'GitHub · github.com/PBL6-cur-management/mini-banking-system',
     'https://github.com/PBL6-cur-management/mini-banking-system'),
    (8.45, 3.98, 'Demo · http://localhost:8080',
     'http://localhost:8080'),
]:
    link_shape = text(s, lx, 6.32, lw, 0.32, label, 12.5, WHITE, True)
    link_shape.click_action.hyperlink.address = url

notes(s, (
    'Trên đây là bảng phân công công việc cụ thể của năm thành viên nhóm 23Nh11 từ kiến trúc tổng thể, API Gateway, xử lý đồng thời tài khoản, Saga thanh toán hóa đơn đến hàng đợi báo cáo và giao diện web. '
    'Em xin chân thành cảm ơn Thầy và các bạn đã theo dõi bài trình bày của nhóm. '
    'Ngay sau đây, nhóm xin phép chuyển sang phần Demo trực tiếp trên hệ thống MiniBank tại localhost:8080 và rất mong nhận được câu hỏi góp ý từ Thầy và các bạn.'
))


def verify(path):
    shadow_count = 0
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        for name in archive.namelist():
            if name.startswith('ppt/slides/slide') and name.endswith('.xml'):
                xml = archive.read(name).decode('utf-8', errors='ignore')
                if 'outerShdw' in xml or 'innerShdw' in xml:
                    shadow_count += 1
    assert shadow_count == 0, f'Found shadows in {shadow_count} slides!'

    reopened = Presentation(path)
    assert len(reopened.slides) == 17
    assert len(slide_titles) == 17
    for idx, t in slide_titles:
        assert ':' not in t, f'Slide {idx} title contains colon: {t}'

    actual = []
    notes_count = 0
    overflow_count = 0
    for i, slide in enumerate(reopened.slides, 1):
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip():
            notes_count += 1
        for shape in slide.shapes:
            if not (shape.left >= 0 and shape.top >= 0 and
                    shape.left + shape.width <= reopened.slide_width + 2 and
                    shape.top + shape.height <= reopened.slide_height + 2):
                overflow_count += 1
            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                iw, ih = shape.image.size
                assert abs(shape.width / shape.height / (iw / ih) - 1) < 0.00001
                actual.append((i, shape.name, sha256(shape.image.blob).digest()))

    assert actual == expected_images
    assert Counter(i for i, _, _ in actual) == Counter([*range(3, 13), 13, 13, 14, 14, 15, 15, 16])
    assert notes_count == 17, f'Expected 17 speaker notes, got {notes_count}'
    assert overflow_count == 0, f'Found {overflow_count} overflowing shapes!'
    min_slack = min(m[7] for m in text_metrics)
    assert min_slack >= 0.15, f'Text block has < 15% vertical slack: {min_slack:.1%}'
    max_wc = max(wc for _, _, _, wc in body_points)
    assert max_wc <= 26, f'Body point exceeded 26 words: {max_wc}'
    print(
        f'{len(reopened.slides)} slides | {len(actual)} embedded image placements | '
        f'0 missing images | 100% aspect-ratio preservation | {notes_count} speaker notes | '
        f'{shadow_count} shadows | {overflow_count} text overflow | '
        f'min vertical slack {min_slack:.1%} | max body point {max_wc} words | {path.stat().st_size:,} bytes'
    )


if __name__ == '__main__':
    deck.core_properties.title = 'Hệ thống Ngân hàng số MiniBank'
    deck.core_properties.author = 'Nhóm 23Nh11'
    deck.save(OUTPUT)
    verify(OUTPUT)
