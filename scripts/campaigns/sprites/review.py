# Contact sheet of baked sprites: idle in every direction, then each animation.
#   python3 scripts/campaigns/sprites/review.py camel,boat 0.5 /tmp/review.png
import json
import os
import sys

from PIL import Image

SHEETS = os.path.join(os.path.dirname(__file__), '../../../public/campaigns/plassey/sprites')
meta = json.load(open(os.path.join(SHEETS, 'sprites.json')))


def keys(m):
    """Frame keys in sprites.json order: every anim, dir and frame, then each anim's shadow per dir."""
    out = [(a, d, f, False) for a, n in m['anims'].items() for d in range(m['dirs']) for f in range(n)]
    return out + [(a, d, n - 1 if a == 'die' else 0, True) for a, n in m['anims'].items() for d in range(m['dirs'])]


def frame(m, pages, key):
    p, x, y, w, h, tx, ty = m['frames'][keys(m).index(key) * 7:][:7]
    cell = Image.new('RGBA', tuple(m['cell']), (0, 0, 0, 0))
    cell.alpha_composite(pages[p].crop((x, y, x + w, y + h)), (tx, ty))
    return cell


def comp(m, pages, a, d, f):
    out = Image.new('RGBA', tuple(m['cell']), (0, 0, 0, 0))
    sh = frame(m, pages, (a, d, m['anims'][a] - 1 if a == 'die' else 0, True))
    r, g, b, al = sh.split()
    out.alpha_composite(Image.merge('RGBA', (r, g, b, al.point(lambda v: int(v * .38)))))
    out.alpha_composite(frame(m, pages, (a, d, f, False)))
    return out


rows = []
for id in sys.argv[1].split(','):
    m = meta[id]
    pages = [Image.open(os.path.join(SHEETS, '2x', f'{id}-{p}.webp')).convert('RGBA') for p in range(m['pages'])]
    row = [comp(m, pages, 'idle', d, 0) for d in range(m['dirs'])]
    for a, n in m['anims'].items():
        if a != 'idle':
            row += [comp(m, pages, a, 1, f) for f in range(n)]
    rows.append(row)
W = max(sum(i.width for i in r) for r in rows)
H = sum(max(i.height for i in r) for r in rows)
out = Image.new('RGBA', (W, H), (176, 170, 120, 255))
y = 0
for r in rows:
    x = 0
    for i in r:
        out.alpha_composite(i, (x, y))
        x += i.width
    y += max(i.height for i in r)
scale = float(sys.argv[2]) if len(sys.argv) > 2 else .5
out = out.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
out.convert('RGB').save(sys.argv[3] if len(sys.argv) > 3 else 'review.png')
print(out.size)
