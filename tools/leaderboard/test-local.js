// Test du script Google hors de Google : faux Sheet, faux cache, faux verrou.
// Usage : node tools/leaderboard/test-local.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
function mkSheet() {
  const data = [];
  return { data,
    getRange: (r, c, nr, nc) => ({
      setValues: v => { v.forEach((row, i) => { data[r - 1 + i] = row.slice(); }); return { setFontWeight() {} }; },
      getValues: () => data.slice(r - 1, r - 1 + nr).map(x => x.slice()),
    }),
    getLastRow: () => data.length, appendRow: row => data.push(row.slice()), setFrozenRows() {} };
}
const sheets = {};
global.SpreadsheetApp = { getActive: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = mkSheet()) }) };
const store = {}; let clock = 0;
global.CacheService = { getScriptCache: () => ({ get: k => (store[k] && store[k].t > clock ? store[k].v : null), put: (k, v, s) => { store[k] = { v, t: clock + s * 1000 }; }, remove: k => { delete store[k]; } }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
global.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) };
const realNow = Date.now; Date.now = () => 1.7e12 + clock;
const api = new Function('global', src + '\nreturn {setup,doPost,doGet,CFG};')(global);
const { doPost, doGet } = api;
api.setup();
const post = o => JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).s);
const get = p => JSON.parse(doGet({ parameter: p }).s);
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'ÉCHEC') + ' ' + m); if (!c) fails++; };
const day = (p, s) => ({ p, s });
const base = { a: 'save', env: 'test', lang: 'fr', el: 600 };

// 1. joueurs anonymes : 8 joueurs finissent lundi avec des scores croissants
for (let i = 0; i < 8; i++) { clock += 10000; post({ ...base, id: 'anon' + String(i).padStart(10, '0'), run: 'run000' + i, reg: false, days: [day(1000 + i * 100, 75)] }); }
ok(sheets.Scores_test.data.length === 9, '8 lignes anonymes + en-tête');
ok(sheets.Scores.data.length === 1, "rien n'est écrit dans l'onglet du jeu en ligne");
// 2. inscription
clock += 10000;
let r = post({ ...base, id: 'jerome000000', run: 'runj01', reg: true, name: 'JÉRÔME', company: 'Taqt', country: 'FR', days: [day(1450, 80)] });
ok(r.ok && r.pct === 63, 'rang relatif après lundi : mieux que 5 joueurs sur 8 = 63 % (reçu ' + r.pct + ')');
ok(r.rank === 1 && r.regCount === 1 && r.board === true, 'classé 1er des inscrits, tableau visible en test (seuil 0)');
ok(r.name === 'Jérôme', 'prénom remis en forme : ' + r.name);
// 3. trop rapide pour le même joueur
r = post({ ...base, id: 'jerome000000', run: 'runj01', days: [day(1450, 80), day(1300, 82)] });
ok(!r.ok && r.err === 'wait', 'deux envois en moins de 3 s refusés');
clock += 10000;
r = post({ ...base, id: 'jerome000000', run: 'runj01', days: [day(1450, 80), day(1300, 82)] });
ok(r.ok && r.rank === 1, 'mardi : score cumulé mis à jour sans redemander le nom');
let row = sheets.Scores_test.data.find(x => x[0] === 'jerome000000');
ok(row[7] === 2750 && row[8] === 2 && row[3] === 'Jérôme' && row[2] === 'oui', 'ligne : 2 750 points, 2 jours, nom gardé (' + row.slice(2, 9).join(' | ') + ')');
// 4. nouvelle partie moins bonne : le meilleur score reste
clock += 10000;
post({ ...base, id: 'jerome000000', run: 'runj02', days: [day(900, 60)] });
row = sheets.Scores_test.data.find(x => x[0] === 'jerome000000');
ok(row[7] === 2750 && row[1] === 'runj01', 'une partie moins bonne ne remplace pas la meilleure');
// 5. contrôles
clock += 10000;
ok(post({ ...base, id: 'triche000000', run: 'runt01', days: [day(9999, 80)] }).err === 'day', 'points impossibles refusés');
ok(post({ ...base, id: 'triche000001', run: 'runt01', el: 20, days: [day(1000, 80), day(1000, 80)] }).err === 'time', 'partie trop rapide refusée');
ok(post({ ...base, id: 'x', run: 'runt01', days: [day(1000, 80)] }).err === 'id', 'identifiant invalide refusé');
ok(post({ ...base, id: 'triche000002', run: 'runt01', days: [day(1000.5, 80)] }).err === 'day', 'points non entiers refusés');
// 6. noms filtrés
clock += 10000;
r = post({ ...base, id: 'grossier0000', run: 'rung01', reg: true, name: 'c0nn4rd', company: 'www.pub.com', country: 'XX1', days: [day(1200, 70)] });
row = sheets.Scores_test.data.find(x => x[0] === 'grossier0000');
ok(r.ok && row[3] === '' && row[4] === '' && row[5] === '' && row[14] === 'prénom, entreprise', 'nom et entreprise refusés → « Héros anonyme », filtré noté (' + row[14] + ')');
// 7. classements
clock += 10000;
post({ ...base, id: 'collegue0000', run: 'runc01', reg: true, name: 'Marie', company: 'TAQT', country: 'FR', days: [day(1100, 70)] });
clock += 10000;
post({ ...base, id: 'autriche0000', run: 'runa01', reg: true, name: 'Lukas', company: 'Clean GmbH', country: 'AT', days: [day(1600, 85)] });
clock += 61000; // cache expiré
const b = get({ a: 'board', env: 'test', id: 'collegue0000' });
ok(b.top.length === 4 && b.top[0].n === 'Jérôme' && b.top[1].n === 'Lukas', 'général : ' + b.top.map(x => (x.n || 'anonyme') + ' ' + x.s).join(', '));
ok(b.companies[0].s === 2750 + 1100 && b.companies[0].n === 2, 'entreprises : Taqt et TAQT regroupées (' + JSON.stringify(b.companies) + ')');
ok(b.countries[0].l === 'FR' && b.countries[1].l === 'AT', 'pays : ' + JSON.stringify(b.countries));
ok(b.me === 4, 'ma place dans le classement : ' + b.me);
// 8. modération : affiché = non
sheets.Scores_test.data.find(x => x[0] === 'autriche0000')[13] = 'non';
clock += 61000;
ok(get({ a: 'board', env: 'test' }).top.every(x => x.n !== 'Lukas'), 'ligne masquée par la colonne « affiché »');
// 9. production : tableau visible dès le premier inscrit
clock += 10000;
r = post({ ...base, env: 'prod', id: 'prod00000000', run: 'runp01', reg: true, name: 'Paul', days: [day(1200, 70)] });
ok(r.ok && r.board === true && r.regCount === 1 && sheets.Scores.data.length === 2, 'en production, tableau visible dès le premier inscrit');
Date.now = realNow;
console.log(fails ? fails + ' échec(s)' : 'tout est bon');
process.exit(fails ? 1 : 0);
