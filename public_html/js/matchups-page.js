/* Team builder page: choose who is attending, see the suggested matches, change the teams. */

const STORAGE_KEY = 'tn-matchups'; // remembers the last choices in this browser

Ui.startPage((league) => {
  const { el } = Ui;
  const { settings } = league;
  Ui.showValues({ startPoints: Format.points(settings.startPoints) });

  // ---- Players and what we remember ----

  const byName = (a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  const leaguePlayers = league.points.map((r) => ({ name: r.name, id: league.idByName.get(r.name), points: r.points })).sort(byName);
  const counts = Stats.partnerCounts(league.sessions);
  const timesTogether = (a, b) => counts.get(Stats.duoLabel([a, b])) ?? 0;

  const saved = load();
  const newcomers = (saved.newcomers || [])
    .filter((name) => !leaguePlayers.some((p) => p.name === name))
    .map((name) => ({ name, id: null, points: settings.startPoints, isNew: true }));
  const allPlayers = () => [...leaguePlayers, ...newcomers];
  const attending = new Set((saved.attending || []).filter((name) => allPlayers().some((p) => p.name === name)));
  const slider = document.getElementById('new-duos');
  slider.value = String(saved.newDuos ?? 0);

  let slots = null;     // current lineup: player names, 4 per court (team A, team A, team B, team B)
  let suggested = null; // the lineup the page suggested, to know whether the teams were changed

  function load() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ attending: [...attending], newcomers: newcomers.map((p) => p.name), newDuos: Number(slider.value) }));
    } catch { /* storage not available: nothing is remembered */ }
  }

  // ---- Choosing who attends ----

  const choices = document.getElementById('player-choices');
  function showChoices() {
    choices.replaceChildren(...allPlayers().map((p) => {
      const label = el('label', 'tn-choice');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = attending.has(p.name);
      box.addEventListener('change', () => {
        if (box.checked) attending.add(p.name); else attending.delete(p.name);
        attendanceChanged();
      });
      label.append(box, el('span', 'tn-choice-name', p.name), el('span', 'tn-choice-points', p.isNew ? 'nouveau' : Format.points(p.points)));
      if (p.isNew) {
        // A newcomer can be taken off the list (a typo, or someone who did not come after all).
        const remove = el('button', 'tn-choice-remove', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Retirer ${p.name} de la liste`);
        remove.addEventListener('click', () => {
          newcomers.splice(newcomers.indexOf(p), 1);
          attending.delete(p.name);
          showChoices();
          attendanceChanged();
        });
        label.append(remove);
      }
      return label;
    }));
  }

  document.getElementById('newcomer-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = document.getElementById('newcomer-name');
    const name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) return;
    // A name already in the list is simply ticked.
    const existing = allPlayers().find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) attending.add(existing.name);
    else {
      newcomers.push({ name, id: null, points: settings.startPoints, isNew: true });
      attending.add(name);
    }
    input.value = '';
    showChoices();
    attendanceChanged();
  });

  document.getElementById('clear-attendance').addEventListener('click', () => {
    attending.clear();
    showChoices();
    attendanceChanged();
  });

  function attendanceChanged() {
    const n = attending.size;
    const count = document.getElementById('attendance-count');
    if (n === 0) count.textContent = 'Aucun joueur coché.';
    else if (n % 4 === 0) count.textContent = `${n} joueurs : ${Format.plural(n / 4, 'terrain')}.`;
    else count.textContent = `${n} joueur${n > 1 ? 's' : ''} : il faut un multiple de 4 (ajoutez-en ${4 - (n % 4)} ou retirez-en ${n % 4}).`;
    save();
    suggest();
  }

  // ---- Suggested lineup ----

  const attendingPlayers = () => allPlayers().filter((p) => attending.has(p.name));

  function suggest() {
    const players = attendingPlayers();
    const order = Teams.suggest(players, timesTogether, settings, Number(slider.value) / 100);
    suggested = order && order.map((i) => players[i].name);
    slots = suggested && [...suggested];
    showLineup();
  }

  // The slider asks for a new suggestion (at most once per frame while it moves).
  let planned = false;
  slider.addEventListener('input', () => {
    document.getElementById('new-duos-value').textContent = slider.value;
    if (planned) return;
    planned = true;
    requestAnimationFrame(() => { planned = false; save(); suggest(); });
  });
  document.getElementById('new-duos-value').textContent = slider.value;

  document.getElementById('suggest-again').addEventListener('click', () => {
    slots = [...suggested];
    showLineup();
  });

  // ---- Showing the matches ----

  const percentText = (chance) => `${Format.number(chance * 100, 1)} %`;
  const roundPercent = (chance) => `${Format.number(chance * 100, 0)} %`;

  function showLineup() {
    const message = document.getElementById('lineup-message');
    const tools = document.getElementById('lineup-tools');
    const courtsBox = document.getElementById('courts');
    if (!slots) {
      message.hidden = false;
      message.textContent = 'Cochez un multiple de 4 joueurs pour voir les matchs proposés.';
      tools.hidden = true;
      courtsBox.replaceChildren();
      return;
    }
    message.hidden = true;
    tools.hidden = false;

    const players = attendingPlayers();
    const index = new Map(players.map((p, i) => [p.name, i]));
    const courts = Teams.describe(slots.map((name) => index.get(name)), players, timesTogether, settings);

    // Summary: the least close match, and how many duos are new.
    const changed = slots.some((name, i) => name !== suggested[i]);
    const leastClose = courts.reduce((worst, c) => (Math.abs(c.chanceA - 0.5) > Math.abs(worst.chanceA - 0.5) ? c : worst));
    const teams = courts.flatMap((c) => [c.a, c.b]);
    const newDuos = teams.filter((t) => t.together === 0).length;
    const favourite = Math.max(leastClose.chanceA, 1 - leastClose.chanceA);
    document.getElementById('lineup-summary').textContent =
      `${changed ? 'Équipes changées à la main. ' : ''}Match le moins serré : ${percentText(favourite)} contre ${percentText(1 - favourite)}. ` +
      `Duos jamais formés avant : ${newDuos} sur ${teams.length}.`;
    document.getElementById('suggest-again').hidden = !changed;

    courtsBox.replaceChildren(...courts.map((court, c) => courtCard(court, c, players)));
  }

  // One court: the two teams (each player in a list to swap places), the odds bar, and the odds over two sets.
  function courtCard(court, c, players) {
    const card = el('article', 'tn-court');
    card.append(el('h3', 'tn-court-title', `Terrain ${c + 1}`));
    const match = el('div', 'tn-match');
    match.append(teamBox('A', court.a, 4 * c, players), el('p', 'tn-versus', 'contre'), teamBox('B', court.b, 4 * c + 2, players));

    const a = court.chanceA, b = 1 - a;
    const bar = el('div', 'tn-odds');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `Chance de gagner un set : équipe A ${percentText(a)}, équipe B ${percentText(b)}`);
    const partA = el('span', 'tn-odds-a'), partB = el('span', 'tn-odds-b');
    partA.style.flexBasis = `${a * 100}%`;
    partB.style.flexBasis = `${b * 100}%`;
    bar.append(partA, partB);

    const labels = el('div', 'tn-odds-labels');
    const left = el('span'), right = el('span');
    left.append(el('b', null, percentText(a)), ' équipe A');
    right.append('équipe B ', el('b', null, percentText(b)));
    labels.append(left, right);

    const detail = el('p', 'tn-odds-detail',
      `Sur 2 sets complets : l'équipe A gagne les deux ${roundPercent(a * a)} · un set chacun ${roundPercent(2 * a * b)} · l'équipe B gagne les deux ${roundPercent(b * b)}`);
    card.append(match, bar, labels, detail);
    return card;
  }

  // A team: its strength, its two players (lists of every attending player), and their history together.
  function teamBox(letter, team, firstSlot, players) {
    const box = el('div', `tn-team tn-team-${letter.toLowerCase()}`);
    const title = el('p', 'tn-team-title');
    title.append(el('span', 'tn-team-swatch'), `Équipe ${letter} · force ${Format.points(team.strength)}`);
    box.append(title);
    [0, 1].forEach((k) => box.append(playerSelect(firstSlot + k, players)));
    box.append(el('p', 'tn-duo-history', team.together === 0 ? 'Jamais ensemble' : `Déjà ${Format.plural(team.together, 'session')} ensemble`));
    return box;
  }

  // Choosing another player swaps the two players' places.
  function playerSelect(slot, players) {
    const select = el('select', 'tn-select tn-slot');
    select.setAttribute('aria-label', `Joueur ${slot % 2 + 1}, équipe ${slot % 4 < 2 ? 'A' : 'B'}, terrain ${Math.floor(slot / 4) + 1}`);
    for (const p of [...players].sort(byName)) select.append(new Option(`${p.name} (${p.isNew ? 'nouveau' : Format.points(p.points)})`, p.name));
    select.value = slots[slot];
    select.addEventListener('change', () => {
      const other = slots.indexOf(select.value);
      [slots[slot], slots[other]] = [slots[other], slots[slot]];
      showLineup();
    });
    return select;
  }

  showChoices();
  attendanceChanged();
  return null;
});
