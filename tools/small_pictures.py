"""Half-size copies of the big pictures, for phones and slow computers (src/quality.js says who gets them).
Run from the project folder: python3 tools/small_pictures.py. Needs ffmpeg and numpy."""
import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor

LIST = []
def sky(p, out):
    # the sky is stored as light, not colours: read it, add up each four dots, write it again (ffmpeg would cut the sun off at plain white)
    import numpy as np
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w); d = np.frombuffer(b, np.uint8, offset=j + 1); o = 0; im = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        assert d[o] == 2 and d[o + 1] == 2; o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[o]); o += 1
                if n > 128: im[y, c, x:x + n - 128] = d[o]; o += 1; x += n - 128
                else: im[y, c, x:x + n] = d[o:o + n]; o += n; x += n
    f = im[:, :3].astype(np.float64) * np.exp2(im[:, 3:4].astype(np.float64) - 136); f = f.reshape(h // 2, 2, 3, w // 2, 2).mean(axis=(1, 4))
    m = f.max(axis=1); e = np.ceil(np.log2(np.maximum(m, 1e-30))); e += (m >= np.exp2(e)); r = np.zeros((h // 2, 4, w // 2), np.uint8); r[:, :3] = np.clip(f * np.exp2(8 - e)[:, None], 0, 255); r[:, 3] = np.clip(e + 128, 0, 255)
    with open(out, 'wb') as F:
        F.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (h // 2, w // 2))
        for y in range(h // 2):
            F.write(bytes([2, 2, (w // 2) >> 8, (w // 2) & 255]))
            for c in range(4):
                a = r[y, c].tobytes(); x = 0; lit = bytearray()
                def flush():
                    while lit: k = min(128, len(lit)); F.write(bytes([k]) + bytes(lit[:k])); del lit[:k]
                while x < len(a):
                    k = 1
                    while x + k < len(a) and a[x + k] == a[x] and k < 127: k += 1
                    if k > 3: flush(); F.write(bytes([128 + k, a[x]]))
                    else: lit += a[x:x + k]
                    x += k
                flush()

def one(p):
    out = os.path.join('public/small', p[len('public/'):]); os.makedirs(os.path.dirname(out), exist_ok=True)
    if p.endswith('.hdr'): sky(p, out); LIST.append('/' + p[len('public/'):]); return
    w = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout.strip().strip(',') or 0)
    if w < 1024: return
    q = ['-q:v', '3', '-pix_fmt', 'yuvj444p'] if p.endswith('.jpg') else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-vf', 'scale=iw/2:ih/2:flags=area', *q, out], check=True)
    if os.path.getsize(out) < os.path.getsize(p) * 0.8: LIST.append('/' + p[len('public/'):])
    else: os.remove(out)
files = [os.path.join(d, f) for d in ('public/tex', 'public/trees', 'public/people', 'public/rider', 'public/sky') for f in sorted(os.listdir(d)) if f.endswith(('.jpg', '.png', '.hdr')) and not f.startswith('impostors')]
with ThreadPoolExecutor(6) as ex: list(ex.map(one, files))
open('src/small.json', 'w').write(json.dumps(sorted(LIST), indent=0) + '\n'); print(len(LIST), 'pictures')
