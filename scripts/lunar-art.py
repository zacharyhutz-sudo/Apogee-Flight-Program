"""Generate the isometric Moon terrain and facility atlas (80 × 104 frames)."""
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

W, H = 80, 104
atlas = Image.new("RGBA", (W * 8, H * 2))


def iso(x, y, z=0):
    return round(40 + x - y), round(80 + (x + y) / 2 - z)


def face(points, color):
    draw.polygon([iso(*point) for point in points], fill=color)


def line(start, end, color, width=1):
    draw.line((iso(*start), iso(*end)), fill=color, width=width)


def box(x, y, w, h, z, height, colors):
    a, b, top = x + w, y + h, z + height
    face([(x, b, z), (a, b, z), (a, b, top), (x, b, top)], colors[1])
    face([(a, y, z), (a, b, z), (a, b, top), (a, y, top)], colors[2])
    face([(x, y, top), (a, y, top), (a, b, top), (x, b, top)], colors[0])


def save(index):
    atlas.paste(frame, (index % 8 * W, index // 8 * H))


for index in range(7):
    frame = Image.new("RGBA", (W, H))
    draw = ImageDraw.Draw(frame)
    random = Random(index + 69)
    palette = ["#737788", "#797d8d", "#686e80", "#818493", "#586273", "#728799", "#666b7a"]
    box(-16, -16, 32, 32, -7, 7, (palette[index], "#4b4c62", "#323d53"))
    for _ in range(50):
        x, y = random.randint(-15, 15), random.randint(-15, 15)
        color = random.choice(["#858999", "#9394a3", "#67697c", "#6e7385"])
        line((x, y, 0), (min(x + 1, 15), y, 0), color)
    if index == 4:
        for y in (-6, 8):
            line((-16, y, 0), (16, y, 0), "#444c61")
    if index == 5:
        for x, y in [(-4, 7), (2, 8), (7, 2), (11, 5), (-10, -5)]:
            face([(x - 2, y, 0), (x, y - 3, 0), (x + 3, y, 0), (x, y + 2, 0)], "#a1ddeb")
    if index == 6:
        draw.ellipse((17, 68, 64, 90), fill="#434556", outline="#a0a1aa")
        draw.ellipse((22, 70, 59, 86), fill="#333648")
        draw.arc((18, 67, 63, 89), 190, 348, fill="#555b6d", width=3)
    save(index)

PEARL = ("#dce5e6", "#99a8bf", "#5d7189")
STEEL = ("#8fa2b7", "#54677d", "#384b64")
GOLD = ("#ffd184", "#bd793f", "#805539")
DARK = ("#4b5971", "#354259", "#273347")

for index in range(8, 14):
    frame = Image.new("RGBA", (W, H))
    draw = ImageDraw.Draw(frame)
    draw.ellipse((13, 72, 68, 87), fill="#232a4290")
    box(-13, -13, 26, 26, 0, 3, DARK)
    if index == 8:  # Colony Hub
        box(-10, -10, 20, 20, 3, 9, PEARL)
        box(-8, -8, 16, 16, 12, 5, PEARL)
        box(-5, -5, 10, 10, 17, 3, PEARL)
        box(1, 7, 7, 7, 3, 7, STEEL)
        line((-6, 6, 13), (0, 6, 13), "#90edf0", 2)
        line((1, -3, 20), (1, -3, 30), "#687c94", 2)
        line((-3, -3, 27), (5, -3, 27), "#fbc36d")
    elif index == 9:  # Solar
        for x in (-8, 7):
            box(x, -2, 3, 5, 3, 11, STEEL)
            box(x - 4, -10, 10, 22, 14, 2, ("#546cba", "#3c4781", "#26365c"))
            for y in (-5, 0, 5):
                line((x - 4, y, 16), (x + 6, y, 16), "#92a8e4")
            line((x + 1, -10, 16), (x + 1, 12, 16), "#92a8e4")
    elif index == 10:  # Extractor
        box(-11, -8, 18, 19, 3, 5, STEEL)
        box(-9, -7, 9, 10, 8, 9, GOLD)
        line((-4, -3, 16), (1, -1, 29), "#e9bc7c", 4)
        line((1, -1, 29), (10, 3, 22), "#c5844e", 4)
        line((10, 3, 22), (10, 3, 6), "#e4eaf0", 3)
        line((9, 5, 4), (13, 8, 4), "#90e4ed", 3)
    elif index == 11:  # ISRU
        box(-10, -10, 18, 21, 3, 6, STEEL)
        for x in (-9, 1):
            box(x, -7, 7, 14, 9, 9, PEARL)
            line((x, -2, 18), (x + 7, -2, 18), "#6fe1ce", 2)
        box(7, 4, 5, 7, 9, 14, STEEL)
        line((8, 6, 24), (11, 6, 24), "#efb276", 2)
    elif index == 12:  # Landing pad
        for x, y in [(-10, -10), (-10, 6), (6, 6), (6, -10)]:
            box(x, y, 4, 4, 3, 1, GOLD)
        for x in (-4, 4):
            line((x, -6, 4), (x, 6, 4), "#f8cf83", 2)
        line((-4, 0, 4), (4, 0, 4), "#f8cf83", 2)
        box(-12, -12, 3, 3, 3, 8, STEEL)
        box(-12, -12, 3, 3, 11, 2, GOLD)
    else:  # Science
        box(-9, -10, 18, 20, 3, 8, PEARL)
        box(-6, -7, 12, 14, 11, 3, STEEL)
        line((1, 0, 14), (1, 0, 22), "#556f85", 3)
        draw.polygon([(30, 51), (35, 62), (45, 63), (52, 55), (41, 55)], fill="#e0d2fa")
        draw.line((31, 51, 41, 58, 52, 55), fill="#a18dbf", width=2)
        draw.point((42, 54), fill="#f3d994")
    save(index)

atlas.save(Path(__file__).resolve().parents[1] / "public/art/lunar-site.png")
