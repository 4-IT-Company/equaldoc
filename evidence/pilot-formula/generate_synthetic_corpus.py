"""
Generates 100% original, copyright-safe synthetic STEM assets for Equadoc Semifinal:
1. evidence/pilot-formula/artifacts/synthetic_stem_demo.pptx (10 slides)
2. evidence/pilot-formula/artifacts/synthetic_stem_demo.pdf (counterpart with bitmap/corrupted math)
3. evidence/pilot-formula/benchmark_50_equations.json (55 diverse STEM OMML equations for F-18)
"""

from __future__ import annotations

import io
import json
import zipfile
from pathlib import Path
import pymupdf
from lxml import etree
from PIL import Image, ImageDraw
from pptx import Presentation
from pptx.util import Inches, Pt

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006"
A14_NS = "http://schemas.microsoft.com/office/drawing/2010/main"
P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def _omml_wrap(inner: str) -> str:
    return f'<m:oMath xmlns:m="{M_NS}" xmlns:a="{A_NS}">{inner}</m:oMath>'


def _make_diagram(title: str, boxes: list[str], color: tuple[int, int, int]) -> bytes:
    img = Image.new("RGB", (760, 420), (248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.rectangle([16, 16, 744, 404], outline=color, width=3)
    draw.text((36, 32), title, fill=(15, 23, 42))
    x = 40
    for idx, label in enumerate(boxes):
        draw.rectangle([x, 140, x + 190, 250], fill=(226, 232, 240), outline=color, width=2)
        draw.text((x + 16, 185), label, fill=(15, 23, 42))
        if idx < len(boxes) - 1:
            draw.line([x + 190, 195, x + 240, 195], fill=color, width=3)
        x += 240
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_logo() -> bytes:
    img = Image.new("RGB", (120, 60), (37, 99, 235))
    draw = ImageDraw.Draw(img)
    draw.text((16, 22), "EQUADOC", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def build_benchmark_equations() -> list[dict]:
    """Build 55 diverse STEM OMML equations covering 5 disciplines."""
    specs = [
        # Calculus & Analysis (12)
        ("calc_01", "Calculus", r"<m:nary><m:naryPr><m:chr m:val='∫'/></m:naryPr><m:sub><m:r><m:t>0</m:t></m:r></m:sub><m:sup><m:r><m:t>1</m:t></m:r></m:sup><m:e><m:r><m:t>3x dx</m:t></m:r></m:e></m:nary><m:r><m:t>=</m:t></m:r><m:f><m:num><m:r><m:t>3</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f>"),
        ("calc_02", "Calculus", r"<m:r><m:t>L=</m:t></m:r><m:nary><m:naryPr><m:chr m:val='∫'/></m:naryPr><m:sub><m:r><m:t>1</m:t></m:r></m:sub><m:sup><m:r><m:t>3</m:t></m:r></m:sup><m:e><m:d><m:e><m:r><m:t>4-</m:t></m:r><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:e></m:d><m:r><m:t>dx=</m:t></m:r><m:f><m:num><m:r><m:t>19</m:t></m:r></m:num><m:den><m:r><m:t>6</m:t></m:r></m:den></m:f></m:e></m:nary>"),
        ("calc_03", "Calculus", r"<m:r><m:t>V=π</m:t></m:r><m:nary><m:naryPr><m:chr m:val='∫'/></m:naryPr><m:sub><m:r><m:t>-1</m:t></m:r></m:sub><m:sup><m:r><m:t>0</m:t></m:r></m:sup><m:e><m:sSup><m:e><m:d><m:e><m:r><m:t>2x</m:t></m:r></m:e></m:d></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>dx</m:t></m:r></m:e></m:nary>"),
        ("calc_04", "Calculus", r"<m:limLow><m:e><m:r><m:t>lim</m:t></m:r></m:e><m:lim><m:r><m:t>x→0</m:t></m:r></m:lim></m:limLow><m:f><m:num><m:func><m:fName><m:r><m:t>sin</m:t></m:r></m:fName><m:e><m:r><m:t>x</m:t></m:r></m:e></m:func></m:num><m:den><m:r><m:t>x</m:t></m:r></m:den></m:f><m:r><m:t>=1</m:t></m:r>"),
        ("calc_05", "Calculus", r"<m:f><m:num><m:r><m:t>dy</m:t></m:r></m:num><m:den><m:r><m:t>dx</m:t></m:r></m:den></m:f><m:r><m:t>=3</m:t></m:r><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>+2x-1</m:t></m:r>"),
        ("calc_06", "Calculus", r"<m:f><m:num><m:r><m:t>∂f</m:t></m:r></m:num><m:den><m:r><m:t>∂x</m:t></m:r></m:den></m:f><m:r><m:t>+</m:t></m:r><m:f><m:num><m:r><m:t>∂f</m:t></m:r></m:num><m:den><m:r><m:t>∂y</m:t></m:r></m:den></m:f><m:r><m:t>=0</m:t></m:r>"),
        ("calc_07", "Calculus", r"<m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>n=0</m:t></m:r></m:sub><m:sup><m:r><m:t>∞</m:t></m:r></m:sup><m:e><m:f><m:num><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>n</m:t></m:r></m:sup></m:sSup></m:num><m:den><m:r><m:t>n!</m:t></m:r></m:den></m:f></m:e></m:nary><m:r><m:t>=</m:t></m:r><m:sSup><m:e><m:r><m:t>e</m:t></m:r></m:e><m:sup><m:r><m:t>x</m:t></m:r></m:sup></m:sSup>"),
        ("calc_08", "Calculus", r"<m:r><m:t>r=</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>+</m:t></m:r><m:sSup><m:e><m:r><m:t>y</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:e></m:rad>"),
        ("calc_09", "Calculus", r"<m:r><m:t>A=</m:t></m:r><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f><m:nary><m:naryPr><m:chr m:val='∫'/></m:naryPr><m:sub><m:r><m:t>α</m:t></m:r></m:sub><m:sup><m:r><m:t>β</m:t></m:r></m:sup><m:e><m:sSup><m:e><m:r><m:t>r</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>dθ</m:t></m:r></m:e></m:nary>"),
        ("calc_10", "Calculus", r"<m:nary><m:naryPr><m:chr m:val='∬'/></m:naryPr><m:sub><m:r><m:t>D</m:t></m:r></m:sub><m:sup><m:r><m:t></m:t></m:r></m:sup><m:e><m:r><m:t>f(x,y)dA</m:t></m:r></m:e></m:nary>"),
        ("calc_11", "Calculus", r"<m:nary><m:naryPr><m:chr m:val='∮'/></m:naryPr><m:sub><m:r><m:t>C</m:t></m:r></m:sub><m:sup><m:r><m:t></m:t></m:r></m:sup><m:e><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>F</m:t></m:r></m:e></m:acc><m:r><m:t>·d</m:t></m:r><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>r</m:t></m:r></m:e></m:acc></m:e></m:nary>"),
        ("calc_12", "Calculus", r"<m:r><m:t>f(x)=</m:t></m:r><m:d><m:dPr><m:begChr m:val='{'/><m:endChr m:val=''/></m:dPr><m:e><m:eqArr><m:e><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>, x≥0</m:t></m:r></m:e><m:e><m:r><m:t>-x, x&lt;0</m:t></m:r></m:e></m:eqArr></m:e></m:d>"),

        # Cryptography & Discrete Math (15)
        ("crypto_01", "Cryptography", r"<m:sSup><m:e><m:r><m:t>𝑎</m:t></m:r></m:e><m:sup><m:r><m:rPr><m:nor/></m:rPr><m:t>Ф(n)</m:t></m:r></m:sup></m:sSup><m:r><m:t>≡1</m:t></m:r><m:d><m:e><m:r><m:t>𝑚𝑜𝑑 𝑛</m:t></m:r></m:e></m:d>"),
        ("crypto_02", "Cryptography", r"<m:r><m:t>𝑑=</m:t></m:r><m:f><m:num><m:r><m:t>1+k Ф(n)</m:t></m:r></m:num><m:den><m:r><m:t>𝑒</m:t></m:r></m:den></m:f>"),
        ("crypto_03", "Cryptography", r"<m:sSub><m:e><m:r><m:t>𝑐</m:t></m:r></m:e><m:sub><m:r><m:t>𝑖</m:t></m:r></m:sub></m:sSub><m:r><m:t>≡</m:t></m:r><m:sSubSup><m:e><m:r><m:t>𝑚</m:t></m:r></m:e><m:sub><m:r><m:t>𝑖</m:t></m:r></m:sub><m:sup><m:r><m:t>𝑒</m:t></m:r></m:sup></m:sSubSup><m:r><m:t> 𝑚𝑜𝑑 𝑛</m:t></m:r>"),
        ("crypto_04", "Cryptography", r"<m:sSub><m:e><m:r><m:t>𝑚</m:t></m:r></m:e><m:sub><m:r><m:t>𝑖</m:t></m:r></m:sub></m:sSub><m:r><m:t>≡</m:t></m:r><m:sSubSup><m:e><m:r><m:t>𝑐</m:t></m:r></m:e><m:sub><m:r><m:t>𝑖</m:t></m:r></m:sub><m:sup><m:r><m:t>𝑑</m:t></m:r></m:sup></m:sSubSup><m:r><m:t> 𝑚𝑜𝑑 𝑛</m:t></m:r>"),
        ("crypto_05", "Cryptography", r"<m:r><m:t>n=p·q</m:t></m:r>"),
        ("crypto_06", "Cryptography", r"<m:r><m:t>ϕ(n)=(p-1)(q-1)</m:t></m:r>"),
        ("crypto_07", "Cryptography", r"<m:r><m:t>gcd(e,ϕ(n))=1</m:t></m:r>"),
        ("crypto_08", "Cryptography", r"<m:r><m:t>y=</m:t></m:r><m:sSup><m:e><m:r><m:t>g</m:t></m:r></m:e><m:sup><m:r><m:t>x</m:t></m:r></m:sup></m:sSup><m:r><m:t> mod p</m:t></m:r>"),
        ("crypto_09", "Cryptography", r"<m:r><m:t>K=</m:t></m:r><m:sSup><m:e><m:sSup><m:e><m:r><m:t>g</m:t></m:r></m:e><m:sup><m:r><m:t>a</m:t></m:r></m:sup></m:sSup></m:e><m:sup><m:r><m:t>b</m:t></m:r></m:sup></m:sSup><m:r><m:t> mod p</m:t></m:r>"),
        ("crypto_10", "Cryptography", r"<m:sSup><m:e><m:r><m:t>2</m:t></m:r></m:e><m:sup><m:r><m:t>128</m:t></m:r></m:sup></m:sSup><m:r><m:t>=3.4×10</m:t></m:r><m:sSup><m:e><m:r><m:t>38</m:t></m:r></m:e><m:sup><m:r><m:t></m:t></m:r></m:sup></m:sSup>"),
        ("crypto_11", "Cryptography", r"<m:sSub><m:e><m:r><m:t>C</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>=</m:t></m:r><m:sSub><m:e><m:r><m:t>P</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>⊕</m:t></m:r><m:sSub><m:e><m:r><m:t>K</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub>"),
        ("crypto_12", "Cryptography", r"<m:r><m:t>∀a∈ℤ, ∃b∈ℤ: a+b≡0 (mod n)</m:t></m:r>"),
        ("crypto_13", "Cryptography", r"<m:f><m:fPr><m:type m:val='noBar'/></m:fPr><m:num><m:r><m:t>n</m:t></m:r></m:num><m:den><m:r><m:t>k</m:t></m:r></m:den></m:f><m:r><m:t>=</m:t></m:r><m:f><m:num><m:r><m:t>n!</m:t></m:r></m:num><m:den><m:r><m:t>k!(n-k)!</m:t></m:r></m:den></m:f>"),
        ("crypto_14", "Cryptography", r"<m:r><m:t>H(m)∈{0,1}</m:t></m:r>"),
        ("crypto_15", "Cryptography", r"<m:r><m:t>S(x)=M·</m:t></m:r><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>-1</m:t></m:r></m:sup></m:sSup><m:r><m:t>⊕c</m:t></m:r>"),

        # Linear Algebra (10)
        ("linalg_01", "Linear Algebra", r"<m:r><m:t>A=</m:t></m:r><m:d><m:dPr><m:begChr m:val='['/><m:endChr m:val=']'/></m:dPr><m:e><m:m><m:mr><m:e><m:sSub><m:e><m:r><m:t>a</m:t></m:r></m:e><m:sub><m:r><m:t>11</m:t></m:r></m:sub></m:sSub></m:e><m:e><m:sSub><m:e><m:r><m:t>a</m:t></m:r></m:e><m:sub><m:r><m:t>12</m:t></m:r></m:sub></m:sSub></m:e></m:mr><m:mr><m:e><m:sSub><m:e><m:r><m:t>a</m:t></m:r></m:e><m:sub><m:r><m:t>21</m:t></m:r></m:sub></m:sSub></m:e><m:e><m:sSub><m:e><m:r><m:t>a</m:t></m:r></m:e><m:sub><m:r><m:t>22</m:t></m:r></m:sub></m:sSub></m:e></m:mr></m:m></m:e></m:d>"),
        ("linalg_02", "Linear Algebra", r"<m:r><m:t>det(A-λI)=0</m:t></m:r>"),
        ("linalg_03", "Linear Algebra", r"<m:d><m:dPr><m:begChr m:val='‖'/><m:endChr m:val='‖'/></m:dPr><m:e><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>x</m:t></m:r></m:e></m:acc></m:e></m:d><m:r><m:t>=</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>i=1</m:t></m:r></m:sub><m:sup><m:r><m:t>n</m:t></m:r></m:sup><m:e><m:sSubSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSubSup></m:e></m:nary></m:e></m:rad>"),
        ("linalg_04", "Linear Algebra", r"<m:d><m:dPr><m:begChr m:val='⟨'/><m:endChr m:val='⟩'/><m:sepChr m:val=','/></m:dPr><m:e><m:r><m:t>u</m:t></m:r></m:e><m:e><m:r><m:t>v</m:t></m:r></m:e></m:d><m:r><m:t>=</m:t></m:r><m:sSup><m:e><m:r><m:t>u</m:t></m:r></m:e><m:sup><m:r><m:t>T</m:t></m:r></m:sup></m:sSup><m:r><m:t>v</m:t></m:r>"),
        ("linalg_05", "Linear Algebra", r"<m:r><m:t>A=UΣ</m:t></m:r><m:sSup><m:e><m:r><m:t>V</m:t></m:r></m:e><m:sup><m:r><m:t>T</m:t></m:r></m:sup></m:sSup>"),
        ("linalg_06", "Linear Algebra", r"<m:r><m:t>x∈ℝ</m:t></m:r><m:sSup><m:e><m:r><m:t></m:t></m:r></m:e><m:sup><m:r><m:t>n</m:t></m:r></m:sup></m:sSup>"),
        ("linalg_07", "Linear Algebra", r"<m:acc><m:accPr><m:chr m:val='^'/></m:accPr><m:e><m:r><m:t>β</m:t></m:r></m:e></m:acc><m:r><m:t>=</m:t></m:r><m:sSup><m:e><m:d><m:e><m:sSup><m:e><m:r><m:t>X</m:t></m:r></m:e><m:sup><m:r><m:t>T</m:t></m:r></m:sup></m:sSup><m:r><m:t>X</m:t></m:r></m:e></m:d></m:e><m:sup><m:r><m:t>-1</m:t></m:r></m:sup></m:sSup><m:sSup><m:e><m:r><m:t>X</m:t></m:r></m:e><m:sup><m:r><m:t>T</m:t></m:r></m:sup></m:sSup><m:r><m:t>y</m:t></m:r>"),
        ("linalg_08", "Linear Algebra", r"<m:r><m:t>tr(AB)=tr(BA)</m:t></m:r>"),
        ("linalg_09", "Linear Algebra", r"<m:r><m:t>Ax=λx, x≠0</m:t></m:r>"),
        ("linalg_10", "Linear Algebra", r"<m:bar><m:barPr><m:pos m:val='top'/></m:barPr><m:e><m:r><m:t>z</m:t></m:r></m:e></m:bar><m:r><m:t>·z=|z|</m:t></m:r><m:sSup><m:e><m:r><m:t></m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup>"),

        # Probability & Statistics (9)
        ("prob_01", "Probability", r"<m:r><m:t>P(A|B)=</m:t></m:r><m:f><m:num><m:r><m:t>P(B|A)P(A)</m:t></m:r></m:num><m:den><m:r><m:t>P(B)</m:t></m:r></m:den></m:f>"),
        ("prob_02", "Probability", r"<m:r><m:t>E[X]=</m:t></m:r><m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>i=1</m:t></m:r></m:sub><m:sup><m:r><m:t>n</m:t></m:r></m:sup><m:e><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:sSub><m:e><m:r><m:t>p</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub></m:e></m:nary>"),
        ("prob_03", "Probability", r"<m:r><m:t>Var(X)=E[</m:t></m:r><m:sSup><m:e><m:r><m:t>X</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>]-</m:t></m:r><m:sSup><m:e><m:d><m:e><m:r><m:t>E[X]</m:t></m:r></m:e></m:d></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup>"),
        ("prob_04", "Probability", r"<m:r><m:t>f(x)=</m:t></m:r><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>σ</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:r><m:t>2π</m:t></m:r></m:e></m:rad></m:den></m:f><m:func><m:fName><m:r><m:t>exp</m:t></m:r></m:fName><m:e><m:d><m:e><m:r><m:t>-</m:t></m:r><m:f><m:num><m:sSup><m:e><m:d><m:e><m:r><m:t>x-μ</m:t></m:r></m:e></m:d></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:num><m:den><m:r><m:t>2</m:t></m:r><m:sSup><m:e><m:r><m:t>σ</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:den></m:f></m:e></m:d></m:e></m:func>"),
        ("prob_05", "Probability", r"<m:acc><m:accPr><m:chr m:val='¯'/></m:accPr><m:e><m:r><m:t>x</m:t></m:r></m:e></m:acc><m:r><m:t>=</m:t></m:r><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>n</m:t></m:r></m:den></m:f><m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>i=1</m:t></m:r></m:sub><m:sup><m:r><m:t>n</m:t></m:r></m:sup><m:e><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub></m:e></m:nary>"),
        ("prob_06", "Probability", r"<m:r><m:t>σ=</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:f><m:num><m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>i=1</m:t></m:r></m:sub><m:sup><m:r><m:t>N</m:t></m:r></m:sup><m:e><m:sSup><m:e><m:d><m:e><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>-μ</m:t></m:r></m:e></m:d></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:e></m:nary></m:num><m:den><m:r><m:t>N</m:t></m:r></m:den></m:f></m:e></m:rad>"),
        ("prob_07", "Probability", r"<m:r><m:t>H(X)=-</m:t></m:r><m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub><m:r><m:t>i</m:t></m:r></m:sub><m:sup><m:r><m:t></m:t></m:r></m:sup><m:e><m:r><m:t>p(</m:t></m:r><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>) log</m:t></m:r><m:sSub><m:e><m:r><m:t>2</m:t></m:r></m:e><m:sub><m:r><m:t></m:t></m:r></m:sub></m:sSub><m:r><m:t>p(</m:t></m:r><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>)</m:t></m:r></m:e></m:nary>"),
        ("prob_08", "Probability", r"<m:r><m:t>L(θ)=</m:t></m:r><m:nary><m:naryPr><m:chr m:val='∏'/></m:naryPr><m:sub><m:r><m:t>i=1</m:t></m:r></m:sub><m:sup><m:r><m:t>n</m:t></m:r></m:sup><m:e><m:r><m:t>f(</m:t></m:r><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub><m:r><m:t>;θ)</m:t></m:r></m:e></m:nary>"),
        ("prob_09", "Probability", r"<m:r><m:t>P(X≤k)≥1-</m:t></m:r><m:f><m:num><m:r><m:t>E[X]</m:t></m:r></m:num><m:den><m:r><m:t>k</m:t></m:r></m:den></m:f>"),

        # Physics & Electrical Engineering (9)
        ("phys_01", "Physics", r"<m:r><m:t>E=m</m:t></m:r><m:sSup><m:e><m:r><m:t>c</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup>"),
        ("phys_02", "Physics", r"<m:r><m:t>F=G</m:t></m:r><m:f><m:num><m:sSub><m:e><m:r><m:t>m</m:t></m:r></m:e><m:sub><m:r><m:t>1</m:t></m:r></m:sub></m:sSub><m:sSub><m:e><m:r><m:t>m</m:t></m:r></m:e><m:sub><m:r><m:t>2</m:t></m:r></m:sub></m:sSub></m:num><m:den><m:sSup><m:e><m:r><m:t>r</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:den></m:f>"),
        ("phys_03", "Physics", r"<m:r><m:t>∇·</m:t></m:r><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>E</m:t></m:r></m:e></m:acc><m:r><m:t>=</m:t></m:r><m:f><m:num><m:r><m:t>ρ</m:t></m:r></m:num><m:den><m:sSub><m:e><m:r><m:t>ε</m:t></m:r></m:e><m:sub><m:r><m:t>0</m:t></m:r></m:sub></m:sSub></m:den></m:f>"),
        ("phys_04", "Physics", r"<m:r><m:t>∇×</m:t></m:r><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>B</m:t></m:r></m:e></m:acc><m:r><m:t>=</m:t></m:r><m:sSub><m:e><m:r><m:t>μ</m:t></m:r></m:e><m:sub><m:r><m:t>0</m:t></m:r></m:sub></m:sSub><m:acc><m:accPr><m:chr m:val='→'/></m:accPr><m:e><m:r><m:t>J</m:t></m:r></m:e></m:acc><m:r><m:t>+</m:t></m:r><m:sSub><m:e><m:r><m:t>μ</m:t></m:r></m:e><m:sub><m:r><m:t>0</m:t></m:r></m:sub></m:sSub><m:sSub><m:e><m:r><m:t>ε</m:t></m:r></m:e><m:sub><m:r><m:t>0</m:t></m:r></m:sub></m:sSub><m:f><m:num><m:r><m:t>∂E</m:t></m:r></m:num><m:den><m:r><m:t>∂t</m:t></m:r></m:den></m:f>"),
        ("phys_05", "Physics", r"<m:r><m:t>Z=R+j</m:t></m:r><m:d><m:e><m:r><m:t>ωL-</m:t></m:r><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>ωC</m:t></m:r></m:den></m:f></m:e></m:d>"),
        ("phys_06", "Physics", r"<m:r><m:t>T=2π</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:f><m:num><m:r><m:t>l</m:t></m:r></m:num><m:den><m:r><m:t>g</m:t></m:r></m:den></m:f></m:e></m:rad>"),
        ("phys_07", "Physics", r"<m:sSub><m:e><m:r><m:t>v</m:t></m:r></m:e><m:sub><m:r><m:t>rms</m:t></m:r></m:sub></m:sSub><m:r><m:t>=</m:t></m:r><m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:e><m:f><m:num><m:r><m:t>3RT</m:t></m:r></m:num><m:den><m:r><m:t>M</m:t></m:r></m:den></m:f></m:e></m:rad>"),
        ("phys_08", "Physics", r"<m:r><m:t>iℏ</m:t></m:r><m:f><m:num><m:r><m:t>∂ψ</m:t></m:r></m:num><m:den><m:r><m:t>∂t</m:t></m:r></m:den></m:f><m:r><m:t>=</m:t></m:r><m:acc><m:accPr><m:chr m:val='^'/></m:accPr><m:e><m:r><m:t>H</m:t></m:r></m:e></m:acc><m:r><m:t>ψ</m:t></m:r>"),
        ("phys_09", "Physics", r"<m:r><m:t>λ=</m:t></m:r><m:f><m:num><m:r><m:t>ℎ</m:t></m:r></m:num><m:den><m:r><m:t>p</m:t></m:r></m:den></m:f>"),
    ]
    return [
        {"id": eq_id, "domain": domain, "omml_xml": _omml_wrap(inner)}
        for eq_id, domain, inner in specs
    ]


def build_synthetic_pptx(out_path: Path, eq_specs: list[dict]) -> None:
    prs = Presentation()
    prs.slide_width = Inches(10)
    prs.slide_height = Inches(7.5)

    logo = _make_logo()
    calc_diag = _make_diagram("Area Between y = 3x and y = 4 - x^2", ["Curve f(x)", "Intersection", "Integral Area"], (37, 99, 235))
    rsa_diag = _make_diagram("RSA Asymmetric Key Exchange Flow", ["KeyGen (p, q)", "Encrypt m^e mod n", "Decrypt c^d mod n"], (16, 185, 129))
    iot_diag = _make_diagram("ESP32 Sensor Telemetry Pipeline", ["DHT22 Sensor", "MQTT Broker", "FastAPI Ingest"], (234, 88, 12))

    # 10 synthetic slides
    slides_meta = [
        ("Equadoc STEM Accessibility Demo", "Original synthetic courseware covering Calculus, Cryptography, and Embedded Systems.", None),
        ("Calculus: Definite Integral Area", "Computing bounded region area between two curves:", calc_diag),
        ("Calculus: Volume of Revolution", "Disk and washer integration formulas:", None),
        ("Cryptography: Euler's Theorem & RSA", "Modular exponentiation foundations:", rsa_diag),
        ("Cryptography: Private Key & Decryption", "Computing modular inverse d from totient:", None),
        ("Discrete Math: Diffie-Hellman Key Agreement", "Shared secret derivation over prime field:", None),  # Will strip title on slide 6!
        ("Linear Algebra: Matrix Eigenvalues", "Characteristic polynomial and L2 norm:", None),
        ("Probability: Bayes & Normal Distribution", "Conditional probability and Gaussian PDF:", None),
        ("Embedded IoT Telemetry Architecture", "", iot_diag),  # Missing body text test
        ("STEM Methods Comparison Table", "Overview of remediation pipelines:", None),
    ]

    for idx, (title, body, diag) in enumerate(slides_meta, start=1):
        layout = prs.slide_layouts[6] if idx == 6 else prs.slide_layouts[1]
        slide = prs.slides.add_slide(layout)
        if idx != 6:
            slide.shapes.title.text = title
            if len(slide.placeholders) > 1:
                slide.placeholders[1].text = body
        else:
            tb = slide.shapes.add_textbox(Inches(0.6), Inches(0.4), Inches(8.8), Inches(0.9))
            r = tb.text_frame.paragraphs[0].add_run()
            r.text = title
            r.font.size = Pt(28)

        # Add repeated logo on every slide (10/10 -> suggested_decorative=True)
        slide.shapes.add_picture(io.BytesIO(logo), Inches(8.5), Inches(0.2), Inches(1.2), Inches(0.6))

        if diag is not None:
            slide.shapes.add_picture(io.BytesIO(diag), Inches(1.0), Inches(3.3), Inches(7.5), Inches(3.8))

        if idx == 10:
            tbl = slide.shapes.add_table(3, 3, Inches(0.8), Inches(2.4), Inches(8.4), Inches(2.5)).table
            headers = ["Input Format", "Math Pipeline", "Output"]
            rows = [
                [".pptx (OpenXML)", "Deterministic OMML -> LaTeX -> Temml", "HTML5 + MathML"],
                [".pdf (Legacy)", "PyMuPDF Crop -> Vision LLM -> Temml", "HTML5 + MathML"],
            ]
            for c, h in enumerate(headers):
                tbl.cell(0, c).text = h
            for r_i, row in enumerate(rows, start=1):
                for c, val in enumerate(row):
                    tbl.cell(r_i, c).text = val

    raw_buf = io.BytesIO()
    prs.save(raw_buf)

    # Inject native <mc:AlternateContent><mc:Choice Requires="a14"><a14:m> OMML blocks
    slide_to_eqs = {
        2: [eq_specs[0], eq_specs[1]],
        3: [eq_specs[2]],
        4: [eq_specs[12]],
        5: [eq_specs[13], eq_specs[14]],
        6: [eq_specs[20]],
        7: [eq_specs[27], eq_specs[29]],
        8: [eq_specs[37], eq_specs[40]],
    }

    with zipfile.ZipFile(io.BytesIO(raw_buf.getvalue()), "r") as zin, zipfile.ZipFile(
        out_path, "w", zipfile.ZIP_DEFLATED
    ) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            for s_idx, eqs in slide_to_eqs.items():
                if item.filename == f"ppt/slides/slide{s_idx}.xml":
                    tree = etree.fromstring(data)
                    tx_bodies = tree.xpath(".//p:sp/p:txBody", namespaces={"p": P_NS})
                    target_body = tx_bodies[-1]
                    for eq in eqs:
                        omml_inner = eq["omml_xml"]
                        p_xml = (
                            f'<a:p xmlns:a="{A_NS}" xmlns:mc="{MC_NS}" '
                            f'xmlns:a14="{A14_NS}" xmlns:m="{M_NS}">'
                            f"<mc:AlternateContent>"
                            f'<mc:Choice Requires="a14"><a14:m><m:oMathPara>{omml_inner}</m:oMathPara></a14:m></mc:Choice>'
                            f"<mc:Fallback><a:r><a:t>[Formula Placeholder]</a:t></a:r></mc:Fallback>"
                            f"</mc:AlternateContent>"
                            f"</a:p>"
                        )
                        target_body.append(etree.fromstring(p_xml.encode("utf-8")))
                    data = etree.tostring(tree, xml_declaration=True, encoding="UTF-8")
                    break
            zout.writestr(item, data)


def build_synthetic_pdf(out_path: Path) -> None:
    doc = pymupdf.open()
    calc_diag = _make_diagram("Synthetic Definite Integral Graph", ["f(x)=3x", "g(x)=4-x^2", "Bounded Area"], (37, 99, 235))
    iot_diag = _make_diagram("Synthetic IoT Telemetry Pipeline", ["Sensor", "Gateway", "Dashboard"], (234, 88, 12))

    # Page 1: Calculus with simulated U+0DB1 PowerPoint PDF corruption (F-10)
    p1 = doc.new_page(width=720, height=540)
    p1.insert_text((48, 60), "Calculus: Area Bounded by Two Curves", fontsize=22)
    p1.insert_text((48, 105), "Consider the total bounded area L = L1 + L2:", fontsize=13)
    p1.insert_htmlbox(
        pymupdf.Rect(64, 125, 660, 170),
        '<p style="font-size:15px;">L = L1 + L2 = &#x0DB1; 0 1 3x dx + &#x0DB1; 1 3 (4 - x&#x00B2;) dx = 19/6</p>',
    )
    p1.insert_image(pymupdf.Rect(48, 190, 520, 440), stream=calc_diag)

    # Page 2: RSA Cryptography with symbol math + diagram
    p2 = doc.new_page(width=720, height=540)
    p2.insert_text((48, 60), "Cryptography: RSA Modular Arithmetic", fontsize=22)
    p2.insert_text((48, 110), "Euler's theorem guarantees modular decryption:", fontsize=13)
    p2.insert_htmlbox(
        pymupdf.Rect(64, 130, 620, 175),
        '<p style="font-size:15px;">a<sup>&#x03C6;(n)</sup> &#x2261; 1 (mod n), &#x2200;a &#x2208; &#x2124;</p>',
    )
    p2.insert_image(pymupdf.Rect(48, 190, 520, 440), stream=iot_diag)

    # Page 3: Scanned image-only page
    p3 = doc.new_page(width=720, height=540)
    p3.insert_image(pymupdf.Rect(20, 20, 700, 520), stream=calc_diag)

    doc.save(str(out_path))
    doc.close()


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    eqs = build_benchmark_equations()
    bench_path = BASE_DIR / "benchmark_50_equations.json"
    bench_path.write_text(json.dumps(eqs, indent=2, ensure_ascii=False), encoding="utf-8")

    pptx_path = ARTIFACTS_DIR / "synthetic_stem_demo.pptx"
    pdf_path = ARTIFACTS_DIR / "synthetic_stem_demo.pdf"
    build_synthetic_pptx(pptx_path, eqs)
    build_synthetic_pdf(pdf_path)

    print(f"Generated {len(eqs)} benchmark equations -> {bench_path}")
    print(f"Generated synthetic PPTX -> {pptx_path}")
    print(f"Generated synthetic PDF  -> {pdf_path}")


if __name__ == "__main__":
    main()
