#!/usr/bin/env python3
"""Builds apps and update packs for Elemental Forge.

  packs.py audit                     every exported file, sorted into packs, with sizes
  packs.py base ID [--apk OUT.apk]   freeze the current game as base ID, optionally export its APK
  packs.py update "Title" "Notes"    build only the packs that changed since that base
  packs.py standalone OUT.apk        a complete APK without the updater, for a major release

Environment: GODOT (editor binary), EF_WORK (export copy of the project, kept between runs).
Packs hold the difference from the base, so each one stands alone on top of the installed app.
Results go to updates/: base-ID.json (hash of every file), manifest.json and *.pck.
"""
import collections, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, 'tools/pipeline')
OUT = os.environ.get('EF_UPDATES', os.path.join(ROOT, 'updates'))
WORK = os.environ.get('EF_WORK', os.path.join(ROOT, '..', 'ef_export_copy'))
GODOT = os.environ.get('GODOT', 'godot')
DEV, FULL = 'Android (debug, arm64)', 'Android (standalone, arm64)'
BASE_FILE = os.path.join(ROOT, 'data/build/base.json')
RULES = json.load(open(os.path.join(HERE, 'groups.json')))

def sha(b): return hashlib.sha256(b).hexdigest()
def dump(path, d):
    with open(path, 'w') as f: json.dump(d, f, indent=1); f.write('\n')

def godot(*args, cwd=WORK, ok=True):
    r = subprocess.run([GODOT, '--headless', *args], cwd=cwd, capture_output=True, text=True)
    if ok and r.returncode: sys.exit(f'Godot failed: {" ".join(args)}\n{r.stdout[-3000:]}{r.stderr[-3000:]}')
    return r.stdout + r.stderr

def sync():
    """Mirror the project into the export copy, which uses phone texture compression."""
    skip = {'.git', '.godot', 'build', 'updates'}
    seen = set()
    for d, ds, fs in os.walk(ROOT):
        if d == ROOT: ds[:] = [x for x in ds if x not in skip]
        for f in fs:
            r = os.path.relpath(os.path.join(d, f), ROOT); seen.add(r)
            a, b = os.path.join(ROOT, r), os.path.join(WORK, r)
            if r.endswith('.import') and os.path.exists(b): continue
            if not os.path.exists(b) or open(a, 'rb').read() != open(b, 'rb').read():
                os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy2(a, b)
    for d, ds, fs in os.walk(WORK):
        if d == WORK: ds[:] = [x for x in ds if x not in skip]
        for f in fs:
            r = os.path.relpath(os.path.join(d, f), WORK)
            if r in seen: continue
            src = re.sub(r'\.(import|uid)$', '', r)
            if src != r and src in seen: continue          # made by Godot for a file that exists
            os.remove(os.path.join(d, f))
    godot('--editor', '--import', '--path', '.', '--quit')
    changed = 0
    for line in open(os.path.join(HERE, 'mobile_textures.txt')):
        p = os.path.join(WORK, line.strip() + '.import')
        if not line.strip() or not os.path.exists(p): continue
        t = open(p).read()
        n = t.replace('compress/mode=0', 'compress/mode=2').replace('compress/high_quality=false', 'compress/high_quality=true')
        if n != t: open(p, 'w').write(n); changed += 1
    if changed: godot('--editor', '--import', '--path', '.', '--quit')

def export_content():
    """The files Godot really ships, compiled, as {path: bytes}."""
    with tempfile.TemporaryDirectory() as t:
        z = os.path.join(t, 'c.zip')
        godot('--path', '.', '--export-pack', DEV, z)
        with zipfile.ZipFile(z) as f: return {i.filename: f.read(i) for i in f.infolist() if not i.is_dir()}

def groups(content):
    """{path: pack}. Converted files (.godot/...) follow the source file that points to them."""
    out = {}
    def rule(p):
        for g, rx in RULES['rules']:
            if re.match(rx, p): return g
        sys.exit(f'No pack rule for {p}. Add one to tools/pipeline/groups.json.')
    owned = {}
    for p, b in content.items():
        if p.startswith('.godot/'): continue
        out[p] = rule(p)
        if p.endswith(('.import', '.remap')):
            for t in re.findall(rb'"res://(\.godot/[^"]+)"', b): owned.setdefault(t.decode(), out[p])
    for p in content:
        if p.startswith('.godot/'): out[p] = owned.get(p) or rule(p)
    return out

def source_of(p): return re.sub(r'\.(import|remap)$', '', p).replace('.gdc', '.gd')

def needs(changed, where):
    """Which other changed packs the changed files of each pack mention."""
    classes = {}
    for d, _, fs in os.walk(os.path.join(ROOT, 'scripts')):
        for f in fs:
            if f.endswith('.gd'):
                m = re.search(r'^class_name (\w+)', open(os.path.join(d, f)).read(), re.M)
                if m: classes[m.group(1)] = os.path.relpath(os.path.join(d, f), ROOT)
    pack_of = {source_of(p): g for p, g in where.items() if p in changed}
    out = collections.defaultdict(set)
    for p in changed:
        s = os.path.join(ROOT, source_of(p))
        if not s.endswith(('.gd', '.tscn', '.json', '.gdshader')) or not os.path.exists(s): continue
        t = open(s, errors='replace').read()
        refs = set(re.findall(r'res://([^"\'\s]+)', t)) | {f for c, f in classes.items() if re.search(rf'\b{c}\b', t)}
        for r in refs:
            g = pack_of.get(r)
            if g and g != where[p]: out[where[p]].add(g)
    return out

def cmd_audit():
    sync(); c = export_content(); w = groups(c); n = collections.Counter(); s = collections.Counter()
    for p, g in w.items(): n[g] += 1; s[g] += len(c[p])
    for g in ['base'] + RULES['order']: print(f'{g:13}{n[g]:5} files {s[g]/1e6:9.2f} MB')
    print(f'{"total":13}{sum(n.values()):5} files {sum(s.values())/1e6:9.2f} MB')

def cmd_base(base_id, apk=None):
    channels = json.load(open(os.path.join(HERE, 'channels.json')))
    os.makedirs(os.path.dirname(BASE_FILE), exist_ok=True); os.makedirs(OUT, exist_ok=True)
    dump(BASE_FILE, {'base_id': base_id, 'engine': RULES['engine'], 'channels': channels, 'groups': RULES['order'], 'order': RULES['order']})
    sync(); c = export_content(); w = groups(c)
    dump(os.path.join(OUT, f'base-{base_id}.json'), {'base': base_id, 'files': {p: sha(c[p]) for p in sorted(c)}, 'groups': {p: w[p] for p in sorted(w)}})
    print(f'base {base_id}: {len(c)} files, {sum(map(len, c.values()))/1e6:.1f} MB')
    if apk: export_apk(DEV, apk)

def export_apk(preset, apk):
    apk = os.path.abspath(apk); godot('--path', '.', '--export-debug', preset, apk)
    print(f'{apk}: {os.path.getsize(apk):,} bytes')

def cmd_update(title, notes, private=False):
    base_id = json.load(open(BASE_FILE))['base_id']
    base = json.load(open(os.path.join(OUT, f'base-{base_id}.json')))
    mpath = os.path.join(OUT, 'manifest.json')
    old = json.load(open(mpath)) if os.path.exists(mpath) else {}
    if old.get('base') != base_id: old = {'release': 0, 'packs': {}, 'counters': {}}
    sync(); c = export_content(); w = groups(c)
    changed = {p for p in c if sha(c[p]) != base['files'].get(p)}
    gone = {p for p in base['files'] if p not in c}
    for p in gone: w[p] = base['groups'][p]
    locked = sorted(p for p in changed | gone if w[p] == 'base')
    if locked: sys.exit('These belong to the app itself, so this change needs a new APK:\n  ' + '\n  '.join(locked))
    heavy = sorted(p for p in changed if p.startswith(('.godot/imported/', 'assets/')))
    if heavy and not private:
        sys.exit('This update contains art or sound, and the current channel is a public address.\n'
                 'Use --private-host only when updates/ is served from a private one:\n  ' + '\n  '.join(heavy[:20]))
    packs, counters = {}, dict(old['counters']); req = needs(changed, w)
    with tempfile.TemporaryDirectory() as t:
        for g in RULES['order']:
            files = sorted(p for p in changed if w[p] == g); removed = sorted(p for p in gone if w[p] == g)
            if not files and not removed: continue
            content = sha(json.dumps([[p, sha(c[p])] for p in files] + removed).encode())
            prev = old['packs'].get(g)
            if prev and prev['content'] == content: packs[g] = dict(prev); continue
            counters[g] = counters.get(g, 0) + 1
            rows = []
            for i, p in enumerate(files):
                f = os.path.join(t, f'{g}{i}'); open(f, 'wb').write(c[p]); rows.append([p, f])
            tmp, job = os.path.join(t, g + '.pck'), os.path.join(t, g + '.json')
            dump(job, {'out': tmp, 'files': rows, 'removed': removed})
            godot('--path', '.', '--script', 'res://tools/pipeline/make_pack.gd', '--', job)
            b = open(tmp, 'rb').read(); name = f'{g}-{counters[g]}-{sha(b)[:10]}.pck'
            open(os.path.join(OUT, name), 'wb').write(b)
            packs[g] = {'version': counters[g], 'file': name, 'size': len(b), 'sha256': sha(b), 'content': content, 'files': len(files) + len(removed)}
            print(f'{g}: version {counters[g]}, {len(files)} files, {len(removed)} removed, {len(b):,} bytes')
    for g in packs: packs[g]['requires'] = {o: packs[o]['version'] for o in sorted(req.get(g, ()))}
    if packs == old['packs']: print('Nothing changed since the last update.'); return
    m = {'format': 1, 'base': base_id, 'engine': RULES['engine'], 'release': old['release'] + 1, 'title': title, 'notes': notes, 'packs': packs, 'counters': counters}
    dump(mpath, m)
    print(f'release {m["release"]}: {sum(p["size"] for p in packs.values()):,} bytes in {len(packs)} packs, list {os.path.getsize(mpath):,} bytes')

if __name__ == '__main__':
    a = sys.argv[1:]; private = '--private-host' in a; a = [x for x in a if x != '--private-host']
    if a[:1] == ['audit']: cmd_audit()
    elif a[:1] == ['base'] and len(a) in (2, 4): cmd_base(a[1], a[3] if len(a) == 4 else None)
    elif a[:1] == ['update'] and len(a) == 3: cmd_update(a[1], a[2], private)
    elif a[:1] == ['standalone'] and len(a) == 2: sync(); export_apk(FULL, a[1])
    else: sys.exit(__doc__)
