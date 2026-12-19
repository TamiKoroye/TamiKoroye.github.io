#!/usr/bin/env python3
"""Rebuild a binary glTF with its embedded textures scaled down for phones.

usage: python3 -I tools/shrink-glb.py IN.glb OUT.glb [max_px=1024]

Geometry, skin, joints and materials are copied byte for byte. Only image buffers change: each texture larger than
max_px is resized (Lanczos). Colour and roughness maps are written as JPEG (quality 90); normal maps stay PNG, because
JPEG blocking shows up as shading noise in a normal map. Why: the supplied cast models carry three 2048 px maps each,
which is about 64 MB of GPU memory per actor once mipmapped; at 1024 px it is a quarter of that.
"""
import io, json, struct, sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
cap = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
d = open(src, 'rb').read()
jlen = struct.unpack('<I', d[12:16])[0]
g = json.loads(d[20:20 + jlen])
bin_off = 20 + jlen + 8
blob = d[bin_off:bin_off + struct.unpack('<I', d[20 + jlen:24 + jlen])[0]]

normal_imgs = set()
for m in g.get('materials', []):
    if 'normalTexture' in m: normal_imgs.add(g['textures'][m['normalTexture']['index']]['source'])

new_views = {}
for i, im in enumerate(g.get('images', [])):
    bv = g['bufferViews'][im['bufferView']]
    raw = blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    pic = Image.open(io.BytesIO(raw))
    if max(pic.size) > cap:
        k = cap / max(pic.size); pic = pic.resize((round(pic.size[0] * k), round(pic.size[1] * k)), Image.LANCZOS)
    out = io.BytesIO()
    if i in normal_imgs or pic.mode in ('RGBA', 'LA'):
        pic.save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
    else:
        pic.convert('RGB').save(out, 'JPEG', quality=90); im['mimeType'] = 'image/jpeg'
    new_views[im['bufferView']] = out.getvalue()

# rebuild the binary chunk, every buffer view in its old order, 4-byte aligned
parts, off = [], 0
for vi, bv in enumerate(g['bufferViews']):
    data = new_views.get(vi)
    if data is None: data = blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    pad = (-off) % 4
    if pad: parts.append(b'\0' * pad); off += pad
    bv['byteOffset'] = off; bv['byteLength'] = len(data); parts.append(data); off += len(data)
nb = b''.join(parts); nb += b'\0' * ((-len(nb)) % 4)
g['buffers'] = [{'byteLength': len(nb)}]
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
total = 12 + 8 + len(js) + 8 + len(nb)
with open(dst, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, total))
    f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
    f.write(struct.pack('<I4s', len(nb), b'BIN\0')); f.write(nb)
print(f'{src}: {len(d)} -> {total} bytes')
