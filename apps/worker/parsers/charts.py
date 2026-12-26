"""Read a PowerPoint chart's title and exact values from the numbers saved in the file."""

import re
from typing import Any, Dict, List, Optional

from lxml import etree

C = "{http://schemas.openxmlformats.org/drawingml/2006/chart}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
MAX_ROWS = 60
KINDS = {
    "barChart": "bar", "bar3DChart": "bar", "lineChart": "line", "line3DChart": "line",
    "pieChart": "pie", "pie3DChart": "pie", "doughnutChart": "doughnut", "areaChart": "area",
    "area3DChart": "area", "radarChart": "radar",
}  # fmt: skip


def _joined(el: Optional[etree._Element]) -> str:
    return "".join(t.text or "" for t in el.iter(f"{A}t")).strip() if el is not None else ""


def chart_title(root: etree._Element) -> Optional[str]:
    return _joined(root.find(f"{C}chart/{C}title")) or None


def _number(raw: str, fmt: str) -> str:
    try:
        value = float(raw)
    except ValueError:
        return raw
    suffix = ""
    if "%" in fmt:
        value, suffix = value * 100, "%"
    return f"{value:.10g}{suffix}" if abs(value) < 1e10 else raw


def _points(source: Optional[etree._Element]) -> Optional[Dict[int, str]]:
    """Cached points by position; None when they cannot be shown faithfully."""
    if source is None or source.find(f"{C}multiLvlStrRef") is not None:
        return None
    default_fmt = source.findtext(f".//{C}formatCode") or ""
    numeric = source.find(f"{C}numRef") is not None or source.find(f"{C}numLit") is not None
    points: Dict[int, str] = {}
    for pt in source.iter(f"{C}pt"):
        fmt = pt.get("formatCode") or default_fmt
        plain = re.sub(r'"[^"]*"|\[[^\]]*\]|General', "", fmt)
        if numeric and re.search(r"[ymdhs]", plain, re.I):
            return None  # dates are stored as day counts, which would mislead
        raw = (pt.findtext(f"{C}v") or "").strip()
        points[int(pt.get("idx", "0"))] = _number(raw, fmt) if numeric else raw
    return points


def chart_table(root: etree._Element) -> Optional[Dict[str, Any]]:
    """The chart as a data table, or None when its values are missing or need a person."""
    plot = root.find(f"{C}chart/{C}plotArea")
    if plot is None:
        return None
    charts = [el for el in plot if isinstance(el.tag, str) and el.tag.endswith("Chart")]
    kinds = {KINDS.get(etree.QName(el).localname) for el in charts}
    if not charts or None in kinds:
        return None  # scatter, bubble, stock and surface charts have no single category column

    series = [ser for el in charts for ser in el.findall(f"{C}ser")]
    labels: Optional[Dict[int, str]] = None
    names: List[str] = []
    columns: List[Dict[int, str]] = []
    for number, ser in enumerate(series, start=1):
        categories, values = _points(ser.find(f"{C}cat")), _points(ser.find(f"{C}val"))
        if not categories or not values or (labels is not None and categories != labels):
            return None
        labels = categories
        names.append((ser.findtext(f"{C}tx//{C}v") or "").strip() or f"Series {number}")
        columns.append(values)
    if not labels or len(labels) > MAX_ROWS:
        return None

    axis = _joined(plot.find(f"{C}catAx/{C}title"))
    return {
        "caption": chart_title(root) or ", ".join(names),
        "chart_type": kinds.pop() if len(kinds) == 1 else "combined",
        "headers": [axis or "Category", *names],
        "rows": [[labels[i], *(col.get(i, "") for col in columns)] for i in sorted(labels)],
        "confidence": 1.0,
        "needs_manual_edit": False,
        "note": None,
    }
