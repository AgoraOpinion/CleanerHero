// Génère les pages de mentions légales dans les 4 langues.
// Usage : node tools/build-legal.mjs
// Les éléments encore inconnus sont signalés par TODO(...) et s'affichent surlignés.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://cleaner-hero.com';

// Chemins des pages légales et des pages du jeu, par langue.
export const LEGAL = { en: '/legal/', fr: '/fr/mentions-legales/', de: '/de/impressum/', es: '/es/aviso-legal/' };
const GAME = { en: '/', fr: '/fr/', de: '/de/', es: '/es/' };
const NAME = { en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español' };

// Informations sur l'éditeur (communes à toutes les langues).
const CO = {
  name: 'Taqt SAS',
  capital: '24 864 €',
  address: 'Le Britannia, Allée C, 7<sup>e</sup> étage<br>20 boulevard Eugène Deruelle<br>69003 Lyon, France',
  siret: '534 232 558 00054',
  rcs: 'RCS Lyon 534 232 558',
  vat: 'FR54534232558',
  phone: '+33 1 80 91 98 67',
  email: 'contact@taqt.com',
  director: 'Bruno Garcia',
  president: 'Bruno Garcia',
};
const PRIVACY = 'https://www.iubenda.com/privacy-policy/81825284';
const HOST = 'GitHub, Inc. (GitHub Pages)<br>88 Colin P. Kelly Jr. Street<br>San Francisco, CA 94107, USA<br><a href="https://github.com">github.com</a>';

const T = {
  fr: {
    title: 'Mentions légales', back: 'Retour au jeu',
    h_pub: 'Éditeur du site', h_dir: 'Directeur de la publication', h_host: 'Hébergement',
    h_data: 'Données personnelles et cookies', h_ip: 'Propriété intellectuelle',
    l_cap: 'SAS au capital de', l_rep: 'Représentée par son président', l_seat: 'Siège social',
    l_siret: 'SIRET', l_rcs: 'RCS', l_vat: 'TVA intracommunautaire', l_phone: 'Téléphone', l_mail: 'E-mail',
    data: [
      'Airport Cleaner Hero se joue sans inscription et ne dépose aucun cookie. L’inscription au tableau des héros est facultative.',
      'Vos préférences (langue, son) et votre record sont enregistrés uniquement dans votre navigateur. Les scores de vos parties, eux, sont envoyés au tableau des héros, comme expliqué ci-dessous.',
      `Tableau des héros : à la fin de chaque journée, le score de la partie est envoyé avec un identifiant aléatoire créé dans votre navigateur, sans donnée personnelle, pour situer votre score par rapport aux autres joueurs. Si vous vous inscrivez, votre prénom, le nom de votre entreprise et votre pays sont enregistrés avec votre score et affichés publiquement dans le tableau. Ces données sont conservées dans un tableur Google (Google Workspace) géré par Taqt, jusqu’à la fermeture du tableau des héros. Pour les faire modifier ou retirer, écrivez à <a href="mailto:${CO.email}">${CO.email}</a>.`,
      'La fréquentation est mesurée avec <a href="https://umami.is">Umami</a>, un outil sans cookie qui ne produit que des statistiques anonymes et agrégées.',
      'Le site est servi par GitHub Pages : comme tout hébergeur, ce service reçoit votre adresse IP pour afficher la page.',
      `Pour toute question ou pour exercer vos droits, écrivez à <a href="mailto:${CO.email}">${CO.email}</a>. Voir aussi la <a href="${PRIVACY}">politique de confidentialité de Taqt</a>.`,
    ],
    ip: 'Le jeu Airport Cleaner Hero, ses textes, graphismes et musiques, ainsi que les marques Taqt et TaqtOne, sont la propriété de Taqt. Toute reproduction sans autorisation est interdite.',
  },
  en: {
    title: 'Legal notice', back: 'Back to the game',
    h_pub: 'Publisher', h_dir: 'Publication director', h_host: 'Hosting',
    h_data: 'Personal data and cookies', h_ip: 'Intellectual property',
    l_cap: 'French simplified joint-stock company (SAS) with a share capital of', l_rep: 'Represented by its President', l_seat: 'Registered office',
    l_siret: 'SIRET', l_rcs: 'Trade register (RCS)', l_vat: 'VAT number', l_phone: 'Phone', l_mail: 'Email',
    data: [
      'Airport Cleaner Hero is played without signing up and sets no cookies. Joining the heroes board is optional.',
      'Your preferences (language, sound) and your best score are stored only in your browser. Your game scores, however, are sent to the heroes board, as explained below.',
      `Heroes board: at the end of each day, the game score is sent with a random identifier created in your browser, with no personal data, to compare your score with other players. If you join the board, your first name, company name and country are stored with your score and shown publicly on the board. This data is kept in a Google spreadsheet (Google Workspace) managed by Taqt until the heroes board is closed. To have it changed or removed, write to <a href="mailto:${CO.email}">${CO.email}</a>.`,
      'Traffic is measured with <a href="https://umami.is">Umami</a>, a cookie-free tool that only produces anonymous, aggregated statistics.',
      'The site is served by GitHub Pages: like any web host, this service receives your IP address in order to display the page.',
      `For any question or to exercise your rights, write to <a href="mailto:${CO.email}">${CO.email}</a>. See also <a href="${PRIVACY}">Taqt's privacy policy</a>.`,
    ],
    ip: 'The Airport Cleaner Hero game, its texts, graphics and music, as well as the Taqt and TaqtOne trademarks, are the property of Taqt. Any reproduction without permission is prohibited.',
  },
  de: {
    title: 'Impressum', back: 'Zurück zum Spiel',
    h_pub: 'Angaben zum Anbieter', h_dir: 'Verantwortlich für den Inhalt', h_host: 'Hosting',
    h_data: 'Datenschutz und Cookies', h_ip: 'Urheberrecht',
    l_cap: 'Vereinfachte Aktiengesellschaft (SAS) nach französischem Recht, Stammkapital', l_rep: 'Vertreten durch den Präsidenten', l_seat: 'Sitz',
    l_siret: 'SIRET', l_rcs: 'Handelsregister (RCS)', l_vat: 'USt-IdNr.', l_phone: 'Telefon', l_mail: 'E-Mail',
    data: [
      'Airport Cleaner Hero wird ohne Anmeldung gespielt und setzt keine Cookies. Der Eintrag in die Heldentafel ist freiwillig.',
      'Ihre Einstellungen (Sprache, Ton) und Ihre Bestpunktzahl werden nur in Ihrem Browser gespeichert. Die Punktzahlen Ihrer Partien werden dagegen an die Heldentafel übermittelt, wie unten beschrieben.',
      `Heldentafel: Am Ende jedes Tages wird die Punktzahl der Partie mit einer zufälligen, in Ihrem Browser erzeugten Kennung übermittelt, ohne personenbezogene Daten, um Ihr Ergebnis mit dem anderer Spieler zu vergleichen. Wenn Sie sich eintragen, werden Ihr Vorname, der Name Ihres Unternehmens und Ihr Land mit Ihrem Ergebnis gespeichert und öffentlich auf der Tafel angezeigt. Diese Daten werden in einer von Taqt verwalteten Google-Tabelle (Google Workspace) gespeichert, bis die Heldentafel geschlossen wird. Für Änderung oder Löschung schreiben Sie an <a href="mailto:${CO.email}">${CO.email}</a>.`,
      'Die Besucherzahlen werden mit <a href="https://umami.is">Umami</a> gemessen, einem Tool ohne Cookies, das nur anonyme, zusammengefasste Statistiken erstellt.',
      'Die Website wird über GitHub Pages ausgeliefert: Wie jeder Hoster erhält dieser Dienst Ihre IP-Adresse, um die Seite anzuzeigen.',
      `Bei Fragen oder zur Ausübung Ihrer Rechte schreiben Sie an <a href="mailto:${CO.email}">${CO.email}</a>. Siehe auch die <a href="${PRIVACY}">Datenschutzerklärung von Taqt</a>.`,
    ],
    ip: 'Das Spiel Airport Cleaner Hero, seine Texte, Grafiken und Musik sowie die Marken Taqt und TaqtOne sind Eigentum von Taqt. Jede Vervielfältigung ohne Genehmigung ist untersagt.',
  },
  es: {
    title: 'Aviso legal', back: 'Volver al juego',
    h_pub: 'Editor del sitio', h_dir: 'Director de la publicación', h_host: 'Alojamiento',
    h_data: 'Datos personales y cookies', h_ip: 'Propiedad intelectual',
    l_cap: 'Sociedad por acciones simplificada (SAS) de derecho francés con un capital de', l_rep: 'Representada por su presidente', l_seat: 'Domicilio social',
    l_siret: 'SIRET', l_rcs: 'Registro mercantil (RCS)', l_vat: 'NIF-IVA', l_phone: 'Teléfono', l_mail: 'Correo electrónico',
    data: [
      'Airport Cleaner Hero se juega sin registro y no instala ninguna cookie. Aparecer en la clasificación de héroes es opcional.',
      'Tus preferencias (idioma, sonido) y tu mejor puntuación se guardan solo en tu navegador. En cambio, las puntuaciones de tus partidas se envían a la clasificación de héroes, como se explica a continuación.',
      `Clasificación de héroes: al final de cada día, la puntuación de la partida se envía con un identificador aleatorio creado en tu navegador, sin datos personales, para comparar tu puntuación con la de otros jugadores. Si te registras, tu nombre, el nombre de tu empresa y tu país se guardan con tu puntuación y se muestran públicamente en la clasificación. Estos datos se conservan en una hoja de cálculo de Google (Google Workspace) gestionada por Taqt hasta el cierre de la clasificación. Para modificarlos o eliminarlos, escribe a <a href="mailto:${CO.email}">${CO.email}</a>.`,
      'Las visitas se miden con <a href="https://umami.is">Umami</a>, una herramienta sin cookies que solo genera estadísticas anónimas y agregadas.',
      'El sitio se sirve mediante GitHub Pages: como cualquier alojamiento, este servicio recibe tu dirección IP para mostrar la página.',
      `Para cualquier pregunta o para ejercer tus derechos, escribe a <a href="mailto:${CO.email}">${CO.email}</a>. Consulta también la <a href="${PRIVACY}">política de privacidad de Taqt</a>.`,
    ],
    ip: 'El juego Airport Cleaner Hero, sus textos, gráficos y música, así como las marcas Taqt y TaqtOne, son propiedad de Taqt. Queda prohibida cualquier reproducción sin autorización.',
  },
};

const todo = s => s.replace(/TODO\(([^)]*)\)/g, '<mark>[$1]</mark>');
const row = (k, v) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;

function page(l) {
  const t = T[l];
  const flags = Object.keys(LEGAL).map(o => o === l
    ? `<span aria-current="page" lang="${o}">${NAME[o]}</span>`
    : `<a href="${LEGAL[o]}" hreflang="${o}" lang="${o}">${NAME[o]}</a>`).join('');
  const alt = Object.keys(LEGAL).map(o => `<link rel="alternate" hreflang="${o}" href="${BASE}${LEGAL[o]}">`).join('\n');
  return todo(`<!DOCTYPE html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${t.title} · Airport Cleaner Hero</title>
<meta name="robots" content="noindex, follow">
<meta name="theme-color" content="#1b1446">
<link rel="canonical" href="${BASE}${LEGAL[l]}">
${alt}
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png">
<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/outfit-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>@font-face{font-family:"Outfit";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/outfit-latin-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:"Outfit";font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/outfit-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}</style>
<script defer src="https://cloud.umami.is/script.js" data-website-id="c9a65a11-532c-4bed-bacb-ec263440e6f8" data-domains="cleaner-hero.com"></script>
<style>
:root{--bg:#141032;--ink:#fff;--soft:rgba(255,255,255,.8);--line:rgba(255,255,255,.16);--accent:#ff7ab8;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Outfit","Avenir Next","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:720px;margin:0 auto;padding:24px 16px 56px}
nav{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:28px;font-size:14px}
nav .langs{display:flex;gap:12px;flex-wrap:wrap}
a{color:var(--ink);text-underline-offset:3px}
nav a,nav span{color:var(--soft)}nav span{color:var(--ink);font-weight:700}
.back{font-weight:700;color:var(--ink);text-decoration:none;border:1.5px solid rgba(255,255,255,.4);border-radius:14px;padding:4px 12px}
h1{font-size:clamp(28px,6vw,38px);font-weight:900;line-height:1.1;margin:0 0 8px}
h2{font-size:18px;font-weight:800;color:var(--accent);margin:30px 0 8px}
p{margin:0 0 10px;color:var(--soft)}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;vertical-align:top;padding:7px 0;border-bottom:1px solid var(--line)}
th{font-weight:700;width:38%;padding-right:16px}td{color:var(--soft)}
@media (max-width:520px){th,td{display:block;width:auto;border:0;padding:0}th{padding-top:10px}td{padding-bottom:10px;border-bottom:1px solid var(--line)}}
mark{background:#ffd84d;color:#141032;padding:0 4px;border-radius:3px}
</style>
</head>
<body>
<main>
<nav><a class="back" href="${GAME[l]}">← ${t.back}</a><div class="langs">${flags}</div></nav>
<h1>${t.title}</h1>
<p>Airport Cleaner Hero · <a href="${BASE}${GAME[l]}">cleaner-hero.com</a></p>

<h2>${t.h_pub}</h2>
<table>
${row(CO.name, `${t.l_cap} ${CO.capital}`)}
${row(t.l_rep, CO.president)}
${row(t.l_seat, CO.address)}
${row(t.l_siret, CO.siret)}
${row(t.l_rcs, CO.rcs)}
${row(t.l_vat, CO.vat)}
${row(t.l_phone, `<a href="tel:${CO.phone.replace(/\s/g, '')}">${CO.phone}</a>`)}
${row(t.l_mail, `<a href="mailto:${CO.email}">${CO.email}</a>`)}
</table>

<h2>${t.h_dir}</h2>
<p>${CO.director}</p>

<h2>${t.h_host}</h2>
<p>${HOST}</p>

<h2>${t.h_data}</h2>
${t.data.map(p => `<p>${p}</p>`).join('\n')}

<h2>${t.h_ip}</h2>
<p>${t.ip}</p>
</main>
</body>
</html>
`);
}

for (const l of Object.keys(LEGAL)) {
  const out = join(ROOT, LEGAL[l], 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page(l));
  console.log('ok', LEGAL[l]);
}
