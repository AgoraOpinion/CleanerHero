# Robot de test

Vérifie qu'une modification ne casse rien et mesure l'équilibrage, journée par journée.

    python3 tools/robot/run.py smoke          # 4 langues : le jeu démarre, le robot joue, aucune erreur
    python3 tools/robot/run.py measure 10 out.json   # 10 parties par journée et par profil

- Le jeu est servi en local, Umami est bloqué : les tests ne faussent jamais les statistiques.
- Le hasard est remplacé par un générateur à graine : mêmes graines, mêmes parties. On compare donc le jeu avant et après une modification à conditions égales.
- Deux profils : `debutant` (pas de couloirs de service, pas de prévention, hésitations) et `expert`.
- Référence du jeu au commit c464fa3 : `out/reference-c464fa3.json`.

Colonnes : satisfaction de fin de journée et minimum, points de la journée, missions faites et en retard,
secondes sans mission (`idle`), secondes sans vraie mission hors rondes (`noReal`), secondes avec au moins
3 missions en cours (`busy3`), secondes bloquées par la foule, délai avant la première vraie mission,
et missions reçues par tranche de 15 s.
