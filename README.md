# Valentino – T13 Winter Cup

Classement de la ligue de tennis en double Valentino – T13 Winter Cup (hiver 2026-2027, Tennis 13).

Le site est dans `public_html/` et se publie automatiquement sur GitHub Pages à chaque envoi sur la branche `main`.

## Contenu du site

| Fichier | Rôle |
|---|---|
| `index.html` | Page principale : podiums (top 3 avec médailles), classements, graphiques, duos et sessions. Chaque nom ouvre la fiche du joueur, chaque numéro de session la page de la session. |
| `player.html?id=PlayerId` | Fiche d'un joueur : points, évolution de ses % et de son rang, statistiques, faits marquants, partenaires, adversaires et sessions. |
| `session.html?n=17` | Page d'une session : résultat et points de chaque set, prévisions faites avant la session, les quatre joueurs avant → après, ce que les duos avaient fait ensemble, face-à-face. |
| `matchups.html` | Former les équipes d'une soirée : on coche les joueurs présents (un multiple de 4), le site propose des matchs de 2 contre 2 serrés, avec la chance de chaque équipe ; on peut changer les équipes. |
| `config.json` | Réglages de la ligue (voir plus bas). |
| `scores.csv` | Résultats, une ligne par session, mis à jour automatiquement depuis le classeur Google. |
| `player.csv` | Nom et PlayerId de chaque joueur, complété automatiquement à chaque nouveau joueur. |
| `donnees.js` | Copie de `config.json`, `scores.csv` et `player.csv`, utilisée seulement quand on ouvre les pages depuis le disque (double-clic). Recréée à chaque import : ne pas la modifier à la main. |
| `js/` | Le code des pages (voir « Le code » plus bas). |
| `css/theme.css`, `css/page.css` | Couleurs (thème clair et sombre) et mise en page. |
| `d3.v7.min.js` | Bibliothèque des graphiques. |

Pour voir le site sur votre ordinateur, ouvrez `index.html` par un double-clic. Depuis le disque, le navigateur interdit aux pages
de lire `config.json`, `scores.csv` et `player.csv` : elles lisent alors `donnees.js`, une copie de ces trois fichiers.

- Sur le site en ligne (ou avec un serveur web local), les pages lisent toujours les vrais fichiers et n'utilisent jamais `donnees.js`.
- L'import automatique recrée `donnees.js` en même temps que `scores.csv` et `player.csv` : les trois restent identiques.
- Si vous modifiez `config.json`, `scores.csv` ou `player.csv` à la main, recréez la copie avec
  `python3 scripts/sheet_to_scores.py --donnees` ; sinon, en double-clic, les pages montrent encore l'ancienne version
  jusqu'au prochain import.
- Pour voir exactement ce que voit le site en ligne, servez plutôt le dossier : `python -m http.server` dans `public_html`, puis http://localhost:8000.

## Le code

Le JavaScript est écrit en anglais (noms et commentaires) ; les textes affichés restent en français.
Les pages chargent les mêmes fichiers, dans cet ordre, puis le leur :

| Fichier | Rôle |
|---|---|
| `js/format.js` | `Format` : nombres, pourcentages, points et dates écrits à la française. |
| `js/data.js` | `Data` : lit `config.json`, `scores.csv` et `player.csv` (ou `donnees.js` depuis le disque). |
| `js/stats.js` | `Stats` : tous les calculs (sessions, système de points, classements, duos, fiche d'un joueur, page d'une session, ligne de tendance). Ne touche pas à la page. |
| `js/ui.js` | `Ui` : éléments de page, liens vers les fiches et les sessions, cellules de tableau, tableaux triables, démarrage d'une page. |
| `js/charts.js` | `Charts` : ce que les graphiques ont en commun (axes, axe des mois, repère du pointeur, infobulle). |
| `js/teams.js` | `Teams` : propose les équipes d'une soirée (voir plus bas). Ne touche pas à la page. |
| `js/index-page.js` | La page principale. |
| `js/player-page.js` | La fiche d'un joueur. |
| `js/session-page.js` | La page d'une session. |
| `js/matchups-page.js` | La page « Former les équipes ». |

Le déroulement est le même sur toutes les pages : `Ui.startPage` charge les fichiers, `Stats.computeLeague` calcule toute la ligue,
puis le code de la page remplit les sections et dessine les graphiques (redessinés quand la largeur change).
Dans le HTML, `data-config="league.title"` affiche une valeur de `config.json`, `data-value="…"` une valeur remplie par le code de la page,
et `data-sort="…"` sur un en-tête de tableau indique la valeur utilisée pour trier la colonne.

## Page d'une session (session.html)

- L'adresse donne le numéro de la session, dans l'ordre de la feuille : `session.html?n=17`, le même numéro que dans le tableau
  « Sessions » de la page principale. Sur la fiche d'un joueur, la colonne « Session » donne ce numéro (la colonne « # » reste sa 1re, 2e… session).
  Si une ligne est insérée plus haut dans la feuille, les numéros suivants se décalent, comme dans le tableau.
- Prévisions : calculées avec les points de chacun au début de la session, exactement comme le système de points
  (chance de gagner un set, chances sur 2 sets, ce qu'un set pouvait rapporter ou coûter).
- Points de chaque set : la variation de la session découpée set par set (avec une décimale ; le total est arrondi comme ailleurs).
- Joueurs : points, rangs et % de jeux juste avant et juste après la session. Duos et face-à-face : seulement les sessions d'avant.

## Former les équipes (matchups.html)

- Les joueurs présents sont cochés dans la liste (avec leurs points actuels). Un nouveau joueur peut être ajouté : il compte pour les points de départ.
  Le navigateur garde en mémoire les joueurs cochés, les nouveaux joueurs et le curseur.
- Chance d'une équipe de gagner un set : la même formule que le système de points, avec la force de l'équipe (moyenne des points de ses deux joueurs).
- Deux objectifs, mélangés par le curseur « Nouveaux duos » (0 à 100) :
  - des matchs serrés : sur chaque terrain, la chance de chaque équipe aussi proche que possible de 50 % ;
  - de nouveaux duos : des partenaires qui ont joué le moins de sessions possible ensemble.
- Le site cherche d'abord les deux extrêmes (les matchs les plus serrés, et les duos les plus nouveaux), puis mesure chaque objectif
  entre ces deux propositions : à 50, les deux comptent autant. À 0, seuls les matchs serrés comptent ; à 100, seuls les nouveaux duos
  (l'autre objectif départage les égalités).
- Jusqu'à 12 joueurs, toutes les répartitions possibles sont essayées (155 925 pour 12 joueurs) : la proposition est la meilleure.
  Au-delà, le site part de nombreuses répartitions au hasard et échange des joueurs tant que ça améliore : la proposition est très bonne,
  sans garantie d'être la meilleure.
- Pour changer les équipes, on choisit un autre nom dans une liste : les deux joueurs échangent leur place et les chances se mettent à jour.

## config.json

| Réglage | Rôle |
|---|---|
| `league.title`, `league.subtitle`, `league.description`, `league.language` | Nom de la ligue, sous-titre, description sous le titre, langue des pages. |
| `ranking.minimumSessions` | Sessions minimum pour avoir un rang (4). |
| `ranking.minimumDuoSessions` | Sessions minimum ensemble pour qu'un duo apparaisse (2). |
| `points.start` | Points de départ de chaque joueur (1000). |
| `points.pointsPerSet` | Points en jeu par set complet, le « K » du système (32). |
| `points.scale` | Écart de force qui donne environ 91 % de chances à l'équipe la plus forte (400). |
| `points.marginBonusPerGame` | Bonus par jeu d'écart au-delà du premier (0,1 = +10 %). |
| `points.partialSetWeight` | Poids d'un set partiel par rapport à un set complet (0,5). |
| `data.scoresFile` | Fichier des résultats (`scores.csv`). |
| `data.playersFile` | Fichier des PlayerId (`player.csv`). |
| `data.googleSheet`, `data.googleSheetCsvExport` | Classeur Google et adresse de son export CSV (onglet Match Entry). |
| `app.version`, `app.date` | Version de l'application et date de sa publication (AAAA-MM-JJ), affichées en bas des pages. |

Changer un réglage de points ou de seuil recalcule tout à l'ouverture des pages.

## scores.csv

Colonnes : `Date,Team A Player 1,Team A Player 2,Team B Player 1,Team B Player 2,Full Set 1 Score,Full Set 2 Score,Full Set 3 Score,Partial Set Score`.
Une ligne par session : jusqu'à 3 sets complets et un set partiel, scores de l'équipe A d'abord.
Dates au format MM/JJ/AAAA ; les lignes qui n'ont pas 4 joueurs (matchs en simple) sont ignorées par les pages.

Le classeur (colonnes A à H de l'onglet Match Entry) n'a de place que pour 2 sets complets par ligne : un 3e set complet
y est noté sur une autre ligne. L'import réunit donc en une seule session les lignes où **exactement les mêmes équipes**
jouent l'une contre l'autre **à la même date** :

- dans l'ordre du classeur : les sets complets de la 1re ligne, puis ceux de la ligne suivante (en 3e set) ; le set partiel de l'une ou l'autre ;
- l'ordre des joueurs dans une équipe ne compte pas ; si les équipes A et B sont inversées sur la 2e ligne, ses scores sont retournés ;
- si la réunion donnait plus de 3 sets complets ou deux sets partiels, la ligne reste une session à part
  (avertissement dans le journal de l'action GitHub) ;
- la session garde la place de sa 1re ligne ; les numéros de session suivent donc l'ordre du classeur, sans les lignes réunies.

## player.csv

Colonnes : `Name,PlayerId`, une ligne par nom.

- Le **PlayerId** est un code court tiré au hasard (6 caractères, par exemple `qrumyj`), propre à chaque joueur.
  C'est lui qui sert dans l'adresse de la fiche : `player.html?id=qrumyj`.
- Le classeur Google n'en a pas : les pages et l'import retrouvent le code par le nom (sans tenir compte des majuscules ni des espaces en trop).
- L'import ajoute à la fin du fichier chaque nouveau nom avec un nouveau code, qui ne change plus.
- Un joueur dont le nom s'écrit autrement dans le classeur (surnom, faute de frappe) compte comme un nouveau joueur.
  Pour garder un seul joueur, donnez-lui le même code : ajoutez ou corrigez la ligne de ce nom dans `player.csv` avec le PlayerId existant.
  Les pages affichent alors l'orthographe la plus utilisée.
- Un nom qui n'est pas dans `player.csv` fonctionne quand même : son nom sert d'identifiant jusqu'au prochain import.

## Mise à jour automatique des scores

Le workflow `.github/workflows/scores.yml` vérifie l'onglet **Match Entry** du classeur Google toutes les 30 minutes
(à :17 et :47 de chaque heure ; GitHub peut retarder un passage quand il est très occupé).

- Il garde les colonnes A à H, retire les lignes vides, réunit les lignes d'une même session (voir « scores.csv ») et met `public_html/scores.csv` à jour ; il ajoute à `public_html/player.csv` le PlayerId de chaque nouveau joueur.
- Il ne publie que si l'un de ces deux fichiers a changé, puis republie le site.
- L'adresse du classeur est lue dans `config.json` (`data.googleSheetCsvExport`).
- Il ne change jamais la version de l'application.
- Si l'export ne ressemble pas à l'onglet attendu (classeur devenu privé, colonnes déplacées, date illisible), il s'arrête sans rien modifier et GitHub signale l'échec.
- Pour lancer une vérification tout de suite : onglet **Actions** → **Mettre à jour les scores** → **Run workflow**.
- GitHub met en pause les tâches planifiées d'un repo public après 60 jours sans activité : il suffit de la réactiver dans l'onglet Actions.

## Version de l'application

La version de l'application et la date de publication de son code sont dans `config.json` (`app.version`, `app.date`)
et s'affichent en bas des pages, par exemple `Version de l'application 1.16 - 29 décembre 2026`.

- Elles changent seulement quand on publie un changement de code (1.0, 1.1, 1.2…).
- Le même numéro termine les liens des fichiers CSS et JS dans `index.html`, `player.html`, `session.html` et `matchups.html` (par exemple `js/player-page.js?v=1.16`) :
  changez-le aussi à chaque nouvelle version, pour que les navigateurs prennent les nouveaux fichiers au lieu de ceux en cache.
- Les données sont séparées : publier seulement un nouveau `scores.csv` ne change ni le numéro ni la date.
  La date des résultats est affichée en haut de la page (« Résultats à jour au… »).

### Historique

| Version | Date | Changements |
|---|---|---|
| 1.16 | 29 décembre 2026 | Page principale : le paragraphe du haut devient quatre podiums avec médailles d'or, d'argent et de bronze (top 3 au % de jeux, au % de sets complets, aux points et à l'assiduité) ; titres de section « Classements », « La ligue en chiffres », « Pointage ELO » et « Sessions » (ancien « Toutes les sessions ») ; barres du graphique des % en vert (meneurs, 55 % et plus), jaune (45 à 55 %) et rouge (moins de 45 %), gris pour les non classés ; les explications du classement et du graphique des points sont regroupées dans « Le système de points » (section repliable, fermée par défaut), celles du tableau des sessions dans « Comment c'est calculé » |
| 1.15 | 29 décembre 2026 | Jusqu'à 3 sets complets et un set partiel par session : l'import réunit les lignes des mêmes équipes à la même date (scores.csv a une colonne « Full Set 3 Score ») ; colonne « Set 3 » sur la page principale, les fiches et la page d'une session |
| 1.14 | 29 décembre 2026 | Nouvelle page de chaque session (session.html?n=…) : résultat et points de chaque set, prévisions faites avant la session, joueurs avant → après, duos et face-à-face ; numéros de session cliquables sur la page principale et sur les fiches (nouvelle colonne « Session ») |
| 1.13 | 26 décembre 2026 | Nouvelle page « Former les équipes » (matchups.html) : joueurs présents, matchs serrés proposés, chances de chaque équipe, curseur « Nouveaux duos », équipes modifiables |
| 1.12 | 24 décembre 2026 | Code JavaScript réécrit, plus simple et en anglais (format, data, stats, ui, charts, une page par fichier) ; mêmes pages, mêmes chiffres |
| 1.11 | 24 décembre 2026 | Fiche du joueur : le 1er de chaque mois sous les graphiques d'évolution des points et des pourcentages, comme sur la page principale ; les pages s'ouvrent de nouveau par double-clic (copie des données dans donnees.js) |
| 1.10 | 24 décembre 2026 | Fiche du joueur : le graphique montre ses % de jeux et de sets (par défaut) ou, avec la bascule, son rang ; case « Ligne de tendance » (courbe lissée) sur le graphique des points |
| 1.9 | 24 décembre 2026 | Fiche du joueur : évolution de son rang au % de jeux et au % de sets complets, dans un même graphique |
| 1.8 | 24 décembre 2026 | Fiche de chaque joueur (player.html?id=…) et noms cliquables dans les tableaux ; PlayerId des joueurs dans player.csv ; réglages dans config.json ; fichiers CSS et JS séparés |
| 1.7 | 23 décembre 2026 | Classement par points : date du Peak et du Lowest ; Évolution des points : axe des dates (1er de chaque mois) sous les sessions |
| 1.6 | 23 décembre 2026 | Toutes les sessions : force de chaque équipe au début de la session (en gris) et points gagnés ou perdus (en vert ou en rouge) |
| 1.5 | 19 décembre 2026 | Évolution des points : joueurs non choisis plus pâles (légende et courbes), infobulle limitée aux joueurs choisis ; infobulle « Not Ranked » dans les classements ; exemples de gains sans décimales (sans changer de numéro) |
| 1.4 | 19 décembre 2026 | Chiffres W-L-T à côté des pourcentages, résumé du haut sur trois lignes, version de l'application en bas de page |
| 1.3 | 19 décembre 2026 | 6e carte « Duos formés », date des résultats en haut de la page |
| 1.2 | 18 décembre 2026 | Filtre par joueur dans « Toutes les sessions » |
| 1.1 | 18 décembre 2026 | Classement par points en entiers, colonne Lowest, sans espace des milliers |
| 1.0 | 18 décembre 2026 | Première publication |
