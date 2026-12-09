"""Build the ten MiniBank report figures as standalone, editable SVGs."""

from itertools import combinations
from pathlib import Path
from xml.etree import ElementTree as ET


OUT = Path(__file__).resolve().parent
WHITE, NAVY, COBALT = "#FFFFFF", "#0F2942", "#3048D9"
SLATE, MUTED, BORDER = "#334155", "#64748B", "#CBD5E1"
EMERALD, AMBER, CRIMSON = "#1D6A49", "#865B12", "#AC342F"
SURFACE, ICE, MINT, GOLD, ROSE = "#F8FAFC", "#EFF6FF", "#ECFDF5", "#FEF3C7", "#FEF2F2"
SANS = "'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif"
MONO = "'JetBrains Mono', Consolas, monospace"

# Compact, single-color artwork remains sharp when printed.
GLYPHS = {
    "person": '<circle cx="12" cy="6" r="4" fill="PAINT" stroke="none"/>'
              '<path d="M3 22v-2a9 9 0 0 1 18 0v2Z" fill="PAINT" stroke="none"/>',
    "bill": '<path d="M5 2h14v20l-3-2-4 2-4-2-3 2ZM8 7h8m-8 4h8m-8 4h5"/>',
    "browser": '<rect x="1" y="3" width="22" height="18" rx="2"/><path d="M1 9h22m-19-3h1m3 0h1"/>',
    "shield": '<path d="M12 2 21 5v6c0 5-4 9-9 11-5-2-9-6-9-11V5Z m-4 10 3 3 5-6"/>',
    "request": '<path d="M17 2H5v20h14V8m-2-6v6h5Zm-9 9h7m-7 4h7m-7 4h4"/>',
    "react": '<circle cx="12" cy="12" r="1.5" fill="PAINT"/>'
             '<ellipse cx="12" cy="12" rx="11" ry="4"/>'
             '<ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(60 12 12)"/>'
             '<ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(120 12 12)"/>',
    "nginx": '<path d="m12 1 10 5v12l-10 5-10-5V6Z" fill="PAINT" stroke="none"/>'
             '<path d="M7 17V7l10 10V7" stroke="#FFFFFF" stroke-width="2"/>',
    "nest": '<path d="m13 3 1-2 2 3c3 0 6 2 6 5l-3-1-2 2c5 1 6 5 5 8-2 5-7 6-11 4l-1-3-5 1 1-4C0 15 0 8 5 5l6-2Z" '
            'fill="PAINT" stroke="none"/><path d="m6 9 3-1-1 3m5 1c2 2 4 2 6 1" stroke="#FFFFFF"/>',
    "postgres": '<path d="M6 19C2 18 1 9 3 5c2-4 6-3 9-2 3-2 9-1 10 3s-1 10-4 12l-1 4c-1 2-4 1-4-1l1-8M7 6c-2 4-1 9 2 9l4-2m5-7c1 3 0 7-2 9l2 1M9 9h.1m9 0h.1"/>',
    "rabbit": '<path d="M2 2h4v10h4V2h4v10h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" fill="PAINT" stroke="none"/>'
              '<circle cx="17" cy="16" r="1.6" fill="#FFFFFF" stroke="none"/>',
    "docker": '<path d="M1 12h17c2 0 3-1 3-3 3 2 3 4 0 5-1 6-6 9-11 9-6 0-9-4-9-11Z" fill="PAINT" stroke="none"/>'
              '<path d="M3 8h3m2 0h3m2 0h3m-8-4h3m2 0h3m-3-4h3" stroke-width="2.6"/>',
    "database": '<path d="M3 6v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0"/><ellipse cx="12" cy="6" rx="9" ry="4"/>',
    "clock": '<circle cx="12" cy="12" r="10"/><path d="M12 5v7l4 3"/>',
}


def element(parent, tag, **attrs):
    return ET.SubElement(parent, tag, {
        key.replace("_", "-"): str(value) for key, value in attrs.items() if value is not None
    })


def separate(a, b):
    return a[0] >= b[2] or b[0] >= a[2] or a[1] >= b[3] or b[1] >= a[3]


def direction(a, b):
    return tuple((end > start) - (end < start) for start, end in zip(a, b))


class Figure:
    def __init__(self, w, h, name):
        self.w, self.h, self.name = w, h, name
        self.root = ET.Element("svg", xmlns="http://www.w3.org/2000/svg",
                               width=str(w), height=str(h), viewBox=f"0 0 {w} {h}",
                               role="img", attrib={"aria-label": name})
        element(self.root, "rect", x=0, y=0, width=w, height=h, fill=WHITE)
        self.frames = element(self.root, "g", data_layer="boundaries")
        self.edges = element(self.root, "g", data_layer="connectors")
        self.art = element(self.root, "g", data_layer="components")
        self.annotations = element(self.root, "g", data_layer="annotations")
        self.boxes = {}
        self.segments = []
        self.junctions = set()

    def rect(self, x, y, w, h, fill=WHITE, stroke=BORDER, radius=7, dash=None, *, layer=None):
        return element(self.art if layer is None else layer, "rect",
                       x=x, y=y, width=w, height=h, rx=radius, fill=fill, stroke=stroke,
                       stroke_width=1.5, stroke_dasharray=dash)

    def text(self, x, y, value, size=16, color=SLATE, weight=400, anchor="start",
             mono=False, *, width=None, layer=None):
        node = element(self.art if layer is None else layer, "text", x=x, y=y,
                       font_family=MONO if mono else SANS, font_size=size, fill=color,
                       font_weight=weight, text_anchor=anchor, data_safe_width=width)
        node.text = value

    def glyph(self, name, x, y, size, color=COBALT):
        group = ET.fromstring(
            f'<g transform="translate({x} {y}) scale({size/24})" fill="none" '
            f'stroke="{color}" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'
            f'{GLYPHS[name].replace("PAINT", color)}</g>'
        )
        self.art.append(group)

    def enclosure(self, x, y, w, h, label, *, color=MUTED, fill=SURFACE, radius=10, icon=None):
        self.rect(x, y, w, h, fill, color, radius, "8 5", layer=self.frames)
        offset = 54 if icon else 20
        if icon:
            self.glyph(icon, x+19, y+13, 24, color)
        self.text(x+offset, y+31, label, 17, NAVY, 700, width=w-offset-20)

    def track(self, x, y, w, h, name):
        assert name not in self.boxes, name
        self.boxes[name] = (x, y, x+w, y+h)

    def card(self, x, y, w, h, name, *detail, fill=WHITE, color=NAVY, icon=None,
             size=18, body=15, ruled=False):
        assert len(detail) <= 2, name
        self.track(x, y, w, h, name)
        self.rect(x, y, w, h, fill, color if ruled else BORDER)
        if ruled:
            self.rect(x+12, y+12, 4, h-24, color, "none", 2)
        left = x + (25 if ruled else 16)
        if icon:
            self.glyph(icon, left, y+(h-27)/2, 27, color)
            left += 39
        title_y = y + h/2 + size*.30 - len(detail)*10
        available = x+w-15-left
        self.text(left, title_y, name, size, color, 700, width=available)
        for i, line in enumerate(detail, 1):
            self.text(left, title_y+i*20, line, body, width=available)

    def cylinder(self, x, y, w, h, name, *detail, size=17, body=14):
        self.track(x, y, w, h, name)
        r, cx = 10, x+w/2
        cap, base = y+r, y+h-r
        element(self.art, "path", d=f"M{x} {cap}V{base}a{w/2} {r} 0 0 0 {w} 0V{cap}Z",
                fill=WHITE, stroke=MUTED, stroke_width=1.5)
        element(self.art, "ellipse", cx=cx, cy=cap, rx=w/2, ry=r, fill=ICE,
                stroke=MUTED, stroke_width=1.5)
        self.text(cx, y+40, name, size, NAVY, 700, "middle", True, width=w-22)
        for i, line in enumerate(detail, 1):
            self.text(cx, y+40+i*18, line, body, anchor="middle", width=w-22)

    def line(self, points, color=MUTED, *, dash=None, width=1.8, layer=None):
        element(self.edges if layer is None else layer, "polyline",
                points=" ".join(f"{x:g},{y:g}" for x, y in points), fill="none", stroke=color,
                stroke_width=width, stroke_dasharray=dash, stroke_linejoin="round")

    def route(self, *points, color=COBALT, dash=None, head=True, tail=False):
        for a, b in zip(points, points[1:]):
            assert a != b and (a[0] == b[0] or a[1] == b[1]), (a, b)
            self.segments.append((a, b))
        self.line(points, color, dash=dash)
        if tail:
            self.arrowhead(points[1], points[0], color, dash)
        if head:
            self.arrowhead(*points[-2:], color, dash)

    def arrowhead(self, previous, tip, color, dash):
        x, y = tip
        dx, dy = direction(previous, tip)
        flank1 = (x-9*dx+4*dy, y-9*dy-4*dx)
        flank2 = (x-9*dx-4*dy, y-9*dy+4*dx)
        if dash:
            self.line((flank1, tip, flank2), color)
        else:
            element(self.edges, "polygon", fill=color,
                    points=" ".join(f"{px:g},{py:g}" for px, py in (flank1, tip, flank2)))

    def dot(self, x, y, color=COBALT):
        self.junctions.add((x, y))
        element(self.edges, "circle", cx=x, cy=y, r=3.2, fill=color)

    def halo(self, x, y, w, value, *, color=SLATE, size=14, centered=True):
        left = x-w/2 if centered else x-6
        self.rect(left, y-15, w, 21, WHITE, "none", 3, layer=self.annotations)
        self.text(x, y, value, size, color, 600, "middle" if centered else "start",
                  width=w-10, layer=self.annotations)

    def validate(self):
        for name, (left, top, right, bottom) in self.boxes.items():
            assert 24 <= left < right <= self.w-24 and 24 <= top < bottom <= self.h-24, name
        for (first, a), (second, b) in combinations(self.boxes.items(), 2):
            assert separate(a, b), (first, second, a, b)
        for a, b in self.segments:
            assert all(24 <= x <= self.w-24 and 24 <= y <= self.h-24 for x, y in (a, b)), (a, b)
            left, right = sorted((a[0], b[0]))
            top, bottom = sorted((a[1], b[1]))
            for name, (x, y, ex, ey) in self.boxes.items():
                if left == right:
                    enters = x < left < ex and max(top, y) < min(bottom, ey)
                else:
                    enters = y < top < ey and max(left, x) < min(right, ex)
                assert not enters, (self.name, name, a, b)
        for (a, b), (c, d) in combinations(self.segments, 2):
            first_horizontal = a[1] == b[1]
            second_horizontal = c[1] == d[1]
            if first_horizontal == second_horizontal:
                axis = 0 if first_horizontal else 1
                same_line = a[1-axis] == c[1-axis]
                overlap = max(min(a[axis], b[axis]), min(c[axis], d[axis])) < min(
                    max(a[axis], b[axis]), max(c[axis], d[axis]))
                assert not (same_line and overlap), (self.name, a, b, c, d)
            else:
                ha, hb, va, vb = (a, b, c, d) if first_horizontal else (c, d, a, b)
                p = (va[0], ha[1])
                if min(ha[0], hb[0]) <= p[0] <= max(ha[0], hb[0]) and min(va[1], vb[1]) <= p[1] <= max(va[1], vb[1]):
                    shared_end = p in (ha, hb) and p in (va, vb)
                    assert shared_end or p in self.junctions, (self.name, "crossing", a, b, c, d)

    def svg(self):
        self.validate()
        ET.indent(self.root)
        return ET.tostring(self.root, encoding="unicode", xml_declaration=True) + "\n"


def context():
    f = Figure(1280, 580, "Ngữ cảnh hệ thống MiniBank")
    for y, title, detail in [
        (91, "Khách hàng", "Chuyển tiền · Thanh toán hóa đơn"),
        (371, "Nhân viên ngân hàng", "Nộp/rút tiền · Tra cứu giao dịch"),
    ]:
        f.card(24, y, 300, 118, title, detail, icon="person", fill=SURFACE, size=20, body=14)

    f.track(470, 24, 372, 532, "MiniBank")
    f.rect(470, 24, 372, 532, ICE, COBALT, 13)
    element(f.art, "path", d="M483 24H829Q842 24 842 37V139H470V37Q470 24 483 24Z", fill=COBALT)
    f.text(656, 94, "MiniBank", 35, WHITE, 700, "middle", width=320)
    for y, name, desc in [
        (211, "Tài khoản ngân hàng", "Quản lý tài khoản và người thụ hưởng"),
        (331, "Giao dịch", "Chuyển tiền và thanh toán hóa đơn"),
        (451, "Báo cáo", "Tra cứu giao dịch và tổng hợp số liệu"),
    ]:
        f.text(505, y, name, 21, NAVY, 700, width=305)
        f.text(505, y+26, desc, 16, width=305)
        if y < 451:
            f.line(((505, y+51), (807, y+51)), BORDER, width=1, layer=f.art)

    f.track(1028, 212, 228, 156, "Mock Provider")
    f.rect(1028, 212, 228, 156, SURFACE, MUTED, 9, "7 5")
    f.glyph("bill", 1048, 231, 28, AMBER)
    f.text(1048, 286, "Nhà cung cấp hóa đơn", 17, NAVY, 700, width=189)
    f.text(1048, 312, "EVN / WATER / VNPT", 15, width=189)
    f.text(1048, 337, "Mock Provider", 14, AMBER, 650, width=189)
    for y in (150, 430):
        f.route((324, y), (470, y))
        f.halo(397, y-14, 104, "HTTPS / REST", color=COBALT, size=13)
    f.route((842, 290), (1028, 290), color=AMBER, dash="6 5")
    f.halo(935, 274, 157, "Thanh toán hóa đơn", color=AMBER)
    return f


DOMAINS = ("Identity", "Account", "Transaction & Saga", "Payment", "Report")
DATABASES = ("identity_db", "account_db", "transaction_db", "payment_db", "report_db")


def containers():
    f = Figure(1440, 760, "Container MiniBank và luồng dữ liệu")
    f.enclosure(24, 24, 1392, 712, "MiniBank System (Docker Compose)", color=MUTED, icon="docker")
    f.card(78, 91, 365, 98, "Web SPA", "React 19 · Nginx · host :8080",
           icon="react", fill=WHITE, size=23, body=16)
    f.card(510, 91, 420, 98, "API Gateway", "NestJS :3000 · JWT · Rate Limit",
           "Circuit Breaker · API Composition", icon="nest", color=COBALT, fill=ICE, size=23)
    f.route((443, 140), (510, 140))
    f.halo(477, 124, 63, "REST", color=COBALT, size=13)
    centers = [164, 442, 720, 998, 1276]
    domain_y, domain_bottom, db_y = 290, 384, 457
    f.route((720, 189), (720, 237), (164, 237), head=False)
    f.route((720, 237), (1276, 237), head=False)
    f.halo(1004, 220, 145, "HTTP / REST", color=COBALT)
    capabilities = ["Xác thực và người dùng", "Tài khoản và sổ cái", "Điều phối giao dịch",
                    "Xử lý hóa đơn", "Tổng hợp và xuất báo cáo"]
    for i, (cx, title, db, capability) in enumerate(zip(centers, DOMAINS, DATABASES, capabilities), 1):
        f.card(cx-111, domain_y, 222, 94, title, f"NestJS :300{i}", capability, size=18, body=13)
        f.route((cx, 237), (cx, domain_y))
        if cx not in (164, 1276):
            f.dot(cx, 237)
        f.cylinder(cx-75, db_y, 150, 72, db, "PostgreSQL", size=15, body=13)
        f.route((cx, domain_bottom), (cx, db_y), color=MUTED)
    f.route((609, 337), (553, 337))
    f.route((831, 337), (887, 337))

    # The AMQP legs bypass the SQL cylinders outboard, then reach the broker below.
    f.card(541, 629, 358, 80, "RabbitMQ", ":5672 AMQP · :15672 Management",
           "minibank.events → report.events", color=EMERALD, fill=MINT, icon="rabbit")
    mq = {"color": EMERALD, "dash": "7 5"}
    f.route((347, 384), (347, 575), (590, 575), (590, 629), **mq)
    f.route((815, 384), (815, 629), **mq)
    f.route((899, 669), (1371, 669), (1371, 384), **mq)
    f.halo(474, 558, 174, "AMQP · account.*", color=EMERALD)
    f.halo(914, 580, 179, "AMQP · transaction.*", color=EMERALD)
    f.halo(1135, 652, 215, "AMQP · report.events", color=EMERALD)
    return f


def gateway():
    f = Figure(1200, 520, "Thành phần API Gateway")
    f.enclosure(24, 24, 1152, 472, "API Gateway · NestJS :3000")
    f.card(50, 88, 256, 77, "RequestIdMiddleware", "Gắn mã yêu cầu",
           icon="request", fill=WHITE, size=16, body=12.5)
    f.card(352, 88, 218, 77, "JwtAuthGuard", "Xác thực JWT",
           icon="shield", fill=ICE, color=COBALT, size=18, body=13)
    f.route((306, 126), (352, 126))
    f.route((570, 126), (860, 126), (860, 263))
    f.card(963, 105, 184, 68, "ThrottlerGuard", "POST /api/auth/login",
           color=AMBER, fill=GOLD, size=16, body=13)
    f.route((860, 126), (963, 126), color=AMBER)
    f.dot(860, 126)
    f.route((1055, 173), (1055, 263), color=AMBER)
    f.route((461, 165), (461, 213), (210, 213), (210, 263))
    f.route((461, 213), (571, 213), (571, 263))
    f.dot(461, 213)
    f.card(50, 263, 320, 101, "OpsController", "/api/ops/*", "CircuitBreakerService",
           fill=WHITE, color=AMBER, ruled=True)
    f.card(420, 263, 302, 101, "DashboardService", "/api/dashboard", "API Composition",
           fill=WHITE, color=COBALT, ruled=True)
    f.card(770, 263, 377, 101, "ProxyService + RouteTable",
           "Streaming HTTP tới 5 dịch vụ", "Chặn /internal/*",
           fill=WHITE, color=EMERALD, ruled=True)
    f.route((940, 364), (940, 440), (210, 440), (210, 364), color=AMBER)
    f.halo(571, 424, 240, "Kiểm tra trạng thái circuit breaker", color=AMBER)
    return f


def identity():
    f = Figure(1100, 460, "Thành phần Identity Service")
    f.enclosure(24, 24, 1052, 412, "Identity Service · :3001")
    f.card(49, 103, 225, 74, "AuthController", "login / refresh / logout", "change-password",
           color=COBALT, fill=ICE)
    f.card(49, 297, 225, 74, "UsersController", "Hồ sơ · Nhân viên tra cứu KH",
           color=COBALT, fill=ICE, body=14)
    f.card(345, 90, 269, 70, "AuthService", "Xác thực mật khẩu bằng bcrypt")
    f.card(345, 210, 269, 70, "PasswordChangeService", "bcrypt · Khóa đổi mật khẩu", size=17)
    f.card(345, 299, 269, 70, "UsersService", "Cập nhật và tra cứu người dùng")
    f.card(676, 90, 173, 70, "TokenService", "JWT · SHA-256 refresh", color=EMERALD,
           fill=MINT, body=13)
    f.card(676, 299, 173, 70, "UserRepository", "TypeORM · User", body=13, size=17)
    f.cylinder(909, 189, 141, 96, "identity_db", "users", "refresh_tokens", size=15)
    f.route((274, 140), (302, 140), (302, 125), (345, 125))
    f.route((302, 140), (302, 245), (345, 245))
    f.dot(302, 140)
    f.route((274, 334), (345, 334))
    f.route((614, 125), (676, 125))
    f.route((614, 245), (648, 245), (648, 143), (676, 143))
    f.route((614, 334), (676, 334), color=MUTED)
    # Authentication and token writes share the service's data source.
    f.route((849, 125), (979, 125), (979, 189), color=MUTED)
    f.route((849, 334), (979, 334), (979, 285), color=MUTED)
    f.route((614, 261), (909, 261), color=MUTED)
    return f


def account():
    f = Figure(1160, 500, "Thành phần Account Service")
    f.enclosure(24, 24, 1112, 452, "Account Service · :3002")
    start, step, width = 48, 217, 196
    for i, (entry, route, component, detail) in enumerate([
        ("AccountsController", "/accounts", "AccountsService", "Tài khoản · Bút toán"),
        ("BeneficiariesController", "/beneficiaries", "BeneficiariesService", "Người thụ hưởng"),
        ("TransfersController", "/internal/transfers", "TransfersService", "ORDER BY id · FOR UPDATE"),
        ("HoldsController", "/internal/holds", "HoldsService", "HOLD · CAPTURE · RELEASE"),
        ("CashController", "/accounts/deposits · withdrawals", "CashService", "DEPOSIT / WITHDRAWAL"),
    ]):
        x = start+i*step
        f.card(x, 92, width, 72, entry, route, fill=ICE, color=COBALT, size=14.5, body=11.2)
        f.card(x, 216, width, 75, component, detail, size=16, body=11.6)
        cx = x+width//2
        f.route((cx, 164), (cx, 216))
        f.route((cx, 291), (cx, 332), color=MUTED, head=False)
        if i not in (0, 4):
            f.dot(cx, 332, MUTED)
    f.route((146, 332), (1014, 332), color=MUTED, head=False)
    f.route((580, 332), (580, 387), color=MUTED)
    f.cylinder(482, 387, 196, 70, "account_db", "PostgreSQL")
    f.halo(440, 353, 135, "TypeORM / SQL", color=SLATE, size=13)
    f.card(704, 386, 176, 62, "RabbitMQ", "account.*", icon="rabbit",
           fill=MINT, color=EMERALD, size=16, body=12)
    f.card(920, 386, 192, 62, "EventPublisher", "Sự kiện nộp/rút tiền", color=EMERALD, size=16, body=13)
    f.route((1087, 291), (1087, 386), color=EMERALD)
    f.route((920, 417), (880, 417), color=EMERALD, dash="7 5")
    return f


def transaction():
    f = Figure(1200, 520, "Thành phần Transaction Service")
    f.enclosure(24, 24, 1152, 472, "Transaction Service · :3003")
    f.card(52, 82, 326, 66, "TransactionsController", "/transactions · transfers / bill-payments",
           color=COBALT, fill=ICE, size=17, body=13)
    f.card(801, 82, 347, 66, "OpsController", "/ops/sagas · /ops/recovery/run · /limits/today",
           color=COBALT, fill=ICE, size=17, body=12.5)
    f.card(52, 184, 326, 64, "IdempotencyService", "SHA-256 trên yêu cầu chuẩn hóa",
           size=17, body=14)
    f.card(801, 184, 347, 64, "RecoveryJob", "Quét mỗi 30 s · Ngưỡng 60 s · Chạy thủ công",
           color=AMBER, fill=GOLD, size=17, body=13)
    f.card(179, 299, 306, 64, "TransferService", "Điều phối chuyển tiền", size=17)
    f.card(687, 299, 306, 64, "BillPaymentSaga", "Điều phối thanh toán hóa đơn",
           color=COBALT, fill=ICE, size=17)
    f.route((215, 148), (215, 184))
    f.route((974, 148), (974, 184))
    f.route((215, 248), (215, 274), (974, 274), (974, 248), head=False)
    for x in (332, 840):
        f.route((x, 274), (x, 299))
        f.dot(x, 274)
        f.route((x, 363), (x, 393), color=MUTED, head=False)
    f.route((170, 393), (826, 393), color=MUTED, head=False)
    f.route((826, 393), (840, 393), color=MUTED, head=False)
    f.dot(332, 393, MUTED)
    f.dot(527, 393, MUTED)
    f.route((170, 393), (170, 427), color=MUTED)
    f.route((527, 393), (527, 417), color=MUTED)
    f.route((826, 393), (826, 417), color=MUTED)
    f.cylinder(57, 427, 226, 53, "transaction_db", size=16)
    f.card(390, 417, 274, 62, "AccountClient & PaymentClient", "HTTP / REST nội bộ", size=15, body=13)
    f.card(733, 417, 186, 62, "EventPublisher", "Sự kiện giao dịch", size=16, body=13, color=EMERALD)
    f.card(968, 417, 180, 62, "RabbitMQ", "transaction.*", icon="rabbit",
           size=16, body=13, color=EMERALD, fill=MINT)
    f.route((919, 448), (968, 448), color=EMERALD, dash="7 5")
    return f


def payment():
    f = Figure(1100, 460, "Thành phần Payment Service")
    f.enclosure(24, 24, 1052, 412, "Payment Service · :3004")
    f.card(50, 121, 260, 79, "PaymentsController", "Tra cứu · /saved-bills",
           fill=ICE, color=COBALT)
    f.card(50, 258, 260, 79, "PaymentsController · nội bộ", "/internal/payments",
           fill=ICE, color=COBALT, size=16)
    f.card(377, 190, 275, 87, "PaymentsService", "Idempotency theo transaction_id",
           size=20, body=14, ruled=True, color=COBALT)
    f.route((310, 160), (345, 160), (345, 213), (377, 213))
    f.route((310, 298), (345, 298), (345, 254), (377, 254))
    f.track(732, 83, 313, 197, "ProviderSimulator")
    f.rect(732, 83, 313, 197, SURFACE, BORDER, 8)
    f.text(750, 114, "ProviderSimulator", 18, NAVY, 700, width=274)
    f.text(750, 135, "Logic mô phỏng trong PaymentsService", 13, SLATE, width=274)
    for y, code, outcome, fill, ink in [
        (147, "PE0100123", "SUCCEEDED", MINT, EMERALD),
        (187, "FAIL001", "DECLINED", ROSE, CRIMSON),
        (227, "SLOW001", "Trễ 10 giây", GOLD, AMBER),
    ]:
        f.rect(750, y, 277, 34, fill, "none", 5)
        f.text(762, y+22, code, 14, NAVY, 600, mono=True, width=104)
        f.text(1015, y+22, outcome, 14, ink, 700, "end", width=125)
    f.route((652, 218), (692, 218), (692, 183), (732, 183), color=AMBER)
    f.cylinder(732, 321, 313, 94, "payment_db", "billers · bills · payments · saved_bills")
    f.route((514, 277), (514, 367), (732, 367), color=MUTED)
    return f


def report():
    f = Figure(1160, 500, "Thành phần Report Service")
    f.enclosure(24, 24, 1112, 452, "Report Service · :3005")
    f.card(51, 87, 290, 62, "RabbitMQ", "report.events", icon="rabbit",
           color=EMERALD, fill=MINT, size=17, body=14)
    f.card(51, 204, 290, 92, "ActivityRecorder", "Loại trùng theo event_id",
           "và (transaction_id, kind, status)", color=EMERALD, fill=MINT, ruled=True, body=14)
    f.card(393, 204, 269, 92, "SummaryJob", "STALE → FRESH · Mỗi 15 phút",
           icon="clock", color=AMBER, fill=GOLD, body=13)
    f.card(715, 87, 394, 94, "ReportController",
           "/monthly · /cashflow · /daily · /billers", "/transactions/export", fill=ICE, color=COBALT)
    f.card(715, 220, 189, 76, "ReportService", "Truy vấn và tổng hợp", size=16, body=13)
    f.card(925, 220, 184, 76, "ExportRenderer", "CSV UTF-8 · PDFKit", size=16, body=13)
    f.route((196, 149), (196, 204), color=EMERALD, dash="7 5")
    for x in (809, 1017):
        f.route((x, 181), (x, 220))
    f.route((196, 296), (196, 352), (809, 352), (809, 296), color=MUTED, head=False)
    f.route((527, 296), (527, 391), color=MUTED)
    f.dot(527, 352, MUTED)
    f.cylinder(401, 391, 252, 79, "report_db", "Hoạt động và tổng hợp theo ngày")
    return f


KEYS = {"PK": (GOLD, AMBER), "FK": (ICE, COBALT), "UQ": (MINT, EMERALD)}


def key(f, x, y, kind):
    fill, ink = KEYS[kind]
    f.rect(x, y, 29, 18, fill, "none", 4)
    f.text(x+14.5, y+13.4, kind, 12, ink, 700, "middle", True, width=24)


def entity(f, x, y, w, name, fields):
    row_h, header_h = 24, 32
    h = header_h + row_h*len(fields)
    f.track(x, y, w, h, name)
    f.rect(x, y, w, h, WHITE, "none", 0)
    f.rect(x, y, w, header_h, NAVY, "none", 0)
    f.text(x+11, y+21, name, 14, WHITE, 700, mono=True, width=w-22)
    for i, spec in enumerate(fields):
        badge, _, field = spec.partition(" ")
        if not field:
            field, badge = badge, ""
        top = y+header_h+i*row_h
        if not i % 2:
            f.rect(x, top, w, row_h, SURFACE, "none", 0)
        if badge:
            key(f, x+8, top+3, badge)
        left = x+(45 if badge else 11)
        f.text(left, top+17, field, 12.5 if field.startswith("(") else 14,
               NAVY, mono=True, width=x+w-left-9)
    f.rect(x, y, w, h, "none", MUTED, 0)


def relationship(f, *points, optional_parent=False):
    """Draw the FK relationship from the referenced table to the child."""
    f.route(*points, color=MUTED, head=False)
    x, y = points[0]
    dx, dy = direction(*points[:2])
    for offset in (8, 17):
        px, py = x+offset*dx, y+offset*dy
        if optional_parent and offset == 17:
            element(f.edges, "circle", cx=px, cy=py, r=3.7, fill=WHITE, stroke=MUTED, stroke_width=1.5)
        else:
            f.line(((px-5*dy, py+5*dx), (px+5*dy, py-5*dx)), MUTED, width=1.5)
    x, y = points[-1]
    dx, dy = direction(*points[-2:])
    f.line(((x-6*dy, y+6*dx), (x-11*dx, y-11*dy), (x+6*dy, y-6*dx)), MUTED, width=1.5)
    element(f.edges, "circle", cx=x-19*dx, cy=y-19*dy, r=3.7, fill=WHITE, stroke=MUTED, stroke_width=1.5)


def erd():
    f = Figure(1520, 960, "Lược đồ cơ sở dữ liệu theo dịch vụ")
    for x, y, w, h, db in [
        (24, 24, 425, 386, "identity_db"),
        (469, 24, 570, 386, "transaction_db"),
        (1059, 24, 437, 386, "report_db"),
        (24, 430, 756, 506, "account_db"),
        (804, 430, 692, 506, "payment_db"),
    ]:
        f.enclosure(x, y, w, h, db, icon="database")

    entity(f, 43, 94, 166, "users", ("PK id", "UQ email", "role", "status"))
    entity(f, 253, 94, 176, "refresh_tokens", ("PK id", "FK user_id", "UQ token_hash", "revoked_at"))
    relationship(f, (209, 162), (253, 162))
    for x, kind, label in [(49, "PK", "Khóa chính"), (180, "FK", "Khóa ngoại"), (313, "UQ", "Duy nhất")]:
        key(f, x, 266, kind)
        f.text(x+35, 280, label, 13, SLATE, width=90)
    f.text(49, 332, "Mỗi khung là một cơ sở dữ liệu PostgreSQL.", 14, SLATE, width=372)

    entity(f, 491, 94, 254, "transactions", (
        "PK id", "UQ (user_id, idempotency_key)", "kind", "status", "failure_reason",
        "amount", "from_account_id", "biller_code",
    ))
    entity(f, 790, 94, 226, "transaction_status_history", (
        "PK id", "FK transaction_id", "from_status", "to_status", "actor", "created_at",
    ))
    relationship(f, (745, 162), (790, 162))

    entity(f, 1080, 94, 171, "activity_records", (
        "PK id", "UQ event_id", "kind", "status", "amount", "user_id", "local_date",
    ))
    entity(f, 1294, 94, 181, "summary_days", ("PK local_date", "state"))
    entity(f, 1294, 229, 181, "daily_summaries", (
        "PK id", "FK local_date", "kind", "status", "tx_count", "total_amount",
    ))
    relationship(f, (1384, 174), (1384, 229))

    entity(f, 307, 607, 190, "accounts", (
        "PK id", "UQ account_number", "owner_id", "status", "balance", "available_balance",
    ))
    entity(f, 48, 486, 184, "holds", ("PK id", "FK account_id", "UQ transaction_id", "amount", "status"))
    entity(f, 48, 729, 184, "entries", (
        "PK id", "FK account_id", "type", "amount", "balance_after", "reference_id",
    ))
    entity(f, 554, 486, 200, "cash_operations", (
        "PK id", "FK account_id", "staff_id", "idempotency_key", "type", "amount",
    ))
    entity(f, 554, 729, 200, "beneficiaries", ("PK id", "FK account_id", "user_id", "account_number", "nickname"))
    relationship(f, (307, 653), (274, 653), (274, 554), (232, 554), optional_parent=True)
    relationship(f, (307, 735), (274, 735), (274, 797), (232, 797))
    relationship(f, (497, 653), (525, 653), (525, 554), (554, 554))
    relationship(f, (497, 735), (525, 735), (525, 797), (554, 797))

    entity(f, 829, 486, 265, "billers", ("PK code", "name", "category"))
    entity(f, 1182, 486, 289, "bills", ("PK id", "FK biller_code", "bill_code", "amount", "status"))
    entity(f, 829, 727, 265, "saved_bills", ("PK id", "FK biller_code", "user_id", "customer_code"))
    entity(f, 1182, 727, 289, "payments", ("PK id", "FK bill_id", "UQ transaction_id", "status", "provider_ref"))
    relationship(f, (1094, 554), (1182, 554))
    relationship(f, (961, 590), (961, 727))
    relationship(f, (1326, 638), (1326, 727), optional_parent=True)
    return f


def deployment():
    f = Figure(1440, 760, "Triển khai Docker Compose")
    f.enclosure(330, 24, 1086, 712, "Docker Host (compose network: default)", icon="docker")
    f.enclosure(789, 102, 599, 368, "Dịch vụ nội bộ · NestJS", color=MUTED, fill=WHITE, icon="nest")
    f.text(818, 446, "Điều kiện khởi động trong Compose: service_healthy", 14, EMERALD, width=530)
    f.card(24, 121, 210, 78, "Browser", "React SPA · API · MQ UI",
           icon="browser", body=12, fill=ICE, color=COBALT)
    left_x, left_w = 440, 256
    left_right = left_x + left_w
    f.card(left_x, 78, left_w, 72, "web", "Nginx :80 · React 19", "Healthcheck /", icon="nginx",
           color=EMERALD, body=14)
    f.glyph("react", 657, 103, 22)
    f.card(left_x, 195, left_w, 72, "api-gateway", "NestJS :3000", "Healthcheck /api/health",
           icon="nest", color=CRIMSON, body=14)
    f.card(left_x, 282, left_w, 67, "Thứ tự khởi động", "web chờ gateway · gateway chờ",
           "5 dịch vụ sẵn sàng", fill=MINT, color=EMERALD, body=13, size=15)
    f.route((234, 160), (244, 160), (244, 114), (left_x, 114))
    f.route((244, 160), (244, 231), (left_x, 231))
    f.route((244, 231), (244, 574), (left_x, 574), color=AMBER)
    f.dot(244, 160)
    f.dot(244, 231)
    for y, value, color in [
        (100, ":8080 → web:80", COBALT),
        (217, ":3000 → api-gateway:3000", COBALT),
        (560, ":15672 → rabbitmq:15672", AMBER),
    ]:
        f.halo(342, y, 172, value, color=color, size=12)

    f.route((left_right, 231), (720, 231), head=False)
    f.route((720, 176), (720, 396), head=False)
    for n, (name, deps) in enumerate(zip(
        ("identity-service", "account-service", "transaction-service", "payment-service", "report-service"),
        ("PostgreSQL", "PostgreSQL · RabbitMQ",
         "PostgreSQL · RabbitMQ · Account · Payment", "PostgreSQL", "PostgreSQL · RabbitMQ"),
    ), 1):
        y = 154+(n-1)*55
        f.track(817, y, 545, 44, name)
        f.rect(817, y, 545, 44, SURFACE, BORDER, 5)
        f.text(832, y+27, name, 15, NAVY, 700, width=155)
        f.text(997, y+27, f":300{n}", 14, COBALT, 600, mono=True, width=57)
        f.rect(1069, y+9, 279, 26, MINT, "none", 4)
        f.text(1080, y+26, deps, 12, EMERALD, 600, width=258)
        f.route((720, y+22), (817, y+22))
        if n not in (1, 5):
            f.dot(720, y+22)

    f.card(left_x, 525, left_w, 94, "rabbitmq", ":5672 AMQP nội bộ · :15672 UI",
           "rabbitmq-diagnostics", icon="rabbit", fill=GOLD, color=AMBER, size=18, body=12)
    f.card(974, 525, 388, 94, "postgres", "PostgreSQL 16 · :5432 nội bộ",
           "pg_isready · 5 cơ sở dữ liệu", icon="postgres", fill=ICE, color=COBALT, size=18, body=14)
    f.route((left_right, 546), (830, 546), (830, 470), color=EMERALD, dash="7 5", tail=True)
    f.halo(839, 516, 108, "AMQP :5672", color=EMERALD, centered=False)
    f.route((1168, 470), (1168, 525), color=MUTED)
    f.halo(1219, 501, 88, "SQL :5432", size=13)

    for x, w, name, detail, size in [
        (left_x, left_w, "definitions.json · rabbitmq.conf", "Mount chỉ đọc", 13),
        (974, 177, "pgdata", "Volume lưu dữ liệu", 15),
        (1185, 177, "init.sql", "Mount khởi tạo", 15),
    ]:
        port = x+w//2
        f.route((port, 619), (port, 657), color=MUTED, dash="3 4", head=False)
        f.card(x, 657, w, 52, name, detail, fill=WHITE, size=size, body=12)
    return f


FIGURES = {
    "01-c4-context.svg": context,
    "02-c4-container.svg": containers,
    "03a-c3-gateway.svg": gateway,
    "03b-c3-identity.svg": identity,
    "03c-c3-account.svg": account,
    "03d-c3-transaction.svg": transaction,
    "03e-c3-payment.svg": payment,
    "03f-c3-report.svg": report,
    "04-db-per-service-erd.svg": erd,
    "07-docker-deployment.svg": deployment,
}


def main():
    # Check the complete set before writing any files.
    svgs = {name: build().svg() for name, build in FIGURES.items()}
    for name, svg in svgs.items():
        (OUT / name).write_text(svg, encoding="utf-8", newline="\n")
        print(name)


if __name__ == "__main__":
    main()
