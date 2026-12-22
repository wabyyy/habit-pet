# Chen-notation conceptual ERD for Habit Pet -> SVG
import sys, math
W, H = 3000, 2250
out = []
def esc(t): return t.replace('&','&amp;').replace('<','&lt;')
EW, EH = 190, 64      # entity box
DW, DH = 170, 84      # diamond
AX, AY = 70, 26       # attribute oval radii
ent = {}   # name -> (x,y,weak)
rel = {}   # name -> (x,y,ident)
lines, shapes, labels = [], [], []

def entity(k, label, x, y, weak=False):
    ent[k] = (x, y, weak, label)
def relation(k, label, x, y, ident=False):
    rel[k] = (x, y, ident, label)

def border_point(cx, cy, tx, ty, kind):
    """point on shape border toward (tx,ty)"""
    dx, dy = tx - cx, ty - cy
    if dx == 0 and dy == 0: return cx, cy
    if kind == 'ent':
        sx = (EW/2)/abs(dx) if dx else 1e9
        sy = (EH/2)/abs(dy) if dy else 1e9
        s = min(sx, sy)
    elif kind == 'rel':
        s = 1/((abs(dx)/(DW/2)) + (abs(dy)/(DH/2)))
    else:
        s = 1/math.sqrt((dx/AX)**2 + (dy/AY)**2)
    return cx + dx*s, cy + dy*s

def node(k):
    if k in ent: x, y = ent[k][:2]; return x, y, 'ent'
    x, y = rel[k][:2]; return x, y, 'rel'

def link(a, b, card='', total=False, role='', via=None):
    """a = relationship, b = entity. card label near entity end."""
    ax, ay, ak = node(a); bx, by, bk = node(b)
    if via:
        p1 = border_point(ax, ay, via[0][0], via[0][1], ak)
        pts = [p1] + via + [border_point(bx, by, via[-1][0], via[-1][1], bk)]
    else:
        pts = [border_point(ax, ay, bx, by, ak), border_point(bx, by, ax, ay, bk)]
    d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    if total:
        lines.append(f'<path d="{d}" class="ln" style="stroke-width:9"/><path d="{d}" style="stroke:#fff;stroke-width:4;fill:none"/>')
    else:
        lines.append(f'<path d="{d}" class="ln"/>')
    (x1, y1), (x2, y2) = pts[-2], pts[-1]
    L = math.hypot(x2-x1, y2-y1) or 1
    ux, uy = (x2-x1)/L, (y2-y1)/L
    lx, ly = x2 - ux*30 - uy*16, y2 - uy*30 + ux*16
    txt = card + (f'（{role}）' if role else '')
    if txt:
        labels.append(f'<text x="{lx:.0f}" y="{ly+6:.0f}" class="card">{esc(txt)}</text>')

def attr(owner, label, x, y, key=False, partial=False, derived=False):
    ox, oy, ok = node(owner)
    p1 = border_point(ox, oy, x, y, ok); p2 = border_point(x, y, ox, oy, 'attr')
    lines.append(f'<line x1="{p1[0]:.1f}" y1="{p1[1]:.1f}" x2="{p2[0]:.1f}" y2="{p2[1]:.1f}" class="aln"/>')
    rx = max(AX, 11*len(label) + 22)
    dash = ' stroke-dasharray="7 5"' if derived else ''
    shapes.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{AY}" class="attr"{dash}/>')
    deco = ''
    if key: deco = ' text-decoration="underline"'
    shapes.append(f'<text x="{x}" y="{y+6}" class="at"{deco}>{esc(label)}</text>')
    if partial:
        w = 15.5*len(label)
        shapes.append(f'<line x1="{x-w/2}" y1="{y+11}" x2="{x+w/2}" y2="{y+11}" stroke="#222" stroke-width="1.6" stroke-dasharray="5 3"/>')

def draw_nodes():
    for k, (x, y, weak, label) in ent.items():
        shapes.append(f'<rect x="{x-EW/2}" y="{y-EH/2}" width="{EW}" height="{EH}" class="ent"/>')
        if weak:
            shapes.append(f'<rect x="{x-EW/2+6}" y="{y-EH/2+6}" width="{EW-12}" height="{EH-12}" class="ent"/>')
        shapes.append(f'<text x="{x}" y="{y+8}" class="et">{esc(label)}</text>')
    for k, (x, y, ident, label) in rel.items():
        pts = lambda d: f'{x},{y-DH/2+d} {x+DW/2-d*2},{y} {x},{y+DH/2-d} {x-DW/2+d*2},{y}'
        shapes.append(f'<polygon points="{pts(0)}" class="rel"/>')
        if ident:
            shapes.append(f'<polygon points="{pts(8)}" class="rel"/>')
        shapes.append(f'<text x="{x}" y="{y+7}" class="rt">{esc(label)}</text>')

exec(open(sys.argv[1], encoding='utf-8').read())   # layout file
draw_nodes()
css = '''
.ln{stroke:#222;stroke-width:2.2;fill:none}.aln{stroke:#555;stroke-width:1.5}
.ent{fill:#fff6d9;stroke:#222;stroke-width:2.4}.rel{fill:#dcecff;stroke:#222;stroke-width:2.2}
.attr{fill:#fff;stroke:#444;stroke-width:1.6}
text{font-family:"Microsoft JhengHei","Noto Sans TC",sans-serif;text-anchor:middle;fill:#111}
.et{font-size:24px;font-weight:700}.rt{font-size:21px;font-weight:700}.at{font-size:17px}
.card{font-size:20px;font-weight:700;fill:#b00020}.ttl{font-size:38px;font-weight:700;text-anchor:start}
.lg{font-size:18px;text-anchor:start}
'''
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       f'<style>{css}</style><rect width="{W}" height="{H}" fill="#fff"/>']
svg += lines + shapes + labels + extra
svg.append('</svg>')
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(svg))
