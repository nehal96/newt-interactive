# Contact sheet of baked sprites: idle in every direction, then each animation.
#   python3 scripts/campaigns/sprites/review.py camel,boat 0.5 /tmp/review.png
import os
SHEETS=os.path.join(os.path.dirname(__file__),'../../../public/campaigns/plassey/sprites')
import json,sys
from PIL import Image
meta=json.load(open(os.path.join(SHEETS,'sprites.json')))
def frame(m,key):
    i=m['order'].index(key); w,h=m['cell']; c=m['cols']
    im=Image.open(os.path.join(SHEETS,m['img'])).convert('RGBA')
    return im.crop(((i%c)*w,(i//c)*h,(i%c)*w+w,(i//c)*h+h))
def comp(m,a,d,f):
    w,h=m['cell']
    bg=Image.new('RGBA',(w,h),(0,0,0,0))
    try:
        sh=frame(m,f'S:{a}:{d}:{0 if a!="die" else m["anims"][a]-1}')
        r,g,b,al=sh.split(); al=al.point(lambda v:int(v*.38)); bg.alpha_composite(Image.merge('RGBA',(r,g,b,al)))
    except ValueError: pass
    bg.alpha_composite(frame(m,f'{a}:{d}:{f}')); return bg
rows=[]
ids=sys.argv[1].split(',')
for id in ids:
    m=meta[id]; row=[]
    dirs=m['dirs']
    for d in range(dirs): row.append(comp(m,'idle',d,0))
    for a in m['anims']:
        if a=='idle': continue
        for f in range(m['anims'][a]): row.append(comp(m,a,1,f))
    rows.append(row)
W=max(sum(i.width for i in r) for r in rows); H=sum(max(i.height for i in r) for r in rows)
out=Image.new('RGBA',(W,H),(176,170,120,255))
y=0
for r in rows:
    x=0
    for i in r: out.alpha_composite(i,(x,y)); x+=i.width
    y+=max(i.height for i in r)
scale=float(sys.argv[2]) if len(sys.argv)>2 else .5
out=out.resize((int(W*scale),int(H*scale)),Image.LANCZOS)
out.convert('RGB').save(sys.argv[3] if len(sys.argv)>3 else 'review.png')
print(out.size)
