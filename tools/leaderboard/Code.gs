/** @OnlyCurrentDoc  (accès limité à ce seul Google Sheet) */

/**
 * Tableau des héros de Cleaner Hero : script Google (Apps Script) attaché au Google Sheet.
 * Publié en « application web » (exécuter en tant que : moi ; accès : tout le monde).
 *
 * Le Sheet reste privé : le jeu ne lit et n'écrit que par ce script.
 * Deux onglets : « Scores » (jeu en ligne) et « Scores_test » (page /test/), jamais mélangés.
 *
 * Écriture (POST, corps JSON envoyé en texte brut pour éviter le blocage CORS) :
 *   { a:'save', env, id, run, lang, reg, name, company, country, el, days:[{p,s}] }
 *   - id  : identifiant anonyme du navigateur ; run : identifiant de la partie
 *   - reg : le joueur s'est inscrit au tableau (sinon, score anonyme, jamais affiché,
 *           qui sert seulement à calculer « tu fais mieux que X % des joueurs »)
 *   - days: points et satisfaction de chaque journée terminée ; el : secondes écoulées depuis le début
 *   Réponse : { ok, pct, rank, regCount, board }
 * Lecture (GET ?a=board&env=…&id=…) : classements général, par entreprise et par pays.
 *
 * Modération à la main : colonne « affiché » (oui / non) de l'onglet.
 */

var CFG = {
  MAX_DAY_POINTS: 3500,     // plafond de points pour une journée (large : le meilleur robot en fait ~2 000)
  MIN_SEC_PER_DAY: 45,      // durée minimale plausible d'une journée jouée, en secondes réelles
  MIN_BOARD: { prod: 0, test: 0 }, // nombre d'inscrits avant d'afficher le tableau (le jeu n'en tient plus compte)
  TOP: 50, TEAMS: 30, TEAM_SIZE: 5, // tailles des classements ; une équipe compte ses 5 meilleurs
  SAVE_EVERY: 3,            // secondes minimum entre deux enregistrements d'un même joueur
  MAX_SAVES_PER_MIN: 300,   // limite globale
  CACHE_SEC: 60
};
var HEAD = ['id', 'partie', 'inscrit', 'prénom', 'entreprise', 'pays', 'langue', 'score', 'jours', 'cumul', 'satisfaction', 'créé', 'mis à jour', 'affiché', 'filtré'];
var C = {}; HEAD.forEach(function (h, i) { C[h] = i; });

/* ---------- Mise en place (à lancer une fois depuis l'éditeur) ---------- */
function setup() {
  var ss = SpreadsheetApp.getActive();
  ['Scores', 'Scores_test'].forEach(function (n) {
    var sh = ss.getSheetByName(n) || ss.insertSheet(n);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
}

/* ---------- Entrées ---------- */
function doPost(e) {
  var q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, err: 'json' }); }
  if (q.a === 'save') return out(save(q));
  return out({ ok: false, err: 'action' });
}
function doGet(e) {
  var p = e.parameter || {};
  if (p.a === 'board') return out(board(env(p.env), p.id));
  return out({ ok: true });
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function env(v) { return v === 'test' ? 'test' : 'prod'; }
function sheetOf(ev) { return SpreadsheetApp.getActive().getSheetByName(ev === 'test' ? 'Scores_test' : 'Scores'); }

/* ---------- Filtre des noms ---------- */
var BAD_WORDS = (
  // français
  'con conne connard connasse salope salaud pute putain encule enculer merde bite couille couilles nique niquer ntm fdp pd pede ' +
  'batard chier enfoire abruti debile cul foutre branleur petasse poufiasse tapette gouine negre bougnoul youpin ' +
  // anglais
  'fuck fucker shit bitch cunt cock pussy asshole bastard slut whore fag faggot nigger nigga retard wanker twat piss ' +
  'porn sex rape penis vagina anal cum ' +
  // allemand
  'arsch arschloch scheisse fotze hure wichser schlampe ficken fick schwuchtel missgeburt hurensohn spast mongo kanake neger pimmel schwanz nutte ' +
  // espagnol
  'puta puto mierda cono cabron pendejo gilipollas joder polla verga chinga chingada culero maricon zorra mamon follar pinche culo hijoputa ' +
  // tous
  'nazi hitler'
).split(' ');
// recherchés aussi à l'intérieur des mots (assez longs et sans risque de faux positif dans un vrai nom)
var BAD_INSIDE = 'fuck connard connasse salope encule putain bitch asshole faggot nigger nigga wichser arschloch fotze hurensohn schlampe gilipollas pendejo hijoputa chingada hitler'.split(' ');
var BLOCKED = []; // liste maison (concurrents, détournements de la marque…) : à compléter

function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/(.)\1+/g, '$1');
}
var BAD_N = BAD_WORDS.map(norm), INSIDE_N = BAD_INSIDE.map(norm);
function isBad(s) {
  var n = norm(s), words = n.split(/[^a-z]+/).filter(String), joined = words.join('');
  if (words.some(function (w) { return BAD_N.indexOf(w) >= 0; })) return true;
  if (INSIDE_N.some(function (w) { return joined.indexOf(w) >= 0; })) return true;
  return BLOCKED.some(function (b) { return joined.indexOf(norm(b).replace(/[^a-z]/g, '')) >= 0; });
}
var URLISH = /(https?:|www\.|\.(com|fr|de|es|net|org|io|co|ru|xyz|info|biz|be|ch|at|uk|eu|me|app|dev)\b)/i;
// renvoie le texte propre, ou '' s'il est refusé
function clean(s, kind) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  var re = kind === 'name' ? /^[\p{L}][\p{L}\p{M} '’\-]{1,19}$/u : /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’\-&.,()\/]{0,39}$/u;
  if (!re.test(s) || URLISH.test(s) || isBad(s)) return '';
  if (kind === 'name' && (s === s.toUpperCase() || s === s.toLowerCase())) // « JULIE » ou « julie » → « Julie » (pas les entreprises : ONET, GSF…)
    s = s.toLowerCase().replace(/(^|[\s'’\-])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
  return s;
}

/* ---------- Enregistrement ---------- */
function save(q) {
  var ev = env(q.env);
  if (!/^[a-z0-9]{12,24}$/.test(q.id || '') || !/^[a-z0-9]{6,24}$/.test(q.run || '')) return { ok: false, err: 'id' };
  var days = Array.isArray(q.days) ? q.days : [];
  if (days.length < 1 || days.length > 7) return { ok: false, err: 'days' };
  for (var i = 0; i < days.length; i++) {
    var d = days[i];
    if (!d || !isInt(d.p) || !isInt(d.s) || d.p < 0 || d.p > CFG.MAX_DAY_POINTS || d.s < 0 || d.s > 100) return { ok: false, err: 'day' };
  }
  if (!(q.el >= days.length * CFG.MIN_SEC_PER_DAY)) return { ok: false, err: 'time' };

  var cache = CacheService.getScriptCache();
  if (cache.get('w:' + q.id)) return { ok: false, err: 'wait' };
  var minute = 'm:' + Math.floor(Date.now() / 60000), n = +(cache.get(minute) || 0);
  if (n >= CFG.MAX_SAVES_PER_MIN) return { ok: false, err: 'busy' };
  cache.put(minute, String(n + 1), 120);
  cache.put('w:' + q.id, '1', CFG.SAVE_EVERY);

  var cum = [], t = 0;
  days.forEach(function (d) { t += d.p; cum.push(t); });
  var reg = q.reg === true, flag = [];
  var name = reg ? clean(q.name, 'name') : '', company = reg ? clean(q.company, 'company') : '';
  if (reg && q.name && !name) flag.push('prénom');
  if (reg && q.company && !company) flag.push('entreprise');
  var country = /^[A-Z]{2}$/.test(q.country || '') ? q.country : '';
  var lang = /^(fr|en|de|es)$/.test(q.lang || '') ? q.lang : '';

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { ok: false, err: 'busy' };
  try {
    var sh = sheetOf(ev), last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, HEAD.length).getValues() : [];
    var idx = -1;
    for (var r = 0; r < rows.length; r++) if (rows[r][C.id] === q.id) { idx = r; break; }
    var now = new Date(), row;
    if (idx < 0) {
      row = HEAD.map(function () { return ''; });
      row[C['créé']] = now; row[C['affiché']] = 'oui';
    } else row = rows[idx];
    // un seul score par joueur : la partie en cours, ou la meilleure partie si l'autre fait mieux
    var better = idx < 0 || row[C.partie] === q.run || t > (+row[C.score] || 0);
    if (better) {
      row[C.partie] = q.run; row[C.score] = t; row[C.jours] = days.length;
      row[C.cumul] = JSON.stringify(cum); row[C.satisfaction] = JSON.stringify(days.map(function (d) { return d.s; }));
    }
    if (reg) { // l'inscription (ou la mise à jour du nom) vaut pour toutes les parties
      row[C.inscrit] = 'oui'; row[C['prénom']] = name; row[C.entreprise] = company; row[C.pays] = country;
      if (flag.length) row[C['filtré']] = flag.join(', ');
    } else if (!row[C.inscrit]) row[C.inscrit] = 'non';
    row[C.id] = q.id; row[C.langue] = lang || row[C.langue]; row[C['mis à jour']] = now;
    if (idx < 0) { sh.appendRow(row); rows.push(row); } else { sh.getRange(idx + 2, 1, 1, HEAD.length).setValues([row]); rows[idx] = row; }
    if (row[C.inscrit] === 'oui') cache.remove('board:' + ev);

    // « tu fais mieux que X % des joueurs » : comparaison au même jour de la semaine, partie en cours
    var dn = days.length, mine = cum[dn - 1], tot = 0, below = 0;
    rows.forEach(function (x) {
      if (x[C.id] === q.id) return;
      var c; try { c = JSON.parse(x[C.cumul] || '[]'); } catch (e) { c = []; }
      if (c.length >= dn) { tot++; if (c[dn - 1] < mine) below++; }
    });
    var regRows = rows.filter(shown), rank = null;
    if (row[C.inscrit] === 'oui' && row[C['affiché']] !== 'non') {
      regRows.sort(byScore);
      for (var k = 0; k < regRows.length; k++) if (regRows[k][C.id] === q.id) { rank = k + 1; break; }
    }
    return { ok: true, pct: tot >= 5 ? Math.round(100 * below / tot) : null, players: tot + 1, rank: rank,
      regCount: regRows.length, board: regRows.length >= CFG.MIN_BOARD[ev], name: row[C['prénom']] || '' };
  } finally { lock.releaseLock(); }
}
function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
function shown(x) { return x[C.inscrit] === 'oui' && x[C['affiché']] !== 'non'; }
function byScore(a, b) { return (+b[C.score]) - (+a[C.score]) || (+b[C.jours]) - (+a[C.jours]) || new Date(a[C['mis à jour']]) - new Date(b[C['mis à jour']]); }

/* ---------- Classements ---------- */
function board(ev, id) {
  var cache = CacheService.getScriptCache(), key = 'board:' + ev, hit = cache.get(key), b;
  if (hit) b = JSON.parse(hit);
  else { b = build(ev); var s = JSON.stringify(b); if (s.length < 90000) cache.put(key, s, CFG.CACHE_SEC); }
  var me = null;
  if (id) for (var i = 0; i < b.ids.length; i++) if (b.ids[i] === id) { me = i + 1; break; }
  return { ok: true, regCount: b.regCount, board: b.regCount >= CFG.MIN_BOARD[ev], top: b.top, companies: b.companies, countries: b.countries, me: me };
}
function build(ev) {
  var sh = sheetOf(ev), last = sh.getLastRow();
  var rows = (last > 1 ? sh.getRange(2, 1, last - 1, HEAD.length).getValues() : []).filter(shown).sort(byScore);
  var top = rows.slice(0, CFG.TOP).map(function (x) {
    return { n: x[C['prénom']], c: x[C.entreprise], k: x[C.pays], s: +x[C.score], d: +x[C.jours] };
  });
  return { regCount: rows.length, ids: rows.map(function (x) { return x[C.id]; }), top: top,
    companies: teams(rows, function (x) { return x[C.entreprise]; }), countries: teams(rows, function (x) { return x[C.pays]; }) };
}
// score d'équipe = total des 5 meilleurs joueurs (les lignes arrivent déjà triées)
function teams(rows, keyOf) {
  var g = {};
  rows.forEach(function (x) {
    var label = keyOf(x); if (!label) return;
    var k = norm(label).replace(/[^a-z0-9]/g, ''); if (!k) return;
    var t = g[k] || (g[k] = { l: label, s: 0, n: 0 });
    t.n++; if (t.n <= CFG.TEAM_SIZE) t.s += +x[C.score];
  });
  return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.s - a.s || b.n - a.n; }).slice(0, CFG.TEAMS);
}

/* ---------- Tests depuis l'éditeur (n'écrit que dans Scores_test) ---------- */
function testFiltre() {
  ['Julie', 'JULIE', 'jean-paul', "N'Golo", 'Zoë', 'c0nn4rd', 'fuuuck', 'Nazih', 'www.site.fr', 'a', 'Hello🙂'].forEach(function (s) {
    Logger.log(s + ' → "' + clean(s, 'name') + '"');
  });
  ['Propreté Martin & Fils', 'Onet (Lyon)', 'Concept Net', 'Cultura', 'ONET', 'monsite.com', 'Shit Corp'].forEach(function (s) {
    Logger.log(s + ' → "' + clean(s, 'company') + '"');
  });
}
