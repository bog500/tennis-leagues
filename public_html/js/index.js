/* Page principale : classements, graphiques, duos et sessions. */

dash.draw('lignesJoueurs', (tb) => {
  const d = dash.data('joueurs');
  TN.finChargement(tb, d);
  if (d.status !== 'ok') { TN.ligneEtat(tb, d, 7); return; }
  tb.replaceChildren(...TN.trier('lignesJoueurs', d.data).map((r) => {
    const tr = document.createElement('tr');
    if (!r.classe) tr.className = 'tn-muted';
    tr.append(
      TN.rang(r.rang), TN.celluleJoueur(r.joueur),
      TN.pctDetail(r.pct_jeux, r.jeux_gagnes, r.jeux_joues - r.jeux_gagnes, 0), TN.pctDetail(r.pct_sets_complets, r.sets_gagnes, r.sets_joues - r.sets_gagnes, 0), TN.pctDetail(r.pct_sets_partiels, r.partiels_v, r.partiels_d, r.partiels_n),
      TN.cellule(TN.nombre(r.sessions), 'tn-num'), TN.cellule(TN.nombre(r.jeux_joues), 'tn-num')
    );
    return tr;
  }));
});

dash.draw('lignesPoints', (tb) => {
  const d = dash.data('points');
  TN.finChargement(tb, d);
  if (d.status !== 'ok') { TN.ligneEtat(tb, d, 7); return; }
  tb.replaceChildren(...TN.trier('lignesPoints', d.data).map((r) => {
    const tr = document.createElement('tr');
    if (!r.classe) tr.className = 'tn-muted';
    tr.append(
      TN.rang(r.rang), TN.celluleJoueur(r.joueur),
      TN.cellule(TN.pts(r.points), 'tn-num'),
      TN.cellule(TN.signePts(r.derniere_variation), 'tn-num ' + (r.derniere_variation > 0 ? 'tn-up' : r.derniere_variation < 0 ? 'tn-down' : '')),
      TN.ptsDate(r.sommet, r.sommet_date),
      TN.ptsDate(r.plus_bas, r.plus_bas_date),
      TN.cellule(TN.nombre(r.sessions), 'tn-num')
    );
    return tr;
  }));
});

dash.draw('graphPoints', {
  mount(el) {
    const legende = document.createElement('div');
    legende.className = 'tn-legend';
    legende.setAttribute('role', 'group');
    legende.setAttribute('aria-label', 'Joueurs : pointez ou appuyez pour mettre en évidence');
    const msg = document.createElement('p');
    msg.className = 'tn-msg';
    msg.hidden = true;
    const zone = document.createElement('div');
    zone.style.position = 'relative';
    const svg = d3.select(zone).append('svg').attr('role', 'img');
    const tip = document.createElement('div');
    tip.className = 'tn-tip';
    tip.hidden = true;
    zone.appendChild(tip);
    el.append(legende, msg, zone);
    return { legende, msg, zone, svg, tip, choisis: new Set(), survol: null, premier: true };
  },
  update(el, etat) {
    const { legende, msg, zone, svg, tip } = etat;
    const dh = dash.data('points_historique');
    const dp = dash.data('points');
    const db = dash.data('bareme');
    TN.finChargement(el, dh.status === 'loading' || dp.status === 'loading' ? { status: 'loading' } : dh);
    if (dh.status !== 'ok' || dp.status !== 'ok' || db.status !== 'ok' || !dh.data.length) {
      svg.selectAll('*').remove();
      svg.attr('height', 0);
      legende.replaceChildren();
      msg.hidden = false;
      msg.textContent = [dh, dp, db].some((x) => x.status === 'error') ? 'Impossible de charger les scores.' : '—';
      return;
    }
    msg.hidden = true;
    const depart = db.data[0].depart;
    const histo = dh.data;
    const joueurs = dp.data; // déjà triés : classés d'abord, puis par points
    const nbSessions = d3.max(histo, (h) => h.no);
    const sessionsInfo = d3.group(histo, (h) => h.no);
    const parJoueur = d3.group(histo, (h) => h.joueur);

    // Une série par joueur : départ avant sa première session, puis ses points après chaque session.
    const couleurs = new Map();
    let ic = 0;
    for (const j of joueurs) couleurs.set(j.joueur, j.classe ? dash.colors[ic++ % dash.colors.length] : 'var(--cds-chart-muted)');
    const series = joueurs.map((j) => {
      const h = histo.filter((x) => x.joueur === j.joueur);
      const pts = [{ x: h[0].no - 1, y: depart }, ...h.map((x) => ({ x: x.no, y: x.apres }))];
      pts.push({ x: nbSessions, y: h[h.length - 1].apres });
      return { joueur: j.joueur, classe: j.classe, points: j.points, pts };
    });

    // Légende : un bouton par joueur.
    const boutons = d3.select(legende).selectAll('button').data(series, (s) => s.joueur).join((enter) => {
      const b = enter.append('button').attr('type', 'button').attr('aria-pressed', 'false');
      b.append('span').attr('class', 'tn-sw');
      b.append('span').attr('class', 'tn-lg-nom');
      b.append('span').attr('class', 'tn-lg-pts');
      return b;
    });
    boutons.order();
    boutons.select('.tn-sw').style('background', (s) => couleurs.get(s.joueur));
    boutons.select('.tn-lg-nom').text((s) => s.joueur);
    boutons.select('.tn-lg-pts').text((s) => TN.pts(s.points));
    boutons.attr('aria-pressed', (s) => etat.choisis.has(s.joueur) ? 'true' : 'false');

    // Dimensions.
    const W = Math.max(280, zone.clientWidth || el.clientWidth);
    const H = Math.max(290, Math.min(450, Math.round(W * 0.55) + 30));
    const bas = H - 58; // bas du tracé : dessous, l'axe des sessions puis celui des dates
    const ymin = d3.min(series, (s) => d3.min(s.pts, (p) => p.y));
    const ymax = d3.max(series, (s) => d3.max(s.pts, (p) => p.y));
    const marge = Math.max(10, (ymax - ymin) * 0.05);
    const y = d3.scaleLinear([ymin - marge, ymax + marge], [bas, 8]).nice();
    const fmtY = (v) => TN.pts(v);
    const testeur = svg.append('text').attr('class', 'tn-axis').style('font-size', 'var(--cds-font-size-caption)');
    const largeurY = d3.max(y.ticks(6), (t) => { testeur.text(fmtY(t)); return testeur.node().getComputedTextLength(); }) || 36;
    testeur.remove();
    const titreX = svg.selectAll('g.tn-xtitle').data([0]).join('g').attr('class', 'tn-xtitle').selectAll('text').data(['Session']).join('text').attr('class', 'tn-axis-title').text((t) => t);
    const largeurTitre = titreX.node().getComputedTextLength() || 44;
    const gauche = largeurY + 12, droite = largeurTitre + 22;
    const x = d3.scaleLinear([0, nbSessions], [gauche, W - droite]);
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
    const tete = series.filter((s) => s.classe).slice(0, 3).map((s) => `${s.joueur} ${TN.pts(s.points)}`).join(', ');
    svg.attr('aria-label', `Évolution des points de ${series.length} joueurs sur ${nbSessions} sessions. En tête : ${tete}.`);

    const couche = (nom, extra) => svg.selectAll(`g.${nom}`).data([0]).join('g').attr('class', extra ? `${nom} ${extra}` : nom);
    const grille = couche('tn-grid');
    grille.selectAll('line').data(y.ticks(6)).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
    const axeY = couche('tn-axis-y', 'tn-axis').attr('transform', `translate(${gauche},0)`);
    axeY.call(d3.axisLeft(y).ticks(6).tickFormat(fmtY).tickSizeOuter(0));
    const nbTicks = Math.max(2, Math.min(nbSessions, Math.floor((W - gauche) / 40)));
    const axeX = couche('tn-axis-x', 'tn-axis').attr('transform', `translate(0,${bas})`);
    axeX.call(d3.axisBottom(x).ticks(nbTicks).tickFormat((v) => Number.isInteger(v) ? (v === 0 ? 'Départ' : String(v)) : '').tickSizeOuter(0));
    titreX.attr('x', W - droite + 14).attr('y', bas + 9).attr('dy', '0.71em').attr('text-anchor', 'start');

    // Axe des dates : le 1er de chaque mois, placé entre les sessions selon les jours écoulés.
    const jour = (no) => { const r = sessionsInfo.get(no); const dt = r && TN.lireDate(r[0].date); return dt ? Date.UTC(Math.floor(dt.cle / 10000), dt.mois - 1, dt.jour) / 864e5 : null; };
    const jours = d3.range(1, nbSessions + 1).map((no) => ({ no, j: jour(no) })).filter((v) => v.j != null);
    const mois = [];
    if (jours.length) {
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
    }
    const axeDates = couche('tn-axis-dates', 'tn-axis').attr('transform', `translate(0,${bas + 28})`);
    axeDates.selectAll('line').data(mois).join('line')
      .attr('x1', (m) => x(m.pos)).attr('x2', (m) => x(m.pos)).attr('y1', 0).attr('y2', 5);
    axeDates.selectAll('text').data(mois).join('text')
      .attr('x', (m) => x(m.pos)).attr('y', 18).attr('text-anchor', 'middle').text((m) => m.texte);
    couche('tn-mois').selectAll('line').data(mois).join('line')
      .attr('x1', (m) => x(m.pos)).attr('x2', (m) => x(m.pos)).attr('y1', 8).attr('y2', bas)
      .style('stroke', 'var(--cds-chart-grid)').style('stroke-dasharray', '2 3');
    couche('tn-depart').selectAll('line').data([depart]).join('line')
      .attr('x1', gauche).attr('x2', W - droite).attr('y1', (v) => y(v)).attr('y2', (v) => y(v))
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');

    const ligne = d3.line().x((p) => x(p.x)).y((p) => y(p.y)).curve(d3.curveStepAfter);
    const lignes = couche('tn-lines');
    // Les joueurs classés sont dessinés par-dessus les autres.
    const ordre = [...series].reverse();
    lignes.selectAll('path').data(ordre, (s) => s.joueur).join('path')
      .attr('class', 'tn-line').attr('d', (s) => ligne(s.pts))
      .style('stroke', (s) => couleurs.get(s.joueur)).order();

    const guide = couche('tn-guide-g').selectAll('line').data([0]).join('line').attr('class', 'tn-guide')
      .attr('y1', 8).attr('y2', bas).style('opacity', 0);
    const capte = couche('tn-capte').selectAll('rect').data([0]).join('rect')
      .attr('x', gauche).attr('y', 0).attr('width', Math.max(0, W - droite - gauche)).attr('height', bas)
      .style('fill', 'transparent');

    // Mise en évidence.
    const appliquer = () => {
      const actifs = new Set(etat.choisis);
      if (etat.survol) actifs.add(etat.survol);
      lignes.selectAll('path')
        .style('opacity', (s) => actifs.size === 0 || actifs.has(s.joueur) ? 1 : 0.07)
        .style('stroke-width', (s) => actifs.has(s.joueur) ? 3 : 1.75);
      lignes.selectAll('path').filter((s) => actifs.has(s.joueur)).raise();
      boutons.attr('aria-pressed', (s) => etat.choisis.has(s.joueur) ? 'true' : 'false')
        .style('opacity', (s) => actifs.size === 0 || actifs.has(s.joueur) ? 1 : 0.35);
    };
    boutons
      .on('mouseenter', (ev, s) => { etat.survol = s.joueur; appliquer(); })
      .on('mouseleave', () => { etat.survol = null; appliquer(); })
      .on('focus', (ev, s) => { if (ev.currentTarget.matches(':focus-visible')) { etat.survol = s.joueur; appliquer(); } })
      .on('blur', () => { etat.survol = null; appliquer(); })
      .on('click', (ev, s) => {
        if (etat.choisis.has(s.joueur)) etat.choisis.delete(s.joueur); else etat.choisis.add(s.joueur);
        appliquer();
      });
    appliquer();

    // Infobulle : la session la plus proche du pointeur.
    const montrer = (ev) => {
      const [px] = d3.pointer(ev, svg.node());
      const no = Math.max(1, Math.min(nbSessions, Math.round(x.invert(px))));
      const lignesSession = sessionsInfo.get(no) || [];
      guide.attr('x1', x(no)).attr('x2', x(no)).style('opacity', 1);
      tip.replaceChildren();
      const t = document.createElement('strong');
      t.textContent = `Session ${no}${lignesSession[0] ? ' · ' + TN.dateCourte(lignesSession[0].date) : ''}`;
      tip.appendChild(t);
      if (etat.choisis.size) {
        // Joueurs choisis seulement : leurs points à cette session, joué ou non.
        const valeurs = [...etat.choisis].map((joueur) => {
          const hist = parJoueur.get(joueur) || [];
          const ici = hist.find((h) => h.no === no);
          const avant = hist.filter((h) => h.no <= no);
          return { joueur, points: avant.length ? avant[avant.length - 1].apres : depart, ici, debut: !avant.length };
        }).sort((a, b) => b.points - a.points);
        for (const v of valeurs) {
          const l = document.createElement('span');
          l.textContent = `${v.joueur} : ${TN.pts(v.points)} (${v.ici ? TN.signePts(v.ici.variation) : v.debut ? 'pas encore joué' : 'pas joué'})`;
          tip.appendChild(l);
        }
      } else {
        for (const h of [...lignesSession].sort((a, b) => b.variation - a.variation)) {
          const l = document.createElement('span');
          l.textContent = `${h.joueur} : ${TN.pts(h.apres)} (${TN.signePts(h.variation)})`;
          tip.appendChild(l);
        }
      }
      tip.hidden = false;
      const [zx, zy] = d3.pointer(ev, zone);
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = `${zx + 12 + tw > zone.clientWidth ? Math.max(0, zx - tw - 12) : zx + 12}px`;
      tip.style.top = `${Math.max(0, Math.min(zy - th / 2, H - th))}px`;
    };
    capte.on('pointerenter', montrer).on('pointermove', montrer)
      .on('pointerleave', () => { tip.hidden = true; guide.style('opacity', 0); });
  }
});

dash.draw('lignesDuos', (tb) => {
  const d = dash.data('duos');
  TN.finChargement(tb, d);
  if (d.status !== 'ok') { TN.ligneEtat(tb, d, 6); return; }
  tb.replaceChildren(...TN.trier('lignesDuos', d.data).map((r) => {
    const tr = document.createElement('tr');
    tr.append(
      TN.celluleDuo(r.duo),
      TN.pctDetail(r.pct_jeux, r.jeux_gagnes, r.jeux_joues - r.jeux_gagnes, 0), TN.pctDetail(r.pct_sets_complets, r.sets_gagnes, r.sets_joues - r.sets_gagnes, 0), TN.pctDetail(r.pct_sets_partiels, r.partiels_v, r.partiels_d, r.partiels_n),
      TN.cellule(TN.nombre(r.sessions), 'tn-num'), TN.cellule(TN.nombre(r.jeux_joues), 'tn-num')
    );
    return tr;
  }));
});

// Liste des joueurs pour filtrer les sessions (ordre alphabétique).
dash.draw('filtreJoueur', (sel) => {
  const d = dash.data('joueurs');
  const noms = d.status === 'ok' ? d.data.map((j) => j.joueur).sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })) : [];
  sel.replaceChildren(new Option('Tous les joueurs', ''), ...noms.map((n) => new Option(n, n)));
  if (TN.filtreJoueur && !noms.includes(TN.filtreJoueur)) TN.filtreJoueur = null;
  sel.value = TN.filtreJoueur ?? '';
  sel.onchange = () => { TN.filtreJoueur = sel.value || null; dash.draw('lignesSessions'); };
});


dash.draw('lignesSessions', (tb) => {
  const d = dash.data('sessions');
  TN.finChargement(tb, d);
  if (d.status !== 'ok') { TN.ligneEtat(tb, d, 7); return; }
  // Dates hors ordre : repérées dans l'ordre de la feuille, quel que soit le tri affiché.
  const horsOrdre = new Set();
  let precedente = 0;
  for (const r of d.data) {
    const dt = TN.lireDate(r.date);
    if (dt && dt.cle < precedente) horsOrdre.add(r.no);
    if (dt) precedente = Math.max(precedente, dt.cle);
  }
  const df = dash.data('forces');
  const forces = df.status === 'ok' ? new Map(df.data.map((f) => [f.no, f])) : null;
  const choisi = TN.filtreJoueur;
  const lignes = choisi ? d.data.filter((r) => [r.a1, r.a2, r.b1, r.b2].includes(choisi)) : d.data;
  tb.replaceChildren(...TN.trier('lignesSessions', lignes).map((r) => {
    const tr = document.createElement('tr');
    const tdDate = TN.cellule(TN.dateCourte(r.date));
    if (horsOrdre.has(r.no)) {
      const w = document.createElement('span');
      w.className = 'tn-warn';
      w.textContent = '⚠';
      w.setAttribute('aria-label', 'date hors ordre, à vérifier');
      tdDate.appendChild(w);
    }
    tr.append(
      TN.cellule(r.no, 'tn-num'), tdDate, TN.equipe(r, 'a', forces), TN.equipe(r, 'b', forces),
      TN.cellule(r.set1 || '—', 'tn-num'), TN.cellule(r.set2 || '—', 'tn-num'), TN.cellule(r.partiel || '—', 'tn-num')
    );
    return tr;
  }));
});

// Le lien « Télécharger le fichier des scores » est un simple lien vers le fichier (voir index.html).

// Boutons du graphique à barres : choisir la mesure affichée.
window.TN_METRIQUE = 'pct_jeux';
for (const bouton of document.querySelectorAll('.tn-seg-btn')) {
  bouton.addEventListener('click', () => {
    window.TN_METRIQUE = bouton.dataset.metrique;
    for (const b of document.querySelectorAll('.tn-seg-btn')) b.setAttribute('aria-pressed', b === bouton ? 'true' : 'false');
    for (const t of document.querySelectorAll('#carte-graphique [data-vue]')) t.hidden = t.dataset.vue !== window.TN_METRIQUE;
    dash.draw('graphJoueurs');
  });
}

dash.draw('graphJoueurs', {
  mount(el) {
    const msg = document.createElement('p');
    msg.className = 'tn-msg';
    msg.hidden = true;
    const svg = d3.select(el).append('svg').attr('role', 'img');
    const tip = document.createElement('div');
    tip.className = 'tn-tip';
    tip.hidden = true;
    el.append(msg, tip);
    return { svg, msg, tip };
  },
  update(el, { svg, msg, tip }) {
    const d = dash.data('joueurs');
    TN.finChargement(el, d);
    if (d.status !== 'ok' || !d.data.length) {
      svg.selectAll('*').remove();
      svg.attr('height', 0);
      msg.hidden = false;
      msg.textContent = d.status === 'error' ? 'Impossible de charger les scores.' : '—';
      return;
    }
    msg.hidden = true;
    const metrique = window.TN_METRIQUE === 'pct_sets_complets' ? 'pct_sets_complets' : 'pct_jeux';
    const val = (r) => r[metrique] ?? 0;
    // Classés d'abord, puis par la mesure choisie.
    const rows = [...d.data].sort((a, b) => (b.classe - a.classe) || (val(b) - val(a)) || (b.sessions - a.sessions));
    const W = Math.max(260, el.clientWidth);
    const barH = 20, pas = 28, haut = 22, bas = 4;
    const H = haut + rows.length * pas + bas;
    svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
    const premier = rows[0], dernier = rows[rows.length - 1];
    const libelle = metrique === 'pct_jeux' ? 'Pourcentage de jeux gagnés' : 'Pourcentage de sets complets gagnés';
    svg.attr('aria-label', `${libelle} pour ${rows.length} joueurs, de ${premier.joueur} (${TN.pct(premier[metrique])}) à ${dernier.joueur} (${TN.pct(dernier[metrique])}).`);

    const g = svg.selectAll('g.tn-row').data(rows, (r) => r.joueur).join((enter) => {
      const e = enter.append('g').attr('class', 'tn-row');
      e.append('rect').attr('class', 'tn-hit');
      e.append('text').attr('class', 'tn-name').attr('text-anchor', 'end').attr('dy', '0.35em');
      e.append('rect').attr('class', 'tn-bar').attr('rx', 2);
      e.append('text').attr('class', 'tn-val').attr('dy', '0.35em');
      return e;
    });
    g.order();
    g.select('.tn-name').text((r) => r.joueur);
    g.order();
    g.select('.tn-val').text((r) => `${TN.pct(r[metrique])} · ${r.sessions} s.`);
    const largeurNom = d3.max(g.select('.tn-name').nodes(), (n) => n.getComputedTextLength()) || 60;
    const largeurVal = d3.max(g.select('.tn-val').nodes(), (n) => n.getComputedTextLength()) || 80;
    const gauche = largeurNom + 10, droite = largeurVal + 10;
    const x = d3.scaleLinear([0, 100], [gauche, Math.max(gauche + 40, W - droite)]);

    g.attr('transform', (r, i) => `translate(0,${haut + i * pas + pas / 2})`);
    g.select('.tn-hit').attr('x', 0).attr('y', -pas / 2).attr('width', W).attr('height', pas);
    g.select('.tn-name').attr('x', gauche - 8).attr('y', 0);
    g.select('.tn-bar')
      .attr('x', x(0)).attr('y', -barH / 2).attr('height', barH)
      .attr('width', (r) => Math.max(0, x(val(r)) - x(0)))
      .style('fill', (r) => r.classe ? dash.colors[0] : 'var(--cds-chart-muted)');
    g.select('.tn-val').attr('x', (r) => x(val(r)) + 6).attr('y', 0);

    const ref = svg.selectAll('g.tn-ref').data([50]).join((enter) => {
      const e = enter.append('g').attr('class', 'tn-ref');
      e.append('line');
      e.append('text').attr('class', 'tn-ref-label').attr('text-anchor', 'middle');
      return e;
    });
    ref.raise();
    ref.select('line').attr('x1', x(50)).attr('x2', x(50)).attr('y1', haut - 4).attr('y2', H - bas)
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    ref.select('text').attr('x', x(50)).attr('y', haut - 10).text('50 %');

    const montrer = (ev, r) => {
      tip.replaceChildren();
      const t = document.createElement('strong'); t.textContent = r.joueur;
      const l1 = document.createElement('span'); l1.textContent = `${r.sessions} sessions · ${TN.nombre(r.jeux_gagnes)} jeux gagnés sur ${TN.nombre(r.jeux_joues)}`;
      const l2 = document.createElement('span'); l2.textContent = `Sets complets : ${TN.nombre(r.sets_gagnes)} sur ${TN.nombre(r.sets_joues)} (${TN.pct(r.pct_sets_complets)})`;
      const l3 = document.createElement('span'); l3.textContent = `Sets partiels : ${TN.nombre(r.partiels_gagnes)} sur ${TN.nombre(r.partiels_joues)} (${TN.pct(r.pct_sets_partiels)})`;
      tip.append(t, l1, l2, l3);
      tip.hidden = false;
      const [px, py] = d3.pointer(ev, el);
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = `${Math.max(0, Math.min(px + 12, el.clientWidth - tw))}px`;
      tip.style.top = `${Math.max(0, py - th - 8)}px`;
    };
    g.on('pointerenter', montrer).on('pointermove', montrer).on('pointerleave', () => { tip.hidden = true; });
  }
});
