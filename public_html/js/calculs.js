/* Calculs de la ligue : sessions, points, classements, duos.
   Les réglages (points de départ, points par set, seuils…) viennent de config.json. */

// Sessions : une ligne par session en double de la feuille, chaque set compté à part.
dash.calc('sessions', {
  inputs: ['scores', 'players'],
  title: 'Sessions en double',
  description: "Chaque session à 4 joueurs avec ses sets complets, son set partiel et ses jeux.",
  fn: (scores, players) => {
    const lire = (s) => { const m = String(s ?? '').trim().match(/^(\d+)\s*-\s*(\d+)$/); return m ? [Number(m[1]), Number(m[2])] : null; };
    const nom = (s) => String(s ?? '').trim();
    const joueurs = (r) => ({
      a: [nom(r['Team A Player 1']), nom(r['Team A Player 2'])].filter(Boolean),
      b: [nom(r['Team B Player 1']), nom(r['Team B Player 2'])].filter(Boolean)
    });
    // Identifiant (PlayerId) de chaque joueur, retrouvé par le nom dans player.csv
    // (sans tenir compte des majuscules ni des espaces en trop) ; à défaut, son nom.
    const cle = (s) => nom(s).split(/\s+/).join(' ').toLowerCase();
    const ids = new Map();
    for (const p of players) if (nom(p['Name']) && nom(p['PlayerId']) && !ids.has(cle(p['Name']))) ids.set(cle(p['Name']), nom(p['PlayerId']));
    const ident = (r, col) => ids.get(cle(r[col])) || nom(r[col]);
    // Les lignes qui n'ont pas 4 joueurs (matchs en simple) sont ignorées.
    const doubles = scores.filter((r) => { const { a, b } = joueurs(r); return nom(r['Date']) && a.length === 2 && b.length === 2; });
    const lignes = doubles.map((r, i) => {
      const { a, b } = joueurs(r);
      const s1 = lire(r['Full Set 1 Score']), s2 = lire(r['Full Set 2 Score']);
      const sets = [s1, s2].filter(Boolean);
      const p = lire(r['Partial Set Score']);
      const texte = (s) => s ? `${s[0]}-${s[1]}` : '';
      return {
        no: i + 1, date: nom(r['Date']),
        a1: a[0], a2: a[1], b1: b[0], b2: b[1],
        a1_id: ident(r, 'Team A Player 1'), a2_id: ident(r, 'Team A Player 2'),
        b1_id: ident(r, 'Team B Player 1'), b2_id: ident(r, 'Team B Player 2'),
        equipe_a: a.join(' / '), equipe_b: b.join(' / '),
        set1: texte(s1), set2: texte(s2), partiel: texte(p),
        sets_joues: sets.length,
        sets_a: sets.filter(([x, y]) => x > y).length,
        sets_b: sets.filter(([x, y]) => y > x).length,
        partiel_joue: p ? 1 : 0,
        partiel_a: p ? (p[0] > p[1] ? 1 : p[0] === p[1] ? 0.5 : 0) : 0,
        partiel_b: p ? (p[1] > p[0] ? 1 : p[0] === p[1] ? 0.5 : 0) : 0,
        jeux_a: sets.reduce((t, s) => t + s[0], 0) + (p ? p[0] : 0),
        jeux_b: sets.reduce((t, s) => t + s[1], 0) + (p ? p[1] : 0)
      };
    });
    // Un même PlayerId garde un seul nom : l'orthographe la plus utilisée dans la feuille
    // (à égalité, la plus récente), pour qu'une faute de frappe isolée ne crée pas un autre joueur.
    const comptes = new Map();
    for (const l of lignes) for (const c of ['a1', 'a2', 'b1', 'b2']) {
      const parNom = comptes.get(l[c + '_id']) ?? new Map();
      parNom.set(l[c], (parNom.get(l[c]) ?? 0) + 1);
      comptes.set(l[c + '_id'], parNom);
    }
    const nomParId = new Map([...comptes].map(([id, parNom]) => [id, [...parNom].reduce((a, b) => (b[1] >= a[1] ? b : a))[0]]));
    for (const l of lignes) {
      for (const c of ['a1', 'a2', 'b1', 'b2']) l[c] = nomParId.get(l[c + '_id']);
      l.equipe_a = `${l.a1} / ${l.a2}`;
      l.equipe_b = `${l.b1} / ${l.b2}`;
    }
    return lignes;
  }
});

// Barème : les réglages du système de points, en un seul endroit.
dash.calc('bareme', {
  inputs: ['config'],
  title: 'Barème des points',
  description: "Réglages du système de points, lus dans config.json.",
  fn: (config) => {
    const depart = config.points.start;                     // points de départ de chaque joueur
    const k = config.points.pointsPerSet;                   // points en jeu par set complet
    const echelle = config.points.scale;                    // écart de force qui donne environ 91 % de chances
    const bonus_ecart = config.points.marginBonusPerGame;   // bonus par jeu d'écart au-delà du premier
    const poids_partiel = config.points.partialSetWeight;   // poids d'un set partiel par rapport à un set complet
    const seuil = config.ranking.minimumSessions;           // sessions minimum pour avoir un rang
    const seuil_duo = config.ranking.minimumDuoSessions;    // sessions minimum ensemble pour un duo
    // Exemples affichés, arrondis à l'unité (le calcul des points, lui, garde les décimales).
    const gainEgal = (ecart) => Math.round(k * (1 + bonus_ecart * (ecart - 1)) * 0.5);
    return [{
      depart, k, echelle, bonus_ecart, poids_partiel, seuil, seuil_duo,
      bonus_ecart_pct: Math.round(bonus_ecart * 100), poids_partiel_pct: Math.round(poids_partiel * 100),
      gain_7_6: gainEgal(1), gain_7_5: gainEgal(2), gain_6_0: gainEgal(6)
    }];
  }
});

// Points après chaque session : un classement de type Elo, set par set.
dash.calc('points_historique', {
  inputs: ['sessions', 'bareme'],
  title: 'Points après chaque session',
  description: "Pour chaque session et chaque joueur : chance prévue de l'équipe, points avant, variation et points après.",
  fn: (sessions, bareme) => {
    const b = bareme[0];
    const lire = (t) => { const m = String(t ?? '').match(/^(\d+)-(\d+)$/); return m ? [Number(m[1]), Number(m[2])] : null; };
    const arrondi = (v) => Math.round(100 * v) / 100;
    const points = new Map();
    const pts = (j) => points.get(j) ?? b.depart;
    const lignes = [];
    for (const s of sessions) {
      // Force de chaque équipe = moyenne de ses deux joueurs au début de la session.
      const forceA = (pts(s.a1) + pts(s.a2)) / 2;
      const forceB = (pts(s.b1) + pts(s.b2)) / 2;
      const chanceA = 1 / (1 + Math.pow(10, (forceB - forceA) / b.echelle));
      let variationA = 0;
      let setsA = 0, setsB = 0;
      for (const set of [lire(s.set1), lire(s.set2)].filter(Boolean)) {
        const [x, y] = set;
        const gagneA = x > y ? 1 : 0;
        if (gagneA) setsA++; else setsB++;
        const bonus = 1 + b.bonus_ecart * (Math.max(1, Math.abs(x - y)) - 1);
        variationA += b.k * bonus * (gagneA - chanceA);
      }
      const p = lire(s.partiel);
      if (p) {
        const resultatA = p[0] > p[1] ? 1 : p[0] === p[1] ? 0.5 : 0;
        variationA += b.k * b.poids_partiel * (resultatA - chanceA);
      }
      const joueurs = [
        [s.a1, s.a2, variationA, chanceA, setsA, setsB, s.equipe_b],
        [s.a2, s.a1, variationA, chanceA, setsA, setsB, s.equipe_b],
        [s.b1, s.b2, -variationA, 1 - chanceA, setsB, setsA, s.equipe_a],
        [s.b2, s.b1, -variationA, 1 - chanceA, setsB, setsA, s.equipe_a]
      ];
      const avant = new Map(joueurs.map(([j]) => [j, pts(j)]));
      for (const [joueur, partenaire, variation, chance, gagnes, perdus, adversaires] of joueurs) {
        const apres = avant.get(joueur) + variation;
        points.set(joueur, apres);
        lignes.push({
          cle: `${s.no}-${joueur}`, no: s.no, date: s.date, joueur, partenaire, adversaires,
          chance_pct: arrondi(100 * chance), sets_gagnes: gagnes, sets_perdus: perdus,
          avant: arrondi(avant.get(joueur)), variation: arrondi(variation), apres: arrondi(apres)
        });
      }
    }
    return lignes;
  }
});

// Force des équipes : moyenne des points des deux joueurs au début de chaque session.
dash.calc('forces', {
  inputs: ['sessions', 'points_historique'],
  title: 'Force et points des équipes par session',
  description: "Pour chaque session et chaque équipe : sa force au début de la session (moyenne des points de ses deux joueurs) et les points qu'elle a gagnés ou perdus, arrondis à l'unité.",
  fn: (sessions, historique) => {
    const parCle = new Map(historique.map((h) => [`${h.no}|${h.joueur}`, h]));
    const force = (s, a, b) => Math.round((parCle.get(`${s.no}|${a}`).avant + parCle.get(`${s.no}|${b}`).avant) / 2);
    // Les deux coéquipiers reçoivent la même variation : on prend celle du premier.
    const gain = (s, a) => Math.round(parCle.get(`${s.no}|${a}`).variation);
    return sessions.map((s) => ({
      no: s.no,
      force_a: force(s, s.a1, s.a2), gain_a: gain(s, s.a1),
      force_b: force(s, s.b1, s.b2), gain_b: gain(s, s.b1)
    }));
  }
});

// Classement par points : la dernière valeur de chaque joueur.
dash.calc('points', {
  inputs: ['points_historique', 'bareme'],
  title: 'Classement par points',
  description: "Points de chaque joueur après sa dernière session, avec sa dernière variation, son plus haut et son plus bas pointage, arrondis à l'unité.",
  fn: (historique, bareme) => {
    const seuil = bareme[0].seuil;
    const depart = bareme[0].depart;
    const parJoueur = new Map();
    for (const h of historique) {
      // Le plus haut et le plus bas comptent les points de départ.
      const t = parJoueur.get(h.joueur) ?? { joueur: h.joueur, sessions: 0, sommet: depart, plus_bas: depart, sommet_date: null, plus_bas_date: null };
      t.sessions++;
      t.points = h.apres; t.derniere_variation = h.variation;
      // Date de la première session où le plus haut ou le plus bas a été atteint (aucune : points de départ).
      if (h.apres > t.sommet) { t.sommet = h.apres; t.sommet_date = h.date; }
      if (h.apres < t.plus_bas) { t.plus_bas = h.apres; t.plus_bas_date = h.date; }
      parJoueur.set(h.joueur, t);
    }
    const lignes = [...parJoueur.values()].map((t) => ({ ...t, classe: t.sessions >= seuil }));
    // Le rang suit les points exacts ; l'affichage est arrondi à l'unité.
    lignes.sort((x, y) => (y.classe - x.classe) || (y.points - x.points));
    let rang = 0;
    return lignes.map((l) => ({
      rang: l.classe ? ++rang : null, joueur: l.joueur,
      points: Math.round(l.points), derniere_variation: Math.round(l.derniere_variation),
      sommet: Math.round(l.sommet), sommet_date: l.sommet_date, plus_bas: Math.round(l.plus_bas), plus_bas_date: l.plus_bas_date,
      sessions: l.sessions, classe: l.classe
    }));
  }
});

// Joueurs : bilan par joueur, chaque set compté à part.
// Bilan de chaque joueur sur une liste de sessions, classé par % de jeux :
// sert au classement aux pourcentages et à l'évolution du rang de chaque joueur.
function bilanJoueurs(sessions, seuil) {
  const pct = (g, n) => n > 0 ? Math.round(10000 * g / n) / 100 : null;
  const stats = new Map();
  for (const s of sessions) {
    for (const [cote, adv] of [['a', 'b'], ['b', 'a']]) {
      for (const joueur of [s[cote + '1'], s[cote + '2']]) {
        const t = stats.get(joueur) ?? { joueur, sessions: 0, sets_joues: 0, sets_gagnes: 0, partiels_joues: 0, partiels_gagnes: 0, partiels_v: 0, partiels_d: 0, partiels_n: 0, jeux_gagnes: 0, jeux_joues: 0 };
        t.sessions++;
        t.sets_joues += s.sets_joues; t.sets_gagnes += s['sets_' + cote];
        t.partiels_joues += s.partiel_joue; t.partiels_gagnes += s['partiel_' + cote];
        if (s.partiel_joue) { const r = s['partiel_' + cote]; if (r === 1) t.partiels_v++; else if (r === 0) t.partiels_d++; else t.partiels_n++; }
        t.jeux_gagnes += s['jeux_' + cote]; t.jeux_joues += s['jeux_' + cote] + s['jeux_' + adv];
        stats.set(joueur, t);
      }
    }
  }
  const lignes = [...stats.values()].map((t) => ({
    ...t,
    ratio: t.jeux_gagnes / t.jeux_joues,
    ratio_sets: t.sets_joues > 0 ? t.sets_gagnes / t.sets_joues : -1,
    pct_jeux: pct(t.jeux_gagnes, t.jeux_joues),
    pct_sets_complets: pct(t.sets_gagnes, t.sets_joues),
    pct_sets_partiels: pct(t.partiels_gagnes, t.partiels_joues),
    classe: t.sessions >= seuil, seuil
  }));
  lignes.sort((x, y) => (y.classe - x.classe) || (y.ratio - x.ratio) || (y.sessions - x.sessions));
  let rang = 0;
  for (const l of lignes) l.rang = l.classe ? ++rang : null;
  // Rang au % de sets complets, parmi les mêmes joueurs classés (à égalité : % de jeux, puis sessions).
  const parSets = lignes.filter((l) => l.classe)
    .sort((x, y) => (y.ratio_sets - x.ratio_sets) || (y.ratio - x.ratio) || (y.sessions - x.sessions));
  parSets.forEach((l, i) => { l.rang_sets = i + 1; });
  return lignes;
}

// Classement aux pourcentages (tableau de la page principale).
dash.calc('joueurs', {
  inputs: ['sessions', 'bareme'],
  title: 'Bilan par joueur',
  description: "% de jeux, de sets complets et de sets partiels gagnés par joueur, classés par % de jeux.",
  fn: (sessions, bareme) => bilanJoueurs(sessions, bareme[0].seuil)
    .map(({ ratio, ratio_sets, rang, rang_sets, ...l }) => ({ rang, ...l, rang_sets: rang_sets ?? null }))
});

// Évolution du rang aux pourcentages : le rang de chaque joueur juste après chacune de ses sessions.
dash.calc('rangs_pct', {
  inputs: ['sessions', 'bareme'],
  title: 'Évolution du rang aux pourcentages',
  description: "Après chaque session, rang de ses 4 joueurs au % de jeux et au % de sets complets, parmi les joueurs classés à ce moment.",
  fn: (sessions, bareme) => {
    const seuil = bareme[0].seuil;
    const lignes = [];
    sessions.forEach((s, k) => {
      const bilan = bilanJoueurs(sessions.slice(0, k + 1), seuil);
      const nbClasses = bilan.filter((l) => l.classe).length;
      for (const joueur of [s.a1, s.a2, s.b1, s.b2]) {
        const l = bilan.find((x) => x.joueur === joueur);
        lignes.push({
          no: s.no, date: s.date, joueur, sessions: l.sessions, classe: l.classe, nb_classes: nbClasses,
          rang_jeux: l.rang, rang_sets: l.rang_sets ?? null,
          pct_jeux: l.pct_jeux, pct_sets_complets: l.pct_sets_complets
        });
      }
    });
    return lignes;
  }
});

// Duos : même bilan par paire de partenaires.
dash.calc('duos', {
  inputs: ['sessions', 'bareme'],
  title: 'Bilan par duo',
  description: "% de jeux, de sets complets et de sets partiels gagnés par paire ayant joué ensemble au moins le seuil de sessions.",
  fn: (sessions, bareme) => {
    const seuil = bareme[0].seuil_duo; // sessions minimum ensemble
    const pct = (g, n) => n > 0 ? Math.round(10000 * g / n) / 100 : null;
    const duos = new Map();
    for (const s of sessions) {
      for (const [cote, adv] of [['a', 'b'], ['b', 'a']]) {
        const duo = [s[cote + '1'], s[cote + '2']].sort((x, y) => x.localeCompare(y, 'fr')).join(' & ');
        const t = duos.get(duo) ?? { duo, sessions: 0, sets_joues: 0, sets_gagnes: 0, partiels_joues: 0, partiels_gagnes: 0, partiels_v: 0, partiels_d: 0, partiels_n: 0, jeux_gagnes: 0, jeux_joues: 0 };
        t.sessions++;
        t.sets_joues += s.sets_joues; t.sets_gagnes += s['sets_' + cote];
        t.partiels_joues += s.partiel_joue; t.partiels_gagnes += s['partiel_' + cote];
        if (s.partiel_joue) { const r = s['partiel_' + cote]; if (r === 1) t.partiels_v++; else if (r === 0) t.partiels_d++; else t.partiels_n++; }
        t.jeux_gagnes += s['jeux_' + cote]; t.jeux_joues += s['jeux_' + cote] + s['jeux_' + adv];
        duos.set(duo, t);
      }
    }
    return [...duos.values()]
      .filter((t) => t.sessions >= seuil)
      .map((t) => ({ ...t, ratio: t.jeux_gagnes / t.jeux_joues }))
      .sort((x, y) => (y.sessions - x.sessions) || (y.ratio - x.ratio))
      .map(({ ratio, ...t }) => ({
        ...t,
        pct_jeux: pct(t.jeux_gagnes, t.jeux_joues),
        pct_sets_complets: pct(t.sets_gagnes, t.sets_joues),
        pct_sets_partiels: pct(t.partiels_gagnes, t.partiels_joues),
        seuil
      }));
  }
});

// Résumé : les chiffres du haut de page.
dash.calc('resume', {
  inputs: ['sessions', 'joueurs', 'points'],
  title: 'Résumé de la saison',
  description: "Totaux de la saison (dont le nombre de paires de partenaires différentes), meneur au % de jeux et meneur aux points (parmi les joueurs classés).",
  fn: (sessions, joueurs, points) => {
    const meneur = joueurs.find((j) => j.classe);
    const premier = points.find((p) => p.classe);
    const assidu = [...joueurs].sort((x, y) => y.sessions - x.sessions)[0];
    return [{
      sessions: sessions.length,
      joueurs: joueurs.length,
      duos_formes: new Set(sessions.flatMap((s) => [[s.a1, s.a2], [s.b1, s.b2]].map((d) => d.sort((x, y) => x.localeCompare(y, 'fr')).join(' & ')))).size,
      sets_complets: sessions.reduce((t, s) => t + s.sets_joues, 0),
      sets_partiels: sessions.reduce((t, s) => t + s.partiel_joue, 0),
      jeux_disputes: sessions.reduce((t, s) => t + s.jeux_a + s.jeux_b, 0),
      // Date la plus récente du calendrier (format de la feuille : MM/JJ/AAAA).
      derniere_date: sessions.reduce((plusRecente, s) => {
        const cle = (t) => { const m = String(t ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? Number(m[3]) * 10000 + Number(m[1]) * 100 + Number(m[2]) : 0; };
        return cle(s.date) > cle(plusRecente) ? s.date : plusRecente;
      }, ''),
      meneur: meneur ? meneur.joueur : '',
      meneur_pct: meneur ? meneur.pct_jeux : null,
      meneur_sessions: meneur ? meneur.sessions : null,
      assidu: assidu ? assidu.joueur : '',
      assidu_sessions: assidu ? assidu.sessions : null,
      points_meneur: premier ? premier.joueur : '',
      points_meneur_pts: premier ? premier.points : null
    }];
  }
});

// Identifiants des joueurs : nom → PlayerId (et l'inverse), pour les liens vers les fiches.
dash.calc('identifiants', {
  inputs: ['sessions'],
  title: 'Identifiants des joueurs',
  description: "Le PlayerId de chaque joueur, lu dans scores.csv.",
  fn: (sessions) => {
    const vus = new Map();
    for (const s of sessions) for (const c of ['a1', 'a2', 'b1', 'b2']) if (s[c] && !vus.has(s[c])) vus.set(s[c], s[c + '_id']);
    return [...vus].map(([joueur, id]) => ({ joueur, id }));
  }
});
