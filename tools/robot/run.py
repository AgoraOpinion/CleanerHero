"""Robot de test de Cleaner Hero.

Usage (depuis la racine du dépôt) :
  python3 tools/robot/run.py smoke [/test]         # vérification des 4 langues, sans erreur (option : page de test)
  python3 tools/robot/run.py measure [N] [sortie]  # N parties par journée et par profil

Le jeu est servi en local ; le script Umami est bloqué pour ne jamais fausser les statistiques.
Le hasard du jeu est remplacé par un générateur à graine : mêmes graines, mêmes parties,
ce qui permet de comparer le jeu avant et après une modification.
"""
import http.server, json, os, socketserver, sys, threading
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


def new_page(browser, base, path, sim):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720})
    ctx.route('**/*umami*/**', lambda r: r.abort())  # jamais de statistiques depuis les tests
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


def measure(browser, base, n, out):
    ctx, page, errors = new_page(browser, base, '/', sim=True)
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
            print('%-9s %4d  %2d/%d  %s   [%s]' % (profile, day, over, len(rs), '  '.join(vals), ' '.join('%.1f' % x for x in tl)))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'smoke'
    httpd, base = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'])
        if cmd == 'smoke':
            sys.exit(0 if smoke(browser, base, sys.argv[2] if len(sys.argv) > 2 else '') else 1)
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 5
        out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'tools', 'robot', 'out', 'mesure.json')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        rows, errors = measure(browser, base, n, out)
        summary(rows)
        if errors:
            print('ERREURS :', *errors, sep='\n  ')
        browser.close()
    httpd.shutdown()
