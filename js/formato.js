/* Voltix — formato das folhas: moldura, régua de colunas, carimbo do corpo e capa.
 * Tudo em mm de papel (origem no canto inferior esquerdo, y para cima), com as medidas dos blocos FORMATO A3_CORPO e
 * FORMATO_A3_CAPA do padrão do projeto. A mesma lista de itens alimenta a tela, o DXF (blocos com atributos) e o PDF.
 * Item de linha: { t:'poly', pts, closed, w, layer } (w = largura da polilinha; 0 = pena da camada)
 * Item de texto: { t:'text', s, p, h, wf, ha, va, layer, tag } (tag = campo preenchido → atributo do bloco)
 * Item de imagem: { t:'image', a, b, src } */
(function () {
  const V = window.Voltix;

  // ---------- papel ↔ folha ----------
  // A3: a régua de 15 colunas (80 a 1580) ocupa 24,3 a 410 mm, e y = 80 (fim da faixa de grupos) fica em 266,45 mm
  const K3 = 385.7 / 1500;
  Object.assign(V.PAGES.A3L, { x: 80 - 24.3 / K3, y: 80 - (297 - 266.45) / K3, w: 420 / K3, h: 297 / K3, k: K3, hdr: { top: 80 - 20.55 / K3, num: 80 - 14.94 / K3, grp: 80 }, stamp: 80 + (266.45 - 36.63) / K3 });
  Object.assign(V.PAGES.A4L, { x: 0, y: 0, k: 297 / 1170 });
  Object.assign(V.PAGES.A4P, { x: 0, y: 0, k: 210 / 820 });
  V.hdrOf = (pg) => (pg && pg.hdr) || V.HDR;
  V.pageRect = (pg) => [pg.x || 0, pg.y || 0, (pg.x || 0) + pg.w, (pg.y || 0) + pg.h];
  const geom = (pg, G) => {
    const k = pg.k, mx = (x) => (x - pg.x) * k, my = (y) => (pg.y + pg.h - y) * k;
    const a3 = pg === V.PAGES.A3L;
    const x0 = a3 ? 24.3 : mx(G ? G.x0 : 20), x1 = a3 ? 410 : mx(G ? G.x1 : pg.w - 20), H = V.hdrOf(pg);
    const yb = a3 ? 10 : my(pg.h - 20), yt = my(H.top), ys = yb + 26.23; // ys = eixo da linha superior do carimbo
    return { k, mx, my, wx: (x) => x / k + pg.x, wy: (y) => pg.y + pg.h - y / k, W: pg.w * k, Hh: pg.h * k, x0, x1, yb, yt, ys, yn: my(H.num), yg: my(H.grp) };
  };
  V.pageGeom = geom;
  // limite inferior da área de desenho (unidades da folha)
  V.drawBottom = (pg, project, G) => { const g = geom(pg, G); return V.stampModel(project) === 'ufs' ? g.wy(g.ys + 0.4) : g.wy(g.yb); };

  // ---------- textos ----------
  const width = (s, h, wf) => V.romansWidth(V.dxfText ? V.dxfText(s) : s, h) * (wf || 1);
  // encolhe o campo para caber: primeiro o fator de largura (até 0,6), depois a altura
  const fitTo = (s, h, wf, max) => {
    let w = width(s, h, wf);
    if (!max || w <= max) return [h, wf];
    const n = Math.max(0.6, (wf * max) / w);
    w = width(s, h, n);
    return w <= max ? [h, n] : [(h * max) / w, n];
  };
  V.wrapRomans = (text, h, max) => {
    const out = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      let line = '';
      for (const wd of para.split(/\s+/)) {
        if (!wd) continue;
        const t = line ? line + ' ' + wd : wd;
        if (line && width(t, h, 1) > max) { out.push(line); line = wd; } else line = t;
      }
      out.push(line);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  };
  class List {
    constructor(L) { this.it = []; this.L = L; }
    line(pts, w = 0, closed = false) { this.it.push({ t: 'poly', pts, w, closed, layer: this.L }); }
    rect(x0, y0, x1, y1, w = 0) { this.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], w, true); }
    h(x0, x1, y, w) { this.line([[x0, y], [x1, y]], w); }
    v(x, y0, y1, w) { this.line([[x, y0], [x, y1]], w); }
    // o: { h, wf, ha (0 esq., 1 centro, 2 dir.), va (0 base, 2 meio, 3 topo), layer, tag, max }
    text(s, x, y, o = {}) {
      s = String(s === undefined || s === null ? '' : s).trim();
      if (!s && !o.tag) return;
      const [h, wf] = fitTo(s, o.h || 2, o.wf || 1, o.max);
      this.it.push({ t: 'text', s, p: [x, y], h, wf, ha: o.ha || 0, va: o.va || 0, rot: 0, layer: o.layer || 'TEXTO', tag: o.tag || null, hint: o.hint });
    }
    field(tag, s, x, y, o) { this.text(s, x, y, Object.assign({ layer: 'TEXTO_REF', tag }, o)); }
    logo(src, r, pad) {
      const im = V.logoImg(src);
      if (!src) { this.it.push({ t: 'logo', r: [r[0] + pad, r[1] + pad, r[2] - pad, r[3] - pad] }); return; }
      if (!im) return;
      const bw = r[2] - r[0] - 2 * pad, bh = r[3] - r[1] - 2 * pad, k = Math.min(bw / im.naturalWidth, bh / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
      this.it.push({ t: 'image', a: [cx - w / 2, cy - h / 2], b: [cx + w / 2, cy + h / 2], src });
    }
  }

  // ---------- carimbo do corpo ----------
  const STAMP_TX = { notes: { y0: 30.1, n: 5 }, refs: { y0: 15.4, n: 2 } }, TX = { h: 1.5, lh: 2.45 };
  const corpoX = (g) => { const q = (x) => g.x0 + ((x - 24.3) / 385.7) * (g.x1 - g.x0); return { xa: q(168.03), xb: q(262.5), xc: q(337.25), xd: q(392.79) }; };
  V.stampCells = (pg, G) => {
    const g = geom(pg, G), X = corpoX(g), b = g.yb, s = g.ys, m = b + 13.1, n = b + 9.2;
    return {
      notes: [g.x0, n, X.xa, s], refs: [g.x0, b, X.xa, n], logo: [X.xa, b, X.xb, s], title: [X.xb, b, X.xc, s],
      client: [X.xc, m, X.xd, s], rev: [X.xd, m, g.x1, s], scale: [X.xc, b, X.xd, m], fl: [X.xd, b, g.x1, m],
    };
  };
  V.stampFit = (pg, key, text, G) => {
    const r = V.stampCells(pg, G)[key], lines = V.wrapRomans(text, TX.h, r[2] - r[0] - 5), max = STAMP_TX[key].n;
    return { lines, max, over: lines.length > max };
  };
  V.corpoItems = (project, doc, pg, G) => {
    const st = V.stampOf(project), p = doc.page || {}, g = geom(pg, G), X = corpoX(g), L = new List('FORMATO'), b = g.yb - 10, narrow = g.x1 - g.x0 < 300;
    const Y = (y) => y + b, lab = narrow ? 1.2 : 1.5;
    if (pg === V.PAGES.A3L) L.rect(0, 0, g.W, g.Hh);
    // moldura e divisões
    L.v(g.x0 + 0.35, Y(9.3), g.yt + 0.3, 0.7); L.v(g.x1 + 0.35, Y(9.3), g.yt + 0.3, 0.7);
    L.h(g.x0, g.x1 + 0.7, Y(9.65), 0.7); L.h(g.x0, g.x1 + 0.7, g.yt, 0.6); L.h(g.x0, g.x1 + 0.7, Y(36.23), 0.8);
    L.v(X.xa, Y(10), Y(35.83)); L.v(X.xb, Y(10), Y(35.83)); L.v(X.xc, Y(10), Y(35.83));
    L.h(X.xc, g.x1 + 0.5, Y(23.1), 0.8); L.v(X.xd, Y(10), Y(35.83), 0.5);
    // rótulos
    const tl = { h: lab, va: 3 };
    L.text('NOTAS:', g.x0 + 2.52, Y(34.2), tl); L.text('DOCUMENTOS DE REFERÊNCIA:', g.x0 + 2.52, Y(18.9), tl);
    L.text('No. Cliente / No. Client', X.xc + 1.77, Y(34.22), tl); L.text('Escala  /  Scale', X.xc + 1.77, Y(21.5), tl);
    const cx = (X.xd + g.x1) / 2;
    L.text('Rev.', cx, Y(33.57), { h: lab, ha: 1, va: 2 }); L.text('Fl.:', cx, Y(20.75), { h: lab, ha: 1, va: 2 });
    // campos
    for (const [key, txt] of [['notes', p.notes], ['refs', p.refs]]) {
      const F = V.stampFit(pg, key, txt, G), T = STAMP_TX[key];
      for (let i = 0; i < T.n; i++) L.field((key === 'notes' ? 'NOTA' : 'DOC_REF') + (i + 1), (F.lines[i] || '') + (F.over && i === T.n - 1 ? ' ...' : ''), g.x0 + 2.52, Y(T.y0 - TX.lh * i), { h: TX.h, va: 3 });
    }
    const tw = X.xc - X.xb - 5;
    L.field('TITULO', st.title, X.xb + 3.05, Y(29.19), { h: 3.5, wf: 0.8, va: 2, max: tw });
    L.field('SUBTITULO1', p.title, X.xb + 3.05, Y(22.81), { h: 3.5, wf: 0.8, va: 2, max: tw });
    L.field('SUBTITULO2', p.sub2, X.xb + 3.05, Y(16.05), { h: 3.5, wf: 0.8, va: 2, max: tw });
    const cw = X.xd - X.xc - 3.4, rw = g.x1 - X.xd - 1.5;
    L.field('NUMERO_CLIENTE', st.client, X.xc + 1.62, Y(28.22), { h: 3.3, va: 2, max: cw });
    L.field('REV', V.revNow(st), cx, Y(28.22), { h: 3.5, ha: 1, va: 2, max: rw });
    L.field('ESCALA', p.scale || st.scale, X.xc + 1.62, Y(15.03), { h: 3.5, wf: 0.9, va: 2, max: cw });
    L.field('FOLHA', V.sheetNo(project, doc), cx, Y(15.03), { h: 3.5, wf: 0.8, ha: 1, va: 2, max: rw });
    L.logo(st.logo, [X.xa, Y(10), X.xb, Y(35.83)], 2.5);
    return L.it;
  };

  // régua de colunas + faixa de grupos (no DXF fica no espaço do modelo, como no projeto)
  V.headerItems = (doc, pg, G) => {
    const g = geom(pg, G), L = new List('FORMULARIO'), X = (k) => g.mx(V.colX(G, k)), groups = doc.groups || [], cw = G.cw * g.k, s = Math.min(1, cw / 20);
    L.h(g.x0, g.x1, g.yt); L.h(g.x0, g.x1, g.yn); L.h(g.x0, g.x1, g.yg);
    for (let k = 2; k <= G.n; k++) { const a = groups.find((q) => q.c1 + 1 === k || q.c0 === k); L.v(X(k), a ? g.yg : g.yn, g.yt); }
    for (let k = 1; k <= G.n; k++) L.text(String(k), X(k) + cw / 2, (g.yt + g.yn) / 2, { h: 2.43 * s, ha: 1, va: 2 });
    const hh = g.yn - g.yg;
    for (const q of groups) {
      const a = X(q.c0), b = X(q.c1 + 1), c = (a + b) / 2, two = q.t1 && q.t2, o = { h: 2.34, ha: 1, va: 2, max: b - a - 1.6 };
      L.text(q.t1, c, g.yg + hh * (two ? 0.672 : 0.5), o); L.text(q.t2, c, g.yg + hh * (two ? 0.328 : 0.5), o);
    }
    return L.it;
  };

  // ---------- revisões ----------
  V.ISSUE = [['EP', 'Estudo ou Preliminar / Study or Preliminary'], ['IN', 'Informação / Information'], ['CO', 'Comentários / Comments'], ['AP', 'Aprovação / Approval'], ['OR', 'Orçamento / Cotação / Bids'], ['PD', 'Detalhamento / Detailing'], ['RG', 'Registro / Record'], ['PC', 'Compra / Purchase'],
    ['LC', 'Construção / Construction'], ['CP', 'Como comprado / As purchased'], ['CF', 'Como fabricado / As fabricated'], ['CC', 'Como Construido / As built'], ['CD', 'Cancelado / Canceled'], ['CT', 'Certificado / Certified'], ['FA', 'Fabricação / Fabrication']];
  V.revDate = (d = new Date()) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
  const iniOf = (nm) => String(nm || '').trim().split(/\s+/).filter((w) => w.length > 2).map((w) => w[0]).join('').toUpperCase().slice(0, 4);
  // a primeira linha é sempre a emissão inicial; campos antigos (by) viram "Des."
  V.revRows = (st) => {
    const r = ((st && st.revs) || []).filter((q) => q && (q.rev || q.desc)).map((q) => ({ rev: q.rev || '', date: q.date || '', des: q.des || q.by || '', ver: q.ver || '', aprov: q.aprov || '', desc: q.desc || '', em: q.em || 'AP' }));
    if (!r.length) r.push({ rev: String((st && st.rev) || '0'), date: (st && st.revDate) || V.revDate(), des: '', ver: '', aprov: iniOf(st && st.resp), desc: '', em: 'AP' });
    r[0].desc = 'EMISSÃO INICIAL';
    return r;
  };
  V.revNow = (st) => { const r = ((st && st.revs) || []).filter((q) => q && q.rev); return r.length ? r[r.length - 1].rev : (st && st.rev) || '0'; };
  V.nextRev = (st) => {
    const r = V.revRows(st), l = r[r.length - 1], v = String(l.rev);
    const rev = /^\d+$/.test(v) ? String(+v + 1) : /^[A-Za-z]$/.test(v) ? String.fromCharCode(v.charCodeAt(0) + 1) : v + '1';
    return { rev, date: V.revDate(), des: l.des, ver: l.ver, aprov: l.aprov, desc: '', em: l.em };
  };

  // ---------- capa ----------
  const REV_H = 6, REV_Y = 156.43, REV_MAX = 11;
  const revTop = (st) => REV_Y + REV_H * Math.max(2, Math.min(REV_MAX, V.revRows(st).length + 1));
  V.capaCells = (project) => {
    const t = revTop(V.stampOf(project));
    return { notes: [289, t, 410, 232.5], revs: [289, 144.43, 410, t], crea: [289, 133.18, 359.83, 144.43], owner: [289, 93.8, 410, 118.29], logo: [289, 66.85, 410, 93.8], contract: [289, 55.2, 349.5, 66.85], resp: [349.5, 55.2, 410, 66.85], title: [289, 26, 410, 55.2], client: [289, 10, 375.75, 26], rev: [375.75, 10, 388.75, 26], scale: [388.75, 10, 410, 26] };
  };
  V.capaFit = (project, text) => {
    const top = revTop(V.stampOf(project)), lines = V.wrapRomans(text, 2, 118), max = Math.max(1, Math.floor((225.5 - top - 2) / 3.4) + 1);
    return { lines, max, over: lines.length > max };
  };
  V.capaItems = (project, doc) => {
    const st = V.stampOf(project), p = doc.page || {}, L = new List('56_FORMATO');
    L.rect(0, 0, 420, 297); L.rect(25, 10, 410, 287, 0.5);
    // zonas, centragem e dobras
    for (const [c, x] of [['A', 380], ['B', 315], ['C', 245], ['D', 175], ['E', 105], ['F', 47.5]]) for (const y of [5, 292]) L.text(c, x, y, { h: 2.5, ha: 1, va: 2 });
    for (const x of [350, 280, 210, 140, 70]) { L.v(x, 5, 10); L.v(x, 287, 292); }
    for (const x of [235, 130]) { L.v(x, 0, 10); L.v(x, 287, 297); }
    L.v(336, 5, 10);
    [262.3, 207.9, 148.5, 89.1, 34.7].forEach((y, i) => { for (const x of [20, 415]) L.text(String(5 - i), x, y, { h: 2.5, ha: 1, va: 2 }); });
    for (const y of [59.4, 118.8, 178.2, 237.6]) { L.h(15, 25, y); L.h(410, 415, y); }
    for (const y of [42, 84]) L.h(410, 415, y);
    L.h(0, 15, 148.5);
    // códigos de emissão
    L.h(289, 410, 280.7, 0.4); L.h(289, 410, 232.5, 0.4);
    for (let y = 274.5; y > 233; y -= 6) L.h(289, 410, y);
    L.text('Códigos de Emissão / Issuance symbols', 289.3, 284.8, { h: 2, va: 3 });
    V.ISSUE.forEach(([c, t], i) => {
      const y = i < 8 ? 278.7 - 6 * i : 272.7 - 6 * (i - 8), x = i < 8 ? 289.2 : 350.2, o = { h: 2, va: 3, layer: 'TEXTO_REF' };
      L.text(c, x, y, o); L.text(t, x + (i < 8 ? 5.5 : 5.4), y, Object.assign({ max: i === 0 ? 110 : i < 8 ? 54 : 54 }, o));
    });
    L.text('Notas  /  Notes', 289, 230.5, { h: 2, va: 3 });
    const N = V.capaFit(project, p.notes);
    N.lines.slice(0, N.max).forEach((s, i) => L.field('NOTA' + (i + 1), s + (N.over && i === N.max - 1 ? ' ...' : ''), 289.3, 225.5 - 3.4 * i, { h: 2, va: 3 }));
    // histórico de revisões: a mais recente em cima, com uma linha livre
    const all = V.revRows(st), rows = all.length > REV_MAX - 1 ? [all[0], ...all.slice(-(REV_MAX - 2))] : all, top = revTop(st);
    for (let y = REV_Y; y <= top + 0.01; y += REV_H) L.h(289, 410, y);
    for (const x of [298, 315, 324.5, 334, 349, 394]) L.v(x, 144.43, top, 0.3);
    const CX = [293.5, 306.5, 319.75, 329.25, 341.5, 371.5, 401.99], CW = [8, 16, 8.6, 8.6, 14, 44, 15];
    ['Rev.', 'Data', 'Des.', 'Ver.', 'Aprov.', 'Descrição', 'Emissão'].forEach((s, i) => L.text(s, CX[i], 152.93, { h: 2, ha: 1, va: 2 }));
    ['Rev.', 'Date', 'Dwn.', 'Ver.', 'Approv.', 'Description', 'Issued'].forEach((s, i) => L.text(s, CX[i], 147.93, { h: 2, ha: 1, va: 2 }));
    rows.forEach((r, j) => [r.rev, r.date, r.des, r.ver, r.aprov, r.desc, r.em].forEach((s, i) => L.field(`R${j + 1}_${['REV', 'DATA', 'DES', 'VER', 'APROV', 'DESCRICAO', 'EMISSAO'][i]}`, String(s).toUpperCase(), CX[i], REV_Y + 3 + REV_H * j, { h: 2, wf: 0.9, ha: 1, va: 2, layer: '56_FORMATO', max: CW[i] })));
    // quadros
    for (const y of [144.43, 133.18, 118.29, 93.8, 66.85, 55.2, 26]) L.h(289, 410, y, 0.8);
    L.v(359.83, 133.18, 144.43, 0.3); L.v(349.5, 55.2, 66.85, 0.5); L.v(375.75, 10, 26, 0.5); L.v(388.75, 10, 26, 0.5);
    const c8 = { h: 2, wf: 0.8, va: 3 };
    L.text('CREA (Estado/Número) / P. E. Reg. (State/Number)', 290.85, 141.99, Object.assign({ max: 68 }, c8)); L.text('Assinatura', 361.84, 141.99, { h: 2, va: 3 });
    ['Este desenho não pode ser usado, copiado ou cedido fora dos termos', 'contratuais / This drawing may only be used in strict accordance with', 'the contractual clauses'].forEach((s, i) => L.text(s, 288.9, 130.04 - 3.2 * i, { h: 2, va: 3 }));
    L.text('Identificação do empreendimento / Project identification', 349.5, 114.85, { h: 2, ha: 1, va: 2 });
    L.text('N° Contrato / Contract Number', 288.97, 64.42, c8); L.text('Responsável Técnico / Engineer in Charge', 351.15, 64.42, c8);
    L.text('Título do desenho / Drawing title', 289, 53, c8); L.text('Número Cliente / Client Number', 289, 24, c8);
    L.text('Rev.Cli', 377, 24, c8); L.text('Escala / Scale', 390, 24, c8);
    L.field('CREA', st.crea, 293.07, 135.18, { h: 2.5, wf: 0.9, max: 64 });
    L.field('EMPREENDIMENTO', st.owner, 349.5, 107.76, { h: 3.5, wf: 0.9, ha: 1, va: 2, max: 116 });
    L.field('LOCAL', st.place, 349.5, 100.26, { h: 3.5, wf: 0.9, ha: 1, va: 2, max: 116 });
    L.field('CONTRATO', st.contract || '-', 290.5, 57.2, { h: 2.5, wf: 0.9, max: 57 });
    L.field('RESP_TECNICO', st.resp, 352.96, 57.2, { h: 2.5, wf: 0.9, max: 55 });
    L.field('TITULO', st.title, 290.5, 43.5, { h: 3.5, wf: 0.9, max: 117 });
    L.field('SUBTITULO1', p.title, 290.5, 36.5, { h: 3.5, wf: 0.9, max: 117 });
    L.field('SUBTITULO2', p.sub2, 290.5, 29.5, { h: 3.5, wf: 0.9, max: 117 });
    L.field('NUMERO_CLIENTE', st.client, 290.5, 14.5, { h: 3.5, wf: 0.9, max: 83 });
    L.field('REV', V.revNow(st), 382.25, 16.25, { h: 3.5, wf: 0.8, ha: 1, va: 2, max: 11 });
    L.field('ESCALA', p.scale || st.scale, 399.55, 16.25, { h: 3.5, wf: 0.8, ha: 1, va: 2, max: 19 });
    L.logo(st.logo, [289, 66.85, 410, 93.8], 2.5);
    return L.it;
  };

  V.stampHit = (pg, project, wx, wy, G, doc) => {
    if (!pg) return null;
    const cover = doc && doc.cover;
    if (!cover && V.stampModel(project) !== 'ufs') return null;
    const g = geom(pg, G), x = g.mx(wx), y = g.my(wy), C = cover ? V.capaCells(project) : V.stampCells(pg, G);
    for (const [k, r] of Object.entries(C)) if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return k;
    return null;
  };

  // ---------- desenho dos itens na tela (ou na imagem de impressão) ----------
  // cad: cores das camadas (fundo escuro); senão, tinta escura sobre papel branco
  V.cadColors = (() => { try { return localStorage.getItem('voltix.cadColors') === '1'; } catch (e) { return false; } })();
  V.ACI = { 1: '#ff3b30', 2: '#ffff00', 3: '#00ff00', 4: '#00ffff', 5: '#4d5dff', 6: '#ff00ff', 7: '#ffffff', 8: '#808080' };
  V.drawItems = (ctx, items, g, o = {}) => {
    const { cad, hints } = o, k = g.k, X = (p) => [g.wx(p[0]), g.wy(p[1])];
    const colOf = (it) => (cad ? V.ACI[(V.DXF_LAYERS[it.layer] || [7])[0]] : it.t === 'text' ? (it.tag ? '#0f172a' : '#334155') : '#334155');
    ctx.save();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.setLineDash([]);
    for (const it of items) {
      if (it.t === 'poly') {
        ctx.strokeStyle = colOf(it); ctx.lineWidth = Math.max(it.w || 0, o.plot ? 0.35 : 0.2) / k;
        ctx.beginPath(); it.pts.forEach((p, i) => { const q = X(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); if (it.closed) ctx.closePath(); ctx.stroke();
      } else if (it.t === 'text') {
        if (!it.s) continue;
        const q = X(it.p), px = it.h / k / 0.7;
        ctx.save(); ctx.translate(q[0], q[1] + (it.va === 2 ? it.h / k / 2 : it.va === 3 ? it.h / k : 0)); ctx.scale(it.wf || 1, 1);
        ctx.font = `${px}px ${V.CADFONT}`; ctx.fillStyle = colOf(it); ctx.textAlign = ['left', 'center', 'right'][it.ha]; ctx.textBaseline = 'alphabetic';
        ctx.fillText(it.s, 0, 0); ctx.restore();
      } else if (it.t === 'image') {
        const im = V.logoImg(it.src), a = X(it.a), b = X(it.b);
        if (im) ctx.drawImage(im, a[0], b[1], b[0] - a[0], a[1] - b[1]);
      } else if (it.t === 'logo' && hints) {
        const a = X([it.r[0], it.r[1]]), b = X([it.r[2], it.r[3]]);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.8; ctx.setLineDash([5, 4]); ctx.strokeRect(a[0], b[1], b[0] - a[0], a[1] - b[1]); ctx.setLineDash([]);
        ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `10px ${V.CADFONT}`;
        ctx.fillText('LOGO: clique duas vezes para enviar', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
    }
    ctx.restore();
  };
  // itens do formato da folha: { paper: bloco do layout, model: régua e grupos }
  V.formatItems = (project, doc, columns) => {
    const pg = V.PAGES[doc.page && doc.page.format];
    if (!pg) return null;
    if (doc.cover) return { cover: true, g: geom(V.PAGES.A3L, null), paper: V.capaItems(project, doc), model: [] };
    const G = columns ? V.colGrid(doc) : null;
    return { G, g: geom(pg, G), paper: V.stampModel(project) === 'ufs' ? V.corpoItems(project, doc, pg, G) : null, model: G ? V.headerItems(doc, pg, G) : [] };
  };

  // ---------- folhas de projetos antigos ----------
  // A moldura A3 do padrão é menor que a antiga: sobe (ou põe para a direita) o desenho que ficaria sob o carimbo ou
  // fora da moldura. Devolve os nomes das folhas em que não há espaço para isso.
  V.fitProject = (project) => {
    const out = [];
    if (V.stampModel(project) !== 'ufs') return out;
    for (const s of project.sheets || []) {
      const pg = V.PAGES[s.page && s.page.format];
      if (pg !== V.PAGES.A3L || s.cover) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const add = (a, b) => { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
      for (const c of s.comps) { if (!V.defs[c.type]) continue; const b = V.boxOf(c); add(b[0], b[1]); add(b[2], b[3]); }
      for (const w of s.wires) for (const p of w.pts) add(p[0], p[1]);
      for (const q of s.shapes || []) { add(q.x1, q.y1); add(q.x2, q.y2); }
      if (x1 < x0) continue;
      const bot = V.drawBottom(pg, project, null), G = V.colGrid(s), top = G ? 84 : 20;
      const dy = y1 > bot - 4 ? -Math.max(0, Math.min(Math.ceil((y1 - bot + 4) / 10) * 10, Math.floor((y0 - top) / 10) * 10)) : 0;
      const dx = x0 < 84 && x1 < 1576 ? Math.min(Math.ceil((84 - x0) / 10) * 10, Math.floor((1576 - x1) / 10) * 10) : 0;
      if (dx || dy) {
        for (const c of s.comps) { c.x += dx; c.y += dy; }
        for (const w of s.wires) for (const p of w.pts) { p[0] += dx; p[1] += dy; }
        for (const q of s.shapes || []) { q.x1 += dx; q.x2 += dx; q.y1 += dy; q.y2 += dy; }
      }
      if (y1 + dy > bot) out.push(V.sheetTag(s));
    }
    return out;
  };

  // ---------- capa como folha do projeto ----------
  V.coverOf = (project) => ((project && project.sheets) || []).find((s) => s.cover) || null;
  V.newCover = (project) => {
    const s0 = (project.sheets || [])[0] || {}, st = project.stamp || {};
    return { id: V.uid('sh'), name: 'FL.01', cover: true, comps: [], wires: [], shapes: [], page: { format: 'A3L', cols: 0, title: (st.coverTitle || ''), sub2: '', project: (s0.page && s0.page.project) || '', author: '', date: new Date().toLocaleDateString('pt-BR'), sheet: 'FL.01' } };
  };
  // põe a capa na frente; com renumber, FL.NN vira FL.NN+1 nos nomes, textos, notas e descrições do projeto
  V.addCover = (project, renumber = true) => {
    if (V.coverOf(project)) return null;
    // só renumera quando o número 01 já está em uso (recriar uma capa excluída não abre um buraco na numeração)
    if (renumber && [...project.sheets, ...(project.plcs || [])].some((x) => /^FL\.0*1(?!\d)/.test(x.name || ''))) V.shiftSheets(project, 1);
    const c = V.newCover(project);
    const used = new Set(project.sheets.map((s) => V.sheetTag(s)));
    if (used.has(c.name)) c.name = c.page.sheet = 'CAPA';
    project.sheets.unshift(c);
    return c;
  };
  V.shiftSheets = (project, d) => {
    const tags = new Set([...project.sheets, ...(project.plcs || [])].map((s) => (String(s.name).match(/^FL\.(\d+)/) || [])[0]).filter(Boolean));
    const re = /\bFL\.(\d{2,3})(?!\d)/g;
    const fix = (s) => s.replace(re, (m, n) => (tags.has(m) ? 'FL.' + String(+n + d).padStart(n.length, '0') : m));
    const walk = (o) => { for (const k of Object.keys(o)) { const v = o[k]; if (k === 'id' || k === 'logo' || k === 'underlay') continue; if (typeof v === 'string') o[k] = fix(v); else if (v && typeof v === 'object') walk(v); } };
    for (const s of project.sheets) walk(s);
    for (const p of project.plcs || []) walk(p);
  };
})();
