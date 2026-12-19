# Valentino – T13 Winter Cup

Classement de la ligue de tennis en double Valentino – T13 Winter Cup (hiver 2026-2027, Tennis 13).

La page est dans `public_html/` et se publie automatiquement sur GitHub Pages à chaque envoi sur la branche `main`.

## Mettre les résultats à jour

1. Remplacer `public_html/scores.csv` en gardant les mêmes colonnes :
   `Date,Team A Player 1,Team A Player 2,Team B Player 1,Team B Player 2,Full Set 1 Score,Full Set 2 Score,Partial Set Score`
   (dates au format MM/JJ/AAAA ; les lignes qui n'ont pas 4 joueurs sont ignorées).
2. Faire un commit et le pousser : les classements, les points et les graphiques se recalculent à l'ouverture de la page.

## Version de l'application

La version de l'application (le code de la page : `index.html`) et la date de publication de ce code sont affichées en bas de la page,
par exemple `Version de l'application 1.5 - 19 décembre 2026`.

- Elles changent seulement quand on publie un changement de code (1.0, 1.1, 1.2…).
- Les données sont séparées : publier seulement un nouveau `scores.csv` ne change ni le numéro ni la date.
  La date des résultats est affichée en haut de la page (« Résultats à jour au… »).

### Historique

| Version | Date | Changements |
|---|---|---|
| 1.5 | 19 décembre 2026 | Évolution des points : joueurs non choisis plus pâles (légende et courbes), infobulle limitée aux joueurs choisis ; infobulle « Not Ranked » dans les classements ; exemples de gains sans décimales (sans changer de numéro) |
| 1.4 | 19 décembre 2026 | Chiffres W-L-T à côté des pourcentages, résumé du haut sur trois lignes, version de l'application en bas de page |
| 1.3 | 19 décembre 2026 | 6e carte « Duos formés », date des résultats en haut de la page |
| 1.2 | 18 décembre 2026 | Filtre par joueur dans « Toutes les sessions » |
| 1.1 | 18 décembre 2026 | Classement par points en entiers, colonne Lowest, sans espace des milliers |
| 1.0 | 18 décembre 2026 | Première publication |
