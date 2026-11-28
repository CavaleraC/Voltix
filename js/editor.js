/* Voltix — editor: documento, renderização, ferramentas e interação */
(function () {
  const V = window.Voltix;
  const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

  V.PAGES = {
    none: null,
    A4L: { w: 1170, h: 820, cols: 8, rows: 6, label: 'A4 paisagem' },
    A4P: { w: 820, h: 1170, cols: 6, rows: 8, label: 'A4 retrato' },
    A3L: { w: 1660, h: 1170, cols: 12, rows: 8, label: 'A3 paisagem' },
  };

  // ---------- Colunas da folha (tabulação) e referências cruzadas ----------
  // A área de desenho é dividida em colunas numeradas (padrão do formato ou page.cols; 0 = sem régua).
  // Cabeçalho: faixa de números (y 20–40) e faixa de grupos com dois títulos (y 40–80).
  V.COLDEF = { A3L: 15, A4L: 10, A4P: 7 };
  V.HDR = { top: 20, num: 40, grp: 80 };
  V.colGrid = (sheet) => {
    const pg = sheet && sheet.page && V.PAGES[sheet.page.format];
    if (!pg) return null;
    const want = sheet.page.cols === undefined || sheet.page.cols === '' ? V.COLDEF[sheet.page.format] || 10 : +sheet.page.cols;
    if (!want) return null;
    const n = Math.max(1, Math.min(40, Math.round(want)));
    const m = 20, W = pg.w - 2 * m;
    const cw = Math.max(10, Math.floor(W / n / 10) * 10);
    const x0 = m + Math.round((W - n * cw) / 20) * 10;
    return { n, cw, x0, x1: x0 + n * cw, m, pg };
  };
  V.colAt = (grid, x) => Math.max(1, Math.min(grid.n, Math.floor((x - grid.x0) / grid.cw) + 1));
  V.colX = (grid, k) => grid.x0 + (k - 1) * grid.cw; // borda esquerda da coluna k
  V.sheetTag = (s) => String((s && s.name) || '').trim().split(/\s+/)[0] || '?';
  V.addrOf = (sheet, x) => { const g = V.colGrid(sheet); return V.sheetTag(sheet) + (g ? '-' + V.colAt(g, x) : ''); };
  // Desce todo o desenho da folha para não ficar sob a régua de colunas / faixa de grupos (y < HDR.grp)
  V.clearHeader = (sheet, gap = 14) => {
    if (!V.colGrid(sheet)) return 0;
    let top = Infinity;
    for (const c of sheet.comps || []) { if (!V.defs[c.type]) continue; top = Math.min(top, V.boxOf(c)[1]); for (const t of V.termsOf(c)) top = Math.min(top, t.y); }
    for (const w of sheet.wires || []) for (const p of w.pts) top = Math.min(top, p[1]);
    for (const s of sheet.shapes || []) top = Math.min(top, s.y1, s.y2);
    const need = V.HDR.grp + gap;
    if (!(top < need)) return 0;
    const dy = Math.ceil((need - top) / 10) * 10;
    for (const c of sheet.comps || []) c.y += dy;
    for (const w of sheet.wires || []) for (const p of w.pts) p[1] += dy;
    for (const s of sheet.shapes || []) { s.y1 += dy; s.y2 += dy; }
    return dy;
  };
  V.groupAt = (sheet, col) => (sheet.groups || []).find((g) => col >= g.c0 && col <= g.c1) || null;
  // Índice do projeto: onde está cada componente (folha e coluna), por nome
  V.buildXref = (project) => {
    const idx = { byName: {}, labels: {}, byId: {} };
    if (!project || !project.sheets) return idx;
    for (const s of project.sheets) {
      if (s.legend) continue;
      const g = V.colGrid(s);
      for (const c of s.comps) {
        const d = V.defs[c.type], nm = c.props && c.props.name;
        if (!d || !nm) continue;
        const col = g ? V.colAt(g, c.x) : 0;
        const grp = col ? V.groupAt(s, col) : null;
        const e = { c, d, s, col, grp, addr: V.sheetTag(s) + (col ? '-' + col : '') };
        (d.netLabel ? idx.labels : idx.byName)[nm] = (d.netLabel ? idx.labels : idx.byName)[nm] || [];
        (d.netLabel ? idx.labels : idx.byName)[nm].push(e);
        idx.byId[c.id] = e;
      }
    }
    return idx;
  };
  V.xref = V.buildXref(null);
  // todas as referências cruzadas (bobina↔contatos) visíveis; cada componente também pode ligar a sua
  V.xrefAll = (() => { try { return localStorage.getItem('voltix.xrefAll') === '1'; } catch (e) { return false; } })();

  V.newDoc = () => ({
    app: 'Voltix', version: 1, comps: [], wires: [], shapes: [], plcs: [],
    page: { format: 'A4L', title: 'Novo esquema', project: '', author: '', date: new Date().toLocaleDateString('pt-BR'), sheet: '1/1' },
  });

  // Projeto: { sheets: [folha...], plcs: [programa...] }. Arquivos antigos (folha única) são convertidos.
  V.migrate = (o) => {
    o = o || {};
    const fixPlc = (p) => Object.assign({ cpu: p.name, comps: [], wires: [], shapes: [], tags: {}, page: { format: 'A4L' } }, p);
    const fixSheet = (s, i) => Object.assign({ id: V.uid('sh'), name: 'FL.' + String(i + 1).padStart(2, '0'), comps: [], wires: [], shapes: [] }, s, { page: Object.assign(V.newDoc().page, s.page || {}) });
    const stamp = (sheets) => Object.assign(V.STAMP_DEF(), { title: (sheets[0] && sheets[0].page && sheets[0].page.project) || '' }, o.stamp || {});
    if (Array.isArray(o.sheets) && o.sheets.length) { const sh = o.sheets.map(fixSheet); return { app: 'Voltix', version: 2, stamp: stamp(sh), sheets: sh, plcs: (o.plcs || []).map(fixPlc) }; }
    const s = fixSheet({ name: 'FL.01', comps: o.comps || [], wires: o.wires || [], shapes: o.shapes || [], page: o.page }, 0);
    return { app: 'Voltix', version: 2, stamp: stamp([s]), sheets: [s], plcs: (o.plcs || []).map(fixPlc) };
  };

  // ---------- Carimbo (padrão de projeto: faixa inferior na largura toda da folha) ----------
  // Dados do projeto (todas as folhas): project.stamp. Dados de cada folha: page.title (subtítulo 1), page.sub2,
  // page.notes, page.refs, page.scale (vazio = escala do projeto), page.fl (vazio = automática), page.flSkip.
  V.STAMP_DEF = () => ({ model: 'ufs', title: '', client: '', rev: '0', scale: 'S/E', logo: '' });
  V.stampOf = (project) => Object.assign(V.STAMP_DEF(), (project && project.stamp) || {});
  V.STAMP_H = 100; // ≈ 26 mm em qualquer formato (≈3,9 unidades por mm)
  V.stampModel = (project) => ((project && project.stamp && project.stamp.model) || 'ufs');
  // células do carimbo: proporções do bloco FORMATO A3_CORPO (notas 37 % · logo 24,5 % · título 19,4 % · nº/escala · rev./fl.)
  // G = régua de colunas da folha (se houver): moldura e carimbo acompanham a largura da régua
  V.stampLayout = (pg, G) => {
    const m = 20, x0 = G ? G.x0 : m, x1 = G ? G.x1 : pg.w - m, y1 = pg.h - m, y0 = y1 - V.STAMP_H, W = x1 - x0;
    const xa = Math.round(x0 + W * 0.371), xb = Math.round(xa + W * 0.245), xc = Math.round(xb + W * 0.194), xd = Math.round(xc + (x1 - xc) * 0.755);
    const ym = y0 + 51;
    return {
      x0, y0, x1, y1, xa, xb, xc, xd, ym,
      cells: {
        notes: [x0, y0, xa, y0 + 64], refs: [x0, y0 + 64, xa, y1], logo: [xa, y0, xb, y1], title: [xb, y0, xc, y1],
        client: [xc, y0, xd, ym], rev: [xd, y0, x1, ym], scale: [xc, ym, xd, y1], fl: [xd, ym, x1, y1],
      },
    };
  };
  V.stampHit = (pg, project, wx, wy, G) => {
    if (!pg || V.stampModel(project) !== 'ufs') return null;
    const L = V.stampLayout(pg, G);
    for (const [k, r] of Object.entries(L.cells)) if (wx >= r[0] && wx <= r[2] && wy >= r[1] && wy <= r[3]) return k;
    return null;
  };
  // número da folha: elétricas e depois programas de CLP, na ordem das abas, pulando as marcadas "não numerar"
  V.sheetNo = (project, doc) => {
    if (!project || !doc) return '';
    if (doc.page && doc.page.fl) return doc.page.fl;
    if (doc.page && doc.page.flSkip) return '';
    const list = [...(project.sheets || []), ...(project.plcs || [])].filter((d) => !(d.page && d.page.flSkip));
    const i = list.indexOf(doc);
    if (i < 0) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(i + 1)}/${pad(list.length)}`;
  };
  // quebra de texto em linhas que cabem na largura (respeita as quebras digitadas)
  V.wrapText = (ctx, text, w) => {
    const out = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        if (!word) continue;
        const t = line ? line + ' ' + word : word;
        if (line && ctx.measureText(t).width > w) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  };
  // notas / documentos de referência: linhas que cabem e se sobra texto
  V.STAMP_TXT = { notes: { size: 6.5, lh: 8, top: 18, h: 64 }, refs: { size: 6.5, lh: 8, top: 16, h: V.STAMP_H - 64 } };
  V.stampFit = (pg, key, text, G) => {
    const ctx = (V._mctx = V._mctx || document.createElement('canvas').getContext('2d'));
    const L = V.stampLayout(pg, G), r = L.cells[key], T = V.STAMP_TXT[key];
    ctx.font = `${T.size}px ${FONT}`;
    const lines = V.wrapText(ctx, text, r[2] - r[0] - 12);
    const max = Math.max(1, Math.floor((T.h - T.top + 2) / T.lh));
    return { lines, max, over: lines.length > max };
  };
  // logos: imagens em cache (o laço de desenho redesenha quando terminam de carregar)
  const logoCache = new Map();
  V.logoImg = (src) => {
    if (!src) return null;
    let im = logoCache.get(src);
    if (!im) { im = new Image(); im.src = src; logoCache.set(src, im); }
    return im.complete && im.naturalWidth ? im : null;
  };

  // ---------- Desenho de um componente (compartilhado: tela, miniaturas, exportação) ----------
  V.drawComp = function (ctx, c, scale, opt = {}) {
    const d = V.defs[c.type];
    if (!d) return;
    const S = opt.S || null;
    const en = S && S.en[c.id];
    const base = opt.color || '#1b1f24';
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(((c.rot || 0) * Math.PI) / 2);
    ctx.scale(c.mirror ? -1 : 1, 1);
    ctx.strokeStyle = base;
    ctx.fillStyle = base;
    ctx.lineWidth = opt.lw || 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const g = {
      c, S, ctx, scale, on: en && (en.on || en.fault) ? en : null,
      line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
      lines(pts, close) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); ctx.stroke(); },
      rect(x, y, w, h, fill) { if (fill) { const f = ctx.fillStyle; ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.fillStyle = f; } ctx.strokeRect(x, y, w, h); },
      circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (fill) { const f = ctx.fillStyle; ctx.fillStyle = fill; ctx.fill(); ctx.fillStyle = f; } ctx.stroke(); },
      arc(x, y, r, a0, a1) { ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke(); },
      dash(on) { ctx.setLineDash(on ? [3, 2.5] : []); },
      color(col) { ctx.strokeStyle = col || base; },
      width(w) { ctx.lineWidth = w || opt.lw || 1.5; },
      alpha(a) { ctx.globalAlpha = a; },
      glow(col) { ctx.shadowColor = col || 'transparent'; ctx.shadowBlur = col ? 14 * scale : 0; },
      text(x, y, str, o = {}) {
        if (str === undefined || str === null || str === '') return;
        const m = ctx.getTransform();
        const p = m.transformPoint(new DOMPoint(x, y));
        let align = o.align || 'left', baseL = 'middle';
        if (!o.plain && align !== 'center') {
          const ax = m.a, ay = m.b;
          if (Math.abs(ax) >= Math.abs(ay)) { if (ax < 0) align = align === 'left' ? 'right' : 'left'; }
          else { align = 'center'; baseL = ay > 0 ? 'top' : 'bottom'; }
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.font = `${o.bold ? '600 ' : ''}${(o.size || 9) * scale}px ${FONT}`;
        ctx.fillStyle = opt.color && !o.color ? opt.color : o.color || '#1b1f24';
        ctx.textAlign = align;
        ctx.textBaseline = o.plain ? 'alphabetic' : baseL;
        ctx.fillText(String(str), p.x, p.y);
        ctx.restore();
      },
    };
    d.draw(g);
    if (V.xrefDraw && !opt.color) V.xrefDraw(g, c, d);
    // simulação: aviso de tensão (subtensão, sobretensão, CA/CC trocado) acima do componente
    if (en && en.why && !opt.color) {
      const b = typeof d.box === 'function' ? d.box(c) : d.box;
      g.text(b[0], b[1] - 6, '⚠ ' + en.why, { size: 7, bold: true, color: '#dc2626', plain: true });
    }
    ctx.restore();
  };

  // Move a ponta i de um fio ortogonal para nw, mantendo os segmentos retos
  V.moveWireEnd = (pts, i, nw) => {
    pts = V.clone(pts);
    const j = i === 0 ? 1 : pts.length - 2, old = pts[i], nb = pts[j];
    if (old[0] === nw[0] && old[1] === nw[1]) return pts;
    if (pts.length === 2) {
      const other = pts[j];
      if (nw[0] === other[0] || nw[1] === other[1]) pts[i] = nw;
      else if (old[0] === other[0]) { const my = V.snap((nw[1] + other[1]) / 2); const mid = [[nw[0], my], [other[0], my]]; pts = i === 0 ? [nw, ...mid, other] : [other, ...mid.reverse(), nw]; }
      else { const mx = V.snap((nw[0] + other[0]) / 2); const mid = [[mx, nw[1]], [mx, other[1]]]; pts = i === 0 ? [nw, ...mid, other] : [other, ...mid.reverse(), nw]; }
    } else {
      if (nb[0] === old[0]) nb[0] = nw[0];
      else if (nb[1] === old[1]) nb[1] = nw[1];
      pts[i] = nw;
    }
    return pts;
  };

  V.BUS_PITCH = 20;
  class Editor {
    constructor(canvas, app) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.app = app;
      this.doc = V.newDoc();
      this.view = { x: -40, y: -40, z: 1 };
      this.tool = 'select';
      this.placing = null;
      this.sel = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this.mode = 'edit'; // 'edit' | 'sim'
      this.paused = false;
      this.sim = new V.Sim();
      this.showGrid = true;
      this.mouse = { x: 0, y: 0, wx: 0, wy: 0 };
      this.drag = null;
      this.wireDraw = null;
      this.clip = null;
      this.dirty = false;
      this.topo = V.buildTopo(this.doc);
      this.bind();
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
      const loop = () => { if (this.cv.offsetParent) this.render(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    // ---------- documento / histórico ----------
    // O histórico do esquema elétrico não inclui os programas de CLP (eles têm histórico próprio na aba do CLP)
    snapshot() { const { plcs, ...rest } = this.doc; return JSON.stringify(rest); }
    restore(json) { const plcs = this.doc.plcs; this.doc = JSON.parse(json); if (plcs) this.doc.plcs = plcs; }
    checkpoint() {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack = [];
    }
    changed() {
      this.topo = V.buildTopo(this.doc);
      this.dirty = true;
      this.app.onDocChanged();
    }
    edit(fn) { this.checkpoint(); fn(); this.changed(); }
    undo() {
      if (this.mode !== 'edit' || !this.undoStack.length) return;
      this.redoStack.push(this.snapshot());
      this.restore(this.undoStack.pop());
      this.sel.clear(); this.changed(); this.app.onSelection();
    }
    redo() {
      if (this.mode !== 'edit' || !this.redoStack.length) return;
      this.undoStack.push(this.snapshot());
      this.restore(this.redoStack.pop());
      this.sel.clear(); this.changed(); this.app.onSelection();
    }
    load(doc) {
      this.stopSim();
      this.doc = Object.assign(V.newDoc(), doc);
      this.doc.comps = (this.doc.comps || []).filter((c) => V.defs[c.type]);
      if (!Array.isArray(this.doc.plcs)) this.doc.plcs = [];
      this.undoStack = []; this.redoStack = [];
      this.sel.clear();
      this.topo = V.buildTopo(this.doc);
      this.dirty = false;
      this.fitAll();
      this.app.onSelection();
      this.app.onDocChanged(true);
    }

    find(id) {
      return this.doc.comps.find((o) => o.id === id) || this.doc.wires.find((o) => o.id === id) || this.doc.shapes.find((o) => o.id === id);
    }
    kindOf(o) { return this.doc.comps.includes(o) ? 'comp' : this.doc.wires.includes(o) ? 'wire' : 'shape'; }

    // componentes de todas as folhas do projeto (para nomes únicos e vínculos)
    allComps() { return this.allCompsFn ? this.allCompsFn() : this.doc.comps; }

    nextName(def) {
      if (!def.prefix || def.noName) return '';
      if (def.plcCard) {
        const card = [...this.allComps()].reverse().find((c) => V.defs[c.type].plcCard);
        return card ? card.props.name : (this.doc.plcs && this.doc.plcs[0] && this.doc.plcs[0].name) || 'CLP1';
      }
      if (['coil', 'timer', 'thermal'].includes(def.link)) {
        // contatos: sugere o último nome usado pelo "dono" correspondente
        const owner = { coil: (d) => d.coil && !d.timer, timer: (d) => !!d.timer, thermal: (d) => d.type === 'thermal3' }[def.link];
        if (def.link === 'coil' && def.prefix === 'K' && def.type.startsWith('km')) {
          // contator de potência: sugere a próxima bobina ainda sem contatos principais
          const used = new Set(this.allComps().filter((c) => V.defs[c.type].type.startsWith('km')).map((c) => c.props.name));
          const free = this.doc.comps.find((c) => owner(V.defs[c.type]) && !used.has(c.props.name));
          if (free) return free.props.name;
        }
        const list = this.allComps().filter((c) => owner && owner(V.defs[c.type]));
        if (list.length) return list[list.length - 1].props.name;
        return def.prefix + '1';
      }
      if (def.cbCoil || (def.link === 'breaker' && def.family === 'aux52')) {
        const cbs = this.allComps().filter((c) => V.defs[c.type].cb52);
        if (!cbs.length) cbs.push(...this.allComps().filter((c) => V.defs[c.type].breaker));
        if (cbs.length) return cbs[cbs.length - 1].props.name;
      }
      if (def.relayPart) {
        // a outra parte do relé (funções ↔ caixa de bornes) que ainda não tem par
        const parts = this.allComps().filter((c) => V.defs[c.type].relayPart && c.props.name);
        const free = parts.find((c) => c.type !== def.type && !parts.some((o) => o.type === def.type && o.props.name === c.props.name));
        if (free) return free.props.name;
      }
      const used = new Set(this.allComps().map((c) => c.props.name));
      let i = 1;
      while (used.has(def.prefix + i)) i++;
      return def.prefix + i;
    }

    addComp(type, x, y, rot = 0, mirror = false) {
      const d = V.defs[type];
      const c = { id: V.uid('c'), type, x, y, rot, mirror, props: V.clone(d.props) };
      c.props.name = d.noName ? '' : this.nextName(d);
      if (d.plcCard === 'DI' || d.plcCard === 'DO') {
        // próximo canal livre do mesmo CLP (ex.: 2º cartão DI começa em DI.09)
        let next = 1;
        for (const o of this.allComps()) {
          const od = V.defs[o.type];
          if (od.plcCard === d.plcCard && o.props.name === c.props.name) next = Math.max(next, (+o.props.start || 1) + od.channels);
        }
        c.props.start = next;
      }
      this.doc.comps.push(c);
      return c;
    }

    // ---------- coordenadas ----------
    resize() {
      const pr = this.cv.parentElement.getBoundingClientRect();
      const tabs = document.getElementById('tabs');
      const r = { width: pr.width, height: pr.height - (tabs ? tabs.offsetHeight : 0) };
      this.dpr = window.devicePixelRatio || 1;
      this.cv.width = Math.max(1, r.width * this.dpr);
      this.cv.height = Math.max(1, r.height * this.dpr);
      this.cv.style.width = r.width + 'px';
      this.cv.style.height = r.height + 'px';
      this.W = r.width; this.H = r.height;
    }
    toWorld(sx, sy) { return [sx / this.view.z + this.view.x, sy / this.view.z + this.view.y]; }
    zoomAt(f, sx, sy) {
      const [wx, wy] = this.toWorld(sx, sy);
      this.view.z = Math.min(6, Math.max(0.15, this.view.z * f));
      this.view.x = wx - sx / this.view.z;
      this.view.y = wy - sy / this.view.z;
      this.app.onStatus();
    }
    contentBox() {
      let b = null;
      const add = (x0, y0, x1, y1) => { b = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1]; };
      const pg = V.PAGES[this.doc.page.format];
      if (pg) add(0, 0, pg.w, pg.h);
      for (const c of this.doc.comps) add(...V.boxOf(c));
      for (const w of this.doc.wires) for (const p of w.pts) add(p[0], p[1], p[0], p[1]);
      for (const s of this.doc.shapes) add(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.max(s.x1, s.x2), Math.max(s.y1, s.y2));
      return b || [0, 0, 800, 600];
    }
    fitAll() {
      const b = this.contentBox(), m = 30;
      const z = Math.min((this.W - 2 * m) / (b[2] - b[0] || 1), (this.H - 2 * m) / (b[3] - b[1] || 1));
      this.view.z = Math.min(3, Math.max(0.15, z));
      this.view.x = (b[0] + b[2]) / 2 - this.W / 2 / this.view.z;
      this.view.y = (b[1] + b[3]) / 2 - this.H / 2 / this.view.z;
      this.app.onStatus();
    }

    // ---------- hit-testing ----------
    hitTerminal(wx, wy) {
      const r = (this.isWireTool() ? 10 : 6) / Math.min(this.view.z, 1.5);
      let best = null, bd = r;
      for (const t of this.topo.terms) {
        const dd = Math.hypot(t.x - wx, t.y - wy);
        if (dd <= bd) { bd = dd; best = t; }
      }
      return best;
    }
    hitComp(wx, wy) {
      for (let i = this.doc.comps.length - 1; i >= 0; i--) {
        const c = this.doc.comps[i], b = V.boxOf(c);
        if (wx >= b[0] && wx <= b[2] && wy >= b[1] && wy <= b[3]) return c;
      }
      return null;
    }
    hitWire(wx, wy) {
      const tol = 5 / this.view.z;
      for (let i = this.doc.wires.length - 1; i >= 0; i--) {
        const w = this.doc.wires[i];
        for (let k = 0; k < w.pts.length - 1; k++) if (V.distSeg(wx, wy, w.pts[k], w.pts[k + 1]) <= tol) return w;
      }
      return null;
    }
    hitShape(wx, wy) {
      const tol = 5 / this.view.z;
      for (let i = this.doc.shapes.length - 1; i >= 0; i--) {
        const s = this.doc.shapes[i];
        const x0 = Math.min(s.x1, s.x2), x1 = Math.max(s.x1, s.x2), y0 = Math.min(s.y1, s.y2), y1 = Math.max(s.y1, s.y2);
        if (s.kind === 'line') { if (V.distSeg(wx, wy, [s.x1, s.y1], [s.x2, s.y2]) <= tol) return s; }
        else if (wx >= x0 - tol && wx <= x1 + tol && wy >= y0 - tol && wy <= y1 + tol) {
          const inside = wx > x0 + tol && wx < x1 - tol && wy > y0 + tol && wy < y1 - tol;
          if (!inside || s.fill) return s;
        }
      }
      return null;
    }
    hitAny(wx, wy) { return this.hitComp(wx, wy) || this.hitWire(wx, wy) || this.hitShape(wx, wy); }
    // borda arrastável de componentes com passo ajustável (cartões DI/DO do CLP)
    hitStretch(wx, wy) {
      const tol = Math.max(3, 6 / this.view.z);
      for (let i = this.doc.comps.length - 1; i >= 0; i--) {
        const c = this.doc.comps[i], d = V.defs[c.type];
        if (!d || !d.stretch) continue;
        const b = typeof d.box === 'function' ? d.box(c) : d.box, [lx, ly] = V.toLocal(c, wx, wy);
        if (Math.abs(lx - b[2]) <= tol && ly >= b[1] && ly <= b[3]) return c;
      }
      return null;
    }
    // cabeçalho de colunas: devolve o nº da coluna sob o ponto (ou 0)
    hitHeader(wx, wy) {
      if (!this.columns || this.mode !== 'edit') return 0;
      const G = V.colGrid(this.doc);
      if (!G || wy < V.HDR.top || wy > V.HDR.grp || wx < G.x0 || wx > G.x1) return 0;
      return V.colAt(G, wx);
    }
    groupsOverlap(a, b, skip) { return (this.doc.groups || []).some((g) => g !== skip && !(b < g.c0 || a > g.c1)); }
    stretchCursor(c) { return (c.rot || 0) % 2 ? 'ns-resize' : 'ew-resize'; }
    startStretch(c) {
      const d = V.defs[c.type], st = d.stretch, n = d.channels;
      const P0 = +c.props[st.key] || st.min, b = d.box(c);
      const terms = V.termsOf(c), keys = new Map(terms.map((t, k) => [V.key(t.x, t.y), k]));
      const rubber = [];
      for (const w of this.doc.wires) {
        const ends = [];
        for (const i of [0, w.pts.length - 1]) { const k = keys.get(V.key(...w.pts[i])); if (k !== undefined && !ends.some((e) => e.i === i)) ends.push({ i, k }); }
        if (ends.length) rubber.push({ w, ends, pts: V.clone(w.pts) });
      }
      this.drag = { type: 'stretch', c, st, n, P0, P: P0, off: b[2] - (n - 1) * P0, rubber, snap: this.snapshot() };
      this.cv.style.cursor = this.stretchCursor(c);
    }
    applyStretch(wx, wy) {
      const d = this.drag, c = d.c, st = d.st;
      const lx = V.toLocal(c, wx, wy)[0];
      let P = Math.round((lx - d.off) / (d.n - 1) / st.step) * st.step;
      P = Math.max(st.min, Math.min(st.max, P));
      if (P === d.P) return;
      d.P = P; c.props[st.key] = String(P);
      const terms = V.termsOf(c);
      for (const r of d.rubber) {
        let pts = V.clone(r.pts);
        for (const e of r.ends) pts = V.moveWireEnd(pts, e.i === 0 ? 0 : pts.length - 1, [terms[e.k].x, terms[e.k].y]);
        r.w.pts = pts;
      }
      this.topo = V.buildTopo(this.doc);
    }

    // ---------- ferramentas ----------
    setTool(t, type, preset) {
      if (this.mode !== 'edit' && t !== 'select') return;
      this.cancelWire();
      this.tripDraw = false;
      this.tool = t;
      this.placing = t === 'place' ? { type, rot: 0, mirror: false, props: preset || null } : null;
      this.cv.style.cursor = t === 'select' ? 'default' : 'crosshair';
      this.app.onTool();
    }

    cancelWire() { this.wireDraw = null; this.bus = null; }
    isWireTool() { return this.tool === 'wire' || this.tool === 'wire3v' || this.tool === 'wire3h'; }

    // Fio III (como no CADe SIMU): três condutores paralelos com passo de 20 (L1/L2/L3).
    // O caminho clicado é o do 1º condutor; os outros dois são deslocados sempre para o mesmo lado,
    // de modo que nas curvas os condutores ficam concêntricos e não se cruzam.
    busLines(path) {
      const S = V.BUS_PITCH, v = this.tool === 'wire3v';
      let P = path.filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
      P = P.filter((p, i, a) => {
        if (i === 0 || i === a.length - 1) return true;
        const q = a[i - 1], r = a[i + 1];
        return !((q[0] === p[0] && p[0] === r[0]) || (q[1] === p[1] && p[1] === r[1]));
      });
      if (P.length < 2) { const d = v ? [S, 0] : [0, S]; return [0, 1, 2].map((i) => [[P[0][0] + i * d[0], P[0][1] + i * d[1]]]); }
      const dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
      const perp = (d) => [d[1], -d[0]];
      const n0 = perp(dir(P[0], P[1])), ax = v ? 0 : 1;
      const sg = n0[ax] !== 0 ? Math.sign(n0[ax]) : Math.sign(n0[1 - ax]);
      return [0, 1, 2].map((i) => {
        const o = i * S * sg, vs = [];
        for (let k = 0; k < P.length - 1; k++) { const n = perp(dir(P[k], P[k + 1])); vs.push([n[0] * o, n[1] * o]); }
        return P.map((p, k) => {
          const a = k > 0 ? vs[k - 1] : [0, 0], b = k < vs.length ? vs[k] : [0, 0];
          if (k === 0) return [p[0] + b[0], p[1] + b[1]];
          if (k === P.length - 1) return [p[0] + a[0], p[1] + a[1]];
          return [p[0] + a[0] + b[0], p[1] + a[1] + b[1]];
        });
      });
    }
    busHFirst() {
      const P = this.bus.pts;
      if (P.length >= 2) { const p = P[P.length - 2], q = P[P.length - 1]; return p[1] !== q[1]; }
      return this.tool === 'wire3h';
    }
    busPreview(x, y) {
      const B = this.bus, last = B.pts[B.pts.length - 1];
      return this.busLines([...B.pts, ...this.routeTo(last, [x, y], this.busHFirst())]);
    }
    busClick(p) {
      const [x, y, t] = this.snapPoint(p.wx, p.wy);
      if (!this.bus) { this.bus = { pts: [[x, y]] }; return; }
      const B = this.bus, last = B.pts[B.pts.length - 1];
      if (last[0] === x && last[1] === y) { this.finishBus(); return; }
      B.pts.push(...this.routeTo(last, [x, y], this.busHFirst()));
      if (t || this.doc.wires.some((w) => V.onWire(x, y, w))) this.finishBus();
    }
    finishBus() {
      const B = this.bus;
      this.bus = null;
      if (!B || B.pts.length < 2) return;
      const lines = this.busLines(B.pts);
      this.edit(() => { for (const pts of lines) this.doc.wires.push({ id: V.uid('w'), pts }); });
    }

    routeTo(a, b, hfirst) {
      if (a[0] === b[0] || a[1] === b[1]) return [b];
      return hfirst ? [[b[0], a[1]], b] : [[a[0], b[1]], b];
    }
    wireHFirst(a, b) {
      const st = this.wireDraw;
      if (st && st.pts.length >= 2) {
        const p = st.pts[st.pts.length - 2], q = st.pts[st.pts.length - 1];
        return p[1] !== q[1]; // segmento anterior vertical → agora horizontal
      }
      return Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    }

    snapPoint(wx, wy) {
      const t = this.hitTerminal(wx, wy);
      if (t) return [t.x, t.y, t];
      return [V.snap(wx), V.snap(wy), null];
    }

    finishWire() {
      const st = this.wireDraw;
      this.wireDraw = null;
      if (!st) return;
      let pts = st.pts.filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
      // remove pontos colineares
      pts = pts.filter((p, i, a) => {
        if (i === 0 || i === a.length - 1) return true;
        const A = a[i - 1], B = a[i + 1];
        return !((A[0] === p[0] && p[0] === B[0]) || (A[1] === p[1] && p[1] === B[1]));
      });
      if (pts.length >= 2) this.edit(() => this.doc.wires.push(Object.assign({ id: V.uid('w'), pts }, this.tripDraw ? { trip: true } : {})));
      if (st.fromSelect) this.setTool('select');
    }

    // ---------- operações de seleção ----------
    selected() { return [...this.sel].map((id) => this.find(id)).filter(Boolean); }
    deleteSel() {
      if (this.mode === 'edit' && !this.sel.size && this.selGroup) {
        const id = this.selGroup;
        this.edit(() => { this.doc.groups = (this.doc.groups || []).filter((g) => g.id !== id); });
        this.selGroup = null; this.app.onSelection();
        return;
      }
      if (this.mode !== 'edit' || !this.sel.size) return;
      this.edit(() => {
        const s = this.sel;
        this.doc.comps = this.doc.comps.filter((o) => !s.has(o.id));
        this.doc.wires = this.doc.wires.filter((o) => !s.has(o.id));
        this.doc.shapes = this.doc.shapes.filter((o) => !s.has(o.id));
      });
      this.sel.clear();
      this.app.onSelection();
    }
    rotateSel(dir = 1) {
      if (this.placing) { this.placing.rot = (this.placing.rot + 4 + dir) % 4; return; }
      const comps = this.selected().filter((o) => this.kindOf(o) === 'comp' && o.type !== 'text' && !V.defs[o.type].noRotate);
      if (this.mode !== 'edit' || !comps.length) return;
      this.edit(() => comps.forEach((c) => (c.rot = ((c.rot || 0) + 4 + dir) % 4)));
      this.app.onSelection();
    }
    mirrorSel() {
      if (this.placing) { this.placing.mirror = !this.placing.mirror; return; }
      const comps = this.selected().filter((o) => this.kindOf(o) === 'comp' && o.type !== 'text' && !V.defs[o.type].noRotate);
      if (this.mode !== 'edit' || !comps.length) return;
      this.edit(() => comps.forEach((c) => (c.mirror = !c.mirror)));
      this.app.onSelection();
    }
    selectAll() {
      if (this.mode !== 'edit') return;
      this.sel = new Set([...this.doc.comps, ...this.doc.wires, ...this.doc.shapes].map((o) => o.id));
      this.app.onSelection();
    }
    copy() {
      if (!this.sel.size) return;
      const s = this.sel;
      this.clip = V.clone({
        comps: this.doc.comps.filter((o) => s.has(o.id)),
        wires: this.doc.wires.filter((o) => s.has(o.id)),
        shapes: this.doc.shapes.filter((o) => s.has(o.id)),
      });
      this.app.toast(`${this.sel.size} objeto(s) copiado(s)`);
    }
    cut() { this.copy(); this.deleteSel(); }
    paste() {
      if (!this.clip || this.mode !== 'edit') return;
      const off = 20, ids = [];
      this.edit(() => {
        for (const c of this.clip.comps) { const n = V.clone(c); n.id = V.uid('c'); n.x += off; n.y += off; this.doc.comps.push(n); ids.push(n.id); }
        for (const w of this.clip.wires) { const n = V.clone(w); n.id = V.uid('w'); n.pts = n.pts.map((p) => [p[0] + off, p[1] + off]); this.doc.wires.push(n); ids.push(n.id); }
        for (const s of this.clip.shapes) { const n = V.clone(s); n.id = V.uid('s'); n.x1 += off; n.x2 += off; n.y1 += off; n.y2 += off; this.doc.shapes.push(n); ids.push(n.id); }
      });
      // próxima colagem desloca de novo
      this.clip.comps.forEach((c) => { c.x += off; c.y += off; });
      this.clip.wires.forEach((w) => (w.pts = w.pts.map((p) => [p[0] + off, p[1] + off])));
      this.clip.shapes.forEach((s) => { s.x1 += off; s.x2 += off; s.y1 += off; s.y2 += off; });
      this.sel = new Set(ids);
      this.app.onSelection();
    }
    nudge(dx, dy) {
      if (this.mode !== 'edit' || !this.sel.size) return;
      this.edit(() => this.moveObjects(this.selected(), dx, dy));
    }
    moveObjects(objs, dx, dy) {
      for (const o of objs) {
        const k = this.kindOf(o);
        if (k === 'comp') { o.x += dx; o.y += dy; }
        else if (k === 'wire') o.pts = o.pts.map((p) => [p[0] + dx, p[1] + dy]);
        else { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; }
      }
    }

    // ---------- simulação ----------
    startSim() {
      if (this.mode === 'sim') { this.paused = false; this.app.onMode(); return; }
      this.cancelWire();
      this.setTool('select');
      this.mode = 'sim';
      this.paused = false;
      this.sel.clear();
      this.sim.start(this.simSource ? this.simSource() : this.doc);
      this.sim.log('Simulação iniciada');
      this.lastTick = performance.now();
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        const now = performance.now();
        const dt = Math.min(0.2, (now - this.lastTick) / 1000);
        this.lastTick = now;
        // um erro no passo da simulação pausa e avisa (antes congelava a simulação e as IHMs sem aviso)
        try {
          if (!this.paused) { this.sim.step(dt); if (this.sim.S.halt) this.app.onHalt(this.sim.S.halt); }
          this.app.onSimTick();
        } catch (err) {
          console.error(err);
          this.app.onHalt('Erro interno na simulação: ' + (err && err.message) + ' — recarregue a página (Ctrl+F5).');
        }
      }, 50);
      this.app.onSelection();
      this.app.onMode();
    }
    pauseSim() { if (this.mode === 'sim') { this.paused = !this.paused; this.app.onMode(); } }
    stepSim() {
      if (this.mode !== 'sim') this.startSim();
      this.paused = true;
      this.sim.step(0.1);
      this.app.onMode();
      this.app.onSimTick();
    }
    stopSim() {
      if (this.mode !== 'sim') return;
      clearInterval(this.timer);
      this.mode = 'edit';
      this.paused = false;
      this.pressed = null;
      this.app.onMode();
      this.app.onSelection();
    }

    // ---------- eventos ----------
    bind() {
      const cv = this.cv;
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = cv.getBoundingClientRect();
        if (e.ctrlKey || !e.shiftKey) this.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
        else { this.view.x += e.deltaY / this.view.z; }
      }, { passive: false });
      cv.addEventListener('pointerdown', (e) => this.onDown(e));
      cv.addEventListener('pointermove', (e) => this.onMove(e));
      cv.addEventListener('pointerup', (e) => this.onUp(e));
      cv.addEventListener('dblclick', (e) => this.onDbl(e));
      cv.addEventListener('pointerleave', () => { this.mouse.inside = false; });
      cv.addEventListener('pointerenter', () => { this.mouse.inside = true; });
    }

    pos(e) {
      const r = this.cv.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const [wx, wy] = this.toWorld(sx, sy);
      Object.assign(this.mouse, { x: sx, y: sy, wx, wy, inside: true });
      return { sx, sy, wx, wy };
    }

    onDown(e) {
      const p = this.pos(e);
      this.cv.setPointerCapture(e.pointerId);
      // pan: botão do meio, ou espaço + arrastar
      if (e.button === 1 || (e.button === 0 && this.spaceDown)) {
        this.drag = { type: 'pan', sx: p.sx, sy: p.sy, vx: this.view.x, vy: this.view.y };
        this.cv.style.cursor = 'grabbing';
        return;
      }
      if (this.mode === 'sim') {
        if (e.button !== 0 && e.button !== 2) return;
        const c = this.hitComp(p.wx, p.wy);
        if (c && this.sim.press(c, e.button, V.toLocal(c, p.wx, p.wy)[0])) { this.pressed = c; this.app.onSimTick(); }
        else if (e.button === 0) this.drag = { type: 'pan', sx: p.sx, sy: p.sy, vx: this.view.x, vy: this.view.y };
        return;
      }
      if (e.button === 2) {
        if (this.wireDraw) { this.wireDraw.pts.length > 1 ? this.wireDraw.pts.pop() : this.cancelWire(); return; }
        if (this.bus) { this.bus.pts.length > 1 ? this.bus.pts.pop() : (this.bus = null); return; }
        if (this.tool !== 'select') { this.setTool('select'); return; }
        const o = this.hitAny(p.wx, p.wy);
        if (o && !this.sel.has(o.id)) { this.sel = new Set([o.id]); this.app.onSelection(); }
        this.app.contextMenu(e.clientX, e.clientY, !!o);
        return;
      }
      if (e.button !== 0) return;

      if (this.tool === 'place') {
        const pl = this.placing;
        this.edit(() => {
          const c = this.addComp(pl.type, V.snap(p.wx), V.snap(p.wy), pl.rot, pl.mirror);
          if (pl.props) Object.assign(c.props, V.clone(pl.props));
          this.sel = new Set([c.id]);
        });
        this.app.onSelection();
        if (!e.shiftKey && !this.app.stickyPlace) this.setTool('select');
        return;
      }
      if (this.tool === 'select' && !this.wireDraw && !e.shiftKey && !e.ctrlKey) {
        const hc = this.hitHeader(p.wx, p.wy);
        if (hc) { this.drag = { type: 'grp', c0: hc, c1: hc, hit: V.groupAt(this.doc, hc) }; return; }
        if (this.selGroup) { this.selGroup = null; this.app.onSelection(); }
        const sc = this.hitStretch(p.wx, p.wy);
        if (sc) { this.sel = new Set([sc.id]); this.app.onSelection(); this.startStretch(sc); return; }
      }
      if (this.tool === 'select' && !this.wireDraw && this.hookDown && this.hookDown(p, e)) return;
      if (this.tool === 'wire3v' || this.tool === 'wire3h') { this.busClick(p); return; }
      if (this.tool === 'wire' || (this.tool === 'select' && !e.shiftKey && this.hitTerminal(p.wx, p.wy) && !this.wireDraw)) {
        const [x, y, t] = this.snapPoint(p.wx, p.wy);
        if (!this.wireDraw) {
          this.wireDraw = { pts: [[x, y]], fromSelect: this.tool === 'select' };
          if (this.tool === 'select') { this.tool = 'wire'; this.cv.style.cursor = 'crosshair'; }
          return;
        }
        const st = this.wireDraw, last = st.pts[st.pts.length - 1];
        if (last[0] === x && last[1] === y) { this.finishWire(); return; }
        st.pts.push(...this.routeTo(last, [x, y], this.wireHFirst(last, [x, y])));
        const onExisting = this.doc.wires.some((w) => V.onWire(x, y, w));
        if (t || onExisting) this.finishWire();
        return;
      }
      if (this.tool === 'text') {
        this.edit(() => {
          const c = this.addComp('text', V.snap(p.wx), V.snap(p.wy));
          this.sel = new Set([c.id]);
        });
        this.setTool('select');
        this.app.onSelection(true);
        return;
      }
      if (['line', 'rect', 'ellipse'].includes(this.tool)) {
        const x = V.snap(p.wx), y = V.snap(p.wy);
        this.drag = { type: 'shape', shape: { id: V.uid('s'), kind: this.tool, x1: x, y1: y, x2: x, y2: y, color: this.app.drawColor, fill: this.app.drawFill ? this.app.drawColor : null } };
        return;
      }
      // seleção
      const o = this.hitAny(p.wx, p.wy);
      if (o) {
        if (e.shiftKey || e.ctrlKey) {
          this.sel.has(o.id) ? this.sel.delete(o.id) : this.sel.add(o.id);
          this.app.onSelection();
          return;
        }
        if (!this.sel.has(o.id)) { this.sel = new Set([o.id]); this.app.onSelection(); }
        this.startMove(p);
      } else {
        if (!e.shiftKey) { this.sel.clear(); this.app.onSelection(); }
        this.drag = { type: 'band', x0: p.wx, y0: p.wy, x1: p.wx, y1: p.wy };
      }
    }

    startMove(p) {
      const objs = this.selected();
      const orig = new Map(objs.map((o) => [o.id, V.clone(o)]));
      // fios não selecionados presos a terminais dos componentes movidos acompanham (elástico)
      const termKeys = new Set();
      for (const o of objs) if (this.kindOf(o) === 'comp') for (const t of V.termsOf(o)) termKeys.add(V.key(t.x, t.y));
      const rubber = [];
      for (const w of this.doc.wires) {
        if (this.sel.has(w.id)) continue;
        const ends = [];
        if (termKeys.has(V.key(...w.pts[0]))) ends.push(0);
        if (termKeys.has(V.key(...w.pts[w.pts.length - 1]))) ends.push(w.pts.length - 1);
        if (ends.length) rubber.push({ w, ends, pts: V.clone(w.pts) });
      }
      this.drag = { type: 'move', x0: p.wx, y0: p.wy, objs, orig, rubber, dx: 0, dy: 0, snap: this.snapshot() };
    }

    applyMove(dx, dy) {
      const d = this.drag;
      for (const o of d.objs) {
        const s = d.orig.get(o.id), k = this.kindOf(o);
        if (k === 'comp') { o.x = s.x + dx; o.y = s.y + dy; }
        else if (k === 'wire') o.pts = s.pts.map((p) => [p[0] + dx, p[1] + dy]);
        else { o.x1 = s.x1 + dx; o.x2 = s.x2 + dx; o.y1 = s.y1 + dy; o.y2 = s.y2 + dy; }
      }
      for (const r of d.rubber) {
        let pts = V.clone(r.pts);
        if (r.ends.length === 2) pts = pts.map((p) => [p[0] + dx, p[1] + dy]);
        else { const old = pts[r.ends[0]]; pts = V.moveWireEnd(pts, r.ends[0], [old[0] + dx, old[1] + dy]); }
        r.w.pts = pts;
      }
    }

    onMove(e) {
      const p = this.pos(e);
      const d = this.drag;
      if (d && d.type === 'pan') {
        this.view.x = d.vx - (p.sx - d.sx) / this.view.z;
        this.view.y = d.vy - (p.sy - d.sy) / this.view.z;
      } else if (d && d.type === 'move') {
        const dx = V.snap(p.wx - d.x0), dy = V.snap(p.wy - d.y0);
        if (dx !== d.dx || dy !== d.dy) { d.dx = dx; d.dy = dy; this.applyMove(dx, dy); this.topo = V.buildTopo(this.doc); }
      } else if (d && d.type === 'band') { d.x1 = p.wx; d.y1 = p.wy; }
      else if (d && d.type === 'shape') { d.shape.x2 = V.snap(p.wx); d.shape.y2 = V.snap(p.wy); }
      else if (d && d.type === 'stretch') this.applyStretch(p.wx, p.wy);
      else if (d && d.type === 'grp') { const G = V.colGrid(this.doc); if (G) d.c1 = V.colAt(G, p.wx); }
      if (this.mode === 'edit' && !d && this.tool === 'select' && !this.wireDraw) {
        const sc = this.hitStretch(p.wx, p.wy);
        this.hoverStretch = sc;
        this.cv.style.cursor = sc ? this.stretchCursor(sc) : this.hitHeader(p.wx, p.wy) ? 'pointer' : 'default';
      } else if (!d || d.type !== 'stretch') this.hoverStretch = null;
      if (this.mode === 'sim' && !d) {
        const c = this.hitComp(p.wx, p.wy);
        this.cv.style.cursor = c && (V.defs[c.type].interact || V.defs[c.type].toggle) ? 'pointer' : 'default';
      }
      this.app.onStatus();
    }

    onUp(e) {
      const d = this.drag;
      this.drag = null;
      if (this.pressed) { this.sim.release(this.pressed); this.pressed = null; this.app.onSimTick(); }
      if (!d) return;
      if (d.type === 'pan') { this.cv.style.cursor = this.tool === 'select' ? 'default' : 'crosshair'; return; }
      if (d.type === 'grp') {
        const a = Math.min(d.c0, d.c1), b = Math.max(d.c0, d.c1);
        if (a === b && d.hit) { this.selGroup = d.hit.id; this.sel.clear(); this.app.onSelection(); return; }
        if (this.groupsOverlap(a, b)) { this.app.toast('Essas colunas já pertencem a outro grupo. Ajuste ou exclua o grupo existente.'); return; }
        const g = { id: V.uid('g'), c0: a, c1: b, t1: 'GRUPO', t2: '' };
        this.edit(() => { (this.doc.groups = this.doc.groups || []).push(g); });
        this.selGroup = g.id; this.sel.clear();
        this.app.onSelection(true);
        return;
      }
      if (d.type === 'stretch') {
        this.cv.style.cursor = 'default';
        if (d.P !== d.P0) { this.undoStack.push(d.snap); this.redoStack = []; this.changed(); }
        this.app.onSelection();
        return;
      }
      if (d.type === 'move') {
        if (d.dx || d.dy) { this.undoStack.push(d.snap); this.redoStack = []; this.changed(); this.app.onSelection(); }
      } else if (d.type === 'band') {
        const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        if (x1 - x0 > 2 || y1 - y0 > 2) {
          const inR = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
          for (const c of this.doc.comps) { const b = V.boxOf(c); if (inR(b[0], b[1]) && inR(b[2], b[3])) this.sel.add(c.id); }
          for (const w of this.doc.wires) if (w.pts.every((q) => inR(q[0], q[1]))) this.sel.add(w.id);
          for (const s of this.doc.shapes) if (inR(s.x1, s.y1) && inR(s.x2, s.y2)) this.sel.add(s.id);
          this.app.onSelection();
        }
      } else if (d.type === 'shape') {
        const s = d.shape;
        if (s.x1 !== s.x2 || s.y1 !== s.y2) { this.edit(() => this.doc.shapes.push(s)); this.sel = new Set([s.id]); this.app.onSelection(); }
      }
    }

    onDbl(e) {
      const p = this.pos(e);
      if (this.mode !== 'edit') return;
      if (this.wireDraw) { this.finishWire(); return; }
      if (this.bus) { this.finishBus(); return; }
      const hc = this.hitHeader(p.wx, p.wy), hg = hc && V.groupAt(this.doc, hc);
      if (hg) { this.selGroup = hg.id; this.sel.clear(); this.app.onSelection(true); return; }
      const c = this.hitComp(p.wx, p.wy);
      if (c) { this.sel = new Set([c.id]); this.app.onSelection(true); return; }
      const sk = V.stampHit(V.PAGES[this.doc.page.format], this.app.project, p.wx, p.wy, this.columns ? V.colGrid(this.doc) : null);
      if (sk) this.app.pageDialog(sk);
    }

    // ---------- renderização ----------
    render(target) {
      const ctx = target ? target.ctx : this.ctx;
      const z = target ? target.z : this.view.z;
      const dpr = target ? 1 : this.dpr;
      const vx = target ? target.x : this.view.x, vy = target ? target.y : this.view.y;
      const W = target ? target.w : this.W, H = target ? target.h : this.H;
      const S = !target && this.mode === 'sim' ? this.sim.S : null;
      const scale = z * dpr;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = target ? '#ffffff' : '#e9ecef';
      ctx.fillRect(0, 0, W * dpr, H * dpr);
      ctx.setTransform(scale, 0, 0, scale, -vx * scale, -vy * scale);

      const pg = V.PAGES[this.doc.page.format];
      if (!target) {
        // folha
        if (pg) { ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.15)'; ctx.shadowBlur = 12 * dpr; ctx.fillRect(0, 0, pg.w, pg.h); ctx.shadowBlur = 0; }
        else { ctx.fillStyle = '#ffffff'; ctx.fillRect(vx, vy, W / z, H / z); }
        if (this.showGrid && z > 0.35) this.drawGrid(ctx, z, vx, vy, W, H, pg);
      }
      if (pg) this.drawPage(ctx, pg, scale);
      // guias das colunas (só na tela, em edição)
      const CG = !target && pg && this.columns && this.showColGuides !== false && this.mode === 'edit' ? V.colGrid(this.doc) : null;
      if (CG) {
        const edges = new Set();
        for (const g of this.doc.groups || []) { edges.add(g.c0); edges.add(g.c1 + 1); }
        ctx.save(); ctx.lineWidth = 1 / z;
        for (let k = 1; k <= CG.n + 1; k++) {
          const x = V.colX(CG, k), strong = edges.has(k);
          ctx.strokeStyle = strong ? 'rgba(37,99,235,.35)' : 'rgba(100,116,139,.18)';
          ctx.setLineDash(strong ? [6 / z, 4 / z] : [2 / z, 6 / z]);
          ctx.beginPath(); ctx.moveTo(x, V.HDR.grp); ctx.lineTo(x, pg.h - CG.m - (V.stampModel(this.app && this.app.project) === 'ufs' ? V.STAMP_H : 0)); ctx.stroke();
        }
        ctx.restore();
      }

      // fundo importado de DXF (só na tela; não vai para impressão/exportação)
      if (!target && this.doc.underlay && V.drawUnderlay) V.drawUnderlay(ctx, this.doc.underlay, z);
      // formas
      for (const s of this.doc.shapes) this.drawShape(ctx, s, this.sel.has(s.id));
      if (this.drag && this.drag.type === 'shape') this.drawShape(ctx, this.drag.shape, true);

      // fios
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const w of this.doc.wires) {
        let col = '#1d4ed8', lw = 1.5;
        if (S && this.wireStyle) [col, lw] = this.wireStyle(w, S);
        else if (S) {
          const p = S.wirePot[w.id] || [];
          const short = p.some((a, i) => p.some((b, j) => j > i && V.validPair(a, b)));
          col = short ? '#ff00aa' : p.length ? V.potColor(p[0]) : '#a3acb9';
          lw = p.length ? 2.6 : 1.5;
        }
        if (w.trip) { col = S && S.tripOn && S.tripOn.has(w.id) ? '#dc2626' : S ? '#a3acb9' : '#b91c1c'; lw = 1.5; }
        if (this.sel.has(w.id)) { ctx.strokeStyle = 'rgba(245,158,11,.45)'; ctx.lineWidth = lw + 5; this.poly(ctx, w.pts); }
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        if (w.trip) ctx.setLineDash([8, 5]);
        this.poly(ctx, w.pts);
        if (w.trip) ctx.setLineDash([]);
        (this._wcol || (this._wcol = new Map())).set(w.id, [col, lw]);
      }
      // cruzamentos sem conexão: "ponte" no condutor horizontal
      for (const h of this.topo.hops || []) {
        const [col, lw] = this._wcol.get(h.w) || ['#1d4ed8', 1.5];
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x - 4.5, h.y - lw / 2 - 0.6, 9, lw + 1.2);
        const [vc, vl] = this._wcol.get(h.v) || ['#1d4ed8', 1.5];
        ctx.strokeStyle = vc; ctx.lineWidth = vl;
        ctx.beginPath(); ctx.moveTo(h.x, h.y - 3); ctx.lineTo(h.x, h.y + 3); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(h.x, h.y, 4, Math.PI, 2 * Math.PI); ctx.stroke();
      }
      // junções
      ctx.fillStyle = S ? '#111' : '#1d4ed8';
      for (const k of this.topo.dots) { const [x, y] = k.split(',').map(Number); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }

      // componentes
      for (const c of this.doc.comps) {
        const sel = this.sel.has(c.id);
        if (sel) {
          const b = V.boxOf(c);
          ctx.fillStyle = 'rgba(245,158,11,.12)'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1 / z;
          ctx.setLineDash([4 / z, 3 / z]); ctx.fillRect(b[0] - 3, b[1] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6); ctx.strokeRect(b[0] - 3, b[1] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6); ctx.setLineDash([]);
        }
        V.drawComp(ctx, c, scale, { S });
      }
      // terminais livres
      if (!target && this.mode === 'edit' && !this.doc.legend) {
        ctx.lineWidth = 1 / z;
        for (const t of this.topo.terms) {
          if ((t.opt && !t.cmd) || this.topo.connected.has(V.key(t.x, t.y))) continue; // o borne de comando (trip) do disjuntor também mostra o ponto
          ctx.strokeStyle = '#dc2626'; ctx.beginPath(); ctx.arc(t.x, t.y, 2.2, 0, Math.PI * 2); ctx.stroke();
        }
      }
      if (target) return;

      // terminal sob o cursor
      if (this.mode === 'edit' && this.mouse.inside && this.tool === 'select' && !this.hoverStretch) {
        const t = this.hitTerminal(this.mouse.wx, this.mouse.wy);
        if (t) { ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2 / z; ctx.beginPath(); ctx.arc(t.x, t.y, 5, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (this.mode === 'edit' && this.mouse.inside && this.isWireTool()) this.drawWireCursor(ctx, z, vx, vy, W, H);
      // alça de esticar (cartões do CLP)
      const sd = this.drag && this.drag.type === 'stretch' ? this.drag : null, sc = sd ? sd.c : this.mode === 'edit' && this.hoverStretch;
      if (sc && this.doc.comps.includes(sc)) {
        const b = V.defs[sc.type].box(sc), a = V.xf(sc, b[2], b[1]), e2 = V.xf(sc, b[2], b[3]);
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 3 / z; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke();
        const m = V.xf(sc, b[2], (b[1] + b[3]) / 2);
        ctx.fillStyle = '#2563eb'; ctx.fillRect(m[0] - 3 / z, m[1] - 8 / z, 6 / z, 16 / z);
        if (sd) {
          ctx.font = `${12 / z}px sans-serif`; const txt = `passo ${sd.P}`;
          const tw = ctx.measureText(txt).width;
          ctx.fillStyle = '#1e3a8a'; ctx.fillRect(m[0] + 8 / z, m[1] - 22 / z, tw + 10 / z, 16 / z);
          ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(txt, m[0] + 13 / z, m[1] - 14 / z);
        }
      }
      // Fio III em desenho
      if (this.bus) {
        const [x, y] = this.snapPoint(this.mouse.wx, this.mouse.wy);
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.5; ctx.setLineDash([5 / z, 4 / z]);
        for (const pts of this.busPreview(x, y)) this.poly(ctx, pts);
        ctx.setLineDash([]);
      }
      // fio em desenho
      if (this.wireDraw) {
        const st = this.wireDraw, last = st.pts[st.pts.length - 1];
        const [x, y] = this.snapPoint(this.mouse.wx, this.mouse.wy);
        const pts = [...st.pts, ...this.routeTo(last, [x, y], this.wireHFirst(last, [x, y]))];
        ctx.strokeStyle = this.tripDraw ? '#b91c1c' : '#2563eb'; ctx.lineWidth = 1.5; ctx.setLineDash([5 / z, 4 / z]); this.poly(ctx, pts); ctx.setLineDash([]);
        ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.arc(st.pts[0][0], st.pts[0][1], 3, 0, Math.PI * 2); ctx.fill();
      }
      // fantasma do componente a inserir
      if (this.placing && this.mouse.inside) {
        ctx.globalAlpha = 0.55;
        V.drawComp(ctx, { id: '_', type: this.placing.type, x: V.snap(this.mouse.wx), y: V.snap(this.mouse.wy), rot: this.placing.rot, mirror: this.placing.mirror, props: Object.assign({}, V.defs[this.placing.type].props, { name: this.nextName(V.defs[this.placing.type]) }, this.placing.props || {}) }, scale, { color: '#2563eb' });
        ctx.globalAlpha = 1;
      }
      // retângulo de seleção
      if (this.drag && this.drag.type === 'band') {
        const d = this.drag;
        ctx.fillStyle = 'rgba(37,99,235,.08)'; ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1 / z;
        ctx.fillRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0); ctx.strokeRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
      }
    }

    // Indicador do ponto de conexão no modo fio: marcador, guias e sugestão de alinhamento
    drawWireCursor(ctx, z, vx, vy, W, H) {
      const [x, y, t] = this.snapPoint(this.mouse.wx, this.mouse.wy);
      const pts = this.tool === 'wire' ? [[x, y]] : this.bus ? this.busPreview(x, y).map((l) => l[l.length - 1]) : this.busLines([[x, y]]).map((l) => l[0]);
      const x0 = vx, x1 = vx + W / z, y0 = vy, y1 = vy + H / z;
      ctx.strokeStyle = 'rgba(37,99,235,.28)'; ctx.lineWidth = 1 / z; ctx.setLineDash([3 / z, 4 / z]);
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.setLineDash([]);
      // sugestão: terminal livre alinhado (mesma linha ou coluna) mais próximo
      if (!t) {
        let bh = null, bv = null;
        for (const q of this.topo.terms) {
          if (this.topo.connected.has(V.key(q.x, q.y))) continue;
          const dh = Math.abs(q.x - x), dv = Math.abs(q.y - y);
          if (q.y === y && dh > 0 && dh <= 400 && (!bh || dh < bh.d)) bh = { q, d: dh };
          if (q.x === x && dv > 0 && dv <= 400 && (!bv || dv < bv.d)) bv = { q, d: dv };
        }
        ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 1.2 / z; ctx.setLineDash([2 / z, 3 / z]);
        for (const b of [bh, bv]) if (b) {
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(b.q.x, b.q.y); ctx.stroke();
          ctx.beginPath(); ctx.arc(b.q.x, b.q.y, 4, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      // marcadores: verde = terminal, laranja = sobre fio existente (emenda), azul = ponto livre da grade
      for (const [px, py] of pts) {
        const term = this.topo.terms.some((q) => q.x === px && q.y === py);
        const onW = !term && this.doc.wires.some((w) => V.onWire(px, py, w));
        if (term) {
          ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2 / z; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (onW) {
          ctx.fillStyle = '#ea580c'; ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
        } else {
          ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.5 / z;
          ctx.beginPath(); ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py); ctx.moveTo(px, py - 5); ctx.lineTo(px, py + 5); ctx.stroke();
          ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    poly(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }

    drawGrid(ctx, z, vx, vy, W, H, pg) {
      const step = z < 0.7 ? 50 : 10;
      let x0 = Math.floor(vx / step) * step, y0 = Math.floor(vy / step) * step;
      let x1 = vx + W / z, y1 = vy + H / z;
      if (pg) { x0 = Math.max(x0, 0); y0 = Math.max(y0, 0); x1 = Math.min(x1, pg.w); y1 = Math.min(y1, pg.h); }
      ctx.fillStyle = '#c9ced6';
      const r = 0.9 / z;
      for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
        const major = x % 50 === 0 && y % 50 === 0;
        ctx.fillRect(x - r, y - r, major ? 2.2 * r : 1.6 * r, major ? 2.2 * r : 1.6 * r);
      }
    }

    drawPage(ctx, pg, scale) {
      const m = 20, p = this.doc.page;
      const grid = this.columns ? V.colGrid(this.doc) : null;
      // moldura: com régua de colunas, acompanha a largura da régua (o carimbo também)
      const fx0 = grid ? grid.x0 : m, fx1 = grid ? grid.x1 : pg.w - m;
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.2; ctx.strokeRect(fx0, m, fx1 - fx0, pg.h - 2 * m);
      ctx.lineWidth = 0.6; ctx.strokeRect(fx0 - 10, m - 10, fx1 - fx0 + 20, pg.h - 2 * m + 20);
      const txt = (s, x, y, size, opt = {}) => {
        // opt.field: campo preenchido do carimbo/régua (no DXF vai para a camada CARIMBO, verde como no padrão do projeto)
        ctx.save(); ctx.fillStyle = opt.color || '#334155'; ctx.font = `${opt.bold ? '600 ' : ''}${size}px ${FONT}`; ctx.textAlign = opt.align || 'center'; ctx.textBaseline = 'middle';
        ctx.dxfField = !!opt.field; ctx.fillText(s, x, y); ctx.dxfField = false; ctx.restore();
      };
      if (grid) this.drawHeader(ctx, grid, txt);
      const cw = (pg.w - 2 * m) / pg.cols, rh = (pg.h - 2 * m) / pg.rows;
      if (!grid) for (let i = 0; i < pg.cols; i++) {
        const x = m + i * cw;
        if (i) { ctx.beginPath(); ctx.moveTo(x, m - 10); ctx.lineTo(x, m); ctx.moveTo(x, pg.h - m); ctx.lineTo(x, pg.h - m + 10); ctx.stroke(); }
        txt(String(i + 1), x + cw / 2, m - 5, 7); txt(String(i + 1), x + cw / 2, pg.h - m + 5, 7);
      }
      if (!grid) for (let j = 0; j < pg.rows; j++) {
        const y = m + j * rh, L = String.fromCharCode(65 + j);
        if (j) { ctx.beginPath(); ctx.moveTo(m - 10, y); ctx.lineTo(m, y); ctx.moveTo(pg.w - m, y); ctx.lineTo(pg.w - m + 10, y); ctx.stroke(); }
        txt(L, m - 5, y + rh / 2, 7); txt(L, pg.w - m + 5, y + rh / 2, 7);
      }
      // carimbo
      const project = this.app && this.app.project;
      if (V.stampModel(project) === 'ufs') { this.drawStampUfs(ctx, pg, project, txt, grid); return; }
      const bw = 420, bh = 80, bx = fx1 - bw, by = pg.h - m - bh;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by, bw, bh);
      ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bh);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(bx, by + 40); ctx.lineTo(bx + bw, by + 40);
      ctx.moveTo(bx + 90, by); ctx.lineTo(bx + 90, by + bh);
      ctx.moveTo(bx + 250, by + 40); ctx.lineTo(bx + 250, by + bh);
      ctx.moveTo(bx + 340, by + 40); ctx.lineTo(bx + 340, by + bh);
      ctx.stroke();
      // logo
      ctx.save(); ctx.translate(bx + 18, by + 10); ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(2, 13); ctx.lineTo(9, 13); ctx.lineTo(6, 22); ctx.lineTo(17, 8); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill(); ctx.restore();
      txt('VOLTIX', bx + 58, by + 21, 11, { bold: true, color: '#0f172a' });
      txt('Título', bx + 96, by + 8, 6, { align: 'left', color: '#64748b' });
      txt(p.title || '', bx + 96, by + 24, 14, { align: 'left', bold: true, color: '#0f172a', field: true });
      txt('Projeto / Empresa', bx + 4, by + 48, 6, { align: 'left', color: '#64748b' });
      txt(p.project || '', bx + 4, by + 64, 9, { align: 'left', color: '#0f172a', field: true });
      txt('Desenhado por', bx + 96, by + 48, 6, { align: 'left', color: '#64748b' });
      txt(p.author || '', bx + 96, by + 64, 9, { align: 'left', color: '#0f172a', field: true });
      txt('Data', bx + 256, by + 48, 6, { align: 'left', color: '#64748b' });
      txt(p.date || '', bx + 256, by + 64, 9, { align: 'left', color: '#0f172a', field: true });
      txt('Folha', bx + 346, by + 48, 6, { align: 'left', color: '#64748b' });
      txt(p.sheet || '', bx + 346, by + 64, 9, { align: 'left', color: '#0f172a', field: true });
    }

    // Carimbo no padrão do projeto (FORMATO A3_CORPO): notas + documentos de referência | logo | título e subtítulos | nº cliente, rev., escala, folha
    drawStampUfs(ctx, pg, project, txt, grid) {
      const st = V.stampOf(project), p = this.doc.page, L = V.stampLayout(pg, grid), C = L.cells;
      const ink = '#0f172a', lab = '#475569';
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(L.x0, L.y0, L.x1 - L.x0, L.y1 - L.y0);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(L.x0, L.y0); ctx.lineTo(L.x1, L.y0); ctx.stroke();
      ctx.lineWidth = 1; ctx.beginPath();
      for (const x of [L.xa, L.xb, L.xc, L.xd]) { ctx.moveTo(x, L.y0); ctx.lineTo(x, L.y1); }
      ctx.moveTo(L.xc, L.ym); ctx.lineTo(L.x1, L.ym);
      ctx.stroke();
      // texto que encolhe para caber na largura da célula
      const fit = (s, x, y, w, size, opt = {}) => {
        s = String(s || '');
        ctx.font = `${opt.bold ? '600 ' : ''}${size}px ${FONT}`;
        const tw = ctx.measureText(s).width;
        txt(s, x, y, tw > w ? Math.max(5, size * w / tw) : size, opt);
      };
      // notas e documentos de referência
      for (const key of ['notes', 'refs']) {
        const r = C[key], T = V.STAMP_TXT[key];
        txt(key === 'notes' ? 'NOTAS:' : 'DOCUMENTOS DE REFERÊNCIA:', r[0] + 6, r[1] + 8, 6.5, { align: 'left', bold: true, color: ink });
        const F = V.stampFit(pg, key, key === 'notes' ? p.notes : p.refs, grid);
        F.lines.slice(0, F.max).forEach((ln, i) => txt(ln + (F.over && i === F.max - 1 ? ' …' : ''), r[0] + 6, r[1] + T.top + T.lh * i, T.size, { align: 'left', color: ink }));
      }
      // logo (ou espaço reservado)
      const r = C.logo, pad = 8, bw = r[2] - r[0] - 2 * pad, bh = r[3] - r[1] - 2 * pad, im = V.logoImg(st.logo);
      if (im) {
        const k = Math.min(bw / im.naturalWidth, bh / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        ctx.drawImage(im, (r[0] + r[2] - w) / 2, (r[1] + r[3] - h) / 2, w, h);
      } else if (!st.logo) {
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.8; ctx.setLineDash([5, 4]);
        const w = Math.min(bw, 220), h = bh - 10; ctx.strokeRect((r[0] + r[2] - w) / 2, (r[1] + r[3] - h) / 2, w, h); ctx.restore();
        txt('LOGO', (r[0] + r[2]) / 2, (r[1] + r[3]) / 2 - 5, 12, { bold: true, color: '#94a3b8' });
        if (!this.exportMode) txt('Folha e carimbo → Enviar logo', (r[0] + r[2]) / 2, (r[1] + r[3]) / 2 + 11, 6.5, { color: '#94a3b8' });
      }
      // título e subtítulos
      const t = C.title, tx = t[0] + 7, tw = t[2] - t[0] - 12;
      fit(st.title, tx, t[1] + 22, tw, 13, { align: 'left', bold: true, color: ink, field: true });
      fit(p.title, tx, t[1] + 50, tw, 11.5, { align: 'left', color: ink, field: true });
      fit(p.sub2, tx, t[1] + 77, tw, 11.5, { align: 'left', color: ink, field: true });
      // nº cliente / rev. / escala / folha
      const cell = (c, label, value, size) => {
        txt(label, c[0] + 5, c[1] + 8, 6, { align: 'left', color: lab });
        fit(value, (c[0] + c[2]) / 2, (c[1] + c[3]) / 2 + 5, c[2] - c[0] - 8, size, { bold: true, color: ink, field: true });
      };
      cell(C.client, 'Nº Cliente / No. Client', st.client, 12);
      cell(C.rev, 'Rev.', st.rev, 12);
      cell(C.scale, 'Escala / Scale', p.scale || st.scale, 12);
      cell(C.fl, 'Fl.:', V.sheetNo(project, this.doc), 11);
      // tabela de revisões (acima do carimbo, à direita): a mais recente embaixo
      const revs = (st.revs || []).filter((r) => r && (r.rev || r.desc));
      if (revs.length) {
        const rh = 12, xr1 = L.x1, xr0 = Math.max(L.x0, L.xc - 120), cols = [xr0, xr0 + 34, xr0 + 92, xr1 - 60, xr1];
        const n = Math.min(revs.length, 6), y1 = L.y0, y0 = y1 - rh * (n + 1);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(xr0, y0, xr1 - xr0, y1 - y0);
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.8; ctx.beginPath();
        for (let k = 0; k <= n + 1; k++) { ctx.moveTo(xr0, y0 + k * rh); ctx.lineTo(xr1, y0 + k * rh); }
        for (const x of cols) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
        ctx.stroke();
        const head = ['Rev.', 'Data', 'Descrição da revisão', 'Por'];
        head.forEach((h, k) => txt(h, cols[k] + 4, y0 + rh - 3.5, 6.5, { align: 'left', bold: true, color: lab }));
        revs.slice(-n).forEach((r, i) => {
          const y = y0 + rh * (i + 2) - 3.5;
          [r.rev, r.date, r.desc, r.by].forEach((v, k) => fit(v, cols[k] + 4, y, cols[k + 1] - cols[k] - 7, 7, { align: 'left', color: ink }));
        });
      }
      ctx.restore();
    }

    // Cabeçalho da folha: régua de colunas numeradas + faixa de grupos (dois títulos), como no padrão do projeto
    drawHeader(ctx, G, txt) {
      const H = V.HDR, groups = this.doc.groups || [], X = (k) => V.colX(G, k);
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(G.x0, H.top, G.x1 - G.x0, H.grp - H.top);
      const dr = this.drag && this.drag.type === 'grp' ? this.drag : null;
      if (dr) { const a = Math.min(dr.c0, dr.c1), b = Math.max(dr.c0, dr.c1); ctx.fillStyle = 'rgba(37,99,235,.15)'; ctx.fillRect(X(a), H.top, X(b + 1) - X(a), H.grp - H.top); }
      for (const g of groups) if (g.id === this.selGroup) { ctx.fillStyle = 'rgba(245,158,11,.18)'; ctx.fillRect(X(g.c0), H.num, X(g.c1 + 1) - X(g.c0), H.grp - H.num); }
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8;
      ctx.strokeRect(G.x0, H.top, G.x1 - G.x0, H.grp - H.top);
      ctx.beginPath(); ctx.moveTo(G.x0, H.num); ctx.lineTo(G.x1, H.num);
      for (let k = 2; k <= G.n; k++) {
        const x = X(k), inside = groups.some((g) => k > g.c0 && k <= g.c1);
        ctx.moveTo(x, H.top); ctx.lineTo(x, inside ? H.num : H.grp);
      }
      ctx.stroke();
      for (let k = 1; k <= G.n; k++) txt(String(k), X(k) + G.cw / 2, (H.top + H.num) / 2, 10, { bold: true });
      for (const g of groups) {
        const cx = (X(g.c0) + X(g.c1 + 1)) / 2, w = X(g.c1 + 1) - X(g.c0) - 6;
        ctx.save(); ctx.beginPath(); ctx.rect(X(g.c0) + 2, H.num, w + 2, H.grp - H.num); ctx.clip();
        txt(g.t1 || '', cx, H.num + 13, 9.5, { bold: true, color: '#0f172a', field: true });
        txt(g.t2 || '', cx, H.num + 29, 8.5, { color: '#334155', field: true });
        ctx.restore();
      }
      ctx.restore();
    }

    drawShape(ctx, s, sel) {
      ctx.save();
      ctx.lineWidth = s.width || 1.5;
      ctx.strokeStyle = sel ? '#f59e0b' : s.color || '#1b1f24';
      const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1);
      ctx.beginPath();
      if (s.kind === 'line') { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
      else if (s.kind === 'rect') ctx.rect(x, y, w, h);
      else ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      if (s.fill && s.kind !== 'line') { ctx.globalAlpha = 0.25; ctx.fillStyle = s.fill; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.stroke();
      ctx.restore();
    }

    // Renderiza o documento em uma imagem (PNG / impressão)
    // opt.page: só a folha (sem margem extra); opt.plot: estilo de plotagem Kubik.ctb (preto + espessuras do CTB)
    renderImage(pxPerUnit = 2, opt = {}) {
      const pg = V.PAGES[this.doc.page.format];
      const b = opt.page && pg ? [0, 0, pg.w, pg.h] : this.contentBox(), m = opt.page && pg ? 0 : 10;
      const w = Math.ceil((b[2] - b[0] + 2 * m) * pxPerUnit), h = Math.ceil((b[3] - b[1] + 2 * m) * pxPerUnit);
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const sel = this.sel, sg = this.selGroup; this.sel = new Set(); this.selGroup = null; this.exportMode = !!opt.page;
      const ctx = opt.plot && V.plotCtx ? V.plotCtx(cv.getContext('2d'), V.mmPerUnit(this.doc.page.format)) : cv.getContext('2d');
      this.render({ ctx, z: pxPerUnit, x: b[0] - m, y: b[1] - m, w, h });
      this.sel = sel; this.selGroup = sg; this.exportMode = false;
      return cv;
    }
  }
  V.Editor = Editor;
})();
