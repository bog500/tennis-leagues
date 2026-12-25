#!/usr/bin/env python3
"""Importe l'onglet « Match Entry » du classeur Google vers public_html/scores.csv et public_html/player.csv.

Usage :
  python3 scripts/sheet_to_scores.py              télécharge l'export indiqué dans public_html/config.json
  python3 scripts/sheet_to_scores.py export.csv   utilise un export déjà téléchargé (pour tester)
  python3 scripts/sheet_to_scores.py --donnees    recrée seulement public_html/donnees.js (après avoir modifié config.json)

- scores.csv : les colonnes A à H du classeur (les colonnes suivantes répètent l'équipe A), sans les lignes vides.
- player.csv : le nom de chaque joueur et son identifiant (PlayerId), un code court tiré au hasard.
  Le classeur n'a pas d'identifiants : on les retrouve par le nom (sans tenir compte des majuscules
  ni des espaces en trop). Un nom déjà connu garde son code ; un nouveau nom reçoit un nouveau code,
  ajouté à la fin du fichier, qui ne changera plus. Plusieurs noms peuvent avoir le même code
  (autre orthographe du même joueur) : il suffit d'ajouter la ligne à la main.
- donnees.js : copie de config.json, scores.csv et player.csv, recréée à chaque import. Les pages l'utilisent
  quand on les ouvre directement depuis le disque (double-clic), où le navigateur ne leur laisse pas lire ces fichiers.
- Ne touche ni aux pages ni à la version de l'application.
- S'arrête sans rien modifier si l'export ne ressemble pas à l'onglet attendu
  (classeur devenu privé, colonnes déplacées, dates illisibles ou données presque vides)
  ou si player.csv donne deux codes au même nom.
"""
import csv
import io
import json
import re
import secrets
import sys
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SITE = RACINE / 'public_html'
CONFIG = SITE / 'config.json'

COLONNES_CLASSEUR = [
    'Date', 'Team A Player 1', 'Team A Player 2', 'Team B Player 1', 'Team B Player 2',
    'Full Set 1 Score', 'Full Set 2 Score', 'Partial Set Score',
]
COLONNES_JOUEURS = ['Name', 'PlayerId']
ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'  # sans 0, 1, i, l, o : faciles à confondre
LONGUEUR_ID = 6


def arreter(message):
    print(f"::error::{message} Rien n'est modifié.")
    sys.exit(1)


def cle(nom):
    """Clé de comparaison d'un nom : sans espaces en trop, sans tenir compte des majuscules."""
    return ' '.join(nom.split()).casefold()


def lire_export(argv, config):
    if len(argv) > 1:
        return Path(argv[1]).read_text(encoding='utf-8-sig')
    url = config['data']['googleSheetCsvExport']
    with urllib.request.urlopen(url, timeout=60) as reponse:
        return reponse.read().decode('utf-8-sig')


def ecrire_csv(chemin, lignes):
    sortie = io.StringIO()
    csv.writer(sortie, lineterminator='\n').writerows(lignes)
    chemin.write_text(sortie.getvalue(), encoding='utf-8')


def ecrire_donnees_locales():
    """Recrée public_html/donnees.js : copie de config.json, scores.csv et player.csv pour ouvrir les pages sans serveur."""
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    lire = lambda nom: (SITE / nom).read_text(encoding='utf-8') if (SITE / nom).exists() else ''
    donnees = {
        'config': config,
        'scores': lire(config['data']['scoresFile']),
        'players': lire(config['data'].get('playersFile', 'player.csv')) or 'Name,PlayerId\n',
    }
    (SITE / 'donnees.js').write_text(
        "// Copie de config.json, scores.csv et player.csv, pour ouvrir les pages directement depuis le disque (double-clic) :\n"
        "// le navigateur ne leur laisse pas lire ces fichiers. Recréée à chaque import des scores, ou avec\n"
        "// python3 scripts/sheet_to_scores.py --donnees. Ne pas la modifier à la main.\n"
        "window.TN_DONNEES = " + json.dumps(donnees, ensure_ascii=False, indent=2) + ";\n",
        encoding='utf-8')


def main():
    if sys.argv[1:] == ['--donnees']:
        ecrire_donnees_locales()
        print('donnees.js recréé.')
        return
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    fichier_scores = SITE / config['data']['scoresFile']
    fichier_joueurs = SITE / config['data'].get('playersFile', 'player.csv')

    lignes = list(csv.reader(io.StringIO(lire_export(sys.argv, config))))
    if not lignes or [c.strip() for c in lignes[0][:8]] != COLONNES_CLASSEUR:
        arreter("Entête inattendue : le classeur n'est peut-être plus visible par lien, ou ses colonnes ont changé.")

    scores = []
    for ligne in lignes[1:]:
        cellules = [c.strip() for c in (ligne + [''] * 8)[:8]]
        if any(cellules):
            scores.append(cellules)

    mauvaises = [s for s in scores if not re.fullmatch(r'\d{1,2}/\d{1,2}/\d{4}', s[0])]
    if mauvaises:
        arreter(f'Date absente ou illisible dans {len(mauvaises)} ligne(s), par exemple : {",".join(mauvaises[0])}.')

    actuelles = 0
    if fichier_scores.exists():
        with fichier_scores.open(encoding='utf-8', newline='') as f:
            actuelles = sum(1 for _ in csv.DictReader(f))
    if len(scores) < max(1, actuelles // 2):
        arreter(f"L'export ne contient que {len(scores)} ligne(s) au lieu de {actuelles}.")

    # Identifiants déjà attribués (player.csv), retrouvés par le nom.
    joueurs = []
    ids = {}
    if fichier_joueurs.exists():
        with fichier_joueurs.open(encoding='utf-8-sig', newline='') as f:
            for ligne in csv.DictReader(f):
                nom, ident = (ligne.get('Name') or '').strip(), (ligne.get('PlayerId') or '').strip()
                if not nom or not ident:
                    continue
                k = cle(nom)
                if k in ids and ids[k] != ident:
                    arreter(f'player.csv donne deux PlayerId au nom « {nom} » ({ids[k]} et {ident}).')
                if k not in ids:
                    ids[k] = ident
                    joueurs.append([nom, ident])

    pris = set(ids.values())
    nouveaux = []
    for s in scores:
        for nom in s[1:5]:
            if not nom or cle(nom) in ids:
                continue
            code = ''.join(secrets.choice(ALPHABET) for _ in range(LONGUEUR_ID))
            while code in pris:
                code = ''.join(secrets.choice(ALPHABET) for _ in range(LONGUEUR_ID))
            ids[cle(nom)] = code
            pris.add(code)
            joueurs.append([nom, code])
            nouveaux.append(f'{nom} → {code}')

    ecrire_csv(fichier_scores, [COLONNES_CLASSEUR] + scores)
    ecrire_csv(fichier_joueurs, [COLONNES_JOUEURS] + joueurs)
    ecrire_donnees_locales()

    print(f'{len(scores)} ligne(s) de scores, {len(joueurs)} joueur(s) dans {fichier_joueurs.name}.')
    if nouveaux:
        print('Nouveaux joueurs : ' + ', '.join(nouveaux))


if __name__ == '__main__':
    main()
