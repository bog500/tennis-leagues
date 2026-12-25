/* Fiche d'un joueur : player.html?id=PlayerId */

TN.idPage = new URLSearchParams(location.search).get('id') || '';

// Tout ce que la fiche affiche, calculé une fois à partir des autres calculs.
dash.calc('fiche', {
  inputs: ['sessions', 'points_historique', 'forces', 'points', 'joueurs', 'bareme', 'identifiants'],
  title: "Fiche d'un joueur",
  description: "Statistiques, sessions, partenaires et adversaires du joueur demandé dans l'adresse (?id=PlayerId).",
  fn: (sessions, historique, forces, points, joueurs, bareme, identifiants) => {
    const b = bareme[0];
    const ident = identifiants.find((x) => x.id === TN.idPage) || identifiants.find((x) => x.joueur === TN.idPage);
    if (!ident) return [{ trouve: false }];
    const nom = ident.joueur;
    const lire = (t) => { const m = String(t ?? '').match(/^(\d+)-(\d+)$/); return m ? [Number(m[1]), Number(m[2])] : null; };
    const parNo = new Map(forces.map((f) => [f.no, f]));
    const hist = new Map(historique.filter((h) => h.joueur === nom).map((h) => [h.no, h]));

    // Ses sessions, vues de son côté : ses scores d'abord.
    const mes = [];
    for (const s of sessions) {
      const cote = s.a1 === nom || s.a2 === nom ? 'a' : s.b1 === nom || s.b2 === nom ? 'b' : null;
      if (!cote) continue;
      const adv = cote === 'a' ? 'b' : 'a';
      const moi1 = s[cote + '1'] === nom;
      const voir = (t) => { const v = lire(t); return v ? (cote === 'a' ? v : [v[1], v[0]]) : null; };
      const sets = [voir(s.set1), voir(s.set2)];
      const p = voir(s.partiel);
      const h = hist.get(s.no) || {};
      const f = parNo.get(s.no) || {};
      mes.push({
        no: s.no, date: s.date, cote,
        partenaire: moi1 ? s[cote + '2'] : s[cote + '1'],
        partenaire_id: moi1 ? s[cote + '2_id'] : s[cote + '1_id'],
        adv1: s[adv + '1'], adv1_id: s[adv + '1_id'], adv2: s[adv + '2'], adv2_id: s[adv + '2_id'],
        adversaires: `${s[adv + '1']} / ${s[adv + '2']}`,
        set1: sets[0] ? sets[0].join('-') : '', set2: sets[1] ? sets[1].join('-') : '', partiel: p ? p.join('-') : '',
        sets: sets.filter(Boolean), p,
        sets_g: sets.filter((x) => x && x[0] > x[1]).length, sets_p: sets.filter((x) => x && x[0] < x[1]).length,
        partiel_res: p ? (p[0] > p[1] ? 1 : p[0] === p[1] ? 0.5 : 0) : null,
        jeux_g: sets.reduce((t, x) => t + (x ? x[0] : 0), 0) + (p ? p[0] : 0),
        jeux_p: sets.reduce((t, x) => t + (x ? x[1] : 0), 0) + (p ? p[1] : 0),
        force: f['force_' + cote], force_adv: f['force_' + adv],
        chance: h.chance_pct, variation: h.variation, avant: h.avant, apres: h.apres
      });
    }
    mes.forEach((m, i) => { m.rang_session = i + 1; });

    // Bilans par partenaire et par adversaire.
    const bilan = (cleFn) => {
      const t = new Map();
      for (const m of mes) {
        for (const [nomX, idX] of cleFn(m)) {
          const r = t.get(nomX) ?? { joueur: nomX, id: idX, sessions: 0, sets_g: 0, sets_p: 0, jeux_g: 0, jeux_p: 0, points: 0 };
          r.sessions++; r.sets_g += m.sets_g; r.sets_p += m.sets_p; r.jeux_g += m.jeux_g; r.jeux_p += m.jeux_p; r.points += m.variation ?? 0;
          t.set(nomX, r);
        }
      }
      return [...t.values()].map((r) => ({
        ...r,
        sets_txt: `${r.sets_g}W-${r.sets_p}L`,
        pct_sets: r.sets_g + r.sets_p ? Math.round(10000 * r.sets_g / (r.sets_g + r.sets_p)) / 100 : null,
        pct_jeux: r.jeux_g + r.jeux_p ? Math.round(10000 * r.jeux_g / (r.jeux_g + r.jeux_p)) / 100 : null,
        points: Math.round(r.points)
      })).sort((x, y) => (y.sessions - x.sessions) || (y.points - x.points));
    };
    const partenaires = bilan((m) => [[m.partenaire, m.partenaire_id]]);
    const adversaires = bilan((m) => [[m.adv1, m.adv1_id], [m.adv2, m.adv2_id]]);

    // Sets complets dans l'ordre, pour les séries et les surprises.
    const sets = [];
    for (const m of mes) for (const x of m.sets) sets.push({ m, x, gagne: x[0] > x[1] });
    let serieActuelle = 0, typeActuel = null, plusLongueV = 0, plusLongueD = 0, cour = 0, courType = null;
    for (const s of sets) {
      if (s.gagne === courType) cour++; else { courType = s.gagne; cour = 1; }
      if (courType) plusLongueV = Math.max(plusLongueV, cour); else plusLongueD = Math.max(plusLongueD, cour);
    }
    serieActuelle = cour; typeActuel = courType;
    const gagnes = sets.filter((s) => s.gagne);
    const surprise = gagnes.length ? gagnes.reduce((a, s) => (s.m.chance < a.m.chance ? s : a)) : null;
    const attendu = sets.reduce((t, s) => t + (s.m.chance ?? 50) / 100, 0);
    const serres = sets.filter((s) => Math.abs(s.x[0] - s.x[1]) <= 2);
    const avecVariation = mes.filter((m) => m.variation != null);
    const meilleure = avecVariation.length ? avecVariation.reduce((a, m) => (m.variation > a.variation ? m : a)) : null;
    const pire = avecVariation.length ? avecVariation.reduce((a, m) => (m.variation < a.variation ? m : a)) : null;
    const assez = partenaires.filter((p) => p.sessions >= b.seuil_duo && p.pct_sets != null);
    const meilleurPart = assez.length ? assez.reduce((a, p) => ((p.pct_sets - a.pct_sets) || (p.sets_g - a.sets_g) || (p.points - a.points)) > 0 ? p : a) : null;
    const beteNoire = adversaires.length ? adversaires.reduce((a, p) => (p.points < a.points ? p : a)) : null;
    const victime = adversaires.length ? adversaires.reduce((a, p) => (p.points > a.points ? p : a)) : null;
    const moyenne = (vals) => { const v = vals.filter((x) => x != null); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };

    const ptsRow = points.find((p) => p.joueur === nom) || null;
    const pctRow = joueurs.find((p) => p.joueur === nom) || null;
    return [{
      trouve: true, id: ident.id, nom, seuil: b.seuil, depart: b.depart,
      pts: ptsRow, pct: pctRow,
      classes_points: points.filter((p) => p.classe).length,
      classes_pct: joueurs.filter((p) => p.classe).length,
      sessions: mes, partenaires, adversaires,
      faits: {
        meilleure, pire, surprise, serieActuelle, typeActuel, plusLongueV, plusLongueD,
        bagels_g: sets.filter((s) => s.x[0] === 6 && s.x[1] === 0).length,
        bagels_p: sets.filter((s) => s.x[0] === 0 && s.x[1] === 6).length,
        serres_g: serres.filter((s) => s.gagne).length, serres_p: serres.filter((s) => !s.gagne).length,
        sets_total: sets.length, sets_gagnes: gagnes.length, attendu,
        hausse: mes.filter((m) => m.variation > 0).length, baisse: mes.filter((m) => m.variation < 0).length,
        partenaireFrequent: partenaires[0] || null, meilleurPart, beteNoire, victime,
        force_moy: moyenne(mes.map((m) => m.force)), force_adv_moy: moyenne(mes.map((m) => m.force_adv))
      }
    }];
  }
});

// ---- Petits outils d'affichage ----
TN.el = (tag, classe, texte) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
};
TN.equipeTexte = (n1, id1, n2, id2) => {
  const f = document.createDocumentFragment();
  f.append(TN.lienJoueur(n1, id1), document.createTextNode(' / '), TN.lienJoueur(n2, id2));
  return f;
};
TN.signeCell = (v, extra) => TN.cellule(TN.signePts(v), 'tn-num ' + (v > 0 ? 'tn-up' : v < 0 ? 'tn-down' : '') + (extra ? ' ' + extra : ''));
TN.scoreSession = (m) => [...m.sets.map((x) => x.join('-')), ...(m.p ? [`partiel ${m.p.join('-')}`] : [])].join(', ');
TN.ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
TN.pluriel = (n, mot, motPluriel) => `${n} ${n > 1 ? (motPluriel || mot + 's') : mot}`;
TN.joursDepuis = (date) => {
  const d = TN.lireDate(date);
  if (!d) return null;
  const jour = Date.UTC(Math.floor(d.cle / 10000), d.mois - 1, d.jour);
  const maintenant = new Date();
  const aujourdhui = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  return Math.round((aujourdhui - jour) / 864e5);
};

// ---- Liste des joueurs pour changer de fiche ----
dash.draw('choixJoueur', (sel) => {
  const d = dash.data('identifiants');
  const liste = d.status === 'ok' ? [...d.data].sort((a, b) => a.joueur.localeCompare(b.joueur, 'fr', { sensitivity: 'base' })) : [];
  sel.replaceChildren(new Option('Changer de joueur…', ''), ...liste.map((j) => new Option(j.joueur, j.id)));
  sel.value = liste.some((j) => j.id === TN.idPage) ? TN.idPage : '';
  sel.onchange = () => { if (sel.value) location.href = TN.urlJoueur(sel.value); };
});

// ---- En-tête, chiffres clés et faits marquants ----
dash.draw('fiche', (el) => {
  const d = dash.data('fiche');
  TN.finChargement(el, d);
  const sections = document.querySelectorAll('[data-si-trouve]');
  if (d.status !== 'ok') { el.replaceChildren(TN.el('p', 'tn-msg', d.status === 'error' ? 'Impossible de charger les scores.' : '—')); return; }
  const f = d.data[0];
  for (const s of sections) s.hidden = !f.trouve;
  if (!f.trouve) {
    const titre = document.getElementById('nom-joueur');
    if (titre) titre.textContent = 'Joueur introuvable';
    el.replaceChildren(TN.el('p', 'tn-msg', TN.idPage
      ? `Aucun joueur ne correspond à l'identifiant « ${TN.idPage} ». Choisissez un joueur dans la liste ou revenez au classement.`
      : "Aucun joueur n'est indiqué dans l'adresse. Choisissez un joueur dans la liste ou revenez au classement."));
    return;
  }
  const c = dash.data('config');
  document.title = `${f.nom} – ${c.status === 'ok' ? c.data.league.title : ''}`;
  const titre = document.getElementById('nom-joueur');
  if (titre) titre.textContent = f.nom;

  const frag = document.createDocumentFragment();

  // Statut au classement.
  const statut = TN.el('p', 'tn-statut');
  if (f.pts && f.pts.classe) {
    statut.append(TN.el('b', null, TN.ordinal(f.pts.rang)), ` sur ${f.classes_points} au classement par points`);
    if (f.pct && f.pct.rang) statut.append(' · ', TN.el('b', null, TN.ordinal(f.pct.rang)), ` aux pourcentages`);
  } else {
    const n = f.pts ? f.pts.sessions : 0;
    statut.append('Pas encore classé : ', TN.el('b', null, `${n} session${n > 1 ? 's' : ''}`), ` sur les ${f.seuil} requises pour avoir un rang.`);
  }
  frag.append(statut);

  // Chiffres clés.
  const derniere = f.sessions[f.sessions.length - 1];
  const premiere = f.sessions[0];
  const jours = derniere ? TN.joursDepuis(derniere.date) : null;
  const p = f.pct || {};
  const cartes = [
    ['Points', f.pts ? TN.pts(f.pts.points) : '—', derniere ? `${TN.signePts(derniere.variation)} à la dernière session` : '', derniere && derniere.variation > 0 ? 'tn-up' : derniere && derniere.variation < 0 ? 'tn-down' : ''],
    ['Peak', f.pts ? TN.pts(f.pts.sommet) : '—', f.pts ? (f.pts.sommet_date ? `le ${TN.dateCourte(f.pts.sommet_date)}` : 'au départ') : ''],
    ['Lowest', f.pts ? TN.pts(f.pts.plus_bas) : '—', f.pts ? (f.pts.plus_bas_date ? `le ${TN.dateCourte(f.pts.plus_bas_date)}` : 'au départ') : ''],
    ['Sessions', String(f.sessions.length), premiere ? (premiere.date === derniere.date ? `le ${TN.dateCourte(premiere.date)}` : `du ${TN.dateCourte(premiere.date)} au ${TN.dateCourte(derniere.date)}`) : ''],
    ['Full-Set Win %', TN.pct(p.pct_sets_complets), p.sets_joues != null ? `${p.sets_gagnes}W-${p.sets_joues - p.sets_gagnes}L` : ''],
    ['Overall Games Win%', TN.pct(p.pct_jeux), p.jeux_joues != null ? `${p.jeux_gagnes}W-${p.jeux_joues - p.jeux_gagnes}L` : ''],
    ['Partial-Set Win %', TN.pct(p.pct_sets_partiels), p.partiels_joues ? `${p.partiels_v}W-${p.partiels_d}L` + (p.partiels_n ? `-${p.partiels_n}T` : '') : 'aucun set partiel'],
    ['Dernière session', derniere ? TN.dateCourte(derniere.date) : '—', jours == null ? '' : jours === 0 ? "aujourd'hui" : jours === 1 ? 'hier' : `il y a ${jours} jours`]
  ];
  const grille = TN.el('div', 'tn-kpis tn-kpis-fiche');
  for (const [label, valeur, detail, classe] of cartes) {
    const carte = TN.el('div', 'tn-card');
    carte.append(TN.el('p', 'tn-kpi-label', label), TN.el('p', 'tn-kpi-value', valeur));
    if (detail) carte.append(TN.el('p', 'tn-kpi-detail ' + (classe || ''), detail));
    grille.append(carte);
  }
  frag.append(grille);

  // Faits marquants.
  const fa = f.faits;
  const faits = [];
  const ligneSession = (m) => {
    const s = TN.el('span');
    s.append(`le ${TN.dateCourte(m.date)} avec `, TN.lienJoueur(m.partenaire, m.partenaire_id), ' contre ', TN.equipeTexte(m.adv1, m.adv1_id, m.adv2, m.adv2_id), ` (${TN.scoreSession(m)})`);
    return s;
  };
  if (fa.meilleure) faits.push(['Meilleure session', `${TN.signePts(fa.meilleure.variation)} points`, ligneSession(fa.meilleure), 'tn-up']);
  if (fa.pire && fa.pire.variation < 0) faits.push(['Pire session', `${TN.signePts(fa.pire.variation)} points`, ligneSession(fa.pire), 'tn-down']);
  if (fa.surprise && fa.surprise.m.chance < 50) {
    const sp = TN.el('span');
    sp.append(`Set gagné ${fa.surprise.x.join('-')} le ${TN.dateCourte(fa.surprise.m.date)} avec `, TN.lienJoueur(fa.surprise.m.partenaire, fa.surprise.m.partenaire_id), ` alors que leur équipe n'avait que ${TN.nombre(fa.surprise.m.chance, 0)} % de chances.`);
    faits.push(['Plus belle surprise', `${TN.nombre(fa.surprise.m.chance, 0)} % de chances`, sp]);
  }
  if (fa.sets_total) {
    const series = [];
    if (fa.plusLongueV) series.push(`${TN.pluriel(fa.plusLongueV, 'set gagné', 'sets gagnés')} de suite`);
    if (fa.plusLongueD) series.push(`${TN.pluriel(fa.plusLongueD, 'set perdu', 'sets perdus')} de suite`);
    faits.push(['Série en cours', `${TN.pluriel(fa.serieActuelle, fa.typeActuel ? 'set gagné' : 'set perdu', fa.typeActuel ? 'sets gagnés' : 'sets perdus')} de suite`,
      `Plus longues séries : ${series.join(' et ')}.`, fa.typeActuel ? 'tn-up' : 'tn-down']);
    const ecart = fa.sets_gagnes - fa.attendu;
    faits.push(['Par rapport aux attentes', `${ecart >= 0 ? '+' : '−'}${TN.nombre(Math.abs(ecart), 1)} set${Math.abs(ecart) >= 2 ? 's' : ''}`,
      `${TN.pluriel(fa.sets_gagnes, 'set complet gagné', 'sets complets gagnés')}, alors que la force des équipes en annonçait ${TN.nombre(fa.attendu, 1)}.`, ecart >= 0 ? 'tn-up' : 'tn-down']);
    faits.push(['Sets serrés', `${fa.serres_g}W-${fa.serres_p}L`, "Sets complets gagnés ou perdus par 2 jeux d'écart ou moins (7-6, 7-5, 6-4…)."]);
    faits.push(['Blanchissages', `${fa.bagels_g} gagné${fa.bagels_g > 1 ? 's' : ''} · ${fa.bagels_p} subi${fa.bagels_p > 1 ? 's' : ''}`, 'Sets complets gagnés 6-0 ou perdus 0-6.']);
  }
  faits.push(['Sessions en hausse', `${fa.hausse} en hausse · ${fa.baisse} en baisse`, 'Sessions où ses points ont monté ou baissé.']);
  if (fa.partenaireFrequent) {
    const sp = TN.el('span');
    sp.append(TN.lienJoueur(fa.partenaireFrequent.joueur, fa.partenaireFrequent.id), ` : ${fa.partenaireFrequent.sessions} session${fa.partenaireFrequent.sessions > 1 ? 's' : ''} ensemble.`);
    faits.push(['Partenaire le plus fréquent', fa.partenaireFrequent.joueur, sp]);
  }
  if (fa.meilleurPart) {
    const sp = TN.el('span');
    sp.append(TN.lienJoueur(fa.meilleurPart.joueur, fa.meilleurPart.id), ` : ${fa.meilleurPart.sets_txt} en sets, ${TN.signePts(fa.meilleurPart.points)} points ensemble.`);
    faits.push(['Meilleur partenaire', TN.pct(fa.meilleurPart.pct_sets), sp]);
  }
  if (fa.beteNoire && fa.beteNoire.points < 0) {
    const sp = TN.el('span');
    sp.append(TN.lienJoueur(fa.beteNoire.joueur, fa.beteNoire.id), ` : ${TN.signePts(fa.beteNoire.points)} points en ${fa.beteNoire.sessions} session${fa.beteNoire.sessions > 1 ? 's' : ''} contre lui.`);
    faits.push(['Bête noire', fa.beteNoire.joueur, sp, 'tn-down']);
  }
  if (fa.victime && fa.victime.points > 0) {
    const sp = TN.el('span');
    sp.append(TN.lienJoueur(fa.victime.joueur, fa.victime.id), ` : ${TN.signePts(fa.victime.points)} points en ${fa.victime.sessions} session${fa.victime.sessions > 1 ? 's' : ''} contre lui.`);
    faits.push(['Victime favorite', fa.victime.joueur, sp, 'tn-up']);
  }
  if (fa.force_moy != null) faits.push(['Force moyenne', `${TN.pts(fa.force_moy)} contre ${TN.pts(fa.force_adv_moy)}`, 'Force moyenne de ses équipes, puis de leurs adversaires, au début des sessions.']);

  const titreFaits = TN.el('h2', 'tn-section-title', 'Faits marquants');
  const grilleFaits = TN.el('div', 'tn-faits');
  for (const [label, valeur, detail, classe] of faits) {
    const carte = TN.el('div', 'tn-card tn-fait');
    carte.append(TN.el('p', 'tn-kpi-label', label), TN.el('p', 'tn-fait-valeur ' + (classe || ''), valeur));
    const det = TN.el('p', 'tn-fait-detail');
    if (detail instanceof Node) det.append(detail); else det.textContent = detail;
    carte.append(det);
    grilleFaits.append(carte);
  }
  frag.append(titreFaits, grilleFaits);
  el.replaceChildren(frag);
});

// ---- Graphique : ses points après chaque session ----
// Ligne de tendance (case à cocher) : courbe lissée par régression locale (LOESS).
// À chaque endroit, on ajuste une petite droite sur les sessions voisines, les plus proches comptant le plus
// (poids tricube) : la courbe suit les montées et les descentes de la saison sans les hauts et bas de chaque session.
// Elle donne aussi la direction du moment (pente locale, en points par session).
TN.TENDANCE_MIN = 3;          // sessions minimum pour tracer une tendance
TN.TENDANCE_VOISINS = 0.4;    // part des points utilisée autour de chaque endroit (au moins 5 points)
TN.tendance = (pts) => {
  const q = Math.min(pts.length, Math.max(5, Math.round(pts.length * TN.TENDANCE_VOISINS)));
  const local = (x0) => {
    const h = pts.map((p) => Math.abs(p.i - x0)).sort((a, b) => a - b)[q - 1] * 1.0001 || 1;
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of pts) {
      const u = Math.abs(p.i - x0) / h;
      if (u >= 1) continue;
      const w = (1 - u ** 3) ** 3;
      sw += w; sx += w * p.i; sy += w * p.y; sxx += w * p.i * p.i; sxy += w * p.i * p.y;
    }
    const mx = sx / sw, my = sy / sw, vx = sxx / sw - mx * mx;
    const pente = vx > 1e-9 ? (sxy / sw - mx * my) / vx : 0;
    return { y: my + pente * (x0 - mx), pente };
  };
  const n = pts[pts.length - 1].i;
  return {
    a: (i) => local(i).y,
    pente: (i) => local(i).pente,
    // Valeur lissée à chaque session (et au départ), reliée ensuite par une courbe douce sans dépassement.
    courbe: d3.range(0, n + 1).map((i) => ({ i, y: local(i).y }))
  };
};

// Axe des dates sous l'axe des sessions : le 1er de chaque mois, placé entre ses sessions selon les jours écoulés
// (comme sur la page principale), avec un trait pointillé dans le graphique. posMin : début de l'axe des sessions.
TN.axeMois = (couche, x, haut, bas, sessions, posMin) => {
  const mois = TN.premiersDuMois(sessions.map((m, k) => ({ no: k + 1, j: TN.jourDe(m.date) })).filter((v) => v.j != null))
    .map((m) => ({ ...m, pos: Math.max(posMin, m.pos) }));
  let dernierTexte = -Infinity;
  for (const m of mois) { m.montrer = x(m.pos) - dernierTexte >= 56; if (m.montrer) dernierTexte = x(m.pos); } // pas d'étiquettes qui se chevauchent
  const axeDates = couche('tn-axis tn-axis-dates').attr('transform', `translate(0,${bas + 28})`);
  axeDates.selectAll('line').data(mois).join('line')
    .attr('x1', (m) => x(m.pos)).attr('x2', (m) => x(m.pos)).attr('y1', 0).attr('y2', 5);
  axeDates.selectAll('text').data(mois.filter((m) => m.montrer)).join('text')
    .attr('x', (m) => x(m.pos)).attr('y', 18).attr('text-anchor', 'middle').text((m) => m.texte);
  couche('tn-mois').selectAll('line').data(mois).join('line')
    .attr('x1', (m) => x(m.pos)).attr('x2', (m) => x(m.pos)).attr('y1', haut).attr('y2', bas)
    .style('stroke', 'var(--cds-chart-grid)').style('stroke-dasharray', '2 3');
};

dash.draw('graphJoueur', {
  mount(el) {
    const section = el.closest('section');
    const caseTendance = section.querySelector('#tendance-points');
    const detail = section.querySelector('#tendance-detail');
    caseTendance.addEventListener('change', () => dash.draw('graphJoueur'));
    const svg = d3.select(el).append('svg').attr('role', 'img');
    const tip = TN.el('div', 'tn-tip');
    tip.hidden = true;
    el.append(tip);
    return { svg, tip, caseTendance, detail };
  },
  update(el, { svg, tip, caseTendance, detail }) {
    const d = dash.data('fiche');
    TN.finChargement(el, d);
    if (d.status !== 'ok' || !d.data[0].trouve || !d.data[0].sessions.length) { svg.selectAll('*').remove(); svg.attr('height', 0); return; }
    const f = d.data[0];
    const pts = [{ i: 0, y: f.depart, m: null }, ...f.sessions.map((m, i) => ({ i: i + 1, y: m.apres, m }))];
    const possible = f.sessions.length >= TN.TENDANCE_MIN;
    caseTendance.disabled = !possible;
    if (!possible) caseTendance.checked = false;
    const tendance = caseTendance.checked ? TN.tendance(pts) : null;
    if (!possible) detail.textContent = `(à partir de ${TN.TENDANCE_MIN} sessions)`;
    else if (tendance) {
      const p = Math.round(tendance.pente(pts.length - 1));
      detail.textContent = Math.abs(p) <= 1
        ? '(courbe lissée ; en ce moment : stable)'
        : `(courbe lissée ; en ce moment : en ${p > 0 ? 'hausse' : 'baisse'}, environ ${TN.signePts(p)} ${Math.abs(p) > 1 ? 'points' : 'point'} par session)`;
    } else detail.textContent = '';
    const W = Math.max(280, el.clientWidth);
    const H = Math.max(268, Math.min(388, Math.round(W * 0.42) + 28));
    const bas = H - 58; // bas du tracé : dessous, l'axe des sessions puis celui des dates
    const ys = pts.map((p) => p.y).concat(tendance ? tendance.courbe.map((c) => c.y) : []);
    const ymin = d3.min(ys), ymax = d3.max(ys);
    const marge = Math.max(10, (ymax - ymin) * 0.08);
    const y = d3.scaleLinear([ymin - marge, ymax + marge], [bas, 10]).nice();
    const testeur = svg.append('text').style('font-size', 'var(--cds-font-size-caption)');
    const largeurY = d3.max(y.ticks(5), (t) => { testeur.text(TN.pts(t)); return testeur.node().getComputedTextLength(); }) || 30;
    testeur.text('Session');
    const largeurTitre = testeur.node().getComputedTextLength() || 44;
    testeur.remove();
    const gauche = largeurY + 12, droite = largeurTitre + 22;
    const n = pts.length - 1;
    const x = d3.scaleLinear([0, n], [gauche, W - droite]);
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('aria-label', `Points de ${f.nom} après chacune de ses ${f.sessions.length} sessions : de ${TN.pts(f.depart)} au départ à ${TN.pts(pts[pts.length - 1].y)} aujourd'hui.`);

    // Calque retrouvé par toutes ses classes (« tn-axis tn-axis-y » → g.tn-axis.tn-axis-y) pour être réutilisé à chaque dessin.
    const couche = (nom) => svg.selectAll(`g.${nom.split(' ').join('.')}`).data([0]).join('g').attr('class', nom);
    couche('tn-grid').selectAll('line').data(y.ticks(5)).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
    couche('tn-axis tn-axis-y').attr('transform', `translate(${gauche},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(TN.pts).tickSizeOuter(0));
    const nbTicks = Math.max(2, Math.min(n, Math.floor((W - gauche - droite) / 34)));
    couche('tn-axis tn-axis-x').attr('transform', `translate(0,${bas})`)
      .call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => Number.isInteger(v) ? (v === 0 ? 'Départ' : String(v)) : '').tickSizeOuter(0));
    couche('tn-xtitle').selectAll('text').data(['Session']).join('text').attr('class', 'tn-axis-title')
      .attr('x', W - droite + 14).attr('y', bas + 9).attr('dy', '0.71em').text((t) => t);
    TN.axeMois(couche, x, 10, bas, f.sessions, 0);
    couche('tn-depart').selectAll('line').data([f.depart]).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (v) => y(v)).attr('y2', (v) => y(v))
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    couche('tn-tendance').selectAll('path').data(tendance ? [tendance.courbe] : []).join('path')
      .attr('d', d3.line().curve(d3.curveMonotoneX).x((c) => x(c.i)).y((c) => y(c.y)))
      .style('fill', 'none').style('stroke', 'var(--color-fg-muted)').style('stroke-width', 2)
      .style('stroke-dasharray', '7 5').style('stroke-linecap', 'round').style('stroke-linejoin', 'round');
    couche('tn-ligne').selectAll('path').data([pts]).join('path')
      .attr('d', d3.line().x((p) => x(p.i)).y((p) => y(p.y)))
      .style('fill', 'none').style('stroke', dash.colors[0]).style('stroke-width', 2).style('stroke-linejoin', 'round');
    const points = couche('tn-points').selectAll('circle').data(pts.slice(1)).join('circle')
      .attr('cx', (p) => x(p.i)).attr('cy', (p) => y(p.y)).attr('r', 4.5)
      .style('fill', (p) => p.m.variation > 0 ? 'var(--color-ok)' : p.m.variation < 0 ? 'var(--color-bad)' : 'var(--cds-chart-muted)')
      .style('stroke', 'var(--color-panel)').style('stroke-width', 2);

    const guide = couche('tn-guide-g').selectAll('line').data([0]).join('line').attr('class', 'tn-guide').attr('y1', 10).attr('y2', bas).style('opacity', 0);
    const capte = couche('tn-capte').selectAll('rect').data([0]).join('rect')
      .attr('x', gauche).attr('y', 0).attr('width', Math.max(0, W - droite - gauche)).attr('height', bas).style('fill', 'transparent');
    const montrer = (ev) => {
      const [px] = d3.pointer(ev, svg.node());
      const i = Math.max(1, Math.min(n, Math.round(x.invert(px))));
      const p = pts[i];
      guide.attr('x1', x(i)).attr('x2', x(i)).style('opacity', 1);
      points.attr('r', (q) => (q.i === i ? 6.5 : 4.5));
      tip.replaceChildren(
        TN.el('strong', null, `Session ${i} · ${TN.dateCourte(p.m.date)}`),
        TN.el('span', null, `Avec ${p.m.partenaire} contre ${p.m.adversaires}`),
        TN.el('span', null, TN.scoreSession(p.m)),
        TN.el('span', null, `${TN.pts(p.y)} points (${TN.signePts(p.m.variation)})`),
        ...(tendance ? [TN.el('span', null, `Tendance : ${TN.pts(Math.round(tendance.a(i)))} points`)] : [])
      );
      tip.hidden = false;
      const [zx, zy] = d3.pointer(ev, el);
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = `${zx + 12 + tw > el.clientWidth ? Math.max(0, zx - tw - 12) : zx + 12}px`;
      tip.style.top = `${Math.max(0, Math.min(zy - th / 2, H - th))}px`;
    };
    capte.on('pointerenter', montrer).on('pointermove', montrer)
      .on('pointerleave', () => { tip.hidden = true; guide.style('opacity', 0); points.attr('r', 4.5); });
  }
});

// ---- Graphique : ses pourcentages (ou son rang) après chaque session ----
// Bascule « % / Rang » : % par défaut. Les % existent dès sa 1re session ; le rang, après son nombre minimum de sessions.
dash.draw('graphRangs', {
  mount(el) {
    const etat = { mode: 'pct' };
    const note = el.closest('section').querySelector('.tn-note');
    const seg = TN.el('div', 'tn-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Valeur affichée dans le graphique');
    const boutons = [['pct', 'Valeur en %'], ['rang', 'Rang']].map(([mode, texte]) => {
      const b = TN.el('button', 'tn-seg-btn', texte);
      b.type = 'button';
      b.dataset.mode = mode;
      b.setAttribute('aria-pressed', String(mode === etat.mode));
      b.addEventListener('click', () => {
        if (etat.mode === mode) return;
        etat.mode = mode;
        for (const x of boutons) x.setAttribute('aria-pressed', String(x === b));
        dash.draw('graphRangs');
      });
      seg.append(b);
      return b;
    });
    const legende = TN.el('div', 'tn-legend tn-legend-fixe');
    for (const [classe, texte] of [['tn-sw-jeux', '% de jeux (Overall Games Win%)'], ['tn-sw-sets', '% de sets (Full-Set Win %)']]) {
      const item = TN.el('span', 'tn-lg');
      item.append(TN.el('span', 'tn-sw-forme ' + classe), texte);
      legende.append(item);
    }
    const msg = TN.el('p', 'tn-msg');
    msg.hidden = true;
    const zone = TN.el('div', 'tn-zone-rangs');
    const svg = d3.select(zone).append('svg').attr('role', 'img');
    const tip = TN.el('div', 'tn-tip');
    tip.hidden = true;
    zone.append(tip);
    el.append(seg, legende, msg, zone);
    return { etat, note, seg, legende, msg, zone, svg, tip };
  },
  update(el, { etat, note, seg, legende, msg, zone, svg, tip }) {
    const d = dash.data('fiche'), r = dash.data('rangs_pct'), j = dash.data('joueurs'), b = dash.data('bareme');
    const pret = [d, r, j, b].find((x) => x.status !== 'ok') || d;
    TN.finChargement(el, pret);
    const enRang = etat.mode === 'rang';
    const seuil = b.status === 'ok' ? b.data[0].seuil : null;
    note.textContent = enRang
      ? `Son rang après chacune de ses sessions, parmi les joueurs classés à ce moment (au moins ${seuil ?? '…'} sessions) : au % de jeux gagnés et au % de sets complets gagnés. 1er en haut. Pointez le graphique pour voir une session.`
      : "Son % de jeux gagnés et son % de sets complets gagnés depuis le début de la ligue, après chacune de ses sessions. Au-dessus de 50 %, il en gagne plus qu'il n'en perd. Pointez le graphique pour voir une session.";
    const vider = (texte) => {
      svg.selectAll('*').remove(); svg.attr('height', 0); tip.hidden = true;
      legende.hidden = !!texte; msg.hidden = !texte; msg.textContent = texte || '';
    };
    if ([d, r, j, b].some((x) => x.status !== 'ok') || !d.data[0].trouve || !d.data[0].sessions.length) {
      vider(''); legende.hidden = true; seg.hidden = true; return;
    }
    seg.hidden = false;
    const f = d.data[0];
    const parNo = new Map(r.data.filter((x) => x.joueur === f.nom).map((x) => [x.no, x]));
    const n = f.sessions.length;
    const tous = f.sessions.map((m, i) => ({ i: i + 1, m, r: parNo.get(m.no) })).filter((p) => p.r);
    // En %, toutes ses sessions ; en rang, seulement celles où il était classé.
    const pts = enRang ? tous.filter((p) => p.r.classe) : tous;
    if (!pts.length) {
      vider(`Pas encore de rang : il apparaîtra après sa ${TN.ordinal(seuil)} session (${TN.pluriel(n, 'session jouée', 'sessions jouées')}). Choisissez « Valeur en % » pour voir ses pourcentages.`);
      return;
    }
    vider('');
    const series = [
      { cle: enRang ? 'rang_jeux' : 'pct_jeux', couleur: dash.colors[0] },
      { cle: enRang ? 'rang_sets' : 'pct_sets_complets', couleur: dash.colors[1] }
    ];
    const val = (p, s) => p.r[s.cle];
    const aujourdhui = j.data.find((x) => x.joueur === f.nom);
    const nbClasses = j.data.filter((x) => x.classe).length;

    const W = Math.max(280, zone.clientWidth || el.clientWidth);
    const H = Math.max(268, Math.min(388, Math.round(W * 0.42) + 28));
    const haut = 12, bas = H - 58; // bas du tracé : dessous, l'axe des sessions puis celui des dates
    let y, ticks, fmt;
    if (enRang) {
      const pire = Math.max(2, d3.max(pts, (p) => p.r.nb_classes));
      y = d3.scaleLinear([1, pire], [haut, bas - 10]);
      const pas = Math.max(1, Math.ceil(18 / ((bas - 10 - haut) / (pire - 1))));
      ticks = d3.range(1, pire + 1).filter((t) => (t - 1) % pas === 0);
      fmt = TN.ordinal;
    } else {
      // Échelle ajustée aux valeurs, en dizaines, en gardant toujours la ligne des 50 %.
      const valeurs = pts.flatMap((p) => series.map((s) => val(p, s))).filter((v) => v != null);
      const mini = Math.max(0, Math.min(50, d3.min(valeurs)) - 2), maxi = Math.min(100, Math.max(50, d3.max(valeurs)) + 2);
      const pas = Math.ceil(maxi / 10) - Math.floor(mini / 10) > 6 ? 20 : 10;
      const bas10 = Math.max(0, Math.floor(mini / pas) * pas), haut10 = Math.min(100, Math.ceil(maxi / pas) * pas);
      y = d3.scaleLinear([bas10, haut10], [bas - 6, haut]);
      ticks = d3.range(bas10, haut10 + 1, pas);
      fmt = (v) => `${v} %`;
    }
    const testeur = svg.append('text').style('font-size', 'var(--cds-font-size-caption)');
    const largeurY = d3.max(ticks, (t) => { testeur.text(fmt(t)); return testeur.node().getComputedTextLength(); }) || 24;
    testeur.text('Session');
    const largeurTitre = testeur.node().getComputedTextLength() || 44;
    testeur.remove();
    const gauche = largeurY + 12, droite = largeurTitre + 22;
    // Même axe des sessions dans les deux vues (1 à n) : basculer ne déplace pas les points.
    const x = d3.scaleLinear(n === 1 ? [0, 2] : [1, n], [gauche + 8, W - droite]);
    const dernier = pts[pts.length - 1].r;
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('aria-label', enRang
        ? `Rang de ${f.nom} aux pourcentages après chacune de ses sessions : ${TN.ordinal(dernier.rang_jeux)} au % de jeux et ${TN.ordinal(dernier.rang_sets)} au % de sets après sa dernière session.`
        : `% de jeux et % de sets complets gagnés par ${f.nom} après chacune de ses sessions : ${TN.pct(dernier.pct_jeux)} de jeux et ${TN.pct(dernier.pct_sets_complets)} de sets après sa dernière session.`);

    // Calque retrouvé par toutes ses classes (« tn-axis tn-axis-y » → g.tn-axis.tn-axis-y) pour être réutilisé à chaque dessin.
    const couche = (nom) => svg.selectAll(`g.${nom.split(' ').join('.')}`).data([0]).join('g').attr('class', nom);
    couche('tn-grid').selectAll('line').data(ticks).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
    couche('tn-axis tn-axis-y').attr('transform', `translate(${gauche},0)`)
      .call(d3.axisLeft(y).tickValues(ticks).tickFormat(fmt).tickSizeOuter(0));
    const nbTicks = Math.max(2, Math.min(n, Math.floor((W - gauche - droite) / 34)));
    couche('tn-axis tn-axis-x').attr('transform', `translate(0,${bas})`)
      .call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => (Number.isInteger(v) && v >= 1 && v <= n ? String(v) : '')).tickSizeOuter(0));
    couche('tn-xtitle').selectAll('text').data(['Session']).join('text').attr('class', 'tn-axis-title')
      .attr('x', W - droite + 14).attr('y', bas + 9).attr('dy', '0.71em').text((t) => t);
    // Pas de « Départ » ici : un mois commencé avant sa 1re session est placé au début de l'axe.
    TN.axeMois(couche, x, haut, bas, f.sessions, n === 1 ? 0 : 1);
    // Repère des 50 % (en %) ; zone « pas encore classé » (en rang).
    couche('tn-repere').selectAll('line').data(enRang ? [] : [50]).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (v) => y(v)).attr('y2', (v) => y(v))
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    const debut = pts[0].i;
    const zoneNC = enRang && debut > 1 && x(debut) - x(1) >= 70 ? [0] : [];
    couche('tn-non-classe').selectAll('text').data(zoneNC).join('text').attr('class', 'tn-ref-label')
      .attr('x', (x(1) + x(debut)) / 2 - 4).attr('y', (haut + bas) / 2).attr('text-anchor', 'middle').text('Pas encore classé');

    couche('tn-lignes').selectAll('path').data(series).join('path')
      .attr('d', (s) => d3.line().defined((p) => val(p, s) != null).x((p) => x(p.i)).y((p) => y(val(p, s)))(pts))
      .style('fill', 'none').style('stroke', (s) => s.couleur).style('stroke-width', 2).style('stroke-linejoin', 'round');
    // Carrés pour les sets, plus grands que les ronds des jeux : quand les deux valeurs se rejoignent,
    // on voit un rond bleu dans un carré orange.
    // Marqueurs plus petits quand les sessions sont serrées (téléphone, longue saison).
    const serre = n > 1 && (x(n) - x(1)) / (n - 1) < 18;
    const C = serre ? 4.5 : 6, CG = C + 1.5; // demi-côté du carré, normal et pointé
    const R = serre ? 3 : 4, RG = R + 1.5;   // rayon du rond, normal et pointé
    const avecSets = pts.filter((p) => val(p, series[1]) != null);
    const avecJeux = pts.filter((p) => val(p, series[0]) != null);
    const carres = couche('tn-carres').selectAll('rect').data(avecSets).join('rect')
      .attr('x', (p) => x(p.i) - C).attr('y', (p) => y(val(p, series[1])) - C).attr('width', 2 * C).attr('height', 2 * C).attr('rx', 1.5)
      .style('fill', dash.colors[1]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);
    const ronds = couche('tn-ronds').selectAll('circle').data(avecJeux).join('circle')
      .attr('cx', (p) => x(p.i)).attr('cy', (p) => y(val(p, series[0]))).attr('r', R)
      .style('fill', dash.colors[0]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);

    const guide = couche('tn-guide-g').selectAll('line').data([0]).join('line').attr('class', 'tn-guide').attr('y1', haut).attr('y2', bas).style('opacity', 0);
    const capte = couche('tn-capte').selectAll('rect').data([0]).join('rect')
      .attr('x', gauche).attr('y', 0).attr('width', Math.max(0, W - droite - gauche)).attr('height', bas).style('fill', 'transparent');
    const marquer = (p) => {
      ronds.attr('r', (q) => (q === p ? RG : R));
      carres.attr('x', (q) => x(q.i) - (q === p ? CG : C)).attr('y', (q) => y(val(q, series[1])) - (q === p ? CG : C))
        .attr('width', (q) => 2 * (q === p ? CG : C)).attr('height', (q) => 2 * (q === p ? CG : C));
    };
    const rang = (rg, nb) => (rg ? `${TN.ordinal(rg)} sur ${nb}` : 'pas encore classé');
    const montrer = (ev) => {
      const [px] = d3.pointer(ev, svg.node());
      const p = pts.reduce((a, q) => (Math.abs(x(q.i) - px) < Math.abs(x(a.i) - px) ? q : a));
      guide.attr('x1', x(p.i)).attr('x2', x(p.i)).style('opacity', 1);
      marquer(p);
      const lignes = [TN.el('strong', null, `Session ${p.i} · ${TN.dateCourte(p.m.date)}`)];
      for (const [nom, pct, rg] of [['jeux', p.r.pct_jeux, p.r.rang_jeux], ['sets', p.r.pct_sets_complets, p.r.rang_sets]]) {
        const valeurPct = pct == null ? 'aucun set complet' : TN.pct(pct);
        lignes.push(TN.el('span', null, enRang
          ? `% de ${nom} : ${rang(rg, p.r.nb_classes)} (${valeurPct})`
          : `% de ${nom} : ${valeurPct} · ${rang(rg, p.r.nb_classes)}`));
      }
      // Le rang bouge aussi quand les autres jouent : au dernier point, on donne le rang d'aujourd'hui s'il a changé.
      if (enRang && p === pts[pts.length - 1] && aujourdhui && aujourdhui.classe
          && (aujourdhui.rang !== p.r.rang_jeux || aujourdhui.rang_sets !== p.r.rang_sets || nbClasses !== p.r.nb_classes)) {
        lignes.push(TN.el('span', null, `Aujourd'hui : ${TN.ordinal(aujourdhui.rang)} aux jeux, ${TN.ordinal(aujourdhui.rang_sets)} aux sets, sur ${nbClasses}`));
      }
      tip.replaceChildren(...lignes);
      tip.hidden = false;
      const [zx, zy] = d3.pointer(ev, zone);
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = `${zx + 12 + tw > zone.clientWidth ? Math.max(0, zx - tw - 12) : zx + 12}px`;
      tip.style.top = `${Math.max(0, Math.min(zy - th / 2, H - th))}px`;
    };
    capte.on('pointerenter', montrer).on('pointermove', montrer)
      .on('pointerleave', () => { tip.hidden = true; guide.style('opacity', 0); marquer(null); });
  }
});

// ---- Tableaux : partenaires, adversaires, sessions ----
const tableauBilan = (nom, cle) => dash.draw(nom, (tb) => {
  const d = dash.data('fiche');
  TN.finChargement(tb, d);
  if (d.status !== 'ok' || !d.data[0].trouve) { tb.replaceChildren(); return; }
  tb.replaceChildren(...TN.trier(nom, d.data[0][cle]).map((r) => {
    const tr = document.createElement('tr');
    tr.append(
      TN.celluleJoueur(r.joueur, r.id), TN.cellule(r.sessions, 'tn-num'), TN.cellule(r.sets_txt, 'tn-num'),
      TN.cellule(TN.pct(r.pct_sets), 'tn-num'), TN.cellule(TN.pct(r.pct_jeux), 'tn-num'), TN.signeCell(r.points)
    );
    return tr;
  }));
});
tableauBilan('fichePartenaires', 'partenaires');
tableauBilan('ficheAdversaires', 'adversaires');

dash.draw('ficheSessions', (tb) => {
  const d = dash.data('fiche');
  TN.finChargement(tb, d);
  if (d.status !== 'ok' || !d.data[0].trouve) { tb.replaceChildren(); return; }
  tb.replaceChildren(...TN.trier('ficheSessions', d.data[0].sessions).map((m) => {
    const tr = document.createElement('tr');
    const tdPart = TN.celluleJoueur(m.partenaire, m.partenaire_id);
    const tdAdv = document.createElement('td');
    tdAdv.append(TN.equipeTexte(m.adv1, m.adv1_id, m.adv2, m.adv2_id));
    const tdForce = TN.cellule(`${TN.pts(m.force)} `, 'tn-num');
    tdForce.append(TN.el('span', 'tn-force', `vs ${TN.pts(m.force_adv)}`));
    const set = (t) => {
      const v = t ? t.split('-').map(Number) : null;
      return TN.cellule(t || '—', 'tn-num' + (v ? (v[0] > v[1] ? ' tn-set-g' : v[0] < v[1] ? ' tn-set-p' : '') : ''));
    };
    tr.append(
      TN.cellule(m.rang_session, 'tn-num'), TN.cellule(TN.dateCourte(m.date)), tdPart, tdAdv,
      set(m.set1), set(m.set2), set(m.partiel), tdForce,
      TN.cellule(m.chance == null ? '—' : `${TN.nombre(m.chance, 0)} %`, 'tn-num'),
      TN.signeCell(m.variation), TN.cellule(TN.pts(m.apres), 'tn-num')
    );
    return tr;
  }));
});
