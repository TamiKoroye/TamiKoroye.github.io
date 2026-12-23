#!/usr/bin/env python3
"""Runs the packaged game through good and broken updates, against a local server.
   GODOT=... EF_WORK=... python3 tools/pipeline/test_updates.py BASE.zip UPDATES_1 [UPDATES_2 UPDATES_3]
BASE.zip is the content of the base app; UPDATES_n are folders written by packs.py."""
import concurrent.futures, http.server, json, os, shutil, subprocess, sys, tempfile, threading, hashlib, re
GODOT = os.environ['GODOT']; HERE = os.path.dirname(os.path.abspath(__file__))
CASE = os.path.join(HERE, '../../tests/pack_update_case.gd')
base, up1 = map(os.path.abspath, sys.argv[1:3]); up2, up3 = map(os.path.abspath, sys.argv[3:5]) if len(sys.argv) > 4 else (None, None)
if not os.environ.get('EF_WORK'): sys.exit('Set EF_WORK')
T = tempfile.mkdtemp(prefix='ef_updates_'); log = []; lock = threading.Lock(); results = []

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=T, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]
        with lock: log.append(p)
        f = T + p
        if '/cut/' in p and p.endswith('.pck'):               # the connection drops half way
            b = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers()
            self.wfile.write(b[:len(b) // 2]); self.wfile.flush(); self.connection.close(); return
        super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); port = srv.server_port
threading.Thread(target=srv.serve_forever, daemon=True).start()
SAVE = b'{"schema":1,"briefing_complete":true,"packed":["weapon","shield"]}'

def home(name):
    h = os.path.join(T, 'homes', name); u = os.path.join(h, 'godot/app_userdata/Elemental Forge- Refuge'); os.makedirs(u, exist_ok=True)
    s = os.path.join(u, 'stage07_checkpoint.json')
    if not os.path.exists(s): open(s, 'wb').write(SAVE)
    return h, u
def play(name, channel, do):
    h, u = home(name); url = f'http://127.0.0.1:{port}/{channel}/manifest.json' if channel else 'http://127.0.0.1:9/manifest.json'
    r = subprocess.run([GODOT, '--headless', '--main-pack', base, '--script', CASE, '--', f'--dev-channel={url}'], cwd=T,
        env={**os.environ, 'XDG_DATA_HOME': h, 'EF_DO': do}, capture_output=True, text=True, timeout=170)
    m = re.search(r'^CASE (.*)$', r.stdout, re.M)
    d = json.loads(m.group(1)) if m else {'crash': (r.stdout + r.stderr)[-1500:]}
    d['save_ok'] = open(os.path.join(u, 'stage07_checkpoint.json'), 'rb').read() == SAVE; d['errors'] = len(re.findall('SCRIPT ERROR', r.stdout + r.stderr))
    return d
def check(ok, label, d=None):
    with lock:
        results.append(ok); print(('PASS ' if ok else 'FAIL ') + label + ('' if ok else '  ' + json.dumps(d)), flush=True)
def channel(name, src=up1, edit=None):
    p = os.path.join(T, name); shutil.copytree(src, p); f = os.path.join(p, 'manifest.json'); m = json.load(open(f))
    if edit: edit(m, p); json.dump(m, open(f, 'w'))
    return m
def base_plays(d): return d.get('playing') and d['save_ok'] and d['lines'] == 31 and d['errors'] == 0 and d['sun'] == base_sun

m1 = channel('good'); size = sum(p['size'] for p in m1['packs'].values())
def tamper(m, p):
    e = next(iter(m['packs'].values())); f = os.path.join(p, e['file']); b = bytearray(open(f, 'rb').read()); b[len(b) // 2] ^= 1; open(f, 'wb').write(b)
for n in ('kill', 'damage', 'first'): channel(n)
channel('tampered', edit=tamper); channel('cut'); channel('newbase', edit=lambda m, p: m.update(base='another-app'))
channel('needs', edit=lambda m, p: next(iter(m['packs'].values())).update(requires={'systems': 7}))
def quests(files):
    def edit(m, p):
        job, out, rows = os.path.join(p, 'job.json'), os.path.join(p, 'quests-9.pck'), []
        for i, (name, text) in enumerate(files): f = os.path.join(p, f'x{i}'); open(f, 'w').write(text); rows.append([name, f])
        json.dump({'out': out, 'files': rows, 'removed': []}, open(job, 'w'))
        subprocess.run([GODOT, '--headless', '--path', os.environ['EF_WORK'], '--script', 'res://tools/pipeline/make_pack.gd', '--', job], check=True, capture_output=True)
        b = open(out, 'rb').read(); m['release'] = 9; m['packs'] = {'quests': {'version': 9, 'file': 'quests-9.pck', 'size': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'requires': {}}}
    return edit
# A mistake in the script, and a file that crashes the engine itself.
channel('mistake', edit=quests([('scripts/war_camp.gd.remap', '[remap]\n\npath="res://scripts/war_camp.txt.gd"\n'), ('scripts/war_camp.txt.gd', 'extends Node3D\nfunc _ready():\n\tthis is not code\n')]))
channel('crash', edit=quests([('scripts/war_camp.gdc', 'not a script')]))

def c_offline():
    global base_sun
    d = play('offline', None, 'play'); base_sun = d.get('sun'); check(bool(d.get('playing')) and d['lines'] == 31 and d['save_ok'], 'no connection: the game starts from the app alone', d)
    check(d.get('game_loaded_early') is False, 'no game scene or script is loaded before the packs', d)
def c_good():
    d = play('good', 'good', 'update,play'); check(d.get('offered') and d['received'] <= size + os.path.getsize(os.path.join(T, 'good/manifest.json')) if 'received' in d else bool(d.get('offered')), f'the update is offered ({d.get("button")})', d)
    check(bool(d.get('playing')) and d['sun'] != base_sun and d['lines'] == 31 and d['errors'] == 0, f'updated content runs (sun {base_sun} to {d.get("sun")})', d)
    check(d['save_ok'], 'saved progress is unchanged', d); check(bool(d.get('confirmed')), 'the start is confirmed', d)
    with lock: n = len([x for x in log if x.startswith('/good/') and x.endswith('.pck')])
    d = play('good', 'good', 'play')
    with lock: k = len([x for x in log if x.startswith('/good/') and x.endswith('.pck')])
    check(not d.get('offered') and k == n and d.get('sun') != base_sun and d.get('playing'), 'next start: up to date, nothing downloaded again', d)
    d = play('good', 'good', 'original,play'); check(base_plays(d), 'ORIGINAL APP CONTENT returns to the app', d)
def refuse(name, label, needle):
    d = play(name, name, 'update,play' if name not in ('newbase', 'needs') else 'play')
    said = d.get('after_update') or d.get('offer', ''); check(needle in said and base_plays(d), f'{label}: "{said}", and the game plays', d)
def c_mistake():
    d = play('mistake', 'mistake', 'update,play'); check(not d.get('playing') and d.get('bad') == [9] and d.get('end_active') == [] and d['save_ok'], 'a script mistake is caught before the game opens and the update is turned off', d)
    d = play('mistake', 'mistake', 'play'); check(base_plays(d) and 'failed to start before' in d['offer'], 'the next start plays, and warns about that update', d)
def c_crash():
    a = play('crash', 'crash', 'update,play'); b = play('crash', 'crash', ''); check('crash' in a and 'did not finish' in b.get('start_notice', ''), 'an update that crashes the engine: the next start says so and offers the way back', b)
    play('crash', 'crash', 'play'); d = play('crash', 'crash', 'play'); check(base_plays(d) and 'turned off' in d['start_notice'] and d['bad' if 'bad' in d else 'start_active'] is not None, 'after two crashes it is off and the game plays', d)
    play('crash2', 'crash', 'update,play'); d = play('crash2', 'crash', 'original,play'); check(base_plays(d), 'or at once, with ORIGINAL APP CONTENT', d)
def c_killed():
    play('killed', 'kill', 'update,kill'); play('killed', 'kill', 'kill'); d = play('killed', 'kill', 'play')
    check(base_plays(d) and 'turned off' in d['start_notice'], 'an update that dies twice while starting is turned off', d)
def c_damaged():
    play('damaged', 'damage', 'update'); h, u = home('damaged'); p = os.path.join(u, 'dev_packs/packs'); f = os.path.join(p, os.listdir(p)[0]); b = open(f, 'rb').read(); open(f, 'wb').write(b[:-9] + b'123456789')
    d = play('damaged', None, 'play'); check(base_plays(d) and 'damaged' in d['start_notice'], 'a file damaged on the phone is not used', d)
def c_second():
    if not up2: return
    m2 = channel('second', up2); play('second', 'first', 'update')
    d = play('second', 'second', 'update,play')
    with lock: got = {x.split('/')[-1] for x in log if x.startswith('/second/') and x.endswith('.pck')}
    want = {e['file'] for g, e in m2['packs'].items() if e['sha256'] != m1['packs'].get(g, {}).get('sha256')}
    check(got == want, f'second update: the changed packs are downloaded ({len(want)} of {len(m2["packs"])})', [sorted(got), sorted(want)])
    check(bool(d.get('playing')) and d['marker'] == 'second' and d['new_file'] and not d['old_file'] and d['errors'] == 0, 'new script class, new file and a removed file all arrive', d)
    d = play('second', 'second', 'back,play'); check(bool(d.get('playing')) and d['marker'] == '' and d['sun'] != base_sun and not d['new_file'] and d['old_file'], 'PREVIOUS UPDATE returns to the first update', d)
    channel('secondb', up2); m3 = channel('third', up3)
    play('third', 'secondb', 'update'); d = play('third', 'third', 'update,play')
    with lock: got = {x.split('/')[-1] for x in log if x.startswith('/third/') and x.endswith('.pck')}
    want = {e['file'] for g, e in m3['packs'].items() if e['sha256'] != m2['packs'].get(g, {}).get('sha256')}
    check(got == want and len(want) == 1 and d.get('playing') and d['marker'] == 'second', f'third update: only the changed pack is downloaded ({len(want)} of {len(m3["packs"])}), the others stay', [sorted(got), sorted(want), d])
c_offline()
jobs = [c_good, lambda: refuse('tampered', 'altered pack', 'did not arrive intact'), lambda: refuse('cut', 'connection lost half way', 'did not arrive intact'),
        lambda: refuse('newbase', 'update for another app version', 'new app install'), lambda: refuse('needs', 'missing dependency', 'needs systems version 7'), c_mistake, c_crash, c_killed, c_damaged, c_second]
with concurrent.futures.ThreadPoolExecutor(4) as ex:
    for f in [ex.submit(j) for j in jobs]:
        try: f.result()
        except Exception as e: check(False, f'test stopped: {e!r}')
shutil.rmtree(T); print(f'UPDATES {sum(results)} passed {len(results) - sum(results)} failed'); sys.exit(0 if all(results) else 1)
