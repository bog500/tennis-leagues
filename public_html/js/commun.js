/* Outils partagés par les pages : formats, cellules de tableaux, tri, liens vers les fiches des joueurs. */

window.TN = {
  nombre: (v, dec) => Number(v).toLocaleString('fr-CA', dec == null ? {} : { minimumFractionDigits: dec, maximumFractionDigits: dec }),
  pct: (v) => v == null ? '—' : `${TN.nombre(v, 2)} %`,
  // Points : entiers, sans espace des milliers.
  pts: (v) => v == null ? '—' : String(Math.round(v)).replace('-', '−'),
  moisLongs: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  dateLongue(s) {
    const d = TN.lireDate(s);
    return d ? `${d.jour === 1 ? '1er' : d.jour} ${TN.moisLongs[d.mois - 1]} ${Math.floor(d.cle / 10000)}` : String(s ?? '');
  },
  mois: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  // Les dates de la feuille sont au format MM/JJ/AAAA.
  lireDate(s) {
    const m = String(s ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? { mois: Number(m[1]), jour: Number(m[2]), cle: Number(m[3]) * 10000 + Number(m[1]) * 100 + Number(m[2]) } : null;
  },
  dateCourte(s) {
    const d = TN.lireDate(s);
    return d ? `${d.jour === 1 ? '1er' : d.jour} ${TN.mois[d.mois - 1]}` : String(s ?? '');
  },
  finChargement(el, d) {
    if (d.status === 'loading') return;
    el.classList.remove('dash-skeleton');
    const wrap = el.closest('.dash-skeleton');
    if (wrap) wrap.classList.remove('dash-skeleton');
  },
  ligneEtat(tbody, d, nbCols) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = nbCols;
    td.className = 'tn-msg';
    td.textContent = d.status === 'error' ? 'Impossible de charger les scores.' : '—';
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  },
  cellule(texte, classe) {
    const td = document.createElement('td');
    td.textContent = texte == null ? '' : String(texte);
    if (classe) td.className = classe;
    return td;
  }
};

dash.draw('val', (el) => {
  const d = dash.data(el.dataset.source);
  const ligne = d.status === 'ok' && Array.isArray(d.data) ? d.data[Number(el.dataset.row ?? 0)] : null;
  const v = ligne ? ligne[el.dataset.field] : null;
  const dec = el.dataset.decimales == null ? null : Number(el.dataset.decimales);
  if (el.dataset.format === 'joueur' && v) el.replaceChildren(TN.lienJoueur(String(v)));
  else el.textContent = v == null || v === '' ? '—' : (typeof v === 'number' ? (el.dataset.format === 'points' ? TN.pts(v) : TN.nombre(v, dec)) : (el.dataset.format === 'date' ? TN.dateLongue(v) : String(v)));
  TN.finChargement(el, d);
});

// Tri des tableaux : un état par tableau, choisi en cliquant un en-tête.
TN.tri = {};
TN.valeurTri = (r, champ) => {
  if (champ === 'date') { const d = TN.lireDate(r.date); return d ? d.cle : r.date; }
  return r[champ];
};
TN.trier = (nom, lignes) => {
  const t = TN.tri[nom];
  if (!t) return lignes;
  return [...lignes].sort((a, b) => {
    const x = TN.valeurTri(a, t.champ), y = TN.valeurTri(b, t.champ);
    const videX = x == null || x === '', videY = y == null || y === '';
    if (videX || videY) return videX === videY ? 0 : videX ? 1 : -1;
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true, sensitivity: 'base' });
    return t.sens === 'asc' ? c : -c;
  });
};

// Un % avec, en petit, les chiffres qui le donnent (W gagnés, L perdus, T égalités).
TN.pctDetail = (pctValeur, v, d, n) => {
  const td = document.createElement('td');
  td.className = 'tn-num';
  const p = document.createElement('span');
  p.textContent = TN.pct(pctValeur);
  td.appendChild(p);
  if (pctValeur != null) {
    const det = document.createElement('span');
    det.className = 'tn-detail';
    det.textContent = `${v}W-${d}L` + (n ? `-${n}T` : '');
    td.appendChild(det);
  }
  return td;
};
// Rang : un tiret avec l'infobulle « Not Ranked » pour les joueurs non classés.
TN.rang = (rang) => {
  if (rang != null) return TN.cellule(rang, 'tn-num');
  const td = document.createElement('td');
  td.className = 'tn-num';
  const nr = document.createElement('span');
  nr.className = 'tn-nr';
  nr.textContent = '–';
  nr.dataset.tip = 'Not Ranked';
  nr.tabIndex = 0;
  nr.setAttribute('aria-label', 'Not Ranked');
  td.appendChild(nr);
  return td;
};
// Un pointage avec, en petit, la date où il a été atteint (« départ » : points du début).
TN.ptsDate = (valeur, date) => {
  const td = document.createElement('td');
  td.className = 'tn-num';
  const p = document.createElement('span');
  p.textContent = TN.pts(valeur);
  td.appendChild(p);
  const d = document.createElement('span');
  d.className = 'tn-quand';
  d.textContent = date ? TN.dateCourte(date) : 'départ';
  td.appendChild(d);
  return td;
};
TN.signePts = (v) => { if (v == null) return '—'; const n = Math.round(v); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`; };
TN.signe = (v) => v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${TN.nombre(Math.abs(v), 2)}`;

// Une équipe, avec le joueur choisi en gras.
TN.equipe = (r, cote, forces) => {
  const td = document.createElement('td');
  const noms = [r[cote + '1'], r[cote + '2']].filter(Boolean);
  noms.forEach((n, i) => {
    if (i) td.appendChild(document.createTextNode(' / '));
    const lien = TN.lienJoueur(n, r[cote + (i + 1) + '_id']);
    if (n === TN.filtreJoueur) lien.classList.add('tn-choisi');
    td.appendChild(lien);
  });
  const f = forces && forces.get(r.no);
  if (f && f['force_' + cote] != null) {
    const g = document.createElement('span');
    g.className = 'tn-force';
    g.textContent = TN.pts(f['force_' + cote]);
    g.dataset.source = 'forces';
    g.dataset.field = 'force_' + cote;
    g.dataset.where = `no=${r.no}`;
    g.setAttribute('aria-label', `force ${TN.pts(f['force_' + cote])} points`);
    td.appendChild(g);
    const v = f['gain_' + cote];
    if (v != null) {
      const e = document.createElement('span');
      e.className = 'tn-gain ' + (v > 0 ? 'tn-up' : v < 0 ? 'tn-down' : '');
      e.textContent = TN.signePts(v);
      e.dataset.source = 'forces';
      e.dataset.field = 'gain_' + cote;
      e.dataset.where = `no=${r.no}`;
      e.setAttribute('aria-label', `${v > 0 ? 'gagné' : v < 0 ? 'perdu' : 'variation'} ${Math.abs(v)} points`);
      td.appendChild(e);
    }
  }
  return td;
};

// En-têtes cliquables : trier le tableau (un clic de plus inverse l'ordre).
for (const bouton of document.querySelectorAll('.tn-table th .tn-tri')) {
  bouton.addEventListener('click', () => {
    const th = bouton.closest('th');
    const table = th && th.closest('table');
    const corps = table && table.querySelector('tbody[data-draw]');
    if (!corps) return;
    const nom = corps.dataset.draw, champ = th.dataset.field;
    const actuel = TN.tri[nom];
    const sens = actuel && actuel.champ === champ ? (actuel.sens === 'asc' ? 'desc' : 'asc') : (th.dataset.tri === 'asc' ? 'asc' : 'desc');
    TN.tri[nom] = { champ, sens };
    for (const autre of table.querySelectorAll('thead th')) autre.setAttribute('aria-sort', autre === th ? (sens === 'asc' ? 'ascending' : 'descending') : 'none');
    dash.draw(nom);
  });
}

// Fiches des joueurs : liens player.html?id=… à partir du nom ou du PlayerId.
TN.idDe = (nom) => {
  const d = dash.data('identifiants');
  const r = d.status === 'ok' ? d.data.find((x) => x.joueur === nom) : null;
  return r ? r.id : null;
};
TN.urlJoueur = (id) => `player.html?id=${encodeURIComponent(id)}`;
TN.lienJoueur = (nom, id) => {
  const ident = id || TN.idDe(nom);
  if (!ident) { const s = document.createElement('span'); s.textContent = nom; return s; }
  const a = document.createElement('a');
  a.className = 'tn-joueur';
  a.href = TN.urlJoueur(ident);
  a.textContent = nom;
  return a;
};
// Une cellule de tableau avec le nom du joueur cliquable.
TN.celluleJoueur = (nom, id) => {
  const td = document.createElement('td');
  td.appendChild(TN.lienJoueur(nom, id));
  return td;
};
// Un duo « A & B » : deux noms cliquables.
TN.celluleDuo = (duo) => {
  const td = document.createElement('td');
  duo.split(' & ').forEach((n, i) => {
    if (i) td.appendChild(document.createTextNode(' & '));
    td.appendChild(TN.lienJoueur(n));
  });
  return td;
};

// Date ISO (AAAA-MM-JJ) de config.json en toutes lettres.
TN.dateIso = (iso) => {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${TN.moisLongs[Number(m[2]) - 1]} ${m[1]}` : String(iso ?? '');
};

// Bas de page : version de l'application, lue dans config.json.
dash.draw('version', (el) => {
  const c = dash.data('config');
  el.textContent = c.status === 'ok' ? `Version de l'application ${c.data.app.version} - ${TN.dateIso(c.data.app.date)}` : '';
});

// Jour d'une date de session (MM/JJ/AAAA), en nombre de jours : sert à placer les dates sur un axe de sessions.
TN.jourDe = (date) => { const dt = TN.lireDate(date); return dt ? Date.UTC(Math.floor(dt.cle / 10000), dt.mois - 1, dt.jour) / 864e5 : null; };

// Le 1er de chaque mois sur un axe de sessions, placé entre deux sessions selon les jours écoulés.
// jours : [{ no, j }] dans l'ordre (no = position sur l'axe, j = TN.jourDe de sa date). Rend [{ pos, texte }].
TN.premiersDuMois = (jours) => {
  const mois = [];
  if (!jours.length) return mois;
  const debut = new Date(jours[0].j * 864e5), fin = new Date(jours[jours.length - 1].j * 864e5);
  for (let m = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth(), 1)); m <= fin; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    const jm = m.getTime() / 864e5;
    const avant = jours.filter((v) => v.j <= jm).pop();
    const apres = jours.find((v) => v.j > jm);
    let pos = null;
    if (avant && avant.j === jm) pos = jours.filter((v) => v.j === jm)[0].no;
    else if (avant && apres) pos = avant.no + (jm - avant.j) / (apres.j - avant.j) * (apres.no - avant.no);
    else if (!avant && apres) pos = apres.no - 1 + Math.max(0, 1 - (apres.j - jm));
    if (pos != null) mois.push({ pos, texte: `1er ${TN.mois[m.getUTCMonth()]}` });
  }
  return mois;
};
