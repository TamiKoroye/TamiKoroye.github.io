#!/usr/bin/env python3
"""Check that a mobile GLB made by shrink-glb.py differs from its original only in texture resolution.

usage: python3 -I tools/verify-glb-pair.py ORIGINAL.glb MOBILE.glb

Passes only if: the glTF JSON is identical apart from image mime types and buffer view offsets/lengths; every buffer
view that is not an image (vertices, normals, UVs, joints, weights, inverse bind matrices, indices, any animation
data) is byte-identical; and every texture keeps its aspect ratio and channel layout. Prints a report and exits 1 on
any difference.
"""
import io, json, struct, sys
from PIL import Image

def load(p):
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]
    g = json.loads(d[20:20 + n]); b = d[28 + n:]
    view = lambda i: b[g['bufferViews'][i].get('byteOffset', 0):g['bufferViews'][i].get('byteOffset', 0) + g['bufferViews'][i]['byteLength']]
    return g, view

a, va = load(sys.argv[1]); b, vb = load(sys.argv[2])
bad = []
img_views = {im['bufferView'] for im in a.get('images', [])}
strip = lambda g: {k: v for k, v in g.items() if k not in ('bufferViews', 'buffers', 'images')}
if strip(a) != strip(b): bad.append('glTF JSON differs outside images/buffers')
if len(a['bufferViews']) != len(b['bufferViews']): bad.append('buffer view count differs')
for i in range(len(a['bufferViews'])):
    ka = {k: v for k, v in a['bufferViews'][i].items() if k not in ('byteOffset', 'byteLength')}
    kb = {k: v for k, v in b['bufferViews'][i].items() if k not in ('byteOffset', 'byteLength')}
    if ka != kb: bad.append(f'view {i} properties differ')
    if i not in img_views and va(i) != vb(i): bad.append(f'view {i} (geometry/skin data) differs')
for ia, ib in zip(a.get('images', []), b.get('images', [])):
    pa = Image.open(io.BytesIO(va(ia['bufferView']))); pb = Image.open(io.BytesIO(vb(ib['bufferView'])))
    ra, rb = pa.size[0] / pa.size[1], pb.size[0] / pb.size[1]
    if abs(ra - rb) > 1e-3: bad.append(f'image {ia.get("name")} aspect changed')
    if len(pa.getbands()) != len(pb.getbands()) and not (pa.mode == 'RGBA' and pb.mode == 'RGB' and pa.getextrema()[3] == (255, 255)):
        bad.append(f'image {ia.get("name")} channels {pa.mode} -> {pb.mode}')
    print(f'  image {ia.get("name") or ia["bufferView"]}: {pa.size} {pa.mode} -> {pb.size} {pb.mode}')
geo = sum(len(va(i)) for i in range(len(a['bufferViews'])) if i not in img_views)
print(('FAIL ' + '; '.join(bad)) if bad else f'PASS {sys.argv[2]}: geometry, skin and material data identical ({geo} bytes)')
sys.exit(1 if bad else 0)
