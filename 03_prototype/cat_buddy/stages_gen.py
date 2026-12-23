"""🏆 12 стадий питомца-Котопыта.
Переиспользует части кота из render_cats.py (head/face/body/tail/paws),
добавляет стадии-растения и accessories (капля/цветы/фонарь/снег/ Corona).
Выход: bufs/*.svg (128x128) + index.html-снипеты с data-URI для вставки в BUDDY_IMG.
"""
import os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_cats import head, face, body, tail, paws, whiskers, ORANGE, ORANGE_D, LIGHT, PAW, PINK, EYE, BROWN

GREEN='#7cb342'; GREEN_D='#3d7a3a'; SOIL='#8a6a3a'; SOIL_D='#6d5230'; GOLD='#f6c945'

# ---------- примитивы ----------
def mound(w=34,h=12,cy=100,fill=SOIL):
    return f'<ellipse cx="64" cy="{cy}" rx="{w}" ry="{h}" fill="{fill}"/><ellipse cx="64" cy="{cy-2}" rx="{w-8}" ry="{h-4}" fill="{SOIL_D}"/>'
def crack():
    return '<path d="M56 96 L60 102 L57 106 M72 96 L69 101" stroke="#5b4326" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
def stem(h=30,top=64,base=100):
    return f'<path d="M64 {base} Q62 {base-h*0.6} 64 {base-h}" stroke="{GREEN}" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
def leaf(cx,cy,dx=1,dy=0,rot=0,s=1,fill=GREEN):
    return (f'<ellipse cx="{cx}" cy="{cy}" rx="{7*s}" ry="{3.6*s}" fill="{fill}" '
            f'transform="rotate({rot} {cx} {cy})"/>')
def sprout2(h=26):
    return (stem(h)
      + leaf(56,100-h,  rot=-35, s=.9)
      + leaf(72,100-h,  rot=35,  s=.9))
def flowerhead(cx,cy,r=6,pet=5,fill='#f2a0a8',mid=GOLD):
    s=[]
    for i in range(pet):
        a=i*2*3.14159/pet
        s.append(f'<circle cx="{cx+r*0.9*(1+ (i%2)*0.15)*__import__("math").cos(a):.1f}" cy="{cy+r*0.9*__import__("math").sin(a):.1f}" r="{r*0.62:.1f}" fill="{fill}"/>')
    s.append(f'<circle cx="{cx}" cy="{cy}" r="{r*0.5:.1f}" fill="{mid}"/>')
    return ''.join(s)
def grass(cx,cy,n=5):
    return ''.join(f'<path d="M{cx-6+i*3} {cy} Q{cx-8+i*3} {cy-7} {cx-5+i*3} {cy-10}" stroke="{GREEN}" stroke-width="1.6" fill="none" stroke-linecap="round"/>' for i in range(n))

# ---------- стадии ----------
def st_dirt():
    return mound() + crack()
def st_seed():
    return (mound() + '<ellipse cx="64" cy="97" rx="5.5" ry="4" fill="#c99a5b" stroke="#a87c44" stroke-width="1.2"/>'
            + '<path d="M62 95 Q64 93.5 66 95" stroke="#a87c44" stroke-width="1.1" fill="none"/>' + crack())
def st_sprout():
    return mound() + sprout2(24)
def st_leaf2():
    return mound() + stem(34) + leaf(54,78,rot=-38,s=1.15) + leaf(74,72,rot=38,s=1.15) + grass(40,102) + grass(88,102,4)
def st_kitten():
    return (mound(30,10)
      + tail('down',64) + body(64,86,22,19)
      + head(cx=64,cy=52) + face() + whiskers()
      + paws('front')
      + leaf(78,34,rot=30,s=.8))
def st_kittenleaf():
    return (mound(30,10)
      + tail('down',64) + body(64,86,22,19)
      + head(cx=64,cy=52) + face() + whiskers()
      + paws('front')
      + '<path d="M64 34 Q60 28 64 24" stroke="'+GREEN+'" stroke-width="2" fill="none" stroke-linecap="round"/>'
      + leaf(70,26,rot=-30,s=.9) + leaf(58,26,rot=30,s=.9))
def st_teen():
    return (tail('curl') + body() + head()
      + face() + whiskers() + paws('front')
      + '<rect x="52" y="70" width="24" height="6" rx="3" fill="#e2707a"/>'
      + '<path d="M74 72 Q80 74 82 70" stroke="#e2707a" stroke-width="4" fill="none" stroke-linecap="round"/>')
def st_can():
    can=('<rect x="24" y="76" width="16" height="12" rx="3" fill="#9db8c8"/>'
         '<path d="M40 80 L30 72" stroke="#9db8c8" stroke-width="3" stroke-linecap="round"/>'
         '<circle cx="29" cy="71" r="2.6" fill="#9db8c8"/>'
         '<path d="M46 70 Q46 66 52 66" stroke="#9db8c8" stroke-width="2.4" fill="none" stroke-linecap="round"/>')
    drops='<circle cx="24" cy="74" r="1.8" fill="#7ab8e8"/><circle cx="21" cy="78" r="1.5" fill="#7ab8e8"/><circle cx="19" cy="82" r="1.2" fill="#7ab8e8"/>'
    return (tail('curl') + body() + head() + face() + whiskers() + paws('front') + can + drops)
def st_crown():
    return (tail('curl') + body() + head() + face() + whiskers() + paws('front')
      + flowerhead(52,30,4,5,'#f2a0a8') + flowerhead(64,26,5,5,'#e8b93a') + flowerhead(76,30,4,5,'#a8c8f0'))
def st_hat():
    hat=('<ellipse cx="64" cy="34" rx="24" ry="5" fill="#e8c97a"/>'
         '<path d="M52 34 Q52 18 64 16 Q76 18 76 34 Z" fill="#e8c97a" stroke="#c9a85b" stroke-width="1.4"/>'
         '<path d="M52 31 Q64 34 76 31" stroke="#b3541e" stroke-width="2.4" fill="none" stroke-linecap="round"/>')
    return (tail('curl') + body() + head() + face() + whiskers() + paws('front') + hat)
def st_lantern():
    lan=('<path d="M92 30 Q92 26 96 26" stroke="#8a6a3a" stroke-width="1.6" fill="none"/>'
         '<rect x="90" y="28" width="12" height="14" rx="3" fill="#f6c945" stroke="#c9971e" stroke-width="1.4"/>'
         '<circle cx="96" cy="35" r="3" fill="#fff8dd"/>')
    glow='<circle cx="96" cy="35" r="10" fill="#f6c945" opacity=".28"/><circle cx="96" cy="35" r="16" fill="#f6c945" opacity=".14"/>'
    return (tail('curl') + body() + head() + face() + whiskers() + paws('front')
      + '<path d="M84 58 Q92 56 92 48" stroke="{PAW}" stroke-width="4" fill="none" stroke-linecap="round"/>'.format(PAW=PAW)
      + glow + lan)
def st_spirit():
    halo='<ellipse cx="64" cy="26" rx="20" ry="5" fill="none" stroke="{GOLD}" stroke-width="2.6" opacity=".9"/>'.format(GOLD=GOLD)
    spark='<circle cx="36" cy="34" r="2" fill="{G}"/><circle cx="92" cy="30" r="2.4" fill="{G}"/><circle cx="30" cy="60" r="1.6" fill="{G}"/><circle cx="98" cy="62" r="1.8" fill="{G}"/><circle cx="46" cy="20" r="1.4" fill="{G}"/><circle cx="84" cy="18" r="1.6" fill="{G}"/>'.format(G=GOLD)
    return (tail('up') + body() + head() + face(happy=True) + whiskers() + paws('front')
      + flowerhead(50,28,3.6,5,'#f2a0a8') + flowerhead(64,24,4.4,5,'#e8b93a') + flowerhead(78,28,3.6,5,'#a8c8f0')
      + halo + spark)

# face(happy) требует support; head() уже умеет blush
# правим face: добавляем happy в render_cats? — он уже есть (happy=^_^)

STAGES=[  # img-ключ, фон, svg-тело
 ('st_dirt',   '#f0ece2', st_dirt()),
 ('st_seed',   '#f0ece2', st_seed()),
 ('st_sprout', '#eef3e8', st_sprout()),
 ('st_leaf2',  '#eef3e8', st_leaf2()),
 ('st_kitten', '#eef3e8', st_kitten()),
 ('st_kleaf',  '#eef3e8', st_kittenleaf()),
 ('st_teen',   '#eef3e8', st_teen()),
 ('st_can',    '#eef3e8', st_can()),
 ('st_crown',  '#fdf3f4', st_crown()),
 ('st_hat',    '#fdf3d8', st_hat()),
 ('st_lantern','#ece7f2', st_lantern()),
 ('st_spirit', '#eef3e8', st_spirit()),
]

def svg_of(inner,bg,label):
    # фон: мягкий овал-подложка (прозрачные углы), а не прямоугольник во весь кадр
    pad='<ellipse cx="64" cy="66" rx="56" ry="54" fill="{bg}" opacity="0.9"/>'
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">'
      + pad.format(bg=bg) +
      f'{inner}<text x="64" y="126" font-family="sans-serif" font-weight="800" font-size="11" fill="#8a9a7b" text-anchor="middle" letter-spacing="1">{label}</text></svg>')

os.makedirs('cat_buddy/stages',exist_ok=True)
lines=[]
for img,bg,inner in STAGES:
    open(f'cat_buddy/stages/{img}.svg','w').write(svg_of(inner,bg,img[3:]))
    lines.append(f'{img}: "{img}"')

# data-URI сниппет
uri=[]
for img,bg,inner in STAGES:
    enc=urllib.parse.quote(svg_of(inner,bg,''),safe='')
    uri.append(f'  {img}:"data:image/svg+xml,{enc}",')
open('cat_buddy/stages/uri_snippet.txt','w').write('\n'.join(uri))
# sheet
sheet='<svg xmlns="http://www.w3.org/2000/svg" width="'+str(128*12//1)+'" height="256" viewBox="0 0 1536 256">'
for i,(img,bg,inner) in enumerate(STAGES):
    sheet+=f'<g transform="translate({(i%12)*128},{(i//12)*128})">'+svg_of(inner,bg,img[3:])+'</g>'
sheet+='</svg>'
open('cat_buddy/stages/sheet.svg','w').write(sheet)
print('ok', len(STAGES),'стадий; snippet:',sum(len(x) for x in uri),'байт')
