/* Petit moteur sans serveur d'application : lit config.json, le fichier des scores et celui des joueurs,
   fait les calculs déclarés avec dash.calc et dessine les éléments déclarés avec dash.draw. */
(function () {
  'use strict';
  const sources = {};
  const calcs = {};
  const cache = {};
  const dessins = [];
  const montes = new WeakMap();

  const dash = {
    colors: ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'],
    calc(id, def) { calcs[id] = def; },
    data(id) {
      if (sources[id]) return sources[id];
      const def = calcs[id];
      if (!def) return { status: 'missing', data: [] };
      if (cache[id]) return cache[id];
      const entrees = def.inputs.map((i) => dash.data(i));
      const bloque = entrees.find((e) => e.status !== 'ok');
      if (bloque) return { status: bloque.status, data: null };
      try {
        cache[id] = { status: 'ok', data: def.fn(...entrees.map((e) => e.data)) };
      } catch (err) {
        console.error(`Calcul « ${id} » :`, err);
        cache[id] = { status: 'error', data: null, message: String(err) };
      }
      return cache[id];
    },
    // dash.draw(nom, fn | {mount, update}) déclare un dessin ; dash.draw(nom) le refait.
    draw(nom, spec) {
      if (spec === undefined) { toutDessiner(nom); return; }
      dessins.push({ nom, spec });
    },
    onData() {}, refresh() {}, params: () => ({}), setParams() {}, resetParams() {}, setLink() {}
  };
  window.dash = dash;

  function toutDessiner(seul) {
    for (const { nom, spec } of dessins) {
      if (seul && nom !== seul) continue;
      for (const el of document.querySelectorAll(`[data-draw="${nom}"]`)) {
        try {
          if (typeof spec === 'function') { spec(el); continue; }
          if (!montes.has(el)) { el.replaceChildren(); montes.set(el, spec.mount ? spec.mount(el) : undefined); }
          if (spec.update) spec.update(el, montes.get(el));
        } catch (err) {
          console.error(`Dessin « ${nom} » :`, err);
        }
      }
    }
  }

  function lireCsv(texte) {
    return d3.csvParse(texte.trim(), (ligne) => {
      const r = {};
      for (const [k, v] of Object.entries(ligne)) r[k] = v === '' ? null : v;
      return r;
    });
  }

  // Valeur de config.json à un chemin comme « league.title ».
  function valeurConfig(config, chemin) {
    return chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), config);
  }

  function appliquerConfig(config) {
    document.documentElement.lang = config.league.language || 'fr';
    for (const el of document.querySelectorAll('[data-config]')) {
      const v = valeurConfig(config, el.dataset.config);
      if (v != null) el.textContent = String(v);
    }
  }

  function afficherErreur(message) {
    const racine = document.getElementById('dash-root') || document.body;
    const boite = document.createElement('p');
    boite.className = 'tn-erreur';
    boite.textContent = message;
    racine.prepend(boite);
  }

  async function lireTexte(url) {
    const rep = await fetch(url, { cache: 'no-cache' });
    if (!rep.ok) throw new Error(`${url} : ${rep.status}`);
    return rep.text();
  }

  // Page ouverte depuis le disque (double-clic) : le navigateur interdit de lire config.json et les CSV.
  // On charge alors donnees.js, une copie de ces trois fichiers recréée à chaque import des scores.
  const depuisDisque = location.protocol === 'file:';
  function chargerCopieLocale() {
    return new Promise((ok, echec) => {
      const s = document.createElement('script');
      s.src = 'donnees.js';
      s.onload = () => (window.TN_DONNEES ? ok(window.TN_DONNEES) : echec(new Error('donnees.js est vide')));
      s.onerror = () => echec(new Error('donnees.js introuvable'));
      document.head.append(s);
    });
  }

  async function charger() {
    sources.config = { status: 'loading', data: null };
    sources.scores = { status: 'loading', data: [] };
    sources.players = { status: 'loading', data: [] };
    try {
      const copie = depuisDisque ? await chargerCopieLocale() : null;
      const config = copie ? copie.config : JSON.parse(await lireTexte('config.json'));
      window.LIGUE = config;
      sources.config = { status: 'ok', data: config };
      appliquerConfig(config);
      document.dispatchEvent(new CustomEvent('ligue:config', { detail: config }));
      const [scores, joueurs] = copie ? [copie.scores, copie.players] : await Promise.all([
        lireTexte(config.data.scoresFile || 'scores.csv'),
        // Sans player.csv, les pages fonctionnent encore : le nom sert alors d'identifiant.
        lireTexte(config.data.playersFile || 'player.csv').catch((err) => { console.warn(err); return 'Name,PlayerId'; })
      ]);
      sources.players = { status: 'ok', data: lireCsv(joueurs) };
      sources.scores = { status: 'ok', data: lireCsv(scores) };
    } catch (err) {
      console.error(err);
      if (sources.config.status !== 'ok') sources.config = { status: 'error', data: null };
      sources.scores = { status: 'error', data: [] };
      sources.players = { status: 'error', data: [] };
      afficherErreur(depuisDisque
        ? "Impossible d'ouvrir la page depuis le disque : le fichier donnees.js manque à côté de la page. Il est recréé à chaque import des scores (voir le README)."
        : "Impossible de charger config.json ou le fichier des scores.");
    }
    for (const k of Object.keys(cache)) delete cache[k];
    toutDessiner();
  }

  let largeur = 0, prevu = false;
  new ResizeObserver(() => {
    const l = document.documentElement.clientWidth;
    if (l === largeur || prevu) return;
    largeur = l; prevu = true;
    requestAnimationFrame(() => { prevu = false; if (sources.scores && sources.scores.status === 'ok') toutDessiner(); });
  }).observe(document.documentElement);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', charger);
  else charger();
})();
