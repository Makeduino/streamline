/* Datenfluss-Werkstatt – Anwendungslogik */
(function () {
  'use strict';
  const FN = window.FN, CF = 'Eigene Funktionen';
  const $ = (id) => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fail = (c) => { throw new Error(c); };
  const fresh = () => ({
    name: 'Mein Datenfluss', cells: {}, style: 'std', active: 'main', view: { x: 60, y: 60, z: 1 },
    tabs: [{ id: 'main', name: 'Hauptdiagramm', nodes: [], edges: [] }],
  });
  const LS = 'dfw.state';
  const PROJECTS_LS = 'dfw.projects', PROJECT_ID_LS = 'dfw.currentProject';
  const NAMES = { input: 'Eingabe', output: 'Ausgabe', split: 'Verteiler', cell: 'Zellbezug', range: 'Bereich' };
  const DESC = {
    input: 'Ein Wert (Zahl, Text, WAHR/FALSCH). In Funktionen wird er zum Parameter.',
    output: 'Zeigt das Ergebnis. In Funktionen ist sie der Rückgabewert.',
    split: 'Gibt einen Wert an mehrere Bausteine weiter.',
    cell: 'Liest eine Zelle der Tabelle, z. B. A1.',
    range: 'Liest einen Zellbereich, z. B. A1:B5.',
  };
  const COLS = 26, ROWS = 50, NW = 176;
  let S = fresh(), sel = null, LAST = {}, CC = {}, depth = 0, drag = null, dragSpec = null;
  let undo = [], redo = [], typing = false, saveT = 0, SC = 'A1', fnSig = '', currentProjectId = uid();
  const hidden = new Set(), ptrs = new Map();
  const cur = () => S.tabs.find((t) => t.id === S.active) || S.tabs[0];
  const byId = (t, id) => t.nodes.find((n) => n.id === id);
  const say = (m) => { $('msg').textContent = m; clearTimeout(say.t); say.t = setTimeout(() => ($('msg').textContent = ''), 4000); };

  /* ---------- Werte & Zellen ---------- */
  const out = (v) => (typeof v === 'number' && !isFinite(v) ? fail('#ZAHL!') : v);
  const parseLit = (s) => {
    s = String(s ?? '').trim();
    if (s === '') return '';
    if (/^-?\d+([.,]\d+)?([eE][-+]?\d+)?$/.test(s)) return Number(s.replace(',', '.'));
    const u = s.toUpperCase();
    if (u === 'WAHR') return true;
    if (u === 'FALSCH') return false;
    return s.length > 1 && s[0] === '"' && s.endsWith('"') ? s.slice(1, -1).replace(/""/g, '"') : s;
  };
  const colN = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const colL = (n) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  const refOf = (a) => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(String(a).toUpperCase()); return m ? [colN(m[1]), +m[2]] : fail('#BEZUG!'); };
  const cellVal = (a) => {
    a = String(a).toUpperCase().replace(/\$/g, '');
    refOf(a);
    const c = CC[a];
    if (c) return c.b ? fail('#ZIRKEL!') : c.e ? fail(c.e) : c.v;
    const o = (CC[a] = { b: 1 }), raw = S.cells[a] ?? '';
    try { o.v = raw[0] === '=' ? evalAst(parse(raw.slice(1)), ENV) : parseLit(raw); }
    catch (e) { o.e = e.message; throw e; }
    finally { o.b = 0; }
    return o.v;
  };
  const rangeVal = (s) => {
    const [p, q] = s.split(':'), a = refOf(p), b = refOf(q || p), r = [];
    for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) {
      const row = [];
      for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) row.push(cellVal(colL(x) + y));
      r.push(row);
    }
    return r;
  };
  const ENV = { cell: cellVal, rng: rangeVal, name: () => fail('#NAME?') };
  const tp = (v) => (Array.isArray(v) ? 'rng' : typeof v === 'number' ? 'num' : typeof v === 'boolean' ? 'bool' : 'txt');
  const fmt = (v) => (typeof v === 'number' ? String(+v.toPrecision(12)).replace('.', ',')
    : typeof v === 'boolean' ? (v ? 'WAHR' : 'FALSCH')
    : Array.isArray(v) ? `[${v.length}×${v[0].length}]` : v ?? '');

  /* ---------- Formel-Parser (Calc-Syntax: ; trennt, , ist Dezimalzeichen) ---------- */
  function parse(src) {
    const s = src.trim(), T = [];
    const re = /\s*(?:(\d+(?:[.,]\d+)?(?:[eE][-+]?\d+)?)|"((?:[^"]|"")*)"|(\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?)(?![\wÄÖÜäöüß.(])|([A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß.]*)|(<>|<=|>=|[-+*/^&=<>();]))/gy;
    for (let pos = 0; pos < s.length;) {
      re.lastIndex = pos;
      const m = re.exec(s);
      if (!m) fail('#SYNTAX!');
      pos = re.lastIndex;
      if (m[1]) T.push({ k: 'n', v: m[1] });
      else if (m[2] !== undefined) T.push({ k: 's', v: m[2].replace(/""/g, '"') });
      else if (m[3]) T.push({ k: 'c', v: m[3].toUpperCase().replace(/\$/g, '') });
      else if (m[4]) T.push({ k: 'w', v: m[4] });
      else T.push({ k: 'o', v: m[5] });
    }
    let i = 0;
    const is = (...o) => T[i] && T[i].k === 'o' && o.includes(T[i].v);
    const bin = (next, ...ops) => () => {
      let l = next();
      while (is(...ops)) { const op = T[i++].v; l = { t: 'op', op, l, r: next() }; }
      return l;
    };
    const primary = () => {
      const t = T[i++];
      if (!t) fail('#SYNTAX!');
      if (t.k === 'n') return { t: 'n', v: t.v };
      if (t.k === 's') return { t: 's', v: t.v };
      if (t.k === 'c') return { t: t.v.includes(':') ? 'r' : 'c', v: t.v };
      if (t.k === 'o' && t.v === '(') { const e = cmpE(); if (!is(')')) fail('#SYNTAX!'); i++; return e; }
      if (t.k !== 'w') fail('#SYNTAX!');
      const u = t.v.toUpperCase();
      if (!is('(')) return u === 'WAHR' || u === 'FALSCH' ? { t: 'b', v: u === 'WAHR' } : { t: 'w', v: t.v };
      i++;
      const a = [];
      if (!is(')')) { do { if (is(';')) i++; a.push(cmpE()); } while (is(';')); }
      if (!is(')')) fail('#SYNTAX!');
      i++;
      return { t: 'call', n: u, a };
    };
    const unary = () => (is('-') ? (i++, { t: 'neg', x: unary() }) : is('+') ? (i++, unary()) : primary());
    const pow = bin(unary, '^'), mul = bin(pow, '*', '/'), add = bin(mul, '+', '-'), cat = bin(add, '&');
    const cmpE = bin(cat, '=', '<>', '<', '>', '<=', '>=');
    const r = cmpE();
    return i < T.length ? fail('#SYNTAX!') : r;
  }
  function evalAst(a, E) {
    switch (a.t) {
      case 'n': return Number(a.v.replace(',', '.'));
      case 's': case 'b': return a.v;
      case 'c': return E.cell(a.v);
      case 'r': return E.rng(a.v);
      case 'w': return E.name(a.v);
      case 'neg': return FN.neg.fn(evalAst(a.x, E));
      case 'op': return out(FN[a.op].fn(evalAst(a.l, E), evalAst(a.r, E)));
      default: {
        const f = FN[a.n];
        if (!f) fail('#NAME?');
        if (a.a.length < f.min) fail('#NV!');
        return out(f.fn(...a.a.map((x) => (f.lazy ? () => evalAst(x, E) : evalAst(x, E)))));
      }
    }
  }

  /* ---------- Diagramm-Auswertung ---------- */
  const inOrder = (t) => t.nodes.filter((n) => n.type === 'input').sort((a, b) => a.y - b.y || a.x - b.x).map((n) => n.id);
  const hiPort = (t, n) => t.edges.reduce((m, e) => (e.to === n.id ? Math.max(m, e.port + 1) : m), 0);
  function portN(t, n) {
    if (['input', 'cell', 'range'].includes(n.type)) return 0;
    if (n.type !== 'fn') return 1;
    const f = FN[n.fn];
    if (!f) return Math.max(1, hiPort(t, n));
    return f.min === f.max ? f.min : Math.min(f.max, Math.max(f.min, hiPort(t, n) + 1));
  }
  function ev(cx, n) {
    const r = cx.m[n.id];
    if (r) return r.e ? fail(r.e) : r.v;
    if (cx.busy.has(n.id)) fail('#ZIRKEL!');
    cx.busy.add(n.id);
    try { const v = calc(cx, n); cx.m[n.id] = { v }; return v; }
    catch (e) { cx.m[n.id] = { e: e.message }; throw e; }
    finally { cx.busy.delete(n.id); }
  }
  function calc(cx, n) {
    const t = cx.tab;
    const src = (i) => { const e = t.edges.find((x) => x.to === n.id && x.port === i); return e && byId(t, e.from); };
    switch (n.type) {
      case 'input': return cx.args ? cx.args[cx.order.indexOf(n.id)] : parseLit(n.val);
      case 'output': case 'split': { const s = src(0); return s ? ev(cx, s) : fail('#NV!'); }
      case 'cell': return cellVal(n.ref || 'A1');
      case 'range': return String(n.ref).includes(':') ? rangeVal(n.ref) : cellVal(n.ref);
    }
    const f = FN[n.fn];
    if (!f) fail('#NAME?');
    const hi = hiPort(t, n), a = [];
    if (hi < f.min) fail('#NV!');
    for (let i = 0; i < hi; i++) {
      const s = src(i);
      a.push(f.lazy ? (s ? () => ev(cx, s) : undefined) : s ? ev(cx, s) : '');
    }
    return out(f.fn(...a));
  }
  function runFn(t, args) {
    if (depth > 100) fail('#STAPEL!');
    depth++;
    try {
      const o = t.nodes.find((n) => n.type === 'output');
      return o ? ev({ tab: t, args, order: inOrder(t), m: {}, busy: new Set() }, o) : fail('#BEZUG!');
    } finally { depth--; }
  }
  function syncFns() {
    Object.keys(FN).forEach((k) => FN[k].cat === CF && delete FN[k]);
    S.tabs.filter((t) => t.id !== 'main').forEach((t) => {
      const ps = inOrder(t).map((id, i) => byId(t, id).label || 'Wert' + (i + 1));
      FN[t.name] = { cat: CF, name: t.name, min: ps.length, max: ps.length, params: ps, label: `${t.name}(${ps.join('; ')})`, fn: (...a) => runFn(t, a) };
    });
  }

  /* ---------- Term <-> Diagramm ---------- */
  const OPS = ['+', '-', '*', '/', '^', '&', '=', '<>', '<', '>', '<=', '>='];
  const lit = (v) => (typeof v === 'string' ? `"${v}"` : fmt(v));
  function termOf(t, n, seen = new Set()) {
    if (seen.has(n.id)) return '…';
    seen = new Set(seen).add(n.id);
    const arg = (i) => { const e = t.edges.find((x) => x.to === n.id && x.port === i); return e ? termOf(t, byId(t, e.from), seen) : ''; };
    switch (n.type) {
      case 'input': return n.label || lit(parseLit(n.val));
      case 'cell': case 'range': return n.ref;
      case 'output': case 'split': return arg(0);
      default: {
        const a = Array.from({ length: hiPort(t, n) }, (_, i) => arg(i));
        if (n.fn === 'neg') return '-' + a[0];
        return OPS.includes(n.fn) ? `(${a[0]}${n.fn}${a[1]})` : `${n.fn}(${a.join(';')})`;
      }
    }
  }
  const strip = (s) => (s[0] === '(' && s.endsWith(')') && !s.slice(1, -1).includes('(') ? s.slice(1, -1) : s);
  const hgt = (t, n) => 40 + 24 * (portN(t, n) + (n.type === 'input' ? 1 : n.type === 'cell' || n.type === 'range' ? 2 : 1));
  function tidy(t) {
    const L = {};
    const lay = (n, s = new Set()) => {
      if (L[n.id] != null) return L[n.id];
      if (s.has(n.id)) return 0;
      s.add(n.id);
      const ins = t.edges.filter((e) => e.to === n.id && byId(t, e.from));
      return (L[n.id] = ins.length ? 1 + Math.max(...ins.map((e) => lay(byId(t, e.from), s))) : 0);
    };
    const y = {};
    t.nodes.forEach((n) => lay(n));
    if (din()) return dinLay(t, L);
    t.nodes.forEach((n) => {
      const l = L[n.id];
      y[l] = y[l] ?? 40;
      n.x = 40 + l * 250; n.y = y[l]; y[l] += hgt(t, n) + 24;
    });
  }
  /* ---------- Normdesign (DIN 66001) ---------- */
  const din = () => S.style === 'din';
  const DW = 176, DH = 72, DG = 8, DV = 56; // einheitliche Sinnbildgröße, Raster, vertikaler Abstand
  const sw = (n) => (din() ? (n.type === 'split' ? 40 : DW) : NW);
  const sh = (t, n) => (din() ? (n.type === 'split' ? 40 : DH) : hgt(t, n));
  const snp = (v) => (din() ? Math.round(v / DG) * DG : Math.round(v));
  const outPt = (t, n) => (din() ? [n.x + sw(n) / 2, n.y + sh(t, n)] : [n.x + NW, n.y + 48]);
  const inPt = (t, n, i) => {
    if (!din()) return [n.x, n.y + 48 + 24 * i];
    const w = sw(n);
    if (n.type === 'fn' && n.fn === 'WENN') return i ? [n.x + (w * (i === 1 ? 1 : 3)) / 4, n.y + DH / 4] : [n.x + w / 2, n.y];
    return [n.x + (w * (i + 1)) / (portN(t, n) + 1), n.y];
  };
  const rc = (t, n) => [n.x, n.y, n.x + sw(n), n.y + sh(t, n)];
  const vHit = (t, x, ya, yb, sk) => t.nodes.some((n) => { if (sk.includes(n)) return false; const [l, tp, r, bt] = rc(t, n); return x > l - 8 && x < r + 8 && Math.max(ya, yb) > tp - 4 && Math.min(ya, yb) < bt + 4; });
  const hHit = (t, y, xa, xb, sk) => t.nodes.some((n) => { if (sk.includes(n)) return false; const [l, tp, r, bt] = rc(t, n); return y > tp - 4 && y < bt + 4 && Math.max(xa, xb) > l - 8 && Math.min(xa, xb) < r + 8; });
  /* Rechtwinklige Ablauflinie: direkt zwischen zwei Zeilen, sonst über eine freie senkrechte Bahn neben den Sinnbildern. */
  const route = (t, e, a, b, x1, y1, x2, y2) => {
    const g = 16, k = ((t.edges.indexOf(e) % 5) - 2) * 6;
    if (b.y >= y1 + 2 * g) {
      const m = Math.min(b.y - g, Math.max(y1 + g, y1 + (y2 - y1) / 2 + k));
      if (!vHit(t, x1, y1, m, [a]) && !vHit(t, x2, m, y2, [b]) && !hHit(t, m, x1, x2, [a, b])) return [[x1, y1], [x1, m], [x2, m], [x2, y2]];
    }
    const ya = y1 + g, yb = b.y - g;
    const xs = t.nodes.flatMap((n) => [n.x - 24, n.x + sw(n) + 24]).map((x) => x + k).filter((x) => !vHit(t, x, ya, yb, []));
    const lane = xs.length ? xs.reduce((p, x) => (Math.abs(x - x1) + Math.abs(x - x2) < Math.abs(p - x1) + Math.abs(p - x2) ? x : p)) : Math.min(a.x, b.x) - 24 + k;
    return [[x1, y1], [x1, ya], [lane, ya], [lane, yb], [x2, yb], [x2, y2]];
  };
  function dinLay(t, L) {
    t.nodes.forEach((n) => {
      if (t.edges.some((e) => e.to === n.id)) return;
      const o = t.edges.filter((e) => e.from === n.id && byId(t, e.to));
      if (o.length) L[n.id] = Math.min(...o.map((e) => L[e.to] ?? 1)) - 1;
    });
    const rows = {}, cx = {};
    t.nodes.forEach((n) => (rows[L[n.id]] = rows[L[n.id]] || []).push(n));
    Object.keys(rows).map(Number).sort((a, b) => a - b).forEach((l) => {
      const want = (n) => { const p = t.edges.filter((e) => e.to === n.id && cx[e.from] != null); return p.length ? p.reduce((q, e) => q + cx[e.from], 0) / p.length : null; };
      const r = rows[l].sort((a, b) => (want(a) ?? 1e9 + a.x) - (want(b) ?? 1e9 + b.x));
      let x = 40;
      r.forEach((n) => {
        const w = sw(n), d = want(n), left = Math.max(x, d != null ? d - w / 2 : x);
        n.x = left; n.y = 40 + l * (DH + DV) + (DH - sh(t, n)) / 2; cx[n.id] = left + w / 2; x = left + w + 48;
      });
    });
  }
  const DEFS = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="#000"/></marker></defs>';
  /* Erzwingt: ein Ausgang je Sinnbild (sonst Verteiler/Übergangsstelle) und Ablauf von oben nach unten. */
  function dinFix(t) {
    let ch = false;
    t.nodes.slice().forEach((n) => {
      if (n.type === 'split' || n.type === 'output') return;
      const outs = t.edges.filter((e) => e.from === n.id);
      if (outs.length < 2) return;
      const v = { id: uid(), type: 'split', x: n.x, y: n.y };
      t.nodes.push(v); t.edges.push({ id: uid(), from: n.id, to: v.id, port: 0 });
      outs.forEach((e) => { e.from = v.id; });
      ch = true;
    });
    const up = t.edges.some((e) => { const a = byId(t, e.from), b = byId(t, e.to); return a && b && inPt(t, b, e.port)[1] < outPt(t, a)[1] + 16; });
    if (ch || up) tidy(t);
    return ch || up;
  }
  const dtitle = (t, n) => {
    const f = n.type === 'fn' ? FN[n.fn] : null;
    return n.type === 'fn' ? (f ? f.label : n.fn) : n.type === 'input' ? n.label || 'Eingabe' : NAMES[n.type];
  };
  function dinHtml(t, n) {
    const w = sw(n), h = sh(t, n), np = portN(t, n), f = n.type === 'fn' ? FN[n.fn] : null, k = 'fill="#fff" stroke="#000" stroke-width="1.5"';
    let s;
    if (n.type === 'split') s = `<circle cx="20" cy="20" r="19" ${k}/>`;
    else if (n.fn === 'WENN') s = `<polygon points="${w / 2},1 ${w - 1},${h / 2} ${w / 2},${h - 1} 1,${h / 2}" ${k}/>`;
    else if (n.type === 'fn') s = `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" ${k}/>` + (f && f.cat === CF ? `<path d="M10 1V${h - 1}M${w - 10} 1V${h - 1}" ${k}/>` : '');
    else s = `<polygon points="14,1 ${w - 1},1 ${w - 14},${h - 1} 1,${h - 1}" ${k}/>`;
    const fld = n.type === 'input' ? 'val' : n.type === 'cell' || n.type === 'range' ? 'ref' : '';
    const txt = n.type === 'split' ? '' : `<div class="dtxt"><span>${esc(dtitle(t, n))}</span>${fld ? `<input class="nin" data-f="${fld}" value="${esc(n[fld])}" aria-label="Wert">` : ''}</div>`;
    let p = '';
    for (let i = 0; i < np; i++) {
      const [x, y] = inPt(t, n, i);
      p += `<i class="port in" data-i="${i}" style="left:${x - n.x - 7}px;top:${y - n.y - 7}px"></i>`;
      if (n.fn === 'WENN' && i) p += `<span class="pl" style="left:${x - n.x}px;top:${y - n.y}px;transform:translate(${i === 1 ? '-130%' : '30%'},-50%)">${i === 1 ? 'ja' : 'nein'}</span>`;
    }
    if (n.type !== 'output') p += `<i class="port out" style="left:${w / 2 - 7}px;top:${h - 7}px"></i>`;
    return `<div class="node din" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${w}px;height:${h}px"><svg class="shape" width="${w}" height="${h}">${s}</svg>${txt}${p}<div class="nval cmt"></div></div>`;
  }

  /* ---------- PDF-Export (Vektor, ohne Bibliothek) ---------- */
  const AW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, ...Array(10).fill(556), 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
    278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const tw = (str) => [...String(str)].reduce((a, c) => a + (AW[c.charCodeAt(0) - 32] ?? 556), 0) / 1000;
  const enc = (str) => String(str).replace(/[–≤≥≠…]/g, (c) => ({ '–': '\x96', '≤': '<=', '≥': '>=', '≠': '<>', '…': '\x85' }[c])).replace(/[^\x20-\xFF]/g, '?').replace(/[\\()]/g, '\\$&');
  const wrap = (str, mw, fs) => {
    const L = []; let c = '';
    String(str).split(' ').forEach((w) => { const q = c ? c + ' ' + w : w; if (c && tw(q) * fs > mw) { L.push(c); c = w; } else c = q; });
    L.push(c); return L.slice(0, 3);
  };
  function exportPdf() {
    const t = cur(), D = din();
    if (!t.nodes.length) return say('Nichts zu exportieren');
    const PW = 842, PH = 595, mm = 2.8346, fl = D ? 20 * mm : 28, fo = D ? 10 * mm : 28, tb = D ? 20 * mm : 0;
    const x0 = Math.min(...t.nodes.map((n) => n.x)) - 30, y0 = Math.min(...t.nodes.map((n) => n.y)) - 10;
    const x1 = Math.max(...t.nodes.map((n) => n.x + sw(n))) + 20, y1 = Math.max(...t.nodes.map((n) => n.y + sh(t, n))) + 10;
    const ax = fl + 14, top = fo + 14 + (D ? 0 : 20), aw = PW - fo - ax - 14, ah = PH - top - fo - 14 - tb;
    const s = Math.min(aw / (x1 - x0), ah / (y1 - y0), 0.9), ox = ax + (aw - (x1 - x0) * s) / 2, oy = top + (ah - (y1 - y0) * s) / 2;
    const m = (x, y) => [ox + (x - x0) * s, PH - oy - (y - y0) * s];
    const o = [], f2 = (v) => v.toFixed(2);
    const path = (pts, close, paint) => o.push(pts.map(([x, y], i) => `${f2(x)} ${f2(y)} ${i ? 'l' : 'm'}`).join(' ') + (close ? ' h ' : ' ') + paint);
    const txt = (x, y, str, fs, ctr, bold) => o.push(`BT /F${bold ? 2 : 1} ${f2(fs)} Tf ${f2(ctr ? x - (tw(str) * fs) / 2 : x)} ${f2(y)} Td (${enc(str)}) Tj ET`);
    const circ = (cx, cy, r) => { const k = 0.5523 * r, c = (a, b) => `${f2(a)} ${f2(b)}`; o.push(`${c(cx + r, cy)} m ${c(cx + r, cy + k)} ${c(cx + k, cy + r)} ${c(cx, cy + r)} c ${c(cx - k, cy + r)} ${c(cx - r, cy + k)} ${c(cx - r, cy)} c ${c(cx - r, cy - k)} ${c(cx - k, cy - r)} ${c(cx, cy - r)} c ${c(cx + k, cy - r)} ${c(cx + r, cy - k)} ${c(cx + r, cy)} c B`); };
    o.push('0 G 0 g');
    if (D) {
      const bx = PW - fo - 180 * mm, bw = 180 * mm, c1 = bx + bw * 0.62, c2 = bx + bw * 0.82;
      o.push('1.4 w'); path([[fl, fo], [PW - fo, fo], [PW - fo, PH - fo], [fl, PH - fo]], 1, 'S');
      path([[bx, fo], [bx + bw, fo], [bx + bw, fo + tb], [bx, fo + tb]], 1, 'S'); path([[c1, fo], [c1, fo + tb]], 0, 'S'); path([[c2, fo], [c2, fo + tb]], 0, 'S');
      txt(bx + 4, fo + tb - 9, 'Benennung', 6); txt(bx + 4, fo + 25, S.name, 13, 0, 1); txt(bx + 4, fo + 8, 'Datenflussplan nach DIN 66001 – ' + t.name, 7);
      txt(c1 + 4, fo + tb - 9, 'Datum', 6); txt(c1 + 4, fo + 8, new Date().toLocaleDateString('de-DE'), 10);
      txt(c2 + 4, fo + tb - 9, 'Blatt', 6); txt(c2 + 4, fo + 8, '1/1', 10);
    } else txt(fl, PH - fo - 4, S.name + ' – ' + t.name, 14, 0, 1);
    o.push(`${f2(Math.max(0.5, 1.5 * s))} w`);
    t.edges.forEach((e) => {
      const a = byId(t, e.from), b = byId(t, e.to);
      if (!a || !b || e.port >= portN(t, b)) return;
      const [px, py] = outPt(t, a), [qx, qy] = inPt(t, b, e.port);
      if (D) {
        path(route(t, e, a, b, px, py, qx, qy).map(([x, y]) => m(x, y)), 0, 'S');
        path([[qx, qy], [qx - 4.5, qy - 10], [qx + 4.5, qy - 10]].map(([x, y]) => m(x, y)), 1, 'f');
      } else {
        const [a1, b1] = m(px, py), [a2, b2] = m(qx, qy), d = Math.max(40, Math.abs(qx - px) / 2) * s;
        path([[qx, qy], [qx - 10, qy - 4.5], [qx - 10, qy + 4.5]].map(([x, y]) => m(x, y)), 1, 'f');
        o.push(`${f2(a1)} ${f2(b1)} m ${f2(a1 + d)} ${f2(b1)} ${f2(a2 - d)} ${f2(b2)} ${f2(a2)} ${f2(b2)} c S`);
      }
    });
    t.nodes.forEach((n) => {
      const w = sw(n), h = sh(t, n), P = (a) => a.map(([x, y]) => m(n.x + x, n.y + y));
      o.push('1 g');
      if (D && n.type === 'split') circ(...m(n.x + 20, n.y + 20), 19 * s);
      else if (D && n.fn === 'WENN') path(P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]), 1, 'B');
      else if (D && n.type !== 'fn') path(P([[14, 0], [w, 0], [w - 14, h], [0, h]]), 1, 'B');
      else {
        path(P([[0, 0], [w, 0], [w, h], [0, h]]), 1, 'B');
        if (D && FN[n.fn] && FN[n.fn].cat === CF) { path(P([[10, 0], [10, h]]), 0, 'S'); path(P([[w - 10, 0], [w - 10, h]]), 0, 'S'); }
      }
      o.push('0 g');
      if (n.type === 'split') return;
      const v = n.type === 'input' ? n.val : n.type === 'cell' || n.type === 'range' ? n.ref : null;
      wrap(v != null ? `${dtitle(t, n)}: ${v}` : dtitle(t, n), DW - 44, 12).forEach((ln, i, A) => {
        const [cx, cy] = m(n.x + w / 2, n.y + h / 2 + (i - (A.length - 1) / 2) * 14 + 4);
        txt(cx, cy, ln, 12 * s, 1);
      });
      if (D && n.fn === 'WENN') {
        const j = inPt(t, n, 1), q = inPt(t, n, 2);
        txt(...m(j[0] - 14, j[1] - 3), 'ja', 8 * s, 1); txt(...m(q[0] + 16, q[1] - 3), 'nein', 8 * s, 1);
      }
    });
    const stream = o.join('\n');
    const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources<</Font<</F1 4 0 R/F2 5 0 R>>>>/Contents 6 0 R>>`,
      '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
      `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`];
    let pdf = '%PDF-1.4\n'; const off = [];
    objs.forEach((b, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${b}\nendobj\n`; });
    const xr = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Uint8Array.from(pdf, (c) => c.charCodeAt(0))], { type: 'application/pdf' }));
    a.download = S.name.replace(/[^\wÄÖÜäöüß-]+/g, '_') + '.pdf';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('PDF exportiert');
  }

  function build(t, term) {
    const ast = parse(term[0] === '=' ? term.slice(1) : term);
    const mk = (type, x) => { const n = { id: uid(), type, x: 0, y: 0, ...x }; t.nodes.push(n); return n; };
    const link = (a, b, port) => t.edges.push({ id: uid(), from: a.id, to: b.id, port });
    const walk = (a) => {
      switch (a.t) {
        case 'n': return mk('input', { val: a.v });
        case 's': return mk('input', { val: `"${a.v}"` });
        case 'b': return mk('input', { val: a.v ? 'WAHR' : 'FALSCH' });
        case 'c': return mk('cell', { ref: a.v });
        case 'r': return mk('range', { ref: a.v });
        case 'w': return t.nodes.find((n) => n.type === 'input' && n.label === a.v) || mk('input', { label: a.v, val: '0' });
        case 'neg': { const n = mk('fn', { fn: 'neg' }); link(walk(a.x), n, 0); return n; }
        case 'op': { const n = mk('fn', { fn: a.op }); link(walk(a.l), n, 0); link(walk(a.r), n, 1); return n; }
        default: {
          const f = FN[a.n];
          if (!f) fail('#NAME? ' + a.n);
          const n = mk('fn', { fn: a.n });
          a.a.forEach((x, i) => link(walk(x), n, i));
          return n;
        }
      }
    };
    const o = mk('output');
    link(walk(ast), o, 0);
    if (din()) dinFix(t);
    tidy(t);
  }

  /* ---------- Verlauf, Speichern ---------- */
  const snap = () => JSON.stringify({ name: S.name, tabs: S.tabs, cells: S.cells, style: S.style });
  const push = () => { undo.push(snap()); if (undo.length > 100) undo.shift(); redo = []; };
  function restore(js) {
    const o = JSON.parse(js);
    S.name = o.name; S.tabs = o.tabs; S.cells = o.cells; S.style = o.style || 'std';
    if (!S.tabs.some((t) => t.id === S.active)) S.active = 'main';
    sel = null; draw();
  }
  const doUndo = () => { if (undo.length) { redo.push(snap()); restore(undo.pop()); } };
  const doRedo = () => { if (redo.length) { undo.push(snap()); restore(redo.pop()); } };
  const save = () => {
    try { localStorage.setItem(LS, JSON.stringify(S)); localStorage.setItem(PROJECT_ID_LS, currentProjectId); }
    catch (e) { say('Autosave nicht möglich'); }
  };
  const later = () => { clearTimeout(saveT); saveT = setTimeout(save, 300); };
  function archivedProjects() {
    const raw = localStorage.getItem(PROJECTS_LS);
    if (!raw) return [];
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) fail('Projektarchiv ist ungültig');
    return items;
  }
  function renderProjectsMenu() {
    const projects = archivedProjects();
    $('projects').querySelector('.menu-list').innerHTML = projects.length
      ? projects.map((project) => `<button type="button" data-project="${esc(project.id)}">${esc(project.name || 'Unbenanntes Projekt')}</button>`).join('')
      : '<span class="menu-empty">Keine weiteren Projekte</span>';
  }
  function archiveCurrentProject() {
    const projects = archivedProjects();
    const saved = { id: currentProjectId, name: S.name, state: JSON.parse(JSON.stringify(S)) };
    const index = projects.findIndex((project) => project.id === currentProjectId);
    if (index < 0) projects.unshift(saved); else projects[index] = saved;
    localStorage.setItem(PROJECTS_LS, JSON.stringify(projects));
    renderProjectsMenu();
  }
  function startImportedProject(name, state) {
    if (state && (!Array.isArray(state.tabs) || !state.tabs.length)) fail('Keine gültige Datenfluss-Datei');
    archiveCurrentProject();
    if (state) load(state);
    else {
      S = fresh();
      undo = []; redo = []; sel = null; SC = 'A1';
    }
    S.name = name || S.name;
    currentProjectId = uid();
    localStorage.setItem(PROJECT_ID_LS, currentProjectId);
  }
  function switchProject(id) {
    const target = archivedProjects().find((project) => project.id === id);
    if (!target || !target.state || !Array.isArray(target.state.tabs) || !target.state.tabs.length) fail('Gespeichertes Projekt nicht gefunden oder ungültig');
    archiveCurrentProject();
    load(target.state);
    currentProjectId = target.id;
    localStorage.setItem(PROJECTS_LS, JSON.stringify(archivedProjects().filter((project) => project.id !== id)));
    localStorage.setItem(PROJECT_ID_LS, currentProjectId);
    save(); draw(); fit(); renderProjectsMenu();
    $('projects').open = false;
    say('Projekt geöffnet: ' + S.name);
  }
  function load(o) {
    if (!o || !Array.isArray(o.tabs) || !o.tabs.length) fail('Keine gültige Datenfluss-Datei');
    S = { ...fresh(), ...o };
    S.tabs.forEach((t) => { t.nodes = t.nodes || []; t.edges = t.edges || []; });
    if (!S.tabs.some((t) => t.id === 'main')) S.tabs[0].id = 'main';
    if (!S.tabs.some((t) => t.id === S.active)) S.active = 'main';
    undo = []; redo = []; sel = null; SC = 'A1';
  }

  /* ---------- Darstellung ---------- */
  const VP = $('viewport'), W = $('world'), EG = $('edges');
  const applyView = () => {
    const v = S.view;
    W.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
    VP.style.backgroundSize = `${24 * v.z}px ${24 * v.z}px`;
    VP.style.backgroundPosition = `${v.x - 12 * v.z}px ${v.y - 12 * v.z}px`;
    $('zLbl').textContent = Math.round(v.z * 100) + ' %';
    later();
  };
  const toWorld = (cx, cy) => { const r = VP.getBoundingClientRect(), v = S.view; return [(cx - r.left - v.x) / v.z, (cy - r.top - v.y) / v.z]; };
  const zoomAt = (f, cx, cy) => {
    const v = S.view, r = VP.getBoundingClientRect(), z = Math.min(2.5, Math.max(0.2, v.z * f)), k = z / v.z;
    cx -= r.left; cy -= r.top;
    v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.z = z;
    applyView();
  };
  function fit() {
    const t = cur(), R = VP.getBoundingClientRect();
    if (!t.nodes.length) { S.view = { x: 60, y: 60, z: 1 }; return applyView(); }
    const x0 = Math.min(...t.nodes.map((n) => n.x)), y0 = Math.min(...t.nodes.map((n) => n.y));
    const x1 = Math.max(...t.nodes.map((n) => n.x + sw(n))), y1 = Math.max(...t.nodes.map((n) => n.y + sh(t, n)));
    const z = Math.min(1.2, Math.max(0.2, Math.min((R.width - 80) / (x1 - x0), (R.height - 80) / (y1 - y0))));
    S.view = { z, x: (R.width - (x1 - x0) * z) / 2 - x0 * z, y: (R.height - (y1 - y0) * z) / 2 - y0 * z };
    applyView();
  }
  function palette() {
    const q = $('search').value.toLowerCase(), G = new Map([['Ein- und Ausgabe', [
      ['input', '123', 'Eingabe (Wert)'], ['output', '▶', 'Ausgabe'], ['split', '●', 'Verteiler'], ['cell', 'A1', 'Zellbezug'], ['range', 'A:A', 'Bereich',
      ]].map(([t, i, l]) => ({ d: `data-t="${t}"`, i, l, k: 'k-' + t }))]]);
    Object.values(FN).forEach((f) => {
      if (!G.has(f.cat)) G.set(f.cat, []);
      G.get(f.cat).push({ d: `data-fn="${esc(f.name)}"`, i: f.name.length < 3 ? f.name : 'ƒ', l: f.label, k: f.cat === CF ? 'k-cf' : 'k-fn' });
    });
    let h = '';
    G.forEach((a, g) => {
      a = a.filter((x) => x.l.toLowerCase().includes(q));
      if (!a.length) return;
      h += `<div class="grp" data-g="${esc(g)}">${hidden.has(g) && !q ? '▶' : '▼'} ${esc(g)}</div>`;
      if (q || !hidden.has(g)) h += a.map((x) => `<div class="pitem" draggable="true" ${x.d}><span class="ico ${x.k}">${esc(x.i)}</span>${esc(x.l)}</div>`).join('');
    });
    $('palette').innerHTML = h;
  }
  function tabs() {
    $('tabs').innerHTML = S.tabs.map((t) => `<button class="tab${t.id === S.active ? ' on' : ''}" data-id="${t.id}">${esc(t.id === 'main' ? t.name : 'ƒ ' + t.name)}${t.id === 'main' ? '' : '<span class="x" data-x="1">×</span>'}</button>`).join('')
      + '<button class="tab add" id="tAdd">+ Funktion</button>';
  }
  function nodeHtml(t, n) {
    if (din()) return dinHtml(t, n);
    const f = n.type === 'fn' ? FN[n.fn] : null, np = portN(t, n);
    const kind = n.type === 'fn' ? (f && f.cat === CF ? 'cf' : 'fn') : n.type;
    const ttl = n.type === 'fn' ? n.fn : n.type === 'input' && n.label ? n.label : NAMES[n.type];
    const ico = n.type === 'fn' ? (n.fn.length < 3 ? n.fn : 'ƒ') : { input: '123', output: '▶', split: '●', cell: 'A1', range: 'A:A' }[n.type];
    let rows = '', ports = '';
    if (n.type === 'input') rows = `<div class="row input-row"><input class="nin" data-f="val" value="${esc(n.val)}" aria-label="Wert"></div>`;
    else if (n.type === 'cell' || n.type === 'range') rows = `<div class="row input-row"><input class="nin" data-f="ref" value="${esc(n.ref)}" aria-label="Bezug"></div><div class="row nval"></div>`;
    else {
      for (let i = 0; i < np; i++) {
        const lb = n.type === 'fn' ? (f && f.params ? f.params[i] : n.fn === 'WENN' ? ['Bedingung', 'dann', 'sonst'][i] : 'abcdefgh'[i]) : n.type === 'output' ? 'Ergebnis' : 'Wert';
        rows += `<div class="row plabel">${esc(lb)}</div>`;
        ports += `<i class="port in" data-i="${i}" style="top:${40 + 24 * i}px"></i>`;
      }
      rows += '<div class="row nval"></div>';
    }
    if (n.type !== 'output') ports += '<i class="port out" style="top:40px"></i>';
    return `<div class="node" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px"><div class="nhead"><span class="ico k-${kind}">${esc(ico)}</span><span class="ttl">${esc(ttl)}</span></div>${rows}${ports}</div>`;
  }
  function drawEdges(tmp) {
    const t = cur();
    let h = '';
    t.edges.forEach((e) => {
      const a = byId(t, e.from), b = byId(t, e.to);
      if (!a || !b || e.port >= portN(t, b)) return;
      const [x1, y1] = outPt(t, a), [x2, y2] = inPt(t, b, e.port), d = Math.max(40, Math.abs(x2 - x1) / 2);
      const r = LAST[a.id], c = r ? (r.e ? 'err' : tp(r.v)) : '';
      const p = din() ? 'M' + route(t, e, a, b, x1, y1, x2, y2).map((q) => q.join(' ')).join('L') : `M${x1} ${y1}C${x1 + d} ${y1},${x2 - d} ${y2},${x2} ${y2}`;
      h += `<path class="edge ${c}${sel && sel.id === e.id ? ' sel' : ''}" d="${p}"${din() ? ' marker-end="url(#ah)"' : ''}/><path class="hit" data-e="${e.id}" d="${p}"/>`;
    });
    EG.innerHTML = (din() ? DEFS : '') + h + (tmp || '');
  }
  function refresh() {
    CC = {};
    const t = cur(), cx = { tab: t, args: null, order: inOrder(t), m: {}, busy: new Set() };
    t.nodes.forEach((n) => { try { ev(cx, n); } catch (e) { /* Fehler stehen in cx.m */ } });
    LAST = cx.m;
    W.querySelectorAll('.node').forEach((el) => {
      const r = LAST[el.dataset.id], c = !r ? '' : r.e ? 'err' : tp(r.v);
      el.classList.remove('num', 'txt', 'bool', 'rng', 'err');
      if (c) { el.classList.add(c); el.dataset.t = c; } else delete el.dataset.t;
      const v = el.querySelector('.nval');
      if (v) v.textContent = r ? (r.e ? r.e : fmt(r.v)) : '';
    });
    drawEdges();
    $('grid').querySelectorAll('td[data-a]').forEach((td) => {
      const a = td.dataset.a, raw = S.cells[a] ?? '';
      td.className = a === SC ? 'cur' : '';
      if (raw === '') { td.textContent = ''; return; }
      try { const v = cellVal(a); td.textContent = fmt(v); if (typeof v === 'number') td.className += ' n'; }
      catch (e) { td.textContent = e.message; td.className += ' e'; }
    });
    later();
  }
  function inspect() {
    const t = cur(), n = sel && sel.k === 'n' && byId(t, sel.id);
    let h = '';
    if (n) {
      const f = FN[n.fn];
      h = `<h2>${esc(n.type === 'fn' ? n.fn : NAMES[n.type])}</h2><p>${esc(n.type === 'fn' ? (f ? f.label : 'Unbekannte Funktion') : DESC[n.type])}</p>`;
      if (n.type === 'input') h += `<h3>Name (Parameter)</h3><input data-a="label" value="${esc(n.label || '')}" placeholder="z. B. netto">`;
      if (f && f.cat === CF) h += '<button data-a="open">Funktion bearbeiten</button>';
      h += `<h3>Term</h3><code>${esc(termOf(t, n) || '–')}</code><button data-a="del">Baustein löschen</button>`;
    } else {
      const outs = t.nodes.filter((o) => o.type === 'output');
      h = `<h2>${esc(t.name)}</h2><p>Wähle einen Baustein aus, um ihn zu bearbeiten. So entsteht ein Datenfluss:<br>① Eingaben oder Zellbezüge einfügen<br>② Funktionen dazwischen setzen<br>③ alles mit einer Ausgabe verbinden</p>`;
      if (t.id === 'main') h += '<h3>Als Funktion speichern</h3><input id="fnName" placeholder="Name, z. B. BRUTTO"><button data-a="mkfn">Diagramm → Funktion</button><p>Benannte Eingaben werden zu Parametern, die Ausgabe zum Rückgabewert.</p>';
      else h += `<h3>Funktionsname</h3><input data-a="fname" value="${esc(t.name)}"><p>Parameter: ${esc((FN[t.name] ? FN[t.name].params : []).join('; ') || 'keine')}. Die Eingaben stehen von oben nach unten für Argument 1, 2, …</p>`;
      h += '<h3>Termdarstellung</h3>' + (outs.length ? outs.map((o) => `<code>=${esc(strip(termOf(t, o)))}</code>`).join('') : '<p>Füge eine Ausgabe hinzu, um den Term zu sehen.</p>');
      h += '<h3>Term → Datenflussdiagramm</h3><textarea id="tIn" rows="2" placeholder=\'z. B. =WENN(A1>=50;"ja";"nein")\'></textarea><button class="primary" data-a="conv">In Diagramm umwandeln</button><p>Trenne Argumente mit ; und Dezimalstellen mit ,. Unbekannte Namen werden zu benannten Eingaben.</p>';
    }
    $('insp').innerHTML = h;
  }
  function draw() {
    anim++;
    syncFns();
    const sig = Object.values(FN).filter((f) => f.cat === CF).map((f) => f.label).join('|');
    if (sig !== fnSig) { fnSig = sig; palette(); }
    const t = cur();
    $('name').value = S.name;
    const design = S.style || 'std';
    document.body.classList.toggle('din', din());
    $('dsn').querySelector('.menu-label').textContent = design === 'din' ? 'Design: DIN 66001' : 'Design: Standard';
    $('dsn').querySelectorAll('[data-design]').forEach((option) => option.setAttribute('aria-pressed', String(option.dataset.design === design)));
    tabs();
    W.querySelectorAll('.node').forEach((e) => e.remove());
    W.insertAdjacentHTML('beforeend', t.nodes.map((n) => nodeHtml(t, n)).join(''));
    $('empty').hidden = t.nodes.length > 0;
    selUI(); refresh(); applyView();
  }
  function selUI() {
    W.querySelectorAll('.node').forEach((e) => e.classList.toggle('sel', !!sel && sel.k === 'n' && sel.id === e.dataset.id));
    drawEdges(); inspect();
  }
  const select = (s) => { sel = s; selUI(); };

  /* ---------- Aktionen ---------- */
  function addNode(sp, x, y) {
    push();
    const n = { id: uid(), type: sp.t || 'fn', x: snp(x), y: snp(y) };
    if (sp.fn) n.fn = sp.fn;
    if (n.type === 'input') n.val = '0';
    if (n.type === 'cell') n.ref = SC;
    if (n.type === 'range') n.ref = 'A1:A3';
    cur().nodes.push(n);
    sel = { k: 'n', id: n.id };
    draw();
  }
  function del() {
    if (!sel) return;
    const t = cur();
    push();
    if (sel.k === 'n') { t.nodes = t.nodes.filter((n) => n.id !== sel.id); t.edges = t.edges.filter((e) => e.from !== sel.id && e.to !== sel.id); }
    else t.edges = t.edges.filter((e) => e.id !== sel.id);
    sel = null; draw();
  }
  function validName(raw) {
    const n = raw.trim().toUpperCase().replace(/\s+/g, '_');
    if (!/^[A-ZÄÖÜ_][A-ZÄÖÜ0-9_.]*$/.test(n) || /^[A-Z]+\d+$/.test(n)) return say('Ungültiger Funktionsname'), null;
    if (FN[n] && FN[n].cat !== CF) return say('Name ist bereits eine Standardfunktion'), null;
    if (S.tabs.some((t) => t.name === n)) return say('Name ist schon vergeben'), null;
    return n;
  }
  function newFn(name, src) {
    push();
    const t = { id: uid(), name, nodes: src ? JSON.parse(JSON.stringify(src.nodes)) : [], edges: src ? JSON.parse(JSON.stringify(src.edges)) : [] };
    S.tabs.push(t); S.active = t.id; sel = null;
    draw(); fit();
    say(src ? `Funktion ${name} gespeichert` : 'Setze Eingaben und eine Ausgabe, dann ist die Funktion einsatzbereit');
  }
  const EX = [
    { n: 'Bestanden-Prüfung', t: '=WENN(punkte>=50;"bestanden";"durchgefallen")' },
    { n: 'Preis mit MwSt.', t: '=RUNDEN(netto*(1+satz/100);2)' },
    { n: 'Summe aus Tabelle', c: { A1: '12', A2: '30', A3: '7', B1: '=MITTELWERT(A1:A3)' }, t: '=SUMME(A1:A3)*2' },
    { n: 'Eigene Funktion: Fakultät', f: ['FAK', '=WENN(n<=1;1;n*FAK(n-1))'], t: '=FAK(5)' },
  ];
  function example(i) {
    const e = EX[i];
    const st = S.style; S = fresh(); S.style = st; S.name = e.n; S.cells = e.c || {};
    try {
      if (e.f) { const t = { id: uid(), name: e.f[0], nodes: [], edges: [] }; S.tabs.push(t); FN[t.name] = { cat: CF, name: t.name, min: 1, max: 1 }; build(t, e.f[1]); }
      syncFns(); build(S.tabs[0], e.t);
    } catch (x) { say(x.message); }
    undo = []; redo = []; sel = null; SC = 'A1'; draw(); fit();
  }
  function convert(term) {
    const t = cur();
    try {
      push(); const sn = snap();
      const tmp = { nodes: [], edges: [] };
      build(tmp, term);
      const dy = t.nodes.length ? Math.max(...t.nodes.map((n) => n.y + sh(t, n))) + 40 : 0;
      tmp.nodes.forEach((n) => { n.y += dy; });
      t.nodes.push(...tmp.nodes); t.edges.push(...tmp.edges);
      draw(); fit();
    } catch (e) { undo.pop(); say('Term nicht umwandelbar: ' + e.message); }
  }

  /* ---------- Datenfluss-Animation ---------- */
  let anim = 0;
  /* Zeitpunkt eines Bausteins = Länge des längsten Wegs bis zu ihm; ein Punkt fährt von der Fertigstellung der Quelle bis zum Start des Ziels. */
  function runAnim() {
    refresh();
    const t = cur(), T = {}, busy = new Set(), ns = 'http://www.w3.org/2000/svg';
    const ok = (e) => { const b = byId(t, e.to); return b && byId(t, e.from) && e.port < portN(t, b) && EG.querySelector(`.hit[data-e="${e.id}"]`); };
    const lv = (n) => {
      if (T[n.id] != null) return T[n.id];
      if (busy.has(n.id)) return 0;
      busy.add(n.id);
      const ins = t.edges.filter((e) => e.to === n.id && ok(e));
      return (T[n.id] = ins.length ? 1 + Math.max(...ins.map((e) => lv(byId(t, e.from)))) : 0);
    };
    t.nodes.forEach(lv);
    const es = t.edges.filter(ok);
    if (!es.length) return say('Nichts zu animieren – verbinde zuerst Bausteine');
    const id = ++anim, end = Math.max(...Object.values(T));
    const g = document.createElementNS(ns, 'g');
    EG.appendChild(g);
    const dots = es.map((e) => {
      const p = EG.querySelector(`.hit[data-e="${e.id}"]`).previousElementSibling, r = LAST[e.from];
      const d = document.createElementNS(ns, 'g');
      d.setAttribute('class', 'dot ' + (r ? (r.e ? 'err' : tp(r.v)) : ''));
      d.style.display = 'none';
      d.innerHTML = `<circle r="5"/><text x="9" y="-7">${esc(r ? (r.e ? r.e : fmt(r.v)) : '')}</text>`;
      g.appendChild(d);
      return { d, p, len: p.getTotalLength(), a: T[e.from], b: T[e.to] };
    });
    const els = {};
    W.querySelectorAll('.node').forEach((el) => { el.classList.remove('done', 'fire'); els[el.dataset.id] = el; });
    W.classList.add('running');
    const stop = () => { g.remove(); W.classList.remove('running'); Object.values(els).forEach((el) => el.classList.remove('done', 'fire')); };
    let x = 0, last = performance.now();
    const frame = (now) => {
      if (id !== anim) return;
      if (!g.isConnected) return stop();
      x += (Math.min(now - last, 100) * (+$('speed').value || 1)) / 900; last = now;
      Object.keys(T).forEach((k) => { const el = els[k]; if (el) { el.classList.toggle('done', x >= T[k]); el.classList.toggle('fire', x >= T[k] && x < T[k] + 0.5); } });
      dots.forEach((o) => {
        const q = (x - o.a) / (o.b - o.a), on = q >= 0 && q < 1;
        o.d.style.display = on ? '' : 'none';
        if (on) { const pt = o.p.getPointAtLength(o.len * q); o.d.setAttribute('transform', `translate(${pt.x},${pt.y})`); }
      });
      if (x > end + 0.8) return stop();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ---------- Ereignisse ---------- */
  $('palette').addEventListener('click', (e) => {
    const g = e.target.closest('.grp'), it = e.target.closest('.pitem');
    if (g) { hidden.has(g.dataset.g) ? hidden.delete(g.dataset.g) : hidden.add(g.dataset.g); palette(); }
    if (it) {
      const R = VP.getBoundingClientRect(), k = cur().nodes.length % 6 * 20;
      const [x, y] = toWorld(R.left + R.width / 2 - 88 + k, R.top + R.height / 2 - 40 + k);
      addNode({ t: it.dataset.t, fn: it.dataset.fn }, x, y);
    }
  });
  $('palette').addEventListener('dragstart', (e) => { const it = e.target.closest('.pitem'); dragSpec = it && { t: it.dataset.t, fn: it.dataset.fn }; });
  VP.addEventListener('dragover', (e) => e.preventDefault());
  VP.addEventListener('drop', (e) => { e.preventDefault(); if (dragSpec) { const [x, y] = toWorld(e.clientX, e.clientY); addNode(dragSpec, x - 88, y - 17); dragSpec = null; } });
  $('search').addEventListener('input', palette);

  VP.addEventListener('pointerdown', (e) => {
    const t = e.target;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) {
      const [p, q] = [...ptrs.values()];
      drag = { k: 'pinch', d0: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, z0: S.view.z, w: toWorld((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) };
      return;
    }
    if (ptrs.size > 2) return;
    if (e.button || t.closest('.runbar,.legend,.zoom')) return;
    const node = t.closest('.node'), id = node && node.dataset.id, cn = cur();
    if (t.closest('.hit')) return select({ k: 'e', id: t.closest('.hit').dataset.e });
    if (t.matches('input')) return select({ k: 'n', id });
    if (t.closest('.port.out')) { e.preventDefault(); VP.classList.add('wiring'); drag = { k: 'wire', id }; return; }
    if (node) {
      select({ k: 'n', id });
      if (t.closest('.nhead,.dtxt,.shape')) { const n = byId(cn, id); drag = { k: 'node', n, el: node, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false }; }
      return;
    }
    select(null);
    drag = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: S.view.x, vy: S.view.y };
  });
  window.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (!drag) return;
    if (drag.k === 'pinch') {
      if (ptrs.size < 2) return;
      const [p, q] = [...ptrs.values()], r = VP.getBoundingClientRect(), v = S.view;
      v.z = Math.min(2.5, Math.max(0.2, (drag.z0 * Math.hypot(p[0] - q[0], p[1] - q[1])) / drag.d0));
      v.x = (p[0] + q[0]) / 2 - r.left - drag.w[0] * v.z; v.y = (p[1] + q[1]) / 2 - r.top - drag.w[1] * v.z;
      return applyView();
    }
    const v = S.view;
    if (drag.k === 'pan') { v.x = drag.vx + e.clientX - drag.sx; v.y = drag.vy + e.clientY - drag.sy; applyView(); }
    else if (drag.k === 'node') {
      if (!drag.moved) { push(); drag.moved = true; }
      drag.n.x = snp(drag.ox + (e.clientX - drag.sx) / v.z); drag.n.y = snp(drag.oy + (e.clientY - drag.sy) / v.z);
      drag.el.style.left = drag.n.x + 'px'; drag.el.style.top = drag.n.y + 'px';
      drawEdges();
    } else {
      const a = byId(cur(), drag.id), [x, y] = toWorld(e.clientX, e.clientY), [x1, y1] = outPt(cur(), a), d = Math.max(40, Math.abs(x - x1) / 2);
      drawEdges(`<path class="edge tmp" d="M${x1} ${y1}C${x1 + d} ${y1},${x - d} ${y},${x} ${y}"/>`);
    }
  });
  window.addEventListener('pointercancel', (e) => {
    ptrs.delete(e.pointerId);
    if (drag && drag.k === 'wire') { drag = null; VP.classList.remove('wiring'); drawEdges(); }
    else if (drag && drag.k === 'pinch') drag = null;
  });
  window.addEventListener('pointerup', (e) => {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    const d = drag; drag = null;
    if (d.k === 'pinch') return;
    if (d.k === 'wire') {
      VP.classList.remove('wiring');
      const p = document.elementFromPoint(e.clientX, e.clientY), port = p && p.closest('.port.in'), nd = port && port.closest('.node');
      if (nd && nd.dataset.id !== d.id) {
        const t = cur(), i = +port.dataset.i;
        push();
        t.edges = t.edges.filter((x) => !(x.to === nd.dataset.id && x.port === i));
        t.edges.push({ id: uid(), from: d.id, to: nd.dataset.id, port: i });
        if (din() && dinFix(t)) say('DIN 66001: Ein Ausgang je Sinnbild, Ablauf von oben nach unten – Diagramm angepasst');
        draw();
      } else drawEdges();
    } else if (d.k === 'node') { if (din() && dinFix(cur())) { say('DIN 66001: Ein Ausgang je Sinnbild, Ablauf von oben nach unten – Diagramm angepasst'); draw(); } else refresh(); }
  });
  VP.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); }, { passive: false });
  W.addEventListener('input', (e) => {
    const f = e.target.dataset.f, n = f && byId(cur(), e.target.closest('.node').dataset.id);
    if (!n) return;
    if (!typing) { push(); typing = true; }
    n[f] = e.target.value;
    if (f === 'ref') n.ref = n.ref.toUpperCase();
    refresh();
  });
  W.addEventListener('change', () => { typing = false; draw(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const menu = document.querySelector('.menu[open]');
      if (menu) { menu.open = false; menu.querySelector('summary').focus(); e.preventDefault(); return; }
    }
    const k = e.key.toLowerCase(), typingNow = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && k === 'z' && !typingNow) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y' && !typingNow) { e.preventDefault(); doRedo(); }
    else if ((k === 'delete' || k === 'backspace') && !typingNow) { e.preventDefault(); del(); }
  });

  $('tabs').addEventListener('click', (e) => {
    if (e.target.id === 'tAdd') { const n = validName(prompt('Name der neuen Funktion (z. B. BRUTTO):') || ''); return n && newFn(n); }
    const b = e.target.closest('.tab');
    if (!b) return;
    if (e.target.dataset.x) {
      if (!confirm('Diese Funktion löschen?')) return;
      push(); S.tabs = S.tabs.filter((t) => t.id !== b.dataset.id); S.active = 'main';
    } else S.active = b.dataset.id;
    sel = null; draw(); fit();
  });
  $('insp').addEventListener('click', (e) => {
    const a = e.target.dataset.a, t = cur();
    if (a === 'del') del();
    else if (a === 'open') { const x = S.tabs.find((q) => q.name === byId(t, sel.id).fn); if (x) { S.active = x.id; sel = null; draw(); fit(); } }
    else if (a === 'conv') convert($('tIn').value);
    else if (a === 'mkfn') { const n = validName($('fnName').value); if (n) newFn(n, t); }
  });
  $('insp').addEventListener('change', (e) => {
    const a = e.target.dataset.a, t = cur();
    if (a === 'label') { push(); byId(t, sel.id).label = e.target.value.trim(); draw(); }
    if (a === 'fname') {
      const old = t.name; t.name = old; const n = validName(e.target.value);
      if (!n) return draw();
      push(); S.tabs.forEach((q) => q.nodes.forEach((x) => { if (x.fn === old) x.fn = n; }));
      t.name = n; draw();
    }
  });

  $('bRun').onclick = runAnim;
  $('speed').oninput = (e) => { $('spdLbl').textContent = e.target.value.replace('.', ',') + '×'; };
  $('zIn').onclick = () => { const r = VP.getBoundingClientRect(); zoomAt(1.2, r.left + r.width / 2, r.top + r.height / 2); };
  $('zOut').onclick = () => { const r = VP.getBoundingClientRect(); zoomAt(1 / 1.2, r.left + r.width / 2, r.top + r.height / 2); };
  $('zFit').onclick = fit;
  $('zTidy').onclick = () => { push(); if (din()) dinFix(cur()); tidy(cur()); draw(); fit(); };
  $('bUndo').onclick = doUndo;
  $('bRedo').onclick = doRedo;
  $('name').onchange = (e) => { push(); S.name = e.target.value.trim() || 'Mein Datenfluss'; later(); };
  $('bNew').onclick = () => { if (confirm('Neues, leeres Projekt beginnen?')) { const st = S.style; S = fresh(); S.style = st; undo = []; redo = []; sel = null; draw(); } };
  $('projects').addEventListener('click', (e) => {
    const option = e.target.closest('[data-project]');
    if (!option) return;
    try { switchProject(option.dataset.project); }
    catch (error) { say('Projektwechsel fehlgeschlagen: ' + error.message); }
  });
  $('bSave').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ dfw: 1, ...S }, null, 2)], { type: 'application/json' }));
    a.download = S.name.replace(/[^\wÄÖÜäöüß-]+/g, '_') + '.json';
    a.click(); URL.revokeObjectURL(a.href); say('Exportiert');
  };
  document.querySelector('.import-menu').addEventListener('click', (e) => {
    const button = e.target.closest('[data-import]');
    if (!button) return;
    const input = $('file'), kind = button.dataset.import;
    input.dataset.import = kind;
    input.accept = kind === 'dfw' ? '.json,application/json' : kind === 'xlsx' ? '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : '.csv,.tsv,.txt,text/csv,text/tab-separated-values';
    document.querySelector('.import-menu').open = false;
    input.click();
  });
  $('file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const kind = e.target.dataset.import;
    try {
      if (kind === 'dfw') {
        const state = JSON.parse(await f.text()), name = state.name || f.name.replace(/\.[^.]+$/, '');
        startImportedProject(name, state);
        draw(); fit(); save(); renderProjectsMenu(); say('Geöffnet: ' + f.name);
      } else {
        const workbook = kind === 'xlsx' ? await readXlsx(f) : { rows: parseDelimited(await f.text(), f.name), formulas: [] };
        importRows(workbook.rows, f.name, workbook.formulas);
      }
    } catch (x) { say('Importfehler: ' + x.message); }
    finally { e.target.value = ''; }
  };
  $('examples').querySelector('.menu-list').innerHTML = EX.map((x, i) => `<button type="button" data-example="${i}">${esc(x.n)}</button>`).join('');
  $('examples').addEventListener('click', (e) => {
    const option = e.target.closest('[data-example]');
    if (!option) return;
    $('examples').open = false;
    $('examples').querySelector('.menu-label').textContent = 'Beispiele…';
    example(+option.dataset.example);
  });
  document.querySelector('.theme-menu').addEventListener('click', (e) => {
    const button = e.target.closest('[data-theme-choice]');
    if (!button) return;
    const theme = button.dataset.themeChoice;
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('dfw.theme', theme); } catch (x) { /* ignorieren */ }
    document.querySelector('.theme-menu').open = false;
  });
  $('dsn').addEventListener('click', (e) => {
    const option = e.target.closest('[data-design]');
    if (!option) return;
    $('dsn').open = false;
    if (option.dataset.design === (S.style || 'std')) return;
    push(); S.style = option.dataset.design; sel = null;
    S.tabs.forEach((t) => { if (din()) dinFix(t); tidy(t); });
    say(din() ? 'DIN 66001: Diagramm normgerecht ausgerichtet' : 'Standarddesign'); draw(); fit();
  });
  document.addEventListener('click', (e) => {
    const targetMenu = e.target.closest('.menu');
    document.querySelectorAll('.menu[open]').forEach((menu) => {
      if (menu !== targetMenu) menu.open = false;
    });
  });
  $('bPdf').onclick = exportPdf;
  $('bHelp').onclick = () => alert('Datenfluss-Werkstatt\n\n• Baustein links anklicken oder ins Diagramm ziehen\n• Vom rechten Punkt eines Bausteins zum linken Punkt eines anderen ziehen\n• Hintergrund ziehen = verschieben, Mausrad = zoomen\n• Entf löscht, Strg+Z / Strg+Y macht rückgängig / wiederholt\n• „+ Funktion“ legt eine eigene Funktion an; Eingaben = Parameter, Ausgabe = Ergebnis\n• Tabelle unten: Formeln mit = (z. B. =SUMME(A1:A3)); Tabellenimport über „Importieren“\n• „Farben“ wählt zwischen hellen und dunklen Farbschemas\n• Design „DIN 66001“ (Auswahl oben): genormte Sinnbilder, Ablauf von oben nach unten, ein Ausgang je Sinnbild (Verteiler werden automatisch eingefügt)\n• PDF: exportiert das aktuelle Diagramm als Vektor-PDF (A4 quer)\n• Alles wird automatisch im Browser gespeichert; Speichern/Importieren nutzt Datenfluss-Dateien.');

  /* ---------- Tabelle ---------- */
  let g = '<tr><th></th>' + Array.from({ length: COLS }, (_, c) => `<th>${colL(c + 1)}</th>`).join('') + '</tr>';
  for (let r = 1; r <= ROWS; r++) g += `<tr><td>${r}</td>${Array.from({ length: COLS }, (_, c) => `<td data-a="${colL(c + 1)}${r}"></td>`).join('')}</tr>`;
  $('grid').innerHTML = g;
  function parseDelimited(text, filename) {
    const source = text.replace(/^\uFEFF/, '');
    const firstLine = source.split(/\r\n|\n|\r/, 1)[0] || '';
    const candidates = filename.toLowerCase().endsWith('.tsv') ? ['\t'] : [',', ';', '\t'];
    const count = (line, delimiter) => {
      let n = 0, quoted = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') {
          if (quoted && line[i + 1] === '"') i++;
          else quoted = !quoted;
        } else if (!quoted && line[i] === delimiter) n++;
      }
      return n;
    };
    const delimiter = candidates.reduce((best, d) => count(firstLine, d) > count(firstLine, best) ? d : best);
    const rows = [], row = [];
    let field = '', quoted = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === '"') {
        if (quoted && source[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && c === delimiter) { row.push(field); field = ''; }
      else if (!quoted && (c === '\n' || c === '\r')) {
        if (c === '\r' && source[i + 1] === '\n') i++;
        row.push(field); rows.push([...row]); row.length = 0; field = '';
      } else field += c;
    }
    if (quoted) fail('Die CSV-Datei enthält ein nicht geschlossenes Anführungszeichen');
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  const EXCEL_FN = {
    SUM: 'SUMME', AVERAGE: 'MITTELWERT', COUNT: 'ANZAHL', COUNTA: 'ANZAHL2', PRODUCT: 'PRODUKT',
    IF: 'WENN', ROUND: 'RUNDEN', ROUNDUP: 'AUFRUNDEN', ROUNDDOWN: 'ABRUNDEN', SQRT: 'WURZEL',
    POWER: 'POTENZ', MOD: 'REST', AND: 'UND', OR: 'ODER', XOR: 'XODER', NOT: 'NICHT',
    LEFT: 'LINKS', RIGHT: 'RECHTS', MID: 'TEIL', LEN: 'LÄNGE', UPPER: 'GROSS', LOWER: 'KLEIN',
    TRIM: 'GLÄTTEN', CONCAT: 'VERKETTEN', CONCATENATE: 'VERKETTEN', VALUE: 'WERT',
    ISNUMBER: 'ISTZAHL', ISTEXT: 'ISTTEXT', TODAY: 'HEUTE', NOW: 'JETZT',
    YEAR: 'JAHR', MONTH: 'MONAT', DAY: 'TAG', DATE: 'DATUM',
  };
  function calcFormula(expression, sheetName) {
    let source = String(expression || '').trim().replace(/^=/, '');
    const sheetRef = /'((?:[^']|'')+)'!(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)/gi;
    source = source.replace(sheetRef, (full, quotedName, ref) => quotedName.replace(/''/g, "'") === sheetName ? ref : full);
    const unquotedSheetRef = /([A-Za-z_][A-Za-z0-9_. ]*)!(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)/g;
    source = source.replace(unquotedSheetRef, (full, name, ref) => name.trim() === sheetName ? ref : full);
    let result = '';
    for (let i = 0; i < source.length;) {
      const c = source[i];
      if (c === '"') {
        let end = i + 1;
        while (end < source.length) {
          if (source[end] === '"' && source[end + 1] === '"') end += 2;
          else if (source[end] === '"') { end++; break; }
          else end++;
        }
        result += source.slice(i, end); i = end; continue;
      }
      if (/\d/.test(c)) {
        const number = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(i));
        if (number) { result += number[0].replace('.', ','); i += number[0].length; continue; }
      }
      if (/[A-Za-z_]/.test(c)) {
        const word = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(source.slice(i))[0], upper = word.toUpperCase();
        let next = i + word.length;
        while (/\s/.test(source[next] || '')) next++;
        const call = source[next] === '(';
        if (upper === 'TRUE' || upper === 'FALSE') {
          result += upper === 'TRUE' ? 'WAHR' : 'FALSCH';
          i = call && source.slice(next, next + 2) === '()' ? next + 2 : i + word.length;
          continue;
        }
        result += call ? (EXCEL_FN[upper] || (FN[upper] ? upper : word)) : word;
        i += word.length; continue;
      }
      result += c === ',' ? ';' : c;
      i++;
    }
    return '=' + result;
  }
  function importRows(rows, filename, formulas = []) {
    if (!rows.length) fail('Die Datei enthält keine Tabellenwerte');
    const name = filename.replace(/\.[^.]+$/, '') || filename;
    startImportedProject(name);
    S.cells = {};
    CC = {};
    let count = 0;
    rows.slice(0, ROWS).forEach((row, r) => row.slice(0, COLS).forEach((value, c) => {
      const text = String(value ?? '');
      if (text !== '') {
        S.cells[colL(c + 1) + (r + 1)] = text;
        count++;
      }
    }));
    const graphs = [], unsupported = [];
    formulas.forEach(({ ref, expression, sheetName }) => {
      try {
        const term = calcFormula(expression, sheetName);
        const graph = { nodes: [], edges: [] };
        build(graph, term);
        S.cells[ref] = term;
        graphs.push(graph);
      } catch (error) {
        unsupported.push(`${ref}: ${error.message}`);
      }
    });
    const t = cur();
    graphs.forEach((graph) => {
      const dy = t.nodes.length ? Math.max(...t.nodes.map((node) => node.y + sh(t, node))) + 40 : 0;
      graph.nodes.forEach((node) => { node.y += dy; });
      t.nodes.push(...graph.nodes); t.edges.push(...graph.edges);
    });
    if (t.nodes.length) { if (din()) dinFix(t); tidy(t); }
    $('fx').value = S.cells[SC] ?? '';
    draw(); fit(); save(); renderProjectsMenu();
    const truncated = rows.length > ROWS || rows.some((row) => row.length > COLS);
    const formulaStatus = formulas.length ? `; ${graphs.length}/${formulas.length} Formeln als Diagramm` : '';
    const errorStatus = unsupported.length ? `; nicht unterstützt: ${unsupported.slice(0, 5).join(', ')}` : '';
    say(`${count} Tabellenwerte in neuem Projekt importiert${formulaStatus}${errorStatus}${truncated ? ' (auf A–Z und 50 Zeilen begrenzt)' : ''}`);
  }
  async function readXlsx(file) {
    if (file.size > 50 * 1024 * 1024) fail('Die XLSX-Datei ist größer als 50 MB');
    const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) fail('Ungültige oder beschädigte XLSX-Datei');
    const entries = new Map(), total = view.getUint16(end + 10, true), centralAt = view.getUint32(end + 16, true);
    if (total > 5000) fail('Die XLSX-Datei enthält zu viele Bestandteile');
    let offset = centralAt;
    for (let i = 0; i < total; i++) {
      if (view.getUint32(offset, true) !== 0x02014b50) fail('Ungültiges XLSX-Verzeichnis');
      const method = view.getUint16(offset + 10, true), compressedSize = view.getUint32(offset + 20, true), size = view.getUint32(offset + 24, true);
      const nameLength = view.getUint16(offset + 28, true), extraLength = view.getUint16(offset + 30, true), commentLength = view.getUint16(offset + 32, true);
      const localAt = view.getUint32(offset + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
      entries.set(name, { method, compressedSize, size, localAt });
      offset += 46 + nameLength + extraLength + commentLength;
    }
    const readEntry = async (name) => {
      const entry = entries.get(name);
      if (!entry) return null;
      if (entry.size > 50 * 1024 * 1024) fail('Ein Tabellenblatt ist größer als 50 MB');
      const at = entry.localAt;
      if (view.getUint32(at, true) !== 0x04034b50) fail('Ungültiger XLSX-Bestandteil');
      const dataAt = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
      const compressed = bytes.slice(dataAt, dataAt + entry.compressedSize);
      if (entry.method === 0) return new TextDecoder().decode(compressed);
      if (entry.method !== 8 || typeof DecompressionStream === 'undefined') fail('Dieser Browser kann die XLSX-Komprimierung nicht öffnen');
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const output = new Uint8Array(await new Response(stream).arrayBuffer());
      if (output.length !== entry.size) fail('Beschädigter XLSX-Bestandteil');
      return new TextDecoder().decode(output);
    };
    const xml = (text) => {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.querySelector('parsererror')) fail('Ungültige XML-Daten in der XLSX-Datei');
      return doc;
    };
    const workbookText = await readEntry('xl/workbook.xml');
    if (!workbookText) fail('Die Datei enthält keine XLSX-Arbeitsmappe');
    const workbook = xml(workbookText), sheet = workbook.getElementsByTagNameNS('*', 'sheet')[0];
    if (!sheet) fail('Die Arbeitsmappe enthält kein Tabellenblatt');
    const sheetName = sheet.getAttribute('name') || 'Tabelle1';
    const relationId = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sheet.getAttribute('r:id');
    const relText = await readEntry('xl/_rels/workbook.xml.rels');
    if (!relText) fail('Die Tabellenblatt-Verknüpfung fehlt');
    const rels = xml(relText), relation = [...rels.getElementsByTagNameNS('*', 'Relationship')].find((item) => item.getAttribute('Id') === relationId);
    if (!relation) fail('Das erste Tabellenblatt wurde nicht gefunden');
    const sheetPath = relation.getAttribute('Target').split('/').reduce((parts, part) => {
      if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part);
      return parts;
    }, relation.getAttribute('Target').startsWith('/') ? [] : ['xl']).join('/');
    const sheetText = await readEntry(sheetPath);
    if (!sheetText) fail('Der Inhalt des Tabellenblatts fehlt');
    const stringsText = await readEntry('xl/sharedStrings.xml');
    const shared = stringsText ? [...xml(stringsText).getElementsByTagNameNS('*', 'si')].map((item) => item.textContent || '') : [];
    const cells = [...xml(sheetText).getElementsByTagNameNS('*', 'c')], rows = [], formulas = [];
    cells.forEach((cell) => {
      const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(cell.getAttribute('r') || '');
      if (!match) return;
      const column = colN(match[1].toUpperCase()) - 1, row = Number(match[2]) - 1;
      if (column >= COLS || row >= ROWS) return;
      rows[row] ||= [];
      const type = cell.getAttribute('t'), value = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? '';
      const expression = cell.getElementsByTagNameNS('*', 'f')[0]?.textContent;
      if (expression) formulas.push({ ref: match[1].toUpperCase() + match[2], expression, sheetName });
      if (type === 'inlineStr') rows[row][column] = `"${(cell.getElementsByTagNameNS('*', 'is')[0]?.textContent || '').replace(/"/g, '""')}"`;
      else if (type === 's') rows[row][column] = `"${(shared[Number(value)] ?? '').replace(/"/g, '""')}"`;
      else if (type === 'str' || type === 'e') rows[row][column] = `"${value.replace(/"/g, '""')}"`;
      else rows[row][column] = value;
    });
    return { rows, formulas };
  }
  const pick = (a) => { SC = a; $('ref').value = a; $('fx').value = S.cells[a] ?? ''; refresh(); };
  $('grid').addEventListener('click', (e) => { const td = e.target.closest('td[data-a]'); if (td) pick(td.dataset.a); });
  $('fx').onchange = (e) => {
    push();
    const v = e.target.value;
    v === '' ? delete S.cells[SC] : (S.cells[SC] = v);
    refresh();
  };
  $('bCellClear').onclick = () => { push(); delete S.cells[SC]; $('fx').value = ''; refresh(); };
  $('bCellRef').onclick = () => { const R = VP.getBoundingClientRect(), [x, y] = toWorld(R.left + R.width / 2, R.top + R.height / 2); addNode({ t: 'cell' }, x - 88, y - 20); };
  $('bCellGraph').onclick = () => { const v = $('fx').value; v[0] === '=' ? convert(v) : say('Die Zelle enthält keine Formel (beginnt mit =)'); };

  /* ---------- Start ---------- */
  try {
    const th = localStorage.getItem('dfw.theme');
    document.documentElement.dataset.theme = ({ dark: 'dark-blue', light: 'light-blue' })[th] || th || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark-blue' : 'light-blue');
    currentProjectId = localStorage.getItem(PROJECT_ID_LS) || currentProjectId;
    const raw = localStorage.getItem(LS);
    if (raw) load(JSON.parse(raw));
  } catch (e) { S = fresh(); }
  try { renderProjectsMenu(); } catch (e) { say('Projektliste konnte nicht geladen werden: ' + e.message); }
  window.addEventListener('beforeunload', save);
  window.addEventListener('resize', later);
  syncFns(); palette(); draw(); pick('A1');
})();
