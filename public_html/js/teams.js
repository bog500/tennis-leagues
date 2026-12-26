/* Suggesting teams for a session night. Nothing in this file touches the page.

   A lineup places the attending players on courts of 4: on each court, team A (2 players) plays
   team B (2 players). It is a flat list of player numbers: court 1 is positions 0-3 (0-1 team A,
   2-3 team B), court 2 is positions 4-7, and so on.

   Two goals, mixed by the "new duos" weight w (0 to 1):
   - close matches ("closeness"): the sum over courts of (chance of team A − 50 %)², as small as possible;
   - new duos ("repeats"): the sum over teams of the sessions its two players already played together.
   First the two extreme lineups are found: the closest matches, and the newest duos. Each goal is then
   measured on the scale between those two lineups, so that w = 0.5 sits halfway between them.
   At w = 0 only close matches count, at w = 1 only new duos (the other goal only breaks ties). */

const Teams = (() => {
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const SAME = 1e-12; // values closer than this count as equal

  // Small seeded random generator (mulberry32): the same players always get the same suggestion.
  function randomGenerator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const seedFrom = (text) => [...text].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);

  function shuffled(list, random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Every way to split a list (of even length) into pairs.
  function* pairings(items) {
    if (!items.length) { yield []; return; }
    const [first, ...rest] = items;
    for (let k = 0; k < rest.length; k++) {
      const remaining = rest.filter((_, i) => i !== k);
      for (const others of pairings(remaining)) yield [[first, rest[k]], ...others];
    }
  }

  // What the goals need, for a set of players.
  // players: [{ name, points }]; timesTogether(nameA, nameB): sessions they played as partners.
  function prepare(players, timesTogether, settings) {
    const together = players.map((a) => players.map((b) => (a === b ? 0 : timesTogether(a.name, b.name))));
    const strength = (i, j) => (players[i].points + players[j].points) / 2;
    function measure(order) {
      let closeness = 0, repeats = 0;
      for (let c = 0; c < order.length; c += 4) {
        const chance = Stats.setChance(settings, strength(order[c], order[c + 1]), strength(order[c + 2], order[c + 3]));
        closeness += (chance - 0.5) ** 2;
        repeats += together[order[c]][order[c + 1]] + together[order[c + 2]][order[c + 3]];
      }
      return { closeness, repeats };
    }
    return { together, strength, measure };
  }

  // A is better than B: smaller first value, or equal first value and smaller second value.
  const better = (a, b) => a[0] < b[0] - SAME || (Math.abs(a[0] - b[0]) <= SAME && a[1] < b[1] - SAME);

  // Up to 12 players: every lineup is measured once (155,925 for 12 players) and kept, so that
  // the best one for any weight is found by reading the list again.
  function everyLineup(n, measure) {
    const orders = [], closeness = [], repeats = [];
    for (const duos of pairings(range(n))) {
      for (const matches of pairings(range(duos.length))) {
        const order = matches.flatMap(([x, y]) => [...duos[x], ...duos[y]]);
        const m = measure(order);
        orders.push(order); closeness.push(m.closeness); repeats.push(m.repeats);
      }
    }
    return {
      best(keyOf) {
        let best = 0, bestKey = keyOf(closeness[0], repeats[0]);
        for (let i = 1; i < orders.length; i++) {
          const key = keyOf(closeness[i], repeats[i]);
          if (better(key, bestKey)) { best = i; bestKey = key; }
        }
        return orders[best];
      }
    };
  }

  // More players: from many random lineups, swap two players as long as it helps; keep the best.
  // Each search starts the random numbers again from the same seed, so the same request always
  // gives the same lineup.
  function localSearch(n, measure, seed) {
    return {
      best(keyOf) {
        const random = randomGenerator(seed);
        const keyOfOrder = (order) => { const m = measure(order); return keyOf(m.closeness, m.repeats); };
        let best = null, bestKey = null;
        for (let start = 0; start < 150; start++) {
          const order = shuffled(range(n), random);
          let key = keyOfOrder(order), improved = true;
          while (improved) {
            improved = false;
            for (let i = 0; i < n; i++) {
              for (let j = i + 1; j < n; j++) {
                if (i >> 1 === j >> 1) continue; // same team: nothing changes
                [order[i], order[j]] = [order[j], order[i]];
                const k = keyOfOrder(order);
                if (better(k, key)) { key = k; improved = true; } else [order[i], order[j]] = [order[j], order[i]];
              }
            }
          }
          if (!best || better(key, bestKey)) { best = [...order]; bestKey = key; }
        }
        return best;
      }
    };
  }

  // Same lineup, easier to read: the strongest court first, and on each court the stronger team as team A.
  function tidy(order, strength) {
    const courts = [];
    for (let c = 0; c < order.length; c += 4) {
      let [a, b] = [order.slice(c, c + 2), order.slice(c + 2, c + 4)];
      if (strength(b[0], b[1]) > strength(a[0], a[1])) [a, b] = [b, a];
      courts.push([...a, ...b]);
    }
    const total = (court) => strength(court[0], court[1]) + strength(court[2], court[3]);
    return courts.sort((x, y) => total(y) - total(x)).flat();
  }

  // The work for one set of players is kept, so that moving the slider only re-reads it.
  let last = { key: null };
  function prepared(players, timesTogether, settings) {
    const key = JSON.stringify([players, settings.scale, players.map((a) => players.map((b) => timesTogether(a.name, b.name)))]);
    if (last.key !== key) {
      const n = players.length;
      const tools = prepare(players, timesTogether, settings);
      const seed = seedFrom(players.map((p) => p.name).join('|'));
      const search = n <= 12 ? everyLineup(n, tools.measure) : localSearch(n, tools.measure, seed);
      // The two extremes: the closest matches (fewest repeats on a tie), and the newest duos.
      const closest = tools.measure(search.best((c, r) => [c, r]));
      const newest = tools.measure(search.best((c, r) => [r, c]));
      last = { key, tools, search, closest, newest };
    }
    return last;
  }

  // The suggested lineup for these players (null unless their number is a multiple of 4).
  function suggest(players, timesTogether, settings, newDuosWeight) {
    if (!players.length || players.length % 4) return null;
    const { tools, search, closest, newest } = prepared(players, timesTogether, settings);
    // Each goal on the scale between the two extreme lineups (1 when they do not conflict).
    const closenessScale = newest.closeness - closest.closeness || 1;
    const repeatsScale = closest.repeats - newest.repeats || 1;
    const w = newDuosWeight;
    const order = search.best((c, r) => {
      const close = (c - closest.closeness) / closenessScale, repeats = (r - newest.repeats) / repeatsScale;
      return [(1 - w) * close + w * repeats, close + repeats];
    });
    return tidy(order, tools.strength);
  }

  // Each court of a lineup, for display: the teams, their strength, how often each duo played
  // together, and the chance of each team winning a set.
  function describe(order, players, timesTogether, settings) {
    const { together, strength } = prepare(players, timesTogether, settings);
    const courts = [];
    for (let c = 0; c < order.length; c += 4) {
      const team = (i, j) => ({ players: [i, j], strength: strength(i, j), together: together[i][j] });
      const a = team(order[c], order[c + 1]), b = team(order[c + 2], order[c + 3]);
      courts.push({ a, b, chanceA: Stats.setChance(settings, a.strength, b.strength) });
    }
    return courts;
  }

  return { suggest, describe };
})();
