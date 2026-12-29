/* Turning numbers and dates into French text, the way the pages show them. */

const Format = (() => {
  const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const dayText = (day) => (day === 1 ? '1er' : String(day));

  // 1234.5 → "1 234,5" (French thousands and decimal separators).
  function number(value, decimals) {
    const options = decimals == null ? {} : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
    return Number(value).toLocaleString('fr-CA', options);
  }

  // 60.81 → "60,81 %".
  const percent = (value) => (value == null ? '—' : `${number(value, 2)} %`);

  // Points are whole numbers without a thousands separator: 1223, −12.
  const points = (value) => (value == null ? '—' : String(Math.round(value)).replace('-', '−'));

  // A change in points, always signed: +12, −3, 0.
  function signedPoints(value) {
    if (value == null) return '—';
    const n = Math.round(value);
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  }

  // 1er, 2e… ; "1re" for a feminine word (sa 1re session).
  const ordinal = (n, feminine = false) => (n === 1 ? (feminine ? '1re' : '1er') : `${n}e`);
  const plural = (n, word, pluralWord) => `${n} ${n > 1 ? (pluralWord || word + 's') : word}`;

  // A won-lost record: "5W-3L", with "-1T" for ties.
  const record = (won, lost, ties) => `${won}W-${lost}L` + (ties ? `-${ties}T` : '');

  // A set score from one team's side: [6, 3] → "6-3".
  const score = (set) => (set ? set.join('-') : '');

  // Dates in the sheet are MM/DD/YYYY. "key" (YYYYMMDD) sorts them in calendar order.
  function parseDate(text) {
    const m = String(text ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const [month, day, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return { year, month, day, key: year * 10000 + month * 100 + day };
  }

  // "11/01/2026" → "1er nov.".
  function shortDate(text) {
    const d = parseDate(text);
    return d ? `${dayText(d.day)} ${MONTHS_SHORT[d.month - 1]}` : String(text ?? '');
  }

  // "12/17/2026" → "17 décembre 2026".
  function longDate(text) {
    const d = parseDate(text);
    return d ? `${dayText(d.day)} ${MONTHS_LONG[d.month - 1]} ${d.year}` : String(text ?? '');
  }

  // "2026-12-24" (config.json) → "24 décembre 2026".
  function isoDate(text) {
    const m = String(text ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${dayText(Number(m[3]))} ${MONTHS_LONG[Number(m[2]) - 1]} ${m[1]}` : String(text ?? '');
  }

  // A sheet date as a number of days, to measure time between sessions.
  function dayNumber(text) {
    const d = parseDate(text);
    return d ? Date.UTC(d.year, d.month - 1, d.day) / 864e5 : null;
  }

  // How many days ago a sheet date was (0 = today).
  function daysAgo(text) {
    const day = dayNumber(text);
    if (day == null) return null;
    const now = new Date();
    return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5 - day);
  }

  // "1er nov." for the first day of a month (index 0 = January).
  const firstOfMonth = (monthIndex) => `1er ${MONTHS_SHORT[monthIndex]}`;

  return { number, percent, points, signedPoints, ordinal, plural, record, score, parseDate, shortDate, longDate, isoDate, dayNumber, daysAgo, firstOfMonth };
})();
