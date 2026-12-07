/* Funktionsbibliothek – Namen wie in LibreOffice Calc (deutsch).
   Jeder Eintrag: def(Kategorie, Name, minArgs, maxArgs, Funktion, Beschriftung, lazy) */
(function () {
  'use strict';
  const FN = {};
  const V = 8; // maximale Port-Zahl bei variadischen Funktionen
  const fail = (c) => { throw new Error(c); };
  const flat = (a) => a.flat(Infinity);
  const nums = (a) => flat(a).filter((x) => typeof x === 'number');
  const num = (x) => {
    if (typeof x === 'number') return x;
    if (typeof x === 'boolean') return +x;
    if (x == null || x === '') return 0;
    const n = Number(String(x).replace(',', '.'));
    return isNaN(n) ? fail('#WERT!') : n;
  };
  const str = (x) => (typeof x === 'boolean' ? (x ? 'WAHR' : 'FALSCH') : x == null ? '' : String(x));
  const bool = (x) => {
    if (typeof x === 'string') {
      const s = x.toUpperCase();
      if (s === 'WAHR') return true;
      if (s === 'FALSCH') return false;
    }
    return !!num(x);
  };
  const cmp = (a, b) => {
    const sa = typeof a === 'string', sb = typeof b === 'string';
    if (sa && sb) { a = a.toLowerCase(); b = b.toLowerCase(); }
    else if (sa || sb) return sa ? 1 : -1;
    else { a = num(a); b = num(b); }
    return a < b ? -1 : a > b ? 1 : 0;
  };
  const def = (cat, name, min, max, fn, label, lazy) => {
    FN[name] = { cat, name, min, max, fn, label: label || name, lazy };
  };
  const sum = (a) => a.reduce((s, x) => s + x, 0);

  const R = 'Rechnen';
  def(R, '+', 2, 2, (a, b) => num(a) + num(b), 'Addition a + b');
  def(R, '-', 2, 2, (a, b) => num(a) - num(b), 'Subtraktion a – b');
  def(R, '*', 2, 2, (a, b) => num(a) * num(b), 'Multiplikation a · b');
  def(R, '/', 2, 2, (a, b) => (num(b) === 0 ? fail('#DIV/0!') : num(a) / num(b)), 'Division a : b');
  def(R, '^', 2, 2, (a, b) => Math.pow(num(a), num(b)), 'Potenz a ^ b');
  def(R, 'neg', 1, 1, (a) => -num(a), 'Gegenzahl –x');
  def(R, 'SUMME', 1, V, (...a) => sum(nums(a)));
  def(R, 'PRODUKT', 1, V, (...a) => nums(a).reduce((p, x) => p * x, 1));
  def(R, 'MITTELWERT', 1, V, (...a) => (nums(a).length ? sum(nums(a)) / nums(a).length : fail('#DIV/0!')));
  def(R, 'MAX', 1, V, (...a) => Math.max(...nums(a), ...(nums(a).length ? [] : [0])));
  def(R, 'MIN', 1, V, (...a) => Math.min(...nums(a), ...(nums(a).length ? [] : [0])));
  def(R, 'ANZAHL', 1, V, (...a) => nums(a).length);
  def(R, 'QUOTIENT', 2, 2, (a, b) => (num(b) === 0 ? fail('#DIV/0!') : Math.trunc(num(a) / num(b))));
  def(R, 'ANZAHL2', 1, V, (...a) => flat(a).filter((x) => x != null && x !== '').length);
  def(R, 'MEDIAN', 1, V, (...a) => {
    const s = nums(a).sort((x, y) => x - y), m = s.length >> 1;
    return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : fail('#ZAHL!');
  });
  const varianz = (a) => {
    const n = nums(a), m = sum(n) / n.length;
    return n.length > 1 ? sum(n.map((x) => (x - m) ** 2)) / (n.length - 1) : fail('#DIV/0!');
  };
  def(R, 'VARIANZ', 1, V, (...a) => varianz(a));
  def(R, 'STABW', 1, V, (...a) => Math.sqrt(varianz(a)));

  const M = 'Mathematik';
  const m1 = (n, f) => def(M, n, 1, 1, (x) => f(num(x)));
  const dom = (f, ok) => (x) => (ok(x) ? f(x) : fail('#ZAHL!'));
  m1('ABS', Math.abs);
  m1('WURZEL', dom(Math.sqrt, (x) => x >= 0));
  m1('EXP', Math.exp);
  m1('LN', dom(Math.log, (x) => x > 0));
  m1('LOG10', dom(Math.log10, (x) => x > 0));
  m1('SIN', Math.sin); m1('COS', Math.cos); m1('TAN', Math.tan);
  m1('ASIN', dom(Math.asin, (x) => Math.abs(x) <= 1));
  m1('ACOS', dom(Math.acos, (x) => Math.abs(x) <= 1));
  m1('ATAN', Math.atan);
  m1('GRAD', (x) => (x * 180) / Math.PI);
  m1('BOGENMASS', (x) => (x * Math.PI) / 180);
  m1('GANZZAHL', Math.floor);
  m1('VORZEICHEN', Math.sign);
  m1('FAKULTÄT', dom((x) => { let r = 1; for (let i = 2; i <= x; i++) r *= i; return r; }, (x) => x >= 0 && x < 171));
  def(M, 'PI', 0, 0, () => Math.PI);
  def(M, 'POTENZ', 2, 2, (a, b) => Math.pow(num(a), num(b)));
  def(M, 'REST', 2, 2, (a, b) => (num(b) === 0 ? fail('#DIV/0!') : num(a) - num(b) * Math.floor(num(a) / num(b))));
  def(M, 'LOG', 1, 2, (x, b = 10) => Math.log(num(x)) / Math.log(num(b)));
  const rd = (f) => (x, d = 0) => { const k = 10 ** num(d); return f(num(x) * k) / k; };
  def(M, 'RUNDEN', 1, 2, rd((v) => Math.sign(v) * Math.round(Math.abs(v))));
  def(M, 'AUFRUNDEN', 1, 2, rd((v) => Math.sign(v) * Math.ceil(Math.abs(v))));
  def(M, 'ABRUNDEN', 1, 2, rd((v) => Math.sign(v) * Math.floor(Math.abs(v))));
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  def(M, 'GGT', 2, V, (...a) => nums(a).reduce(gcd));
  def(M, 'KGV', 2, V, (...a) => nums(a).reduce((x, y) => (x * y) / gcd(x, y)));
  def(M, 'ISTGERADE', 1, 1, (x) => num(x) % 2 === 0);
  def(M, 'ZUFALLSZAHL', 0, 0, () => Math.random());
  def(M, 'ZUFALLSBEREICH', 2, 2, (a, b) => num(a) + Math.floor(Math.random() * (num(b) - num(a) + 1)));

  const C = 'Vergleich';
  def(C, '=', 2, 2, (a, b) => cmp(a, b) === 0, 'Gleich a = b');
  def(C, '<>', 2, 2, (a, b) => cmp(a, b) !== 0, 'Ungleich a ≠ b');
  def(C, '<', 2, 2, (a, b) => cmp(a, b) < 0, 'Kleiner a < b');
  def(C, '>', 2, 2, (a, b) => cmp(a, b) > 0, 'Größer a > b');
  def(C, '<=', 2, 2, (a, b) => cmp(a, b) <= 0, 'Kleiner gleich a ≤ b');
  def(C, '>=', 2, 2, (a, b) => cmp(a, b) >= 0, 'Größer gleich a ≥ b');

  const L = 'Logik';
  def(L, 'WENN', 2, 3, (c, a, b) => (bool(c()) ? a() : b ? b() : false), 'WENN', true);
  def(L, 'UND', 1, V, (...a) => flat(a).every(bool));
  def(L, 'ODER', 1, V, (...a) => flat(a).some(bool));
  def(L, 'XODER', 2, V, (...a) => flat(a).filter(bool).length % 2 === 1);
  def(L, 'NICHT', 1, 1, (x) => !bool(x));
  def(L, 'WAHR', 0, 0, () => true);
  def(L, 'FALSCH', 0, 0, () => false);
  def(L, 'ISTZAHL', 1, 1, (x) => typeof x === 'number');
  def(L, 'ISTTEXT', 1, 1, (x) => typeof x === 'string');

  const T = 'Text';
  def(T, '&', 2, 2, (a, b) => str(a) + str(b), 'Verketten a & b');
  def(T, 'VERKETTEN', 1, V, (...a) => flat(a).map(str).join(''));
  def(T, 'LINKS', 1, 2, (s, n = 1) => str(s).slice(0, num(n)));
  def(T, 'RECHTS', 1, 2, (s, n = 1) => (num(n) ? str(s).slice(-num(n)) : ''));
  def(T, 'TEIL', 3, 3, (s, p, n) => str(s).substr(num(p) - 1, num(n)));
  def(T, 'LÄNGE', 1, 1, (s) => str(s).length);
  def(T, 'GROSS', 1, 1, (s) => str(s).toUpperCase());
  def(T, 'KLEIN', 1, 1, (s) => str(s).toLowerCase());
  def(T, 'GLÄTTEN', 1, 1, (s) => str(s).trim().replace(/\s+/g, ' '));
  def(T, 'WIEDERHOLEN', 2, 2, (s, n) => str(s).repeat(Math.max(0, num(n))));
  def(T, 'WECHSELN', 3, 3, (s, a, b) => str(s).split(str(a)).join(str(b)));
  def(T, 'FINDEN', 2, 3, (a, s, p = 1) => { const i = str(s).indexOf(str(a), num(p) - 1); return i < 0 ? fail('#WERT!') : i + 1; });
  def(T, 'WERT', 1, 1, (s) => num(s));

  const D = 'Datum';
  const ser = (d) => Math.floor(d.getTime() / 864e5) + 25569;
  const dt = (n) => new Date(Math.round((num(n) - 25569) * 864e5));
  def(D, 'HEUTE', 0, 0, () => ser(new Date()));
  def(D, 'JETZT', 0, 0, () => Date.now() / 864e5 + 25569);
  def(D, 'JAHR', 1, 1, (n) => dt(n).getUTCFullYear());
  def(D, 'MONAT', 1, 1, (n) => dt(n).getUTCMonth() + 1);
  def(D, 'TAG', 1, 1, (n) => dt(n).getUTCDate());
  def(D, 'DATUM', 3, 3, (y, m, d) => ser(new Date(Date.UTC(num(y), num(m) - 1, num(d)))));

  const S = 'Suche';
  def(S, 'INDEX', 2, 3, (r, i, j = 1) => { const row = Array.isArray(r) ? r[num(i) - 1] : null; return row && row[num(j) - 1] !== undefined ? row[num(j) - 1] : fail('#BEZUG!'); });
  def(S, 'ZEILEN', 1, 1, (r) => (Array.isArray(r) ? r.length : 1));
  def(S, 'SVERWEIS', 3, 4, (k, r, i) => {
    const row = Array.isArray(r) && r.find((x) => cmp(x[0], k) === 0);
    return row ? (row[num(i) - 1] ?? fail('#BEZUG!')) : fail('#NV!');
  });

  window.FN = FN;
})();
