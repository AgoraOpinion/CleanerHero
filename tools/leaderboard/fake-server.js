// Faux serveur du tableau des héros pour les tests : exécute Code.gs avec un faux Google Sheet en mémoire.
// Usage : node tools/leaderboard/fake-server.js [port]   (affiche le port utilisé)
const fs = require('fs'), path = require('path'), http = require('http');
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
const sheets = {}, store = {};
const g = {
  SpreadsheetApp: { getActive: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = mkSheet()) }) },
  CacheService: { getScriptCache: () => ({ get: k => (store[k] && store[k].t > Date.now() ? store[k].v : null), put: (k, v, s) => { store[k] = { v, t: Date.now() + s * 1000 }; }, remove: k => { delete store[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
};
const api = new Function('SpreadsheetApp', 'CacheService', 'LockService', 'ContentService', src + '\nreturn {setup,doPost,doGet};')(g.SpreadsheetApp, g.CacheService, g.LockService, g.ContentService);
api.setup();
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', d => { body += d; });
  req.on('end', () => {
    let out;
    if (u.pathname === '/__sheets') out = JSON.stringify(sheets.Scores_test.data.concat([['--prod--']], sheets.Scores.data));
    else if (req.method === 'POST') out = api.doPost({ postData: { contents: body } }).s;
    else out = api.doGet({ parameter: Object.fromEntries(u.searchParams) }).s;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(out);
  });
});
srv.listen(+process.argv[2] || 0, '127.0.0.1', () => console.log(srv.address().port));
