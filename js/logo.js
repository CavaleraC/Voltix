/* Voltix — logo do carimbo em contornos: o DXF não guarda imagens (só o caminho de um arquivo externo), então a logo
 * vira regiões de cor chapada, gravadas como hachuras sólidas dentro do próprio desenho. */
(function () {
  const V = window.Voltix;
  const MAX_SIDE = 1600, MAX_COLORS = 10, MAX_PTS = 40000, NEAR = 40;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // cores dominantes: caixas de 16 níveis, da mais usada para a menos usada, sem repetir tons próximos
  function paletteOf(d, n) {
    const bins = new Map(); let total = 0;
    for (let i = 0; i < n; i++) {
      if (d[4 * i + 3] < 200) continue;
      const r = d[4 * i], g = d[4 * i + 1], b = d[4 * i + 2], k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      let e = bins.get(k); if (!e) bins.set(k, (e = [0, 0, 0, 0]));
      e[0] += r; e[1] += g; e[2] += b; e[3]++; total++;
    }
    const out = [];
    for (const e of [...bins.values()].sort((a, b) => b[3] - a[3])) {
      if (e[3] < total * 0.002 || out.length >= MAX_COLORS) break;
      const c = [e[0] / e[3], e[1] / e[3], e[2] / e[3]];
      if (!out.some((o) => dist(o, c) < NEAR)) out.push(c);
    }
    return out.map((c) => c.map(Math.round));
  }

  // rótulo de cada pixel (0 = fundo). Pixels de borda (mistura de duas cores) recebem o rótulo do vizinho seguro mais próximo
  function labelsOf(d, n, w, h, pal) {
    const white = pal.map((c) => Math.min(...c) > 240), lab = new Int16Array(n).fill(-1);
    let q = [];
    for (let i = 0; i < n; i++) {
      if (d[4 * i + 3] < 128) { lab[i] = 0; q.push(i); continue; }
      const c = [d[4 * i], d[4 * i + 1], d[4 * i + 2]];
      let best = -1, bd = NEAR;
      for (let k = 0; k < pal.length; k++) { const e = dist(pal[k], c); if (e < bd) { bd = e; best = k; } }
      if (best >= 0) { lab[i] = white[best] ? 0 : best + 1; q.push(i); }
    }
    // faixas muito finas (< 3 px) nas bordas são a mistura de duas cores que caiu perto de uma terceira: viram "indefinido"
    // (só para cores que são mesmo mistura de outras duas; letras miúdas de uma cor própria ficam)
    const all = [...pal, [255, 255, 255]];
    const mixed = pal.map((c, k) => all.some((a, i) => i !== k && all.some((b, j) => {
      if (j <= i || j === k) return false;
      const D = b.map((v, m) => v - a[m]), L2 = D[0] ** 2 + D[1] ** 2 + D[2] ** 2, t = L2 ? D.reduce((s, v, m) => s + v * (c[m] - a[m]), 0) / L2 : 0;
      return t > 0.15 && t < 0.85 && dist(c, a.map((v, m) => v + t * D[m])) < 60;
    })));
    const seen = new Uint8Array(n);
    for (let s = 0; s < n; s++) {
      if (seen[s] || lab[s] <= 0 || !mixed[lab[s] - 1]) continue;
      const k = lab[s], comp = [s]; let per = 0; seen[s] = 1;
      for (let u = 0; u < comp.length; u++) {
        const i = comp[u], x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w < n ? i + w : -1]) {
          if (j < 0 || lab[j] !== k) per++; else if (!seen[j]) { seen[j] = 1; comp.push(j); }
        }
      }
      if ((2 * comp.length) / per < 3) for (const i of comp) lab[i] = -1;
    }
    q = q.filter((i) => lab[i] >= 0);
    // o fundo transparente não avança sobre pixels opacos: só as cores (e o branco do fundo, em imagem sem transparência)
    q = q.filter((i) => d[4 * i + 3] >= 128);
    while (q.length) {
      const nx = [];
      for (const i of q) {
        const x = i % w, y = (i / w) | 0;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && lab[j] < 0) { lab[j] = lab[i]; nx.push(j); }
      }
      q = nx;
    }
    for (let i = 0; i < n; i++) if (lab[i] < 0) lab[i] = 0;
    return lab;
  }

  // contornos fechados da região k, pelas arestas dos pixels (região sempre à direita do sentido de percurso)
  function loopsOf(lab, w, h, k) {
    const W = w + 1, at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === k;
    const out = new Map(); // vértice → vértices seguintes
    const add = (a, b) => { const l = out.get(a); if (l) l.push(b); else out.set(a, [b]); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (lab[y * w + x] !== k) continue;
      const p = y * W + x;
      if (!at(x, y - 1)) add(p, p + 1);
      if (!at(x + 1, y)) add(p + 1, p + W + 1);
      if (!at(x, y + 1)) add(p + W + 1, p + W);
      if (!at(x - 1, y)) add(p + W, p);
    }
    const loops = [];
    for (const s of out.keys()) {
      while (out.has(s)) {
        const L = []; let a = s, dir = 0;
        do {
          const l = out.get(a);
          // dois pixels que só se tocam pelo canto: vira à direita, para não cruzar o contorno
          const turn = { 1: W, [W]: -1, [-1]: -W, [-W]: 1 }[dir];
          const m = l.length > 1 ? Math.max(0, l.indexOf(a + turn)) : 0, b = l.splice(m, 1)[0];
          if (!l.length) out.delete(a);
          if (b - a !== dir) L.push([a % W, (a / W) | 0]);
          dir = b - a; a = b;
        } while (a !== s);
        loops.push(L);
      }
    }
    return loops;
  }

  // Douglas-Peucker num contorno fechado
  function simplify(P, tol) {
    const n = P.length; if (n < 5) return P;
    let far = 0, fd = -1;
    for (let i = 1; i < n; i++) { const e = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (e > fd) { fd = e; far = i; } }
    const Q = [...P, P[0]], keep = new Uint8Array(n + 1); keep[0] = keep[far] = keep[n] = 1;
    const st = [[0, far], [far, n]];
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = Q[a], dx = Q[b][0] - ax, dy = Q[b][1] - ay, L2 = dx * dx + dy * dy;
      let m = -1, md = tol;
      for (let i = a + 1; i < b; i++) {
        const px = Q[i][0] - ax, py = Q[i][1] - ay, t = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0, e = Math.hypot(px - t * dx, py - t * dy);
        if (e > md) { md = e; m = i; }
      }
      if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); }
    }
    return P.filter((_, i) => keep[i]);
  }
  // lados quase horizontais ou verticais ficam exatamente retos
  function square(P) {
    P = P.map((p) => p.slice());
    for (const [u, v] of [[0, 1], [1, 0]]) {
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        if (Math.abs(a[v] - b[v]) <= 2.5 && Math.abs(a[u] - b[u]) >= 16) a[v] = b[v] = (a[v] + b[v]) / 2;
      }
    }
    return P;
  }
  const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };

  // src → { regions: [{ rgb, loops }] }, com pontos de 0 a 1 (x para a direita, y para cima); null se a imagem não serve
  const cache = new Map();
  V.logoVector = (src) => {
    if (cache.has(src)) return cache.get(src);
    const im = V.logoImg(src);
    if (!im) return null;
    let res = null;
    try {
      // logos pequenas são ampliadas: a suavização da borda dá a posição do contorno com mais precisão que o pixel
      for (const side of [MAX_SIDE, 800, 400]) {
        const k = side / Math.max(im.naturalWidth, im.naturalHeight), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h);
        const d = c.getImageData(0, 0, w, h).data, pal = paletteOf(d, w * h), lab = labelsOf(d, w * h, w, h, pal);
        const regions = []; let pts = 0;
        pal.forEach((rgb, i) => {
          const loops = loopsOf(lab, w, h, i + 1).filter((P) => area(P) >= 6).map((P) => square(simplify(P, 1.1))).filter((P) => P.length > 2);
          if (!loops.length) return;
          pts += loops.reduce((s, P) => s + P.length, 0);
          regions.push({ rgb, loops: loops.map((P) => P.map(([x, y]) => [x / w, 1 - y / h])) });
        });
        if (pts <= MAX_PTS) { if (regions.length) res = { regions, pts }; break; }
      }
    } catch (e) { console.warn('Logo não convertida para o DXF:', e); }
    cache.set(src, res);
    return res;
  };
})();
