"""
Deterministic OpenXML Math (OMML <m:oMath> / <m:oMathPara>) to LaTeX Converter.

Engineered specifically for Temml Node.js compilation and NVDA MathCAT output,
handling real-world lecturer quirks (Unicode math alphanumerics, Cyrillic lookalikes,
NBSPs, nested scripts, delimiters, n-ary operators, matrices, and piecewise arrays).
"""

from __future__ import annotations

import re
import unicodedata
from typing import Iterable, Literal, Optional
from lxml import etree

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
M = f"{{{M_NS}}}"
NS = {"m": M_NS}

# Blackboard-bold / letterlike characters mapped BEFORE NFKD normalization
BLACKBOARD_MAP = {
    "\u2102": r"\mathbb{C}",  # ℂ
    "\u210d": r"\mathbb{H}",  # ℍ
    "\u2115": r"\mathbb{N}",  # ℕ
    "\u2119": r"\mathbb{P}",  # ℙ
    "\u211a": r"\mathbb{Q}",  # ℚ
    "\u211d": r"\mathbb{R}",  # ℝ
    "\u2124": r"\mathbb{Z}",  # ℤ
    "\u210e": "h",            # ℎ (Planck constant used as italic h)
    "\u2113": r"\ell",        # ℓ
    "\u2118": r"\wp",         # ℘
    "\u212f": "e",            # ℯ
    "\u2134": "o",            # ℴ
}

# Greek letters + Cyrillic lookalikes found in real lecture decks (e.g. Cyrillic Ф for \phi)
GREEK_AND_LOOKALIKE_MAP = {
    # Cyrillic lookalikes
    "\u0424": r"\phi ",  # Ф
    "\u0444": r"\phi ",  # ф
    "\u0410": "A",
    "\u0412": "B",
    "\u0415": "E",
    "\u041a": "K",
    "\u041c": "M",
    "\u041d": "H",
    "\u041e": "O",
    "\u0420": "P",
    "\u0421": "C",
    "\u0422": "T",
    "\u0425": "X",
    "\u0430": "a",
    "\u0435": "e",
    "\u043e": "o",
    "\u0440": "p",
    "\u0441": "c",
    "\u0445": "x",
    # Greek lowercase
    "α": r"\alpha ",
    "β": r"\beta ",
    "γ": r"\gamma ",
    "δ": r"\delta ",
    "ε": r"\varepsilon ",
    "ϵ": r"\epsilon ",
    "ζ": r"\zeta ",
    "η": r"\eta ",
    "θ": r"\theta ",
    "ϑ": r"\vartheta ",
    "ι": r"\iota ",
    "κ": r"\kappa ",
    "λ": r"\lambda ",
    "μ": r"\mu ",
    "ν": r"\nu ",
    "ξ": r"\xi ",
    "π": r"\pi ",
    "ϖ": r"\varpi ",
    "ρ": r"\rho ",
    "ϱ": r"\varrho ",
    "σ": r"\sigma ",
    "ς": r"\varsigma ",
    "τ": r"\tau ",
    "υ": r"\upsilon ",
    "φ": r"\phi ",
    "ϕ": r"\varphi ",
    "χ": r"\chi ",
    "ψ": r"\psi ",
    "ω": r"\omega ",
    # Greek uppercase (map ones without identical Latin glyphs to LaTeX commands)
    "Γ": r"\Gamma ",
    "Δ": r"\Delta ",
    "Θ": r"\Theta ",
    "Λ": r"\Lambda ",
    "Ξ": r"\Xi ",
    "Π": r"\Pi ",
    "Σ": r"\Sigma ",
    "Υ": r"\Upsilon ",
    "Φ": r"\Phi ",
    "Ψ": r"\Psi ",
    "Ω": r"\Omega ",
    "Α": "A",
    "Β": "B",
    "Ε": "E",
    "Ζ": "Z",
    "Η": "H",
    "Ι": "I",
    "Κ": "K",
    "Μ": "M",
    "Ν": "N",
    "Ο": "O",
    "Ρ": "P",
    "Τ": "T",
    "Χ": "X",
}

SYMBOL_MAP = {
    "\u00a0": " ",
    "\u2009": " ",
    "\u200a": " ",
    "\u202f": " ",
    "\u200b": "",
    "\u2212": "-",       # minus sign
    "\u2013": "-",       # en dash
    "\u2014": "-",       # em dash
    "≡": r"\equiv ",
    "≢": r"\not\equiv ",
    "≤": r"\le ",
    "≦": r"\le ",
    "≥": r"\ge ",
    "≧": r"\ge ",
    "≠": r"\ne ",
    "≈": r"\approx ",
    "≅": r"\cong ",
    "∼": r"\sim ",
    "≃": r"\simeq ",
    "∝": r"\propto ",
    "×": r"\times ",
    "÷": r"\div ",
    "±": r"\pm ",
    "∓": r"\mp ",
    "·": r"\cdot ",
    "⋅": r"\cdot ",
    "∗": r"*",
    "∘": r"\circ ",
    "∞": r"\infty ",
    "→": r"\to ",
    "←": r"\leftarrow ",
    "↔": r"\leftrightarrow ",
    "⇒": r"\Rightarrow ",
    "⇐": r"\Leftarrow ",
    "⇔": r"\Leftrightarrow ",
    "↦": r"\mapsto ",
    "∈": r"\in ",
    "∉": r"\notin ",
    "∋": r"\ni ",
    "⊂": r"\subset ",
    "⊃": r"\supset ",
    "⊆": r"\subseteq ",
    "⊇": r"\supseteq ",
    "∪": r"\cup ",
    "∩": r"\cap ",
    "∅": r"\emptyset ",
    "∀": r"\forall ",
    "∃": r"\exists ",
    "∄": r"\nexists ",
    "¬": r"\neg ",
    "∧": r"\land ",
    "∨": r"\lor ",
    "⊕": r"\oplus ",
    "⊗": r"\otimes ",
    "∂": r"\partial ",
    "∇": r"\nabla ",
    "…": r"\ldots ",
    "⋯": r"\cdots ",
    "⋮": r"\vdots ",
    "⋱": r"\ddots ",
    "′": "'",
    "″": "''",
    "°": r"^\circ ",
    "∠": r"\angle ",
    "⊥": r"\perp ",
    "∥": r"\parallel ",
    "∴": r"\therefore ",
    "∵": r"\because ",
    "⟨": r"\langle ",
    "⟩": r"\rangle ",
    "⌊": r"\lfloor ",
    "⌋": r"\rfloor ",
    "⌈": r"\lceil ",
    "⌉": r"\rceil ",
    "√": r"\sqrt{}",
    "∫": r"\int ",
    "∑": r"\sum ",
    "∏": r"\prod ",
    "%": r"\%",
    "#": r"\#",
    "$": r"\$",
    "&": r"\&",
    "~": r"\sim ",
}

NARY_MAP = {
    "∫": r"\int",
    "∬": r"\iint",
    "∭": r"\iiint",
    "∮": r"\oint",
    "∑": r"\sum",
    "∏": r"\prod",
    "∐": r"\coprod",
    "⋃": r"\bigcup",
    "⋂": r"\bigcap",
    "⋁": r"\bigvee",
    "⋀": r"\bigwedge",
    "⨁": r"\bigoplus",
    "⨂": r"\bigotimes",
}

ACCENT_MAP = {
    "^": r"\hat",
    "\u0302": r"\hat",
    "ˆ": r"\hat",
    "¯": r"\bar",
    "\u0304": r"\bar",
    "→": r"\vec",
    "\u20d7": r"\vec",
    "⃗": r"\vec",
    "˙": r"\dot",
    "\u0307": r"\dot",
    "¨": r"\ddot",
    "\u0308": r"\ddot",
    "~": r"\tilde",
    "\u0303": r"\tilde",
    "˜": r"\tilde",
    "˘": r"\breve",
    "\u0306": r"\breve",
}

DELIM_MAP = {
    "(": "(",
    ")": ")",
    "[": "[",
    "]": "]",
    "{": r"\{",
    "}": r"\}",
    "|": "|",
    "‖": r"\|",
    "∥": r"\|",
    "⟨": r"\langle ",
    "⟩": r"\rangle ",
    "〈": r"\langle ",
    "〉": r"\rangle ",
    "⌊": r"\lfloor ",
    "⌋": r"\rfloor ",
    "⌈": r"\lceil ",
    "⌉": r"\rceil ",
    "": ".",
}

KNOWN_FUNCTIONS = {
    "sin", "cos", "tan", "csc", "sec", "cot",
    "sinh", "cosh", "tanh", "arcsin", "arccos", "arctan",
    "log", "ln", "exp", "lim", "limsup", "liminf",
    "det", "dim", "ker", "deg", "gcd", "max", "min", "sup", "inf", "arg", "Pr",
}

OPERATOR_WORD_RE = re.compile(
    r"(?<!\\)\b(" + "|".join(sorted(KNOWN_FUNCTIONS, key=len, reverse=True)) + r"|mod)\b"
)


def _local(el: etree._Element) -> str:
    return etree.QName(el).localname


def _normalize_char(ch: str) -> str:
    if ch in BLACKBOARD_MAP:
        return BLACKBOARD_MAP[ch]
    if ch in SYMBOL_MAP:
        return SYMBOL_MAP[ch]
    if ch in GREEK_AND_LOOKALIKE_MAP:
        return GREEK_AND_LOOKALIKE_MAP[ch]

    cp = ord(ch)
    # Unicode Mathematical Alphanumeric Symbols (U+1D400 - U+1D7FF)
    if 0x1D400 <= cp <= 0x1D7FF:
        # Map bold/double-struck uppercase ASCII if needed, otherwise NFKD
        norm = unicodedata.normalize("NFKD", ch)
        out = []
        for nc in norm:
            if nc in GREEK_AND_LOOKALIKE_MAP:
                out.append(GREEK_AND_LOOKALIKE_MAP[nc])
            elif nc in SYMBOL_MAP:
                out.append(SYMBOL_MAP[nc])
            else:
                out.append(nc)
        return "".join(out)

    return ch


def normalize_math_text(text: str, is_normal_text: bool = False) -> str:
    """Normalize Unicode math runs and lecturer quirks into clean Temml LaTeX."""
    if not text:
        return ""

    # Normalize raw chars first
    normalized = "".join(_normalize_char(ch) for ch in text)

    # Collapse weird spaces
    normalized = re.sub(r"[ \t\r\n]+", " ", normalized)

    # Check if run is explicit non-math prose with <m:nor/> (e.g., "sat luas" or "units")
    stripped = normalized.strip()
    if is_normal_text and stripped:
        # Only wrap as \text{...} if it looks like multi-letter natural-language prose
        # and does NOT already contain LaTeX commands or pure punctuation/digits
        if (
            "\\" not in stripped
            and " " in stripped
            and re.search(r"[A-Za-z]{2,}\s+[A-Za-z]{2,}", stripped)
            and not re.match(r"^(mod|if|and|or)\b", stripped)
        ):
            safe_txt = stripped.replace("{", r"\{").replace("}", r"\}")
            lead = " " if normalized.startswith(" ") else ""
            trail = " " if normalized.endswith(" ") else ""
            return f"{lead}\\text{{{safe_txt}}}{trail}"

    # Replace standalone math operator words like `mod` or `sin`
    def _replace_op(match: re.Match) -> str:
        word = match.group(1)
        if word == "mod":
            return r"\operatorname{mod} "
        return f"\\{word} "

    normalized = OPERATOR_WORD_RE.sub(_replace_op, normalized)
    return normalized


def _needs_braces(base: str) -> bool:
    """Return True if base must be braced before appending ^ or _ to avoid Temml errors."""
    b = base.strip()
    if not b:
        return True
    if len(b) == 1 and b.isalnum():
        return False
    if re.fullmatch(r"\\[A-Za-z]+", b):
        return False
    if b.startswith(r"\left") and (b.endswith(r"\right)") or b.endswith(r"\right]") or b.endswith(r"\right\}") or b.endswith(r"\right|") or b.endswith(r"\right.")):
        return False
    return True


def _wrap_base(base: str) -> str:
    b = base.strip()
    if not b:
        return "{}"
    if _needs_braces(b):
        return f"{{{b}}}"
    return b


def _child_text(el: etree._Element, tag_name: str) -> str:
    child = el.find(f"m:{tag_name}", NS)
    if child is None:
        return ""
    return _convert_children(child).strip()


def _convert_children(el: etree._Element) -> str:
    parts = []
    for child in el:
        if not isinstance(child.tag, str):
            continue
        parts.append(_convert_node(child))
    return "".join(parts)


def _convert_node(el: etree._Element) -> str:
    name = _local(el)

    # Ignore formatting metadata nodes
    if name in ("ctrlPr", "rPr", "fPr", "sSupPr", "sSubPr", "sSubSupPr", "sPrePr",
                "naryPr", "radPr", "dPr", "mPr", "eqArrPr", "funcPr", "limLowPr",
                "limUppPr", "accPr", "barPr", "groupChrPr", "borderBoxPr", "boxPr",
                "phantPr", "oMathParaPr", "argPr"):
        return ""

    if name in ("oMath", "oMathPara", "e", "num", "den", "sub", "sup", "deg", "lim", "fName", "box", "phant"):
        return _convert_children(el)

    if name == "r":
        r_pr = el.find("m:rPr", NS)
        is_nor = r_pr is not None and r_pr.find("m:nor", NS) is not None
        raw = "".join(t.text or "" for t in el.findall("m:t", NS))
        return normalize_math_text(raw, is_normal_text=is_nor)

    if name == "f":
        f_pr = el.find("m:fPr", NS)
        ftype_el = f_pr.find("m:type", NS) if f_pr is not None else None
        ftype = ftype_el.get(f"{M}val", "bar") if ftype_el is not None else "bar"
        num = _child_text(el, "num")
        den = _child_text(el, "den")
        if ftype == "noBar":
            return f"\\binom{{{num}}}{{{den}}}"
        if ftype == "lin":
            return f"{num}/{den}"
        return f"\\frac{{{num}}}{{{den}}}"

    if name == "sSup":
        base = _child_text(el, "e")
        sup = _child_text(el, "sup")
        if not sup:
            return base
        return f"{_wrap_base(base)}^{{{sup}}}"

    if name == "sSub":
        base = _child_text(el, "e")
        sub = _child_text(el, "sub")
        if not sub:
            return base
        return f"{_wrap_base(base)}_{{{sub}}}"

    if name == "sSubSup":
        base = _child_text(el, "e")
        sub = _child_text(el, "sub")
        sup = _child_text(el, "sup")
        wrapped = _wrap_base(base)
        res = wrapped
        if sub:
            res += f"_{{{sub}}}"
        if sup:
            res += f"^{{{sup}}}"
        return res

    if name == "sPre":
        base = _child_text(el, "e")
        sub = _child_text(el, "sub")
        sup = _child_text(el, "sup")
        prefix = "{}"
        if sub:
            prefix += f"_{{{sub}}}"
        if sup:
            prefix += f"^{{{sup}}}"
        return f"{prefix}{_wrap_base(base)}"

    if name == "nary":
        nary_pr = el.find("m:naryPr", NS)
        chr_el = nary_pr.find("m:chr", NS) if nary_pr is not None else None
        chr_val = chr_el.get(f"{M}val", "∫") if chr_el is not None else "∫"
        cmd = NARY_MAP.get(chr_val, r"\int")

        sub_hide = nary_pr is not None and (
            nary_pr.find("m:subHide", NS) is not None
            and nary_pr.find("m:subHide", NS).get(f"{M}val", "1") == "1"
        )
        sup_hide = nary_pr is not None and (
            nary_pr.find("m:supHide", NS) is not None
            and nary_pr.find("m:supHide", NS).get(f"{M}val", "1") == "1"
        )

        sub = "" if sub_hide else _child_text(el, "sub")
        sup = "" if sup_hide else _child_text(el, "sup")
        body = _child_text(el, "e")

        parts = [cmd]
        if sub:
            parts.append(f"_{{{sub}}}")
        if sup:
            parts.append(f"^{{{sup}}}")
        if body:
            parts.append(f" {body}")
        return "".join(parts)

    if name == "rad":
        rad_pr = el.find("m:radPr", NS)
        deg_hide = rad_pr is not None and (
            rad_pr.find("m:degHide", NS) is not None
            and rad_pr.find("m:degHide", NS).get(f"{M}val", "1") == "1"
        )
        deg = "" if deg_hide else _child_text(el, "deg")
        body = _child_text(el, "e")
        if deg:
            return f"\\sqrt[{deg}]{{{body}}}"
        return f"\\sqrt{{{body}}}"

    if name == "d":
        d_pr = el.find("m:dPr", NS)
        beg_el = d_pr.find("m:begChr", NS) if d_pr is not None else None
        end_el = d_pr.find("m:endChr", NS) if d_pr is not None else None
        sep_el = d_pr.find("m:sepChr", NS) if d_pr is not None else None

        beg_raw = "(" if beg_el is None else beg_el.get(f"{M}val", "")
        end_raw = ")" if end_el is None else end_el.get(f"{M}val", "")
        sep_raw = "|" if sep_el is None else sep_el.get(f"{M}val", "")

        e_nodes = el.findall("m:e", NS)
        sep_tex = f" {DELIM_MAP.get(sep_raw, sep_raw)} " if sep_raw else " "
        body = sep_tex.join(_convert_children(e).strip() for e in e_nodes)

        if beg_raw == "" and end_raw == "":
            return body

        beg_tex = DELIM_MAP.get(beg_raw, beg_raw) or "."
        end_tex = DELIM_MAP.get(end_raw, end_raw) or "."
        return f"\\left{beg_tex} {body} \\right{end_tex}"

    if name == "m":
        rows = []
        for mr in el.findall("m:mr", NS):
            cells = [_convert_children(e).strip() for e in mr.findall("m:e", NS)]
            rows.append(" & ".join(cells))
        return r"\begin{matrix} " + r" \\ ".join(rows) + r" \end{matrix}"

    if name == "eqArr":
        lines = [_convert_children(e).strip() for e in el.findall("m:e", NS)]
        lines = [ln for ln in lines if ln]
        if len(lines) <= 1:
            return lines[0] if lines else ""
        return r"\begin{aligned} " + r" \\ ".join(lines) + r" \end{aligned}"

    if name == "func":
        fname = _child_text(el, "fName")
        body = _child_text(el, "e")
        # Clean leading backslash if OPERATOR_WORD_RE already prefixed it
        clean_fn = fname.lstrip("\\").strip()
        if clean_fn in KNOWN_FUNCTIONS:
            return f"\\{clean_fn} {body}"
        if fname.startswith("\\"):
            return f"{fname} {body}"
        return f"\\operatorname{{{clean_fn}}} {body}"

    if name == "limLow":
        body = _child_text(el, "e")
        lim = _child_text(el, "lim")
        if body.strip() in ("lim", r"\lim"):
            return f"\\lim_{{{lim}}}"
        return f"\\underset{{{lim}}}{{{body}}}"

    if name == "limUpp":
        body = _child_text(el, "e")
        lim = _child_text(el, "lim")
        return f"\\overset{{{lim}}}{{{body}}}"

    if name == "acc":
        acc_pr = el.find("m:accPr", NS)
        chr_el = acc_pr.find("m:chr", NS) if acc_pr is not None else None
        chr_val = chr_el.get(f"{M}val", "^") if chr_el is not None else "^"
        cmd = ACCENT_MAP.get(chr_val, r"\hat")
        body = _child_text(el, "e")
        return f"{cmd}{{{body}}}"

    if name == "bar":
        bar_pr = el.find("m:barPr", NS)
        pos_el = bar_pr.find("m:pos", NS) if bar_pr is not None else None
        pos = pos_el.get(f"{M}val", "top") if pos_el is not None else "top"
        body = _child_text(el, "e")
        if pos == "bot":
            return f"\\underline{{{body}}}"
        return f"\\overline{{{body}}}"

    if name == "groupChr":
        grp_pr = el.find("m:groupChrPr", NS)
        pos_el = grp_pr.find("m:pos", NS) if grp_pr is not None else None
        pos = pos_el.get(f"{M}val", "bot") if pos_el is not None else "bot"
        body = _child_text(el, "e")
        if pos == "top":
            return f"\\overbrace{{{body}}}"
        return f"\\underbrace{{{body}}}"

    if name == "borderBox":
        body = _child_text(el, "e")
        return f"\\boxed{{{body}}}"

    # Fallback: traverse children
    return _convert_children(el)


def _post_process_latex(latex: str) -> str:
    s = latex.strip()
    # Collapse excess spaces while keeping command separators intact
    s = re.sub(r"\s{2,}", " ", s)
    # Remove stray spaces before punctuation
    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    # Clean empty script artifacts if any
    s = s.replace("^{}", "").replace("_{}", "")
    return s.strip()


def omml_to_latex(omml_element: etree._Element) -> str:
    """Convert an lxml OMML (<m:oMath> or <m:oMathPara>) element into clean Temml LaTeX."""
    raw = _convert_node(omml_element)
    return _post_process_latex(raw)


def classify_formula_complexity(
    latex: str, is_block: bool
) -> Literal["simple_inline", "expression"]:
    """Classify complexity for Dev A UI grouping while maintaining ADR-004 per-item approval."""
    if is_block:
        return "expression"
    s = latex.strip()
    if len(s) > 3:
        return "expression"
    if any(tok in s for tok in ("\\", "^", "_", "=", "<", ">", "+", "-", "*", "/")):
        return "expression"
    return "simple_inline"
