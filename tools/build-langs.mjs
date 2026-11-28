// Génère les pages statiques par langue à partir de index.html (source, en anglais).
// Usage : node tools/build-langs.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://cleaner-hero.com';
const LANGS = { en: '/', fr: '/fr/', de: '/de/', es: '/es/' };
const LEGAL = { en: '/legal/', fr: '/fr/mentions-legales/', de: '/de/impressum/', es: '/es/aviso-legal/' };
const LOCALE = { en: 'en_GB', fr: 'fr_FR', de: 'de_DE', es: 'es_ES' };

const src = readFileSync(join(ROOT, 'index.html'), 'utf8');
const grab = (start, end) => {
  const i = src.indexOf(start), j = src.indexOf(end, i);
  if (i < 0 || j < 0) throw new Error('introuvable : ' + start);
  return src.slice(i + start.length, j).trim().replace(/;$/, '');
};
const I18N = Function('return (' + grab('const I18N=', '\nconst QUO=') + ')')();
const SITE = Function('return (' + grab('const SITE=', '\nconst SITEURL=') + ')')();

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = s => esc(s).replace(/"/g, '&quot;');

function sub(html, re, fn, expected) {
  let n = 0;
  const out = html.replace(re, (...m) => { n++; return fn(...m); });
  if (expected !== undefined && n !== expected) throw new Error(`${re} : ${n} remplacement(s), ${expected} attendu(s)`);
  if (!n) throw new Error(`${re} : aucun remplacement`);
  return out;
}

function build(lang) {
  const T = k => { const v = I18N[lang][k] ?? I18N.en[k]; if (v === undefined) throw new Error(`clé manquante : ${k}`); return v; };
  const url = BASE + LANGS[lang];
  let h = src;
  h = sub(h, /<html lang="[a-z]+">/, () => `<html lang="${lang}">`, 1);
  h = sub(h, /<title>[^<]*<\/title>/, () => `<title>${esc(T('seo_title'))}</title>`, 1);
  h = sub(h, /(<meta name="description" content=")[^"]*/, (m, a) => a + attr(T('seo_desc')), 1);
  h = sub(h, /(<link rel="canonical" id="canon" href=")[^"]*/, (m, a) => a + url, 1);
  h = sub(h, /(<meta property="og:url" content=")[^"]*/, (m, a) => a + url, 1);
  h = sub(h, /(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, (m, a) => a + attr(T('og_title')), 2);
  h = sub(h, /(<meta (?:property="og:description"|name="twitter:description") content=")[^"]*/g, (m, a) => a + attr(T('og_desc')), 2);
  h = sub(h, /(<meta property="og:image:alt" content=")[^"]*/, (m, a) => a + attr(T('og_alt')), 1);
  h = sub(h, /<meta property="og:locale" content="[^"]*">(\n<meta property="og:locale:alternate" content="[^"]*">)*/,
    () => [`<meta property="og:locale" content="${LOCALE[lang]}">`,
      ...Object.keys(LANGS).filter(l => l !== lang).map(l => `<meta property="og:locale:alternate" content="${LOCALE[l]}">`)].join('\n'), 1);
  h = sub(h, /("url": ")[^"]*(",)/, (m, a, b) => a + url + b, 1);
  h = sub(h, /("description": ")[^"]*(",)/, (m, a, b) => a + T('seo_desc').replace(/"/g, '\\"') + b, 1);
  h = sub(h, /(<(\w+)\b[^>]*\bdata-i="(\w+)"[^>]*>)[^<]*(<\/\2>)/g, (m, open, tag, k, close) => open + esc(T(k)) + close);
  h = sub(h, /(\bdata-ia="(\w+)" aria-label=")[^"]*/g, (m, a, k) => a + attr(T(k)));
  h = sub(h, /(<p id="nojs">)[^<]*/, (m, a) => a + esc(T('nojs')), 1);
  h = sub(h, /(<a href=")[^"]*(" id="aboutlink")/, (m, a, b) => a + SITE[lang] + b, 1);
  h = sub(h, /(<a class="btn" id="ctalink") href="[^"]*"|(<a class="btn" id="ctalink")/, (m, a, b) => (a || b) + ` href="${SITE[lang]}"`, 1);
  h = sub(h, /(<a href=")[^"]*(" id="legallink")/, (m, a, b) => a + LEGAL[lang] + b, 1);
  return h;
}

for (const lang of Object.keys(LANGS)) {
  const out = join(ROOT, LANGS[lang], 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, build(lang));
  console.log('ok', LANGS[lang]);
}
