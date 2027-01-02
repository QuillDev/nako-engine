"""python3 tools/font.py FONT.ttf SIZE ["EXTRA LETTERS"]: draw the letters of a font into assets/font.png and describe them in project.json.
Needs Pillow. Use a font you may ship, and keep its licence in assets/."""
import json, math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
file, size, extra = sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else ""
chars = "".join(sorted({chr(c) for c in range(32, 127)} | set(extra)))
sharp, columns = 2, 16  # Twice the size, so letters stay sharp in a large window.
font = ImageFont.truetype(file, size * sharp)
up, down = font.getmetrics()
widths = [math.ceil(font.getlength(c) / sharp) for c in chars]
w, h = max(widths) + 4, math.ceil((up + down) / sharp) + 2  # Room around each letter, since some, like j, reach into the one before.
sheet = Image.new("RGBA", (w * sharp * columns, h * sharp * math.ceil(len(chars) / columns)), (255, 255, 255, 0))
draw = ImageDraw.Draw(sheet)
for i, c in enumerate(chars): draw.text((i % columns * w * sharp + 2 * sharp, i // columns * h * sharp + sharp), c, "white", font)
sheet.save(root / "assets/font.png", optimize=True)
# Only the font's own entry changes, so the rest of the file keeps its layout.
text, entry = (root / "project.json").read_text(), {"image": "ui.text.font", "chars": chars, "columns": columns, "w": w, "h": h, "advance": w, "detail": sharp, "widths": widths}
at = text.index('"font":') + len('"font":')
at += len(text[at:]) - len(text[at:].lstrip())
end = at + json.JSONDecoder().raw_decode(text[at:])[1]
(root / "project.json").write_text(text[:at] + json.dumps(entry, ensure_ascii=False) + text[end:])
