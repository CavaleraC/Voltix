/* Voltix — núcleo: namespace, geometria, potenciais elétricos, topologia */
(function () {
  const V = (window.Voltix = window.Voltix || {});
  V.G = 10; // passo da grade (unidades de mundo)
  V.snap = (v) => Math.round(v / V.G) * V.G;
  V.key = (x, y) => x + ',' + y;

  let _uid = 0;
  V.uid = (prefix) => (prefix || 'o') + Date.now().toString(36) + (_uid++).toString(36);

  // Transforma um ponto local do componente em coordenada de mundo
  V.xf = (c, lx, ly) => {
    let x = c.mirror ? -lx : lx, y = ly;
    for (let i = 0; i < (c.rot || 0); i++) { const t = x; x = -y; y = t; }
    return [c.x + x, c.y + y];
  };

  // Ponto do mundo → coordenadas locais do componente (inverso de V.xf)
  V.toLocal = (c, wx, wy) => {
    let x = wx - c.x, y = wy - c.y;
    for (let i = 0; i < (c.rot || 0); i++) { const t = x; x = y; y = -t; }
    return [c.mirror ? -x : x, y];
  };

  V.boxOf = (c) => {
    const d = V.defs[c.type];
    const b = typeof d.box === 'function' ? d.box(c) : d.box;
    const pts = [V.xf(c, b[0], b[1]), V.xf(c, b[2], b[1]), V.xf(c, b[2], b[3]), V.xf(c, b[0], b[3])];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };

  V.termsOf = (c) => {
    const d = V.defs[c.type];
    return (typeof d.terms === 'function' ? d.terms(c) : d.terms).map((t, i) => {
    const [x, y] = V.xf(c, t[0], t[1]);
    return { x, y, i, label: t[2], node: c.id + ':' + i, opt: !!(d.optTerms && d.optTerms.includes(i)), cmd: d.cmdTerm === i };
    });
  };

  // Endereços de CLP: DI.01, DO.01, marcadores livres (MR, TA…)
  V.plcAddr = (kind, n) => kind + '.' + String(n).padStart(2, '0');
  V.normTag = (t) => {
    const s = String(t || '').trim().toUpperCase();
    const m = s.match(/^(DI|DO|AI|AQ)\s*\.?\s*(\d+)$/);
    return m ? V.plcAddr(m[1], +m[2]) : s;
  };
  V.tagKind = (t) => (/^DI\.\d+$/.test(t) ? 'DI' : /^DO\.\d+$/.test(t) ? 'DO' : /^AI\.\d+$/.test(t) ? 'AI' : /^AQ\.\d+$/.test(t) ? 'AQ' : 'M');
  V.fmtNum = (v) => (typeof v === 'number' && isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 2 }) : '—');

  // ---------- Potenciais ----------
  V.PHASES = ['L1', 'L2', 'L3'];
  // Potenciais CA podem ter sistema de origem: "L1~TR-A". Fases de sistemas diferentes unidas = curto.
  V.potBase = (p) => { const i = p.indexOf('~'); return i < 0 ? p : p.slice(0, i); };
  V.isPhase = (p) => V.PHASES.includes(V.potBase(p));
  V.validPair = (a, b) => {
    if (a === b) return false;
    const A = V.potBase(a), B = V.potBase(b);
    const pa = V.PHASES.includes(A), pb = V.PHASES.includes(B);
    if (pa && pb) return true;
    if ((pa && (B === 'N' || B === 'PE')) || (pb && (A === 'N' || A === 'PE'))) return true;
    const ia = a.indexOf('@'), ib = b.indexOf('@');
    if (ia > 0 && ib > 0) {
      if (a.slice(ia) !== b.slice(ib)) return false;
      const x = a.slice(0, ia), y = b.slice(0, ib);
      return (x === '+' && y === '-') || (x === '-' && y === '+') || (x === 'a' && y === 'b') || (x === 'b' && y === 'a');
    }
    return false;
  };
  V.potColor = (p) => {
    if (!p) return '#9aa3ad';
    p = V.potBase(p);
    if (p === 'L1') return '#c2185b';
    if (p === 'L2') return '#d99a00';
    if (p === 'L3') return '#00838f';
    if (p === 'N') return '#1f6fd1';
    if (p === 'PE') return '#2e9e44';
    if (p[0] === '+') return '#e0262b';
    if (p[0] === '-') return '#1d3f9e';
    if (p[0] === 'a') return '#c2410c';
    if (p[0] === 'b') return '#7c3aed';
    return '#555';
  };
  // ---------- Níveis de tensão ----------
  // "13,8 kV", "380/220 V", "13,8/√3 - 0,115/√3 kV" (ou R3), "24 Vcc" → { vals: [V…], dc, ac }
  V.parseVolt = (str) => {
    if (str === undefined || str === null || String(str).trim() === '') return null;
    const s = String(str).replace(/R\s*3/g, '√3');
    const re = /(\d+(?:[.,]\d+)?)\s*(\/\s*√3)?\s*(kV|KV|kv|Kv|V|v)?/g, nums = [];
    let m;
    while ((m = re.exec(s))) nums.push({ x: parseFloat(m[1].replace(',', '.')) / (m[2] ? Math.sqrt(3) : 1), u: m[3] ? (m[3].toLowerCase() === 'kv' ? 1000 : 1) : null });
    if (!nums.length) return null;
    const lastU = ([...nums].reverse().find((n) => n.u) || { u: 1 }).u;
    return { vals: nums.map((n) => n.x * (n.u || lastU)), dc: /cc\b|dc\b|=/i.test(s), ac: /ca\b|vac\b|ac\b|~/i.test(s) };
  };
  const nf = (x, d) => x.toLocaleString('pt-BR', { maximumFractionDigits: d });
  V.fmtVolt = (v) => (v >= 1e6 ? nf(v / 1e6, 3) + ' MV' : v >= 1000 ? nf(v / 1000, 2) + ' kV' : v < 1 ? nf(v * 1000, 1) + ' mV' : nf(v, v < 10 ? 1 : 0) + ' V');
  // campo de tensão = número + unidade escolhida numa lista (props[key], props[key + 'U']): { v, v2, dc, ac } ou null
  V.VOLT_MULT = { mV: 1e-3, V: 1, kV: 1e3, MV: 1e6 };
  V.voltOf = (props, key) => {
    const n = props[key], u = String(props[key + 'U'] || 'V');
    if (n === undefined || n === null || n === '' || n === 0) return null;
    if (typeof n === 'string' && isNaN(+n.replace(',', '.'))) { const r = V.parseVolt(n); return r && { v: r.vals[0], v2: r.vals[1], dc: r.dc, ac: r.ac }; }
    const x = +String(n).replace(',', '.');
    if (!(x > 0)) return null;
    return { v: x * (V.VOLT_MULT[u.split(' ')[0]] || 1), dc: /CC/.test(u), ac: /CA/.test(u) };
  };
  // chave do "sistema" de um potencial: CA → texto depois de "~"; CC/isolado → "@id"
  V.sysKey = (p) => { const i = p.indexOf('@'); if (i > 0) return p.slice(i); const j = p.indexOf('~'); return j < 0 ? '' : p.slice(j + 1); };
  V.vlGet = (S, k) => (S && ((S.vl && S.vl[k]) || (S.vlPrev && S.vlPrev[k]))) || null;
  // tensão entre dois potenciais (null = nível desconhecido)
  V.pairVolt = (a, b, S) => {
    if (!a || !b) return null;
    if (a.includes('@')) { const L = V.vlGet(S, V.sysKey(a)); return L && L.v ? { v: L.v, dc: !!L.dc } : null; }
    const pa = V.isPhase(a), pb = V.isPhase(b);
    if (pa && pb) { const L = V.vlGet(S, V.sysKey(a)); return L && L.vll ? { v: L.vll, ac: true } : null; }
    const L = V.vlGet(S, V.sysKey(pa ? a : b));
    return L && L.vln ? { v: L.vln, ac: true } : null;
  };
  // texto para a barra de status: "L1 (TR-A) — 13,8 kV entre fases, 7,97 kV fase-neutro"
  V.potInfo = (p, S) => {
    const k = V.sysKey(p), L = V.vlGet(S, k);
    if (p.includes('@')) return V.potName(p) + (L && L.v ? ' ' + V.fmtVolt(L.v) + (L.dc ? ' CC' : '') : '');
    const base = V.potBase(p), sys = k ? ` (${k})` : '';
    if (!L) return base + sys;
    if (base === 'N' || base === 'PE') return base + sys;
    return `${base}${sys} — ${V.fmtVolt(L.vll)} F-F / ${V.fmtVolt(L.vln)} F-N`;
  };
  V.potName = (p) => {
    const i = p.indexOf('@');
    if (i < 0) return p;
    const k = p.slice(0, i);
    return k === '+' ? '+' : k === '-' ? '−' : k === 'a' ? '~1' : '~2';
  };

  // ---------- Union-Find ----------
  class UF {
    constructor() { this.p = new Map(); }
    f(a) {
      let r = a;
      while (this.p.has(r) && this.p.get(r) !== r) r = this.p.get(r);
      let x = a;
      while (this.p.has(x) && this.p.get(x) !== r) { const n = this.p.get(x); this.p.set(x, r); x = n; }
      return r;
    }
    u(a, b) { const ra = this.f(a), rb = this.f(b); if (ra !== rb) this.p.set(ra, rb); }
  }
  V.UF = UF;

  // ---------- Geometria de fios ----------
  const onSeg = (px, py, a, b) => {
    const [x1, y1] = a, [x2, y2] = b;
    if ((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1) !== 0) return false;
    return px >= Math.min(x1, x2) && px <= Math.max(x1, x2) && py >= Math.min(y1, y2) && py <= Math.max(y1, y2);
  };
  V.onSeg = onSeg;
  V.onWire = (px, py, w) => { for (let i = 0; i < w.pts.length - 1; i++) if (onSeg(px, py, w.pts[i], w.pts[i + 1])) return true; return false; };

  V.distSeg = (px, py, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const x = a[0] + t * dx, y = a[1] + t * dy;
    return Math.hypot(px - x, py - y);
  };

  // Topologia estática: ligações por fios, junções, terminais livres
  V.buildTopo = (doc) => {
    const unions = [];
    const terms = [];
    const termAt = new Map();
    for (const c of doc.comps) {
      if (!V.defs[c.type]) continue;
      for (const t of V.termsOf(c)) {
        terms.push(t);
        const k = V.key(t.x, t.y);
        if (!termAt.has(k)) termAt.set(k, []);
        termAt.get(k).push(t);
      }
    }
    const connected = new Set();
    // terminais coincidentes
    for (const [k, list] of termAt) {
      if (list.length > 1) { connected.add(k); for (let i = 1; i < list.length; i++) unions.push([list[0].node, list[i].node]); }
    }
    // "braços" que chegam a cada ponto: ponta de fio = 1, fio passando = 2, terminal = 1
    const arms = new Map();
    const bump = (k, n) => arms.set(k, (arms.get(k) || 0) + n);
    const isEnd = (x, y, w) => {
      const a = w.pts[0], b = w.pts[w.pts.length - 1];
      return (a[0] === x && a[1] === y) || (b[0] === x && b[1] === y);
    };
    const dots = new Set();
    // linhas de trip (tracejadas): ligam o símbolo do relé aos disjuntores; não são condutores elétricos,
    // então formam uma topologia à parte (tunions) e não se ligam aos fios comuns
    const tunions = [];
    for (const w of doc.wires) {
      const U = w.trip ? tunions : unions;
      for (const e of [w.pts[0], w.pts[w.pts.length - 1]]) bump(V.key(e[0], e[1]), 1);
      for (const t of terms) {
        if (V.onWire(t.x, t.y, w)) {
          U.push([w.id, t.node]);
          const k = V.key(t.x, t.y);
          connected.add(k);
          if (!isEnd(t.x, t.y, w)) bump(k, 2);
        }
      }
      for (const e of [w.pts[0], w.pts[w.pts.length - 1]]) {
        for (const w2 of doc.wires) {
          if (w2 === w || !w2.trip !== !w.trip) continue;
          if (V.onWire(e[0], e[1], w2)) {
            U.push([w.id, w2.id]);
            if (!isEnd(e[0], e[1], w2)) bump(V.key(e[0], e[1]), 2);
          }
        }
      }
    }
    for (const [k, list] of termAt) if (connected.has(k)) bump(k, list.length);
    for (const [k, n] of arms) if (n >= 3) dots.add(k);
    // cruzamentos sem conexão (desenhados com "ponte" no segmento horizontal)
    const hops = [];
    const segs = [];
    for (const w of doc.wires) for (let i = 0; i < w.pts.length - 1; i++) segs.push([w, w.pts[i], w.pts[i + 1]]);
    for (const [wh, a, b] of segs) {
      if (a[1] !== b[1] || a[0] === b[0]) continue;
      const y = a[1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
      for (const [wv, c, d] of segs) {
        if (wv === wh || c[0] !== d[0] || c[1] === d[1]) continue;
        const x = c[0], y0 = Math.min(c[1], d[1]), y1 = Math.max(c[1], d[1]);
        if (x > x0 && x < x1 && y > y0 && y < y1 && !dots.has(V.key(x, y))) hops.push({ x, y, w: wh.id, v: wv.id });
      }
    }
    return { unions, tunions, dots, connected, terms, hops };
  };

  V.clone = (o) => JSON.parse(JSON.stringify(o));
})();
