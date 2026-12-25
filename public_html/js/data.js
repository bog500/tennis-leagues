/* Loading the league files: config.json, the scores and the player IDs. */

const Data = (() => {
  // CSV text → one object per row, with empty cells as null.
  function parseCsv(text) {
    return d3.csvParse(text.trim(), (row) => {
      const clean = {};
      for (const [column, value] of Object.entries(row)) clean[column] = value === '' ? null : value;
      return clean;
    });
  }

  async function fetchText(url) {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${url} : ${response.status}`);
    return response.text();
  }

  // A page opened from the disk (double-click) is not allowed to read config.json or the CSV files.
  // It reads donnees.js instead: a copy of those three files, rewritten by every score import.
  function loadLocalCopy() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'donnees.js';
      script.onload = () => (window.TN_DONNEES ? resolve(window.TN_DONNEES) : reject(new Error('donnees.js est vide')));
      script.onerror = () => reject(new Error('donnees.js introuvable'));
      document.head.append(script);
    });
  }

  const openedFromDisk = location.protocol === 'file:';

  // Resolves to { config, scores, players }: the settings, and the rows of the two CSV files.
  async function load() {
    if (openedFromDisk) {
      const copy = await loadLocalCopy();
      return { config: copy.config, scores: parseCsv(copy.scores), players: parseCsv(copy.players) };
    }
    const config = JSON.parse(await fetchText('config.json'));
    const [scores, players] = await Promise.all([
      fetchText(config.data.scoresFile || 'scores.csv'),
      // Without player.csv the pages still work: each name then serves as its own ID.
      fetchText(config.data.playersFile || 'player.csv').catch((error) => { console.warn(error); return 'Name,PlayerId'; })
    ]);
    return { config, scores: parseCsv(scores), players: parseCsv(players) };
  }

  return { load, openedFromDisk };
})();
