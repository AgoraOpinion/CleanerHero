# Airport Cleaner Hero

Serious game gratuit de [Taqt](https://www.taqt.com) pour faire découvrir la borne **TaqtOne**.
Vous êtes agent d’entretien dans un aéroport : gardez les sanitaires propres et la satisfaction des usagers au plus haut pendant une semaine.

**Jouer :** https://cleaner-hero.com/

- Jouable dans le navigateur, sur mobile et ordinateur, sans inscription
- Anglais (`/`), français (`/fr/`), allemand (`/de/`), espagnol (`/es/`)

## Contenu du dépôt

| Fichier | Rôle |
|---|---|
| `index.html` | Le jeu complet, version anglaise (source) |
| `fr/`, `de/`, `es/` | Versions traduites, générées par `node tools/build-langs.mjs` |
| `legal/`, `fr/mentions-legales/`, `de/impressum/`, `es/aviso-legal/` | Mentions légales, générées par `node tools/build-legal.mjs` |
| `fonts/` | Police Outfit hébergée sur le site (licence OFL), sans appel à Google Fonts |
| `og-image.png` | Image d’aperçu pour LinkedIn et les réseaux sociaux |
| `favicon.svg`, `favicon.ico`, `favicon-96x96.png`, `icon-192.png`, `apple-touch-icon.png` | Icônes (le `.ico` et les PNG servent à Google, qui affiche mal un favicon SVG seul) |
| `robots.txt`, `sitemap.xml` | Référencement |

## Publication

GitHub Pages : *Settings → Pages → Deploy from a branch → `main` / `(root)`*.

Après toute modification d’`index.html` : `node tools/build-langs.mjs`.

Mentions légales : modifier `tools/build-legal.mjs`, puis `node tools/build-legal.mjs`.
