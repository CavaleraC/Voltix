/* Voltix — exportação DXF (AutoCAD 2000, mm, com layouts de plotagem prontos) e PDF vetorial.
 *
 * A folha é desenhada pelo mesmo código da tela, mas num "contexto de desenho" que grava linhas, arcos,
 * círculos, textos e imagens (lista de exibição em mm). Essa lista vira:
 *   • DXF: espaço do modelo com as folhas lado a lado + um layout por folha (FL.01, FL.02…), com viewport 1:1,
 *     página "A3" / "A4", DWG To PDF.pc3, papel ISO full bleed, janela da folha e estilo Kubik.ctb —
 *     igual ao projeto UFS; camadas e cores (BYLAYER) iguais ao QTA_CLP_Revisado_R3.
 *   • PDF vetorial: uma página por folha, traços e textos em preto com as espessuras do Kubik.ctb.
 */
(function () {
  const V = window.Voltix;

  // ---------- Kubik.ctb: cores ACI 1–8 plotam em preto com estas espessuras (mm) ----------
  V.CTB = { name: 'Kubik.ctb', pens: { 1: 0.18, 2: 0.25, 3: 0.35, 4: 0.45, 5: 0.53, 6: 0.18, 7: 0.35, 8: 0.09 } };
  const PEN_ORDER = [8, 1, 2, 7, 4, 5];
  V.ctbPen = (mm) => {
    let best = 7, d = 1e9;
    for (const a of PEN_ORDER) { const e = Math.abs(V.CTB.pens[a] - mm); if (e < d - 1e-9) { d = e; best = a; } }
    return best;
  };
  // camadas (padrão do QTA_CLP_Revisado_R3): nome → [cor ACI, tipo de linha, plota?]
  V.DXF_LAYERS = {
    0: [7, 'CONTINUOUS', true],
    FORMULARIO: [7, 'CONTINUOUS', true], // moldura, régua de colunas, grupos, carimbo (linhas)
    FORMULARIO_TXT: [2, 'CONTINUOUS', true], // rótulos do carimbo e números da régua (como no FORMATO A3_CORPO)
    CARIMBO: [3, 'CONTINUOUS', true], // campos preenchidos: título, subtítulos, nº cliente, rev., escala, folha, grupos
    TEXTO: [2, 'CONTINUOUS', true], // nomes, bornes, títulos
    TEXTO_REF: [3, 'CONTINUOUS', true], // referências cruzadas (folha-coluna)
    EL2: [2, 'CONTINUOUS', true], // condutores
    EL4: [4, 'CONTINUOUS', true],
    EL5: [5, 'CONTINUOUS', true],
    DIAGRAMA: [2, 'CONTINUOUS', true], // linhas, retângulos e elipses desenhados à mão
    SIMBOLOGIA: [2, 'CONTINUOUS', true], // símbolos
    CONTORNO: [1, 'DASHED', true],
    LOGO: [8, 'CONTINUOUS', true],
    VIEWPORT: [8, 'CONTINUOUS', false], // moldura das viewports (não plota)
  };
  // componentes que não viram bloco (textos livres e a tabela de materiais)
  V.DXF_NOBLOCK = new Set(['text', 'bom']);
  V.PAPER_MM = { A3L: [420, 297], A4L: [297, 210], A4P: [210, 297] };
  // configuração de plotagem por formato (igual ao layout FL1 do projeto UFS)
  const PLOT = {
    A3L: { setup: 'A3', media: 'ISO_full_bleed_A3_(297.00_x_420.00_MM)', pw: 297, ph: 420, rot: 1 },
    A4L: { setup: 'A4', media: 'ISO_full_bleed_A4_(210.00_x_297.00_MM)', pw: 210, ph: 297, rot: 1 },
    A4P: { setup: 'A4 retrato', media: 'ISO_full_bleed_A4_(210.00_x_297.00_MM)', pw: 210, ph: 297, rot: 0 },
  };
  V.mmPerUnit = (fmt) => { const pg = V.PAGES[fmt], p = V.PAPER_MM[fmt]; return pg && p ? p[0] / pg.w : 0.25; };

  const cssCtx = document.createElement('canvas').getContext('2d');
  const parseColor = (c) => {
    if (typeof c !== 'string') return [0, 0, 0, 1];
    cssCtx.fillStyle = '#000'; cssCtx.fillStyle = c;
    const v = cssCtx.fillStyle;
    if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 1];
    const m = v.match(/rgba?\(([^)]+)\)/);
    if (!m) return [0, 0, 0, 1];
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]];
  };
  const lum = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const whiteish = (c) => { const p = parseColor(c); return p[3] < 0.15 || lum(p) > 0.92; };
  const bluish = (c) => { const p = parseColor(c); return p[2] > p[0] + 60 && p[2] > p[1] + 30; };
  const area = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };

  // ---------- gravador: contexto de desenho falso → lista de exibição em mm (y para cima) ----------
  class Rec {
    constructor(sheet) {
      this.S = sheet; // { items, k, H, x0, phase }
      this.m = [1, 0, 0, 1, 0, 0]; this.stack = [];
      this.strokeStyle = '#000'; this.fillStyle = '#000'; this.lineWidth = 1; this.font = '10px sans-serif';
      this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.globalAlpha = 1; this.dash = [];
      this.lineCap = 'butt'; this.lineJoin = 'miter'; this.shadowBlur = 0; this.shadowColor = 'transparent';
      this.subs = []; this.cur = null; this.dxfField = false;
    }
    T(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    P(p) { const S = this.S; return [(p[0] - S.x0) * S.k, (S.H - p[1]) * S.k]; } // mundo → mm
    det() { return this.m[0] * this.m[3] - this.m[1] * this.m[2]; }
    sc() { return Math.sqrt(Math.abs(this.det())) || 1; }
    save() { this.stack.push({ m: this.m.slice(), s: [this.strokeStyle, this.fillStyle, this.lineWidth, this.font, this.textAlign, this.textBaseline, this.globalAlpha, this.dash.slice()] }); }
    restore() { const o = this.stack.pop(); if (!o) return; this.m = o.m; [this.strokeStyle, this.fillStyle, this.lineWidth, this.font, this.textAlign, this.textBaseline, this.globalAlpha, this.dash] = o.s; }
    setTransform(a, b, c, d, e, f) { if (typeof a === 'object') this.m = [a.a, a.b, a.c, a.d, a.e, a.f]; else this.m = [a, b, c, d, e, f]; }
    resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
    transform(a, b, c, d, e, f) { const m = this.m; this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; }
    translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
    scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
    getTransform() { return new DOMMatrix(this.m); }
    setLineDash(a) { this.dash = (a || []).slice(); }
    getLineDash() { return this.dash.slice(); }
    measureText(s) { cssCtx.font = this.font; return cssCtx.measureText(s); }
    clip() {}
    beginPath() { this.subs = []; this.cur = null; }
    newSub() { this.cur = { pts: [], arc: null, only: false, closed: false }; this.subs.push(this.cur); return this.cur; }
    moveTo(x, y) { this.newSub().pts.push(this.T(x, y)); }
    lineTo(x, y) { if (!this.cur) { this.moveTo(x, y); return; } this.cur.pts.push(this.T(x, y)); this.cur.only = false; }
    closePath() { if (this.cur) this.cur.closed = true; }
    rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.cur.closed = true; this.cur = null; }
    sweep(a0, a1, ccw) {
      const TAU = Math.PI * 2;
      if (!ccw) { if (a1 - a0 >= TAU - 1e-9) return TAU; let s = (a1 - a0) % TAU; if (s < 0) s += TAU; return s; }
      if (a0 - a1 >= TAU - 1e-9) return -TAU; let s = (a0 - a1) % TAU; if (s < 0) s += TAU; return -s;
    }
    arc(cx, cy, r, a0, a1, ccw) {
      const sw = this.sweep(a0, a1, !!ccw), n = Math.max(6, Math.ceil(Math.abs(sw) / (Math.PI / 18))), pts = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (sw * i) / n; pts.push(this.T(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
      if (!this.cur || !this.cur.pts.length) { const s = this.newSub(); s.pts = pts; s.arc = { cx, cy, r, a0, sw, m: this.m.slice() }; s.only = true; }
      else { this.cur.pts.push(...pts); this.cur.only = false; }
    }
    ellipse(cx, cy, rx, ry, rot, a0, a1, ccw) {
      const sw = this.sweep(a0, a1, !!ccw), n = Math.max(16, Math.ceil(Math.abs(sw) / (Math.PI / 24))), c = Math.cos(rot), s = Math.sin(rot);
      if (!this.cur) this.newSub();
      for (let i = 0; i <= n; i++) { const a = a0 + (sw * i) / n, x = rx * Math.cos(a), y = ry * Math.sin(a); this.cur.pts.push(this.T(cx + x * c - y * s, cy + x * s + y * c)); }
      this.cur.only = false;
    }
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
      if (!this.cur) this.newSub();
      const p0 = this.cur.pts.length ? this.cur.pts[this.cur.pts.length - 1] : this.T(c1x, c1y), P = [p0, this.T(c1x, c1y), this.T(c2x, c2y), this.T(x, y)];
      for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t; this.cur.pts.push([0, 1].map((j) => u * u * u * P[0][j] + 3 * u * u * t * P[1][j] + 3 * u * t * t * P[2][j] + t * t * t * P[3][j])); }
      this.cur.only = false;
    }
    quadraticCurveTo(cx, cy, x, y) {
      if (!this.cur) this.newSub();
      const p0 = this.cur.pts.length ? this.cur.pts[this.cur.pts.length - 1] : this.T(cx, cy), c = this.T(cx, cy), e = this.T(x, y);
      for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; this.cur.pts.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * e[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * e[1]]); }
      this.cur.only = false;
    }
    // camada conforme a fase do desenho (moldura, formas, fios, símbolos)
    layer(kind) {
      const ph = this.S.phase;
      if (kind === 'text') {
        if (ph === 'page') return this.dxfField ? 'CARIMBO' : 'FORMULARIO_TXT';
        return ph === 'comp' && bluish(this.fillStyle) ? 'TEXTO_REF' : 'TEXTO';
      }
      return { page: 'FORMULARIO', shape: 'DIAGRAMA', wire: 'EL2', comp: 'SIMBOLOGIA' }[ph] || '0';
    }
    push(it) { this.S.items.push(it); }
    stroke() {
      if (whiteish(this.strokeStyle) || this.globalAlpha < 0.15) return;
      const lay = this.layer('line'), lt = this.dash.length ? (this.S.phase === 'comp' ? 'HIDDEN' : 'DASHED') : null;
      const lwmm = this.lineWidth * this.sc() * this.S.k, w = (this.S.phase === 'page' || this.S.phase === 'shape') && lwmm >= 0.45 ? lwmm : 0;
      for (const s of this.subs) {
        if (s.only && s.arc && !w) { this.pushArc(s.arc, lay, lt); continue; }
        if (s.pts.length < 2) continue;
        const pts = s.pts.map((p) => this.P(p)).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6);
        let closed = s.closed;
        if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) { pts.pop(); closed = true; }
        if (pts.length < 2) continue;
        this.push({ t: 'poly', pts, closed: closed && pts.length > 2, layer: lay, lt, w });
      }
    }
    pushArc(A, layer, lt) {
      const M = A.m, det = M[0] * M[3] - M[1] * M[2];
      const TP = (x, y) => this.P([M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]);
      const uniform = Math.abs(Math.hypot(M[0], M[1]) - Math.hypot(M[2], M[3])) < 1e-6;
      if (!uniform) { const pts = []; for (let i = 0; i <= 36; i++) { const a = A.a0 + (A.sw * i) / 36; pts.push(TP(A.cx + A.r * Math.cos(a), A.cy + A.r * Math.sin(a))); } this.push({ t: 'poly', pts, closed: false, layer, lt, w: 0 }); return; }
      const c = TP(A.cx, A.cy), r = A.r * Math.sqrt(Math.abs(det)) * this.S.k;
      if (Math.abs(A.sw) >= Math.PI * 2 - 1e-6) { this.push({ t: 'circle', c, r, layer, lt }); return; }
      const ang = (a) => { const p = TP(A.cx + A.r * Math.cos(a), A.cy + A.r * Math.sin(a)); return Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI; };
      let a0 = ang(A.a0), a1 = ang(A.a0 + A.sw);
      if ((A.sw > 0) !== (det < 0)) [a0, a1] = [a1, a0]; // varredura horária na folha → troca (DXF é anti-horário)
      this.push({ t: 'arc', c, r, a0, a1, layer, lt });
    }
    fill() {
      if (whiteish(this.fillStyle) || this.globalAlpha < 0.3) return;
      const lay = this.layer('fill');
      for (const s of this.subs) {
        if (s.only && s.arc && Math.abs(s.arc.sw) >= Math.PI * 2 - 1e-6) {
          const M = s.arc.m, r = s.arc.r * Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
          if (r <= 6) this.push({ t: 'dot', c: this.P([M[0] * s.arc.cx + M[2] * s.arc.cy + M[4], M[1] * s.arc.cx + M[3] * s.arc.cy + M[5]]), r: r * this.S.k, layer: lay });
          continue;
        }
        if (s.pts.length >= 3 && s.pts.length <= 4 && area(s.pts) < 400) this.push({ t: 'solid', pts: s.pts.map((p) => this.P(p)), layer: lay });
      }
    }
    strokeRect(x, y, w, h) { const k = [this.subs, this.cur]; this.beginPath(); this.rect(x, y, w, h); this.stroke(); [this.subs, this.cur] = k; }
    fillRect(x, y, w, h) { if (Math.abs(w * h) * this.sc() * this.sc() >= 400) return; const k = [this.subs, this.cur]; this.beginPath(); this.rect(x, y, w, h); this.fill(); [this.subs, this.cur] = k; }
    fillText(str, x, y) {
      if (whiteish(this.fillStyle) || str === undefined || str === null) return;
      const fm = String(this.font).match(/([\d.]+)px/), px = fm ? parseFloat(fm[1]) : 10, bold = /\b(600|700|bold)\b/.test(this.font);
      const ang = -Math.atan2(this.m[1], this.m[0]) * 180 / Math.PI;
      String(str).split('\n').forEach((ln, i) => {
        if (!ln.trim()) return;
        const h = px * this.sc() * this.S.k * 0.7;
        if (h <= 0) return;
        const wd = this.measureText(ln).width * this.sc() * this.S.k;
        const al = this.textAlign, bl = this.textBaseline;
        this.push({
          t: 'text', p: this.P(this.T(x, y + i * px * 1.2)), s: ln, h, wd, rot: ang, bold, layer: this.layer('text'),
          ha: al === 'center' ? 1 : al === 'right' || al === 'end' ? 2 : 0,
          va: bl === 'middle' ? 2 : bl === 'top' || bl === 'hanging' ? 3 : bl === 'bottom' || bl === 'ideographic' ? 1 : 0,
        });
      });
    }
    strokeText() {}
    drawImage(im, x, y, w, h) {
      if (w === undefined) { w = im.width; h = im.height; }
      const a = this.P(this.T(x, y + h)), b = this.P(this.T(x + w, y));
      this.push({ t: 'image', a, b, src: im.src || '' });
    }
  }

  // Grava uma folha (elétrica ou de CLP): lista de exibição em mm, com saltos de fios cortando o condutor horizontal
  V.recordDoc = (ed) => {
    const fmt = ed.doc.page.format, pg = V.PAGES[fmt], k = V.mmPerUnit(fmt);
    const b = pg ? [0, 0, pg.w, pg.h] : ed.contentBox();
    const S = { items: [], k, H: b[3], x0: b[0], phase: 'wire', fmt: pg ? fmt : 'A3L', w: (b[2] - b[0]) * k, h: (b[3] - b[1]) * k, name: ed.doc.name, title: (ed.doc.page && ed.doc.page.title) || '' };
    const X = new Rec(S);
    const proxy = new Proxy(X, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });
    const proto = Object.getPrototypeOf(ed), origDC = V.drawComp;
    // saltos: o condutor horizontal é interrompido sob o arco (como no QTA_CLP_Revisado_R3)
    const hops = (ed.topo && ed.topo.hops) || [], HR = 4;
    const byPts = new Map(ed.doc.wires.map((w) => [w.pts, w]));
    const hopsOf = new Map();
    for (const h of hops) { if (!hopsOf.has(h.w)) hopsOf.set(h.w, []); hopsOf.get(h.w).push(h); }
    ed.exportMode = true; // sem dicas de interface (ex.: "Enviar logo") no arquivo exportado
    ed.drawPage = function (...a) { S.phase = 'page'; proto.drawPage.apply(this, a); S.phase = 'wire'; };
    ed.drawShape = function (...a) { const ph = S.phase; S.phase = 'shape'; proto.drawShape.apply(this, a); S.phase = ph; };
    ed.poly = function (ctx, pts) {
      const w = byPts.get(pts), hs = (w && hopsOf.get(w.id)) || [];
      if (!hs.length) { proto.poly.call(this, ctx, pts); return; }
      // divide os trechos horizontais nos pontos de salto
      let run = [pts[0]];
      const flush = () => { if (run.length > 1) proto.poly.call(this, ctx, run); };
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], q = pts[i];
        if (a[1] === q[1]) {
          const dir = Math.sign(q[0] - a[0]);
          const cut = hs.filter((h) => h.y === a[1] && (h.x - a[0]) * dir > HR - 1e-6 && (q[0] - h.x) * dir > HR - 1e-6).sort((u, v) => (u.x - v.x) * dir);
          for (const h of cut) { run.push([h.x - HR * dir, a[1]]); flush(); run = [[h.x + HR * dir, a[1]]]; }
        }
        run.push(q);
      }
      flush();
      for (const h of hs) { ctx.beginPath(); ctx.arc(h.x, h.y, HR, Math.PI, 2 * Math.PI); ctx.stroke(); }
    };
    // cada componente vira um bloco no DXF: guarda o trecho de itens que ele desenhou e a inserção (origem, giro, espelho)
    S.comps = [];
    V.drawComp = function (ctx, c, ...rest) {
      const i0 = S.items.length, o = X.P(X.T(c.x, c.y));
      S.phase = 'comp'; origDC.call(this, ctx, c, ...rest); S.phase = 'wire';
      if (!V.DXF_NOBLOCK.has(c.type) && S.items.length > i0) {
        const pr = c.props || {};
        const terms = V.termLabels ? V.termLabels(c) : [];
        S.comps.push({ type: c.type, name: pr.name || '', desc: pr.desc || '', terms, named: !(V.defs[c.type] || {}).noName, i0, i1: S.items.length, o, rot: (((c.rot || 0) % 4) + 4) % 4, mirror: !!c.mirror });
      }
    };
    const sel = ed.sel, sg = ed.selGroup, topo = ed.topo;
    ed.sel = new Set(); ed.selGroup = null;
    ed.topo = Object.assign({}, topo, { hops: [] }); // os saltos são desenhados em ed.poly
    try { ed.render({ ctx: proxy, z: 1, x: 0, y: 0, w: b[2], h: b[3] }); }
    finally { ed.exportMode = false; delete ed.drawPage; delete ed.drawShape; delete ed.poly; V.drawComp = origDC; ed.sel = sel; ed.selGroup = sg; ed.topo = topo; }
    return S;
  };
  // folhas a exportar: a atual ou todas (elétricas e depois programas de CLP)
  V.recordProject = (app, all) => {
    const keep = { sheet: app.sheetId, plc: app.plcName };
    const docs = all
      ? [...app.project.sheets.map((s) => ['el', s]), ...app.project.plcs.filter((p) => p.kind !== 'hmi').map((p) => ['fbd', p])]
      : [[app.view === 'fbd' ? 'fbd' : 'el', app.view === 'fbd' ? app.curPlc() : app.curSheet()]];
    const sheets = [];
    try {
      for (const [kind, d] of docs) {
        const ed = kind === 'fbd' ? app.fbd : app.ed;
        if (kind === 'fbd') app.plcName = d.name; else app.sheetId = d.id;
        ed.topo = V.buildTopo(ed.doc);
        sheets.push(V.recordDoc(ed));
      }
    } finally {
      app.sheetId = keep.sheet; app.plcName = keep.plc;
      app.ed.topo = V.buildTopo(app.ed.doc);
      if (app.fbd.doc) app.fbd.topo = V.buildTopo(app.fbd.doc);
    }
    return sheets;
  };

  // ---------- texto e bytes ANSI 1252 ----------
  const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  const inCp = (ch) => { const c = ch.codePointAt(0); return c < 128 || (c >= 0xa0 && c <= 0xff) || CP1252.includes(ch); };
  // larguras reais da fonte ROMANS (romans.shx do AutoCAD; altura de maiúscula = 21 unidades), agrupadas por largura
  const ROMW = (() => {
    const T = { 7:"\u00f8", 8: "Iil|\u00cc\u00cd\u00ce\u00cf", 9: "\u00b0", 10: "!',.:;j", 11: "\u00b2\u00ec\u00ed\u00ee\u00ef\u0119\u0142\u2082", 12: "`ft\u0165", 13: "]r\u00a1\u00aa\u00ba\u0159\u0445", 14: "\"()[{}\u0104\u0437\u0443", 15: "\u0105\u0118", 16: "*JTvy\u00fd\u00ff\u0164\u0422\u0423\u0425\u043a", 17: "Lksxz\u00bf\u015b\u0161\u017a\u017c\u017e\u0413\u0433\u0441\u044d\u044f", 18: "?AFVYce\u00a2\u00a3\u00ab\u00bb\u00c0\u00c1\u00c2\u00c3\u00c4\u00c5\u00dd\u00df\u00e7\u00e8\u00e9\u00ea\u00eb\u00f7\u0107\u010d\u011b\u0141\u0394\u0410\u0417\u0435\u043b\u0447\u044a\u044c", 19: "Eabdghnopqu\u00c6\u00c8\u00c9\u00ca\u00cb\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f9\u00fa\u00fb\u00fc\u010f\u011a\u0144\u0148\u0151\u016f\u0171\u0415\u042d\u0430\u0431\u0432\u0434\u0438\u0439\u043d\u043e\u043f\u0440\u0446\u2205", 20: "$0123456789SXZ\u00a7\u00b5\u00e6\u015a\u0160\u0179\u017b\u017d\u03a9\u03c6\u041a\u041b\u0420\u0421\u042c\u042f\u20ac\u2302", 21: " #BCDGKPR\u0080\u00a0\u00c7\u00d2\u00d3\u00d4\u0106\u010c\u010e\u0158\u0411\u0427\u042a\u044b\u20a0", 22: "/HNOQU\\^w\u00a5\u00d1\u00d5\u00d6\u00d8\u00d9\u00da\u00db\u00dc\u0143\u0147\u0150\u016e\u0170\u0412\u0418\u0419\u041d\u041e\u041f\u0426\u0436\u043c\u0444\u20a7\u2126\u221e\u2220", 24: "%<>MW_\u0414\u0416\u041c\u042b\u044e\u2104\u214a", 26: "&+-=~\u00b1\u0424\u042e\u2248\u2260\u2261\u2264", 27: "@", 28: "\u00bc\u00bd\u0442\u0448\u0449", 29: "\u0428\u0429", 30: "m"}, W = {};
    for (const [w, chars] of Object.entries(T)) for (const ch of chars) W[ch] = Math.max(8, +w);
    return W;
  })();
  // caracteres que a ROMANS não tem (o AutoCAD mostraria "?") → equivalentes que ela tem
  const SYM_SUB = { '→': '->', '←': '<-', '↑': '^', '↓': 'v', '▽': 'v', '△': '^', '▸': '>', '▶': '>', '≥': '>=', '≤': '<=', 'Ω': 'Ohm', '√': 'R', '−': '-', '—': '-', '–': '-', '…': '...', '•': '-', '·': '/', '×': 'x', '³': '3', '¹': '1', '´': "'", '¨': '', '⊐': ']', '“': '"', '”': '"', '‘': "'", '’': "'" };
  const dxfText = (s) => [...String(s)].map((ch) => {
    if (SYM_SUB[ch] !== undefined) return SYM_SUB[ch];
    if (ROMW[ch]) return ch;
    const b = ch.normalize('NFD')[0];
    return ROMW[b] ? b : '?';
  }).join('');
  const romansWidth = (s, h) => { let u = 0; for (const ch of s) u += ROMW[ch] || 19; return (u / 21) * h; };
  V.romansWidth = romansWidth; V.dxfText = dxfText;
  const encDxf = (s) => [...String(s)].map((ch) => (inCp(ch) ? ch : '\\U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'))).join('');
  const toBytes = (str) => {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out[i] = c;
      else { const j = CP1252.indexOf(str[i]); out[i] = j >= 0 ? 0x80 + j : 63; }
    }
    return out;
  };
  const f = (n) => (Math.round(n * 1e6) / 1e6).toString();

  // ---------- DXF AutoCAD 2000 ----------
  // Blocos dos componentes: a geometria vai para a definição do bloco (coordenadas locais, em mm, sem giro nem espelho);
  // todos os textos do componente viram atributos (TAG = nome, DESCRICAO, REFn = referências cruzadas, TXTn = demais),
  // gravados na posição exata da folha. Componentes com o mesmo desenho e os mesmos atributos usam o mesmo bloco.
  const blockName = (type) => {
    const d = V.defs && V.defs[type];
    return String((d && d.name) || type).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'COMPONENTE';
  };
  const buildBlocks = (sheets) => {
    const defs = new Map(), names = new Map(), r3 = (v) => Math.round(v * 1000) / 1000;
    for (const sh of sheets) {
      sh.inBlock = new Set();
      for (const cp of sh.comps || []) {
        const th = (cp.rot * Math.PI) / 2, c = Math.cos(th), sn = Math.sin(th), m = cp.mirror ? -1 : 1, deg = cp.rot * 90;
        // mundo (mm) → local do bloco: B = D · R(θ) · (W − O)
        const L = (p) => { const dx = p[0] - cp.o[0], dy = p[1] - cp.o[1]; return [r3(m * (c * dx - sn * dy)), r3(sn * dx + c * dy)]; };
        const ang = (a) => (m < 0 ? 180 - (a + deg) : a + deg);
        const geo = [], txt = [];
        let nRef = 0, nTxt = 0, nBorne = 0, hasTag = false, hasDesc = false;
        for (let i = cp.i0; i < cp.i1; i++) {
          const it = sh.items[i];
          sh.inBlock.add(i);
          if (it.t === 'text') {
            let tag;
            if (!hasTag && cp.name && it.s === cp.name) { tag = 'TAG'; hasTag = true; }
            else if (!hasDesc && cp.desc && it.s === cp.desc) { tag = 'DESCRICAO'; hasDesc = true; }
            else if (it.layer === 'TEXTO_REF') tag = 'REF' + ++nRef;
            else if (cp.terms.includes(it.s)) tag = 'BORNE' + ++nBorne;
            else tag = 'TXT' + ++nTxt;
            txt.push({ tag, it, lp: L(it.p), lrot: (it.rot || 0) + deg });
            continue;
          }
          if (it.t === 'poly') geo.push({ t: 'poly', pts: it.pts.map(L), closed: it.closed, layer: it.layer, lt: it.lt, w: it.w });
          else if (it.t === 'circle') geo.push({ t: 'circle', c: L(it.c), r: r3(it.r), layer: it.layer, lt: it.lt });
          else if (it.t === 'arc') {
            let a0 = ang(it.a0), a1 = ang(it.a1);
            if (m < 0) [a0, a1] = [a1, a0];
            const nz = (a) => r3(((a % 360) + 360) % 360);
            geo.push({ t: 'arc', c: L(it.c), r: r3(it.r), a0: nz(a0), a1: nz(a1), layer: it.layer, lt: it.lt });
          } else if (it.t === 'dot') geo.push({ t: 'dot', c: L(it.c), r: r3(it.r), layer: it.layer });
          else if (it.t === 'solid') geo.push({ t: 'solid', pts: it.pts.map(L), layer: it.layer });
        }
        // descrição que não aparece no desenho: atributo invisível (sai na extração de dados do AutoCAD)
        if (cp.named && !hasDesc) txt.push({ tag: 'DESCRICAO', invisible: true, it: { t: 'text', s: cp.desc, h: 2, p: cp.o, rot: 0, ha: 0, va: 0, layer: 'TEXTO' }, lp: [0, 0], lrot: 0 });
        const key = cp.type + '|' + JSON.stringify(geo) + '|' + txt.map((x) => x.tag).join(',');
        let def = defs.get(key);
        if (!def) {
          const base = blockName(cp.type), n = (names.get(base) || 0) + 1;
          names.set(base, n);
          def = { name: n === 1 ? base : `${base}_${n}`, geo, attdefs: txt, count: 0 };
          defs.set(key, def);
        }
        def.count++;
        cp.block = def; cp.attrs = txt;
      }
    }
    return [...defs.values()];
  };

  V.writeDxf = (sheets, title) => {
    const L = [];
    const g = (c, v) => L.push(String(c), String(v));
    let hs = 0x30;
    const H = () => (hs++).toString(16).toUpperCase();
    const GAP = 20;
    // posição de cada folha no espaço do modelo (lado a lado)
    let ox = 0;
    for (const s of sheets) { s.ox = ox; ox += s.w + GAP; }
    const ext = [0, 0, Math.max(10, ox - GAP), Math.max(...sheets.map((s) => s.h), 10)];
    // handles fixos
    const T = {}; for (const n of ['VPORT', 'LTYPE', 'LAYER', 'STYLE', 'VIEW', 'UCS', 'APPID', 'DIMSTYLE', 'BLOCK_RECORD']) T[n] = H();
    const O = { root: H(), group: H(), layouts: H(), psets: H(), psn: H(), normal: H() };
    const BRm = H(), BRp = sheets.map(() => H()), LOm = H(), LO = sheets.map(() => H());
    const BLm = [H(), H()], BLp = sheets.map(() => [H(), H()]);
    const setups = [...new Set(sheets.map((s) => s.fmt))].map((fmt) => ({ fmt, h: H() }));
    const blocks = buildBlocks(sheets);
    for (const b of blocks) { b.br = H(); b.hh = [H(), H()]; }
    const layNames = Object.keys(V.DXF_LAYERS);
    const used = new Set();
    const lname = (s) => {
      let n = String(s || 'Folha').replace(/[<>/\\":;?*|=`,]/g, '_').trim().slice(0, 60) || 'Folha';
      let m = n, i = 2; while (used.has(m.toUpperCase())) m = `${n} (${i++})`;
      used.add(m.toUpperCase()); return m;
    };
    sheets.forEach((s) => (s.layout = lname(s.name)));

    // ---- HEADER ----
    g(999, `Voltix - ${title || 'esquema'} - plotar com ${V.CTB.name}`);
    g(0, 'SECTION'); g(2, 'HEADER');
    g(9, '$ACADVER'); g(1, 'AC1015');
    g(9, '$ACADMAINTVER'); g(70, 6);
    g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252');
    g(9, '$INSBASE'); g(10, 0); g(20, 0); g(30, 0);
    g(9, '$EXTMIN'); g(10, f(ext[0])); g(20, f(ext[1])); g(30, 0);
    g(9, '$EXTMAX'); g(10, f(ext[2])); g(20, f(ext[3])); g(30, 0);
    g(9, '$LIMMIN'); g(10, 0); g(20, 0);
    g(9, '$LIMMAX'); g(10, f(ext[2])); g(20, f(ext[3]));
    g(9, '$LTSCALE'); g(40, 1);
    g(9, '$CELTSCALE'); g(40, 1);
    g(9, '$PSLTSCALE'); g(70, 0);
    g(9, '$TEXTSIZE'); g(40, 2.5);
    g(9, '$TEXTSTYLE'); g(7, 'ROMANS');
    g(9, '$CLAYER'); g(8, '0');
    g(9, '$LUNITS'); g(70, 2);
    g(9, '$LUPREC'); g(70, 4);
    g(9, '$INSUNITS'); g(70, 4);
    g(9, '$MEASUREMENT'); g(70, 1);
    g(9, '$TILEMODE'); g(70, 1);
    g(9, '$PSTYLEMODE'); g(290, 1); // estilos de plotagem por cor (CTB)
    g(9, '$LWDISPLAY'); g(290, 0);
    const seedAt = L.length; g(9, '$HANDSEED'); g(5, 'FFFF');
    g(0, 'ENDSEC');

    // ---- CLASSES ----
    g(0, 'SECTION'); g(2, 'CLASSES');
    for (const [n, cpp] of [['ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault'], ['ACDBPLACEHOLDER', 'AcDbPlaceHolder'], ['LAYOUT', 'AcDbLayout'], ['PLOTSETTINGS', 'AcDbPlotSettings']]) {
      g(0, 'CLASS'); g(1, n); g(2, cpp); g(3, 'ObjectDBX Classes'); g(90, 0); g(280, 0); g(281, 0);
    }
    g(0, 'ENDSEC');

    // ---- TABLES ----
    g(0, 'SECTION'); g(2, 'TABLES');
    const table = (name, n, body, extra) => { g(0, 'TABLE'); g(2, name); g(5, T[name]); g(330, 0); g(100, 'AcDbSymbolTable'); g(70, n); if (extra) extra(); body(); g(0, 'ENDTAB'); };
    const rec = (type, sub, name) => { g(0, type); g(type === 'DIMSTYLE' ? 105 : 5, H()); g(330, T[type]); g(100, 'AcDbSymbolTableRecord'); g(100, sub); g(2, name); g(70, 0); };
    const s0 = sheets[0];
    table('VPORT', 1, () => {
      rec('VPORT', 'AcDbViewportTableRecord', '*Active');
      g(10, 0); g(20, 0); g(11, 1); g(21, 1); g(12, f(s0.w / 2)); g(22, f(s0.h / 2)); g(13, 0); g(23, 0); g(14, 10); g(24, 10); g(15, 10); g(25, 10);
      g(16, 0); g(26, 0); g(36, 1); g(17, 0); g(27, 0); g(37, 0); g(40, f(s0.h * 1.1)); g(41, f(s0.w / s0.h)); g(42, 50); g(43, 0); g(44, 0); g(50, 0); g(51, 0);
      g(71, 0); g(72, 100); g(73, 1); g(74, 3); g(75, 0); g(76, 0); g(77, 0); g(78, 0);
    });
    const LTYPES = [['ByBlock', '', []], ['ByLayer', '', []], ['CONTINUOUS', 'Solid line', []], ['DASHED', 'Dashed __ __ __', [2.2, -1.2]], ['HIDDEN', 'Hidden __ __', [1.0, -0.8]]];
    table('LTYPE', LTYPES.length, () => {
      for (const [n, d, pat] of LTYPES) {
        rec('LTYPE', 'AcDbLinetypeTableRecord', n); g(3, d); g(72, 65); g(73, pat.length); g(40, f(pat.reduce((a, b) => a + Math.abs(b), 0)));
        for (const p of pat) { g(49, f(p)); g(74, 0); }
      }
    });
    table('LAYER', layNames.length, () => {
      for (const n of layNames) {
        const [c, lt, plot] = V.DXF_LAYERS[n];
        rec('LAYER', 'AcDbLayerTableRecord', n); g(62, c); g(6, lt); if (!plot) g(290, 0); g(370, -3); g(390, O.normal);
      }
    });
    table('STYLE', 2, () => {
      for (const [n, font] of [['Standard', 'txt'], ['ROMANS', 'romans.shx']]) { rec('STYLE', 'AcDbTextStyleTableRecord', n); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, font); g(4, ''); }
    });
    table('VIEW', 0, () => {});
    table('UCS', 0, () => {});
    table('APPID', 1, () => { rec('APPID', 'AcDbRegAppTableRecord', 'ACAD'); });
    table('DIMSTYLE', 1, () => { rec('DIMSTYLE', 'AcDbDimStyleTableRecord', 'Standard'); }, () => { g(100, 'AcDbDimStyleTable'); g(71, 0); });
    const brs = [['*Model_Space', BRm, LOm], ...sheets.map((s, i) => [i === 0 ? '*Paper_Space' : '*Paper_Space' + (i - 1), BRp[i], LO[i]])];
    for (const b of blocks) brs.push([b.name, b.br, 0]);
    g(0, 'TABLE'); g(2, 'BLOCK_RECORD'); g(5, T.BLOCK_RECORD); g(330, 0); g(100, 'AcDbSymbolTable'); g(70, brs.length);
    for (const [n, h, lo] of brs) { g(0, 'BLOCK_RECORD'); g(5, h); g(330, T.BLOCK_RECORD); g(100, 'AcDbSymbolTableRecord'); g(100, 'AcDbBlockTableRecord'); g(2, n); g(340, lo); }
    g(0, 'ENDTAB');
    g(0, 'ENDSEC');

    // ---- entidades ----
    const ent = (type, owner, layer, paper, lt) => { g(0, type); g(5, H()); g(330, owner); g(100, 'AcDbEntity'); if (paper) g(67, 1); g(8, layer); if (lt) g(6, lt); };
    // corpo AcDbText (TEXT, ATTRIB e ATTDEF): posição, altura, valor, giro, fator de largura, estilo e alinhamento
    const textBody = (it, p, rot) => {
      const s = dxfText(it.s), est = romansWidth(s, it.h);
      g(100, 'AcDbText'); g(10, f(p[0])); g(20, f(p[1])); g(30, 0); g(40, f(it.h)); g(1, encDxf(s));
      if (Math.abs(rot || 0) > 1e-6) g(50, f(((rot % 360) + 360) % 360));
      // a ROMANS é mais larga que a fonte da tela: comprime para ocupar a mesma largura (não invade células e caixas)
      // (alvo 97 % da largura da tela: margem para as pontas dos traços da ROMANS)
      if (it.wd && est > it.wd * 0.97) g(41, f(Math.max(0.35, (it.wd * 0.97) / est)));
      g(7, 'ROMANS'); if (it.ha) g(72, it.ha);
      if (it.ha || it.va) { g(11, f(p[0])); g(21, f(p[1])); g(31, 0); }
    };
    const writeItems = (items, owner, dx, skip) => {
      for (let n = 0; n < items.length; n++) {
        if (skip && skip.has(n)) continue;
        const it = items[n];
        const X = (p) => p[0] + dx;
        if (it.t === 'poly') {
          if (it.pts.length === 2 && !it.closed && !it.w) {
            ent('LINE', owner, it.layer, false, it.lt); g(100, 'AcDbLine');
            g(10, f(X(it.pts[0]))); g(20, f(it.pts[0][1])); g(30, 0); g(11, f(X(it.pts[1]))); g(21, f(it.pts[1][1])); g(31, 0);
          } else {
            ent('LWPOLYLINE', owner, it.layer, false, it.lt); g(100, 'AcDbPolyline'); g(90, it.pts.length); g(70, it.closed ? 1 : 0); g(43, f(it.w || 0));
            for (const p of it.pts) { g(10, f(X(p))); g(20, f(p[1])); }
          }
        } else if (it.t === 'circle') {
          ent('CIRCLE', owner, it.layer, false, it.lt); g(100, 'AcDbCircle'); g(10, f(X(it.c))); g(20, f(it.c[1])); g(30, 0); g(40, f(it.r));
        } else if (it.t === 'arc') {
          ent('ARC', owner, it.layer, false, it.lt); g(100, 'AcDbCircle'); g(10, f(X(it.c))); g(20, f(it.c[1])); g(30, 0); g(40, f(it.r)); g(100, 'AcDbArc'); g(50, f(it.a0)); g(51, f(it.a1));
        } else if (it.t === 'dot') { // ponto cheio: polilinha "rosca" com largura = raio
          ent('LWPOLYLINE', owner, it.layer); g(100, 'AcDbPolyline'); g(90, 2); g(70, 1); g(43, f(it.r));
          g(10, f(X(it.c) - it.r / 2)); g(20, f(it.c[1])); g(42, 1); g(10, f(X(it.c) + it.r / 2)); g(20, f(it.c[1])); g(42, 1);
        } else if (it.t === 'solid') {
          const P = it.pts.slice(); while (P.length < 4) P.push(P[P.length - 1]);
          ent('SOLID', owner, it.layer); g(100, 'AcDbTrace');
          [0, 1, 3, 2].forEach((j, i) => { g(10 + i, f(X(P[j]))); g(20 + i, f(P[j][1])); g(30 + i, 0); });
        } else if (it.t === 'text') {
          ent('TEXT', owner, it.layer); textBody(it, [X(it.p), it.p[1]], it.rot);
          g(100, 'AcDbText'); if (it.va) g(73, it.va);
        } else if (it.t === 'image') { // a logo não vai no DXF: retângulo de referência na camada LOGO
          const a = it.a, b = it.b;
          ent('LWPOLYLINE', owner, 'LOGO', false, 'DASHED'); g(100, 'AcDbPolyline'); g(90, 4); g(70, 1); g(43, 0);
          for (const p of [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]) { g(10, f(p[0] + dx)); g(20, f(p[1])); }
          ent('TEXT', owner, 'LOGO'); g(100, 'AcDbText'); g(10, f((a[0] + b[0]) / 2 + dx)); g(20, f((a[1] + b[1]) / 2)); g(30, 0); g(40, 2); g(1, 'LOGO (inserir imagem)'); g(7, 'ROMANS'); g(72, 1); g(11, f((a[0] + b[0]) / 2 + dx)); g(21, f((a[1] + b[1]) / 2)); g(31, 0); g(100, 'AcDbText'); g(73, 2);
        }
      }
    };
    // viewports do layout: principal (id 1) e a da folha (id 2, escala 1:1, janela travada)
    const viewports = (s, owner) => {
      const P = PLOT[s.fmt] || PLOT.A3L, W = P.rot ? P.ph : P.pw, Hh = P.rot ? P.pw : P.ph;
      const vp = (id, cx, cy, w, h, vcx, vcy, vh, flags) => {
        g(0, 'VIEWPORT'); g(5, H()); g(330, owner); g(100, 'AcDbEntity'); g(67, 1); g(8, 'VIEWPORT'); g(100, 'AcDbViewport');
        g(10, f(cx)); g(20, f(cy)); g(30, 0); g(40, f(w)); g(41, f(h)); g(68, id); g(69, id);
        g(12, f(vcx)); g(22, f(vcy)); g(13, 0); g(23, 0); g(14, 10); g(24, 10); g(15, 10); g(25, 10);
        g(16, 0); g(26, 0); g(36, 1); g(17, 0); g(27, 0); g(37, 0); g(42, 50); g(43, 0); g(44, 0); g(45, f(vh)); g(50, 0); g(51, 0);
        g(72, 100); g(90, flags); g(1, ''); g(281, 0); g(71, 1); g(74, 0);
        g(110, 0); g(120, 0); g(130, 0); g(111, 1); g(121, 0); g(131, 0); g(112, 0); g(122, 1); g(132, 0); g(79, 0); g(146, 0);
      };
      vp(1, W / 2, Hh / 2, W * 1.4, Hh * 1.4, W / 2, Hh / 2, Hh * 1.4, 819200);
      vp(2, W / 2, Hh / 2, W, Hh, s.ox + s.w / 2, s.h / 2, Hh, 819200 + 16384);
    };
    // ---- BLOCKS ----
    g(0, 'SECTION'); g(2, 'BLOCKS');
    const block = (name, br, hh, paper, body) => {
      g(0, 'BLOCK'); g(5, hh[0]); g(330, br); g(100, 'AcDbEntity'); if (paper) g(67, 1); g(8, '0'); g(100, 'AcDbBlockBegin'); g(2, name); g(70, 0); g(10, 0); g(20, 0); g(30, 0); g(3, name); g(1, '');
      if (body) body();
      g(0, 'ENDBLK'); g(5, hh[1]); g(330, br); g(100, 'AcDbEntity'); if (paper) g(67, 1); g(8, '0'); g(100, 'AcDbBlockEnd');
    };
    block('*Model_Space', BRm, BLm, false);
    for (const b of blocks) {
      g(0, 'BLOCK'); g(5, b.hh[0]); g(330, b.br); g(100, 'AcDbEntity'); g(8, '0'); g(100, 'AcDbBlockBegin'); g(2, b.name); g(70, b.attdefs.length ? 2 : 0);
      g(10, 0); g(20, 0); g(30, 0); g(3, b.name); g(1, '');
      writeItems(b.geo, b.br, 0);
      for (const a of b.attdefs) {
        ent('ATTDEF', b.br, a.it.layer); textBody(a.it, a.lp, a.lrot);
        g(100, 'AcDbAttributeDefinition'); g(3, a.tag); g(2, a.tag); g(70, a.invisible ? 1 : 0); g(73, 0); if (a.it.va) g(74, a.it.va);
      }
      g(0, 'ENDBLK'); g(5, b.hh[1]); g(330, b.br); g(100, 'AcDbEntity'); g(8, '0'); g(100, 'AcDbBlockEnd');
    }
    sheets.forEach((s, i) => block(i === 0 ? '*Paper_Space' : '*Paper_Space' + (i - 1), BRp[i], BLp[i], true, i === 0 ? null : () => viewports(s, BRp[i])));
    g(0, 'ENDSEC');
    // ---- ENTITIES: modelo (todas as folhas) + papel do primeiro layout ----
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const s of sheets) {
      writeItems(s.items, BRm, s.ox, s.inBlock);
      for (const cp of s.comps || []) {
        const ih = H(), b = cp.block;
        g(0, 'INSERT'); g(5, ih); g(330, BRm); g(100, 'AcDbEntity'); g(8, 'SIMBOLOGIA'); g(100, 'AcDbBlockReference');
        if (cp.attrs.length) g(66, 1);
        g(2, b.name); g(10, f(cp.o[0] + s.ox)); g(20, f(cp.o[1])); g(30, 0);
        if (cp.mirror) { g(41, -1); g(42, 1); g(43, 1); }
        if (cp.rot) g(50, (360 - cp.rot * 90) % 360);
        for (const a of cp.attrs) {
          ent('ATTRIB', ih, a.it.layer); textBody(a.it, [a.it.p[0] + s.ox, a.it.p[1]], a.it.rot);
          g(100, 'AcDbAttribute'); g(2, a.tag); g(70, a.invisible ? 1 : 0); g(73, 0); if (a.it.va) g(74, a.it.va);
        }
        if (cp.attrs.length) { g(0, 'SEQEND'); g(5, H()); g(330, ih); g(100, 'AcDbEntity'); g(8, 'SIMBOLOGIA'); }
      }
    }
    viewports(sheets[0], BRp[0]);
    g(0, 'ENDSEC');

    // ---- OBJECTS ----
    g(0, 'SECTION'); g(2, 'OBJECTS');
    const dict = (h, owner, entries, hard) => {
      g(0, 'DICTIONARY'); g(5, h); if (owner !== '0') { g(102, '{ACAD_REACTORS'); g(330, owner); g(102, '}'); } g(330, owner); g(100, 'AcDbDictionary'); if (hard) g(280, 0); g(281, 1);
      for (const [n, v] of entries) { g(3, n); g(350, v); }
    };
    dict(O.root, '0', [['ACAD_GROUP', O.group], ['ACAD_LAYOUT', O.layouts], ['ACAD_PLOTSETTINGS', O.psets], ['ACAD_PLOTSTYLENAME', O.psn]]);
    dict(O.group, O.root, []);
    dict(O.layouts, O.root, [['Model', LOm], ...sheets.map((s, i) => [s.layout, LO[i]])]);
    dict(O.psets, O.root, setups.map((u) => [(PLOT[u.fmt] || PLOT.A3L).setup, u.h]));
    g(0, 'ACDBDICTIONARYWDFLT'); g(5, O.psn); g(102, '{ACAD_REACTORS'); g(330, O.root); g(102, '}'); g(330, O.root); g(100, 'AcDbDictionary'); g(281, 1); g(3, 'Normal'); g(350, O.normal); g(100, 'AcDbDictionaryWithDefault'); g(340, O.normal);
    g(0, 'ACDBPLACEHOLDER'); g(5, O.normal); g(102, '{ACAD_REACTORS'); g(330, O.psn); g(102, '}'); g(330, O.psn);
    // configuração de plotagem (igual ao layout FL1 do UFS002-EL2-00003)
    const plotSettings = (P, named, flags, type) => {
      const W = P.rot ? P.ph : P.pw, Hh = P.rot ? P.pw : P.ph;
      g(100, 'AcDbPlotSettings'); g(1, named); g(2, 'DWG To PDF.pc3'); g(4, P.media); g(6, '');
      g(40, 0); g(41, 0); g(42, 0); g(43, 0); g(44, f(P.pw)); g(45, f(P.ph)); g(46, 0); g(47, 0); g(48, 0); g(49, 0); g(140, f(W)); g(141, f(Hh));
      g(142, 1); g(143, 1); g(70, flags); g(72, 1); g(73, P.rot); g(74, type); g(7, V.CTB.name); g(75, 0); g(147, 1); g(148, 0); g(149, 0);
    };
    const layoutObj = (h, name, tab, br, P, isModel, extW, extH) => {
      g(0, 'LAYOUT'); g(5, h); g(102, '{ACAD_REACTORS'); g(330, O.layouts); g(102, '}'); g(330, O.layouts);
      plotSettings(P, isModel ? '' : P.setup, isModel ? 1712 : 564, isModel ? 1 : 4);
      g(100, 'AcDbLayout'); g(1, name); g(70, isModel ? 1 : 0); g(71, tab);
      g(10, 0); g(20, 0); g(11, f(extW)); g(21, f(extH)); g(12, 0); g(22, 0); g(32, 0); g(14, 0); g(24, 0); g(34, 0); g(15, f(extW)); g(25, f(extH)); g(35, 0);
      g(146, 0); g(13, 0); g(23, 0); g(33, 0); g(16, 1); g(26, 0); g(36, 0); g(17, 0); g(27, 1); g(37, 0); g(76, 0); g(330, br);
    };
    layoutObj(LOm, 'Model', 0, BRm, PLOT[s0.fmt] || PLOT.A3L, true, ext[2], ext[3]);
    sheets.forEach((s, i) => { const P = PLOT[s.fmt] || PLOT.A3L; layoutObj(LO[i], s.layout, i + 1, BRp[i], P, false, P.rot ? P.ph : P.pw, P.rot ? P.pw : P.ph); });
    for (const u of setups) {
      const P = PLOT[u.fmt] || PLOT.A3L;
      g(0, 'PLOTSETTINGS'); g(5, u.h); g(102, '{ACAD_REACTORS'); g(330, O.psets); g(102, '}'); g(330, O.psets);
      plotSettings(P, P.setup, 2612, 4);
    }
    g(0, 'ENDSEC');
    g(0, 'EOF');
    L[seedAt + 3] = hs.toString(16).toUpperCase();
    return toBytes(L.join('\r\n') + '\r\n');
  };

  V.exportDxf = (app, all) => {
    const sheets = V.recordProject(app, all);
    const bytes = V.writeDxf(sheets, app.fileName || 'esquema');
    return { bytes, count: sheets.length, images: sheets.reduce((n, s) => n + s.items.filter((i) => i.t === 'image').length, 0) };
  };

  // ---------- PDF vetorial ----------
  // espessura de plotagem de cada camada (cor da camada → Kubik.ctb)
  const penOf = (layer) => V.CTB.pens[(V.DXF_LAYERS[layer] || [7])[0]] || 0.25;
  const PDF_SUB = { '→': '->', '←': '<-', '↑': '^', '↓': 'v', '▽': 'v', '△': '^', 'Ω': 'Ohm', '≥': '>=', '≤': '<=', '√': 'R', '−': '-', '·': '·' };
  const pdfText = (s) => [...String(s)].map((ch) => (inCp(ch) ? ch : PDF_SUB[ch] || '?')).join('');
  const pdfStr = (s) => { let o = ''; for (const ch of s) o += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : ch; return '(' + o + ')'; };
  const measure = (s, bold) => { cssCtx.font = `${bold ? 'bold ' : ''}100px Arial, Helvetica, sans-serif`; return cssCtx.measureText(s).width / 100; };
  // arco em curvas de Bézier (graus, anti-horário, y para cima)
  const arcPath = (c, r, a0, a1, first) => {
    let s = a0 * Math.PI / 180, e = a1 * Math.PI / 180;
    while (e <= s) e += Math.PI * 2;
    const n = Math.ceil((e - s) / (Math.PI / 2)), d = (e - s) / n, k = (4 / 3) * Math.tan(d / 4);
    let o = '';
    for (let i = 0; i < n; i++) {
      const t0 = s + i * d, t1 = t0 + d;
      const p0 = [c[0] + r * Math.cos(t0), c[1] + r * Math.sin(t0)], p3 = [c[0] + r * Math.cos(t1), c[1] + r * Math.sin(t1)];
      const p1 = [p0[0] - k * r * Math.sin(t0), p0[1] + k * r * Math.cos(t0)], p2 = [p3[0] + k * r * Math.sin(t1), p3[1] - k * r * Math.cos(t1)];
      if (i === 0 && first) o += `${f(p0[0])} ${f(p0[1])} m\n`;
      o += `${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])} ${f(p3[0])} ${f(p3[1])} c\n`;
    }
    return o;
  };
  const deflate = async (bytes) => {
    if (!window.CompressionStream) return null;
    const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(cs).arrayBuffer());
  };
  const jpegOf = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0);
      const b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      res({ w: cv.width, h: cv.height, data: u });
    };
    im.onerror = () => res(null);
    im.src = src;
  });

  V.writePdf = async (sheets, title) => {
    const enc = new TextEncoder();
    const parts = []; let len = 0;
    const add = (x) => { const b = typeof x === 'string' ? toBytes(x) : x; parts.push(b); len += b.length; };
    const offs = [];
    let nObj = 0;
    const newObj = () => ++nObj;
    const objStart = (n) => { offs[n] = len; add(`${n} 0 obj\n`); };
    add('%PDF-1.4\n%âãÏÓ\n');
    const catalog = newObj(), pagesObj = newObj(), fontN = newObj(), fontB = newObj();
    const imgs = new Map(); // src → { n, w, h }
    for (const s of sheets) for (const it of s.items) if (it.t === 'image' && it.src && !imgs.has(it.src)) imgs.set(it.src, null);
    for (const src of imgs.keys()) { const j = await jpegOf(src); if (j) imgs.set(src, Object.assign(j, { n: newObj() })); else imgs.delete(src); }
    const pageObjs = [];
    const streams = [];
    // referências cruzadas viram links: texto com a identificação de outra folha (ex.: FL.02-4) → página dela
    const tagOf = (nm) => String(nm || '').trim().split(/\s+/)[0];
    const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tags = sheets.map((sh, i) => [tagOf(sh.name), i]).filter(([t]) => t && t.length >= 2).sort((a, b) => b[0].length - a[0].length)
      .map(([t, i]) => [new RegExp('(^|[^\\w.])' + reEsc(t) + '(?![\\w])'), i]);
    const links = sheets.map(() => []);
    sheets.forEach((s, si) => {
      const [W, Hh] = V.PAPER_MM[s.fmt] || [s.w, s.h];
      const mm = 72 / 25.4;
      let c = `q ${f(mm)} 0 0 ${f(mm)} 0 0 cm\n1 J 1 j 0 G 0 g\n`;
      // folha centrada no papel (a folha do Voltix pode ser 1 mm mais baixa que o papel)
      c += `1 0 0 1 ${f((W - s.w) / 2)} ${f((Hh - s.h) / 2)} cm\n`;
      let curW = -1, curD = '';
      const setW = (w) => { if (Math.abs(w - curW) > 1e-4) { c += `${f(w)} w\n`; curW = w; } };
      const setD = (lt) => { const d = lt === 'HIDDEN' ? '[1 0.8] 0 d' : lt === 'DASHED' ? '[2.2 1.2] 0 d' : '[] 0 d'; if (d !== curD) { c += d + '\n'; curD = d; } };
      for (const it of s.items) {
        if (it.t === 'poly') {
          setW(Math.max(penOf(it.layer), it.w || 0)); setD(it.lt);
          c += it.pts.map((p, i) => `${f(p[0])} ${f(p[1])} ${i ? 'l' : 'm'}`).join('\n') + (it.closed ? '\nh' : '') + '\nS\n';
        } else if (it.t === 'circle' || it.t === 'arc') {
          setW(penOf(it.layer)); setD(it.lt);
          c += it.t === 'circle' ? arcPath(it.c, it.r, 0, 360, true) + 'h\nS\n' : arcPath(it.c, it.r, it.a0, it.a1, true) + 'S\n';
        } else if (it.t === 'dot') {
          c += arcPath(it.c, it.r, 0, 360, true) + 'h\nf\n';
        } else if (it.t === 'solid') {
          c += it.pts.map((p, i) => `${f(p[0])} ${f(p[1])} ${i ? 'l' : 'm'}`).join('\n') + '\nh\nf\n';
        } else if (it.t === 'text') {
          const txt = pdfText(it.s), fs = it.h / 0.716, wd0 = measure(txt, it.bold) * fs;
          const tz = it.wd && wd0 > it.wd * 1.01 ? Math.max(35, (100 * it.wd) / wd0) : 100, wd = (wd0 * tz) / 100;
          const dx = it.ha === 1 ? -wd / 2 : it.ha === 2 ? -wd : 0, dy = it.va === 2 ? -it.h / 2 : it.va === 3 ? -it.h : it.va === 1 ? fs * 0.21 : 0;
          const a = (it.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
          const x = it.p[0] + dx * ca - dy * sa, y = it.p[1] + dx * sa + dy * ca;
          c += `BT /${it.bold ? 'F2' : 'F1'} ${f(fs)} Tf ${f(tz)} Tz ${f(ca)} ${f(sa)} ${f(-sa)} ${f(ca)} ${f(x)} ${f(y)} Tm ${pdfStr(txt)} Tj ET\n`;
        } else if (it.t === 'image') {
          const im = imgs.get(it.src); if (!im) continue;
          const x0 = Math.min(it.a[0], it.b[0]), y0 = Math.min(it.a[1], it.b[1]), w = Math.abs(it.b[0] - it.a[0]), h = Math.abs(it.b[1] - it.a[1]);
          c += `q ${f(w)} 0 0 ${f(h)} ${f(x0)} ${f(y0)} cm /Im${im.n} Do Q\n`;
        }
      }
      c += 'Q\n';
      for (const it of s.items) {
        if (it.t !== 'text' || (it.rot && Math.abs(it.rot) > 0.5)) continue;
        const hit = tags.find(([re, i]) => i !== si && re.test(it.s));
        if (!hit) continue;
        const fs = it.h / 0.716, wd = it.wd || measure(pdfText(it.s), it.bold) * fs;
        const dx = it.ha === 1 ? -wd / 2 : it.ha === 2 ? -wd : 0, dy = it.va === 2 ? -it.h / 2 : it.va === 3 ? -it.h : it.va === 1 ? fs * 0.21 : 0;
        const x = it.p[0] + dx + (W - s.w) / 2, y = it.p[1] + dy + (Hh - s.h) / 2;
        links[si].push({ to: hit[1], r: [x - 0.5, y - fs * 0.3, x + wd + 0.5, y + fs * 0.85] });
      }
      streams.push({ W, H: Hh, content: c, page: newObj(), cont: newObj() });
    });
    for (const L of links) for (const l of L) l.n = newObj();
    const outl = sheets.length > 1 ? newObj() : 0, outItems = outl ? sheets.map(() => newObj()) : [];
    // catálogo, páginas, fontes
    objStart(catalog); add(`<< /Type /Catalog /Pages ${pagesObj} 0 R${outl ? ` /Outlines ${outl} 0 R /PageMode /UseOutlines` : ''} >>\nendobj\n`);
    objStart(pagesObj); add(`<< /Type /Pages /Kids [${streams.map((p) => p.page + ' 0 R').join(' ')}] /Count ${streams.length} >>\nendobj\n`);
    objStart(fontN); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n');
    objStart(fontB); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n');
    for (const im of imgs.values()) {
      objStart(im.n); add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`);
      add(im.data); add('\nendstream\nendobj\n');
    }
    const xobj = imgs.size ? `/XObject << ${[...imgs.values()].map((i) => `/Im${i.n} ${i.n} 0 R`).join(' ')} >>` : '';
    const mm = 72 / 25.4;
    streams.forEach((p, pi) => (p.links = links[pi]));
    for (const p of streams) {
      for (const l of p.links) {
        objStart(l.n);
        add(`<< /Type /Annot /Subtype /Link /Rect [${l.r.map((v) => f(v * mm)).join(' ')}] /Border [0 0 0] /H /I /Dest [${streams[l.to].page} 0 R /Fit] >>\nendobj\n`);
      }
      objStart(p.page);
      add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${f(p.W * mm)} ${f(p.H * mm)}] /Resources << /Font << /F1 ${fontN} 0 R /F2 ${fontB} 0 R >> ${xobj} >> /Contents ${p.cont} 0 R${p.links.length ? ` /Annots [${p.links.map((l) => l.n + ' 0 R').join(' ')}]` : ''} >>\nendobj\n`);
      const raw = toBytes(p.content), z = await deflate(raw);
      objStart(p.cont);
      add(`<< /Length ${(z || raw).length}${z ? ' /Filter /FlateDecode' : ''} >>\nstream\n`); add(z || raw); add('\nendstream\nendobj\n');
    }
    // marcadores: uma entrada por folha
    if (outl) {
      objStart(outl); add(`<< /Type /Outlines /First ${outItems[0]} 0 R /Last ${outItems[outItems.length - 1]} 0 R /Count ${outItems.length} >>\nendobj\n`);
      sheets.forEach((sh, i) => {
        objStart(outItems[i]);
        const t = [sh.name, sh.title].filter(Boolean).join(' - ');
        add(`<< /Title ${pdfStr(pdfText(t || 'Folha ' + (i + 1)))} /Parent ${outl} 0 R${i ? ` /Prev ${outItems[i - 1]} 0 R` : ''}${i < sheets.length - 1 ? ` /Next ${outItems[i + 1]} 0 R` : ''} /Dest [${streams[i].page} 0 R /Fit] >>\nendobj\n`);
      });
    }
    const info = newObj();
    objStart(info); add(`<< /Title ${pdfStr(pdfText(title || 'Voltix'))} /Producer (Voltix) /Creator (Voltix) >>\nendobj\n`);
    const xref = len;
    let x = `xref\n0 ${nObj + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= nObj; i++) x += String(offs[i] || 0).padStart(10, '0') + ' 00000 n \n';
    add(x + `trailer\n<< /Size ${nObj + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    void enc;
    const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };
  V.exportPdf = async (app, all) => {
    const sheets = V.recordProject(app, all);
    return { bytes: await V.writePdf(sheets, app.fileName || 'Voltix'), count: sheets.length };
  };

  // ---------- impressão (imagem) com o estilo Kubik.ctb ----------
  V.plotCtx = (real, k) => new Proxy(real, {
    get(t, p) { const v = t[p]; return typeof v === 'function' ? v.bind(t) : v; },
    set(t, p, v) {
      if (p === 'strokeStyle') t[p] = typeof v === 'string' && !whiteish(v) ? '#000000' : v;
      else if (p === 'fillStyle') { if (typeof v !== 'string' || whiteish(v)) t[p] = v; else { const c = parseColor(v); t[p] = lum(c) > 0.8 ? v : `rgba(0,0,0,${c[3]})`; } }
      else if (p === 'lineWidth') { const pen = V.CTB.pens[V.ctbPen(v * k)]; t[p] = v > 0 ? pen / k : v; }
      else if (p === 'shadowBlur') t[p] = 0;
      else t[p] = v;
      return true;
    },
  });
})();
