"""Build EqualDoc's second sample deck: 12 original, easy slides about smart cities, with no equations.

Usage: python build_smart_city_sample.py [output.pptx]

All wording and pictures are made here. Like real decks, it has pictures without descriptions, a repeated ornament,
a file name used as a description, a chart saved as a picture, and a photographed page of notes with no slide title.

Facts: UN World Urbanization Prospects 2018 (30% urban in 1950, 55% in 2018, 68% projected for 2050; 751 million and
4.2 billion people, plus 2.5 billion more by 2050); Singapore LTA (Green Man+ adds 3 to 13 seconds); Seoul Metropolitan
Government (digital guides, 2022); Barcelona City Council (22@ plan, 2000, about 200 hectares).
"""
import io
import sys
from pathlib import Path

import matplotlib.pyplot as plt
from PIL import Image, ImageDraw

from build_rsa_sample import INK, MUTED, TEAL, font, new_deck, notes_picture, ornament, png, rgb

TITLE = "Smart Cities: Technology That Helps People"
URBAN_SHARE = [("1950", 30), ("2018", 55), ("2050 (projected)", 68)]
URBAN_PEOPLE = [("1950", 0.75), ("2018", 4.2), ("2050 (projected)", 6.7)]
AMBER, GREY, BLUE = (176, 98, 0), (120, 128, 136), (46, 120, 170)

def people_chart():
    plt.rcParams["font.family"] = "Segoe UI"
    fig, ax = plt.subplots(figsize=(9, 4.4), dpi=170)
    bars = ax.bar([y for y, _ in URBAN_PEOPLE], [v for _, v in URBAN_PEOPLE], color="#0B5C68", width=0.55)
    ax.bar_label(bars, fontsize=14, padding=3); ax.set_ylim(0, 8)
    ax.set_xlabel("Year", fontsize=13); ax.set_ylabel("People (billions)", fontsize=13)
    ax.set_title("People living in cities and towns", fontsize=15, fontweight="bold")
    ax.tick_params(labelsize=13); ax.spines[["top", "right"]].set_visible(False); ax.grid(axis="y", alpha=.25); ax.set_axisbelow(True)
    fig.tight_layout(); b = io.BytesIO(); fig.savefig(b, format="png"); plt.close(fig); b.seek(0); return b

def flood_picture():
    img = Image.new("RGB", (2200, 700), "white"); d = ImageDraw.Draw(img)
    big, small, ink, teal = font("segoeuib.ttf", 42), font("segoeui.ttf", 34), rgb(INK), rgb(TEAL)
    xs, y = [230, 665, 1100, 1535, 1970], 230
    # 1 river gauge
    x = xs[0]; d.rectangle((x - 16, y - 130, x + 16, y + 100), fill=ink)
    for i in range(5): d.line((x + 16, y - 110 + i * 42, x + 46, y - 110 + i * 42), fill=ink, width=7)
    for r in (0, 34): d.line([(x - 120 + t * 10, y + 50 + r + (10 if t // 3 % 2 else -10)) for t in range(25)], fill=BLUE, width=12, joint="curve")
    # 2 control room screen
    x = xs[1]; d.rounded_rectangle((x - 120, y - 115, x + 120, y + 45), 14, outline=ink, width=11); d.rectangle((x - 14, y + 45, x + 14, y + 85), fill=ink); d.rectangle((x - 65, y + 82, x + 65, y + 98), fill=ink)
    d.line([(x - 85, y + 10), (x - 35, y - 15), (x + 15, y - 30), (x + 80, y - 82)], fill=AMBER, width=12, joint="curve")
    # 3 person deciding
    def person(x, color, s=1.0): d.ellipse((x - 42 * s, y - 115 * s, x + 42 * s, y - 31 * s), fill=color); d.pieslice((x - 88 * s, y - 15 * s, x + 88 * s, y + 200 * s), 180, 360, fill=color)
    person(xs[2], teal)
    # 4 phone with warning
    x = xs[3]; d.rounded_rectangle((x - 72, y - 130, x + 72, y + 100), 22, outline=ink, width=11)
    d.polygon([(x, y - 75), (x - 48, y + 15), (x + 48, y + 15)], fill=AMBER); d.rectangle((x - 5, y - 45, x + 5, y - 12), fill="white"); d.ellipse((x - 6, y - 5, x + 6, y + 7), fill="white")
    # 5 house on higher ground
    x = xs[4]; d.polygon([(x, y - 130), (x - 120, y - 25), (x + 120, y - 25)], fill=teal); d.rectangle((x - 88, y - 25, x + 88, y + 70), fill=teal); d.rectangle((x - 22, y + 5, x + 22, y + 70), fill="white"); d.polygon([(x - 170, y + 105), (x - 110, y + 70), (x + 110, y + 70), (x + 170, y + 105)], fill=GREY)
    for a, b in zip(xs, xs[1:]): d.line((a + 170, y, b - 195, y), fill=GREY, width=10); d.polygon([(b - 160, y), (b - 200, y - 24), (b - 200, y + 24)], fill=GREY)
    for i, (x, a, b, c) in enumerate(zip(xs, ("Sensor", "Control room", "Person", "Warning", "Safe place"), ("measures", "sees the river", "decides whether", "goes to phones", "people move"), ("the river", "rising", "to warn", "and speakers", "in time")), 1):
        d.text((x, y + 145), f"{i}. {a}", font=big, fill=ink, anchor="ma"); d.text((x, y + 203), b, font=small, fill=rgb(MUTED), anchor="ma"); d.text((x, y + 247), c, font=small, fill=rgb(MUTED), anchor="ma")
    return png(img)

def crossing_picture():
    img = Image.new("RGB", (900, 900), "white"); d = ImageDraw.Draw(img); ink, teal = rgb(INK), rgb(TEAL)
    d.rectangle((0, 640, 900, 900), fill=(92, 100, 108))
    for x in range(30, 900, 150): d.polygon([(x + 30, 660), (x + 110, 660), (x + 90, 880), (x - 10, 880)], fill="white")
    d.rectangle((690, 170, 716, 640), fill=ink); d.rounded_rectangle((620, 60, 786, 330), 22, fill=ink)
    d.ellipse((660, 82, 746, 168), fill=(84, 40, 40)); g = (70, 200, 120)
    d.ellipse((688, 188, 718, 218), fill=g); d.line((703, 218, 703, 262), fill=g, width=15); d.line((703, 262, 680, 304), fill=g, width=12); d.line((703, 262, 730, 304), fill=g, width=12); d.line((676, 246, 732, 232), fill=g, width=10)
    d.rounded_rectangle((655, 420, 752, 540), 12, fill=teal); d.rounded_rectangle((672, 438, 735, 480), 6, fill="white"); d.ellipse((690, 494, 717, 521), fill="white")
    # person with a cane, holding a card to the reader
    d.ellipse((330, 170, 430, 270), fill=teal); d.rounded_rectangle((325, 285, 440, 480), 40, fill=teal)
    d.line((400, 330, 560, 440), fill=teal, width=34); d.rounded_rectangle((550, 420, 636, 474), 8, fill=AMBER)
    d.line((360, 460, 335, 640), fill=teal, width=40); d.line((408, 460, 430, 640), fill=teal, width=40)
    d.line((340, 330, 250, 440), fill=teal, width=30); d.line((250, 430, 215, 640), fill=ink, width=13)
    return png(img)

def build(path):
    k = new_deck(TITLE, "A short lesson about cities, tools and the people who use them")
    orn = ornament().getvalue(); sub, num = dict(level=1), dict(number=True)
    def decorate(s): k.picture(s, io.BytesIO(orn), 11.5, 5.75, 1.3)

    decorate(k.body("What Is a Smart City?", [("A smart city uses information to make daily life better",), ("Buses arrive when the sign says they will", sub), ("A broken street light is fixed before anyone complains", sub),
        ("The technology is a tool, not the goal",), ("A city full of cameras and apps is not smart if nobody is helped", sub), ("A simple idea can be smart if it solves a real problem", sub)]))

    s = k.slide("More People Live in Cities"); k.bars(s, "Share of the world's people living in cities and towns (%)", "Share of people (%)", URBAN_SHARE, 80)
    k.text(s, .85, 6.6, 11.6, .5, "Source: United Nations, World Urbanization Prospects 2018", 16)

    s = k.slide("How Many People Is That?"); k.picture(s, people_chart(), 1.55, 1.6, 10.2, "city_chart_v3.png")
    k.text(s, .85, 6.75, 11.6, .5, "Source: United Nations, World Urbanization Prospects 2018", 16)

    k.body("Five Questions to Ask", [("When someone calls a project smart, ask:", dict(bullet=False)), ("What problem does it solve?", num), ("Who needs it, and were they asked?", num), ("Who runs it and pays for it?", num), ("What technology does it use, and is that enough?", num), ("How will we know that it worked?", num)])

    k.picture(k.slide("How a Flood Warning Works"), flood_picture(), .85, 1.9, 11.6)

    k.table(k.slide("Everyone Has a Part"), [("Group", "What they bring", "Example"), ("Residents", "They know the problem best", "Report a flooded road"), ("City government", "Plans, rules and services", "Send a repair team"), ("Companies", "Tools and skilled workers", "Build the warning app"), ("Universities", "Research and fair testing", "Check that warnings arrive in time")], (2.8, 4.2, 4.6), h=4.0)

    def with_picture(s): s.placeholders[1].left, s.placeholders[1].top, s.placeholders[1].width, s.placeholders[1].height = (int(v * 914400) for v in (.85, 1.75, 6.9, 5.0))
    s = k.body("Singapore: More Time to Cross", [("Some people need longer to cross the road",), ("At many crossings, they can tap a card on the pole",), ("It is for older people and people with disabilities", sub), ("The green light then stays on for 3 to 13 seconds more", sub), ("It is a small change that people notice every day",)])
    with_picture(s); k.picture(s, crossing_picture(), 8.1, 1.7, 4.4)

    decorate(k.body("Seoul: Help with Screens", [("Many shops and stations now use touch screens",), ("Some older people find them hard to use",), ("In 2022 the city began sending out digital guides",), ("They walk around stations, markets and large shops", sub), ("They show people how to use the screens and their phones", sub), ("Sometimes the smart part is a person",)]))

    k.body("Barcelona: An Old District Changes", [("Poblenou was once full of factories",), ("In 2000 the city approved a plan called 22@",), ("It covers about 200 hectares of old industrial land", sub), ("It makes room for offices, homes, parks and research", sub), ("Changing a place where people already live is hard",), ("Residents, businesses and the city must agree on what matters", sub)])

    s = k.slide(None, "Blank"); notes = [("segoeprb.ttf", 58, "Class walk: is our street easy for everyone?"), ("segoepr.ttf", 48, "1. The bus stop has no spoken announcements"), ("segoepr.ttf", 48, "2. The crossing has no sound signal"), ("segoepr.ttf", 48, "3. The library has a ramp. Good!"), ("segoeprb.ttf", 52, "First step: ask the people who use the street")]
    s.shapes.add_picture(notes_picture(notes), 0, 0, k.prs.slide_width, k.prs.slide_height); del s.shapes[0]._element.nvPicPr.cNvPr.attrib["descr"]

    decorate(k.body("What to Remember", [("Start with a problem, not with a gadget",), ("Ask the people who will use it",), ("Check whether it worked, and for whom",), ("A city is smart when more people can use it",)]))
    k.save(path)

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "smart_city_sample.pptx"); build(out); print(out, out.stat().st_size, "bytes")
