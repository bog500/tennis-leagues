#!/usr/bin/env python3
"""Importe l'onglet « Match Entry » du classeur Google vers public_html/scores.csv et public_html/player.csv.

Usage :
  python3 scripts/sheet_to_scores.py              télécharge l'export indiqué dans public_html/config.json
  python3 scripts/sheet_to_scores.py export.csv   utilise un export déjà téléchargé (pour tester)
  python3 scripts/sheet_to_scores.py --donnees    recrée seulement public_html/donnees.js (après avoir modifié config.json)

- scores.csv : une ligne par session, sans les lignes vides : date, les quatre joueurs, jusqu'à 3 sets complets et un set partiel.
  Le classeur n'a de place que pour 2 sets complets (colonnes A à H ; les suivantes répètent l'équipe A) : un 3e set complet
  y est noté sur une autre ligne. Les lignes où exactement les mêmes équipes jouent l'une contre l'autre à la même date
  sont donc réunies en une seule session, dans l'ordre du classeur (scores retournés si les équipes A et B sont inversées).
  Si ça donnait plus de 3 sets complets ou plus d'un set partiel, les lignes restent des sessions séparées (avertissement).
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
COLONNES_SCORES = [
    'Date', 'Team A Player 1', 'Team A Player 2', 'Team B Player 1', 'Team B Player 2',
    'Full Set 1 Score', 'Full Set 2 Score', 'Full Set 3 Score', 'Partial Set Score',
]
SETS_COMPLETS_MAX = 3
COLONNES_JOUEURS = ['Name', 'PlayerId']
ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'  # sans 0, 1, i, l, o : faciles à confondre
LONGUEUR_ID = 6


def arreter(message):
    print(f"::error::{message} Rien n'est modifié.")
    sys.exit(1)


def cle(nom):
    """Clé de comparaison d'un nom : sans espaces en trop, sans tenir compte des majuscules."""
    return ' '.join(nom.split()).casefold()


def cle_date(date):
    """« 12/2/2026 » et « 12/02/2026 » sont la même date."""
    return tuple(int(x) for x in date.split('/'))


def retourner(score):
    """Le score vu de l'autre équipe : « 6-3 » devient « 3-6 » (un texte illisible reste tel quel)."""
    m = re.fullmatch(r'\s*(\d+)\s*-\s*(\d+)\s*', score)
    return f'{m.group(2)}-{m.group(1)}' if m else score


def regrouper(lignes_classeur):
    """Une ligne de scores.csv par session (voir plus haut) ; renvoie aussi les messages à afficher."""
    sessions = []
    messages = []
    for date, a1, a2, b1, b2, set1, set2, partiel in lignes_classeur:
        equipes = (frozenset(map(cle, (a1, a2))), frozenset(map(cle, (b1, b2))))
        double = all((a1, a2, b1, b2))
        # La session déjà commencée par ces deux équipes à cette date (la dernière s'il y en a plusieurs).
        meme = next((m for m in reversed(sessions)
                     if double and m['double'] and cle_date(m['date']) == cle_date(date) and set(m['equipes']) == set(equipes)), None)
        if meme is not None:
            complets = [x for x in (set1, set2) if x]
            if meme['equipes'][0] != equipes[0]:  # équipes A et B inversées : scores vus de l'équipe A de la session
                complets, partiel = [retourner(x) for x in complets], retourner(partiel)
            deja = [x for x in meme['complets'] if x]
            if len(deja) + len(complets) <= SETS_COMPLETS_MAX and not (meme['partiel'] and partiel):
                meme['complets'] = deja + complets
                meme['partiel'] = meme['partiel'] or partiel
                meme['lignes'] += 1
                continue
            messages.append(f"::warning::{date} {a1} / {a2} contre {b1} / {b2} : ligne laissée à part, car la réunir à la session "
                            f"déjà commencée par ces équipes donnerait plus de {SETS_COMPLETS_MAX} sets complets ou deux sets partiels.")
        # Nouvelle session : les sets gardent leurs colonnes (le 3e set complet reste vide).
        sessions.append({'date': date, 'joueurs': [a1, a2, b1, b2], 'equipes': equipes, 'double': double,
                         'complets': [set1, set2], 'partiel': partiel, 'lignes': 1})
    lignes = []
    for m in sessions:
        sets = (m['complets'] + [''] * SETS_COMPLETS_MAX)[:SETS_COMPLETS_MAX]
        lignes.append([m['date'], *m['joueurs'], *sets, m['partiel']])
        if m['lignes'] > 1:
            a1, a2, b1, b2 = m['joueurs']
            messages.append(f"Session réunie à partir de {m['lignes']} lignes du classeur : {m['date']} {a1} / {a2} contre {b1} / {b2}.")
    return lignes, messages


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

    lignes_classeur = len(scores)
    scores, messages = regrouper(scores)

    actuelles = 0
    if fichier_scores.exists():
        with fichier_scores.open(encoding='utf-8', newline='') as f:
            actuelles = sum(1 for _ in csv.DictReader(f))
    if len(scores) < max(1, actuelles // 2):
        arreter(f"L'export ne donne que {len(scores)} session(s) au lieu de {actuelles}.")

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

    ecrire_csv(fichier_scores, [COLONNES_SCORES] + scores)
    ecrire_csv(fichier_joueurs, [COLONNES_JOUEURS] + joueurs)
    ecrire_donnees_locales()

    for message in messages:
        print(message)
    print(f'{lignes_classeur} ligne(s) du classeur, {len(scores)} session(s) dans {fichier_scores.name}, '
          f'{len(joueurs)} joueur(s) dans {fichier_joueurs.name}.')
    if nouveaux:
        print('Nouveaux joueurs : ' + ', '.join(nouveaux))


if __name__ == '__main__':
    main()
