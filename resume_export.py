"""Resume export to .docx (Office Open XML) and .pdf, using only the Python standard library.

Both formats are drawn from the same resume model and the same layout numbers, and the fonts are
metric-compatible pairs (Times New Roman / Times, Arial / Helvetica), so the Word file and the PDF break
lines in the same places. fit() picks the largest font size, down to 10 pt (the Rice CCD guide's minimum
for body text), that keeps the document on one page.

A cover letter uses the same writers with {"kind": "letter", "header", "date", "recipient": [str], "re",
"salutation", "paragraphs": [str], "closing", "signature"} and the resume's header, so both match.

Resume model (also used by the page):
{ "font": "serif" | "sans", "size": 10.5,
  "header": {"name": str, "contact": str},
  "sections": [ {"kind": "summary", "title": str, "text": str}
              | {"kind": "skills", "title": str, "lines": [{"label": str, "value": str}]}
              | {"kind": "entries", "title": str, "entries": [{"title", "loc", "date", "subtitle", "subdate", "lines": [str], "bullets": [{"text"}], "hidden"}]}
              | {"kind": "list", "title": str, "items": [str]} ] }
Sections or entries with "hidden": true are left out.
Layout (US one-page standard): centered bold name and contact line; plain uppercase section headings over a rule;
each entry is "Organization (bold) ........ Location (italic)" then "Title or degree (italic) ........ Dates (italic)";
when an entry has no location, its date sits on the first line. Detail lines and skills are bullets.
Optional "bold": [str] lists the posting keywords to set in bold wherever they appear in bullets and the summary
(whole words, any case); "boldKeywords": false turns that off.
"""
import io
import re
import zipfile
from xml.sax.saxutils import escape as xesc

from fontmetrics import WIDTHS

PAGE_W, PAGE_H = 612.0, 792.0  # US Letter in points
FONTS = {"serif": ("Times-Roman", "Times-Bold", "Times-Italic", "Times New Roman"),
         "sans": ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Arial")}
SUBS = {"‐": "-", "‑": "-", "−": "-", " ": " ", "→": "->", "←": "<-", "≤": "<=", "≥": ">=", "×": "x", "≈": "~"}


def subs(s):
    s = str(s or "")
    for a, b in SUBS.items():
        s = s.replace(a, b)
    return s


def clean(s):
    return re.sub(r"\s+", " ", subs(s)).strip()


def enc(s):
    return subs(s).encode("cp1252", "replace")


def unsupported_chars(model):
    """Characters the PDF's standard fonts (Windows-1252) cannot show. The PDF export refuses rather than print '?'."""
    bad = []
    for b in blocks(model):
        for part in b[1:]:
            for ch in subs(part if isinstance(part, str) else ""):
                try:
                    ch.encode("cp1252")
                except UnicodeEncodeError:
                    if ch not in bad:
                        bad.append(ch)
    return bad


def width(s, font, size):
    w = WIDTHS[font]
    return sum(w[b] for b in enc(s)) * size / 1000.0


# ---------------------------------------------------------------- layout
class Spec:
    def __init__(self, model, size=None, tight=1.0):
        self.font = model.get("font") if model.get("font") in FONTS else "serif"
        self.reg, self.bold, self.ital, self.word = FONTS[self.font]
        self.letter = model.get("kind") == "letter"
        self.size = float(size or model.get("size") or (11 if self.letter else 10.5))
        s = self.size
        self.lead = s * 1.17
        self.name_size = round(s * 1.75, 1)
        self.head_size = s + 1.5
        self.margin_x = float(model.get("marginX") or (0.75 if self.letter else 0.6)) * 72
        self.margin_y = float(model.get("marginY") or (0.75 if self.letter else 0.5)) * 72
        self.gap_section = s * 0.62 * tight
        self.gap_rule = s * 0.22 * tight
        self.gap_entry = s * 0.5 * tight
        self.bullet_indent = 22.0
        self.bullet_x = 9.0  # the bullet glyph sits indented, the text hangs after it
        self.text_w = PAGE_W - 2 * self.margin_x
        self.marks = []  # (page, top, bottom, target, x, width): where each block sits, so a click on the preview opens its field


BOLD_PER_LINE = 2  # more than two bold terms in one bullet reads as keyword stuffing and stops guiding the eye

# The key number of a bullet, bolded like a strong one-page resume does ("**10+ Python-based ETL pipelines**",
# "**from 78% to 80%**", "**2nd place out of 110 clubs**") so a recruiter skimming for seconds sees the evidence first.
# One per bullet: a "from X to Y" change first, else a percentage, else a "10+" / "$" figure, else the largest count
# with the words it counts (a team size ranks last: it is context, not output). Numbers in parentheses and bare years stay plain.
# Mirrors core.js metricSpan; tests/test_resume_layout.py keeps them identical.
METRIC_STOP = {"and", "or", "with", "for", "to", "in", "of", "on", "at", "by", "from", "using", "across", "into", "that", "which", "the", "a",
               "an", "per", "each", "than", "while", "within", "over", "under", "via", "as", "is", "are", "was", "were", "out", "including", "such", "every", "all", "about", "around", "between", "through", "after", "before", "when", "so", "because", "since", "until"}
_FROM_TO = re.compile(r"\bfrom\s+[~≈]?\$?\d[\d,]*(?:\.\d+)?[%+]?\s+to\s+[~≈]?\$?\d[\d,]*(?:\.\d+)?[%+]?", re.I)
_METRIC_NUM = re.compile(r"(?<![A-Za-z0-9.,])(\$?\d[\d,]*(?:\.\d+)?(?:[–-]\d[\d,]*(?:\.\d+)?)?)([+%])?((?:-[A-Za-z]+)?)((?:\s+[A-Za-z][A-Za-z-]*){0,4})")


def _in_parens(text, i):
    return text.count("(", 0, i) > text.count(")", 0, i)


def metric_span(text):
    """(start, end) of the bullet's key number phrase, or None."""
    if not text:
        return None
    for m in _FROM_TO.finditer(text):
        if not _in_parens(text, m.start()):
            return (m.start(), m.end())
    best = None
    for m in _METRIC_NUM.finditer(text):
        if _in_parens(text, m.start()):
            continue
        num, suf, hy, rest = m.group(1), m.group(2) or "", m.group(3), m.group(4)
        if re.fullmatch(r"(19|20)\d\d(?:[–-](19|20)\d\d)?", num) and not suf:
            continue
        words = []
        for w in rest.split():
            if w.lower() in METRIC_STOP:
                break
            words.append(w)
        if not suf and not hy and not words and not num.startswith("$"):
            continue
        end = m.start() + len(num) + len(suf) + len(hy)
        for w in words:
            end = text.index(w, end) + len(w)
        val = float(re.match(r"\d[\d,]*(?:\.\d+)?", num.lstrip("$")).group().replace(",", ""))
        team = re.fullmatch(r"-(person|people|member)s?", hy, re.I) or (words and re.fullmatch(r"(person|people|members?)", words[0], re.I))
        rank = (0 if team else 3 if suf == "%" else 2 if suf == "+" or num.startswith("$") else 1, val)  # a team size is context, not output
        if best is None or rank > best[0]:
            best = (rank, m.start(), end)
    return (best[1], best[2]) if best else None


def bold_segments(text, terms, limit=BOLD_PER_LINE, metric=False):
    """Split text into [(segment, is_bold)]. terms come in priority order (most important first): the first `limit`
    terms that occur in the text are bolded at their first occurrence (whole words, any case). metric: also bold the
    bullet's key number phrase (it does not count against the keyword limit)."""
    seen, order = set(), []
    for t in terms or []:
        t = clean(t)
        if len(t) >= 2 and t.lower() not in seen:
            seen.add(t.lower())
            order.append(t)
    ms = metric_span(text) if metric else None
    if not text or (not order and not ms):
        return [(text, False)]
    spans = [ms] if ms else []
    for t in order:
        if len(spans) - (1 if ms else 0) >= limit:
            break
        m = re.search(r"(?<![A-Za-z0-9])" + re.escape(t) + r"(?![A-Za-z0-9+#])", text, re.I)
        if m and not any(m.start() < e and s0 < m.end() for s0, e in spans):
            spans.append((m.start(), m.end()))
    out, i = [], 0
    for s0, e in sorted(spans):
        if s0 > i:
            out.append((text[i:s0], False))
        out.append((text[s0:e], True))
        i = e
    if i < len(text):
        out.append((text[i:], False))
    return out or [(text, False)]


def blocks(model, targets=None):
    """Flatten the model into drawable blocks (shared by both writers). Bullets and the summary carry a third item:
    their text split into (segment, is_bold) pieces for the keywords to show in bold.
    targets, when a list is given, receives one entry per block: what the block edits in the resume editor, as
    "bul:<bullet id>" or "rs:<field path>", or a (left, right) pair for a line with text on both sides; None for
    gaps, rules and letters. The preview uses it so a click on the page opens the field."""
    out = []
    tg = targets if targets is not None else []

    def add(block, target=None):
        out.append(block)
        tg.append(target)
    terms = model.get("bold") if model.get("boldKeywords", True) is not False and isinstance(model.get("bold"), list) else []
    terms = [str(t) for t in terms if isinstance(t, str)][:80]
    metric = model.get("boldMetrics", True) is not False
    h = model.get("header") or {}
    letter = model.get("kind") == "letter"  # a letter's page links nowhere: its editor has its own fields
    if h.get("name"):
        add(("name", clean(h["name"])), None if letter else "rs:header.name")
    if h.get("contact"):
        add(("contact", clean(h["contact"])), None if letter else "rs:header.contact")
    if model.get("kind") == "letter":
        out.append(("rule",))
        seq = [model.get("date")], model.get("recipient") or [], [model.get("re")], [model.get("salutation")]
        for group in seq:
            lines_ = [clean(x) for x in group if clean(x)]
            if lines_:
                out.append(("gap", 1.0))
                out += [("line", x) for x in lines_]
        for para in model.get("paragraphs") or []:
            if clean(para):
                out.append(("gap", 0.75))
                out.append(("text", clean(para)))
        if clean(model.get("closing")):
            out += [("gap", 1.0), ("line", clean(model["closing"]))]
        if clean(model.get("signature")):
            out += [("gap", 2.2), ("line", clean(model["signature"]))]
        tg.extend([None] * (len(out) - len(tg)))
        return out
    for si, sec in enumerate(model.get("sections") or []):
        if sec.get("hidden"):
            continue
        kind, body, bt = sec.get("kind"), [], []
        p = f"rs:sections.{si}"

        def put(block, target):
            body.append(block)
            bt.append(target)
        if kind == "summary" and clean(sec.get("text")):
            put(("text", clean(sec["text"]), bold_segments(clean(sec["text"]), terms, 3)), p + ".text")
        elif kind == "skills":
            for li, l in enumerate(sec.get("lines") or []):
                if clean(l.get("value")) and not l.get("hidden"):
                    put(("skill", clean(l.get("label")), clean(l.get("value"))), f"{p}.lines.{li}.value")
        elif kind == "list":
            for x in sec.get("items") or []:
                if clean(x):
                    put(("text", clean(x)), p + ".items")
        elif kind == "entries":
            for ei, e in enumerate(sec.get("entries") or []):
                if e.get("hidden"):
                    continue
                q = f"{p}.entries.{ei}"
                loc, date, sub, subdate = clean(e.get("loc")), clean(e.get("date")), clean(e.get("subtitle")), clean(e.get("subdate"))
                if loc:  # Organization ... Location / Title ... Dates
                    dates = " – ".join(x for x in (date, subdate) if x) if date != subdate else date
                    put(("entry", clean(e.get("title")), loc), (q + ".title", q + ".loc"))
                    if sub or dates:
                        put(("sub", sub, dates), (q + ".subtitle", q + ".date"))
                else:
                    put(("entry", clean(e.get("title")), date), (q + ".title", q + ".date"))
                    if sub or subdate:
                        put(("sub", sub, subdate), (q + ".subtitle", q + ".subdate"))
                for x in e.get("lines") or []:
                    if clean(x):
                        put(("bullet", clean(x)), q + ".lines")
                for b in e.get("bullets") or []:
                    if clean(b.get("text")) and not b.get("hidden"):
                        bid = str(b.get("id") or "")
                        put(("bullet", clean(b.get("text")), bold_segments(clean(b.get("text")), terms, metric=metric), bid), "bul:" + bid if bid else None)
        if body:
            add(("heading", clean(sec.get("title") or "").upper()), p + ".title")
            out.extend(body)
            tg.extend(bt)
    return out


def wrap(runs, maxw, size, first_offset=0.0):
    """runs: [(text, font)] -> lines of runs. Breaks at spaces only: pieces of one word in different fonts
    (a bold keyword followed by a comma) stay together on one line."""
    words = []  # each word: [(piece, font)], or [(" ", font)] for a space
    glue = False
    for text, font in runs:
        for wd in re.split(r"(\s+)", text):
            if not wd:
                continue
            if wd.isspace():
                words.append([(" ", font)])
                glue = False
            elif glue and words:
                words[-1].append((wd, font))
            else:
                words.append([(wd, font)])
                glue = True
    lines, cur, cw = [], [], first_offset
    for w in words:
        if w[0][0] == " ":
            if cur:
                cur.append(w[0])
                cw += width(" ", w[0][1], size)
            continue
        ww = sum(width(t, f, size) for t, f in w)
        if cw + ww > maxw and any(not t.isspace() for t, _ in cur):
            while cur and cur[-1][0].isspace():
                cur.pop()
            lines.append(cur)
            cur, cw = [], 0.0
        cur.extend(w)
        cw += ww
    while cur and cur[-1][0].isspace():
        cur.pop()
    if cur:
        lines.append(cur)
    return lines or [[]]


def layout(model, size=None, tight=1.0):
    """Position every line. Returns (pages, spec): pages = [[op, ...]], op = (kind, x, y, payload)."""
    sp = Spec(model, size, tight)
    pages, ops = [], []
    y = sp.margin_y
    bottom = PAGE_H - sp.margin_y
    first_heading = True

    def need(h):
        nonlocal y, ops
        if y + h > bottom and ops:
            pages.append(ops)
            ops, y = [], sp.margin_y

    def text_lines(runs, x, w, size, lead, center=False, right=None):
        nonlocal y
        for ln in wrap(runs, w, size):
            need(lead)
            y += lead
            lw = sum(width(t, f, size) for t, f in ln)
            ox = x + (w - lw) / 2 if center else x
            ops.append(("runs", ox, y - lead * 0.22, (ln, size)))
            if right:
                ops.append(("runs", sp.margin_x + sp.text_w - width(right[0], right[1], size), y - lead * 0.22, ([(right[0], right[1])], size)))
                right = None

    def mark(target, pg, top, x=None, w=None):
        """Record the box a block drew (on the page it ends on), linked to the field that edits it."""
        if not target:
            return
        if len(pages) != pg:  # the block started on the previous page: link the part on this page
            top = sp.margin_y
        sp.marks.append((len(pages), top, y, target, sp.margin_x if x is None else x, sp.text_w if w is None else w))

    def mark_pair(target, pg, top, dw):
        if isinstance(target, tuple):  # text on the left, place or dates on the right: two boxes, two fields
            if dw:
                mark(target[0], pg, top, sp.margin_x, sp.text_w - dw)
                mark(target[1], pg, top, sp.margin_x + sp.text_w - dw, dw)
            else:
                mark(target[0], pg, top)
        else:
            mark(target, pg, top)

    targets = []
    for b, t in zip(blocks(model, targets), targets):
        k = b[0]
        if k == "rule":
            y += 4
            ops.append(("rule", sp.margin_x, y, sp.margin_x + sp.text_w))
            continue
        if k == "gap":
            y += sp.lead * b[1] * (tight if tight < 1 else 1)
            continue
        if k == "line":
            text_lines([(b[1], sp.reg)], sp.margin_x, sp.text_w, sp.size, sp.lead)
            continue
        if k == "name":
            pg, top = len(pages), y
            text_lines([(b[1], sp.bold)], sp.margin_x, sp.text_w, sp.name_size, sp.name_size * 1.15, center=True)
            mark(t, pg, top)
        elif k == "contact":
            pg, top = len(pages), y
            text_lines([(b[1], sp.reg)], sp.margin_x, sp.text_w, sp.size - 0.5, sp.lead, center=True)
            mark(t, pg, top)
        elif k == "heading":
            gap = sp.gap_section * (0.6 if first_heading else 1)
            first_heading = False
            need(gap + sp.lead * 2.2)  # keep a heading with its first line
            y += gap
            pg, top = len(pages), y
            text_lines([(b[1], sp.reg)], sp.margin_x, sp.text_w, sp.head_size, sp.head_size * 1.15)
            y += 1.6
            mark(t, pg, top)
            ops.append(("rule", sp.margin_x, y, sp.margin_x + sp.text_w))
            y += sp.gap_rule
        elif k == "entry":
            need(sp.gap_entry + sp.lead * 2)
            y += sp.gap_entry
            dw = width(b[2], sp.ital, sp.size) + 12 if b[2] else 0
            pg, top = len(pages), y
            text_lines([(b[1], sp.bold)], sp.margin_x, sp.text_w - dw, sp.size, sp.lead, right=(b[2], sp.ital) if b[2] else None)
            mark_pair(t, pg, top, dw)
        elif k == "sub":
            dw = width(b[2], sp.ital, sp.size) + 12 if b[2] else 0
            pg, top = len(pages), y
            text_lines([(b[1], sp.ital)], sp.margin_x, sp.text_w - dw, sp.size, sp.lead, right=(b[2], sp.ital) if b[2] else None)
            mark_pair(t, pg, top, dw)
        elif k == "text":
            runs = [(r, sp.bold if bo else sp.reg) for r, bo in b[2]] if len(b) > 2 else [(b[1], sp.reg)]
            pg, top = len(pages), y
            text_lines(runs, sp.margin_x, sp.text_w, sp.size, sp.lead)
            mark(t, pg, top)
        elif k in ("bullet", "skill"):
            first = True
            runs = ([(b[1] + ": ", sp.bold), (b[2], sp.reg)] if k == "skill" else
                    [(t, sp.bold if bo else sp.reg) for t, bo in b[2]] if len(b) > 2 else [(b[1], sp.reg)])
            top = None
            for ln in wrap(runs, sp.text_w - sp.bullet_indent, sp.size):
                need(sp.lead)
                if top is None:
                    top, pg = y, len(pages)
                y += sp.lead
                if first:
                    ops.append(("runs", sp.margin_x + sp.bullet_x, y - sp.lead * 0.22, ([("•", sp.reg)], sp.size)))
                    first = False
                ops.append(("runs", sp.margin_x + sp.bullet_indent, y - sp.lead * 0.22, (ln, sp.size)))
            if top is not None:
                mark(t, pg, top)
    pages.append(ops)
    sp.used = y  # height used on the last page
    return pages, sp


def fit(model, min_size=10.0):
    """Largest size (in 0.25 pt steps, then tighter spacing) that fits one page. Returns (size, tight, pages, fill)."""
    base = float(model.get("size") or (11 if model.get("kind") == "letter" else 10.5))
    s = base
    while s >= min_size - 1e-9:
        for tight in (1.0, 0.8):
            pages, sp = layout(model, s, tight)
            if len(pages) == 1:
                return s, tight, 1, (sp.used - sp.margin_y) / (PAGE_H - 2 * sp.margin_y)
        s = round(s - 0.25, 2)
    pages, sp = layout(model, min_size, 0.8)
    return min_size, 0.8, len(pages), (sp.used - sp.margin_y) / (PAGE_H - 2 * sp.margin_y)


# ---------------------------------------------------------------- PDF
def _pdf_str(s):
    b = enc(s)
    return b"(" + b.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)") + b")"


def to_pdf(model, auto_fit=True):
    size, tight = (fit(model)[:2] if auto_fit else (None, 1.0))
    pages, sp = layout(model, size, tight)
    fonts = [sp.reg, sp.bold, sp.ital]
    fid = {f: f"F{i + 1}" for i, f in enumerate(fonts)}
    objs = []  # index 0 -> object 1

    def add(b):
        objs.append(b)
        return len(objs)

    font_objs = [add(f"<< /Type /Font /Subtype /Type1 /BaseFont /{f} /Encoding /WinAnsiEncoding >>".encode()) for f in fonts]
    pages_id = add(b"")  # placeholder
    page_ids = []
    res = "<< /Font << " + " ".join(f"/{fid[f]} {font_objs[i]} 0 R" for i, f in enumerate(fonts)) + " >> >>"
    for ops in pages:
        out = [b"0 0 0 rg 0 0 0 RG"]
        last_y = None
        for op in ops:
            if op[0] == "runs":
                _, x, y, (runs, size_) = op
                # A second piece of text on the same line (a right-aligned date or location, the text after a bullet) starts
                # with a real space, drawn one space-width earlier so the page looks the same: text extractors that join
                # runs without looking at positions then still read "Rice University Houston, TX", not "UniversityHouston".
                if last_y is not None and abs(y - last_y) < 0.01 and runs and runs[0][0] and not runs[0][0][:1].isspace():
                    runs = [(" " + runs[0][0], runs[0][1])] + list(runs[1:])
                    x -= width(" ", runs[0][1], size_)
                last_y = y
                cx = x
                for t, f in runs:
                    if not t:
                        continue
                    out.append(b"BT /" + fid[f].encode() + b" %.2f Tf %.2f %.2f Td " % (size_, cx, PAGE_H - y) + _pdf_str(t) + b" Tj ET")
                    cx += width(t, f, size_)
            elif op[0] == "rule":
                _, x1, y, x2 = op
                out.append(b"0.6 w %.2f %.2f m %.2f %.2f l S" % (x1, PAGE_H - y, x2, PAGE_H - y))
        stream = b"\n".join(out)
        cid = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_ids.append(add(f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 {PAGE_W:.0f} {PAGE_H:.0f}] /Resources {res} /Contents {cid} 0 R >>".encode()))
    objs[pages_id - 1] = f"<< /Type /Pages /Kids [{' '.join(f'{p} 0 R' for p in page_ids)}] /Count {len(page_ids)} >>".encode()
    name = clean((model.get("header") or {}).get("name") or "Resume")
    doc_title = " - Cover Letter" if model.get("kind") == "letter" else " - Resume"
    info = add(b"<< /Title " + _pdf_str(name + doc_title) + b" /Author " + _pdf_str(name) + b" /Producer (Internship Tracker) >>")
    cat = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode())
    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offs = []
    for i, b in enumerate(objs):
        offs.append(buf.tell())
        buf.write(b"%d 0 obj\n" % (i + 1) + b + b"\nendobj\n")
    xref = buf.tell()
    buf.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1))
    for o in offs:
        buf.write(b"%010d 00000 n \n" % o)
    buf.write(b"trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, cat, info, xref))
    return buf.getvalue()


# ---------------------------------------------------------------- DOCX
def _tw(pt):
    return int(round(pt * 20))


def to_docx(model, auto_fit=True):
    size, tight = (fit(model)[:2] if auto_fit else (None, 1.0))
    sp = Spec(model, size, tight)
    W = xesc
    tab_pos = _tw(sp.text_w)

    def run(t, bold=False, ital=False, sz=None):
        props = (f'<w:rFonts w:ascii="{sp.word}" w:hAnsi="{sp.word}" w:cs="{sp.word}"/>' + ("<w:b/>" if bold else "") + ("<w:i/>" if ital else "")
                 + f'<w:sz w:val="{int(round((sz or sp.size) * 2))}"/>')
        return f'<w:r><w:rPr>{props}</w:rPr><w:t xml:space="preserve">{W(subs(t))}</w:t></w:r>'

    def para(runs_xml, before=0.0, line=None, jc=None, tabs=False, border=False, numbered=False, keep=False):
        ppr = f'<w:spacing w:before="{_tw(before)}" w:after="0" w:line="{_tw(line or sp.lead)}" w:lineRule="exact"/>'
        if numbered:
            ppr = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' + ppr + f'<w:ind w:left="{_tw(sp.bullet_indent)}" w:hanging="{_tw(sp.bullet_indent - sp.bullet_x)}"/>'
        if tabs:
            ppr = f'<w:tabs><w:tab w:val="right" w:pos="{tab_pos}"/></w:tabs>' + ppr
        if border:
            ppr = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>' + ppr
        if keep:
            ppr = "<w:keepNext/>" + ppr
        if jc:
            ppr += f'<w:jc w:val="{jc}"/>'
        return f"<w:p><w:pPr>{ppr}</w:pPr>{runs_xml}</w:p>"

    body, first_heading, gap = [], True, 0.0
    for b in blocks(model):
        k = b[0]
        if k == "gap":
            gap += sp.lead * b[1] * (tight if tight < 1 else 1)
            continue
        if k == "rule":
            body.append('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="80" w:lineRule="exact"/></w:pPr></w:p>')
            continue
        if k == "line":
            body.append(para(run(b[1]), before=gap)); gap = 0.0
            continue
        if k == "text" and sp.letter:
            body.append(para(run(b[1]), before=gap)); gap = 0.0
            continue
        if k == "name":
            body.append(para(run(b[1], bold=True, sz=sp.name_size), line=sp.name_size * 1.15, jc="center"))
        elif k == "contact":
            body.append(para(run(b[1], sz=sp.size - 0.5), jc="center"))
        elif k == "heading":
            gap = sp.gap_section * (0.6 if first_heading else 1)
            first_heading = False
            body.append(para(run(b[1], sz=sp.head_size), before=gap, line=sp.head_size * 1.15, border=True, keep=True))
        elif k == "entry":
            r = run(b[1], bold=True) + ('<w:r><w:tab/></w:r>' + run(b[2], ital=True) if b[2] else "")
            body.append(para(r, before=sp.gap_entry, tabs=True, keep=True))
        elif k == "sub":
            r = run(b[1], ital=True) + ('<w:r><w:tab/></w:r>' + run(b[2], ital=True) if b[2] else "")
            body.append(para(r, tabs=True, keep=True))
        elif k == "text":
            body.append(para("".join(run(t, bold=bo) for t, bo in b[2]) if len(b) > 2 else run(b[1])))
        elif k == "skill":
            body.append(para(run(b[1] + ": ", bold=True) + run(b[2]), numbered=True))
        elif k == "bullet":
            body.append(para("".join(run(t, bold=bo) for t, bo in (b[2] if len(b) > 2 else [(b[1], False)]) if t), numbered=True))
    mx, my = _tw(sp.margin_x), _tw(sp.margin_y)
    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                f'<w:body>{"".join(body)}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="{my}" w:right="{mx}" w:bottom="{my}" w:left="{mx}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>')
    numbering = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                 '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                 '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/>'
                 f'<w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="{_tw(sp.bullet_indent)}" w:hanging="{_tw(sp.bullet_indent - sp.bullet_x)}"/></w:pPr>'
                 f'<w:rPr><w:rFonts w:ascii="{sp.word}" w:hAnsi="{sp.word}"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>')
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>'
              f'<w:rFonts w:ascii="{sp.word}" w:hAnsi="{sp.word}" w:eastAsia="{sp.word}" w:cs="{sp.word}"/><w:sz w:val="{int(round(sp.size * 2))}"/><w:lang w:val="en-US"/>'
              '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>')
    name = W(clean((model.get("header") or {}).get("name") or "Resume"))
    doc_title = " - Cover Letter" if model.get("kind") == "letter" else " - Resume"
    core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + name + doc_title + '</dc:title><dc:creator>' + name + '</dc:creator></cp:coreProperties>')
    files = {
        "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                               '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
                               '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                               '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
                               '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
                               '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
        "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                       '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
                       '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
        "word/_rels/document.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                                        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
                                        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>',
        "word/document.xml": document, "word/styles.xml": styles, "word/numbering.xml": numbering, "docProps/core.xml": core,
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, c in files.items():
            z.writestr(n, c)
    return buf.getvalue()


def plain_text(model):
    """Plain text of the resume (for keyword checks and copy-paste into application forms)."""
    out = []
    for b in blocks(model):
        if b[0] in ("name", "contact", "heading", "text", "line"):
            out.append(b[1])
        elif b[0] in ("entry", "sub"):
            out.append("  ".join(x for x in b[1:] if x))
        elif b[0] == "skill":
            out.append(f"{b[1]}: {b[2]}")
        elif b[0] == "bullet":
            out.append("- " + b[1])
    return "\n".join(out)


def safe_name(s):
    s = re.sub(r"[^\w\-.]+", "_", clean(s)).strip("_.")
    return (s or "Resume")[:90]


def render(model):
    """The exact layout used by both exports, for the page's live preview (drawn as SVG)."""
    size, tight, n, fill = fit(model)
    pages, sp = layout(model, size, tight)
    style = {sp.reg: "r", sp.bold: "b", sp.ital: "i"}
    out = []
    for ops in pages:
        items = []
        for op in ops:
            if op[0] == "runs":
                _, x, y, (runs, sz) = op
                cx = x
                for t, f in runs:
                    if t and not t.isspace():
                        items.append(["t", round(cx, 2), round(y, 2), subs(t), style[f], sz])
                    cx += width(t, f, sz)
            elif op[0] == "rule":
                items.append(["l", round(op[1], 2), round(op[2], 2), round(op[3], 2)])
        out.append(items)
    marks = [[] for _ in pages]
    for pg, top, bottom, target, x, w in sp.marks:
        if pg < len(marks):
            marks[pg].append([round(top, 1), round(bottom, 1), target, round(x, 1), round(w, 1)])
    return {"size": size, "tight": tight, "pages": n, "fill": round(fill, 3), "font": sp.font, "render": out, "marks": marks,
            "unsupported": unsupported_chars(model), "ats": ats_check(model, size=size, pages=n)}


# ---------------------------------------------------------------- ATS check
# What an applicant tracking system does first is pull the text out of the file and split it into sections. These
# checks read the PDF this app would export, the way a parser does, and report what could trip one. They are
# structural only: keyword coverage against the posting is computed on the page (it needs the job's analysis).
STD_HEADINGS = re.compile(r"^(summary|professional summary|profile|objective|education|(work |professional |relevant |research |technical )?experience|"
                          r"projects?|(academic |technical |personal |selected )?projects|(technical )?skills|skills( and| &) (tools|interests|languages)|"
                          r"leadership( (and|&) activities| experience)?|activities|extracurricular activities|volunteer( experience)?|certifications?|"
                          r"awards?( (and|&) honors)?|honors( (and|&) awards)?|publications?|research|coursework|relevant coursework|languages|interests)$", re.I)
_PDF_STR = re.compile(rb"\((?:\\.|[^\\)])*\)\s*Tj")


def pdf_text(data):
    """Text of a PDF written by to_pdf, in content-stream order (what a parser reads): one string per Tj run, joined
    into lines by baseline. Handles this module's own output only (uncompressed streams, literal strings)."""
    lines, cur_y, cur = [], None, []
    for m in re.finditer(rb"(-?[\d.]+) (-?[\d.]+) Td (\((?:\\.|[^\\)])*\)) Tj", data):
        y = float(m.group(2))
        raw = m.group(3)[1:-1]
        raw = re.sub(rb"\\([nrtbf()\\])", lambda x: {b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"\b", b"f": b"\f"}.get(x.group(1), x.group(1)), raw)
        t = raw.decode("cp1252", "replace")
        if cur_y is not None and abs(y - cur_y) > 0.5:
            lines.append("".join(cur))
            cur = []
        cur_y = y
        cur.append(t)
    if cur:
        lines.append("".join(cur))
    return "\n".join(re.sub(r"\s+", " ", x).strip() for x in lines if x.strip())


_MONTH = r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
_DATE_FORMS = [("Mon YYYY", re.compile(_MONTH + r"\s+\d{4}")), ("MM/YYYY", re.compile(r"\b\d{1,2}/\d{4}\b")),
               ("YYYY-MM", re.compile(r"\b\d{4}-\d{2}\b")), ("Season YYYY", re.compile(r"\b(Spring|Summer|Fall|Autumn|Winter)\s+\d{4}", re.I))]
_ODD = re.compile(r"[☀-➿\U0001F300-\U0001FAFF■-◿⬀-⯿-]")


def ats_check(model, pdf=None, size=None, pages=None):
    """[{k, ok, t, tip}] for the resume as it would be exported. pdf: the exported bytes (made here when omitted)."""
    if model.get("kind") == "letter":
        return []
    out = []
    add = lambda k, ok, t, tip="": out.append({"k": k, "ok": bool(ok), "t": t, "tip": tip})
    bad = unsupported_chars(model)
    if pdf is None and not bad:
        try:
            pdf = to_pdf(model)
        except Exception:  # never let a check break the preview
            pdf = None
    # 1. Text comes out of the file, all of it, in reading order.
    want = re.findall(r"[A-Za-z0-9][A-Za-z0-9+#.%-]*", subs(plain_text(model)))
    got_text = pdf_text(pdf) if pdf else ""
    got = re.findall(r"[A-Za-z0-9][A-Za-z0-9+#.%-]*", got_text)
    lost = [w for w in want if w not in set(got)]
    if bad:
        add("text", False, "Some characters would not survive the PDF: " + " ".join(bad[:8]), "Export .docx, or write them in Latin letters.")
    elif not pdf:
        add("text", False, "Could not build the PDF to check it", "Try again; if it persists, export .docx.")
    else:
        # Reading order: the first words of each section heading appear in the same order as on the page.
        heads = [clean(sec.get("title") or "").upper() for sec in model.get("sections") or [] if not sec.get("hidden") and (sec.get("title") or "").strip()]
        pos, in_order = -1, True
        for h in heads:
            i = got_text.find(h, pos + 1)
            if i < 0 or i < pos:
                in_order = False
                break
            pos = i
        add("text", not lost and in_order, "All text extracts from the PDF, in reading order" if not lost and in_order
            else (f"{len(lost)} words do not come out of the PDF text" if lost else "Sections come out of the PDF in a different order"),
            "An ATS reads the text layer: what does not extract, it never sees.")
    add("layout", True, "One column, no tables, text boxes, images or icons", "Parsers read top to bottom; columns and tables scramble the order.")
    # 2. Standard section headings.
    odd = [sec.get("title") for sec in model.get("sections") or [] if not sec.get("hidden") and sec.get("title") and not STD_HEADINGS.match(clean(sec["title"]))]
    add("heads", not odd, "Standard section headings" if not odd else "Unusual headings: " + ", ".join(odd[:4]),
        "Use Education, Experience, Projects, Skills, Leadership so the ATS files each part correctly.")
    # 3. Contact details in the body text, not a header or footer.
    c = clean((model.get("header") or {}).get("contact") or "")
    has_mail = bool(re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", c))
    has_phone = bool(re.search(r"\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}", c))
    miss = [x for x, ok in (("email", has_mail), ("phone", has_phone)) if not ok]
    add("contact", not miss, "Email and phone in the body text" if not miss else "No " + " or ".join(miss) + " in the contact line",
        "Put contact details on the page itself; many parsers skip headers and footers.")
    # 4. One date format throughout.
    dates = []
    for sec in model.get("sections") or []:
        for e in sec.get("entries") or []:
            if not e.get("hidden"):
                dates += [x for x in (e.get("date"), e.get("subdate")) if x]
    forms = {name for d in dates for name, rx in _DATE_FORMS if rx.search(d)}
    add("dates", len(forms) <= 1, "One date format throughout" if len(forms) <= 1 else "Mixed date formats: " + ", ".join(sorted(forms)),
        "Use one format (for example Feb 2025 – Apr 2025) so dates parse into the right fields.")
    # 5. Symbols a parser may drop or misread.
    sym = sorted({ch for b in blocks(model) for part in b[1:] if isinstance(part, str) for ch in _ODD.findall(part)})
    add("symbols", not sym, "No icons, emoji or decorative symbols" if not sym else "Decorative symbols: " + " ".join(sym[:8]),
        "Symbols can come out as junk characters in the parsed text.")
    # 6. Readable size and length.
    if size is not None:
        add("size", size >= 10, f"Body text {size} pt" if size >= 10 else f"Body text {size} pt, under 10 pt", "Keep body text at 10 pt or more.")
    if pages is not None:
        add("pages", pages == 1, "One page" if pages == 1 else f"{pages} pages", "Internship resumes should fit one page.")
    return out
