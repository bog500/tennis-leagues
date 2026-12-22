#!/usr/bin/env python3
"""Copie l'onglet « Match Entry » du classeur Google (exporté en CSV) vers public_html/scores.csv.

Usage : sheet_to_scores.py EXPORT.csv public_html/scores.csv public_html/index.html

- Garde seulement les colonnes A à H (les colonnes suivantes répètent l'équipe A).
- Retire les lignes vides.
- Met aussi à jour la copie de secours des scores dans index.html (utilisée quand la page est ouverte depuis le disque).
- Ne touche jamais au numéro ni à la date de version de l'application.
- S'arrête sans rien modifier si l'export ne ressemble pas à l'onglet attendu
  (classeur devenu privé, colonnes déplacées, dates illisibles ou données presque vides).
"""
import csv
import io
import re
import sys

ENTETE = [
    'Date', 'Team A Player 1', 'Team A Player 2', 'Team B Player 1', 'Team B Player 2',
    'Full Set 1 Score', 'Full Set 2 Score', 'Partial Set Score',
]


def arreter(message):
    print(f'::error::{message} Rien n\'est modifié.')
    sys.exit(1)


def main():
    export, destination, page = sys.argv[1:4]
    texte = open(export, encoding='utf-8-sig').read()
    lignes = list(csv.reader(io.StringIO(texte)))

    if not lignes or [c.strip() for c in lignes[0][:8]] != ENTETE:
        arreter("Entête inattendue : le classeur n'est peut-être plus visible par lien, ou ses colonnes ont changé.")

    scores = []
    for ligne in lignes[1:]:
        cellules = [c.strip() for c in (ligne + [''] * 8)[:8]]
        if any(cellules):
            scores.append(cellules)

    mauvaises = [s for s in scores if not re.fullmatch(r'\d{1,2}/\d{1,2}/\d{4}', s[0])]
    if mauvaises:
        arreter(f'Date absente ou illisible dans {len(mauvaises)} ligne(s), par exemple : {",".join(mauvaises[0])}.')

    actuelles = sum(1 for _ in open(destination, encoding='utf-8')) - 1
    if len(scores) < max(1, actuelles // 2):
        arreter(f"L'export ne contient que {len(scores)} ligne(s) au lieu de {actuelles}.")

    sortie = io.StringIO()
    csv.writer(sortie, lineterminator='\n').writerows([ENTETE] + scores)
    nouveau = sortie.getvalue()

    with open(destination, 'w', encoding='utf-8', newline='') as f:
        f.write(nouveau)

    html = open(page, encoding='utf-8').read()
    motif = re.compile(r'(<script type="text/csv" id="scores-secours">\n)(.*?)(\n</script>)', re.S)
    if not motif.search(html):
        arreter("Copie de secours introuvable dans index.html.")
    html = motif.sub(lambda m: m.group(1) + nouveau.strip() + m.group(3), html, count=1)
    with open(page, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)

    print(f'{len(scores)} ligne(s) de scores.')


if __name__ == '__main__':
    main()
