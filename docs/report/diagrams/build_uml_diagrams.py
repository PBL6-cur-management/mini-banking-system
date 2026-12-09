"""MiniBank SOA report - 6 UML 2.5 sequence diagrams + 1 dual state diagram (pure SVG, stdlib only).

Run:  python -X utf8 build_uml_diagrams.py
No titles / numbering / footers are drawn: Word captions own them. 24 px outer margin.
"""
from pathlib import Path
import xml.etree.ElementTree as ET

OUT = Path(__file__).resolve().parent
NS = "http://www.w3.org/2000/svg"
SANS = "'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif"
MONO = "'JetBrains Mono', Consolas, monospace"
NAVY, COBALT, EMERALD, AMBER, CRIMSON = "#0F2942", "#3048D9", "#1D6A49", "#865B12", "#AC342F"
SLATE, MUTED, WHITE = "#334155", "#64748B", "#FFFFFF"
BAR_FILL = "#DBEAFE"
TONES = {  # fill, stroke, text
    "info": ("#F8FAFC", MUTED, NAVY),
    "state": ("#EEF2FF", COBALT, NAVY),
    "warn": ("#FFFBEB", AMBER, NAVY),
    "err": ("#FEF2F2", CRIMSON, CRIMSON),
    "ok": ("#F0FDF4", EMERALD, NAVY),
}
WARNINGS = []


# --------------------------------------------------------------------------- helpers
def el(parent, tag, **a):
    return ET.SubElement(parent, tag, {k.replace("_", "-"): str(v) for k, v in a.items() if v is not None})


def tw(t, size, bold=False):
    w = 0.0
    for ch in t:
        if ch in " .,:;'|!il()[]{}":
            w += 0.32
        elif ch in "/-":
            w += 0.38
        elif ch in "mwMW":
            w += 0.85
        elif ch in "→…":
            w += 0.95
        elif ch.isupper() or ch in "_≥<>=+·&@#%":
            w += 0.66
        elif ch.isdigit():
            w += 0.57
        else:
            w += 0.54
    return w * size * (1.07 if bold else 1.0)


def text(g, x, y, s, size=14, weight=400, fill=NAVY, anchor="middle", mono=False):
    n = el(g, "text", x=round(x, 1), y=round(y, 1), font_family=MONO if mono else SANS, font_size=size,
           font_weight=weight, fill=fill, text_anchor=anchor)
    n.text = s
    return n


def rect(g, x, y, w, h, fill=WHITE, stroke="none", rx=0, sw=1.2, dash=None):
    return el(g, "rect", x=round(x, 1), y=round(y, 1), width=round(w, 1), height=round(h, 1), rx=rx, fill=fill,
              stroke=stroke, stroke_width=sw if stroke != "none" else None, stroke_dasharray=dash)


def pl(g, pts, color=NAVY, w=1.6, dash=None):
    el(g, "polyline", points=" ".join(f"{x:.1f},{y:.1f}" for x, y in pts), fill="none", stroke=color,
       stroke_width=w, stroke_dasharray=dash, stroke_linejoin="round", stroke_linecap="round")


def head(g, tip, frm, color, filled=True, size=10):
    dx, dy = tip[0] - frm[0], tip[1] - frm[1]
    L = (dx * dx + dy * dy) ** 0.5 or 1
    dx, dy = dx / L, dy / L
    a = (tip[0] - size * dx + size * 0.5 * dy, tip[1] - size * dy - size * 0.5 * dx)
    b = (tip[0] - size * dx - size * 0.5 * dy, tip[1] - size * dy + size * 0.5 * dx)
    if filled:
        el(g, "polygon", points=f"{tip[0]:.1f},{tip[1]:.1f} {a[0]:.1f},{a[1]:.1f} {b[0]:.1f},{b[1]:.1f}", fill=color,
           stroke=color, stroke_width=1, stroke_linejoin="round")
    else:
        pl(g, [a, tip, b], color, 1.6)


def canvas(w, h, desc):
    root = ET.Element("svg", xmlns=NS, width=str(w), height=str(h), viewBox=f"0 0 {w} {h}", role="img")
    el(root, "title").text = desc
    rect(root, 0, 0, w, h, WHITE)
    return root


def save(root, name):
    ET.indent(root)
    ET.ElementTree(root).write(OUT / name, encoding="utf-8", xml_declaration=True)
    print("wrote", name)


def overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


# --------------------------------------------------------------------------- sequence engine
class Seq:
    LH = 16

    def __init__(self, name, W, H, parts, desc, gaps=None, bw=196, pad=0):
        self.name, self.W, self.H, self.pad = name, W, H, pad
        self.parts = parts
        n = len(parts)
        gaps = gaps or [1] * (n - 1)
        self.bw = bw
        unit = (W - 48 - bw) / sum(gaps)
        self.xs = [24 + bw / 2]
        for gp in gaps:
            self.xs.append(self.xs[-1] + gp * unit)
        for a, b in zip(self.xs, self.xs[1:]):
            if b - a - bw < 16:
                WARNINGS.append(f"{name}: participant boxes gap {b - a - bw:.1f}px < 16")
        self.root = canvas(W, H, desc)
        self.bg = self.root[1]
        # strict back-to-front layer order
        self.gf = el(self.root, "g", id="fragment-frames")
        self.gl = el(self.root, "g", id="lifelines")
        self.ga = el(self.root, "g", id="activations")
        self.gh = el(self.root, "g", id="participants")
        self.gfl = el(self.root, "g", id="fragment-labels")
        self.gm = el(self.root, "g", id="messages")
        self.y = 76
        self.ext = 0
        self.cnt = [0] * n
        self.start = [0] * n
        self.bars = []
        self.stack = []
        self.rects = []   # (x1,y1,x2,y2,kind,label)
        self.segs = []    # (x1,x2,y,label)
        self.ay = self.y

    # -- activation bars
    def on(self, i, y):
        if self.cnt[i] == 0:
            self.start[i] = y
        self.cnt[i] += 1

    def off(self, i, y):
        self.cnt[i] -= 1
        if self.cnt[i] == 0:
            self.bars.append((i, self.start[i], y))

    # -- message
    def m(self, a, b, label, dashed=False, color=NAVY, async_=False, open=(), close=()):
        lines = label if isinstance(label, list) else [label]
        n = len(lines)
        self.y += self.LH * n + 19 + self.pad
        y = self.y
        self.ay = y
        for i in open:
            self.on(i, y - 6)
        sgn = 1 if b > a else -1
        sx = self.xs[a] + (6 * sgn if self.cnt[a] > 0 else 0)
        ex = self.xs[b] - (6 * sgn if self.cnt[b] > 0 else 0)
        if async_:
            color, dashed = AMBER, True
        dash = "7,5" if dashed else None
        pl(self.gm, [(sx, y), (ex, y)], color, 1.7, dash)
        head(self.gm, (ex, y), (sx, y), color, filled=not (dashed or async_))
        self.segs.append((min(sx, ex), max(sx, ex), y, lines[0]))
        # label with opaque halo (matches enclosing tinted fragment, else white)
        halo = WHITE
        for f in self.stack:
            if f["fill"]:
                halo = f["fill"]
        ws = [tw(l.lstrip("*"), 14, l.startswith("**")) for l in lines]
        wmax = max(ws) + 22
        cx = (sx + ex) / 2
        top = y - self.LH * n - 9
        rect(self.gm, cx - wmax / 2, top, wmax, self.LH * n + 5, halo, "none", 3)
        self.rects.append((cx - wmax / 2, top, cx + wmax / 2, top + self.LH * n + 5, "label", lines[0]))
        if cx - wmax / 2 < 24 or cx + wmax / 2 > self.W - 24:
            WARNINGS.append(f"{self.name}: label out of bounds {lines[0]!r}")
        for k, ln in enumerate(lines):
            bold = ln.startswith("**")
            text(self.gm, cx, y - 9 - self.LH * (n - 1 - k), ln.lstrip("*"), 14, 700 if bold else 500,
                 CRIMSON if color == CRIMSON else (AMBER if async_ else NAVY))
        for i in close:
            self.off(i, y + 6)
        return y

    # -- notes
    def _note_box(self, x, top, lines, tone, w=None):
        fill, stroke, tcol = TONES[tone]
        sz = 13
        w = w or max(tw(l.lstrip("*"), sz, l.startswith("**")) for l in lines) + 18
        h = 17 * len(lines) + 10
        pts = f"{x:.1f},{top:.1f} {x + w - 9:.1f},{top:.1f} {x + w:.1f},{top + 9:.1f} {x + w:.1f},{top + h:.1f} {x:.1f},{top + h:.1f}"
        el(self.gm, "polygon", points=pts, fill=fill, stroke=stroke, stroke_width=1.2, stroke_linejoin="round")
        pl(self.gm, [(x + w - 9, top), (x + w - 9, top + 9), (x + w, top + 9)], stroke, 1.0)
        for k, ln in enumerate(lines):
            text(self.gm, x + 9, top + 17 + 17 * k - 1, ln.lstrip("*"), sz, 700 if ln.startswith("**") else 500, tcol,
                 "start")
        self.rects.append((x, top, x + w, top + h, "note", lines[0]))
        self.ext = max(self.ext, top + h)
        if x < 24 or x + w > self.W - 24:
            WARNINGS.append(f"{self.name}: note out of bounds {lines[0]!r}")
        return h

    def note(self, i, lines, side="right", inline=False, tone="info"):
        sz = 13
        w = max(tw(l.lstrip("*"), sz, l.startswith("**")) for l in lines) + 18
        h = 17 * len(lines) + 10
        x = self.xs[i] + 18 if side == "right" else self.xs[i] - 18 - w
        # width sanity vs neighbouring lifeline
        j = i + 1 if side == "right" else i - 1
        if 0 <= j < len(self.xs) and abs(self.xs[j] - self.xs[i]) < w + 24:
            WARNINGS.append(f"{self.name}: note {lines[0]!r} ({w:.0f}px) crosses neighbour lifeline")
        top = (self.ay - h / 2) if inline else self.y + 10
        self._note_box(x, top, lines, tone, w)
        self.y = max(self.y, top + h - 10) if inline else top + h
        if not inline:
            self.ay = self.y

    def over(self, i, j, lines, tone="info"):
        sz = 13
        w = max(tw(l.lstrip("*"), sz, l.startswith("**")) for l in lines) + 18
        h = 17 * len(lines) + 10
        cx = (self.xs[i] + self.xs[j]) / 2
        top = self.y + 10
        self._note_box(cx - w / 2, top, lines, tone, w)
        self.y = top + h
        self.ay = self.y

    # -- combined fragments
    def begin(self, kind, guard, i0, i1, inset=0, fill=None, stroke=SLATE, tcolor=SLATE):
        n = len(self.xs)
        if i0 == 0:
            x1 = 24 + inset
        else:
            x1 = (self.xs[i0] - 62 if kind else self.xs[i0] - 32) + inset
        x2 = (self.W - 24 if i1 == n - 1 else self.xs[i1] + 32) - inset
        top = max(self.y + 22, self.ext + 16)
        self.stack.append(dict(kind=kind, x1=x1, x2=x2, top=top, fill=fill, stroke=stroke, tcolor=tcolor,
                               i0=i0, guards=[(top + 15, guard)], divs=[]))
        self.y = top + 20
        self.ay = self.y

    def divider(self, guard=None):
        f = self.stack[-1]
        yd = max(self.y + 14, self.ext + 10)
        f["divs"].append(yd)
        if guard:
            f["guards"].append((yd + 15, guard))
            self.y = yd + 18
        else:
            self.y = yd + 6
        self.ay = self.y

    def end(self):
        f = self.stack.pop()
        bottom = max(self.y + 20, self.ext + 14)
        x1, x2, top = f["x1"], f["x2"], f["top"]
        # frame (back layer)
        g = self.gf
        if f["fill"]:
            rect(g, x1, top, x2 - x1, bottom - top, f["fill"], f["stroke"], 6, 1.4)
        else:
            rect(g, x1, top, x2 - x1, bottom - top, "none", f["stroke"], 0, 1.4)
        for yd in f["divs"]:
            pl(g, [(x1, yd), (x2, yd)], f["stroke"], 1.2, "7,5")
        # pentagon tab + guards (front layer, opaque halos)
        g = self.gfl
        halo = f["fill"] or WHITE
        xmin = self.xs[f["i0"]] + 14
        if f["kind"]:
            tw_ = 46
            el(g, "polygon", points=f"{x1},{top} {x1 + tw_},{top} {x1 + tw_},{top + 12} {x1 + tw_ - 8},{top + 20} {x1},{top + 20}",
               fill="#F1F5F9", stroke=f["stroke"], stroke_width=1.4, stroke_linejoin="round")
            text(g, x1 + 21, top + 15, f["kind"], 13, 700, f["tcolor"])
            gx = max(x1 + tw_ + 8, xmin)
        else:
            gx = x1 + 14
        for k, (gy, gt) in enumerate(f["guards"]):
            if k == 0:
                xx = gx
            else:
                xx = xmin if f["kind"] else x1 + 10
            bold = f["kind"] is None and k == 0
            w = tw(gt, 14, bold) + 14
            rect(g, xx - 7, gy - 14, w, 20, halo, "none", 4)
            text(g, xx, gy, gt, 14, 700 if bold else 600, f["tcolor"], "start")
        self.y = bottom
        self.ay = self.y

    # -- finish
    def finish(self):
        for i, c in enumerate(self.cnt):
            if c:
                WARNINGS.append(f"{self.name}: unclosed activation on participant {i}")
        maxbar = max([b[2] for b in self.bars] + [self.y, self.ext])
        self.H = int(maxbar + 6 + 28)
        self.root.set("height", str(self.H))
        self.root.set("viewBox", f"0 0 {self.W} {self.H}")
        self.bg.set("height", str(self.H))
        bw = self.bw
        for x, p in zip(self.xs, self.parts):
            pl(self.gl, [(x, 72), (x, self.H - 24)], MUTED, 1.2, "5,5")
            rect(self.gh, x - bw / 2, 24, bw, 48, "#F8FAFC", SLATE, 4, 1.4)
            ls = p.split("\n")
            base = 24 + (29 if len(ls) == 1 else 22)
            for i, ln in enumerate(ls):
                text(self.gh, x, base + i * 17, ln, 15 if len(ls) == 1 else 14, 700)
        for i, y1, y2 in self.bars:
            rect(self.ga, self.xs[i] - 6, y1, 12, y2 - y1, BAR_FILL, COBALT, 0, 1.2)
        # QA overlaps
        barrects = [(self.xs[i] - 6, y1, self.xs[i] + 6, y2, "bar", str(i)) for i, y1, y2 in self.bars]
        items = self.rects + barrects
        for a in range(len(items)):
            for b in range(a + 1, len(items)):
                A, B = items[a], items[b]
                if A[4] == B[4] == "bar":
                    continue
                if overlap(A[:4], B[:4]):
                    WARNINGS.append(f"{self.name}: overlap {A[4]}:{A[5]!r} vs {B[4]}:{B[5]!r}")
        for x1, x2, y, lb in self.segs:
            for r in self.rects:
                if r[4] == "note" and r[1] < y < r[3] and x1 < r[2] and r[0] < x2:
                    WARNINGS.append(f"{self.name}: arrow {lb!r} crosses note {r[5]!r}")
        save(self.root, self.name)
        print(f"   {self.name}: height {self.H}")


# --------------------------------------------------------------------------- diagram 1
def d1():
    s = Seq("05a-seq-transfer.svg", 1340, 680,
            ["Web SPA", "API Gateway", "Transaction Service", "Account Service", "RabbitMQ / Report"],
            "Chuyển tiền nội bộ với Lock Ordering", pad=22)
    s.m(0, 1, ["POST /api/transactions/transfers", "JWT + Idempotency-Key"], open=(0, 1))
    s.note(1, ["Xác thực JWT, gắn X-User-*", "& X-Request-Id"], inline=True)
    s.m(1, 2, ["Forward request", "+ X-User-*, X-Request-Id"], open=(2,))
    s.note(2, ["SHA-256 → request_hash", "INSERT transactions", "(status = PENDING)"], inline=True, tone="state")
    s.m(2, 3, "POST /internal/transfers", open=(3,))
    s.note(3, ["BEGIN", "SELECT … FOR UPDATE", "**ORDER BY id ASC (Lock Order)", "Debit nguồn · Credit đích",
               "INSERT 2 entries (DEBIT, CREDIT)", "COMMIT"], inline=True, tone="warn")
    s.m(3, 2, "200 OK", dashed=True, close=(3,))
    s.note(2, ["PENDING → COMPLETED"], side="left", inline=True, tone="ok")
    s.m(2, 4, "publish transaction.completed", async_=True)
    s.m(2, 1, "201 Created", dashed=True, close=(2,))
    s.m(1, 0, ["201 Created", "(transactionId · COMPLETED)"], dashed=True, close=(1, 0))
    s.finish()


# --------------------------------------------------------------------------- diagram 2
P6 = ["Web SPA", "API Gateway", "Transaction (Saga)", "Account Service", "Payment Service", "RabbitMQ / Report"]
G6 = [1.7, 1.2, 1.4, 1.2, 1.0]


def saga_head(s, code, amount):
    s.m(0, 1, ["POST /api/transactions/bill-payments", f"{code} · {amount} · Idempotency-Key"], open=(0, 1))
    s.note(1, ["Xác thực JWT,", "gắn X-User-*"], inline=True)
    s.m(1, 2, ["Forward request", "+ X-User-*"], open=(2,))
    s.note(2, ["INSERT transactions", "(status = PENDING)"], inline=True, tone="state")


def reserve(s):
    s.m(2, 3, ["**Bước 1 · Reserve", "POST /internal/holds"], open=(3,))
    s.note(3, ["Lock row · check", "available_balance", "INSERT holds (ACTIVE)"], inline=True, tone="warn")
    s.m(3, 2, "201 holdId (ACTIVE)", dashed=True, close=(3,))
    s.note(2, ["PENDING →", "FUNDS_HELD"], side="left", inline=True, tone="ok")


def d2():
    s = Seq("05b-seq-saga-success.svg", 1460, 760, P6, "Thanh toán hóa đơn thành công theo Saga", G6, bw=156, pad=3)
    saga_head(s, "PE0100123", "450.000đ")
    reserve(s)
    s.m(2, 4, ["**Bước 2 · Charge", "POST /internal/payments", "{ transactionId }"], open=(4,))
    s.note(4, ["Bill → PAID", "INSERT payments", "(SUCCEEDED)"], inline=True, tone="warn")
    s.m(4, 2, "200 OK (SUCCEEDED)", dashed=True, close=(4,))
    s.note(2, ["FUNDS_HELD →", "PAYMENT_CONFIRMED"], side="left", inline=True, tone="ok")
    s.m(2, 3, ["**Bước 3 · Capture", "POST /internal/holds/:id/capture"], open=(3,))
    s.note(3, ["balance −= 450.000đ", "holds → CAPTURED", "INSERT entries (DEBIT)"], inline=True, tone="warn")
    s.m(3, 2, "200 OK (CAPTURED)", dashed=True, close=(3,))
    s.note(2, ["PAYMENT_CONFIRMED →", "COMPLETED"], side="left", inline=True, tone="ok")
    s.m(2, 5, ["publish transaction.completed", "minibank.events → report.events"], async_=True)
    s.m(2, 1, "201 Created", dashed=True, close=(2,))
    s.m(1, 0, ["201 Created", "(status = COMPLETED)"], dashed=True, close=(1, 0))
    s.finish()


# --------------------------------------------------------------------------- diagram 3
def d3():
    s = Seq("05c-seq-saga-rollback.svg", 1460, 740, P6, "Rollback bằng compensation khi Payment thất bại", G6, bw=156, pad=3)
    saga_head(s, "FAIL001", "300.000đ")
    reserve(s)
    s.m(2, 4, ["**Bước 2 · Charge", "POST /internal/payments", "{ transactionId }"], open=(4,))
    s.m(4, 2, ["**DECLINED", "(PAYMENT_DECLINED)"], dashed=True, color=CRIMSON, close=(4,))
    s.begin("alt", "[Payment DECLINED — Compensation]", 0, 5)
    s.m(2, 3, ["**Bù trừ · Release", "POST /internal/holds/:id/release"], open=(3,))
    s.note(2, ["FUNDS_HELD →", "COMPENSATING"], side="left", inline=True, tone="err")
    s.note(3, ["Hoàn lại", "available_balance", "holds → RELEASED"], inline=True, tone="warn")
    s.m(3, 2, "200 OK (RELEASED)", dashed=True, close=(3,))
    s.y += 16
    s.note(2, ["COMPENSATING →", "FAILED"], side="left", inline=True, tone="err")
    s.m(2, 5, ["publish transaction.failed", "failure_reason = PAYMENT_DECLINED"], async_=True)
    s.m(2, 1, ["201 Created", "(status = FAILED)"], dashed=True, close=(2,))
    s.m(1, 0, ["201 Created · FAILED", "available_balance hoàn nguyên 100%"], dashed=True, close=(1, 0))
    s.end()
    s.finish()


# --------------------------------------------------------------------------- diagram 4
def d4():
    s = Seq("05d-seq-timeout-recovery.svg", 1460, 780,
            ["Web SPA", "Transaction (Saga)", "RecoveryJob", "Account Service", "Payment Service", "RabbitMQ / Report"],
            "Timeout SLOW001 và phục hồi bằng RecoveryJob", [1.7, 1.2, 1.35, 1.05, 0.95], bw=156, pad=-8)
    s.m(0, 1, ["POST /api/transactions/bill-payments", "SLOW001 · 250.000đ"], open=(0, 1))
    s.note(1, ["INSERT (PENDING)"], inline=True, tone="state")
    s.m(1, 3, ["**Bước 1 · Reserve", "POST /internal/holds"], open=(3,))
    s.note(3, ["holds → ACTIVE"], inline=True, tone="warn")
    s.m(3, 1, "201 holdId (ACTIVE)", dashed=True, close=(3,))
    s.note(1, ["PENDING →", "FUNDS_HELD"], side="left", inline=True, tone="ok")
    s.m(1, 4, ["**Bước 2 · Charge", "POST /internal/payments"], open=(4,))
    s.note(4, ["Payment xử lý 10 s", "(SLOW001)"], inline=True, tone="warn")
    s.note(1, ["HTTP timeout 5 s"], side="left", tone="err")
    s.off(4, s.y + 6)
    s.m(1, 0, ["202 Accepted", "(FUNDS_HELD)"], dashed=True, close=(1, 0))
    s.note(1, ["Timeout 5 s (HTTP) — tiền đã", "được giữ, không trừ hai lần"], inline=True, tone="ok")
    s.begin("loop", "[RecoveryJob mỗi 30 s (mắc kẹt ≥ 60 s) hoặc POST /ops/recovery/run]", 1, 5)
    s.over(2, 4, ["Truy vấn giao dịch chưa hoàn tất:", "FUNDS_HELD · PAYMENT_CONFIRMED · COMPENSATING"])
    s.m(2, 4, ["POST /internal/payments/:id/resolve", "X-Request-Id: recovery-<id>"], open=(2, 4))
    s.m(4, 2, ["200 { status }", "SUCCEEDED | DECLINED | CANCELLED"], dashed=True, close=(4,))
    s.begin("alt", "[SUCCEEDED]", 1, 5, inset=8)
    s.m(2, 3, "POST /internal/holds/:id/capture", open=(3,))
    s.note(3, ["holds → CAPTURED", "INSERT entries (DEBIT)"], inline=True, tone="warn")
    s.m(3, 2, "200 OK", dashed=True, close=(3,))
    s.note(2, ["PAYMENT_CONFIRMED →", "COMPLETED"], side="left", inline=True, tone="ok")
    s.m(2, 5, "publish transaction.completed", async_=True)
    s.divider("[DECLINED | CANCELLED]")
    s.m(2, 3, "POST /internal/holds/:id/release", open=(3,))
    s.note(3, ["holds → RELEASED"], inline=True, tone="warn")
    s.m(3, 2, "200 OK", dashed=True, close=(3,))
    s.note(2, ["COMPENSATING → FAILED", "(TIMEOUT_CANCELLED)"], side="left", inline=True, tone="err")
    s.m(2, 5, "publish transaction.failed", async_=True, close=(2,))
    s.end()
    s.end()
    s.finish()


# --------------------------------------------------------------------------- diagram 5
def d5():
    s = Seq("05e-seq-api-composition.svg", 1340, 680,
            ["Web SPA", "API Gateway\n(DashboardService)", "Account Service", "Transaction Service", "Report Service"],
            "API Composition GET /api/dashboard và graceful degradation", [1, 1, 1, 1], bw=180)
    s.m(0, 1, ["GET /api/dashboard", "Authorization: Bearer JWT"], open=(0, 1))
    s.note(1, ["Xác thực JWT", "gắn X-User-*"], inline=True)
    s.begin("par", "[Promise.allSettled · AbortSignal.timeout]", 1, 4)
    s.m(1, 2, "GET /accounts", open=(2,))
    s.m(2, 1, "200 OK · accounts (bắt buộc)", dashed=True, close=(2,))
    s.divider()
    s.m(1, 3, "GET /transactions?pageSize=5", open=(3,))
    s.m(3, 1, "200 OK · recent items", dashed=True, close=(3,))
    s.divider()
    s.m(1, 4, "GET /reports/monthly", open=(4,))
    s.begin("alt", "[Report UP]", 1, 4, inset=8)
    s.m(4, 1, "200 OK · monthly summary", dashed=True)
    s.divider("[Report DOWN / timeout]")
    s.note(1, ["monthSummary: null", "degraded: ['report']"], tone="err")
    s.end()
    s.off(4, s.y - 8)
    s.end()
    s.note(1, ["Merge: accounts +", "transactions + report"], tone="ok")
    s.m(1, 0, ["200 OK · composite JSON", "(Graceful Degradation)"], dashed=True, close=(1, 0))
    s.finish()


# --------------------------------------------------------------------------- diagram 6
def d6():
    s = Seq("05f-seq-report-isolation.svg", 1340, 680,
            ["Khách hàng / Web", "Transaction & Account", "RabbitMQ\n(report.events)", "Report Service", "report_db"],
            "Cô lập lỗi và nhận bù sự kiện khi Report Service dừng", [1, 1, 1, 1.25], pad=-2)
    s.begin(None, "Phase 1 — Report Service STOPPED", 0, 4, fill="#FFF8E6", stroke=AMBER, tcolor=AMBER)
    s.over(3, 3, ["STOPPED"], tone="err")
    s.m(0, 1, ["Chuyển tiền · Nạp tiền ·", "Thanh toán hóa đơn"], open=(0, 1))
    s.note(1, ["COMMIT thành công"], inline=True, tone="ok")
    s.m(1, 0, "201 Created", dashed=True, close=(0,))
    s.m(1, 2, ["publish persistent events", "→ minibank.events"], async_=True, close=(1,))
    s.note(2, ["durable queue report.events", "messages_ready > 0"], inline=True, tone="warn")
    s.end()
    s.begin(None, "Phase 2 — Report Service RESTARTED", 0, 4, fill="#F0FDF4", stroke=EMERALD, tcolor=EMERALD)
    s.m(3, 2, ["ActivityRecorder reconnect", "& consume report.events"], open=(3, 2))
    s.m(2, 3, ["deliver queued events", "(đúng thứ tự)"], async_=True)
    s.m(3, 4, ["INSERT INTO activity_records", "ON CONFLICT (event_id)", "DO NOTHING"], open=(4,))
    s.m(3, 4, ["UPDATE summary_days", "SET state = 'STALE'"], close=(4,))
    s.m(3, 2, "ACK", async_=True, close=(2,))
    s.note(2, ["queue drains:", "messages_ready = 0"], side="left", inline=True, tone="ok")
    s.m(3, 4, ["SummaryJob recompute", "summary_days.state = 'FRESH'"], open=(4,), close=(4, 3))
    s.over(1, 3, ["Eventual consistency 100%"], tone="ok")
    s.end()
    s.finish()


# --------------------------------------------------------------------------- diagram 7 (state)
def state_pill(g, cx, cy, w, name, fill, stroke, h=44):
    rect(g, cx - w / 2, cy - h / 2, w, h, fill, stroke, 14, 1.6)
    text(g, cx, cy + 5, name, 15, 700, NAVY, mono=False)


def initial(g, x, y):
    el(g, "circle", cx=x, cy=y, r=9, fill="#000000")


def final(g, x, y):
    el(g, "circle", cx=x, cy=y, r=12, fill=WHITE, stroke="#000000", stroke_width=1.8)
    el(g, "circle", cx=x, cy=y, r=7, fill="#000000")


def trans(g, pts, color=SLATE, label=None, lx=None, ly=None, anchor="middle"):
    pl(g, pts, color, 1.7)
    head(g, pts[-1], pts[-2], color)
    if label:
        lines = label if isinstance(label, list) else [label]
        w = max(tw(l, 13, False) for l in lines) + 10
        n = len(lines)
        x0 = lx - w / 2 if anchor == "middle" else (lx - 5 if anchor == "start" else lx - w + 5)
        rect(g, x0, ly - 13, w, 17 * n + 1, WHITE, "none", 3)
        for k, ln in enumerate(lines):
            text(g, lx, ly + 17 * k, ln, 13, 600, color if color != SLATE else SLATE, anchor)


def d7():
    W, H = 1470, 660
    g = canvas(W, H, "Vòng đời giao dịch Saga và tài khoản")
    # panels
    rect(g, 24, 24, 890, 612, WHITE, "#CBD5E1", 10, 1.2)
    rect(g, 926, 24, 520, 612, WHITE, "#CBD5E1", 10, 1.2)
    pl(g, [(920, 24), (920, 636)], "#E2E8F0", 1.2)
    text(g, 48, 56, "Vòng đời Giao dịch Saga (txn_status)", 16, 700, NAVY, "start")
    text(g, 950, 56, "Vòng đời Tài khoản (account_status)", 16, 700, NAVY, "start")

    AMB_F, GRN_F, RED_F, BLU_F, SLT_F = "#FFFBEB", "#F0FDF4", "#FEF2F2", "#EFF6FF", "#F1F5F9"
    # --- left panel
    y1, y2, y3 = 190, 390, 540
    initial(g, 52, y1)
    state_pill(g, 150, y1, 120, "PENDING", AMB_F, AMBER)
    state_pill(g, 390, y1, 150, "FUNDS_HELD", AMB_F, AMBER)
    state_pill(g, 680, y1, 200, "PAYMENT_CONFIRMED", BLU_F, COBALT)
    state_pill(g, 390, y2, 150, "COMPENSATING", "#FFF7ED", AMBER)
    state_pill(g, 820, y2, 130, "COMPLETED", GRN_F, EMERALD)
    state_pill(g, 390, y3, 130, "FAILED", RED_F, CRIMSON)
    final(g, 820, y3)
    trans(g, [(61, y1), (90, y1)], SLATE)
    trans(g, [(210, y1), (315, y1)], SLATE, ["[BILL_PAYMENT:", "Hold OK]"], 262, y1 - 47)
    trans(g, [(465, y1), (580, y1)], COBALT, ["[Payment", "SUCCEEDED]"], 522, y1 - 47)
    trans(g, [(390, y1 + 22), (390, y2 - 22)], AMBER, ["[Payment DECLINED", "/ Timeout]"], 400, 280, "start")
    trans(g, [(680, y1 + 22), (680, y2), (755, y2)], EMERALD, "[Capture Hold OK]", 670, 300, "end")
    trans(g, [(390, y2 + 22), (390, y3 - 22)], CRIMSON, "[Release Hold OK]", 400, 470, "start")
    # PENDING -> COMPLETED along the top
    trans(g, [(150, y1 - 22), (150, 95), (820, 95), (820, y2 - 22)], EMERALD, "[TRANSFER OK]", 460, 86)
    # PENDING -> FAILED along the left/bottom
    trans(g, [(150, y1 + 22), (150, y3), (325, y3)], CRIMSON, "[Hold/Transfer lỗi]", 160, 330, "start")
    trans(g, [(820, y2 + 22), (820, y3 - 12)], EMERALD)
    trans(g, [(455, y3), (808, y3)], CRIMSON)

    # --- right panel
    initial(g, 1090, 190)
    state_pill(g, 1090, 300, 130, "ACTIVE", GRN_F, EMERALD)
    state_pill(g, 1360, 300, 130, "FROZEN", BLU_F, COBALT)
    state_pill(g, 1090, 480, 130, "CLOSED", SLT_F, MUTED)
    final(g, 1090, 590)
    trans(g, [(1090, 199), (1090, 278)], SLATE, "[Mở tài khoản]", 1102, 238, "start")
    trans(g, [(1155, 290), (1295, 290)], COBALT, "[Khóa — Staff]", 1225, 270)
    trans(g, [(1295, 312), (1155, 312)], COBALT, "[Mở khóa — Staff]", 1225, 342)
    trans(g, [(1090, 322), (1090, 458)], SLATE, ["[balance = 0 &", "không còn Hold ACTIVE]"], 1102, 385, "start")
    trans(g, [(1090, 502), (1090, 578)], SLATE)
    save(g, "06-state-saga-account.svg")


if __name__ == "__main__":
    for fn in (d1, d2, d3, d4, d5, d6, d7):
        fn()
    print()
    if WARNINGS:
        print("QA WARNINGS:")
        for w in WARNINGS:
            print("  -", w)
    else:
        print("QA: no overlap / bounds warnings")











