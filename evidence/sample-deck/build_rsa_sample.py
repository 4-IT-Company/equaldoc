"""Build EqualDoc's public sample deck: 12 original slides about RSA.

Usage: python build_rsa_sample.py [output.pptx]   (needs python-pptx, Pillow and matplotlib)

All wording and pictures are made here. The deck contains, on purpose, the problems real decks have:
pictures without descriptions, a repeated ornament, a file name used as a description, a formula and a chart saved as
pictures, and a photographed page of notes with no slide title.
"""
import io
import math
import random
import sys
from types import SimpleNamespace
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION
from pptx.enum.text import MSO_ANCHOR
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

TEAL, INK, MUTED, PAPER, PALE = "0B5C68", "17212B", "4A5560", "FBFAF6", "E3F0F1"
M = "http://schemas.openxmlformats.org/officeDocument/2006/math"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
A14 = "http://schemas.microsoft.com/office/drawing/2010/main"
FONTS = "C:/Windows/Fonts/"

# --- the worked example, checked -------------------------------------------------------------
P, Q, E, D, K, MSG = 47, 71, 79, 1019, 25, 704
N, PHI = P * Q, (P - 1) * (Q - 1)
CIPHER = pow(MSG, E, N)
assert (N, PHI) == (3337, 3220) and math.gcd(E, PHI) == 1
assert E * D == 80501 == K * PHI + 1 and pow(CIPHER, D, N) == MSG
STRENGTH = [("1024", 80), ("2048", 112), ("3072", 128), ("7680", 192), ("15360", 256)]  # NIST SP 800-57
RECORDS = [("1991", 330), ("1994", 426), ("1999", 512), ("2005", 663), ("2009", 768), ("2019", 795), ("2020", 829)]

# --- PowerPoint equations ---------------------------------------------------------------------
def r(t, plain=False):
    sty = '<m:rPr><m:sty m:val="p"/></m:rPr>' if plain else ""
    t = t.replace("&", "&amp;").replace("<", "&lt;")
    return f'<m:r>{sty}<a:rPr lang="en-US" i="{0 if plain else 1}"><a:latin typeface="Cambria Math"/></a:rPr><m:t>{t}</m:t></m:r>'
def sup(b, e): return f"<m:sSup><m:e>{b}</m:e><m:sup>{e}</m:sup></m:sSup>"
def sub(b, i): return f"<m:sSub><m:e>{b}</m:e><m:sub>{i}</m:sub></m:sSub>"
def subsup(b, i, e): return f"<m:sSubSup><m:e>{b}</m:e><m:sub>{i}</m:sub><m:sup>{e}</m:sup></m:sSubSup>"
def frac(a, b): return f"<m:f><m:num>{a}</m:num><m:den>{b}</m:den></m:f>"
def par(x): return f"<m:d><m:e>{x}</m:e></m:d>"
def total(lo, hi, x):
    return f'<m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr><m:sub>{lo}</m:sub><m:sup>{hi}</m:sup><m:e>{x}</m:e></m:nary>'
MOD = r(" mod ", True)
PHI_N = r("φ") + par(r("n"))

def add_math(p, inner, block):
    body = f"<m:oMath>{inner}</m:oMath>"
    if block:
        body = f'<m:oMathPara><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>{body}</m:oMathPara>'
    p._p.append(etree.fromstring(f'<a14:m xmlns:a14="{A14}" xmlns:m="{M}" xmlns:a="{A}">{body}</a14:m>'))

# --- pictures ---------------------------------------------------------------------------------
def font(name, size): return ImageFont.truetype(FONTS + name, size)
def png(img):
    b = io.BytesIO(); img.save(b, "PNG", optimize=True); b.seek(0); return b
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def ornament():
    img = Image.new("RGBA", (360, 360), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    for i, rad in enumerate((170, 130, 90, 50)):
        d.ellipse((180 - rad, 180 - rad, 180 + rad, 180 + rad), outline=rgb(TEAL) + (60 + 45 * i,), width=6)
        a = 0.7 + i * 1.3
        x, y = 180 + rad * math.cos(a), 180 + rad * math.sin(a); d.ellipse((x - 10, y - 10, x + 10, y + 10), fill=rgb(TEAL) + (255,))
    return png(img)

def formula_picture():
    fig = plt.figure(figsize=(6, 1.9), dpi=200, facecolor="white")
    fig.text(0.5, 0.5, r"$\varphi(n) \,=\, n \, \prod_{p\,|\,n} \left(1 - \frac{1}{p}\right)$", ha="center", va="center", fontsize=30, math_fontfamily="cm")
    b = io.BytesIO(); fig.savefig(b, format="png"); plt.close(fig); b.seek(0); return b

def records_chart():
    fig, ax = plt.subplots(figsize=(9, 4.4), dpi=170)
    plt.rcParams["font.family"] = "Segoe UI"
    bars = ax.bar([y for y, _ in RECORDS], [v for _, v in RECORDS], color="#0B5C68", width=0.62)
    ax.bar_label(bars, fontsize=13, padding=3); ax.set_ylim(0, 950)
    ax.set_xlabel("Year the number was factored", fontsize=13); ax.set_ylabel("Size of the number (bits)", fontsize=13)
    ax.set_title("Largest RSA challenge numbers factored", fontsize=15, fontweight="bold")
    ax.tick_params(labelsize=12); ax.spines[["top", "right"]].set_visible(False); ax.grid(axis="y", alpha=.25); ax.set_axisbelow(True)
    fig.tight_layout(); b = io.BytesIO(); fig.savefig(b, format="png"); plt.close(fig); b.seek(0); return b

def flow_picture():
    W, H = 2200, 900
    img = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(img)
    big, small = font("segoeuib.ttf", 40), font("segoeui.ttf", 34)
    ink, teal, amber = rgb(INK), rgb(TEAL), (176, 98, 0)
    xs = [170, 542, 914, 1286, 1658, 2030]; y = 300
    def label(x, yy, a, b=None):
        d.text((x, yy), a, font=big, fill=ink, anchor="ma")
        if b: d.text((x, yy + 52), b, font=small, fill=rgb(MUTED), anchor="ma")
    def person(x):
        d.ellipse((x - 42, y - 105, x + 42, y - 21), fill=ink); d.pieslice((x - 85, y - 5, x + 85, y + 175), 180, 360, fill=ink)
    def page(x, lines):
        d.rounded_rectangle((x - 72, y - 100, x + 72, y + 92), 12, outline=ink, width=7, fill="white")
        for i, t in enumerate(lines): d.text((x, y - 72 + i * 48), t, font=font("consola.ttf", 34), fill=ink, anchor="ma")
    def lock(x, color, opened):
        dx = 62 if opened else 0
        d.arc((x - 48 + dx, y - 125, x + 48 + dx, y - 5), 180, 360, fill=color, width=17)
        d.line((x - 40 + dx, y - 66, x - 40 + dx, y - 15), fill=color, width=17)
        if not opened: d.line((x + 40, y - 66, x + 40, y - 15), fill=color, width=17)
        d.rounded_rectangle((x - 80, y - 25, x + 80, y + 92), 16, fill=color)
        d.ellipse((x - 14, y + 8, x + 14, y + 36), fill="white"); d.rectangle((x - 5, y + 26, x + 5, y + 62), fill="white")
    def key(x, color):
        ky = 680
        d.ellipse((x - 105, ky - 42, x - 21, ky + 42), outline=color, width=17); d.line((x - 24, ky, x + 105, ky), fill=color, width=17)
        for t in (62, 97): d.line((x + t, ky, x + t, ky + 38), fill=color, width=15)
        d.line((x, 610, x, 545), fill=color, width=8); d.polygon([(x, 520), (x - 17, 553), (x + 17, 553)], fill=color)
    person(xs[0]); page(xs[1], ["HELLO", "ALICE"]); lock(xs[2], teal, False); page(xs[3], ["#7f2", "9$k1", "&x8"]); lock(xs[4], amber, True); person(xs[5])
    for a, b in zip(xs, xs[1:]):
        d.line((a + 118, y, b - 135, y), fill=(120, 128, 136), width=9); d.polygon([(b - 105, y), (b - 142, y - 21), (b - 142, y + 21)], fill=(120, 128, 136))
    for x, a, b in ((xs[0], "Bob", "sender"), (xs[1], "Plain text", "readable"), (xs[2], "Lock", "encrypt"), (xs[3], "Ciphertext", "unreadable"), (xs[4], "Unlock", "decrypt"), (xs[5], "Alice", "recipient")): label(x, y + 112, a, b)
    key(xs[2], teal); key(xs[4], amber)
    label(xs[2], 750, "Alice's public key", "anyone may have it"); label(xs[4], 750, "Alice's private key", "only Alice has it")
    return png(img)

def notes_picture(rows=None):
    random.seed(7); W, H = 1600, 900
    page = Image.new("RGB", (W + 200, H + 200), (243, 238, 224)); d = ImageDraw.Draw(page)
    for yy in range(190, H + 200, 92): d.line((0, yy, W + 200, yy), fill=(196, 208, 220), width=3)
    d.line((250, 0, 250, H + 200), fill=(222, 160, 156), width=4)
    pen = (32, 48, 104); rows = rows or [("segoeprb.ttf", 58, "Is d = 1019 the right private key?"), ("segoepr.ttf", 50, "e · d must leave remainder 1 when divided by φ(n)"), ("segoepr.ttf", 56, "79 · 1019 = 80501"), ("segoepr.ttf", 56, "80501 = 25 · 3220 + 1"), ("segoeprb.ttf", 54, "The remainder is 1, so the key works.")]
    for (f, s, t), yy in zip(rows, (170, 354, 538, 630, 814)): d.text((300 + (90 if "=" in t and s == 56 else 0), yy), t, font=font(f, s), fill=pen, anchor="ls")
    page = page.rotate(-1.4, resample=Image.BICUBIC, fillcolor=(243, 238, 224)).crop((100, 60, 100 + W, 60 + H))
    shade = Image.new("L", (W, H)); shade.putdata([int(255 - 46 * (x / W) ** 2 - 26 * (yy / H) ** 2 + random.gauss(0, 3)) for yy in range(H) for x in range(W)])
    out = ImageChops.multiply(page, Image.merge("RGB", (shade,) * 3)).filter(ImageFilter.GaussianBlur(0.8))
    b = io.BytesIO(); out.save(b, "JPEG", quality=86); b.seek(0); return b

# --- deck -------------------------------------------------------------------------------------
def new_deck(title, subtitle):
    """A deck with the house style and its title slide, plus the helpers that add slides to it."""
    prs = Presentation(); prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    master = prs.slide_master
    theme = next(x.target_part for x in master.part.rels.values() if x.reltype.endswith("/theme"))
    xml = etree.fromstring(theme.blob)
    for f in xml.iter(f"{{{A}}}majorFont", f"{{{A}}}minorFont"): f.find(f"{{{A}}}latin").set("typeface", "Segoe UI")
    for tag, val in (("accent1", TEAL), ("dk2", INK)):
        el = next(xml.iter(f"{{{A}}}{tag}")); el.clear(); etree.SubElement(el, f"{{{A}}}srgbClr").set("val", val)
    theme._blob = etree.tostring(xml, xml_declaration=True, encoding="UTF-8", standalone=True)
    master.background.fill.solid(); master.background.fill.fore_color.rgb = RGBColor.from_string(PAPER)

    def place(shape, x, y, w, h): shape.left, shape.top, shape.width, shape.height = (Inches(v) for v in (x, y, w, h))
    for holder in [master, *prs.slide_layouts]:
        for ph in holder.placeholders:
            kind = ph.placeholder_format.type
            if "TITLE" in str(kind) and "SUB" not in str(kind) and holder.name != "Title Slide": place(ph, .85, .5, 11.6, 1.0); ph.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
            elif ph.placeholder_format.idx == 1 and holder.name in ("", "Title and Content"): place(ph, .85, 1.75, 11.6, 5.0)
        for ph in list(holder.placeholders):
            if ph.placeholder_format.idx in (10, 11, 12) or any(k in str(ph.placeholder_format.type) for k in ("DATE", "FOOTER", "SLIDE_NUMBER")): ph._element.getparent().remove(ph._element)
    styles = master._element.find(qn("p:txStyles"))
    lvl = styles.find(qn("p:titleStyle")).find(qn("a:lvl1pPr")); lvl.set("algn", "l")
    def style(node, size, color, bold=False):
        d = node.find(qn("a:defRPr")); d.set("sz", str(size * 100)); d.set("b", "1" if bold else "0")
        for c in d.findall(qn("a:solidFill")): d.remove(c)
        fill = etree.Element(qn("a:solidFill")); etree.SubElement(fill, qn("a:srgbClr")).set("val", color); d.insert(0, fill)
    style(lvl, 36, TEAL, True)
    for i, size in ((1, 24), (2, 21)): style(styles.find(qn("p:bodyStyle")).find(qn(f"a:lvl{i}pPr")), size, INK if i == 1 else MUTED)

    layouts = {l.name: l for l in prs.slide_layouts}
    def slide(title, layout="Title Only"):
        s = prs.slides.add_slide(layouts[layout])
        if title: s.shapes.title.text = title
        return s
    def para(tf, first, parts, level=0, number=False, after=10, bullet=True, block=False, size=None):
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        p.level = level; p.space_after = Pt(after); ppr = p._p.get_or_add_pPr()
        if number:
            ppr.set("marL", "514350"); ppr.set("indent", "-514350"); etree.SubElement(ppr, qn("a:buFont")).set("typeface", "+mj-lt"); etree.SubElement(ppr, qn("a:buAutoNum")).set("type", "arabicPeriod")
        elif not bullet:
            ppr.set("marL", "514350" if block else "0"); ppr.set("indent", "0"); etree.SubElement(ppr, qn("a:buNone"))
        for part in ([parts] if isinstance(parts, str) else parts):
            if part.startswith("<m:"): add_math(p, part, block)
            else:
                run = p.add_run(); run.text = part
                if size: run.font.size = Pt(size)
        return p
    def fill(tf, rows):
        for i, row in enumerate(rows): para(tf, i == 0, row[0], **(row[1] if len(row) > 1 else {}))
    def body(title, rows):
        s = slide(title, "Title and Content"); fill(s.placeholders[1].text_frame, rows); return s
    def text(s, x, y, w, h, words, size=22):
        t = s.shapes.add_textbox(*(Inches(v) for v in (x, y, w, h))); t.text_frame.word_wrap = True
        t.text_frame.text = words; f = t.text_frame.paragraphs[0].runs[0].font; f.size = Pt(size); f.color.rgb = RGBColor.from_string(INK); return t
    def picture(s, data, x, y, w, alt=""):
        pic = s.shapes.add_picture(data, Inches(x), Inches(y), width=Inches(w)); pic._element.nvPicPr.cNvPr.set("descr", alt)
        if not alt: del pic._element.nvPicPr.cNvPr.attrib["descr"]
        return pic
    def table(s, rows, widths, y=1.75, h=4.6):
        tb = s.shapes.add_table(len(rows), len(widths), Inches(.85), Inches(y), Inches(sum(widths)), Inches(h)).table
        for c, w in enumerate(widths): tb.columns[c].width = Inches(w)
        for i, row in enumerate(rows):
            for j, v in enumerate(row):
                cell = tb.cell(i, j); cell.text = v; cell.vertical_anchor = MSO_ANCHOR.MIDDLE; cell.fill.solid(); cell.fill.fore_color.rgb = RGBColor.from_string(TEAL if i == 0 else PALE if i % 2 == 0 else "FFFFFF")
                f = cell.text_frame.paragraphs[0].runs[0].font; f.size = Pt(20); f.bold = i == 0; f.color.rgb = RGBColor.from_string("FFFFFF" if i == 0 else INK)
    def bars(s, title, series, data, top, axis=None):
        cd = CategoryChartData(); cd.categories = [a for a, _ in data]; cd.add_series(series, [b for _, b in data])
        ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(.85), Inches(1.65), Inches(11.6), Inches(4.85), cd).chart
        ch.has_legend = False; ch.has_title = True; ch.chart_title.text_frame.text = title; ch.font.size = Pt(16); ch.font.color.rgb = RGBColor.from_string(INK)
        pl = ch.plots[0]; pl.gap_width = 70; pl.has_data_labels = True; pl.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END; pl.series[0].format.fill.solid(); pl.series[0].format.fill.fore_color.rgb = RGBColor.from_string(TEAL)
        if axis: ch.category_axis.has_title = True; ch.category_axis.axis_title.text_frame.text = axis
        ch.value_axis.maximum_scale = top; ch.value_axis.major_gridlines.format.line.color.rgb = RGBColor(0xD9, 0xDE, 0xE2)

    s = prs.slides.add_slide(layouts["Title Slide"]); s.background.fill.solid(); s.background.fill.fore_color.rgb = RGBColor.from_string(TEAL)
    s.shapes.title.text = title; s.placeholders[1].text = subtitle
    place(s.shapes.title, 1.1, 2.2, 11.1, 1.7); place(s.placeholders[1], 1.1, 3.95, 11.1, .9)
    for ph, size in ((s.shapes.title, 48), (s.placeholders[1], 26)):
        p = ph.text_frame.paragraphs[0]; p._p.get_or_add_pPr().set("algn", "l"); p.runs[0].font.size = Pt(size); p.runs[0].font.color.rgb = RGBColor(255, 255, 255)

    def save(path):
        cp = prs.core_properties; cp.author = cp.last_modified_by = "EqualDoc"; cp.title = title; cp.comments = ""
        prs.save(path)
    return SimpleNamespace(prs=prs, slide=slide, body=body, text=text, picture=picture, table=table, bars=bars, save=save)

def build(path):
    k = new_deck("How RSA Keeps Messages Private", "A short lesson in public-key cryptography")
    prs, slide, body, text, picture = k.prs, k.slide, k.body, k.text, k.picture
    EQ = dict(bullet=False, block=True, after=12); TEXT = dict(bullet=False)

    orn = ornament().getvalue()
    s = body("What Is RSA?", [("RSA uses two different keys, one to lock and one to unlock",), ("The public key locks a message, and anyone may have it", dict(level=1)), ("The private key unlocks it, and only its owner has it", dict(level=1)),
        ("Ron Rivest, Adi Shamir and Leonard Adleman described it in 1977",), ("Its safety rests on one hard problem",), ("Multiplying two large primes is easy", dict(level=1)), ("Finding those primes from their product is very hard", dict(level=1))])
    picture(s, io.BytesIO(orn), 11.5, 5.75, 1.3)

    num = dict(number=True)
    body("Making a Key Pair", [("Choose two different prime numbers, p and q.", num), (["Multiply them: ", r("n=pq")], num), (["Work out Euler's totient: ", PHI_N + r("=") + par(r("p-1")) + par(r("q-1"))], num),
        (["Choose a public number e that shares no factor with ", PHI_N], num), ("Find the private number d, using a whole number k that makes d whole:", num), ([r("ed≡1 ") + par(MOD + PHI_N)], EQ), ([r("d=") + frac(r("1+k") + PHI_N, r("e"))], EQ)])

    s = body("Example: Alice Makes Her Keys", [("Alice chooses p = 47 and q = 71. She multiplies them:", TEXT), ([r(f"n=47×71={N}")], EQ), ("Then she works out the totient:", TEXT), ([PHI_N + r(f"=46×70={PHI}")], EQ),
        (f"She picks e = {E}. With k = {K}, the private number is a whole number:", TEXT), ([r("d=") + frac(r(f"1+{K}×{PHI}"), r(str(E))) + r(f"={D}")], EQ),
        (f"Public key: ({E}, {N})",), (f"Private key: ({D}, {N})",)])
    picture(s, io.BytesIO(orn), 11.5, 5.75, 1.3)

    body("Locking and Unlocking", [("Bob turns his message into numbers and locks each block with Alice's public key:", TEXT), ([sub(r("c"), r("i")) + r("=") + subsup(r("m"), r("i"), r("e")) + MOD + r("n")], EQ),
        ("Alice unlocks each block with her private key:", TEXT), ([sub(r("m"), r("i")) + r("=") + subsup(r("c"), r("i"), r("d")) + MOD + r("n")], EQ), (f"For the block {MSG}, this gives:", TEXT),
        ([sup(r(str(MSG)), r(str(E))) + MOD + r(f"{N}={CIPHER}")], EQ), ([sup(r(str(CIPHER)), r(str(D))) + MOD + r(f"{N}={MSG}")], EQ)])

    s = slide("Two Useful Formulas")
    text(s, .85, 1.75, 11.6, .6, "To raise a number to a large power quickly, write the exponent in binary:")
    t = s.shapes.add_textbox(Inches(1.3), Inches(2.4), Inches(9), Inches(1.3)); add_math(t.text_frame.paragraphs[0], r("e=") + total(r("i=0"), r("k-1"), sub(r("b"), r("i")) + sup(r("2"), r("i"))), True)
    for rp in t._element.iter(f"{{{A}}}rPr"): rp.set("sz", "2600")
    text(s, .85, 4.0, 11.6, .6, "Euler's totient for any n, where p runs over its prime factors:")
    picture(s, formula_picture(), 1.3, 4.75, 6.6)

    s = slide("How a Message Travels"); picture(s, flow_picture(), .85, 1.75, 11.6)

    s = slide("Longer Keys Are Stronger")
    k.bars(s, "Security strength by key length (bits)", "Security strength (bits)", [(f"RSA-{a}", b) for a, b in STRENGTH], 300, "RSA key length")
    text(s, .85, 6.6, 11.6, .5, "Source: NIST SP 800-57 Part 1", 16)

    s = slide("Records for Breaking RSA Numbers"); picture(s, records_chart(), 1.55, 1.6, 10.2, "chart_final2.png")

    s = slide("RSA Symbols at a Glance")
    rows = [("Symbol", "Meaning", "Who may know it"), ("p, q", "Two prime numbers", "Only the owner"), ("n", "The product of p and q", "Everyone"), ("φ(n)", "Euler's totient of n", "Only the owner"), ("e", "The public number", "Everyone"), ("d", "The private number", "Only the owner"), ("m", "A block of plain text", "Sender and recipient"), ("c", "A block of ciphertext", "Everyone")]
    k.table(s, rows, (2.2, 5.2, 4.2))

    s = slide(None, "Blank"); s.shapes.add_picture(notes_picture(), 0, 0, prs.slide_width, prs.slide_height); del s.shapes[0]._element.nvPicPr.cNvPr.attrib["descr"]

    s = body("What to Remember", [("The public key locks, and the private key unlocks",), ("Anyone may know n and e, but p, q and d stay secret",), ("RSA is safe only while n is too large to factor",), ("RSA-2048 gives about 112 bits of security", dict(level=1)), ("RSA-1024 is no longer considered safe", dict(level=1))])
    picture(s, io.BytesIO(orn), 11.5, 5.75, 1.3)

    k.save(path)

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "rsa_sample.pptx"); build(out); print(out, out.stat().st_size, "bytes, ciphertext block", CIPHER)
