/* Voltix — programa do CLP em diagrama de blocos (FBD, estilo IEC 60617)
 * Os blocos são "componentes" de uma folha própria (doc.plcs[i]) e reaproveitam o editor gráfico.
 * Pinos: entradas à esquerda (x = -10), saída à direita. Ciclo: lê DI → executa blocos → escreve DO. */
(function () {
  const V = window.Voltix;
  const def = V.defineComp;
  const ON = '#16a34a', OFF = '#94a3b8';

  V.fbdPalette = [];
  const reg = (d) => { d.cat = 'fbd'; d.fbd = true; d.noName = true; d.noRotate = true; def(d); V.fbdPalette.push(d.type); };

  // valor do pino de entrada k (antes da negação) e da saída do bloco
  const pinVal = (g, k) => (g.S && g.S.pin ? g.S.pin(g.c, k) : null);
  const outVal = (g) => (g.S && g.S.val ? !!g.S.val[g.c.id] : null);
  const tint = (v, base) => (v === null ? base : v ? '#dcfce7' : base);
  function wire(g, x1, y1, x2, y2, v) {
    if (v !== null) { g.color(v ? ON : OFF); g.width(v ? 2.4 : 1.5); }
    g.line(x1, y1, x2, y2);
    g.color(null); g.width(1.5);
  }
  function inPin(g, k, y) {
    const neg = g.c.props.neg && g.c.props.neg[k];
    const v = pinVal(g, k);
    wire(g, -10, y, neg ? -6 : 0, y, v);
    if (neg) g.circle(-3, y, 3, '#fff');
  }
  function outPin(g, x, y, negOut) {
    const v = outVal(g);
    if (negOut) { g.circle(x + 3, y, 3, '#fff'); wire(g, x + 6, y, x + 10, y, v); }
    else wire(g, x, y, x + 10, y, v);
  }
  const tagDesc = (g) => (V.fbdTagDesc ? V.fbdTagDesc(V.normTag(g.c.props.tag)) || '' : '');

  // ---------- Sinais ----------
  const tagFill = (t) => ({ DI: '#ecfdf5', DO: '#fff7ed', M: '#f5f3ff' }[V.tagKind(V.normTag(t))]);
  reg({
    type: 'fb_in', name: 'Ler sinal (entrada DI ou marcador)', props: { tag: 'DI.01' },
    fields: [{ key: 'tag', label: 'Sinal lido (DI.xx, DO.xx ou marcador)', type: 'tag' }],
    terms: [[70, 10, 'Q']], box: [0, 0, 70, 20],
    draw(g) {
      const v = outVal(g), t = V.normTag(g.c.props.tag);
      g.rect(0, 0, 60, 20, tint(v, tagFill(t)));
      if (V.tagKind(t) === 'M') g.lines([[46, 4], [54, 10], [46, 16]]);
      g.text(V.tagKind(t) === 'M' ? 24 : 30, 10, t, { size: 10, bold: true, align: 'center' });
      outPin(g, 60, 10);
      if (V.tagKind(t) !== 'M') g.text(-6, 10, tagDesc(g), { size: 8, align: 'right', color: '#64748b' });
    },
  });
  reg({
    type: 'fb_out', name: 'Atribuir sinal (saída DO ou marcador)', props: { tag: 'DO.01' },
    fields: [{ key: 'tag', label: 'Sinal escrito (DO.xx ou marcador)', type: 'tag' }],
    terms: [[-10, 10, 'IN']], box: [-10, 0, 60, 20],
    draw(g) {
      const v = pinVal(g, 0), t = V.normTag(g.c.props.tag);
      inPin(g, 0, 10);
      g.rect(0, 0, 60, 20, tint(v === null ? null : outVal(g), tagFill(t)));
      g.text(30, 10, t, { size: 10, bold: true, align: 'center' });
      g.text(66, 10, tagDesc(g), { size: 8, color: '#64748b' });
    },
  });

  reg({
    type: 'fb_alarm', name: 'Alarme ao SCADA', props: { tag: 'S1' },
    fields: [{ key: 'tag', label: 'Alarme (ex.: S1)', type: 'tag' }],
    terms: [[-10, 10, 'IN']], box: [-10, 0, 34, 20],
    draw(g) {
      const v = pinVal(g, 0), on = v !== null && outVal(g);
      inPin(g, 0, 10);
      g.lines([[0, 10], [17, 0], [34, 10], [17, 20]], true);
      if (on) { g.glow('#ef4444'); g.lines([[0, 10], [17, 0], [34, 10], [17, 20]], true); g.glow(null); }
      g.text(17, 10, V.normTag(g.c.props.tag), { size: 8, bold: true, align: 'center', color: on ? '#dc2626' : '#1b1f24' });
      g.text(40, 10, tagDesc(g), { size: 8, color: on ? '#dc2626' : '#64748b' });
    },
  });

  // ---------- Portas lógicas ----------
  const nIn = (c) => Math.max(2, Math.min(8, Math.round(+c.props.n || 2)));
  function gate(type, name, label) {
    reg({
      type, name, gate: true, props: { n: 2, neg: [] },
      fields: [{ key: 'n', label: 'Número de entradas', type: 'number', min: 2 }, { key: 'neg', label: 'Entradas negadas', type: 'neg' }],
      terms(c) {
        const n = nIn(c);
        return [...[...Array(n).keys()].map((k) => [-10, 10 + 20 * k, String(k + 1)]), [50, 10 * n, 'Q']];
      },
      box(c) { return [-10, 0, 50, 20 * nIn(c)]; },
      draw(g) {
        const n = nIn(g.c), h = 20 * n;
        g.rect(0, 0, 40, h, tint(outVal(g), '#fff'));
        g.text(20, h / 2, label, { size: 11, bold: true, align: 'center' });
        for (let k = 0; k < n; k++) inPin(g, k, 10 + 20 * k);
        outPin(g, 40, h / 2);
      },
    });
  }
  gate('fb_and', 'E (AND)', 'E');
  gate('fb_or', 'OU (OR)', 'OU');
  gate('fb_xor', 'OU exclusivo (XOR)', 'XOU');
  reg({
    type: 'fb_not', name: 'NÃO (inversor)', props: {},
    terms: [[-10, 10, 'IN'], [50, 10, 'Q']], box: [-10, 0, 50, 20],
    draw(g) {
      g.rect(0, 0, 40, 20, tint(outVal(g), '#fff'));
      g.text(20, 10, '1', { size: 11, bold: true, align: 'center' });
      inPin(g, 0, 10);
      outPin(g, 40, 10, true);
    },
  });

  reg({
    type: 'fb_buf', name: 'Repetidor "1" (sem inversão)', props: {},
    terms: [[-10, 10, 'IN'], [50, 10, 'Q']], box: [-10, 0, 50, 20],
    draw(g) {
      g.rect(0, 0, 40, 20, tint(outVal(g), '#fff'));
      g.text(20, 10, '1', { size: 11, bold: true, align: 'center' });
      inPin(g, 0, 10);
      outPin(g, 40, 10);
    },
  });

  // ---------- Temporizadores ----------
  function timer(type, name, label) {
    reg({
      type, name, timer: true, props: { t: 5, neg: [] },
      fields: [{ key: 't', label: 'Tempo T (s)', type: 'number', step: 0.1, min: 0 }, { key: 'neg', label: 'Entrada negada', type: 'neg' }],
      terms: [[-10, 20, 'IN'], [70, 20, 'Q']], box: [-10, 0, 70, 40],
      draw(g) {
        g.rect(0, 0, 60, 40, tint(outVal(g), '#fff'));
        g.text(30, 11, label, { size: 10, bold: true, align: 'center' });
        let s = `T = ${+g.c.props.t || 0} s`;
        const tm = g.S && g.S.tm && g.S.tm[g.c.id];
        if (tm && tm.acc > 0) s = `${tm.acc.toFixed(1)} / ${+g.c.props.t || 0} s`;
        g.text(30, 28, s, { size: 9, align: 'center', color: tm && tm.acc > 0 ? '#a15c00' : '#1b1f24' });
        inPin(g, 0, 20);
        outPin(g, 60, 20);
      },
    });
  }
  timer('fb_ton', 'Temporizador retardo na ligação (TON)', 'TON');
  timer('fb_tof', 'Temporizador retardo no desligamento (TOF)', 'TOF');
  timer('fb_tp', 'Temporizador de pulso (TP)', 'TP');

  // ---------- Analógicos: ler/escrever valor, constante, comparador e cálculo ----------
  const numVal = (g) => (g.S && g.S.val ? g.S.val[g.c.id] : undefined);
  const aFill = '#eff6ff';
  function aWire(g, x1, y1, x2, y2) { g.color('#2563eb'); g.line(x1, y1, x2, y2); g.color(null); }
  reg({
    type: 'fb_ain', name: 'Ler valor analógico (AI ou memória)', ana: true, props: { tag: 'AI.01' },
    fields: [{ key: 'tag', label: 'Valor lido (AI.xx, AQ.xx ou memória)', type: 'tag' }],
    terms: [[70, 10, 'Q']], box: [0, 0, 70, 20],
    draw(g) {
      const t = V.normTag(g.c.props.tag), v = numVal(g);
      g.rect(0, 0, 60, 20, aFill);
      g.text(30, g.S ? 6 : 10, t, { size: g.S ? 8 : 10, bold: true, align: 'center' });
      if (g.S) g.text(30, 15, V.fmtNum(v), { size: 8, align: 'center', color: '#1d4ed8' });
      aWire(g, 60, 10, 70, 10);
      g.text(-6, 10, tagDesc(g), { size: 8, align: 'right', color: '#64748b' });
    },
  });
  reg({
    type: 'fb_aout', name: 'Escrever valor analógico (AQ ou memória)', ana: true, props: { tag: 'AQ.01' },
    fields: [{ key: 'tag', label: 'Valor escrito (AQ.xx ou memória)', type: 'tag' }],
    terms: [[-10, 10, 'IN']], box: [-10, 0, 60, 20],
    draw(g) {
      const t = V.normTag(g.c.props.tag), v = numVal(g);
      aWire(g, -10, 10, 0, 10);
      g.rect(0, 0, 60, 20, aFill);
      g.text(30, g.S ? 6 : 10, t, { size: g.S ? 8 : 10, bold: true, align: 'center' });
      if (g.S) g.text(30, 15, V.fmtNum(v), { size: 8, align: 'center', color: '#1d4ed8' });
      g.text(66, 10, tagDesc(g), { size: 8, color: '#64748b' });
    },
  });
  reg({
    type: 'fb_const', name: 'Constante numérica', ana: true, props: { k: 50 },
    fields: [{ key: 'k', label: 'Valor', type: 'number', step: 0.1 }],
    terms: [[50, 10, 'Q']], box: [0, 0, 50, 20],
    draw(g) { g.rect(0, 0, 40, 20, aFill); g.text(20, 10, V.fmtNum(+g.c.props.k || 0), { size: 9, bold: true, align: 'center' }); aWire(g, 40, 10, 50, 10); },
  });
  const CMP = ['>', '≥', '<', '≤', '=', '≠'];
  reg({
    type: 'fb_cmp', name: 'Comparador (IN1 ? IN2 ou valor fixo)', props: { op: '>', k: 50, hy: 0 },
    fields: [
      { key: 'op', label: 'Comparação', type: 'select', options: CMP },
      { key: 'k', label: 'Valor de comparação (usado se IN2 estiver livre)', type: 'number', step: 0.1 },
      { key: 'hy', label: 'Histerese', type: 'number', step: 0.1, min: 0 },
    ],
    terms: [[-10, 10, 'IN1'], [-10, 30, 'IN2'], [60, 20, 'Q']], box: [-10, 0, 60, 40],
    draw(g) {
      const P = g.c.props;
      g.rect(0, 0, 50, 40, tint(outVal(g), '#fff'));
      g.text(25, 13, 'CMP', { size: 9, bold: true, align: 'center' });
      g.text(25, 28, `${P.op} ${V.fmtNum(+P.k || 0)}`, { size: 9, align: 'center' });
      aWire(g, -10, 10, 0, 10); aWire(g, -10, 30, 0, 30);
      small(g, 2, 6, '1'); small(g, 2, 26, '2');
      outPin(g, 50, 20);
    },
  });
  const OPS = ['+', '−', '×', '÷', 'mín', 'máx'];
  reg({
    type: 'fb_math', name: 'Cálculo (IN1 op IN2 ou valor fixo)', ana: true, props: { op: '+', k: 0 },
    fields: [{ key: 'op', label: 'Operação', type: 'select', options: OPS }, { key: 'k', label: 'Valor fixo (usado se IN2 estiver livre)', type: 'number', step: 0.1 }],
    terms: [[-10, 10, 'IN1'], [-10, 30, 'IN2'], [60, 20, 'Q']], box: [-10, 0, 60, 40],
    draw(g) {
      g.rect(0, 0, 50, 40, aFill);
      g.text(25, 13, g.c.props.op, { size: 12, bold: true, align: 'center' });
      if (g.S) g.text(25, 29, V.fmtNum(numVal(g)), { size: 8, align: 'center', color: '#1d4ed8' });
      aWire(g, -10, 10, 0, 10); aWire(g, -10, 30, 0, 30); aWire(g, 50, 20, 60, 20);
      small(g, 2, 6, '1'); small(g, 2, 26, '2');
    },
  });
  function small(g, x, y, s) { g.text(x, y, s, { size: 7, color: '#64748b' }); }

  // índice do pino de saída de cada bloco
  const outIndex = (c) => {
    const d = V.defs[c.type];
    if (c.type === 'fb_in' || c.type === 'fb_ain' || c.type === 'fb_const') return 0;
    if (c.type === 'fb_out' || c.type === 'fb_alarm' || c.type === 'fb_aout') return -1;
    if (d.gate) return nIn(c);
    if (c.type === 'fb_cmp' || c.type === 'fb_math') return 2;
    return 1;
  };
  V.fbdNIn = (c) => (V.defs[c.type].gate ? nIn(c) : c.type === 'fb_in' || c.type === 'fb_ain' || c.type === 'fb_const' ? 0 : c.type === 'fb_cmp' || c.type === 'fb_math' ? 2 : 1);
  V.plcCpuOf = (p) => (p.cpu || p.name);

  // ---------- Compilação: redes, drivers e ordem de execução ----------
  V.plcCompile = (plc) => {
    const topo = V.buildTopo(plc);
    const uf = new V.UF();
    for (const [a, b] of topo.unions) uf.u(a, b);
    const blocks = plc.comps.filter((c) => V.defs[c.type] && V.defs[c.type].fbd);
    const drivers = new Map();
    for (const b of blocks) {
      const oi = outIndex(b);
      if (oi < 0) continue;
      const r = uf.f(b.id + ':' + oi);
      if (!drivers.has(r)) drivers.set(r, []);
      drivers.get(r).push(b.id);
    }
    const writers = {};
    for (const b of blocks) if (b.type === 'fb_out' || b.type === 'fb_alarm' || b.type === 'fb_aout') (writers[V.normTag(b.props.tag)] ||= []).push(b.id);
    // dependências
    const deps = new Map();
    for (const b of blocks) {
      const s = new Set();
      for (let k = 0; k < V.fbdNIn(b); k++) for (const id of drivers.get(uf.f(b.id + ':' + k)) || []) s.add(id);
      if (b.type === 'fb_in' || b.type === 'fb_ain') for (const id of writers[V.normTag(b.props.tag)] || []) s.add(id);
      s.delete(b.id);
      deps.set(b.id, s);
    }
    // ordenação topológica (laços usam o valor da varredura anterior)
    const order = [], done = new Set(), byId = new Map(blocks.map((b) => [b.id, b]));
    let progress = true;
    while (order.length < blocks.length && progress) {
      progress = false;
      for (const b of blocks) {
        if (done.has(b.id)) continue;
        if ([...deps.get(b.id)].every((id) => done.has(id))) { order.push(b); done.add(b.id); progress = true; }
      }
    }
    for (const b of blocks) if (!done.has(b.id)) order.push(b);
    return { uf, drivers, order, byId, wires: plc.wires };
  };

  // Estado de uma folha de programa. As imagens I/Q/M/A são do CLP (compartilhadas entre as folhas do mesmo CLP).
  V.plcNewState = (plc, cpu) => {
    cpu = cpu || { I: {}, Q: {}, M: {}, A: {} };
    const st = { I: cpu.I, Q: cpu.Q, M: cpu.M, A: cpu.A, cpu, tm: {}, val: {}, en: {}, net: new Map(), doc: plc };
    st.pin = (c, k) => !!st.net.get(st.comp ? st.comp.uf.f(c.id + ':' + k) : null);
    st.wireOn = (w) => !!st.net.get(st.comp ? st.comp.uf.f(w.id) : null);
    return st;
  };

  // Uma varredura do programa
  V.plcRun = (comp, st, dt) => {
    const { uf, drivers, order } = comp;
    const inp = (b, k) => {
      let v = false;
      for (const id of drivers.get(uf.f(b.id + ':' + k)) || []) if (st.val[id]) v = true;
      return b.props.neg && b.props.neg[k] ? !v : v;
    };
    const raw = (t) => { const k = V.tagKind(t); return k === 'DI' || k === 'AI' ? st.I[t] : k === 'DO' || k === 'AQ' ? st.Q[t] : st.M[t]; };
    const read = (t) => !!raw(t);
    const toNum = (x) => (typeof x === 'number' ? x : x ? 1 : 0);
    // valor numérico no pino k (null = pino livre)
    const ainp = (b, k) => { const ids = drivers.get(uf.f(b.id + ':' + k)) || []; return ids.length ? toNum(st.val[ids[0]]) : null; };
    for (const b of order) {
      let v = false;
      const n = V.fbdNIn(b);
      switch (b.type) {
        case 'fb_in': v = read(V.normTag(b.props.tag)); break;
        case 'fb_out': {
          v = inp(b, 0);
          const t = V.normTag(b.props.tag);
          if (V.tagKind(t) === 'DO') st.Q[t] = v; else if (V.tagKind(t) === 'M') st.M[t] = v;
          break;
        }
        case 'fb_and': v = true; for (let k = 0; k < n; k++) v = v && inp(b, k); break;
        case 'fb_or': for (let k = 0; k < n; k++) v = v || inp(b, k); break;
        case 'fb_xor': { let c = 0; for (let k = 0; k < n; k++) c += inp(b, k) ? 1 : 0; v = c % 2 === 1; break; }
        case 'fb_not': v = !inp(b, 0); break;
        case 'fb_buf': v = inp(b, 0); break;
        case 'fb_alarm': {
          v = inp(b, 0);
          const t = V.normTag(b.props.tag);
          st.M[t] = v;
          st.A[t] = v;
          break;
        }
        case 'fb_ain': v = toNum(raw(V.normTag(b.props.tag))); break;
        case 'fb_const': v = +b.props.k || 0; break;
        case 'fb_aout': {
          v = toNum(ainp(b, 0));
          const t = V.normTag(b.props.tag), k = V.tagKind(t);
          if (k === 'AQ') st.Q[t] = v; else if (k === 'M') st.M[t] = v;
          break;
        }
        case 'fb_math': {
          const a = toNum(ainp(b, 0)), x = ainp(b, 1), c = x === null ? +b.props.k || 0 : x;
          const op = b.props.op;
          v = op === '+' ? a + c : op === '−' ? a - c : op === '×' ? a * c : op === '÷' ? (c ? a / c : 0) : op === 'mín' ? Math.min(a, c) : Math.max(a, c);
          break;
        }
        case 'fb_cmp': {
          const a = toNum(ainp(b, 0)), x = ainp(b, 1), c = x === null ? +b.props.k || 0 : x, h = Math.max(0, +b.props.hy || 0);
          const prev = !!st.val[b.id], op = b.props.op;
          // histerese: depois de atuar, só volta quando passar do valor ± histerese
          if (op === '>' || op === '≥') v = prev ? a > c - h || (op === '≥' && a >= c - h) : op === '>' ? a > c : a >= c;
          else if (op === '<' || op === '≤') v = prev ? a < c + h || (op === '≤' && a <= c + h) : op === '<' ? a < c : a <= c;
          else if (op === '=') v = Math.abs(a - c) <= Math.max(h, 1e-9);
          else v = Math.abs(a - c) > Math.max(h, 1e-9);
          break;
        }
        case 'fb_ton': case 'fb_tof': case 'fb_tp': {
          const x = inp(b, 0), T = Math.max(0, +b.props.t || 0);
          const tm = st.tm[b.id] || (st.tm[b.id] = { acc: 0, q: false, prev: false });
          if (b.type === 'fb_ton') { if (x) { tm.acc = Math.min(T, tm.acc + dt); tm.q = tm.acc >= T; } else { tm.acc = 0; tm.q = false; } }
          else if (b.type === 'fb_tof') {
            if (x) { tm.q = true; tm.acc = 0; }
            else if (tm.q) { tm.acc += dt; if (tm.acc >= T) { tm.q = false; tm.acc = 0; } }
          } else {
            if (x && !tm.prev && !tm.q) { tm.q = true; tm.acc = 0; }
            if (tm.q) { tm.acc += dt; if (tm.acc >= T) { tm.q = false; tm.acc = 0; } }
          }
          tm.prev = x;
          v = tm.q;
          break;
        }
      }
      st.val[b.id] = v;
    }
    // valores das redes (para colorir fios e pinos)
    st.net = new Map();
    for (const [r, ids] of drivers) st.net.set(r, ids.some((id) => st.val[id]));
  };
})();
