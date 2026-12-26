"""
List detection shared by the PPTX and PDF parsers.

List items stay ``paragraph`` blocks and only gain the additive ``list_*`` fields of
SlideBlock, so clients that do not know about lists keep rendering them as paragraphs
and inline-math markers keep working.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence

# Markers typed into the text itself. The private-use code points are the Symbol/Wingdings
# bullets that PowerPoint and Word write. Tick marks are left alone: they carry meaning.
BULLET_GLYPHS = "•●○◦▪▫■□▸▹►▻‣⁃➢❖\uf0b7\uf0a7\uf0d8\uf076"
_LEADING_BULLET_RE = re.compile(rf"^\s*([{BULLET_GLYPHS}])\s*")
_LEADING_NUMBER_RE = re.compile(r"^\s*(\d{1,2})[.)]\s+(?=\S)")

_AUTONUM_TYPES = (
    ("arabic", "1"),
    ("alphaLc", "a"),
    ("alphaUc", "A"),
    ("romanLc", "i"),
    ("romanUc", "I"),
)


@dataclass
class ListInfo:
    level: int = 0
    ordered: bool = False
    marker: Optional[str] = None
    start: Optional[int] = None

    def block_fields(self) -> Dict[str, Any]:
        return {
            "list_level": self.level,
            "list_ordered": self.ordered,
            "list_marker": self.marker,
            "list_start": self.start,
        }


@dataclass
class TextPart:
    text: str
    info: Optional[ListInfo] = None


def autonumber_marker(scheme: str) -> str:
    """OOXML numbering scheme ("alphaLcParenR") -> HTML ol type ("a")."""
    for prefix, marker in _AUTONUM_TYPES:
        if scheme.startswith(prefix):
            return marker
    return "1"


def split_list_lines(lines: Sequence[str]) -> List[TextPart]:
    """
    Split visual lines into paragraphs and list items. A line that opens with a bullet starts
    an item, and following lines without one continue it. Different glyphs in one text give
    nesting levels in order of appearance. "1." only counts when at least two lines number
    consecutively, so "3. Results" on its own stays a heading or sentence.
    """
    numbers = [int(m.group(1)) for m in map(_LEADING_NUMBER_RE.match, lines) if m]
    numbered = len(numbers) >= 2 and all(b == a + 1 for a, b in zip(numbers, numbers[1:]))

    parts: List[TextPart] = []
    glyph_levels: Dict[str, int] = {}
    for line in lines:
        if not line.strip():
            continue
        bullet = _LEADING_BULLET_RE.match(line)
        number = _LEADING_NUMBER_RE.match(line) if numbered else None
        if bullet:
            level = glyph_levels.setdefault(bullet.group(1), len(glyph_levels))
            parts.append(TextPart(line[bullet.end():], ListInfo(level=min(level, 8))))
        elif number:
            parts.append(
                TextPart(
                    line[number.end():],
                    ListInfo(ordered=True, marker="1", start=int(number.group(1))),
                )
            )
        elif parts:
            parts[-1].text = f"{parts[-1].text.rstrip()}\n{line}" if parts[-1].text.strip() else line
        else:
            parts.append(TextPart(line))
    for part in parts:
        part.text = part.text.strip()
    return [p for p in parts if p.text]
