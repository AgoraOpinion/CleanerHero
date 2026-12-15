// Génère la page de test cachée (/test/, /test/fr/, /test/de/, /test/es/) à partir des pages du jeu
// de la branche en cours. À lancer après node tools/build-langs.mjs.
// Usage : node tools/build-test.mjs [dossier de sortie, par défaut ./test]
//
// Différences avec le site :
// - pas d'Umami : les tests ne faussent pas les statistiques
// - noindex : la page n'est pas référencée (et /test/ est exclu dans robots.txt)
// - données locales séparées (préfixe cht_ au lieu de ch_) : record, langue et réglages de test
//   ne se mélangent pas avec ceux du jeu en ligne
// - tableau des héros branché sur l'onglet de test (Scores_test), jamais sur celui du jeu en ligne
// - liens de langue internes à /test/, et un repère « TEST » à l'écran
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || join(ROOT, 'test'));
const LANGS = { en: '', fr: 'fr/', de: 'de/', es: 'es/' };

function sub(html, from, to, expected) {
  const n = html.split(from).length - 1;
  if (n !== expected) throw new Error(`${JSON.stringify(from).slice(0, 80)} : ${n} occurrence(s), ${expected} attendue(s)`);
  return html.split(from).join(to);
}
function subRe(html, re, to, expected) {
  const n = (html.match(re) || []).length;
  if (n !== expected) throw new Error(`${re} : ${n} occurrence(s), ${expected} attendue(s)`);
  return html.replace(re, to);
}

for (const [lang, dir] of Object.entries(LANGS)) {
  let h = readFileSync(join(ROOT, dir, 'index.html'), 'utf8');
  h = subRe(h, /<script defer src="https:\/\/cloud\.umami\.is\/script\.js"[^>]*><\/script>\n/g, '', 1);
  h = sub(h, '<meta name="robots" content="index, follow, max-image-preview:large">', '<meta name="robots" content="noindex, nofollow">', 1);
  h = sub(h, "LPATH={en:'/',fr:'/fr/',de:'/de/',es:'/es/'}", "LPATH={en:'/test/',fr:'/test/fr/',de:'/test/de/',es:'/test/es/'}", 1);
  h = sub(h, "LEGAL={en:'/legal/',fr:'/fr/mentions-legales/',de:'/de/impressum/',es:'/es/aviso-legal/'}", "LEGAL={en:'/test/legal/',fr:'/test/fr/mentions-legales/',de:'/test/de/impressum/',es:'/test/es/aviso-legal/'}", 1);
  h = subRe(h, /(['"])ch_(best|mute|seen|lang|pid|reg)\1/g, (m, q, k) => q + 'cht_' + k + q, 13);
  h = sub(h, "LB_ENV='prod'", "LB_ENV='test'", 1); // tableau des héros : onglet Scores_test
  h = sub(h, '\n</body>', '\n<div style="position:fixed;left:8px;bottom:8px;z-index:99;background:#ffd23f;color:#1b1446;font:700 12px/1.4 sans-serif;padding:2px 8px;border-radius:6px;pointer-events:none">TEST</div>\n</body>', 1);
  const out = join(OUT, dir, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, h);
  console.log('ok', '/test/' + dir);
}

// Mentions légales de la branche, pour les relire avant la mise en ligne
const LEGALP = ['legal/', 'fr/mentions-legales/', 'de/impressum/', 'es/aviso-legal/'];
for (const dir of LEGALP) {
  let h = readFileSync(join(ROOT, dir, 'index.html'), 'utf8');
  h = subRe(h, /<script defer src="https:\/\/cloud\.umami\.is\/script\.js"[^>]*><\/script>\n/g, '', 1);
  h = subRe(h, /<meta name="robots" content="[^"]*">/g, '<meta name="robots" content="noindex, nofollow">', 1);
  // liens internes (jeu et autres langues) vers leurs versions de test
  h = h.replace(/href="\/(fr\/|de\/|es\/|legal\/|fr\/mentions-legales\/|de\/impressum\/|es\/aviso-legal\/)?"/g, (m, p) => `href="/test/${p || ''}"`);
  h = sub(h, '\n</body>', '\n<div style="position:fixed;left:8px;bottom:8px;z-index:99;background:#ffd23f;color:#1b1446;font:700 12px/1.4 sans-serif;padding:2px 8px;border-radius:6px;pointer-events:none">TEST</div>\n</body>', 1);
  const out = join(OUT, dir, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, h);
  console.log('ok', '/test/' + dir);
}
