# Robot de test

Vérifie qu'une modification ne casse rien et mesure l'équilibrage, journée par journée.

    python3 tools/robot/run.py smoke          # 4 langues : le jeu démarre, le robot joue, aucune erreur
    python3 tools/robot/run.py measure 10 out.json   # 10 parties par journée et par profil

- Le jeu est servi en local, Umami est bloqué : les tests ne faussent jamais les statistiques.
- Le hasard est remplacé par un générateur à graine : mêmes graines, mêmes parties. On compare donc le jeu avant et après une modification à conditions égales.
- Deux profils : `debutant` (pas de couloirs de service, pas de prévention, hésitations) et `expert`.
- Références : `out/reference-c464fa3.json` (jeu d'origine, journées de 120 s) et `out/reference-90s.json` (réglage du 15/12/2026, journées de 90 s).
- Essai de réglage sans toucher au jeu : `python3 tools/robot/run.py measure 10 sortie.json '{"dayLen":90,"wear":[...],"iso":[...]}'`.

Colonnes : satisfaction de fin de journée et minimum, points de la journée, missions faites et en retard,
secondes sans mission (`idle`), secondes sans vraie mission hors rondes (`noReal`), secondes avec au moins
3 missions en cours (`busy3`), secondes bloquées par la foule, délai avant la première vraie mission,
et missions reçues par tranche de 15 s.
