/* Building the page: elements, player links, table cells, sortable tables, and starting a page. */

const Ui = (() => {
  let idByName = new Map(); // filled when the page starts, for the links to the player pages

  // Creates an element: el('p', 'tn-note', 'Some text').
  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  // A table cell with some text and an optional class.
  const cell = (text, className) => el('td', className, text == null ? '' : String(text));
  const numberCell = (text) => cell(text, 'tn-num');
  // Green when positive, red when negative.
  const trendClass = (value) => (value > 0 ? 'tn-up' : value < 0 ? 'tn-down' : '');
  const signedCell = (value) => cell(Format.signedPoints(value), `tn-num ${trendClass(value)}`);

  // ---- Players ----

  const playerUrl = (id) => `player.html?id=${encodeURIComponent(id)}`;

  // The player's name, as a link to their page.
  function playerLink(name, id = idByName.get(name)) {
    if (!id) return el('span', null, name);
    const link = el('a', 'tn-player', name);
    link.href = playerUrl(id);
    return link;
  }

  // Several linked names with a separator: "Carl / Val", "Carl & Val".
  function playerLinks(players, separator) {
    const fragment = document.createDocumentFragment();
    players.forEach((p, i) => {
      if (i) fragment.append(separator);
      fragment.append(playerLink(p.name, p.id));
    });
    return fragment;
  }

  const playerCell = (name, id) => { const td = el('td'); td.append(playerLink(name, id)); return td; };

  // ---- Sessions ----

  const sessionUrl = (number) => `session.html?n=${number}`;

  // A link to a session's page; the text is the session number unless another one is given.
  function sessionLink(number, text = String(number)) {
    const link = el('a', 'tn-session-link', text);
    link.href = sessionUrl(number);
    if (text === String(number)) link.setAttribute('aria-label', `Session ${number}`);
    return link;
  }

  const sessionCell = (number) => { const td = el('td', 'tn-num'); td.append(sessionLink(number)); return td; };

  // ---- Common table cells ----

  // A dash with a "Not Ranked" tooltip, for a player without a rank.
  function notRanked() {
    const mark = el('span', 'tn-not-ranked', '–');
    mark.dataset.tip = 'Not Ranked';
    mark.tabIndex = 0;
    mark.setAttribute('aria-label', 'Not Ranked');
    return mark;
  }

  // A rank, or the "Not Ranked" dash.
  function rankCell(rank) {
    if (rank != null) return numberCell(rank);
    const td = el('td', 'tn-num');
    td.append(notRanked());
    return td;
  }

  // A percentage with, in small, the record behind it (won, lost, ties).
  function percentCell(value, won, lost, ties) {
    const td = el('td', 'tn-num');
    td.append(el('span', null, Format.percent(value)));
    if (value != null) td.append(el('span', 'tn-detail', Format.record(won, lost, ties)));
    return td;
  }

  // Points with, in small, the date they were reached ("départ": the starting points).
  function pointsWithDateCell(value, date) {
    const td = el('td', 'tn-num');
    td.append(el('span', null, Format.points(value)), el('span', 'tn-when', date ? Format.shortDate(date) : 'départ'));
    return td;
  }

  // ---- Sortable tables ----

  // Empty values always go last; numbers compare as numbers, text in French alphabetical order.
  function compare(x, y, order) {
    const emptyX = x == null || x === '', emptyY = y == null || y === '';
    if (emptyX || emptyY) return emptyX === emptyY ? 0 : emptyX ? 1 : -1;
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true, sensitivity: 'base' });
    return order === 'asc' ? c : -c;
  }

  // Fills a table's body and sorts it when a column header is clicked (a second click reverses it).
  // Each header has data-sort="name of the value"; sortValues says how to read that value in a row.
  // data-sort-first="asc" makes the first click sort upwards (the default is downwards).
  function sortableTable(table, renderRow, sortValues) {
    const body = table.querySelector('tbody');
    let rows = [], sort = null;
    const valueOf = (row, key) => (sortValues[key] ? sortValues[key](row) : row[key]);
    const render = () => {
      const sorted = sort ? [...rows].sort((a, b) => compare(valueOf(a, sort.key), valueOf(b, sort.key), sort.order)) : rows;
      body.replaceChildren(...sorted.map(renderRow));
    };
    for (const th of table.querySelectorAll('th[data-sort]')) {
      th.querySelector('button').addEventListener('click', () => {
        const key = th.dataset.sort;
        const order = sort && sort.key === key ? (sort.order === 'asc' ? 'desc' : 'asc') : (th.dataset.sortFirst || 'desc');
        sort = { key, order };
        for (const other of table.querySelectorAll('th')) other.setAttribute('aria-sort', other === th ? (order === 'asc' ? 'ascending' : 'descending') : 'none');
        render();
      });
    }
    return { show(newRows) { rows = newRows; render(); } };
  }

  // ---- Starting a page ----

  // Elements with data-config="league.title" show that value from config.json.
  function showConfig(config) {
    document.documentElement.lang = config.league.language || 'fr';
    for (const element of document.querySelectorAll('[data-config]')) {
      const value = element.dataset.config.split('.').reduce((object, key) => (object == null ? undefined : object[key]), config);
      if (value != null) element.textContent = String(value);
    }
  }

  // Elements with data-value="name" show values[name] (a text or an element), or "—" when it is empty.
  function showValues(values) {
    for (const element of document.querySelectorAll('[data-value]')) {
      const value = values[element.dataset.value];
      element.replaceChildren(value instanceof Node ? value : value == null || value === '' ? '—' : String(value));
    }
  }

  function showError(message) {
    document.getElementById('page').prepend(el('p', 'tn-error', message));
  }

  // Calls redraw when the page width changes (charts follow the width).
  function redrawOnResize(redraw) {
    let width = document.documentElement.clientWidth, planned = false;
    new ResizeObserver(() => {
      const newWidth = document.documentElement.clientWidth;
      if (newWidth === width || planned) return;
      width = newWidth; planned = true;
      requestAnimationFrame(() => { planned = false; redraw(); });
    }).observe(document.documentElement);
  }

  // Loads the files, computes the league and calls render(league).
  // render may return a function that redraws the charts when the page width changes.
  async function startPage(render) {
    let files;
    try {
      files = await Data.load();
    } catch (error) {
      console.error(error);
      showError(Data.openedFromDisk
        ? "Impossible d'ouvrir la page depuis le disque : le fichier donnees.js manque à côté de la page. Il est recréé à chaque import des scores (voir le README)."
        : 'Impossible de charger config.json ou le fichier des scores.');
      return;
    }
    showConfig(files.config);
    document.getElementById('version').textContent = `Version de l'application ${files.config.app.version} - ${Format.isoDate(files.config.app.date)}`;
    const league = Stats.computeLeague(files.config, files.scores, files.players);
    idByName = league.idByName;
    const redraw = render(league);
    if (redraw) redrawOnResize(redraw);
  }

  return { el, cell, numberCell, trendClass, signedCell, playerUrl, playerLink, playerLinks, playerCell, sessionUrl, sessionLink, sessionCell, notRanked, rankCell, percentCell, pointsWithDateCell, sortableTable, showValues, startPage };
})();
