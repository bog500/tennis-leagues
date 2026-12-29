/* Main page: podiums, points ranking and chart, percentage ranking and chart, duos, every session. */

// Colour bands of the percentage chart, in %: leaders from 55 %, average from 45 % to 55 %, far behind under 45 %.
const PERCENT_BANDS = { leadingFrom: 55, behindBelow: 45 };
const BAND_COLORS = { leading: 'var(--status-good)', average: 'var(--status-warning)', behind: 'var(--status-critical)' };

// The band of a percentage (null for an unranked player, shown in grey).
function percentBand(percent, ranked) {
  if (!ranked) return null;
  if (percent >= PERCENT_BANDS.leadingFrom) return 'leading';
  return percent < PERCENT_BANDS.behindBelow ? 'behind' : 'average';
}
const BAND_NAMES = { leading: 'Meneur', average: 'Dans la moyenne', behind: 'Loin derrière' };


Ui.startPage((league) => {
  const { settings, summary } = league;
  const { el } = Ui;

  // ---- Numbers quoted in the text ----

  Ui.showValues({
    latestDate: Format.longDate(summary.latestDate),
    sessions: Format.number(summary.sessions),
    players: Format.number(summary.players),
    duosFormed: Format.number(summary.duosFormed),
    fullSets: Format.number(summary.fullSets),
    partialSets: Format.number(summary.partialSets),
    games: Format.number(summary.games),
    minSessions: Format.number(settings.minSessions),
    leadingFrom: Format.number(PERCENT_BANDS.leadingFrom),
    behindBelow: Format.number(PERCENT_BANDS.behindBelow),
    minDuoSessions: Format.number(settings.minDuoSessions),
    startPoints: Format.points(settings.startPoints),
    scale: Format.number(settings.scale),
    pointsPerSet: Format.number(settings.pointsPerSet),
    marginBonusPct: Format.number(Math.round(settings.marginBonusPerGame * 100)),
    partialWeightPct: Format.number(Math.round(settings.partialSetWeight * 100)),
    gain76: Format.points(Stats.equalTeamGain(settings, 1)),
    gain75: Format.points(Stats.equalTeamGain(settings, 2)),
    gain60: Format.points(Stats.equalTeamGain(settings, 6))
  });

  // ---- Podiums: the top 3 of each ranking, with a gold, silver or bronze medal ----

  const MEDALS = { 1: ['gold', "Médaille d'or"], 2: ['silver', "Médaille d'argent"], 3: ['bronze', 'Médaille de bronze'] };
  // A medal: two ribbons and a disc with the place on it.
  function medal(place) {
    const [kind, label] = MEDALS[place];
    const holder = el('span', `tn-medal tn-medal-${kind}`);
    holder.setAttribute('role', 'img');
    holder.setAttribute('aria-label', label);
    holder.innerHTML = '<svg viewBox="0 0 24 30" aria-hidden="true" focusable="false">' +
      '<path class="tn-medal-ribbon" d="M5 1h5l4.5 10h-5z"/><path class="tn-medal-ribbon tn-medal-ribbon-back" d="M19 1h-5l-4.5 10h5z"/>' +
      `<circle class="tn-medal-disc" cx="12" cy="20" r="8.5"/><circle class="tn-medal-ring" cx="12" cy="20" r="6.2"/><text x="12" y="23.6">${place}</text></svg>`;
    return holder;
  }
  const podiumValue = {
    gamesPct: (p) => [Format.percent(p.value), `${p.row.gamesWon} jeux gagnés sur ${p.row.gamesPlayed}`],
    fullSetPct: (p) => [Format.percent(p.value), `${p.row.setsWon} sets complets gagnés sur ${p.row.setsPlayed}`],
    points: (p) => [Format.points(p.value), null],
    sessions: (p) => [Format.number(p.value), null]
  };
  for (const card of document.querySelectorAll('[data-podium]')) {
    const key = card.dataset.podium;
    const list = card.querySelector('.tn-podium-list');
    const places = summary.podiums[key];
    if (!places.length) { list.replaceWith(el('p', 'tn-message', 'Personne de classé pour le moment.')); continue; }
    for (const p of places) {
      const [text, detail] = podiumValue[key](p);
      const item = el('li', `tn-podium-row tn-podium-place-${p.place}`);
      const name = el('span', 'tn-podium-name');
      name.append(Ui.playerLink(p.name));
      const value = el('span', 'tn-podium-value', text);
      if (detail) value.title = detail;
      item.append(medal(p.place), name, value);
      list.append(item);
    }
  }

  // ---- Points ranking ----

  Ui.sortableTable(document.querySelector('#points-card table'), (r) => {
    const tr = el('tr', r.ranked ? null : 'tn-muted');
    tr.append(
      Ui.rankCell(r.rank), Ui.playerCell(r.name),
      Ui.numberCell(Format.points(r.points)), Ui.signedCell(r.lastChange),
      Ui.pointsWithDateCell(r.peak, r.peakDate), Ui.pointsWithDateCell(r.lowest, r.lowestDate),
      Ui.numberCell(Format.number(r.sessions))
    );
    return tr;
  }, {}).show(league.points);

  // ---- Percentage ranking and duos ----

  const percentCells = (r) => [
    Ui.percentCell(r.gamesPct, r.gamesWon, r.gamesPlayed - r.gamesWon, 0),
    Ui.percentCell(r.fullSetPct, r.setsWon, r.setsPlayed - r.setsWon, 0),
    Ui.percentCell(r.partialSetPct, r.partialWins, r.partialLosses, r.partialTies),
    Ui.numberCell(Format.number(r.sessions)), Ui.numberCell(Format.number(r.gamesPlayed))
  ];

  Ui.sortableTable(document.querySelector('#percent-card table'), (r) => {
    const tr = el('tr', r.ranked ? null : 'tn-muted');
    tr.append(Ui.rankCell(r.rank), Ui.playerCell(r.name), ...percentCells(r));
    return tr;
  }, {}).show(league.percentages);

  Ui.sortableTable(document.querySelector('#duos-card table'), (r) => {
    const tr = el('tr');
    const names = el('td');
    names.append(Ui.playerLinks(r.names.map((name) => ({ name })), ' & '));
    tr.append(names, ...percentCells(r));
    return tr;
  }, {}).show(league.duos);

  // ---- Every session, with a filter by player ----

  // Dates out of order in the sheet are flagged, whatever the sort shown.
  const outOfOrder = new Set();
  let latest = 0;
  for (const s of league.sessions) {
    const key = Format.parseDate(s.date)?.key;
    if (key && key < latest) outOfOrder.add(s.number);
    if (key) latest = Math.max(latest, key);
  }

  let chosenPlayer = null;

  // A team: linked names (the chosen player in bold), its strength in grey, the points it won or lost.
  function teamCell(side) {
    const td = el('td');
    side.players.forEach((p, i) => {
      if (i) td.append(' / ');
      const link = Ui.playerLink(p.name, p.id);
      if (p.name === chosenPlayer) link.classList.add('tn-selected');
      td.append(link);
    });
    const strength = el('span', 'tn-strength', Format.points(side.strength));
    strength.setAttribute('aria-label', `force ${Format.points(side.strength)} points`);
    const change = el('span', `tn-change ${Ui.trendClass(side.pointsChange)}`, Format.signedPoints(side.pointsChange));
    change.setAttribute('aria-label', `${side.pointsChange > 0 ? 'gagné' : side.pointsChange < 0 ? 'perdu' : 'variation'} ${Math.abs(side.pointsChange)} points`);
    td.append(strength, change);
    return td;
  }

  const sessionsTable = Ui.sortableTable(document.querySelector('#sessions-card table'), (s) => {
    const tr = el('tr');
    const date = Ui.cell(Format.shortDate(s.date));
    if (outOfOrder.has(s.number)) {
      const warning = el('span', 'tn-warn', '⚠');
      warning.setAttribute('aria-label', 'date hors ordre, à vérifier');
      date.append(warning);
    }
    tr.append(
      Ui.sessionCell(s.number), date, teamCell(s.a), teamCell(s.b),
      Ui.numberCell(Format.score(s.a.fullSets[0]) || '—'), Ui.numberCell(Format.score(s.a.fullSets[1]) || '—'),
      Ui.numberCell(Format.score(s.a.fullSets[2]) || '—'),
      Ui.numberCell(Format.score(s.a.partial) || '—')
    );
    return tr;
  }, {
    date: (s) => Format.parseDate(s.date)?.key ?? s.date,
    teamA: (s) => s.a.label,
    teamB: (s) => s.b.label,
    set1: (s) => Format.score(s.a.fullSets[0]),
    set2: (s) => Format.score(s.a.fullSets[1]),
    set3: (s) => Format.score(s.a.fullSets[2]),
    partial: (s) => Format.score(s.a.partial)
  });
  const showSessions = () => sessionsTable.show(chosenPlayer
    ? league.sessions.filter((s) => [...s.a.players, ...s.b.players].some((p) => p.name === chosenPlayer))
    : league.sessions);
  showSessions();

  const filter = document.getElementById('session-filter');
  const names = league.percentages.map((r) => r.name).sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
  filter.replaceChildren(new Option('Tous les joueurs', ''), ...names.map((name) => new Option(name, name)));
  filter.addEventListener('change', () => { chosenPlayer = filter.value || null; showSessions(); });

  // ---- Charts ----

  const drawPointsChart = pointsChart(league);
  const drawPercentChart = percentChart(league);
  drawPointsChart();
  drawPercentChart();
  return () => { drawPointsChart(); drawPercentChart(); };
});

// Everyone's points after each session. The legend highlights players: hovering shows one,
// clicking keeps it selected. Returns a function that draws the chart at the current width.
function pointsChart(league) {
  const legend = document.getElementById('points-legend');
  const area = document.getElementById('points-chart');
  const svg = d3.select(area).append('svg').attr('role', 'img');
  const tooltip = Charts.tooltip(area);
  const { startPoints } = league.settings;
  const sessionCount = league.sessions.length;
  const historyBySession = d3.group(league.history, (h) => h.session);
  const historyByPlayer = d3.group(league.history, (h) => h.name);
  const selected = new Set();
  let hovered = null;

  // One line per player, in ranking order: the starting points before their first session,
  // then their points after each session, held until the last session. Ranked players get a colour.
  let colorIndex = 0;
  const players = league.points.map((r) => {
    const history = historyByPlayer.get(r.name);
    const points = [{ x: history[0].session - 1, y: startPoints }, ...history.map((h) => ({ x: h.session, y: h.after }))];
    points.push({ x: sessionCount, y: history[history.length - 1].after });
    return { name: r.name, ranked: r.ranked, points: r.points, line: points, color: r.ranked ? Charts.COLORS[colorIndex++ % Charts.COLORS.length] : Charts.MUTED };
  });

  // Legend: one button per player.
  const buttons = players.map((p) => {
    const button = Ui.el('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    const swatch = Ui.el('span', 'tn-swatch');
    swatch.style.background = p.color;
    button.append(swatch, Ui.el('span', 'tn-legend-name', p.name), Ui.el('span', 'tn-legend-points', Format.points(p.points)));
    button.addEventListener('mouseenter', () => { hovered = p.name; highlight(); });
    button.addEventListener('mouseleave', () => { hovered = null; highlight(); });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) { hovered = p.name; highlight(); } });
    button.addEventListener('blur', () => { hovered = null; highlight(); });
    button.addEventListener('click', () => { if (selected.has(p.name)) selected.delete(p.name); else selected.add(p.name); highlight(); });
    legend.append(button);
    return button;
  });

  // Highlighted players are drawn thicker and on top; the others fade.
  function highlight() {
    const active = new Set(selected);
    if (hovered) active.add(hovered);
    const lines = svg.selectAll('path.tn-line');
    lines.style('opacity', (p) => (active.size === 0 || active.has(p.name) ? 1 : 0.07))
      .style('stroke-width', (p) => (active.has(p.name) ? 3 : 1.75));
    lines.filter((p) => active.has(p.name)).raise();
    players.forEach((p, i) => {
      buttons[i].setAttribute('aria-pressed', String(selected.has(p.name)));
      buttons[i].style.opacity = active.size === 0 || active.has(p.name) ? 1 : 0.35;
    });
  }

  // Tooltip: the selected players' points at this session (played or not), or everyone who played it.
  function tooltipLines(session) {
    const played = historyBySession.get(session) || [];
    const lines = [`Session ${session}${played[0] ? ' · ' + Format.shortDate(played[0].date) : ''}`];
    if (selected.size) {
      const values = [...selected].map((name) => {
        const history = historyByPlayer.get(name) || [];
        const here = history.find((h) => h.session === session);
        const sofar = history.filter((h) => h.session <= session);
        return { name, points: sofar.length ? sofar[sofar.length - 1].after : startPoints, here, notYet: !sofar.length };
      }).sort((a, b) => b.points - a.points);
      for (const v of values) lines.push(`${v.name} : ${Format.points(v.points)} (${v.here ? Format.signedPoints(v.here.change) : v.notYet ? 'pas encore joué' : 'pas joué'})`);
    } else {
      for (const h of [...played].sort((a, b) => b.change - a.change)) lines.push(`${h.name} : ${Format.points(h.after)} (${Format.signedPoints(h.change)})`);
    }
    return lines;
  }

  return function draw() {
    const width = Math.max(280, area.clientWidth);
    const height = Math.max(290, Math.min(450, Math.round(width * 0.55) + 30));
    const bottom = height - 58; // under the plot: the session numbers, then the months
    const ymin = d3.min(players, (p) => d3.min(p.line, (q) => q.y));
    const ymax = d3.max(players, (p) => d3.max(p.line, (q) => q.y));
    const margin = Math.max(10, (ymax - ymin) * 0.05);
    const y = d3.scaleLinear([ymin - margin, ymax + margin], [bottom, 8]).nice();
    const leaders = players.filter((p) => p.ranked).slice(0, 3).map((p) => `${p.name} ${Format.points(p.points)}`).join(', ');
    Charts.resetSvg(svg, width, height, `Évolution des points de ${players.length} joueurs sur ${sessionCount} sessions. En tête : ${leaders}.`);

    const frame = Charts.drawFrame(svg, {
      width, height, top: 8, bottom, y, yTicks: y.ticks(6), yFormat: Format.points,
      xDomain: [0, sessionCount],
      xTickCount: (f) => Math.max(2, Math.min(sessionCount, Math.floor((width - f.left) / 40))),
      xTickFormat: Charts.sessionTick,
      dates: league.sessions.map((s) => s.date), monthAxisStart: 0
    });
    Charts.referenceLine(svg, frame, y(startPoints), 'tn-start');
    const line = d3.line().x((q) => frame.x(q.x)).y((q) => y(q.y)).curve(d3.curveStepAfter);
    // Unranked players first, so that ranked players are drawn over them.
    svg.append('g').attr('class', 'tn-lines').selectAll('path').data([...players].reverse()).join('path')
      .attr('class', 'tn-line').attr('d', (p) => line(p.line)).style('stroke', (p) => p.color);
    Charts.followPointer(svg, frame, {
      nearest: (px) => Math.max(1, Math.min(sessionCount, Math.round(frame.x.invert(px)))),
      show: (session, event) => tooltip.showBeside(event, tooltipLines(session), height),
      hide: () => tooltip.hide()
    });
    highlight();
  };
}

// % of games (or of full sets) won by each player, as bars. Returns a function that draws it.
function percentChart(league) {
  const area = document.getElementById('percent-chart');
  const svg = d3.select(area).append('svg').attr('role', 'img');
  const tooltip = Charts.tooltip(area);
  let measure = 'gamesPct';

  // The two buttons choose the measure; the title and the note follow.
  for (const button of document.querySelectorAll('#percent-chart-card .tn-segment')) {
    button.addEventListener('click', () => {
      measure = button.dataset.measure;
      for (const b of document.querySelectorAll('#percent-chart-card .tn-segment')) b.setAttribute('aria-pressed', String(b === button));
      for (const text of document.querySelectorAll('#percent-chart-card [data-measure-text]')) text.hidden = text.dataset.measureText !== measure;
      draw();
    });
  }

  function draw() {
    const value = (r) => r[measure] ?? 0;
    // Ranked players first, then by the chosen measure.
    const rows = [...league.percentages].sort((a, b) => (b.ranked - a.ranked) || (value(b) - value(a)) || (b.sessions - a.sessions));
    const width = Math.max(260, area.clientWidth);
    const barHeight = 20, step = 28, top = 22, bottom = 4;
    const height = top + rows.length * step + bottom;
    const first = rows[0], last = rows[rows.length - 1];
    const what = measure === 'gamesPct' ? 'Pourcentage de jeux gagnés' : 'Pourcentage de sets complets gagnés';
    Charts.resetSvg(svg, width, height, `${what} pour ${rows.length} joueurs, de ${first.name} (${Format.percent(first[measure])}) à ${last.name} (${Format.percent(last[measure])}).`);

    const row = svg.selectAll('g.tn-row').data(rows).join('g').attr('class', 'tn-row');
    row.append('rect').attr('class', 'tn-hit');
    const names = row.append('text').attr('class', 'tn-name').attr('text-anchor', 'end').attr('dy', '0.35em').text((r) => r.name);
    row.append('rect').attr('class', 'tn-bar').attr('rx', 2);
    const values = row.append('text').attr('class', 'tn-value').attr('dy', '0.35em').text((r) => `${Format.percent(r[measure])} · ${r.sessions} s.`);
    // Room for the longest name on the left and the longest value on the right.
    const left = (d3.max(names.nodes(), (n) => n.getComputedTextLength()) || 60) + 10;
    const right = (d3.max(values.nodes(), (n) => n.getComputedTextLength()) || 80) + 10;
    const x = d3.scaleLinear([0, 100], [left, Math.max(left + 40, width - right)]);

    row.attr('transform', (r, i) => `translate(0,${top + i * step + step / 2})`);
    row.select('.tn-hit').attr('x', 0).attr('y', -step / 2).attr('width', width).attr('height', step);
    names.attr('x', left - 8).attr('y', 0);
    row.select('.tn-bar')
      .attr('x', x(0)).attr('y', -barHeight / 2).attr('height', barHeight)
      .attr('width', (r) => Math.max(0, x(value(r)) - x(0)))
      .style('fill', (r) => BAND_COLORS[percentBand(value(r), r.ranked)] || Charts.MUTED);
    values.attr('x', (r) => x(value(r)) + 6).attr('y', 0);

    // 50 % mark.
    const mark = svg.append('g').attr('class', 'tn-ref');
    mark.append('line').attr('x1', x(50)).attr('x2', x(50)).attr('y1', top - 4).attr('y2', height - bottom)
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    mark.append('text').attr('class', 'tn-ref-label').attr('text-anchor', 'middle').attr('x', x(50)).attr('y', top - 10).text('50 %');

    const show = (event, r) => tooltip.showAbove(event, [
      `${r.name}${r.ranked ? ` · ${BAND_NAMES[percentBand(value(r), true)]}` : ' · non classé'}`,
      `${r.sessions} sessions · ${Format.number(r.gamesWon)} jeux gagnés sur ${Format.number(r.gamesPlayed)}`,
      `Sets complets : ${Format.number(r.setsWon)} sur ${Format.number(r.setsPlayed)} (${Format.percent(r.fullSetPct)})`,
      `Sets partiels : ${Format.number(r.partialsWon)} sur ${Format.number(r.partialsPlayed)} (${Format.percent(r.partialSetPct)})`
    ]);
    row.on('pointerenter', show).on('pointermove', show).on('pointerleave', () => tooltip.hide());
  }
  return draw;
}
