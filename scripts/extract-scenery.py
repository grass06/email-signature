"""Cuts the pixel-art mountain scene out of a signature mock-up into assets/mountains.png.

The source's flat dark background is keyed to transparency (colour un-mixed, so
anti-aliased edges keep their true colour) and the left edge is faded so the
foothills can sit behind signature text.

Usage: python scripts/extract-scenery.py <source.png> [out.png]
"""
import sys
from PIL import Image

SRC_BG = (11, 11, 11)     # flat background colour of the source mock-up
CROP = (500, 0, 848, 216)  # the scene, right of the mock-up's text
TEXT_BOX = (0, 116, 74, 164)  # mock-up text that pokes into the crop (crop coordinates)
KEY = 34                   # colour distance at which a pixel becomes fully opaque
FADE = 0.30                # fraction of the width faded in from the left


def main(src, out):
    im = Image.open(src).convert('RGBA').crop(CROP)
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if TEXT_BOX[0] <= x < TEXT_BOX[2] and TEXT_BOX[1] <= y < TEXT_BOX[3]:
                px[x, y] = (0, 0, 0, 0)
                continue
            d = max(abs(r - SRC_BG[0]), abs(g - SRC_BG[1]), abs(b - SRC_BG[2]))
            k = min(1.0, d / KEY)
            if k <= 0 or a == 0:
                px[x, y] = (0, 0, 0, 0)
                continue
            # un-mix from the background: p = k*c + (1-k)*bg  ->  c = bg + (p-bg)/k
            c = [max(0, min(255, round(SRC_BG[i] + (v - SRC_BG[i]) / k))) for i, v in enumerate((r, g, b))]
            t = min(1.0, x / (w * FADE))
            fade = t * t * (3 - 2 * t)
            px[x, y] = (c[0], c[1], c[2], round(a * k * fade))
    im.save(out, optimize=True)
    print(out, im.size)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'assets/mountains.png')
