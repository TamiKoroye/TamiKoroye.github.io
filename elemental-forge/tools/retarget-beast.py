#!/usr/bin/env python3
"""Copy a beast's original animation clips (Part One Revised package, simple 18-23 bone rigs) onto its replacement
rig (Part One pack 02), and write the replacement GLB with those clips added.

usage: python3 -I tools/retarget-beast.py OLD.glb NEW.glb OUT.glb MAP.json [fps=30]

MAP.json: { "bones": { "<old bone>": "<new bone>", ... }, "hips": ["<old hips>", "<new hips>"],
            "rename": ["<old clip prefix>", "<new clip prefix>"] }

Method: for every frame, each mapped old bone's world rotation is compared with its world rotation at rest; that
change is applied to the mapped new bone's world rest rotation, and converted back to a local rotation under the new
bone's animated parent. Unmapped new bones keep their rest pose relative to their parent, so a several-bone neck or
leg follows the bone above it. The old hips' movement away from rest is scaled by the ratio of hip heights and
applied to the new hips. Both rigs face +z with y up (checked by bone positions before mapping). Bones are mapped by
body side and position, not by name: the old rigs call the -x side "L", the new rigs call it "R".
The mesh, skin and textures of NEW are copied unchanged; only animations, accessors and buffer views are added.
"""
import json, struct, sys
import numpy as np

def load(p):
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]
    g = json.loads(d[20:20 + n]); b = bytearray(d[28 + n:28 + n + struct.unpack('<I', d[20 + n:24 + n])[0]])
    return g, b

def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    ncomp = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    assert a['componentType'] == 5126
    stride = v.get('byteStride', 4 * ncomp)
    if stride == 4 * ncomp: return np.frombuffer(bytes(b[off:off + a['count'] * stride]), dtype='<f4').reshape(a['count'], ncomp).astype(np.float64)
    return np.array([np.frombuffer(bytes(b[off + k * stride: off + k * stride + 4 * ncomp]), dtype='<f4') for k in range(a['count'])], dtype=np.float64)

def qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]]) / np.dot(q, q)
def qrot(q, v): return qmul(qmul(q, np.array([v[0], v[1], v[2], 0.0])), qinv(q))[:3]
def slerp(a, b, t):
    d = np.dot(a, b)
    if d < 0: b = -b; d = -d
    if d > 0.9995: r = a + t * (b - a); return r / np.linalg.norm(r)
    th = np.arccos(d); return (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.sin(th)

class Rig:
    def __init__(self, g):
        self.g = g; self.nodes = g['nodes']
        self.par = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}
        self.idx = {n.get('name'): i for i, n in enumerate(self.nodes)}
        self.order = []
        roots = [i for i in range(len(self.nodes)) if i not in self.par]
        st = list(reversed(roots))
        while st:
            i = st.pop(); self.order.append(i); st.extend(reversed(self.nodes[i].get('children', [])))
    def rest(self, i):
        n = self.nodes[i]
        return (np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float))
    def world(self, local):
        # local: i -> (t, r, s); returns i -> (world pos, world rot), uniform-ish scale folded into positions
        W = {}
        for i in self.order:
            t, r, s = local[i]
            if i in self.par:
                pp, pr, ps = W[self.par[i]]
                W[i] = (pp + qrot(pr, t * ps), qmul(pr, r), ps * s)
            else: W[i] = (t.copy(), r.copy(), s.copy())
        return W

_cache = {}
def sample(g, b, anim, rig, t):
    loc = {i: rig.rest(i) for i in range(len(rig.nodes))}
    loc = {i: [v.copy() for v in loc[i]] for i in loc}
    for ch in anim['channels']:
        s = anim['samplers'][ch['sampler']]
        key = (id(g), s['input'], s['output'])
        if key not in _cache: _cache[key] = (acc(g, b, s['input'])[:, 0], acc(g, b, s['output']))
        T, V = _cache[key]
        node, path = ch['target']['node'], ch['target']['path']
        if s.get('interpolation', 'LINEAR') == 'CUBICSPLINE': V = V[1::3]
        if t <= T[0]: v = V[0]
        elif t >= T[-1]: v = V[-1]
        else:
            k = np.searchsorted(T, t) - 1; u = (t - T[k]) / (T[k + 1] - T[k])
            if s.get('interpolation') == 'STEP': v = V[k]
            elif path == 'rotation': v = slerp(V[k] / np.linalg.norm(V[k]), V[k + 1] / np.linalg.norm(V[k + 1]), u)
            else: v = V[k] + u * (V[k + 1] - V[k])
        j = {'translation': 0, 'rotation': 1, 'scale': 2}.get(path)
        if j is not None: loc[node][j] = np.array(v, float)
    return loc

def main():
    old_p, new_p, out_p, map_p = sys.argv[1:5]
    fps = float(sys.argv[5]) if len(sys.argv) > 5 else 30.0
    M = json.load(open(map_p))
    go, bo = load(old_p); gn, bn = load(new_p)
    ro, rn = Rig(go), Rig(gn)
    pairs = [(ro.idx[a], rn.idx[c]) for a, c in M['bones'].items()]
    oh, nh = ro.idx[M['hips'][0]], rn.idx[M['hips'][1]]
    rest_o = ro.world({i: ro.rest(i) for i in range(len(ro.nodes))})
    rest_n_local = {i: rn.rest(i) for i in range(len(rn.nodes))}
    rest_n = rn.world(rest_n_local)
    scale = rest_n[nh][0][1] / max(rest_o[oh][0][1], 1e-6)
    mapped_new = {c: a for a, c in pairs}
    # rest alignment: where a mapped old bone has a mapped child, turn the new bone (in world space) so it points the
    # way the old one did at rest. Without this a new rig resting in an A-pose would keep its arms up through every clip.
    o2n = dict(pairs); A = {}
    def arc(u, v):
        u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); c = np.dot(u, v)
        if c > 0.999999: return np.array([0, 0, 0, 1.0])
        if c < -0.999999:
            ax = np.cross(u, [1, 0, 0]); ax = ax if np.linalg.norm(ax) > 1e-6 else np.cross(u, [0, 1, 0])
            ax /= np.linalg.norm(ax); return np.array([ax[0], ax[1], ax[2], 0.0])
        ax = np.cross(u, v); q = np.array([ax[0], ax[1], ax[2], 1 + c]); return q / np.linalg.norm(q)
    for a, c in pairs:
        kids = [k for k in ro.nodes[a].get('children', []) if k in o2n]
        if not kids or M.get('align') is False or ro.nodes[a].get('name') in M.get('noalign', []): continue
        k = kids[0]
        A[c] = arc(rest_n[o2n[k]][0] - rest_n[c][0], rest_o[k][0] - rest_o[a][0])
    out_anims = []; new_views = []; blob = bytearray(bn)
    def put(arr, comp_type, typ, minmax=False):
        nonlocal blob
        pad = (-len(blob)) % 4; blob += b'\0' * pad
        data = np.asarray(arr, dtype='<f4').tobytes(); off = len(blob); blob += data
        gn['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data)})
        a = {'bufferView': len(gn['bufferViews']) - 1, 'componentType': 5126, 'count': len(arr), 'type': typ}
        if minmax: a['min'] = [float(np.min(arr))]; a['max'] = [float(np.max(arr))]
        gn['accessors'].append(a); return len(gn['accessors']) - 1
    for anim in go.get('animations', []):
        T = max(float(acc(go, bo, s['input'])[-1][0]) for s in anim['samplers'])
        times = np.arange(0, T + 1e-6, 1 / fps)
        if times[-1] < T - 1e-6: times = np.append(times, T)
        tracks = {c: [] for c in mapped_new}; hips_t = []
        for t in times:
            lo = sample(go, bo, anim, ro, t); wo = ro.world(lo)
            loc = {i: [v.copy() for v in rest_n_local[i]] for i in rest_n_local}
            # hips translation, in the new hips' parent space
            d = (wo[oh][0] - rest_o[oh][0]) * scale
            # walk the new rig in hierarchy order, building animated world rotations as we go
            W = {}
            for i in rn.order:
                t_, r_, s_ = loc[i]
                if i in rn.par: pp, pr, ps = W[rn.par[i]]
                else: pp, pr, ps = np.zeros(3), np.array([0, 0, 0, 1.0]), np.ones(3)
                if i in mapped_new:
                    a = mapped_new[i]
                    D = qmul(wo[a][1], qinv(rest_o[a][1]))
                    target = qmul(D, qmul(A.get(i, np.array([0, 0, 0, 1.0])), rest_n[i][1])); r_ = qmul(qinv(pr), target); r_ /= np.linalg.norm(r_)
                    if r_[3] < 0: r_ = -r_
                    loc[i][1] = r_; tracks[i].append(r_)
                if i == nh:
                    t_ = t_ + qrot(qinv(pr), d) / ps; loc[i][0] = t_; hips_t.append(t_)
                W[i] = (pp + qrot(pr, t_ * ps), qmul(pr, r_), ps * s_)
        ti = put(times.reshape(-1, 1), 5126, 'SCALAR', True)
        samplers, channels = [], []
        for c, vals in tracks.items():
            v = np.array(vals)
            for k in range(1, len(v)):   # keep successive quaternions on the same hemisphere
                if np.dot(v[k], v[k - 1]) < 0: v[k] = -v[k]
            samplers.append({'input': ti, 'output': put(v, 5126, 'VEC4'), 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': c, 'path': 'rotation'}})
        samplers.append({'input': ti, 'output': put(np.array(hips_t), 5126, 'VEC3'), 'interpolation': 'LINEAR'})
        channels.append({'sampler': len(samplers) - 1, 'target': {'node': nh, 'path': 'translation'}})
        name = anim.get('name', 'clip')
        if 'rename' in M: name = name.replace(M['rename'][0], M['rename'][1], 1)
        out_anims.append({'name': name, 'samplers': samplers, 'channels': channels})
    gn['animations'] = out_anims
    pad = (-len(blob)) % 4; blob += b'\0' * pad
    gn['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(gn, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    with open(out_p, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(bytes(blob))
    print(f'{out_p}: {len(out_anims)} clips, {len(pairs)} bones mapped, hip scale {scale:.2f}')

main()
