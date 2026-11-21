"""Comprehensive unit tests for deterministic OMML -> LaTeX conversion."""

from lxml import etree
from parsers.omml_to_latex import classify_formula_complexity, omml_to_latex

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"


def _parse_omml(inner_xml: str) -> etree._Element:
    xml = (
        f'<m:oMath xmlns:m="{M_NS}" xmlns:a="{A_NS}">'
        f"{inner_xml}"
        f"</m:oMath>"
    )
    return etree.fromstring(xml.encode("utf-8"))


def test_definite_integral_and_fraction():
    # Integral_0^1 3x dx + 19/6 sat luas
    node = _parse_omml(
        """
        <m:nary>
          <m:naryPr><m:chr m:val="∫"/></m:naryPr>
          <m:sub><m:r><m:t>0</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>1</m:t></m:r></m:sup>
          <m:e><m:r><m:t>3x dx</m:t></m:r></m:e>
        </m:nary>
        <m:r><m:t>=</m:t></m:r>
        <m:f>
          <m:num><m:r><m:t>19</m:t></m:r></m:num>
          <m:den><m:r><m:t>6</m:t></m:r></m:den>
        </m:f>
        <m:r><m:rPr><m:nor/></m:rPr><m:t> sat luas</m:t></m:r>
        """
    )
    latex = omml_to_latex(node)
    assert r"\int_{0}^{1}" in latex
    assert r"\frac{19}{6}" in latex
    assert r"\text{sat luas}" in latex


def test_real_rsa_cyrillic_phi_and_nbsp():
    # Mirrors real pattern from RSA.pptx: a^Ф(n) ≡ 1 (mod n)
    node = _parse_omml(
        """
        <m:sSup>
          <m:e><m:r><m:t>𝑎</m:t></m:r></m:e>
          <m:sup>
            <m:r><m:rPr><m:nor/></m:rPr><m:t>Ф</m:t></m:r>
            <m:r><m:rPr><m:nor/></m:rPr><m:t>(n)</m:t></m:r>
          </m:sup>
        </m:sSup>
        <m:r><m:t>≡1</m:t></m:r>
        <m:d>
          <m:dPr/>
          <m:e><m:r><m:t>𝑚𝑜𝑑\u00a0𝑛</m:t></m:r></m:e>
        </m:d>
        """
    )
    latex = omml_to_latex(node)
    assert r"\phi" in latex
    assert r"\equiv" in latex
    assert r"\operatorname{mod}" in latex
    assert "\u00a0" not in latex
    assert "𝑎" not in latex


def test_nested_superscript_double_script_guard():
    # (a^b)^c must brace {a^{b}}^{c} so Temml never throws Double superscript
    node = _parse_omml(
        """
        <m:sSup>
          <m:e>
            <m:sSup>
              <m:e><m:r><m:t>a</m:t></m:r></m:e>
              <m:sup><m:r><m:t>b</m:t></m:r></m:sup>
            </m:sSup>
          </m:e>
          <m:sup><m:r><m:t>c</m:t></m:r></m:sup>
        </m:sSup>
        """
    )
    latex = omml_to_latex(node)
    assert latex == "{a^{b}}^{c}"


def test_sub_sup_and_pre_script():
    node = _parse_omml(
        """
        <m:sSubSup>
          <m:e><m:r><m:t>x</m:t></m:r></m:e>
          <m:sub><m:r><m:t>i</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
        </m:sSubSup>
        <m:r><m:t>+</m:t></m:r>
        <m:sPre>
          <m:sub><m:r><m:t>n</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>k</m:t></m:r></m:sup>
          <m:e><m:r><m:t>C</m:t></m:r></m:e>
        </m:sPre>
        """
    )
    latex = omml_to_latex(node)
    assert "x_{i}^{2}" in latex
    assert "{}_{n}^{k}C" in latex


def test_radicals_and_binomial_and_linear_frac():
    node = _parse_omml(
        """
        <m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:e><m:r><m:t>x</m:t></m:r></m:e></m:rad>
        <m:r><m:t>+</m:t></m:r>
        <m:rad><m:deg><m:r><m:t>3</m:t></m:r></m:deg><m:e><m:r><m:t>y</m:t></m:r></m:e></m:rad>
        <m:r><m:t>+</m:t></m:r>
        <m:f><m:fPr><m:type m:val="noBar"/></m:fPr><m:num><m:r><m:t>n</m:t></m:r></m:num><m:den><m:r><m:t>k</m:t></m:r></m:den></m:f>
        """
    )
    latex = omml_to_latex(node)
    assert r"\sqrt{x}" in latex
    assert r"\sqrt[3]{y}" in latex
    assert r"\binom{n}{k}" in latex


def test_matrix_and_piecewise_delimiters():
    node = _parse_omml(
        """
        <m:d>
          <m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr>
          <m:e>
            <m:m>
              <m:mr><m:e><m:r><m:t>1</m:t></m:r></m:e><m:e><m:r><m:t>2</m:t></m:r></m:e></m:mr>
              <m:mr><m:e><m:r><m:t>3</m:t></m:r></m:e><m:e><m:r><m:t>4</m:t></m:r></m:e></m:mr>
            </m:m>
          </m:e>
        </m:d>
        <m:r><m:t>=</m:t></m:r>
        <m:d>
          <m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr>
          <m:e>
            <m:eqArr>
              <m:e><m:r><m:t>x, x≥0</m:t></m:r></m:e>
              <m:e><m:r><m:t>-x, x&lt;0</m:t></m:r></m:e>
            </m:eqArr>
          </m:e>
        </m:d>
        """
    )
    latex = omml_to_latex(node)
    assert r"\left[ \begin{matrix} 1 & 2 \\ 3 & 4 \end{matrix} \right]" in latex
    assert r"\left\{ \begin{aligned}" in latex
    assert r"\right." in latex
    assert r"\ge" in latex


def test_accents_bars_limits_and_blackboard():
    node = _parse_omml(
        """
        <m:acc><m:accPr><m:chr m:val="→"/></m:accPr><m:e><m:r><m:t>v</m:t></m:r></m:e></m:acc>
        <m:r><m:t>∈</m:t></m:r>
        <m:r><m:t>ℝ</m:t></m:r>
        <m:r><m:t>,</m:t></m:r>
        <m:limLow><m:e><m:r><m:t>lim</m:t></m:r></m:e><m:lim><m:r><m:t>x→∞</m:t></m:r></m:lim></m:limLow>
        <m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e><m:r><m:t>z</m:t></m:r></m:e></m:bar>
        """
    )
    latex = omml_to_latex(node)
    assert r"\vec{v}" in latex
    assert r"\in" in latex
    assert r"\mathbb{R}" in latex
    assert r"\lim_{x\to \infty }" in latex or r"\lim_{x\to \infty}" in latex
    assert r"\overline{z}" in latex


def test_complexity_classification():
    assert classify_formula_complexity("n", is_block=False) == "simple_inline"
    assert classify_formula_complexity("x^2", is_block=False) == "expression"
    assert classify_formula_complexity("n", is_block=True) == "expression"
