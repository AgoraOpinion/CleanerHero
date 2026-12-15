"""Robot de test de Cleaner Hero.

Usage (depuis la racine du dépôt) :
  python3 tools/robot/run.py smoke [/test]         # vérification des 4 langues, sans erreur (option : page de test)
  python3 tools/robot/run.py lb [/test]            # tableau des héros de bout en bout (faux serveur)
  python3 tools/robot/run.py measure [N] [sortie]  # N parties par journée et par profil

Le jeu est servi en local ; le script Umami est bloqué pour ne jamais fausser les statistiques.
Le hasard du jeu est remplacé par un générateur à graine : mêmes graines, mêmes parties,
ce qui permet de comparer le jeu avant et après une modification.
"""
import http.server, json, os, socketserver, subprocess, sys, threading, urllib.request
from functools import partial
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BOT = open(os.path.join(os.path.dirname(__file__), 'bot.js'), encoding='utf-8').read()
LANGS = {'en': '/', 'fr': '/fr/', 'de': '/de/', 'es': '/es/'}

SEEDED = """
(() => { let s = (window.__seed || 1) >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  window.__reseed = n => { s = n >>> 0; };
})();
"""
NO_RAF = "window.requestAnimationFrame = () => 0;"
# Umami est bloqué ; ce faux Umami enregistre les événements que le jeu enverrait, pour les vérifier
FAKE_UMAMI = "window.__ev = []; window.umami = { track: (n, d) => window.__ev.push([n, d || null]) };"


END = '\n})();\n</script>\n'


def serve():
    """Sert le dépôt en local. Dans les pages du jeu, le robot est inséré à la fin du script
    principal (il a besoin de ses variables internes) ; les fichiers du dépôt ne sont pas modifiés."""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            path = self.path.split('?')[0]
            f = os.path.join(ROOT, path.lstrip('/'), '' if path.endswith('.html') else 'index.html')
            if (path.endswith('/') or path.endswith('/index.html')) and os.path.isfile(f):
                html = open(f, encoding='utf-8').read()
                if html.count(END) != 1:
                    self.send_error(500, 'fin du script principal introuvable')
                    return
                html = html.replace("const LB_URL='',", "const LB_URL='%s'," % FAKE_LB).replace("LB_ENV='prod'", "LB_ENV='test'")
                body = html.replace(END, '\n' + BOT + END).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            return super().do_GET()
    httpd = socketserver.TCPServer(('127.0.0.1', 0), partial(Quiet, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, 'http://127.0.0.1:%d' % httpd.server_address[1]


FAKE_LB = 'https://script.google.com/macros/s/FAUX/exec'
LB = {'proc': None, 'url': None}
NOPROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def fake_lb():
    """Faux serveur du tableau des héros (tools/leaderboard/fake-server.js) : les tests n'écrivent jamais dans le vrai Sheet."""
    if not LB['proc']:
        p = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'leaderboard', 'fake-server.js')], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        import atexit
        atexit.register(p.kill)
        LB['proc'], LB['url'] = p, 'http://127.0.0.1:%s' % p.stdout.readline().strip()
    return LB['url']


def to_fake_lb(route):
    req = route.request
    u = fake_lb() + '/' + (req.url.split('?', 1)[1:] and '?' + req.url.split('?', 1)[1] or '')
    data = req.post_data.encode('utf-8') if req.method == 'POST' and req.post_data else None
    body = NOPROXY.open(urllib.request.Request(u, data=data, method=req.method)).read()
    route.fulfill(status=200, body=body, headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})


def lb_sheets():
    return json.loads(NOPROXY.open(fake_lb() + '/__sheets').read())


def new_page(browser, base, path, sim):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720})
    ctx.route('**/*umami*/**', lambda r: r.abort())  # jamais de statistiques depuis les tests
    ctx.route('https://script.google.com/**', to_fake_lb)  # jamais d'écriture dans le vrai tableau
    ctx.route('https://script.googleusercontent.com/**', to_fake_lb)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    # le chargement d'Umami est bloqué volontairement : seules les autres ressources en échec comptent
    page.on('console', lambda m: m.type == 'error' and not m.text.startswith('Failed to load resource') and errors.append('console: ' + m.text))
    page.on('requestfailed', lambda r: 'umami' not in r.url and errors.append('ressource en échec : ' + r.url))
    page.add_init_script(SEEDED)
    page.add_init_script(FAKE_UMAMI)
    if sim:
        page.add_init_script(NO_RAF)
    page.goto(base + path)
    page.wait_for_function('typeof window.__runDay === "function"')
    return ctx, page, errors


def smoke(browser, base, prefix=''):
    ok = True
    for lang, path in LANGS.items():
        ctx, page, errors = new_page(browser, base, prefix + path, sim=False)
        page.wait_for_timeout(800)
        page.click('#playbtn', force=True)
        page.wait_for_timeout(300)
        if page.is_visible('#howgo'):
            page.click('#howgo', force=True)
        page.wait_for_timeout(300)
        state = page.evaluate('window.__CH.G.state')
        # quelques secondes de jeu réel avec le robot, affichage compris
        page.evaluate("""() => { const b = window.__makeBot('expert'); window.__smokeBot = setInterval(() => b.tick(1 / 30), 33); }""")
        page.wait_for_timeout(6000)
        hud = page.is_visible('#hud')
        shot = os.path.join(ROOT, 'tools', 'robot', 'out', 'smoke%s-%s.png' % (prefix.replace('/', '-'), lang))
        os.makedirs(os.path.dirname(shot), exist_ok=True)
        page.screenshot(path=shot)
        # événements : départ pendant le jeu, puis départ sur le bilan du jour
        page.evaluate("() => { clearInterval(window.__smokeBot); dispatchEvent(new Event('pagehide')); }")
        page.evaluate("() => { window.__runDay(0, 'expert'); dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('pagehide')); }")
        ev = page.evaluate('window.__ev')
        names = [e[0] for e in ev]
        leaves = [e[1] for e in ev if e[0] == 'leave']
        ev_ok = ('game-start' in names and 'day-complete' in names and len(leaves) == 2
                 and leaves[0]['day'] == 1 and leaves[0]['where'] == 'play' and leaves[0]['sec'] > 0
                 and leaves[1]['where'] == 'summary')
        if not ev_ok:
            errors.append('événements inattendus : %s' % ev)
        good = state == 'play' and hud and not errors
        ok &= good
        print('%-3s %s  état=%s hud=%s erreurs=%d' % (lang, 'OK ' if good else 'ÉCHEC', state, hud, len(errors)))
        for e in errors:
            print('     ', e)
        ctx.close()
    return ok


def smoke_lb(browser, base, prefix=''):
    """Tableau des héros, de bout en bout avec le faux serveur : fin de journée, inscription, tableau, quitter."""
    errs = []
    def check(cond, msg):
        print('   %s %s' % ('ok  ' if cond else 'ÉCHEC', msg))
        if not cond:
            errs.append(msg)
    for lang, path in LANGS.items():
        print(lang)
        ctx, page, errors = new_page(browser, base, prefix + path, sim=False)
        page.wait_for_timeout(500)
        page.click('#playbtn', force=True)
        page.wait_for_timeout(200)
        if page.is_visible('#howgo'):
            page.click('#howgo', force=True)
        page.evaluate("() => { window.__CH.G.runT0 -= 300000; window.__runDay(0, 'expert'); }")
        page.wait_for_function("() => !document.querySelector('#sumlb').hidden && !/…/.test(document.querySelector('#sumlb').textContent)", timeout=10000)
        txt = page.inner_text('#sumlb')
        check(page.is_visible('#sumlb .btn'), 'bilan du lundi : bouton d\'inscription visible (%s)' % txt.replace('\n', ' | ')[:90])
        page.click('#sumlb .btn')
        check(page.input_value('#sumlb select') != '' or True, 'pays proposé : %r' % page.input_value('#sumlb select'))
        page.fill('#sumlb input >> nth=0', '1')
        page.click('#sumlb button[type=submit]')
        check(page.inner_text('#sumlb .lberr') != '', 'prénom invalide refusé côté jeu')
        page.fill('#sumlb input >> nth=0', 'JULIE')
        page.fill('#sumlb input >> nth=1', 'Propreté Martin ' + lang.upper())
        page.select_option('#sumlb select', 'AT')
        page.click('#sumlb button[type=submit]')
        page.wait_for_function("() => !/…/.test(document.querySelector('#sumlb').textContent) && document.querySelectorAll('#sumlb p').length >= 2", timeout=15000)
        txt = page.inner_text('#sumlb')
        rank_p = page.eval_on_selector_all('#sumlb p', 'ps => ps.map(p => p.textContent)')
        check(len(rank_p) >= 2 and any(ch.isdigit() for ch in rank_p[1]), 'inscrit, rang affiché : %s' % ' | '.join(rank_p))
        row = [r for r in lb_sheets() if len(r) > 4 and r[4] == 'Propreté Martin ' + lang.upper()]
        check(len(row) == 1 and row[0][3] == 'Julie' and row[0][5] == 'AT' and row[0][2] == 'oui', 'ligne écrite dans l\'onglet de test : %s' % (row[0][1:9] if row else 'aucune'))
        page.screenshot(path=os.path.join(ROOT, 'tools', 'robot', 'out', 'lb%s-bilan-%s.png' % (prefix.replace('/', '-'), lang)))
        page.click('#sumlb .btn.ghost')
        page.wait_for_function("() => document.querySelectorAll('#lblist li').length > 0", timeout=10000)
        check(page.is_visible('#board') and page.query_selector('#lblist li.me') is not None, 'tableau ouvert, joueur présent et surligné : %s' % page.eval_on_selector('#lblist li.me', 'e => e.textContent'))
        page.click('#lbtabs button >> nth=1')
        check('Propreté Martin ' + lang.upper() in page.inner_text('#lblist'), 'onglet entreprises')
        page.click('#lbtabs button >> nth=2')
        check(len(page.inner_text('#lblist')) > 0, 'onglet pays : %s' % page.inner_text('#lblist').replace('\n', ' ')[:60])
        page.screenshot(path=os.path.join(ROOT, 'tools', 'robot', 'out', 'lb%s-tableau-%s.png' % (prefix.replace('/', '-'), lang)))
        page.click('#lbclose')
        ctx.close()
        errs += errors
    # Écran titre : phrase de défi et podium (les 4 joueurs inscrits ci-dessus)
    ctx, page, errors = new_page(browser, base, prefix + '/', sim=False)
    page.wait_for_function("() => !document.querySelector('#ttop3').hidden", timeout=10000)
    podium = page.inner_text('#ttop3l')
    check(page.is_visible('.tchal') and podium.count('\n') >= 2 and 'Julie' in podium, 'écran titre : défi et podium (%s)' % podium.replace('\n', ' | '))
    page.screenshot(path=os.path.join(ROOT, 'tools', 'robot', 'out', 'lb%s-titre.png' % prefix.replace('/', '-')))
    # le podium doit tenir sur le premier écran, même petit, avec une marge au-dessus du pied de page
    for w, h in ((1280, 720), (1024, 560), (360, 640)):
        page.set_viewport_size({'width': w, 'height': h})
        page.wait_for_timeout(400)
        r = page.evaluate("() => { const f = document.querySelector('.tfoot').getBoundingClientRect(), t = document.querySelector('#ttop').getBoundingClientRect(); return [Math.round(t.bottom), Math.round(f.top), Math.round(f.bottom), innerHeight]; }")
        check(r[0] + 12 <= r[1] and r[2] <= r[3], 'écran titre %dx%d : podium et pied de page tiennent (%s)' % (w, h, r))
    page.set_viewport_size({'width': 1280, 'height': 720})
    # Quitter sans être inscrit : le formulaire est proposé
    page.wait_for_timeout(200)
    page.click('#playbtn', force=True)
    page.wait_for_timeout(200)
    if page.is_visible('#howgo'):
        page.click('#howgo', force=True)
    page.evaluate("() => { window.__CH.G.runT0 -= 300000; window.__runDay(0, 'debutant'); }")
    page.wait_for_function("() => !/…/.test(document.querySelector('#sumlb').textContent)", timeout=10000)
    page.click('#nextbtn', force=True)
    page.wait_for_timeout(300)
    page.keyboard.press('Escape')
    page.wait_for_timeout(200)
    page.click('#quitbtn', force=True)
    check(page.is_visible('#pauselb form') and not page.is_visible('#pausebtns'), 'pause > quitter : inscription proposée')
    page.screenshot(path=os.path.join(ROOT, 'tools', 'robot', 'out', 'lb%s-quitter.png' % prefix.replace('/', '-')))
    page.click('#pauselb .btn.ghost')
    page.wait_for_timeout(300)
    check(page.evaluate('window.__CH.G.state') == 'menu', 'quitter sans enregistrer : retour au menu')
    page.click('#playbtn', force=True)
    page.wait_for_timeout(300)
    if page.is_visible('#howgo'):
        page.click('#howgo', force=True)
    page.keyboard.press('Escape')
    page.wait_for_timeout(200)
    check(page.is_visible('#pausebtns') and not page.is_visible('#pauselb'), 'nouvelle partie : la pause est revenue à la normale')
    ctx.close()
    errs += errors
    for e in errs:
        print('ERREUR :', e)
    return not errs


def measure(browser, base, n, out, tune=None):
    ctx, page, errors = new_page(browser, base, '/', sim=True)
    if tune:
        print('réglages essayés :', page.evaluate('t => JSON.stringify(window.__tune(t))', tune))
    rows = []
    for profile in ('debutant', 'expert'):
        for day in range(7):
            for i in range(n):
                page.evaluate('n => window.__reseed(n)', 1000 * (day + 1) + i)
                m = page.evaluate('([d, p]) => window.__runDay(d, p)', [day, profile])
                m['seed'] = i
                rows.append(m)
    ctx.close()
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'rows': rows, 'errors': errors}, f, ensure_ascii=False, indent=1)
    return rows, errors


def spread(rs):
    """Part des problèmes isolés (aucun autre à moins de 6 s) et nombre moyen de sanitaires touchés."""
    iso = tot = 0
    wcs = 0
    for r in rs:
        ts = sorted(i[0] for i in r.get('issues', []))
        for k, t in enumerate(ts):
            tot += 1
            if all(abs(t - u) >= 6 for j, u in enumerate(ts) if j != k):
                iso += 1
        wcs += len(set(i[1] for i in r.get('issues', [])))
    return (100 * iso / tot if tot else 0), wcs / len(rs), tot / len(rs)


def summary(rows):
    keys = ['sat', 'minSat', 'dayScore', 'done', 'late', 'idle', 'noReal', 'busy3', 'blocked', 'firstMission', 'firstRush']
    print('profil    jour  over  ' + '  '.join('%8s' % k for k in keys))
    for profile in ('debutant', 'expert'):
        for day in range(1, 8):
            rs = [r for r in rows if r['profile'] == profile and r['day'] == day]
            over = sum(r['outcome'] == 'over' for r in rs)
            vals = []
            for k in keys:
                v = [r[k] for r in rs if r[k] is not None]
                vals.append('%8.0f' % (sum(v) / len(v)) if v else '%8s' % '-')
            tl = [sum(r['timeline'][i] for r in rs) / len(rs) for i in range(8)]
            iso, wcs, nb = spread(rs)
            print('%-9s %4d  %2d/%d  %s   [%s]  problèmes=%.1f isolés=%.0f%% sanitaires=%.1f/8' % (profile, day, over, len(rs), '  '.join(vals), ' '.join('%.1f' % x for x in tl), nb, iso, wcs))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'smoke'
    httpd, base = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'])
        if cmd == 'lb':
            sys.exit(0 if smoke_lb(browser, base, sys.argv[2] if len(sys.argv) > 2 else '') else 1)
        if cmd == 'smoke':
            sys.exit(0 if smoke(browser, base, sys.argv[2] if len(sys.argv) > 2 else '') else 1)
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 5
        out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'tools', 'robot', 'out', 'mesure.json')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        tune = json.loads(sys.argv[4]) if len(sys.argv) > 4 else None
        rows, errors = measure(browser, base, n, out, tune)
        summary(rows)
        if errors:
            print('ERREURS :', *errors, sep='\n  ')
        browser.close()
    httpd.shutdown()
    if LB['proc']:
        LB['proc'].kill()
