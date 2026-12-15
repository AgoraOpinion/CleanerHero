# Tableau des héros

- `Code.gs` : script Google attaché au Google Sheet du tableau (à coller dans Extensions > Apps Script,
  puis Déployer > Application web, exécuter en tant que moi, accès : tout le monde). Lancer `setup` une fois.
- `test-local.js` : teste le script hors de Google avec un faux Sheet (`node tools/leaderboard/test-local.js`).
- `fake-server.js` : faux serveur utilisé par le robot (`python3 tools/robot/run.py lb`) ; les tests n'écrivent jamais dans le vrai Sheet.

Dans le jeu (`index.html`) : `LB_URL` = adresse du script déployé (vide = tableau désactivé), `LB_ENV` = `prod`
(onglet « Scores ») ; la page /test/ utilise `test` (onglet « Scores_test »).

Modération : colonne « affiché » (oui / non) de l'onglet. Le tableau s'affiche dès le premier inscrit (plus de seuil).
