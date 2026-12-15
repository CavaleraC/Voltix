/* Voltix — sobreposição de textos: mede os textos e traços que cada símbolo desenha (nome, dados técnicos,
 * bornes) e aponta textos que encostam em outros textos, em símbolos ou em fios. */
(function () {
  const V = window.Voltix;
  let mctx = null;
  const cache = new Map();

  // geometria desenhada de um componente, em coordenadas do mundo
  V.compGeom = (c) => {
    const key = c.type + '|' + c.x + '|' + c.y + '|' + (c.rot || 0) + '|' + (c.mirror ? 1 : 0) + '|' + JSON.stringify(c.props);
    if (cache.has(key)) return cache.get(key);
    if (!mctx) { mctx = document.createElement('canvas').getContext('2d'); mctx.vxDirect = true; }
    const ctx = mctx, texts = [], segs = [];
    let path = [], cur = null;
    const P = (x, y) => { const p = ctx.getTransform().transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };
    const o = { fillText: ctx.fillText, moveTo: ctx.moveTo, lineTo: ctx.lineTo, beginPath: ctx.beginPath, stroke: ctx.stroke, strokeRect: ctx.strokeRect, closePath: ctx.closePath, arc: ctx.arc };
    ctx.fillText = function (str, x, y) {
      // altura = maiúscula da fonte do desenho; largura = ROMANS × fator de largura
      const px = +((/([\d.]+)px/.exec(this.font) || [])[1] || 9), h = px * 0.7, w = V.romansWidth(String(str), h) * (this.vxWf || 1);
      const a = this.textAlign, b = this.textBaseline;
      const x0 = a === 'center' ? x - w / 2 : a === 'right' || a === 'end' ? x - w : x;
      const y0 = b === 'middle' ? y - h / 2 : b === 'top' ? y : y - h;
      if (String(str).trim()) texts.push({ str: String(str), box: [x0, y0, x0 + w, y0 + h] });
    };
    ctx.beginPath = function () { path = []; cur = null; };
    ctx.moveTo = function (x, y) { cur = P(x, y); path.push([cur]); };
    ctx.lineTo = function (x, y) { const p = P(x, y); if (path.length) path[path.length - 1].push(p); cur = p; };
    ctx.closePath = function () { const s = path[path.length - 1]; if (s && s.length > 1) s.push(s[0]); };
    ctx.arc = function (x, y, r) { const a = P(x - r, y - r), b = P(x + r, y + r); path.push([[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]]); };
    ctx.stroke = function () { for (const s of path) for (let i = 0; i < s.length - 1; i++) segs.push([s[i][0], s[i][1], s[i + 1][0], s[i + 1][1]]); };
    ctx.strokeRect = function (x, y, w, h) { const q = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)]; for (let i = 0; i < 4; i++) segs.push([...q[i], ...q[(i + 1) % 4]]); };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    try { V.drawComp(ctx, c, 1, { lw: 1 }); } catch (e) { /* símbolo sem desenho */ }
    Object.assign(ctx, o);
    const r = { texts, segs };
    if (cache.size > 4000) cache.clear();
    cache.set(key, r);
    return r;
  };

  const hitBox = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const shrink = (b, m) => [b[0] + m, b[1] + m, b[2] - m, b[3] - m];
  // segmento cruza (ou entra) na caixa?
  const segBox = (s, b) => {
    const [x1, y1, x2, y2] = s;
    if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) return false;
    if (x1 === x2 || y1 === y2) return true; // ortogonal: a caixa envolvente já basta
    // diagonal: amostra
    for (let t = 0; t <= 1; t += 0.05) { const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) return true; }
    return false;
  };

  // textos sobrepostos numa folha: [{ a: comp, str, with: descrição }]
  V.textOverlaps = (doc) => {
    const comps = doc.comps.filter((c) => V.defs[c.type]);
    const G = comps.map((c) => ({ c, g: V.compGeom(c) }));
    const out = [], seen = new Set();
    const add = (c, str, w, ids) => { const k = c.id + str + w; if (!seen.has(k)) { seen.add(k); out.push({ c, str, with: w, ids }); } };
    const label = (c) => c.props.name || (c.type === 'text' ? '“' + String(c.props.text || '').slice(0, 20) + '”' : V.defs[c.type].name);
    for (let i = 0; i < G.length; i++) {
      const A = G[i];
      for (const t of A.g.texts) {
        const tb = shrink(t.box, 1);
        // texto × texto
        for (let j = 0; j < G.length; j++) {
          const B = G[j];
          for (const u of B.g.texts) {
            if (i === j && u === t) continue;
            if (j < i || (i === j && B.g.texts.indexOf(u) < A.g.texts.indexOf(t))) continue;
            if (hitBox(tb, shrink(u.box, 1))) add(A.c, t.str, `texto "${u.str}" de ${label(B.c)}`, [A.c.id, B.c.id]);
          }
          // texto × traço de outro símbolo (os traços do próprio símbolo só contam se o texto for de dentro dele)
          if (i === j && A.c.type === 'text') continue;
          for (const s of B.g.segs) if (segBox(s, shrink(tb, 0.5))) { add(A.c, t.str, i === j ? 'o próprio desenho' : `símbolo ${label(B.c)}`, [A.c.id, B.c.id]); break; }
        }
        // texto × fio
        for (const w of doc.wires) {
          let hit = false;
          for (let k = 0; k < w.pts.length - 1 && !hit; k++) hit = segBox([...w.pts[k], ...w.pts[k + 1]], shrink(tb, 0.5));
          if (hit) { add(A.c, t.str, 'um fio', [A.c.id, w.id]); }
        }
      }
    }
    return out;
  };

  // "Verificar sobreposições" e "Verificar projeto" passam a contar também os textos encavalados
  const A = V.App, base = A.findOverlaps;
  A.findOverlaps = function (doc) {
    const r = base.call(this, doc), t = V.textOverlaps(doc);
    for (const o of t) for (const id of o.ids) r.hit.add(id);
    r.nt = t.length; r.n += t.length; r.texts = t;
    return r;
  };
})();
