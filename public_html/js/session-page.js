/* Session page: session.html?n=17 (the session number, in the order of the sheet). */

const requestedNumber = (new URLSearchParams(location.search).get('n') || '').trim();

Ui.startPage((league) => {
  const { el } = Ui;
  const sessions = league.sessions;
  const report = /^\d+$/.test(requestedNumber) ? Stats.sessionReport(league, Number(requestedNumber)) : null;

  // Menu to open another session (latest first).
  const picker = document.getElementById('session-picker');
  picker.replaceChildren(new Option('Changer de session…', ''),
    ...[...sessions].reverse().map((s) => new Option(`${s.number} · ${Format.shortDate(s.date)} · ${s.a.label} contre ${s.b.label}`, s.number)));
  picker.value = report ? String(report.number) : '';
  picker.addEventListener('change', () => { if (picker.value) location.href = Ui.sessionUrl(picker.value); });

  const title = document.getElementById('session-title');
  const message = document.getElementById('session-message');
  if (!report) {
    title.textContent = 'Session introuvable';
    message.replaceChildren(el('p', 'tn-message', requestedNumber
      ? `Aucune session ne porte le numéro « ${requestedNumber} » (elles vont de 1 à ${sessions.length}). Choisissez une session dans la liste ou revenez au classement.`
      : "Aucune session n'est indiquée dans l'adresse. Choisissez une session dans la liste ou revenez au classement."));
    return null;
  }

  const { session, number } = report;
  const teams = { A: session.a, B: session.b };
  document.title = `Session ${number} – ${league.config.league.title}`;
  title.textContent = `Session ${number}`;
  message.remove();
  for (const section of document.querySelectorAll('[data-if-found]')) section.hidden = false;
  Ui.showValues({ minSessions: league.settings.minSessions });

  // ---- Header: the two teams, the date, the other sessions of the same evening, previous and next ----

  const status = document.getElementById('session-status');
  status.append(teamNames('A', ' / '), ' contre ', teamNames('B', ' / '), ` · ${Format.longDate(session.date)}`);
  if (report.sameEvening.length) {
    status.append(' · même soirée : ');
    report.sameEvening.forEach((s, i) => status.append(i ? ', ' : '', Ui.sessionLink(s.number, `session ${s.number}`)));
  }
  const step = (id, target, text) => {
    if (target == null) return;
    const link = document.getElementById(id);
    link.hidden = false;
    link.href = Ui.sessionUrl(target);
    link.textContent = text;
  };
  step('previous-session', report.previous, `← Session ${report.previous}`);
  step('next-session', report.next, `Session ${report.next} →`);

  // A team's two players as links, in bold: "Val / Alberto", "Val et Alberto".
  function teamNames(letter, separator) {
    const names = el('b');
    names.append(Ui.playerLinks(teams[letter].players, separator));
    return names;
  }

  // A small coloured square: blue for team A, orange for team B.
  function swatch(letter) {
    const mark = el('span', `tn-team-swatch tn-swatch-${letter.toLowerCase()}`);
    mark.setAttribute('aria-hidden', 'true');
    return mark;
  }

  // The team colour, then the linked names (a team, or one player).
  function swatchAndNames(letter, content) {
    const box = el('span', 'tn-with-swatch');
    const names = el('span');
    names.append(content);
    box.append(swatch(letter), names);
    return box;
  }
  const withSwatch = (letter, content) => { const td = el('td'); td.append(swatchAndNames(letter, content)); return td; };

  const percentText = (chance) => `${Format.number(chance * 100, 1)} %`;
  const roundPercent = (chance) => `${Format.number(chance * 100, 0)} %`;
  // Points with one decimal, always signed: +15,7, −18,6.
  const tenthPoints = (value) => {
    const n = Math.round(value * 10) / 10;
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Format.number(Math.abs(n), 1)}`;
  };

  // ---- Result: the scores, the points each set brought, and a summary ----

  // One set from a team's side: its games (bold when won) and, under them, the points it brought.
  function setCell(set, points) {
    const td = el('td', 'tn-num');
    if (!set) { td.textContent = '—'; return td; }
    td.append(el('span', set[0] > set[1] ? 'tn-games tn-games-won' : 'tn-games', String(set[0])));
    const detail = el('span', `tn-set-points ${Ui.trendClass(points)}`, tenthPoints(points));
    detail.setAttribute('aria-label', `${tenthPoints(points)} points`);
    td.append(detail);
    return td;
  }
  const scoreboard = document.getElementById('scoreboard');
  for (const [letter, sign] of [['A', 1], ['B', -1]]) {
    const side = teams[letter];
    const tr = el('tr');
    tr.append(
      withSwatch(letter, Ui.playerLinks(side.players, ' / ')),
      setCell(side.fullSets[0], sign * report.setPoints[0]),
      setCell(side.fullSets[1], sign * report.setPoints[1]),
      setCell(side.fullSets[2], sign * report.setPoints[2]),
      setCell(side.partial, sign * report.partialPoints),
      Ui.numberCell(side.gamesWon),
      Ui.signedCell(side.pointsChange)
    );
    scoreboard.append(tr);
  }

  // In words: the full sets, the partial set, then the points ("Ils" when the same team is named just before).
  const result = document.getElementById('result-text');
  const a = session.a, b = session.b;
  let named = null; // the team named last
  const winsSets = (letter, text) => { result.append(teamNames(letter, ' et '), text); named = letter; };
  const played = session.setsPlayed;
  const all = { 2: 'les deux', 3: 'les trois' };
  if (played === 0) result.append('Aucun set complet joué.');
  else if (played === 1) winsSets(a.setsWon ? 'A' : 'B', ' gagnent le seul set complet joué.');
  else if (a.setsWon === played || b.setsWon === played) winsSets(a.setsWon ? 'A' : 'B', ` gagnent ${all[played]} sets complets.`);
  else if (a.setsWon === b.setsWon) result.append('Un set complet chacun.');
  else winsSets(a.setsWon > b.setsWon ? 'A' : 'B', ` gagnent ${Math.max(a.setsWon, b.setsWon)} sets complets sur ${played}.`);
  if (session.partialPlayed) {
    if (a.partialResult === 0.5) result.append(` Set partiel à égalité, ${Format.score(a.partial)}.`);
    else {
      const winner = a.partialResult === 1 ? 'A' : 'B';
      result.append(' Set partiel pour ', teamNames(winner, ' et '), `, ${Format.score(teams[winner].partial)}.`);
      if (winner !== named) named = null;
    }
  }
  const change = a.pointsChange;
  if (change === 0) result.append(' Aucun point gagné ni perdu.');
  else {
    const [up, down] = change > 0 ? ['A', 'B'] : ['B', 'A'];
    result.append(' ', up === named ? 'Ils' : teamNames(up, ' et '), ` gagnent ${Format.plural(Math.abs(change), 'point')} chacun, `, teamNames(down, ' et '), ' en perdent autant.');
  }

  // ---- Forecast made before the session ----

  // A team: its strength, and each player with their points at the start of the session.
  function teamForecast(letter) {
    const side = teams[letter];
    const box = el('div', `tn-team tn-team-${letter.toLowerCase()}`);
    const heading = el('p', 'tn-team-title');
    heading.append(el('span', 'tn-team-swatch'), `Équipe ${letter} · force ${Format.points(side.strength)}`);
    box.append(heading);
    for (const p of side.players) {
      const player = report.players.find((x) => x.name === p.name);
      const line = el('p', 'tn-forecast-player');
      line.append(Ui.playerLink(p.name, p.id), el('span', 'tn-forecast-points', `${Format.points(player.pointsBefore)} points`));
      box.append(line);
    }
    return box;
  }
  document.getElementById('forecast-teams').append(teamForecast('A'), el('p', 'tn-versus', 'contre'), teamForecast('B'));

  const chanceA = report.chanceA, chanceB = 1 - chanceA;
  const bar = document.getElementById('forecast-odds');
  bar.setAttribute('aria-label', `Chance de gagner un set : équipe A ${percentText(chanceA)}, équipe B ${percentText(chanceB)}`);
  const partA = el('span', 'tn-odds-a'), partB = el('span', 'tn-odds-b');
  partA.style.flexBasis = `${chanceA * 100}%`;
  partB.style.flexBasis = `${chanceB * 100}%`;
  bar.append(partA, partB);
  const left = el('span'), right = el('span');
  left.append(el('b', null, percentText(chanceA)), ' équipe A');
  right.append('équipe B ', el('b', null, percentText(chanceB)));
  document.getElementById('forecast-odds-labels').append(left, right);
  // Chance that team A wins exactly k of n full sets (each set is a new draw with the same chance).
  const binomial = (n, k) => (k === 0 || k === n ? 1 : binomial(n - 1, k - 1) + binomial(n - 1, k));
  const exactly = (n, k) => binomial(n, k) * chanceA ** k * chanceB ** (n - k);
  // The odds over 2 full sets, or over 3 when 3 were played.
  document.getElementById('forecast-detail').textContent = 'Chance de gagner un set. ' + (session.setsPlayed === 3
    ? `Sur 3 sets complets : l'équipe A gagne les trois ${roundPercent(exactly(3, 3))} · 2 sets à 1 pour l'équipe A ${roundPercent(exactly(3, 2))} · ` +
      `2 sets à 1 pour l'équipe B ${roundPercent(exactly(3, 1))} · l'équipe B gagne les trois ${roundPercent(exactly(3, 0))}.`
    : `Sur 2 sets complets : l'équipe A gagne les deux ${roundPercent(exactly(2, 2))} · un set chacun ${roundPercent(exactly(2, 1))} · l'équipe B gagne les deux ${roundPercent(exactly(2, 0))}.`);

  // Who was the favourite, how many sets they were expected to win, and how likely this result was.
  const verdict = document.getElementById('forecast-verdict');
  const favourite = chanceA > 0.5 ? 'A' : chanceA < 0.5 ? 'B' : null;
  if (!favourite) verdict.append('Équipes de force égale : 50 % de chances chacune de gagner un set.');
  else {
    const chance = favourite === 'A' ? chanceA : chanceB;
    const favouriteSide = teams[favourite], otherSide = teams[favourite === 'A' ? 'B' : 'A'];
    verdict.append(teamNames(favourite, ' et '), ` étaient favoris, avec ${percentText(chance)} de chances de gagner chaque set.`);
    if (played) {
      verdict.append(` Sur ${Format.plural(played, 'set complet', 'sets complets')}, on leur en prévoyait ${Format.number(played * chance, 1)} ; ils en ont gagné ${favouriteSide.setsWon}.`);
      if (otherSide.setsWon > favouriteSide.setsWon) verdict.append(" C'était une surprise.");
    }
  }
  // Chance of exactly this many sets won by team A, out of the sets played.
  if (played) verdict.append(` Ce résultat en sets complets avait ${roundPercent(exactly(played, a.setsWon))} de chances.`);

  // What one set could bring to each player of each team.
  const s = league.settings;
  document.getElementById('stakes-note').textContent =
    `Points gagnés ou perdus par chaque joueur de l'équipe pour un seul set. Plus une équipe est favorite, moins un set gagné lui rapporte et plus un set perdu lui coûte. ` +
    `Chaque jeu d'écart au-delà du premier ajoute ${Format.number(s.marginBonusPerGame * 100, 0)} % : un 6-0 vaut ${Format.number(s.marginBonusPerGame * 500, 0)} % de plus qu'un 7-6. ` +
    `Un set partiel compte pour ${Format.number(s.partialSetWeight * 100, 0)} % d'un set complet.`;
  const stakes = document.getElementById('stakes');
  for (const letter of ['A', 'B']) {
    const st = report.stakes[letter.toLowerCase()];
    const tr = el('tr');
    tr.append(withSwatch(letter, Ui.playerLinks(teams[letter].players, ' / ')),
      ...[st.winClose, st.winBagel, st.loseClose, st.loseBagel, st.partialWin, st.partialLoss].map(Ui.signedCell));
    stakes.append(tr);
  }

  // ---- The four players, before → after ----

  // "before → after", with an optional small coloured detail.
  function beforeAfterCell(before, after, detail, detailClass) {
    const td = el('td', 'tn-num');
    td.append(before, ' → ', after);
    if (detail) td.append(el('span', `tn-change ${detailClass || ''}`, detail));
    return td;
  }
  const rankText = (rank) => (rank == null ? Ui.notRanked() : Format.ordinal(rank));
  // Places gained or lost in a ranking (a smaller number is better).
  function rankMove(before, after) {
    if (after == null) return [null];
    if (before == null) return ['nouveau', ''];
    const places = before - after;
    return places > 0 ? [`↑ ${places}`, 'tn-up'] : places < 0 ? [`↓ ${-places}`, 'tn-down'] : ['=', 'tn-steady'];
  }
  const playersBody = document.getElementById('session-players');
  for (const p of report.players) {
    const tr = el('tr');
    tr.append(
      withSwatch(p.team, Ui.playerLink(p.name, p.id)),
      Ui.numberCell(Format.ordinal(p.nth, true)),
      beforeAfterCell(Format.points(p.pointsBefore), Format.points(p.pointsAfter), Format.signedPoints(p.change), Ui.trendClass(p.change)),
      beforeAfterCell(rankText(p.rankBefore), rankText(p.rankAfter), ...rankMove(p.rankBefore, p.rankAfter)),
      beforeAfterCell(Format.percent(p.gamesPctBefore), Format.percent(p.gamesPctAfter)),
      beforeAfterCell(rankText(p.percentRankBefore), rankText(p.percentRankAfter), ...rankMove(p.percentRankBefore, p.percentRankAfter))
    );
    playersBody.append(tr);
  }

  // ---- The duos before the session ----

  function duoBox(letter) {
    const duo = report.duos[letter.toLowerCase()];
    const box = el('div', `tn-duo-box tn-team-${letter.toLowerCase()}`);
    const heading = el('p', 'tn-team-title');
    heading.append(el('span', 'tn-team-swatch'), `Équipe ${letter}`);
    const names = el('p', 'tn-duo-name');
    names.append(Ui.playerLinks(teams[letter].players, ' & '));
    box.append(heading, names);
    if (!duo.sessions) {
      box.append(el('p', 'tn-message', 'Première session ensemble.'));
      return box;
    }
    const list = el('dl', 'tn-figures');
    const row = (label, value, className) => list.append(el('dt', null, label), el('dd', className, value));
    row('Sessions ensemble', `${duo.sessions} (celle-ci est la ${Format.ordinal(duo.sessions + 1, true)})`);
    row('Sets complets', duo.setsPlayed ? `${Format.record(duo.setsWon, duo.setsLost)} · ${Format.percent(duo.fullSetPct)}` : 'aucun');
    row('Jeux gagnés', `${Format.percent(duo.gamesPct)} (${duo.gamesWon} sur ${duo.gamesPlayed})`);
    row('Sets partiels', duo.partialsPlayed ? Format.record(duo.partialWins, duo.partialLosses, duo.partialTies) : 'aucun');
    row('Points ensemble', Format.signedPoints(duo.points), Ui.trendClass(duo.points));
    box.append(list);
    return box;
  }
  document.getElementById('duo-boxes').append(duoBox('A'), duoBox('B'));

  // Each player of team A against each player of team B.
  const head = document.getElementById('face-to-face-head');
  head.append(el('th', null, 'Équipe A \\ Équipe B'));
  for (const p of b.players) {
    const th = el('th');
    th.append(swatchAndNames('B', Ui.playerLink(p.name, p.id)));
    head.append(th);
  }
  const faceBody = document.getElementById('face-to-face');
  a.players.forEach((p, i) => {
    const tr = el('tr');
    tr.append(withSwatch('A', Ui.playerLink(p.name, p.id)));
    for (const r of report.faceToFace[i]) {
      tr.append(r.sessions
        ? Ui.cell(`${Format.plural(r.sessions, 'session')} · ${Format.record(r.setsWon, r.setsLost)}`)
        : Ui.cell('jamais', 'tn-never'));
    }
    faceBody.append(tr);
  });

  // Earlier sessions between these same two teams.
  const meetings = document.getElementById('meetings');
  if (!report.meetings.length) meetings.append("Ces deux équipes ne s'étaient jamais affrontées avant cette session.");
  else {
    meetings.append(`Ces deux équipes s'étaient déjà affrontées ${report.meetings.length === 1 ? 'une fois' : `${report.meetings.length} fois`} : `);
    report.meetings.forEach((m, i) => {
      const scores = [...m.side.fullSets.filter(Boolean).map(Format.score), ...(m.side.partial ? [`partiel ${Format.score(m.side.partial)}`] : [])];
      meetings.append(i ? ', ' : '', Ui.sessionLink(m.number, `session ${m.number}`), ` le ${Format.shortDate(m.date)} (${scores.join(', ')})`);
    });
    const won = report.meetings.reduce((t, m) => t + m.side.setsWon, 0), lost = report.meetings.reduce((t, m) => t + m.opponents.setsWon, 0);
    meetings.append(`. Scores de l'équipe A d'abord ; bilan en sets complets pour l'équipe A : ${Format.record(won, lost)}.`);
  }

  return null;
});
