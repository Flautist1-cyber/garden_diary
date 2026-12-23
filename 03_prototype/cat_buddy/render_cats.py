"""Рендер 5 поз кота-домового Котопыта в PNG через рендеринг SVG-поз по частям.
Берём общий код кота (голова+тело) и меняем только аксессуары/эмоции.
Также пишем отдельный PNG на каждую позу 256x256 + спрайт-лист."""
import re, base64, os

# --- общие палитры ---
ORANGE   = '#e8913a'
ORANGE_D = '#c96f1e'
LIGHT    = '#f7e8c8'
PAW      = '#f2a86c'
PINK     = '#e2707a'
EYE      = '#3a2b1a'
BROWN    = '#8a6a3a'

def head(eyebrow=False, ears='up', cx=64, cy=48, r=24, stripes=True, cheek=None, blush=False):
    """Голова: уши, полоски, глаза-нос-рот"""
    s = []
    # уши
    if ears == 'up':
        s.append(f'<path d="M{cx-18} {cy-14} L{cx-22} {cy-34} L{cx-6} {cy-22} Z" fill="{ORANGE}"/>')
        s.append(f'<path d="M{cx+18} {cy-14} L{cx+22} {cy-34} L{cx+6} {cy-22} Z" fill="{ORANGE}"/>')
        s.append(f'<path d="M{cx-16} {cy-16} L{cx-19} {cy-29} L{cx-8} {cy-21} Z" fill="{PAW}"/>')
        s.append(f'<path d="M{cx+16} {cy-16} L{cx+19} {cy-29} L{cx+8} {cy-21} Z" fill="{PAW}"/>')
    else:  # прижаты
        s.append(f'<path d="M{cx-19} {cy-10} L{cx-24} {cy-26} L{cx-8} {cy-18} Z" fill="{ORANGE}"/>')
        s.append(f'<path d="M{cx+19} {cy-10} L{cx+24} {cy-26} L{cx+8} {cy-18} Z" fill="{ORANGE}"/>')
        s.append(f'<path d="M{cx-17} {cy-12} L{cx-20} {cy-23} L{cx-10} {cy-17} Z" fill="{PAW}"/>')
        s.append(f'<path d="M{cx+17} {cy-12} L{cx+20} {cy-23} L{cx+10} {cy-17} Z" fill="{PAW}"/>')
    if stripes:
        s.append(f'<path d="M{cx-8} {cy-22} Q{cx} {cy-26} {cx+8} {cy-22}" stroke="{ORANGE_D}" stroke-width="3" fill="none" stroke-linecap="round"/>')
    # глаза-нос-рот задаёт pose_face
    # морда
    s.append(f'<ellipse cx="{cx}" cy="{cy+10}" rx="13" ry="10" fill="{LIGHT}"/>')
    # румянец
    if blush:
        s.append(f'<ellipse cx="{cx-14}" cy="{cy+8}" rx="5" ry="3" fill="#f2a0a8" opacity="0.6"/>')
        s.append(f'<ellipse cx="{cx+14}" cy="{cy+8}" rx="5" ry="3" fill="#f2a0a8" opacity="0.6"/>')
    # бровь
    if eyebrow:
        s.append(f'<path d="M{cx-14} {cy-9} L{cx-5} {cy-11}" stroke="{ORANGE_D}" stroke-width="2.4" stroke-linecap="round"/>')
    return ''.join(s)

def face(open_=True, sad=False, happy=False, wink=False, tear=False):
    """Глаза + нос + рот"""
    s = []
    ey = 50 if sad else 46
    if happy:  # ^_^ глаза
        s.append(f'<path d="M50 {ey} Q55 {ey-4} 60 {ey}" stroke="{EYE}" stroke-width="2.6" fill="none" stroke-linecap="round"/>')
        s.append(f'<path d="M68 {ey} Q73 {ey-4} 78 {ey}" stroke="{EYE}" stroke-width="2.6" fill="none" stroke-linecap="round"/>')
    elif wink:  # один прищурен
        s.append(f'<circle cx="55" cy="{ey}" r="4.5" fill="#fff"/><circle cx="53" cy="{ey+1}" r="2.8" fill="{EYE}"/>')
        s.append(f'<path d="M68 {ey} Q73 {ey-2} 78 {ey}" stroke="{EYE}" stroke-width="2.4" fill="none" stroke-linecap="round"/>')
    elif sad:  # полузакрытые
        s.append(f'<circle cx="55" cy="{ey}" r="4.5" fill="#fff"/><circle cx="73" cy="{ey}" r="4.5" fill="#fff"/>')
        s.append(f'<circle cx="55" cy="{ey+2}" r="2.8" fill="{EYE}"/><circle cx="73" cy="{ey+2}" r="2.8" fill="{EYE}"/>')
        s.append(f'<path d="M50 {ey-3} L60 {ey-1} M78 {ey-3} L68 {ey-1}" stroke="{ORANGE_D}" stroke-width="2.4" stroke-linecap="round"/>')
    else:
        s.append(f'<circle cx="55" cy="{ey}" r="4.5" fill="#fff"/><circle cx="73" cy="{ey}" r="4.5" fill="#fff"/>')
        s.append(f'<circle cx="56" cy="{ey+1}" r="2.8" fill="{EYE}"/><circle cx="74" cy="{ey+1}" r="2.8" fill="{EYE}"/>')
        s.append(f'<circle cx="57" cy="{ey}" r="1" fill="#fff"/><circle cx="75" cy="{ey}" r="1" fill="#fff"/>')
    # нос
    ny = 58 if sad else 54
    s.append(f'<path d="M61 {ny} Q64 {ny-2} 67 {ny} Q64 {ny+4} 61 {ny}Z" fill="{PINK}"/>')
    # рот
    if sad:
        s.append(f'<path d="M58 {ny+6} Q64 {ny+2} 70 {ny+6}" stroke="{BROWN}" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    elif happy:
        s.append(f'<path d="M57 {ny+4} Q64 {ny+10} 71 {ny+4}" stroke="{BROWN}" stroke-width="1.8" fill="none" stroke-linecap="round"/>')
    else:
        s.append(f'<path d="M64 {ny+3} Q60 {ny+7} 57 {ny+4} M64 {ny+3} Q68 {ny+7} 71 {ny+4}" stroke="{BROWN}" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    # слезинка
    if tear:
        s.append(f'<path d="M50 {ey+6} Q48 {ey+10} 50 {ey+11} Q52 {ey+10} 50 {ey+6}Z" fill="#7ab8e8"/>')
    return ''.join(s)

def body(cx=64, cy=84, rx=26, ry=22, belly=True):
    s = [f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{ORANGE}"/>']
    if belly:
        s.append(f'<ellipse cx="{cx}" cy="{cy+6}" rx="16" ry="14" fill="{LIGHT}"/>')
    return ''.join(s)

def tail(kind='curl', cx=64):
    if kind == 'curl':
        return f'<path d="M38 96 Q18 92 20 74 Q22 60 34 58" fill="none" stroke="{ORANGE}" stroke-width="9" stroke-linecap="round"/>'
    if kind == 'down':
        return f'<path d="M40 98 Q24 98 26 84 Q28 72 38 70" fill="none" stroke="{ORANGE}" stroke-width="9" stroke-linecap="round"/>'
    if kind == 'up':
        return f'<path d="M40 96 Q18 88 24 70 Q28 58 38 58" fill="none" stroke="{ORANGE}" stroke-width="9" stroke-linecap="round"/>'
    return ''

def paws(kind='front', cx=64):
    if kind == 'front':
        return f'<ellipse cx="{cx-12}" cy="102" rx="8" ry="5" fill="{PAW}"/><ellipse cx="{cx+12}" cy="102" rx="8" ry="5" fill="{PAW}"/>'
    if kind == 'up':
        return f'<ellipse cx="{cx-22}" cy="72" rx="7" ry="6" fill="{PAW}" transform="rotate(-20 {cx-22} 72)"/><ellipse cx="{cx+22}" cy="72" rx="7" ry="6" fill="{PAW}" transform="rotate(20 {cx+22} 72)"/>'
    return ''

def whiskers(cx=64):
    return (f'<path d="M{cx-18} 54 L{cx-30} 52 M{cx-18} 58 L{cx-29} 60 M{cx+18} 54 L{cx+30} 52 M{cx+18} 58 L{cx+29} 60" '
            f'stroke="#b8935f" stroke-width="1.4" stroke-linecap="round"/>')

# ---------- ПОзы ----------
def pose_idle():
    return (tail('curl') + body() + head() + face() + whiskers() +
            paws('front'))

def pose_writing():
    notebook = ('<rect x="22" y="72" width="34" height="26" rx="4" fill="#fff" stroke="#c8b894" stroke-width="2" transform="rotate(-8 39 85)"/>'
                '<path d="M28 80 L48 76 M29 86 L50 82 M30 92 L51 88" stroke="#a8b8a0" stroke-width="1.6" stroke-linecap="round" transform="rotate(-8 39 85)"/>')
    pencil = ('<ellipse cx="56" cy="82" rx="7" ry="5" fill="#f2a86c" transform="rotate(-20 56 82)"/>'
              '<rect x="42" y="74" width="18" height="4" rx="2" fill="#e8b93a" transform="rotate(-30 51 76)"/>'
              '<path d="M40 78 L43 74 L45 78 Z" fill="#8a6a3a" transform="rotate(-30 42 76)"/>')
    return (notebook + body(74, 86, 24, 20) + head(cx=72, cy=50) + face() + whiskers(72) +
            pencil + '<ellipse cx="88" cy="102" rx="8" ry="5" fill="#f2a86c"/>')

def pose_thinking():
    scratch = ('<ellipse cx="90" cy="30" rx="7" ry="6" fill="#f2a86c"/>'
               '<path d="M84 26 L78 18 M88 24 L84 15 M92 24 L90 14" stroke="#f2a86c" stroke-width="4" stroke-linecap="round"/>')
    bubble = ('<circle cx="102" cy="22" r="9" fill="#fff" stroke="#c8b894" stroke-width="1.5"/>'
              '<text x="102" y="26" font-family="sans-serif" font-weight="800" font-size="11" fill="#8a9a7b" text-anchor="middle">?</text>'
              '<circle cx="95" cy="34" r="3" fill="#fff" stroke="#c8b894" stroke-width="1.2"/>')
    return (tail('curl') + body() + head(eyebrow=True) + face(wink=True) + whiskers() +
            scratch + bubble + paws('front'))

def pose_sad():
    cloud = ('<ellipse cx="100" cy="20" rx="10" ry="6" fill="#c8d4e0"/>'
             '<circle cx="94" cy="20" r="5" fill="#c8d4e0"/><circle cx="104" cy="18" r="6" fill="#c8d4e0"/>'
             '<path d="M96 27 L95 32 M100 27 L99 32 M104 27 L103 32" stroke="#7ab8e8" stroke-width="1.6" stroke-linecap="round"/>')
    return (tail('down') + body(64, 86, 25, 20) + head(ears='down', cy=52) +
            face(sad=True, tear=True) + whiskers() + cloud + paws('front'))

def pose_party():
    confetti = ('<rect x="22" y="20" width="5" height="5" rx="1" fill="#e8913a" transform="rotate(20 24 22)"/>'
                '<circle cx="100" cy="24" r="3" fill="#7cb342"/>'
                '<rect x="94" y="40" width="4" height="4" rx="1" fill="#e2707a" transform="rotate(-15 96 42)"/>'
                '<circle cx="26" cy="46" r="2.5" fill="#e8b93a"/>'
                '<rect x="30" y="14" width="4" height="4" rx="1" fill="#7ab8e8" transform="rotate(30 32 16)"/>'
                '<circle cx="106" cy="52" r="2" fill="#c96f1e"/>')
    crown = ('<path d="M52 26 L56 14 L64 22 L72 14 L76 26 Z" fill="#f6c945" stroke="#d4a017" stroke-width="1.5"/>'
             '<circle cx="56" cy="14" r="2" fill="#e2707a"/><circle cx="64" cy="21" r="2" fill="#7ab8e8"/>'
             '<circle cx="72" cy="14" r="2" fill="#7cb342"/>')
    medal = ('<ellipse cx="64" cy="92" rx="6" ry="7" fill="#f6c945" stroke="#d4a017" stroke-width="1.5"/>'
             '<path d="M62 89 L64 93 L66 89" stroke="#d4a017" stroke-width="1.2" fill="none"/>')
    return (tail('up') + body() + head(blush=True) + face(happy=True) + crown +
            whiskers() + paws('up') + confetti + medal)

POSES = {
    'idle':     pose_idle(),
    'writing':  pose_writing(),
    'thinking': pose_thinking(),
    'sad':      pose_sad(),
    'party':    pose_party(),
}

BG = {'idle':'#eef3e8','writing':'#eef3e8','thinking':'#eef3e8','sad':'#e8ecf0','party':'#fdf3d8'}

# ---------- сборка ----------
def svg_of(pose, with_label=True, with_bg=True):
    inner = POSES[pose]
    bg = f'<ellipse cx="64" cy="66" rx="56" ry="54" fill="{BG[pose]}" opacity="0.9"/>' if with_bg else ''
    lbl = ''
    if with_label:
        lbl = f'<text x="64" y="126" font-family="sans-serif" font-weight="800" font-size="11" fill="#8a9a7b" text-anchor="middle" letter-spacing="1">{pose.upper()}</text>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">{bg}{inner}{lbl}</svg>'

# ---------- рендер через headless Chrome (по одному поз-файлу) ----------
os.makedirs('poses', exist_ok=True)
for name in POSES:
    open(f'poses/{name}.svg','w').write(svg_of(name, with_label=True))
# спрайт
sheet = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="128" viewBox="0 0 640 128">'
for i, name in enumerate(POSES):
    sheet += f'<g transform="translate({i*128},0)">' + svg_of(name, with_label=True) + '</g>'
sheet += '</svg>'
open('poses/sheet.svg','w').write(sheet)
html = f"""<!doctype html><html><head><meta charset="utf-8"><style>body{{margin:0;background:#fff}}</style></head><body>{sheet}</body></html>"""
open('poses/sheet.html','w').write(html)
print('svg written:', sorted(os.listdir('poses')))
