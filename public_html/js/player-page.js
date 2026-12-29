/* Player page: player.html?id=PlayerId */

const requestedId = new URLSearchParams(location.search).get('id') || '';
const TREND_MIN_SESSIONS = 3; // sessions needed before the trend line can be shown

Ui.startPage((league) => {
  const { el } = Ui;

  // Menu to open another player's page (alphabetical order).
  const picker = document.getElementById('player-picker');
  const players = [...league.idByName].map(([name, id]) => ({ name, id })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  picker.replaceChildren(new Option('Changer de joueur…', ''), ...players.map((p) => new Option(p.name, p.id)));
  picker.value = players.some((p) => p.id === requestedId) ? requestedId : '';
  picker.addEventListener('change', () => { if (picker.value) location.href = Ui.playerUrl(picker.value); });

  const profile = Stats.playerProfile(league, requestedId);
  const title = document.getElementById('player-name');
  const summary = document.getElementById('player-summary');
  if (!profile) {
    title.textContent = 'Joueur introuvable';
    summary.replaceChildren(el('p', 'tn-message', requestedId
      ? `Aucun joueur ne correspond à l'identifiant « ${requestedId} ». Choisissez un joueur dans la liste ou revenez au classement.`
      : "Aucun joueur n'est indiqué dans l'adresse. Choisissez un joueur dans la liste ou revenez au classement."));
    return null;
  }

  document.title = `${profile.name} – ${league.config.league.title}`;
  title.textContent = profile.name;
  for (const section of document.querySelectorAll('[data-if-found]')) section.hidden = false;
  summary.replaceChildren(statusLine(profile), keyFigures(profile), el('h2', 'tn-section-title', 'Faits marquants'), highlights(profile));

  // ---- Partners, opponents and sessions ----

  const resultRow = (r) => {
    const tr = el('tr');
    tr.append(
      Ui.playerCell(r.name, r.id), Ui.numberCell(r.sessions), Ui.numberCell(Format.record(r.setsWon, r.setsLost)),
      Ui.numberCell(Format.percent(r.setsPct)), Ui.numberCell(Format.percent(r.gamesPct)), Ui.signedCell(r.points)
    );
    return tr;
  };
  Ui.sortableTable(document.querySelector('#partners-card table'), resultRow, {}).show(profile.partners);
  Ui.sortableTable(document.querySelector('#opponents-card table'), resultRow, {}).show(profile.opponents);

  // A set score from the player's side, green when won, red when lost.
  const setCell = (set) => Ui.cell(Format.score(set) || '—', 'tn-num' + (set && set[0] > set[1] ? ' tn-set-won' : set && set[0] < set[1] ? ' tn-set-lost' : ''));
  Ui.sortableTable(document.querySelector('#player-sessions-card table'), (s) => {
    const tr = el('tr');
    const opponents = el('td');
    opponents.append(Ui.playerLinks(s.opponents, ' / '));
    const strengths = Ui.numberCell(`${Format.points(s.strength)} `);
    strengths.append(el('span', 'tn-strength', `vs ${Format.points(s.opponentStrength)}`));
    tr.append(
      Ui.numberCell(s.index), Ui.sessionCell(s.number), Ui.cell(Format.shortDate(s.date)), Ui.playerCell(s.partner.name, s.partner.id), opponents,
      setCell(s.fullSets[0]), setCell(s.fullSets[1]), setCell(s.fullSets[2]), setCell(s.partial), strengths,
      Ui.numberCell(`${Format.number(s.chance, 0)} %`), Ui.signedCell(s.change), Ui.numberCell(Format.points(s.after))
    );
    return tr;
  }, {
    date: (s) => Format.parseDate(s.date)?.key ?? s.date,
    partner: (s) => s.partner.name,
    opponents: (s) => s.opponentsLabel,
    partial: (s) => s.partialText
  }).show(profile.sessions);

  // ---- Charts ----

  const drawPoints = playerPointsChart(profile);
  const drawPercentages = playerPercentChart(profile, league);
  drawPoints();
  drawPercentages();
  return () => { drawPoints(); drawPercentages(); };
});

// "3e sur 11 au classement par points · 2e aux pourcentages", or why there is no rank yet.
function statusLine(profile) {
  const { pointsRow, percentRow } = profile;
  const line = Ui.el('p', 'tn-status');
  if (pointsRow && pointsRow.ranked) {
    line.append(Ui.el('b', null, Format.ordinal(pointsRow.rank)), ` sur ${profile.rankedByPoints} au classement par points`);
    if (percentRow && percentRow.rank) line.append(' · ', Ui.el('b', null, Format.ordinal(percentRow.rank)), ' aux pourcentages');
  } else {
    const n = pointsRow ? pointsRow.sessions : 0;
    line.append('Pas encore classé : ', Ui.el('b', null, `${n} session${n > 1 ? 's' : ''}`), ` sur les ${profile.settings.minSessions} requises pour avoir un rang.`);
  }
  return line;
}

// The eight cards at the top: points, peak, lowest, sessions, percentages, last session.
function keyFigures(profile) {
  const p = profile.pointsRow, pct = profile.percentRow || {};
  const sessions = profile.sessions;
  const first = sessions[0], last = sessions[sessions.length - 1];
  const days = last ? Format.daysAgo(last.date) : null;
  const reachedOn = (date) => (date ? `le ${Format.shortDate(date)}` : 'au départ');
  const cards = [
    ['Points', p ? Format.points(p.points) : '—', last ? `${Format.signedPoints(last.change)} à la dernière session` : '', last ? Ui.trendClass(last.change) : ''],
    ['Peak', p ? Format.points(p.peak) : '—', p ? reachedOn(p.peakDate) : ''],
    ['Lowest', p ? Format.points(p.lowest) : '—', p ? reachedOn(p.lowestDate) : ''],
    ['Sessions', String(sessions.length), first ? (first.date === last.date ? `le ${Format.shortDate(first.date)}` : `du ${Format.shortDate(first.date)} au ${Format.shortDate(last.date)}`) : ''],
    ['Full-Set Win %', Format.percent(pct.fullSetPct), pct.setsPlayed != null ? Format.record(pct.setsWon, pct.setsPlayed - pct.setsWon) : ''],
    ['Overall Games Win%', Format.percent(pct.gamesPct), pct.gamesPlayed != null ? Format.record(pct.gamesWon, pct.gamesPlayed - pct.gamesWon) : ''],
    ['Partial-Set Win %', Format.percent(pct.partialSetPct), pct.partialsPlayed ? Format.record(pct.partialWins, pct.partialLosses, pct.partialTies) : 'aucun set partiel'],
    ['Dernière session', last ? Format.shortDate(last.date) : '—', days == null ? '' : days === 0 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${days} jours`]
  ];
  const grid = Ui.el('div', 'tn-kpis tn-kpis-profile');
  for (const [label, value, detail, className] of cards) {
    const card = Ui.el('div', 'tn-card');
    card.append(Ui.el('p', 'tn-kpi-label', label), Ui.el('p', 'tn-kpi-value', value));
    if (detail) card.append(Ui.el('p', 'tn-kpi-detail ' + (className || ''), detail));
    grid.append(card);
  }
  return grid;
}

// The "Faits marquants" cards.
function highlights(profile) {
  const f = profile.facts;
  const { playerLink, playerLinks } = Ui;
  // A text made of strings and elements (player links).
  const mixed = (...parts) => { const span = Ui.el('span'); span.append(...parts); return span; };
  const sessionText = (s) => mixed(`le ${Format.shortDate(s.date)} avec `, playerLink(s.partner.name, s.partner.id), ' contre ', playerLinks(s.opponents, ' / '), ` (${scoreText(s)})`);
  const sessionsWord = (n) => `${n} session${n > 1 ? 's' : ''}`;
  const cards = []; // [label, value, detail, class]

  if (f.best) cards.push(['Meilleure session', `${Format.signedPoints(f.best.change)} points`, sessionText(f.best), 'tn-up']);
  if (f.worst && f.worst.change < 0) cards.push(['Pire session', `${Format.signedPoints(f.worst.change)} points`, sessionText(f.worst), 'tn-down']);
  if (f.upset && f.upset.session.chance < 50) {
    const s = f.upset.session, chance = Format.number(s.chance, 0);
    cards.push(['Plus belle surprise', `${chance} % de chances`,
      mixed(`Set gagné ${Format.score(f.upset.set)} le ${Format.shortDate(s.date)} avec `, playerLink(s.partner.name, s.partner.id), ` alors que leur équipe n'avait que ${chance} % de chances.`)]);
  }
  if (f.setsTotal) {
    const longest = [];
    if (f.longestWon) longest.push(`${Format.plural(f.longestWon, 'set gagné', 'sets gagnés')} de suite`);
    if (f.longestLost) longest.push(`${Format.plural(f.longestLost, 'set perdu', 'sets perdus')} de suite`);
    cards.push(['Série en cours', `${Format.plural(f.currentRun, f.currentRunWon ? 'set gagné' : 'set perdu', f.currentRunWon ? 'sets gagnés' : 'sets perdus')} de suite`,
      `Plus longues séries : ${longest.join(' et ')}.`, f.currentRunWon ? 'tn-up' : 'tn-down']);
    const gap = f.setsWon - f.expectedSets;
    cards.push(['Par rapport aux attentes', `${gap >= 0 ? '+' : '−'}${Format.number(Math.abs(gap), 1)} set${Math.abs(gap) >= 2 ? 's' : ''}`,
      `${Format.plural(f.setsWon, 'set complet gagné', 'sets complets gagnés')}, alors que la force des équipes en annonçait ${Format.number(f.expectedSets, 1)}.`, gap >= 0 ? 'tn-up' : 'tn-down']);
    cards.push(['Sets serrés', Format.record(f.closeWon, f.closeLost), "Sets complets gagnés ou perdus par 2 jeux d'écart ou moins (7-6, 7-5, 6-4…)."]);
    cards.push(['Blanchissages', `${f.bagelsWon} gagné${f.bagelsWon > 1 ? 's' : ''} · ${f.bagelsLost} subi${f.bagelsLost > 1 ? 's' : ''}`, 'Sets complets gagnés 6-0 ou perdus 0-6.']);
  }
  cards.push(['Sessions en hausse', `${f.sessionsUp} en hausse · ${f.sessionsDown} en baisse`, 'Sessions où ses points ont monté ou baissé.']);
  if (f.mostFrequentPartner) {
    const p = f.mostFrequentPartner;
    cards.push(['Partenaire le plus fréquent', p.name, mixed(playerLink(p.name, p.id), ` : ${sessionsWord(p.sessions)} ensemble.`)]);
  }
  if (f.bestPartner) {
    const p = f.bestPartner;
    cards.push(['Meilleur partenaire', Format.percent(p.setsPct), mixed(playerLink(p.name, p.id), ` : ${Format.record(p.setsWon, p.setsLost)} en sets, ${Format.signedPoints(p.points)} points ensemble.`)]);
  }
  if (f.nemesis && f.nemesis.points < 0) {
    const p = f.nemesis;
    cards.push(['Bête noire', p.name, mixed(playerLink(p.name, p.id), ` : ${Format.signedPoints(p.points)} points en ${sessionsWord(p.sessions)} contre lui.`), 'tn-down']);
  }
  if (f.favouriteVictim && f.favouriteVictim.points > 0) {
    const p = f.favouriteVictim;
    cards.push(['Victime favorite', p.name, mixed(playerLink(p.name, p.id), ` : ${Format.signedPoints(p.points)} points en ${sessionsWord(p.sessions)} contre lui.`), 'tn-up']);
  }
  if (f.averageStrength != null) {
    cards.push(['Force moyenne', `${Format.points(f.averageStrength)} contre ${Format.points(f.averageOpponentStrength)}`, 'Force moyenne de ses équipes, puis de leurs adversaires, au début des sessions.']);
  }

  const grid = Ui.el('div', 'tn-facts');
  for (const [label, value, detail, className] of cards) {
    const card = Ui.el('div', 'tn-card tn-fact');
    const text = Ui.el('p', 'tn-fact-detail');
    text.append(detail);
    card.append(Ui.el('p', 'tn-kpi-label', label), Ui.el('p', 'tn-fact-value ' + (className || ''), value), text);
    grid.append(card);
  }
  return grid;
}

// "6-3, 4-6, partiel 2-1": a session's scores from the player's side.
function scoreText(s) {
  return [...s.sets.map(Format.score), ...(s.partial ? [`partiel ${Format.score(s.partial)}`] : [])].join(', ');
}

// The player's points after each session, with an optional trend line (checkbox).
// Returns a function that draws the chart at the current width.
function playerPointsChart(profile) {
  const area = document.getElementById('player-points-chart');
  const trendBox = document.getElementById('trend-checkbox');
  const trendDetail = document.getElementById('trend-detail');
  const svg = d3.select(area).append('svg').attr('role', 'img');
  const tooltip = Charts.tooltip(area);
  const { startPoints } = profile.settings;
  const n = profile.sessions.length;
  // Session 0 is the start ("Départ").
  const points = [{ x: 0, y: startPoints }, ...profile.sessions.map((s, i) => ({ x: i + 1, y: s.after, session: s }))];

  trendBox.disabled = n < TREND_MIN_SESSIONS;
  if (trendBox.disabled) trendDetail.textContent = `(à partir de ${TREND_MIN_SESSIONS} sessions)`;
  trendBox.addEventListener('change', draw);

  function draw() {
    const trend = trendBox.checked ? Stats.smoothTrend(points) : null;
    if (trend) {
      const slope = Math.round(trend.slopeAt(n));
      trendDetail.textContent = Math.abs(slope) <= 1
        ? '(courbe lissée ; en ce moment : stable)'
        : `(courbe lissée ; en ce moment : en ${slope > 0 ? 'hausse' : 'baisse'}, environ ${Format.signedPoints(slope)} ${Math.abs(slope) > 1 ? 'points' : 'point'} par session)`;
    } else if (!trendBox.disabled) trendDetail.textContent = '';

    const width = Math.max(280, area.clientWidth);
    const height = Math.max(268, Math.min(388, Math.round(width * 0.42) + 28));
    const bottom = height - 58; // under the plot: the session numbers, then the months
    const values = points.map((p) => p.y).concat(trend ? trend.curve.map((c) => c.y) : []);
    const ymin = d3.min(values), ymax = d3.max(values);
    const margin = Math.max(10, (ymax - ymin) * 0.08);
    const y = d3.scaleLinear([ymin - margin, ymax + margin], [bottom, 10]).nice();
    Charts.resetSvg(svg, width, height, `Points de ${profile.name} après chacune de ses ${n} sessions : de ${Format.points(startPoints)} au départ à ${Format.points(points[n].y)} aujourd'hui.`);

    const frame = Charts.drawFrame(svg, {
      width, height, top: 10, bottom, y, yTicks: y.ticks(5), yFormat: Format.points,
      xDomain: [0, n],
      xTickCount: (f) => Math.max(2, Math.min(n, Math.floor((width - f.left - f.right) / 34))),
      xTickFormat: Charts.sessionTick,
      dates: profile.sessions.map((s) => s.date), monthAxisStart: 0
    });
    const { x } = frame;
    Charts.referenceLine(svg, frame, y(startPoints), 'tn-start');
    if (trend) {
      svg.append('g').attr('class', 'tn-trend').append('path')
        .attr('d', d3.line().curve(d3.curveMonotoneX).x((c) => x(c.x)).y((c) => y(c.y))(trend.curve))
        .style('fill', 'none').style('stroke', 'var(--color-fg-muted)').style('stroke-width', 2)
        .style('stroke-dasharray', '7 5').style('stroke-linecap', 'round').style('stroke-linejoin', 'round');
    }
    svg.append('g').attr('class', 'tn-points-line').append('path')
      .attr('d', d3.line().x((p) => x(p.x)).y((p) => y(p.y))(points))
      .style('fill', 'none').style('stroke', Charts.COLORS[0]).style('stroke-width', 2).style('stroke-linejoin', 'round');
    // Green dot: points went up in that session; red: down.
    const dots = svg.append('g').attr('class', 'tn-points').selectAll('circle').data(points.slice(1)).join('circle')
      .attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 4.5)
      .style('fill', (p) => (p.session.change > 0 ? 'var(--color-ok)' : p.session.change < 0 ? 'var(--color-bad)' : 'var(--cds-chart-muted)'))
      .style('stroke', 'var(--color-panel)').style('stroke-width', 2);

    Charts.followPointer(svg, frame, {
      nearest: (px) => Math.max(1, Math.min(n, Math.round(x.invert(px)))),
      show(i, event) {
        const s = points[i].session;
        dots.attr('r', (p) => (p.x === i ? 6.5 : 4.5));
        tooltip.showBeside(event, [
          `Session ${i} · ${Format.shortDate(s.date)}`,
          `Avec ${s.partner.name} contre ${s.opponentsLabel}`,
          scoreText(s),
          `${Format.points(s.after)} points (${Format.signedPoints(s.change)})`,
          ...(trend ? [`Tendance : ${Format.points(Math.round(trend.valueAt(i)))} points`] : [])
        ], height);
      },
      hide() { tooltip.hide(); dots.attr('r', 4.5); }
    });
  }
  return draw;
}

// The player's % of games and % of full sets after each session, or (with the toggle) their rank
// for each among the ranked players. Returns a function that draws the chart at the current width.
function playerPercentChart(profile, league) {
  const card = document.getElementById('player-percent-card');
  const note = card.querySelector('.tn-note');
  const toggle = card.querySelector('.tn-segmented');
  const legend = card.querySelector('.tn-legend');
  const message = card.querySelector('.tn-message');
  const area = document.getElementById('player-percent-chart');
  const svg = d3.select(area).append('svg').attr('role', 'img');
  const tooltip = Charts.tooltip(area);
  const { minSessions } = profile.settings;
  const n = profile.sessions.length;
  let view = 'percent'; // or 'rank'

  for (const button of toggle.querySelectorAll('.tn-segment')) {
    button.addEventListener('click', () => {
      if (view === button.dataset.view) return;
      view = button.dataset.view;
      for (const b of toggle.querySelectorAll('.tn-segment')) b.setAttribute('aria-pressed', String(b === button));
      draw();
    });
  }

  // The ranks after each of the player's sessions, and today's.
  const afterSession = new Map(league.percentRankHistory().filter((r) => r.name === profile.name).map((r) => [r.session, r]));
  const today = profile.percentRow;
  const rankedToday = profile.rankedByPercent;
  const allPoints = profile.sessions.map((s, i) => ({ x: i + 1, session: s, ranks: afterSession.get(s.number) }));

  function draw() {
    const byRank = view === 'rank';
    note.textContent = byRank
      ? `Son rang après chacune de ses sessions, parmi les joueurs classés à ce moment (au moins ${minSessions} sessions) : au % de jeux gagnés et au % de sets complets gagnés. 1er en haut. Pointez le graphique pour voir une session.`
      : "Son % de jeux gagnés et son % de sets complets gagnés depuis le début de la ligue, après chacune de ses sessions. Au-dessus de 50 %, il en gagne plus qu'il n'en perd. Pointez le graphique pour voir une session.";
    // In %, every session; by rank, only the sessions after which the player was ranked.
    const points = byRank ? allPoints.filter((p) => p.ranks.ranked) : allPoints;
    if (!points.length) {
      svg.selectAll('*').remove();
      svg.attr('height', 0);
      tooltip.hide();
      legend.hidden = true;
      message.hidden = false;
      message.textContent = `Pas encore de rang : il apparaîtra après sa ${Format.ordinal(minSessions, true)} session (${Format.plural(n, 'session jouée', 'sessions jouées')}). Choisissez « Valeur en % » pour voir ses pourcentages.`;
      return;
    }
    legend.hidden = false;
    message.hidden = true;
    message.textContent = '';
    const series = byRank
      ? [{ key: 'gamesRank', color: Charts.COLORS[0] }, { key: 'setsRank', color: Charts.COLORS[1] }]
      : [{ key: 'gamesPct', color: Charts.COLORS[0] }, { key: 'fullSetPct', color: Charts.COLORS[1] }];
    const valueOf = (p, s) => p.ranks[s.key];

    const width = Math.max(280, area.clientWidth);
    const height = Math.max(268, Math.min(388, Math.round(width * 0.42) + 28));
    const top = 12, bottom = height - 58; // under the plot: the session numbers, then the months
    let y, ticks, format;
    if (byRank) {
      // 1st at the top, down to the number of ranked players.
      const lowest = Math.max(2, d3.max(points, (p) => p.ranks.rankedCount));
      y = d3.scaleLinear([1, lowest], [top, bottom - 10]);
      const every = Math.max(1, Math.ceil(18 / ((bottom - 10 - top) / (lowest - 1))));
      ticks = d3.range(1, lowest + 1).filter((t) => (t - 1) % every === 0);
      format = (rank) => Format.ordinal(rank);
    } else {
      // Scale fitted to the values, in tens (or twenties), always including the 50 % line.
      const values = points.flatMap((p) => series.map((s) => valueOf(p, s))).filter((v) => v != null);
      const low = Math.max(0, Math.min(50, d3.min(values)) - 2), high = Math.min(100, Math.max(50, d3.max(values)) + 2);
      const step = Math.ceil(high / 10) - Math.floor(low / 10) > 6 ? 20 : 10;
      const from = Math.max(0, Math.floor(low / step) * step), to = Math.min(100, Math.ceil(high / step) * step);
      y = d3.scaleLinear([from, to], [bottom - 6, top]);
      ticks = d3.range(from, to + 1, step);
      format = (v) => `${v} %`;
    }
    const last = points[points.length - 1].ranks;
    Charts.resetSvg(svg, width, height, byRank
      ? `Rang de ${profile.name} aux pourcentages après chacune de ses sessions : ${Format.ordinal(last.gamesRank)} au % de jeux et ${Format.ordinal(last.setsRank)} au % de sets après sa dernière session.`
      : `% de jeux et % de sets complets gagnés par ${profile.name} après chacune de ses sessions : ${Format.percent(last.gamesPct)} de jeux et ${Format.percent(last.fullSetPct)} de sets après sa dernière session.`);

    // Same session axis in both views (1 to n), so that switching does not move the points.
    // There is no "Départ" here: a month that starts before session 1 is shown at session 1.
    const frame = Charts.drawFrame(svg, {
      width, height, top, bottom, y, yTicks: ticks, yFormat: format,
      xDomain: n === 1 ? [0, 2] : [1, n], xInset: 8,
      xTickCount: (f) => Math.max(2, Math.min(n, Math.floor((width - f.left - f.right) / 34))),
      xTickFormat: (v) => (Number.isInteger(v) && v >= 1 && v <= n ? String(v) : ''),
      dates: profile.sessions.map((s) => s.date), monthAxisStart: n === 1 ? 0 : 1
    });
    const { x } = frame;
    if (!byRank) Charts.referenceLine(svg, frame, y(50), 'tn-mark');
    const firstRanked = points[0].x;
    if (byRank && firstRanked > 1 && x(firstRanked) - x(1) >= 70) {
      svg.append('g').attr('class', 'tn-not-ranked-yet').append('text').attr('class', 'tn-ref-label')
        .attr('x', (x(1) + x(firstRanked)) / 2 - 4).attr('y', (top + bottom) / 2).attr('text-anchor', 'middle').text('Pas encore classé');
    }

    svg.append('g').attr('class', 'tn-series').selectAll('path').data(series).join('path')
      .attr('d', (s) => d3.line().defined((p) => valueOf(p, s) != null).x((p) => x(p.x)).y((p) => y(valueOf(p, s)))(points))
      .style('fill', 'none').style('stroke', (s) => s.color).style('stroke-width', 2).style('stroke-linejoin', 'round');
    // Squares for sets, larger than the circles for games: when both values meet,
    // a blue circle shows inside an orange square. Smaller marks when sessions are close together.
    const crowded = n > 1 && (x(n) - x(1)) / (n - 1) < 18;
    const half = crowded ? 4.5 : 6, radius = crowded ? 3 : 4, grow = 1.5;
    const squares = svg.append('g').attr('class', 'tn-squares').selectAll('rect').data(points.filter((p) => valueOf(p, series[1]) != null)).join('rect')
      .attr('rx', 1.5).style('fill', Charts.COLORS[1]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);
    const circles = svg.append('g').attr('class', 'tn-circles').selectAll('circle').data(points.filter((p) => valueOf(p, series[0]) != null)).join('circle')
      .attr('cx', (p) => x(p.x)).attr('cy', (p) => y(valueOf(p, series[0])))
      .style('fill', Charts.COLORS[0]).style('stroke', 'var(--color-panel)').style('stroke-width', 2);
    // The marks of the session under the pointer are drawn larger.
    const mark = (current) => {
      circles.attr('r', (p) => (p === current ? radius + grow : radius));
      squares.each(function (p) {
        const h = p === current ? half + grow : half;
        d3.select(this).attr('x', x(p.x) - h).attr('y', y(valueOf(p, series[1])) - h).attr('width', 2 * h).attr('height', 2 * h);
      });
    };
    mark(null);

    const rankText = (rank, count) => (rank ? `${Format.ordinal(rank)} sur ${count}` : 'pas encore classé');
    Charts.followPointer(svg, frame, {
      nearest: (px) => points.reduce((a, p) => (Math.abs(x(p.x) - px) < Math.abs(x(a.x) - px) ? p : a)).x,
      show(position, event) {
        const p = points.find((q) => q.x === position);
        mark(p);
        const r = p.ranks;
        const lines = [`Session ${p.x} · ${Format.shortDate(p.session.date)}`];
        for (const [what, pct, rank] of [['jeux', r.gamesPct, r.gamesRank], ['sets', r.fullSetPct, r.setsRank]]) {
          const pctText = pct == null ? 'aucun set complet' : Format.percent(pct);
          lines.push(byRank ? `% de ${what} : ${rankText(rank, r.rankedCount)} (${pctText})` : `% de ${what} : ${pctText} · ${rankText(rank, r.rankedCount)}`);
        }
        // Ranks also move when others play: on the last point, today's rank is added if it changed.
        if (byRank && p === points[points.length - 1] && today && today.ranked
            && (today.rank !== r.gamesRank || today.setsRank !== r.setsRank || rankedToday !== r.rankedCount)) {
          lines.push(`Aujourd'hui : ${Format.ordinal(today.rank)} aux jeux, ${Format.ordinal(today.setsRank)} aux sets, sur ${rankedToday}`);
        }
        tooltip.showBeside(event, lines, height);
      },
      hide() { tooltip.hide(); mark(null); }
    });
  }
  return draw;
}
