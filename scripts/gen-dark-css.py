# Regenerates src/ui/dark.css from the light chrome rules. Run from the project root: python3 scripts/gen-dark-css.py
import re, sys
FILES = ['styles', 'library', 'library2', 'notebook', 'nav', 'overview']
SKIP = re.compile(r'thumb|cover|tpl-(card|grid|thumb)|paper|page-card|ov-page|sv-|hue|swatch|preview|crop|ruler|hover-nib|zoom-grip|zoom-frame|zoom-zone|zoom-guide|stroke-prev')
def strip_comments(s): return re.sub(r'/\*.*?\*/', '', s, flags=re.S)
def blocks(s):
    out=[]; i=0; media=None
    while i < len(s):
        j = s.find('{', i)
        if j < 0: break
        head = s[i:j].strip()
        if head.startswith('@media') or head.startswith('@supports'):
            # find matching close
            depth=1; k=j+1
            while depth:
                if s[k]=='{': depth+=1
                elif s[k]=='}': depth-=1
                k+=1
            for sel, body in blocks(s[j+1:k-1]): out.append((head+'||'+sel, body))
            i=k; continue
        if head.startswith('@keyframes'):
            depth=1; k=j+1
            while depth:
                if s[k]=='{': depth+=1
                elif s[k]=='}': depth-=1
                k+=1
            i=k; continue
        k = s.find('}', j)
        out.append((head, s[j+1:k])); i=k+1
    return out
def rgba(m, fn):
    r,g,b,a = [float(x) for x in m.groups()]
    return fn(int(r),int(g),int(b),a)
def fmt(a): return ('%.3f' % a).rstrip('0').rstrip('.')
def conv(prop, val, rule):
    bgprop = prop.startswith('background') 
    def f(r,g,b,a):
        if (r,g,b)==(29,29,31) and bgprop and a>=0.5: return 'rgba(62, 60, 56, %s)' % fmt(a)
        if (r,g,b)==(29,29,31): return 'rgba(236, 235, 231, %s)' % fmt(min(1, a*1.15 if prop in ('color','fill','stroke') else a*1.3))
        if (r,g,b)==(255,255,255):
            if bgprop and a>=0.8: return 'rgba(46, 44, 41, %s)' % fmt(a)
            return 'rgba(255, 255, 255, %s)' % fmt(min(0.16, a*0.15) if a > 0.3 else a*0.4)
        if (r,g,b)==(233,230,225): return 'rgba(30, 29, 27, %s)' % fmt(a)
        if (r,g,b)==(40,30,20): return 'rgba(0, 0, 0, %s)' % fmt(min(0.6, a*3))
        if (r,g,b)==(30,25,20): return 'rgba(0, 0, 0, %s)' % fmt(min(0.6, a*2))
        return None
    changed=False
    def sub(m):
        nonlocal changed
        v = rgba(m, f)
        if v is None: return m.group(0)
        changed=True; return v
    out = re.sub(r'rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)', sub, val)
    def hexsub(m):
        nonlocal changed
        h=m.group(0).lower()
        if h in ('#fff','#ffffff'):
            if prop=='color':
                changed=True; return 'var(--on-ink)' if 'var(--ink)' in rule else h
            if bgprop: changed=True; return 'var(--field)'
            if 'box-shadow' in prop: changed=True; return 'var(--panel)'
            return h
        if h=='#fbfaf8': changed=True; return 'var(--panel)'
        return h
    out = re.sub(r'#[0-9a-fA-F]{3,6}\b', hexsub, out)
    return out if changed and out!=val else None
lines=['/* Dark chrome (generated from the light rules; page paper keeps its colours). */']
media_groups={}
for name in FILES:
    src=strip_comments(open(f'src/ui/{name}.css').read())
    for head, body in blocks(src):
        media=None; sel=head
        if '||' in head: media, sel = head.split('||',1)
        if sel.startswith(':root') or sel.startswith('html, body'): continue
        if SKIP.search(sel):
            if re.search(r'rgba\(255, 255, 255|#fff|rgba\(29, 29, 31', body): print('SKIP', sel)
            continue
        decls=[d.strip() for d in body.split(';') if ':' in d]
        new=[]
        for d in decls:
            p,v = d.split(':',1); p=p.strip(); v=v.strip()
            if p.startswith('--'): continue
            c=conv(p, v, body)
            if c: new.append(f'{p}: {c}')
        if not new: continue
        sels=', '.join(":root[data-theme='dark'] "+x.strip() for x in sel.split(','))
        rule=f"{sels} {{ {'; '.join(new)}; }}"
        if media: media_groups.setdefault(media,[]).append(rule)
        else: lines.append(rule)
for m, rs in media_groups.items():
    lines.append(m+' {'); lines += ['  '+r for r in rs]; lines.append('}')
lines.append("/* By hand: accents and the ink-coloured pressed states. */")
lines.append(":root[data-theme='dark'] .chip[aria-pressed='true'] { background: rgba(122, 167, 255, 0.16); border-color: rgba(122, 167, 255, 0.55); color: var(--accent); }")
lines.append(":root[data-theme='dark'] .ruler { color: rgba(29, 29, 31, 0.78); }")
lines.append(":root[data-theme='dark'] .switch:checked { background: #2f7d4f; }")
lines.append(":root[data-theme='dark'] .toggle-row[aria-checked='true'] .switch { background: #34a853; }")
open('src/ui/dark.css','w').write('\n'.join(lines)+'\n')
print(len(lines))
