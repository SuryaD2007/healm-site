"""
The press kit's logo (public/press/healm-logo-on-light.svg and -on-dark.svg): the Healm mark and the word
"Healm" in Instrument Serif, laid out exactly like the site's footer lockup (src/components/SiteFooter.astro):
a 22 px mark, a 12 px gap (--space-sm), the word at 24 px with line-height 1, centred on each other. The word
is drawn as outlines from the app's font (Healm/Resources/Fonts), so the SVG needs no font, with the font's own
kerning (H to e is the only pair that applies). Drawn 10 times the footer's size.

Needs fonttools, which the site does not use. Run it from a throwaway virtual environment:
    python3 -m venv /tmp/fonttools && /tmp/fonttools/bin/pip install fonttools==4.55.3
    /tmp/fonttools/bin/python scripts/press-logo.py
Then `node scripts/press-png.mjs` renders the PNGs from these SVGs.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

FONT = Path.home() / 'Developer/Healm/Healm/Resources/Fonts/InstrumentSerif-Regular.ttf'
OUT = Path(__file__).resolve().parent.parent / 'public/press'
SCALE = 10                        # 10x the footer
MARK, GAP, SIZE = 22 * SCALE, 12 * SCALE, 24 * SCALE
INKS = {'on-light': '#10302E', 'on-dark': '#ECF2EF'}  # tokens.css --ink, light and dark
PAD = 4 * SCALE

font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font['head'].unitsPerEm
asc, desc = font['hhea'].ascent, -font['hhea'].descent
k = SIZE / upm
names = [cmap[ord(c)] for c in 'Healm']
KERN = {('H', 'e'): -18}  # GPOS pair kerning for these letters (checked with fontTools)

# Line-height 1: the line box is one em tall, the content area centred in it, so the baseline sits
# (1 - (asc + desc) / upm) / 2 + asc / upm of an em down the box.
baseline = ((upm - (asc + desc)) / 2 + asc) * k
mark_top = (SIZE - MARK) / 2      # the mark's box centred on the line box
text_x = MARK + GAP

paths, x = [], 0.0
left = top = float('inf'); right = bottom = float('-inf')
for i, name in enumerate(names):
    g = glyphs[name]
    # Font units are y-up; the SVG is y-down from the line box's top.
    transform = (k, 0, 0, -k, text_x + x * k, baseline)
    pen = SVGPathPen(glyphs)
    g.draw(TransformPen(pen, transform))
    paths.append(pen.getCommands())
    bp = BoundsPen(glyphs)
    g.draw(TransformPen(bp, transform))
    if bp.bounds:
        l, t, r, b = bp.bounds
        left, top, right, bottom = min(left, l), min(top, t), max(right, r), max(bottom, b)
    x += g.width + (KERN.get((name, names[i + 1]), 0) if i + 1 < len(names) else 0)

# The mark's ink: two stems 242 to 782 of 1024, a crossbar edge to edge (HealmMark.astro).
m = MARK / 1024
mark = (
    f'<rect x="0" y="{mark_top + 466 * m:.2f}" width="{MARK:.2f}" height="{92 * m:.2f}"/>'
    f'<rect x="{304 * m:.2f}" y="{mark_top + 242 * m:.2f}" width="{92 * m:.2f}" height="{540 * m:.2f}" rx="{46 * m:.2f}"/>'
    f'<rect x="{628 * m:.2f}" y="{mark_top + 242 * m:.2f}" width="{92 * m:.2f}" height="{540 * m:.2f}" rx="{46 * m:.2f}"/>'
)
top = min(top, mark_top + 242 * m)
bottom = max(bottom, mark_top + 782 * m)
vx, vy = -PAD, top - PAD
vw, vh = right + PAD - vx, bottom + PAD - vy

OUT.mkdir(parents=True, exist_ok=True)
for tone, ink in INKS.items():
    where = 'light' if tone == 'on-light' else 'dark'
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vx:.2f} {vy:.2f} {vw:.2f} {vh:.2f}" '
        f'width="{vw:.0f}" height="{vh:.0f}">\n'
        f'  <title>Healm</title>\n'
        f'  <!-- The Healm logo for {where} backgrounds. Use it as it is: no recolouring, stretching or redrawing. -->\n'
        f'  <g fill="{ink}">{mark}<path d="{" ".join(paths)}"/></g>\n'
        f'</svg>\n'
    )
    (OUT / f'healm-logo-{tone}.svg').write_text(svg)
    print(f'healm-logo-{tone}.svg {vw:.0f} x {vh:.0f}')
