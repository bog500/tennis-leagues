/* Every number shown on the site is computed here, from config.json and the two CSV files.
   Nothing in this file touches the page.

   A session is one row of the sheet with 4 players. Each session has two sides, "a" and "b".
   A side holds its two players and its results seen from its own side (its own games first). */

const Stats = (() => {
  const clean = (text) => String(text ?? '').trim();
  // Names are matched without case or extra spaces.
  const nameKey = (text) => clean(text).split(/\s+/).join(' ').toLowerCase();
  const byFrenchName = (a, b) => a.localeCompare(b, 'fr');
  // Percentage with 2 decimals, or null when nothing was played.
  const percent = (won, played) => (played > 0 ? Math.round((10000 * won) / played) / 100 : null);
  const hundredth = (value) => Math.round(100 * value) / 100;
  // A partial set or a tie counts as half a win.
  const outcome = (own, other) => (own > other ? 1 : own === other ? 0.5 : 0);

  // "6-3" → [6, 3]; anything else → null.
  function parseScore(text) {
    const m = clean(text).match(/^(\d+)\s*-\s*(\d+)$/);
    return m ? [Number(m[1]), Number(m[2])] : null;
  }

  // The two sides of a session, each with its opponent.
  const sidesOf = (session) => [[session.a, session.b], [session.b, session.a]];

  function readSettings(config) {
    return {
      startPoints: config.points.start,               // every player starts with these points
      pointsPerSet: config.points.pointsPerSet,       // points at stake in one full set ("K")
      scale: config.points.scale,                     // strength gap that gives the stronger team about 91 %
      marginBonusPerGame: config.points.marginBonusPerGame, // bonus per game of margin beyond the first
      partialSetWeight: config.points.partialSetWeight,     // a partial set counts this much of a full set
      minSessions: config.ranking.minimumSessions,          // sessions needed to get a rank
      minDuoSessions: config.ranking.minimumDuoSessions     // sessions together needed to list a duo
    };
  }

  // Chance that a team of strength a wins a set against a team of strength b (Elo formula).
  function setChance(settings, a, b) {
    return 1 / (1 + Math.pow(10, (b - a) / settings.scale));
  }

  // Points won by beating an equal team by this many games (used in the explanation of the system).
  function equalTeamGain(settings, margin) {
    return Math.round(settings.pointsPerSet * (1 + settings.marginBonusPerGame * (margin - 1)) * 0.5);
  }

  // ---- Sessions ----

  function makeSide(players, fullSets, partial) {
    const sets = fullSets.filter(Boolean);
    return {
      players,                                   // [{ name, id }, { name, id }]
      fullSets,                                  // [set 1, set 2] from this side, null when not played
      partial,                                   // partial set from this side, or null
      setsWon: sets.filter(([own, other]) => own > other).length,
      partialResult: partial ? outcome(partial[0], partial[1]) : null,
      gamesWon: sets.reduce((total, set) => total + set[0], 0) + (partial ? partial[0] : 0),
      gamesLost: sets.reduce((total, set) => total + set[1], 0) + (partial ? partial[1] : 0)
    };
  }
  const flip = (set) => (set ? [set[1], set[0]] : null);

  // One session per sheet row with 4 players; singles rows are ignored.
  function readSessions(scoreRows, playerRows) {
    // PlayerId of each name (player.csv). A name without one uses itself as its ID.
    const idByName = new Map();
    for (const row of playerRows) {
      const name = clean(row.Name), id = clean(row.PlayerId);
      if (name && id && !idByName.has(nameKey(name))) idByName.set(nameKey(name), id);
    }
    const player = (name) => ({ name, id: idByName.get(nameKey(name)) || name });

    const sessions = [];
    for (const row of scoreRows) {
      const teamA = [row['Team A Player 1'], row['Team A Player 2']].map(clean).filter(Boolean);
      const teamB = [row['Team B Player 1'], row['Team B Player 2']].map(clean).filter(Boolean);
      if (!clean(row.Date) || teamA.length !== 2 || teamB.length !== 2) continue;
      const fullSets = [parseScore(row['Full Set 1 Score']), parseScore(row['Full Set 2 Score'])];
      const partial = parseScore(row['Partial Set Score']);
      sessions.push({
        number: sessions.length + 1,
        date: clean(row.Date),
        setsPlayed: fullSets.filter(Boolean).length,
        partialPlayed: Boolean(partial),
        a: makeSide(teamA.map(player), fullSets, partial),
        b: makeSide(teamB.map(player), fullSets.map(flip), flip(partial))
      });
    }

    // One PlayerId keeps one name: the spelling used most in the sheet (the latest one on a tie),
    // so that a single typo does not show up as another player.
    const spellings = new Map(); // id → Map(name → count)
    for (const session of sessions) {
      for (const p of [...session.a.players, ...session.b.players]) {
        const counts = spellings.get(p.id) ?? new Map();
        counts.set(p.name, (counts.get(p.name) ?? 0) + 1);
        spellings.set(p.id, counts);
      }
    }
    const nameOf = new Map([...spellings].map(([id, counts]) => [id, [...counts].reduce((best, c) => (c[1] >= best[1] ? c : best))[0]]));
    for (const session of sessions) {
      for (const side of [session.a, session.b]) {
        for (const p of side.players) p.name = nameOf.get(p.id);
        side.label = side.players.map((p) => p.name).join(' / ');
      }
    }
    return sessions;
  }

  // ---- Points (Elo-like rating, set by set) ----

  // Goes through the sessions in sheet order. Adds to each side its strength at the start of the
  // session and the points it won or lost, and returns one history line per player and session.
  function computeRatings(sessions, settings) {
    const current = new Map();
    const pointsOf = (name) => current.get(name) ?? settings.startPoints;
    const history = [];
    for (const session of sessions) {
      // Team strength = average of its two players at the start of the session.
      const strength = (side) => (pointsOf(side.players[0].name) + pointsOf(side.players[1].name)) / 2;
      const strengthA = strength(session.a), strengthB = strength(session.b);
      const chanceA = setChance(settings, strengthA, strengthB);

      let changeA = 0, setsWonA = 0, setsWonB = 0;
      for (const [x, y] of session.a.fullSets.filter(Boolean)) {
        const wonA = x > y ? 1 : 0;
        if (wonA) setsWonA++; else setsWonB++;
        const marginBonus = 1 + settings.marginBonusPerGame * (Math.max(1, Math.abs(x - y)) - 1);
        changeA += settings.pointsPerSet * marginBonus * (wonA - chanceA);
      }
      if (session.a.partial) {
        changeA += settings.pointsPerSet * settings.partialSetWeight * (session.a.partialResult - chanceA);
      }

      // The history keeps values to the hundredth; the running points stay exact.
      const newPoints = [];
      for (const [side, opponents, change, chance, setsWon, setsLost] of [
        [session.a, session.b, changeA, chanceA, setsWonA, setsWonB],
        [session.b, session.a, -changeA, 1 - chanceA, setsWonB, setsWonA]
      ]) {
        const lines = side.players.map((p, i) => {
          const before = pointsOf(p.name);
          newPoints.push([p.name, before + change]);
          return {
            session: session.number, date: session.date, name: p.name,
            partner: side.players[1 - i].name, opponents: opponents.label,
            chance: hundredth(100 * chance), setsWon, setsLost,
            before: hundredth(before), change: hundredth(change), after: hundredth(before + change)
          };
        });
        // Shown in the sessions table: the team's strength and the points it won or lost, rounded.
        side.strength = Math.round((lines[0].before + lines[1].before) / 2);
        side.pointsChange = Math.round(lines[0].change);
        history.push(...lines);
      }
      for (const [name, points] of newPoints) current.set(name, points);
    }
    return history;
  }

  // Points ranking: each player's points after their last session. The rank uses the points to the
  // hundredth; the numbers are rounded to whole points for display.
  function pointsRanking(history, settings) {
    const byPlayer = new Map();
    for (const h of history) {
      // Peak and lowest include the starting points.
      const p = byPlayer.get(h.name) ?? { name: h.name, sessions: 0, peak: settings.startPoints, lowest: settings.startPoints, peakDate: null, lowestDate: null };
      p.sessions++;
      p.points = h.after;
      p.lastChange = h.change;
      // Date of the first session where the peak or the lowest was reached (none: the starting points).
      if (h.after > p.peak) { p.peak = h.after; p.peakDate = h.date; }
      if (h.after < p.lowest) { p.lowest = h.after; p.lowestDate = h.date; }
      byPlayer.set(h.name, p);
    }
    const rows = [...byPlayer.values()].map((p) => ({ ...p, ranked: p.sessions >= settings.minSessions }));
    rows.sort((x, y) => (y.ranked - x.ranked) || (y.points - x.points));
    let rank = 0;
    return rows.map((p) => ({
      rank: p.ranked ? ++rank : null, name: p.name,
      points: Math.round(p.points), lastChange: Math.round(p.lastChange),
      peak: Math.round(p.peak), peakDate: p.peakDate, lowest: Math.round(p.lowest), lowestDate: p.lowestDate,
      sessions: p.sessions, ranked: p.ranked
    }));
  }

  // ---- Percentages ----

  // Adds one side's results to a running total (a player or a duo).
  function addResults(total, session, side, opponents) {
    total.sessions++;
    total.setsPlayed += session.setsPlayed;
    total.setsWon += side.setsWon;
    if (session.partialPlayed) {
      total.partialsPlayed++;
      total.partialsWon += side.partialResult;
      if (side.partialResult === 1) total.partialWins++;
      else if (side.partialResult === 0) total.partialLosses++;
      else total.partialTies++;
    }
    total.gamesWon += side.gamesWon;
    total.gamesPlayed += side.gamesWon + opponents.gamesWon;
  }
  const emptyTotal = (fields) => ({ ...fields, sessions: 0, setsPlayed: 0, setsWon: 0, partialsPlayed: 0, partialsWon: 0, partialWins: 0, partialLosses: 0, partialTies: 0, gamesWon: 0, gamesPlayed: 0 });
  const withPercentages = (t) => ({
    ...t,
    gamesPct: percent(t.gamesWon, t.gamesPlayed),
    fullSetPct: percent(t.setsWon, t.setsPlayed),
    partialSetPct: percent(t.partialsWon, t.partialsPlayed)
  });

  // Percentage ranking over a list of sessions: ranked by % of games won, with the rank by
  // % of full sets won as well. Used for the table and for each player's rank over time.
  function percentRanking(sessions, minSessions) {
    const byPlayer = new Map();
    for (const session of sessions) {
      for (const [side, opponents] of sidesOf(session)) {
        for (const p of side.players) {
          const total = byPlayer.get(p.name) ?? emptyTotal({ name: p.name });
          addResults(total, session, side, opponents);
          byPlayer.set(p.name, total);
        }
      }
    }
    const rows = [...byPlayer.values()].map((t) => ({ ...withPercentages(t), ranked: t.sessions >= minSessions }));
    const gamesRatio = (r) => r.gamesWon / r.gamesPlayed;
    const setsRatio = (r) => (r.setsPlayed > 0 ? r.setsWon / r.setsPlayed : -1);
    rows.sort((x, y) => (y.ranked - x.ranked) || (gamesRatio(y) - gamesRatio(x)) || (y.sessions - x.sessions));
    let rank = 0;
    for (const r of rows) { r.rank = r.ranked ? ++rank : null; r.setsRank = null; }
    // Rank by % of full sets, among the same ranked players (ties: % of games, then sessions).
    rows.filter((r) => r.ranked)
      .sort((x, y) => (setsRatio(y) - setsRatio(x)) || (gamesRatio(y) - gamesRatio(x)) || (y.sessions - x.sessions))
      .forEach((r, i) => { r.setsRank = i + 1; });
    return rows;
  }

  // Each player's percentage ranks right after each of their sessions.
  function percentRankHistory(sessions, minSessions) {
    const lines = [];
    sessions.forEach((session, k) => {
      const ranking = percentRanking(sessions.slice(0, k + 1), minSessions);
      const rankedCount = ranking.filter((r) => r.ranked).length;
      for (const p of [...session.a.players, ...session.b.players]) {
        const r = ranking.find((x) => x.name === p.name);
        lines.push({
          session: session.number, name: p.name, ranked: r.ranked, rankedCount,
          gamesRank: r.rank, setsRank: r.setsRank, gamesPct: r.gamesPct, fullSetPct: r.fullSetPct
        });
      }
    });
    return lines;
  }

  // A pair of partners, always written in the same order: "Carl & Val".
  const duoLabel = (names) => [...names].sort(byFrenchName).join(' & ');

  // How many sessions each pair of partners played together: Map("Carl & Val" → 3).
  function partnerCounts(sessions) {
    const counts = new Map();
    for (const session of sessions) {
      for (const side of [session.a, session.b]) {
        const label = duoLabel(side.players.map((p) => p.name));
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    return counts;
  }

  // Pairs of partners who played together at least the minimum number of sessions.
  function duoRanking(sessions, minDuoSessions) {
    const byDuo = new Map();
    for (const session of sessions) {
      for (const [side, opponents] of sidesOf(session)) {
        const names = side.players.map((p) => p.name).sort(byFrenchName);
        const label = duoLabel(names);
        const total = byDuo.get(label) ?? emptyTotal({ label, names });
        addResults(total, session, side, opponents);
        byDuo.set(label, total);
      }
    }
    return [...byDuo.values()]
      .filter((t) => t.sessions >= minDuoSessions)
      .sort((x, y) => (y.sessions - x.sessions) || (y.gamesWon / y.gamesPlayed - x.gamesWon / x.gamesPlayed))
      .map(withPercentages);
  }

  // ---- The whole league ----

  function computeLeague(config, scoreRows, playerRows) {
    const settings = readSettings(config);
    const sessions = readSessions(scoreRows, playerRows);
    const history = computeRatings(sessions, settings);
    const points = pointsRanking(history, settings);
    const percentages = percentRanking(sessions, settings.minSessions);
    const duos = duoRanking(sessions, settings.minDuoSessions);

    // Every player in order of first appearance, with their PlayerId.
    const idByName = new Map();
    for (const session of sessions) {
      for (const p of [...session.a.players, ...session.b.players]) if (!idByName.has(p.name)) idByName.set(p.name, p.id);
    }

    const leader = percentages.find((r) => r.ranked);
    const pointsLeader = points.find((r) => r.ranked);
    const mostRegular = percentages.reduce((best, r) => (!best || r.sessions > best.sessions ? r : best), null);
    const latest = sessions.reduce((best, s) => ((Format.parseDate(s.date)?.key ?? 0) > (Format.parseDate(best)?.key ?? 0) ? s.date : best), '');
    const duosFormed = partnerCounts(sessions).size;

    return {
      config, settings, sessions, history, points, percentages, duos, idByName,
      percentRankHistory: () => percentRankHistory(sessions, settings.minSessions),
      summary: {
        sessions: sessions.length,
        players: percentages.length,
        duosFormed,
        fullSets: sessions.reduce((total, s) => total + s.setsPlayed, 0),
        partialSets: sessions.reduce((total, s) => total + (s.partialPlayed ? 1 : 0), 0),
        games: sessions.reduce((total, s) => total + s.a.gamesWon + s.b.gamesWon, 0),
        latestDate: latest,
        leader, pointsLeader, mostRegular
      }
    };
  }

  // ---- One player ----

  // Everything the player page shows. "requested" is the PlayerId from the address (or a name).
  function playerProfile(league, requested) {
    const players = [...league.idByName].map(([name, id]) => ({ name, id }));
    const player = players.find((p) => p.id === requested) || players.find((p) => p.name === requested);
    if (!player) return null;
    const { settings } = league;
    const historyBySession = new Map(league.history.filter((h) => h.name === player.name).map((h) => [h.session, h]));

    // The player's sessions, seen from their side.
    const sessions = [];
    for (const session of league.sessions) {
      const sides = sidesOf(session).find(([side]) => side.players.some((p) => p.name === player.name));
      if (!sides) continue;
      const [side, opponents] = sides;
      const h = historyBySession.get(session.number);
      const sets = side.fullSets.filter(Boolean);
      sessions.push({
        index: sessions.length + 1, number: session.number, date: session.date,
        partner: side.players.find((p) => p.name !== player.name),
        opponents: opponents.players, opponentsLabel: opponents.label,
        fullSets: side.fullSets, sets, partial: side.partial,
        set1: Format.score(side.fullSets[0]), set2: Format.score(side.fullSets[1]), partialText: Format.score(side.partial),
        setsWon: side.setsWon, setsLost: sets.filter(([own, other]) => own < other).length,
        gamesWon: side.gamesWon, gamesLost: side.gamesLost,
        strength: side.strength, opponentStrength: opponents.strength,
        chance: h.chance, change: h.change, before: h.before, after: h.after
      });
    }

    // Results with each partner and against each opponent.
    function resultsBy(peopleOf) {
      const byName = new Map();
      for (const s of sessions) {
        for (const person of peopleOf(s)) {
          const r = byName.get(person.name) ?? { name: person.name, id: person.id, sessions: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0, points: 0 };
          r.sessions++; r.setsWon += s.setsWon; r.setsLost += s.setsLost; r.gamesWon += s.gamesWon; r.gamesLost += s.gamesLost; r.points += s.change;
          byName.set(person.name, r);
        }
      }
      return [...byName.values()].map((r) => ({
        ...r,
        setsPct: percent(r.setsWon, r.setsWon + r.setsLost),
        gamesPct: percent(r.gamesWon, r.gamesWon + r.gamesLost),
        points: Math.round(r.points)
      })).sort((x, y) => (y.sessions - x.sessions) || (y.points - x.points));
    }
    const partners = resultsBy((s) => [s.partner]);
    const opponents = resultsBy((s) => s.opponents);

    return {
      name: player.name, id: player.id, settings,
      pointsRow: league.points.find((r) => r.name === player.name) || null,
      percentRow: league.percentages.find((r) => r.name === player.name) || null,
      rankedByPoints: league.points.filter((r) => r.ranked).length,
      rankedByPercent: league.percentages.filter((r) => r.ranked).length,
      sessions, partners, opponents,
      facts: playerFacts(sessions, partners, opponents, settings)
    };
  }

  // The "highlights" of a player page.
  function playerFacts(sessions, partners, opponents, settings) {
    const first = (list, isBetter) => (list.length ? list.reduce((best, x) => (isBetter(x, best) ? x : best)) : null);
    const average = (values) => (values.length ? values.reduce((t, v) => t + v, 0) / values.length : null);

    // Every full set in order, for streaks, upsets and close sets.
    const sets = sessions.flatMap((s) => s.sets.map((set) => ({ session: s, set, won: set[0] > set[1] })));
    let run = 0, runWon = null, longestWon = 0, longestLost = 0;
    for (const s of sets) {
      if (s.won === runWon) run++; else { runWon = s.won; run = 1; }
      if (runWon) longestWon = Math.max(longestWon, run); else longestLost = Math.max(longestLost, run);
    }
    const won = sets.filter((s) => s.won);
    const close = sets.filter((s) => Math.abs(s.set[0] - s.set[1]) <= 2);
    const enoughTogether = partners.filter((p) => p.sessions >= settings.minDuoSessions && p.setsPct != null);

    return {
      best: first(sessions, (s, best) => s.change > best.change),
      worst: first(sessions, (s, best) => s.change < best.change),
      upset: first(won, (s, best) => s.session.chance < best.session.chance), // set won with the lowest chance
      currentRun: run, currentRunWon: runWon, longestWon, longestLost,
      setsTotal: sets.length, setsWon: won.length,
      expectedSets: sets.reduce((total, s) => total + s.session.chance / 100, 0),
      closeWon: close.filter((s) => s.won).length, closeLost: close.filter((s) => !s.won).length,
      bagelsWon: sets.filter((s) => s.set[0] === 6 && s.set[1] === 0).length,
      bagelsLost: sets.filter((s) => s.set[0] === 0 && s.set[1] === 6).length,
      sessionsUp: sessions.filter((s) => s.change > 0).length,
      sessionsDown: sessions.filter((s) => s.change < 0).length,
      mostFrequentPartner: partners[0] || null,
      bestPartner: first(enoughTogether, (p, best) => ((p.setsPct - best.setsPct) || (p.setsWon - best.setsWon) || (p.points - best.points)) > 0),
      nemesis: first(opponents, (p, best) => p.points < best.points),
      favouriteVictim: first(opponents, (p, best) => p.points > best.points),
      averageStrength: average(sessions.map((s) => s.strength)),
      averageOpponentStrength: average(sessions.map((s) => s.opponentStrength))
    };
  }

  // ---- Trend line ----

  // Smoothed curve through a player's points (local regression, "LOESS"). Around each session, a small
  // straight line is fitted to the nearby sessions, the closest ones counting the most (tricube weights).
  // The curve follows the ups and downs of the season without the noise of each session, and its local
  // slope gives the current direction in points per session.
  const TREND_NEIGHBOURS = 0.4; // share of the points used around each session (at least 5 points)
  function smoothTrend(points) {
    const q = Math.min(points.length, Math.max(5, Math.round(points.length * TREND_NEIGHBOURS)));
    function fitAt(x0) {
      const reach = points.map((p) => Math.abs(p.x - x0)).sort((a, b) => a - b)[q - 1] * 1.0001 || 1;
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const p of points) {
        const u = Math.abs(p.x - x0) / reach;
        if (u >= 1) continue;
        const w = (1 - u ** 3) ** 3;
        sw += w; sx += w * p.x; sy += w * p.y; sxx += w * p.x * p.x; sxy += w * p.x * p.y;
      }
      const mx = sx / sw, my = sy / sw, vx = sxx / sw - mx * mx;
      const slope = vx > 1e-9 ? (sxy / sw - mx * my) / vx : 0;
      return { y: my + slope * (x0 - mx), slope };
    }
    const last = points[points.length - 1].x;
    return {
      valueAt: (x) => fitAt(x).y,
      slopeAt: (x) => fitAt(x).slope,
      curve: d3.range(0, last + 1).map((x) => ({ x, y: fitAt(x).y }))
    };
  }

  return { computeLeague, playerProfile, smoothTrend, equalTeamGain, setChance, duoLabel, partnerCounts };
})();
