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
dash.draw('graphJoueur', {
  mount(el) {
    const svg = d3.select(el).append('svg').attr('role', 'img');
    const tip = TN.el('div', 'tn-tip');
    tip.hidden = true;
    el.append(tip);
    return { svg, tip };
  },
  update(el, { svg, tip }) {
    const d = dash.data('fiche');
    TN.finChargement(el, d);
    if (d.status !== 'ok' || !d.data[0].trouve || !d.data[0].sessions.length) { svg.selectAll('*').remove(); svg.attr('height', 0); return; }
    const f = d.data[0];
    const pts = [{ i: 0, y: f.depart, m: null }, ...f.sessions.map((m, i) => ({ i: i + 1, y: m.apres, m }))];
    const W = Math.max(280, el.clientWidth);
    const H = Math.max(240, Math.min(360, Math.round(W * 0.42)));
    const bas = H - 30;
    const ymin = d3.min(pts, (p) => p.y), ymax = d3.max(pts, (p) => p.y);
    const marge = Math.max(10, (ymax - ymin) * 0.08);
    const y = d3.scaleLinear([ymin - marge, ymax + marge], [bas, 10]).nice();
    const testeur = svg.append('text').style('font-size', 'var(--cds-font-size-caption)');
    const largeurY = d3.max(y.ticks(5), (t) => { testeur.text(TN.pts(t)); return testeur.node().getComputedTextLength(); }) || 30;
    testeur.text('Session');
    const largeurTitre = testeur.node().getComputedTextLength() || 44;
    testeur.remove();
    const gauche = largeurY + 12, droite = largeurTitre + 22;
    const x = d3.scaleLinear([0, pts.length - 1], [gauche, W - droite]);
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('aria-label', `Points de ${f.nom} après chacune de ses ${f.sessions.length} sessions : de ${TN.pts(f.depart)} au départ à ${TN.pts(pts[pts.length - 1].y)} aujourd'hui.`);

    const couche = (nom) => svg.selectAll(`g.${nom}`).data([0]).join('g').attr('class', nom);
    couche('tn-grid').selectAll('line').data(y.ticks(5)).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
    couche('tn-axis tn-axis-y').attr('transform', `translate(${gauche},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(TN.pts).tickSizeOuter(0));
    const n = pts.length - 1;
    const nbTicks = Math.max(2, Math.min(n, Math.floor((W - gauche - droite) / 34)));
    couche('tn-axis tn-axis-x').attr('transform', `translate(0,${bas})`)
      .call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => Number.isInteger(v) ? (v === 0 ? 'Départ' : String(v)) : '').tickSizeOuter(0));
    couche('tn-xtitle').selectAll('text').data(['Session']).join('text').attr('class', 'tn-axis-title')
      .attr('x', W - droite + 14).attr('y', bas + 9).attr('dy', '0.71em').text((t) => t);
    couche('tn-depart').selectAll('line').data([f.depart]).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (v) => y(v)).attr('y2', (v) => y(v))
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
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
        TN.el('span', null, `${TN.pts(p.y)} points (${TN.signePts(p.m.variation)})`)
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

// ---- Graphique : son rang aux pourcentages après chaque session ----
dash.draw('graphRangs', {
  mount(el) {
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
    el.append(legende, msg, zone);
    return { legende, msg, zone, svg, tip };
  },
  update(el, { legende, msg, zone, svg, tip }) {
    const d = dash.data('fiche'), r = dash.data('rangs_pct'), j = dash.data('joueurs'), b = dash.data('bareme');
    const pret = [d, r, j, b].find((x) => x.status !== 'ok') || d;
    TN.finChargement(el, pret);
    const vider = (texte) => {
      svg.selectAll('*').remove(); svg.attr('height', 0); tip.hidden = true;
      legende.hidden = !!texte; msg.hidden = !texte; msg.textContent = texte || '';
    };
    if ([d, r, j, b].some((x) => x.status !== 'ok') || !d.data[0].trouve || !d.data[0].sessions.length) { vider(''); legende.hidden = true; return; }
    const f = d.data[0], seuil = b.data[0].seuil;
    const parNo = new Map(r.data.filter((x) => x.joueur === f.nom).map((x) => [x.no, x]));
    const pts = f.sessions.map((m, i) => ({ i: i + 1, m, r: parNo.get(m.no) })).filter((p) => p.r && p.r.classe);
    if (!pts.length) {
      vider(`Pas encore de rang : il apparaîtra après sa ${TN.ordinal(seuil)} session (${TN.pluriel(f.sessions.length, 'session jouée', 'sessions jouées')}).`);
      return;
    }
    vider('');
    const n = f.sessions.length, debut = pts[0].i;
    const aujourdhui = j.data.find((x) => x.joueur === f.nom);
    const nbClasses = j.data.filter((x) => x.classe).length;
    const W = Math.max(280, zone.clientWidth || el.clientWidth);
    const H = Math.max(240, Math.min(360, Math.round(W * 0.42)));
    const haut = 12, bas = H - 30;
    const pire = d3.max(pts, (p) => p.r.nb_classes);
    const y = d3.scaleLinear([1, Math.max(2, pire)], [haut, bas - 10]);
    const pas = Math.max(1, Math.ceil(18 / ((bas - 10 - haut) / Math.max(1, pire - 1))));
    const ticks = d3.range(1, Math.max(2, pire) + 1).filter((t) => (t - 1) % pas === 0);
    const testeur = svg.append('text').style('font-size', 'var(--cds-font-size-caption)');
    const largeurY = d3.max(ticks, (t) => { testeur.text(TN.ordinal(t)); return testeur.node().getComputedTextLength(); }) || 24;
    testeur.text('Session');
    const largeurTitre = testeur.node().getComputedTextLength() || 44;
    testeur.remove();
    const gauche = largeurY + 12, droite = largeurTitre + 22;
    const x = d3.scaleLinear(debut === n ? [debut - 1, debut + 1] : [debut, n], [gauche + 8, W - droite]);
    const dernier = pts[pts.length - 1].r;
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('aria-label', `Rang de ${f.nom} aux pourcentages après chacune de ses sessions depuis la ${TN.ordinal(debut)} : ${TN.ordinal(dernier.rang_jeux)} au % de jeux et ${TN.ordinal(dernier.rang_sets)} au % de sets après sa dernière session.`);

    const couche = (nom) => svg.selectAll(`g.${nom}`).data([0]).join('g').attr('class', nom);
    couche('tn-grid').selectAll('line').data(ticks).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
    couche('tn-axis tn-axis-y').attr('transform', `translate(${gauche},0)`)
      .call(d3.axisLeft(y).tickValues(ticks).tickFormat(TN.ordinal).tickSizeOuter(0));
    const nbTicks = Math.max(2, Math.min(n - debut + 1, Math.floor((W - gauche - droite) / 34)));
    couche('tn-axis tn-axis-x').attr('transform', `translate(0,${bas})`)
      .call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => (Number.isInteger(v) && v >= debut && v <= n ? String(v) : '')).tickSizeOuter(0));
    couche('tn-xtitle').selectAll('text').data(['Session']).join('text').attr('class', 'tn-axis-title')
      .attr('x', W - droite + 14).attr('y', bas + 9).attr('dy', '0.71em').text((t) => t);

    const series = [
      { cle: 'rang_jeux', couleur: dash.colors[0] },
      { cle: 'rang_sets', couleur: dash.colors[1] }
    ];
    couche('tn-lignes').selectAll('path').data(series).join('path')
      .attr('d', (s) => d3.line().x((p) => x(p.i)).y((p) => y(p.r[s.cle]))(pts))
      .style('fill', 'none').style('stroke', (s) => s.couleur).style('stroke-width', 2).style('stroke-linejoin', 'round');
    // Carrés pour les sets, plus grands que les ronds des jeux : quand les deux rangs sont égaux,
    // on voit un rond bleu dans un carré orange.
    const C = 6, CG = 7.5; // demi-côté du carré, normal et pointé
    const carres = couche('tn-carres').selectAll('rect').data(pts).join('rect')
      .attr('x', (p) => x(p.i) - C).attr('y', (p) => y(p.r.rang_sets) - C).attr('width', 2 * C).attr('height', 2 * C).attr('rx', 1.5)
      .style('fill', dash.colors[1]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);
    const ronds = couche('tn-ronds').selectAll('circle').data(pts).join('circle')
      .attr('cx', (p) => x(p.i)).attr('cy', (p) => y(p.r.rang_jeux)).attr('r', 4)
      .style('fill', dash.colors[0]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);

    const guide = couche('tn-guide-g').selectAll('line').data([0]).join('line').attr('class', 'tn-guide').attr('y1', haut).attr('y2', bas).style('opacity', 0);
    const capte = couche('tn-capte').selectAll('rect').data([0]).join('rect')
      .attr('x', gauche).attr('y', 0).attr('width', Math.max(0, W - droite - gauche)).attr('height', bas).style('fill', 'transparent');
    const montrer = (ev) => {
      const [px] = d3.pointer(ev, svg.node());
      const p = pts.reduce((a, q) => (Math.abs(x(q.i) - px) < Math.abs(x(a.i) - px) ? q : a));
      guide.attr('x1', x(p.i)).attr('x2', x(p.i)).style('opacity', 1);
      ronds.attr('r', (q) => (q === p ? 5.5 : 4));
      carres.attr('x', (q) => x(q.i) - (q === p ? CG : C)).attr('y', (q) => y(q.r.rang_sets) - (q === p ? CG : C))
        .attr('width', (q) => 2 * (q === p ? CG : C)).attr('height', (q) => 2 * (q === p ? CG : C));
      const lignes = [
        TN.el('strong', null, `Session ${p.i} · ${TN.dateCourte(p.m.date)}`),
        TN.el('span', null, `% de jeux : ${TN.ordinal(p.r.rang_jeux)} sur ${p.r.nb_classes} (${TN.pct(p.r.pct_jeux)})`),
        TN.el('span', null, `% de sets : ${TN.ordinal(p.r.rang_sets)} sur ${p.r.nb_classes} (${TN.pct(p.r.pct_sets_complets)})`)
      ];
      // Le classement bouge aussi quand les autres jouent : au dernier point, on donne le rang d'aujourd'hui s'il a changé.
      if (p === pts[pts.length - 1] && aujourdhui && aujourdhui.classe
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
      .on('pointerleave', () => {
        tip.hidden = true; guide.style('opacity', 0); ronds.attr('r', 4);
        carres.attr('x', (q) => x(q.i) - C).attr('y', (q) => y(q.r.rang_sets) - C).attr('width', 2 * C).attr('height', 2 * C);
      });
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
