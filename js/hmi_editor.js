/* Voltix — editor de telas da IHM do CLP (painel de operação 7″, 800 × 480)
 * Cada tela é uma folha em project.plcs com kind: 'hmi', editada pelo mesmo editor das folhas de programa (A.fbd).
 * Os objetos da tela são componentes (cat 'hmi') desenhados direto no canvas; na simulação o painel 7″ desenha
 * a mesma tela (cabeçalho e teclas F1–F6 ficam na moldura do painel). Estilo ISA-101: cinza, cor só para alarme. */
(function () {
  const V = window.Voltix, A = V.App, def = V.defineComp;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const FONT = 'Tahoma, Verdana, sans-serif';
  const INK = '#1a1e22', MUTE = '#3b4249', LINE = '#6d737a', FACE = '#dde0e3', BG = '#c6cacf', HOLLOW = '#8b9197';
  const ALM = { new: '#d22f22', act: '#efb02f' };

  V.HMI = { W: 800, H: 480, TOP: 36, BOT: 444 };
  V.PAGES.HMI7 = { w: 800, h: 480, cols: 0, rows: 0, screen: true, label: 'Tela 7″ (800 × 480)' };
  V.isHmi = (d) => !!(d && d.kind === 'hmi');
  V.hmiPalette = [];
  V.hmiScreens = (cpu) => (A.project ? A.project.plcs.filter((p) => V.isHmi(p) && V.plcCpuOf(p) === cpu) : []);
  // teclas físicas do painel: as 4 primeiras telas, depois Alarmes e Reconhecer; sobra → Tendência, E/S, Sistema
  V.hmiKeys = (cpu) => {
    const keys = V.hmiScreens(cpu).slice(0, 4).map((p) => ({ a: 'scr:' + p.name, label: p.name, screen: p.name }));
    keys.push({ a: 'alm', label: 'Alarmes' }, { a: 'ack', label: 'Reconhecer' });
    for (const r of [{ a: 'io', label: 'E/S' }, { a: 'sys', label: 'Sistema' }, { a: 'trend', label: 'Tendência' }]) if (keys.length < 6) keys.push(r);
    return keys.slice(0, 6).map((k, i) => Object.assign(k, { f: 'F' + (i + 1) }));
  };
  V.hmiVal = (S, t) => {
    if (!S || !t) return undefined;
    t = V.normTag(t);
    const k = V.tagKind(t);
    return k === 'DI' || k === 'AI' ? S.I[t] : k === 'DO' || k === 'AQ' ? S.Q[t] : S.M[t];
  };
  const num = (v, d) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) : v === undefined ? '—' : v ? '1' : '0');

  // ---------------------------------------------------------------- desenho
  function fit(ctx, s, w) {
    if (!w || ctx.measureText(s).width <= w) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1);
    return s + '…';
  }
  function T(ctx, x, y, s, o = {}) {
    if (s === undefined || s === null || s === '') return;
    ctx.save();
    ctx.font = `${o.bold ? '700 ' : ''}${o.size || 12}px ${FONT}`;
    ctx.fillStyle = o.color || INK;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.base || 'middle';
    ctx.fillText(fit(ctx, String(s), o.max), x, y);
    ctx.restore();
  }
  // botão em relevo (solto ou afundado)
  function bevel(ctx, x, y, w, h, down) {
    ctx.save();
    ctx.fillStyle = down ? '#c3c8cd' : FACE; ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 1.5; ctx.lineCap = 'butt';
    ctx.strokeStyle = down ? LINE : '#f4f5f6';
    ctx.beginPath(); ctx.moveTo(x + 0.75, y + h); ctx.lineTo(x + 0.75, y + 0.75); ctx.lineTo(x + w, y + 0.75); ctx.stroke();
    ctx.strokeStyle = down ? '#f4f5f6' : LINE;
    ctx.beginPath(); ctx.moveTo(x + w - 0.75, y); ctx.lineTo(x + w - 0.75, y + h - 0.75); ctx.lineTo(x, y + h - 0.75); ctx.stroke();
    ctx.restore();
  }
  // campo afundado (entrada) ou plano (exibição)
  function field(ctx, x, y, w, h, input) {
    ctx.save();
    ctx.fillStyle = input ? '#ffffff' : '#eef0f2'; ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 1; ctx.strokeStyle = input ? LINE : '#a9aeb4'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (input) { ctx.strokeStyle = '#b9bec3'; ctx.beginPath(); ctx.moveTo(x + 1.5, y + h - 1.5); ctx.lineTo(x + 1.5, y + 1.5); ctx.lineTo(x + w - 1.5, y + 1.5); ctx.stroke(); }
    ctx.restore();
  }
  // símbolos de equipamento (ISA-101: preenchido escuro = em operação)
  function eqSym(ctx, sym, cx, cy, r, on) {
    const f = on ? '#2a2f34' : FACE, s = '#2a2f34', t = on ? FACE : '#2a2f34';
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = s; ctx.fillStyle = f; ctx.lineJoin = 'round';
    const circ = () => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    if (sym === 'Bomba') {
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 1.35, cy - r); ctx.lineTo(cx + r * 1.35, cy - r * 0.45); ctx.lineTo(cx + r * 0.85, cy - r * 0.45); ctx.stroke();
      circ();
      ctx.fillStyle = t; ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r * 0.55); ctx.lineTo(cx + r * 0.65, cy); ctx.lineTo(cx - r * 0.5, cy + r * 0.55); ctx.closePath(); ctx.fill();
    } else if (sym === 'Motor') {
      circ(); T(ctx, cx, cy + 1, 'M', { bold: true, size: Math.round(r * 1.05), align: 'center', color: t });
    } else if (sym === 'Ventilador') {
      circ(); ctx.fillStyle = t;
      for (let k = 0; k < 3; k++) { const a = (k * 2 * Math.PI) / 3 - Math.PI / 2; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.42, r * 0.17, a, 0, Math.PI * 2); ctx.fill(); }
    } else if (sym === 'Válvula') {
      ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.6); ctx.lineTo(cx + r, cy + r * 0.6); ctx.lineTo(cx + r, cy - r * 0.6); ctx.lineTo(cx - r, cy + r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - r, r * 0.35, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (sym === 'Sinaleiro') {
      circ(); ctx.strokeStyle = t; const d = r * 0.7;
      ctx.beginPath(); ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d); ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.rect(cx - r, cy - r * 0.8, 2 * r, 1.6 * r); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = t; ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy + r * 0.45); ctx.lineTo(cx + r * 0.55, cy - r * 0.45); ctx.stroke();
    }
    ctx.restore();
  }

  // contexto do CLP na simulação (descrições, faixas, limites, alarmes, histórico) — montado em hmi.js
  // fora da simulação: só as descrições (pré-visualização no editor)
  function info(g) {
    const x = g.S && g.S.cpu && V.hmiX && V.hmiX[g.S.cpu.name];
    if (x) return x;
    const doc = A.fbd && A.fbd.doc, cpu = doc && V.plcCpuOf(doc);
    const k = 'p:' + cpu + ':' + Math.floor(Date.now() / 400); // refeito a cada 0,4 s (edições do programa)
    if (!info._c || info._c.k !== k) info._c = { k, tags: cpu && A.cpuTags ? A.cpuTags(cpu) : {}, an: {}, marks: cpu && V.hmiMarks ? V.hmiMarks(cpu) : {}, alm: {}, hist: [], io: cpu && A.plcIO ? A.plcIO(cpu) : { a: [] }, preview: true };
    return info._c;
  }
  const tagOf = (c, key = 'tag') => V.normTag(c.props[key] || '');
  const rangeOf = (c, x, t) => { const p = c.props; if (+p.max > +p.min) return [+p.min, +p.max]; const i = x.an[t]; return i ? [i.min, i.max] : [0, 100]; };
  const unitOf = (c, x, t) => c.props.un || (x.an[t] && x.an[t].un) || '';

  // ---------------------------------------------------------------- objetos
  const reg = (d) => {
    Object.assign(d, { cat: 'hmi', hmi: true, noName: true, noRotate: true, terms: [] });
    if (!d.box) d.box = (c) => [0, 0, +c.props.w || 100, +c.props.h || 30];
    def(d);
    V.hmiPalette.push(d.type);
  };
  const W_ = { key: 'w', label: 'Largura (pontos da tela)', type: 'number', step: 10, min: 20 };
  const H_ = { key: 'h', label: 'Altura (pontos da tela)', type: 'number', step: 10, min: 20 };
  const TAG = (label) => ({ key: 'tag', label, type: 'tag' });
  const DOWN = new WeakSet(); // botões pressionados (não vai para o arquivo)
  const onlyM = (t) => V.tagKind(t) === 'M';

  reg({
    type: 'hmi_text', name: 'Texto', props: { text: 'Texto', size: '14', bold: false, align: 'Esquerda', w: 160 },
    fields: [{ key: 'text', label: 'Texto', type: 'text' }, { key: 'size', label: 'Tamanho da letra', type: 'select', options: ['11', '12', '14', '16', '18', '22', '28'] },
      { key: 'bold', label: 'Negrito', type: 'check' }, { key: 'align', label: 'Alinhamento', type: 'select', options: ['Esquerda', 'Centro', 'Direita'] }, W_],
    box: (c) => [0, 0, +c.props.w || 160, Math.max(20, Math.ceil(((+c.props.size || 14) * 1.5) / 10) * 10)],
    draw(g) {
      const p = g.c.props, b = this.box(g.c), al = { Centro: 'center', Direita: 'right' }[p.align] || 'left';
      T(g.ctx, al === 'left' ? 0 : al === 'center' ? b[2] / 2 : b[2], b[3] / 2, p.text || '(texto vazio)', { size: +p.size || 14, bold: p.bold, align: al, max: b[2], color: p.text ? INK : HOLLOW });
    },
  });

  reg({
    type: 'hmi_frame', name: 'Moldura de grupo', props: { title: 'Grupo', w: 300, h: 200 },
    fields: [{ key: 'title', label: 'Título da moldura', type: 'text' }, W_, H_],
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 300, h = +p.h || 200;
      ctx.save(); ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#f4f5f6'; ctx.strokeRect(1.7, 9.2, w - 2.4, h - 10);
      ctx.strokeStyle = '#7d838a'; ctx.strokeRect(0.7, 8.2, w - 2.4, h - 10);
      if (p.title) {
        ctx.font = `700 12px ${FONT}`; const tw = Math.min(ctx.measureText(p.title).width, w - 30);
        ctx.fillStyle = BG; ctx.fillRect(8, 0, tw + 10, 16);
        T(ctx, 13, 8, p.title, { bold: true, size: 12, max: w - 30 });
      }
      ctx.restore();
    },
  });

  reg({
    type: 'hmi_value', name: 'Campo de valor', props: { tag: 'AI.01', label: '', un: '', dec: '1', mode: 'Somente exibição', w: 260 },
    fields: [TAG('Endereço (AI, AQ, DI, DO ou marcador)'), { key: 'mode', label: 'Função do campo', type: 'select', options: ['Somente exibição', 'Entrada do operador'] },
      { key: 'label', label: 'Rótulo (vazio = descrição do endereço)', type: 'text' }, { key: 'un', label: 'Unidade (vazio = do transmissor/indicador)', type: 'text' },
      { key: 'dec', label: 'Casas decimais', type: 'select', options: ['0', '1', '2'] }, W_],
    box: (c) => [0, 0, +c.props.w || 260, 30],
    hmiNote: (o) => (o.props.mode === 'Entrada do operador'
      ? (onlyM(V.normTag(o.props.tag)) ? 'Na simulação, tocar no campo abre um teclado numérico; o valor vai para o marcador, que o programa lê com <b>Ler valor analógico</b>.' : '<b>Campo de entrada só escreve em marcadores</b> (M1, M2…): entradas e saídas físicas vêm do campo e do programa.')
      : 'Mostra o valor atual do endereço. Valores digitais aparecem como 0 ou 1.'),
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 260, x = info(g), t = tagOf(g.c), inp = p.mode === 'Entrada do operador';
      const fw = Math.min(120, Math.max(70, w * 0.42)), lab = p.label || x.tags[t] || (x.an[t] && x.an[t].dev) || t;
      T(ctx, 0, 15, lab, { size: 12, max: w - fw - 10 });
      field(ctx, w - fw, 2, fw, 26, inp);
      const v = V.hmiVal(g.S, t), un = unitOf(g.c, x, t);
      ctx.font = `11px ${FONT}`; const uw = un ? ctx.measureText(un).width + 5 : 0;
      if (g.S) T(ctx, w - 7 - uw, 15, num(v, +p.dec || 0), { size: 15, bold: true, align: 'right', max: fw - uw - 12 });
      else T(ctx, w - 7 - uw, 15, t || '—', { size: 12, align: 'right', color: HOLLOW, max: fw - uw - 12 });
      if (un) T(ctx, w - 6, 16, un, { size: 11, color: MUTE, align: 'right' });
      if (inp) { ctx.fillStyle = MUTE; ctx.beginPath(); ctx.moveTo(w - fw + 2, 2); ctx.lineTo(w - fw + 9, 2); ctx.lineTo(w - fw + 2, 9); ctx.closePath(); ctx.fill(); }
    },
    act(c, ph, pt, ui, st) {
      if (ph !== 'down' || c.props.mode !== 'Entrada do operador') return false;
      const t = tagOf(c);
      if (!onlyM(t)) { ui.toast('Este campo escreve só em marcadores (M…).'); return true; }
      const x = (V.hmiX && V.hmiX[st.cpu.name]) || { tags: {}, an: {} };
      ui.keypad({ title: c.props.label || x.tags[t] || t, value: +st.M[t] || 0, un: unitOf(c, x, t), dec: +c.props.dec || 0, ok: (v) => { st.M[t] = v; } });
      return true;
    },
  });

  // barra / reservatório com os limites dos comparadores do programa
  reg({
    type: 'hmi_bar', name: 'Reservatório / barra', props: { tag: 'AI.01', style: 'Reservatório', label: '', min: 0, max: 0, lim: true, un: '', w: 150, h: 260 },
    fields: [TAG('Endereço do valor (AI, AQ ou marcador)'), { key: 'style', label: 'Aparência', type: 'select', options: ['Reservatório', 'Barra vertical', 'Barra horizontal'] },
      { key: 'label', label: 'Rótulo (vazio = transmissor ligado ao canal)', type: 'text' },
      { key: 'min', label: 'Início da escala (0 e 0 = faixa do transmissor)', type: 'number', step: 'any' }, { key: 'max', label: 'Fim da escala', type: 'number', step: 'any' },
      { key: 'un', label: 'Unidade (vazio = do transmissor)', type: 'text' },
      { key: 'lim', label: 'Mostrar os limites dos comparadores do programa', type: 'check' }, W_, H_],
    hmiNote: () => 'Os limites vêm dos blocos <b>Comparar</b> que leem este valor com o 2º operando fixo: a linha tracejada é onde ele volta (histerese). Em âmbar, os que geram alarme.',
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 150, h = +p.h || 260, x = info(g), t = tagOf(g.c);
      const [lo, hi] = rangeOf(g.c, x, t), span = hi - lo || 1, v = V.hmiVal(g.S, t);
      const frac = (q) => Math.max(0, Math.min(1, (q - lo) / span));
      const lab = p.label || (x.an[t] && x.an[t].dev) || x.tags[t] || t, un = unitOf(g.c, x, t);
      const marks = p.lim ? x.marks[t] || [] : [], alarm = new Set(x.io.a || []);
      const lims = [];
      for (const k of marks) {
        const a = k.to.some((y) => alarm.has(y));
        lims.push({ v: k.k, txt: k.op + ' ' + V.fmtNum(k.k), a });
        if (k.hy && /[<≤>≥]/.test(k.op)) lims.push({ v: /[<≤]/.test(k.op) ? k.k + k.hy : k.k - k.hy, a, back: true });
      }
      const fillH = g.S ? (typeof v === 'number' ? frac(v) : 0) : 0.55;
      ctx.save(); ctx.lineWidth = 1.5;
      if (p.style === 'Barra horizontal') {
        T(ctx, 0, 9, lab, { bold: true, size: 12, max: w - 90 });
        T(ctx, w, 9, g.S ? num(v, 1) + (un ? ' ' + un : '') : t, { bold: !!g.S, size: g.S ? 15 : 12, align: 'right', color: g.S ? INK : HOLLOW });
        const y0 = 22, bh = Math.max(14, Math.min(28, h - 44));
        ctx.fillStyle = '#eef0f2'; ctx.fillRect(0, y0, w, bh);
        ctx.fillStyle = g.S ? '#8d959d' : '#b4bac0'; ctx.fillRect(0, y0, w * fillH, bh);
        ctx.strokeStyle = '#4a5058'; ctx.strokeRect(0, y0, w, bh);
        for (const L of lims) {
          const X = w * frac(L.v); ctx.strokeStyle = L.preview ? HOLLOW : L.a ? '#b8860b' : INK; ctx.setLineDash(L.back ? [2, 2] : []);
          ctx.beginPath(); ctx.moveTo(X, y0 - 3); ctx.lineTo(X, y0 + bh + 3); ctx.stroke(); ctx.setLineDash([]);
          if (L.txt) T(ctx, X, y0 + bh + 10, L.txt, { size: 10.5, align: 'center', color: L.preview ? HOLLOW : L.a ? '#8a5a00' : INK });
        }
        T(ctx, 0, y0 + bh + (lims.length ? 22 : 10), V.fmtNum(lo), { size: 10, color: MUTE });
        T(ctx, w, y0 + bh + (lims.length ? 22 : 10), V.fmtNum(hi), { size: 10, color: MUTE, align: 'right' });
        ctx.restore();
        return;
      }
      // vertical: rótulo em cima, corpo, valor embaixo; escala à esquerda, limites à direita
      T(ctx, w / 2, 9, lab, { bold: true, size: 12, align: 'center', max: w });
      const tank = p.style === 'Reservatório', ax = 30, rx = p.lim ? 44 : 4;
      const bx = ax, bw = Math.max(24, w - ax - rx), y0 = 26 + (tank ? 6 : 0), y1 = h - 30, bh = y1 - y0;
      const body = () => {
        ctx.beginPath();
        if (tank) { const r = Math.min(bw / 2, 14); ctx.moveTo(bx, y1); ctx.lineTo(bx, y0 + r); ctx.quadraticCurveTo(bx, y0, bx + r, y0 - 4); ctx.lineTo(bx + bw - r, y0 - 4); ctx.quadraticCurveTo(bx + bw, y0, bx + bw, y0 + r); ctx.lineTo(bx + bw, y1); ctx.closePath(); }
        else ctx.rect(bx, y0, bw, bh);
      };
      ctx.fillStyle = '#eef0f2'; body(); ctx.fill();
      ctx.save(); body(); ctx.clip(); ctx.fillStyle = g.S ? '#8d959d' : '#b4bac0'; ctx.fillRect(bx, y1 - bh * fillH, bw, bh * fillH); ctx.restore();
      ctx.strokeStyle = '#4a5058'; ctx.lineWidth = 2; body(); ctx.stroke(); ctx.lineWidth = 1.5;
      T(ctx, ax - 5, y0 + 2, V.fmtNum(hi), { size: 10, color: MUTE, align: 'right' });
      T(ctx, ax - 5, y1 - 2, V.fmtNum(lo), { size: 10, color: MUTE, align: 'right' });
      for (const L of lims) {
        const Y = y1 - bh * frac(L.v); ctx.strokeStyle = L.preview ? HOLLOW : L.a ? '#b8860b' : INK; ctx.setLineDash(L.back ? [2, 2] : []);
        ctx.beginPath(); ctx.moveTo(bx - (L.back ? 0 : 5), Y); ctx.lineTo(bx + bw + (L.back ? 0 : 5), Y); ctx.stroke(); ctx.setLineDash([]);
        if (L.txt) T(ctx, bx + bw + 8, Y, L.txt, { size: 10.5, bold: !L.preview, color: L.preview ? HOLLOW : L.a ? '#8a5a00' : INK, max: rx - 6 });
      }
      if (g.S) {
        ctx.font = `700 18px ${FONT}`; const vs = num(v, 1), vw = ctx.measureText(vs).width;
        T(ctx, bx + bw / 2 - (un ? 10 : 0), h - 12, vs, { size: 18, bold: true, align: 'center' });
        if (un) T(ctx, bx + bw / 2 - 10 + vw / 2 + 4, h - 11, un, { size: 11, color: MUTE });
      } else T(ctx, bx + bw / 2, h - 12, t, { size: 12, align: 'center', color: HOLLOW });
      ctx.restore();
    },
  });

  const LAMP = { 'Cinza escuro (padrão ISA-101)': '#2a2f34', Verde: '#2f9e55', Vermelho: '#d22f22', Amarelo: '#efb02f', Azul: '#1f5fa8' };
  reg({
    type: 'hmi_lamp', name: 'Indicador de estado', props: { tag: 'DI.01', text: '', on: 'Ligado', off: 'Desligado', color: 'Cinza escuro (padrão ISA-101)', w: 240 },
    fields: [TAG('Endereço lido (DI, DO, marcador ou alarme)'), { key: 'text', label: 'Rótulo (vazio = descrição do endereço)', type: 'text' },
      { key: 'on', label: 'Texto com o sinal em 1', type: 'text' }, { key: 'off', label: 'Texto com o sinal em 0', type: 'text' },
      { key: 'color', label: 'Cor acesa', type: 'select', options: Object.keys(LAMP) }, W_],
    box: (c) => [0, 0, +c.props.w || 240, 30],
    hmiNote: () => 'ISA-101 recomenda tons de cinza para estados normais e reservar a cor para condições anormais.',
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 240, x = info(g), t = tagOf(g.c), on = !!V.hmiVal(g.S, t);
      ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = '#2a2f34';
      ctx.fillStyle = on ? LAMP[p.color] || '#2a2f34' : FACE;
      ctx.beginPath(); ctx.arc(11, 15, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.font = `700 12px ${FONT}`; const st = on ? p.on : p.off, sw = Math.min(w * 0.4, ctx.measureText(st || '').width);
      T(ctx, 28, 15, p.text || x.tags[t] || t, { size: 12, max: w - 36 - sw });
      T(ctx, w, 15, st, { size: 12, bold: on, align: 'right', color: on ? INK : MUTE, max: w * 0.4 });
    },
  });

  reg({
    type: 'hmi_eq', name: 'Equipamento', props: { tag: 'DO.01', sym: 'Bomba', label: '', w: 120 },
    fields: [TAG('Endereço que indica operação (DO, DI ou marcador)'), { key: 'sym', label: 'Símbolo', type: 'select', options: ['Bomba', 'Motor', 'Ventilador', 'Válvula', 'Sinaleiro', 'Contator'] },
      { key: 'label', label: 'Rótulo (vazio = descrição do endereço)', type: 'text' }, W_],
    box: (c) => [0, 0, +c.props.w || 120, 100],
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 120, x = info(g), t = tagOf(g.c), on = !!V.hmiVal(g.S, t);
      eqSym(ctx, p.sym, w / 2 - (p.sym === 'Bomba' ? 6 : 0), 32, 22, on);
      T(ctx, w / 2, 70, p.label || x.tags[t] || t, { size: 12, align: 'center', max: w });
      T(ctx, w / 2, 88, g.S ? (on ? 'Ligado' : 'Desligado') : t, { size: 12, bold: on, align: 'center', color: g.S ? (on ? INK : MUTE) : HOLLOW });
    },
  });

  const ACTS = ['Alternar (liga/desliga)', 'Pulso (enquanto pressionado)', 'Ligar', 'Desligar'];
  reg({
    type: 'hmi_btn', name: 'Botão de comando', props: { tag: 'M1', act: ACTS[0], text: '', w: 220, h: 40 },
    fields: [TAG('Marcador escrito (M1, M2…)'), { key: 'act', label: 'Ação ao tocar', type: 'select', options: ACTS },
      { key: 'text', label: 'Texto do botão (vazio = descrição do marcador)', type: 'text' }, W_, H_],
    hmiNote: (o) => (onlyM(V.normTag(o.props.tag)) ? 'O programa lê o marcador com um bloco <b>Ler marcador</b>. Nenhum bloco deve escrever nele, senão o programa sobrescreve o comando.' : '<b>Botões escrevem só em marcadores</b> (M1, M2…). Use o marcador no programa para acionar a saída.'),
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 220, h = +p.h || 40, x = info(g), t = tagOf(g.c), v = !!V.hmiVal(g.S, t);
      const tog = p.act === ACTS[0], down = DOWN.has(g.c) || (tog && v);
      bevel(ctx, 0, 0, w, h, down);
      const lab = p.text || x.tags[t] || t, o = down ? 1 : 0;
      if (tog) {
        ctx.font = `700 12px ${FONT}`; const st = g.S ? (v ? 'Ligado' : 'Desligado') : t, sw = ctx.measureText(st).width;
        T(ctx, 12 + o, h / 2 + o, lab, { size: 12, max: w - sw - 30 });
        T(ctx, w - 12 + o, h / 2 + o, st, { size: 12, bold: true, align: 'right', color: g.S ? INK : HOLLOW });
      } else T(ctx, w / 2 + o, h / 2 + o, lab, { size: 12, bold: true, align: 'center', max: w - 16 });
    },
    act(c, ph, pt, ui, st) {
      const t = tagOf(c), a = c.props.act;
      if (!onlyM(t)) { if (ph === 'down') ui.toast('Botões escrevem só em marcadores (M…).'); return true; }
      if (ph === 'down') {
        if (a === ACTS[0]) st.M[t] = !st.M[t];
        else if (a === ACTS[1]) { st.M[t] = true; DOWN.add(c); }
        else st.M[t] = a === 'Ligar';
      } else if (a === ACTS[1]) { st.M[t] = false; DOWN.delete(c); }
      return true;
    },
  });

  reg({
    type: 'hmi_nav', name: 'Botão de troca de tela', props: { to: '', text: '', w: 160, h: 40 },
    fields: [{ key: 'to', label: 'Tela de destino', type: 'select', get options() { const d = A.fbd && A.fbd.doc; return ['', ...V.hmiScreens(d ? V.plcCpuOf(d) : '').map((p) => p.name)]; } },
      { key: 'text', label: 'Texto do botão (vazio = nome da tela)', type: 'text' }, W_, H_],
    hmiNote: () => 'As 4 primeiras telas também ganham uma tecla F no painel; as demais são alcançadas por estes botões.',
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 160, h = +p.h || 40;
      bevel(ctx, 0, 0, w, h, false);
      T(ctx, 12, h / 2, p.text || p.to || 'Escolha a tela', { size: 12, bold: true, max: w - 34, color: p.text || p.to ? INK : HOLLOW });
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(w - 20, h / 2 - 6); ctx.lineTo(w - 12, h / 2); ctx.lineTo(w - 20, h / 2 + 6); ctx.closePath(); ctx.fill();
    },
    act(c, ph, pt, ui) { if (ph === 'down') { if (c.props.to) ui.nav(c.props.to); else ui.toast('Botão sem tela de destino.'); } return true; },
  });

  // lista de alarmes embutida (mesma lógica da página Alarmes do painel)
  const clock = (t) => { const s = Math.floor(t || 0); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':'); };
  const almRows = (x) => (x.io.a || []).map((t) => ({ ...(x.alm[t] || { on: false }), t })).sort((a, b) => (b.on - a.on) || ((b.at || 0) - (a.at || 0)));
  reg({
    type: 'hmi_alarms', name: 'Lista de alarmes', props: { w: 420, h: 150 },
    fields: [W_, H_],
    hmiNote: () => 'Uma linha por bloco <b>Alarme ao SCADA</b> do CLP. Na simulação, tocar numa linha reconhece aquele alarme.',
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 420, h = +p.h || 150, x = info(g);
      ctx.save();
      ctx.fillStyle = '#eef0f2'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#aeb3b9'; ctx.fillRect(0, 0, w, 22);
      const cols = [6, 76, 128, w - 104];
      ['Hora', 'Nº', 'Texto do alarme', 'Estado'].forEach((s, i) => T(ctx, cols[i], 11, s, { bold: true, size: 11.5 }));
      const rows = x.preview ? (x.io.a.length ? x.io.a : []).map((t) => ({ t, on: false })) : almRows(x);
      const blink = x.t !== undefined && Math.floor(x.t * 2) % 2 === 0;
      let y = 22;
      for (const a of rows) {
        if (y + 22 > h) break;
        const cls = x.preview ? 'ok' : a.on ? (a.ack ? 'act' : 'new') : a.at !== undefined && !a.ack ? 'ret' : 'ok';
        if (cls === 'new') { ctx.fillStyle = blink ? ALM.new : '#7e1c14'; ctx.fillRect(0, y, w, 22); }
        if (cls === 'act') { ctx.fillStyle = ALM.act; ctx.fillRect(0, y, w, 22); }
        if (cls === 'ret') { ctx.fillStyle = ALM.new; ctx.fillRect(0, y, 4, 22); }
        const col = cls === 'new' ? '#fff' : cls === 'ok' ? '#5a6168' : INK;
        T(ctx, cols[0], y + 11, a.at !== undefined ? clock(a.at) : '—', { size: 11.5, color: col });
        T(ctx, cols[1], y + 11, a.t, { size: 11.5, color: col });
        T(ctx, cols[2], y + 11, x.tags[a.t] || '', { size: 11.5, color: col, max: cols[3] - cols[2] - 8 });
        T(ctx, cols[3], y + 11, x.preview ? '' : { new: 'Ativo', act: 'Reconhecido', ret: 'Normalizado', ok: 'Normal' }[cls], { size: 11.5, color: col, max: w - cols[3] - 4 });
        ctx.fillStyle = '#c3c8cd'; ctx.fillRect(0, y + 21, w, 1);
        y += 22;
      }
      if (!rows.length) T(ctx, 8, 36, 'O programa não tem blocos "Alarme ao SCADA".', { size: 11.5, color: MUTE, max: w - 16 });
      ctx.strokeStyle = HOLLOW; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      ctx.restore();
    },
    act(c, ph, pt, ui, st) {
      if (ph !== 'down') return true;
      const x = V.hmiX && V.hmiX[st.cpu.name];
      if (!x) return true;
      const i = Math.floor((pt.y - 22) / 22), a = almRows(x)[i];
      if (a && x.alm[a.t]) { x.alm[a.t].ack = true; ui.toast(`Alarme ${a.t} reconhecido.`); }
      return true;
    },
  });

  const PENS = ['#1f5fa8', '#7b3f98', '#2f7a55'];
  reg({
    type: 'hmi_trend', name: 'Tendência', props: { tag1: 'AI.01', tag2: '', tag3: '', win: '60 s', w: 420, h: 190 },
    fields: [{ key: 'tag1', label: 'Pena 1 (endereço)', type: 'tag' }, { key: 'tag2', label: 'Pena 2 (opcional)', type: 'tag' }, { key: 'tag3', label: 'Pena 3 (opcional)', type: 'tag' },
      { key: 'win', label: 'Janela de tempo', type: 'select', options: ['20 s', '60 s'] }, W_, H_],
    hmiNote: () => 'Cada pena é desenhada em % da faixa do seu transmissor (ou 0–100 para marcadores).',
    draw(g) {
      const ctx = g.ctx, p = g.c.props, w = +p.w || 420, h = +p.h || 190, x = info(g);
      const tags = ['tag1', 'tag2', 'tag3'].map((k) => tagOf(g.c, k)).filter(Boolean);
      const xL = 30, xR = w - 6, yT = 6, yB = h - 40;
      ctx.save();
      ctx.fillStyle = '#eef0f2'; ctx.fillRect(xL, yT, xR - xL, yB - yT);
      ctx.strokeStyle = '#c3c8cd'; ctx.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const y = yT + ((yB - yT) * k) / 4; ctx.beginPath(); ctx.moveTo(xL, y); ctx.lineTo(xR, y); ctx.stroke(); T(ctx, xL - 4, y, String(100 - 25 * k), { size: 10, align: 'right', color: MUTE }); }
      ctx.strokeStyle = HOLLOW; ctx.strokeRect(xL + 0.5, yT + 0.5, xR - xL - 1, yB - yT - 1);
      const H = x.hist || [], win = parseFloat(p.win) || 60;
      if (H.length > 1) {
        const t1 = H[H.length - 1].t, t0 = Math.max(H[0].t, t1 - win), X = (t) => xL + ((t - t0) / Math.max(1e-6, t1 - t0)) * (xR - xL);
        tags.forEach((tag, k) => {
          const i = x.an[tag], lo = i ? i.min : 0, span = (i ? i.max : 100) - lo || 1;
          ctx.strokeStyle = PENS[k]; ctx.lineWidth = 2; ctx.beginPath();
          let first = true;
          for (const s of H) {
            if (s.t < t0 || s.v[tag] === undefined) continue;
            const y = yB - Math.max(0, Math.min(1, ((+s.v[tag] || 0) - lo) / span)) * (yB - yT);
            first ? ctx.moveTo(X(s.t), y) : ctx.lineTo(X(s.t), y); first = false;
          }
          ctx.stroke();
        });
        T(ctx, xL, yB + 9, clock(t0), { size: 10, color: MUTE }); T(ctx, xR, yB + 9, clock(t1), { size: 10, color: MUTE, align: 'right' });
      } else T(ctx, xL + 8, yT + 14, x.preview ? `Últimos ${win} s de simulação` : 'Aguardando amostras…', { size: 11, color: MUTE });
      // legenda
      let lx = xL;
      tags.forEach((tag, k) => {
        const v = V.hmiVal(g.S, tag), s = `${tag} ${g.S ? num(v, 1) : ''} ${(x.an[tag] && x.an[tag].un) || ''}`.trim();
        ctx.fillStyle = PENS[k]; ctx.fillRect(lx, yB + 25, 14, 3);
        ctx.font = `11px ${FONT}`; T(ctx, lx + 18, yB + 27, s, { size: 11 });
        lx += 30 + ctx.measureText(s).width;
      });
      ctx.restore();
    },
  });

  // ---------------------------------------------------------------- ação dos objetos (painel e editor em simulação)
  V.hmiAct = (c, ph, pt, ui, st) => { const d = V.defs[c.type]; return !!(d && d.act && st && d.act(c, ph, pt, ui, st)); };
  V.hmiHit = (doc, wx, wy) => {
    for (let i = doc.comps.length - 1; i >= 0; i--) {
      const c = doc.comps[i], d = V.defs[c.type];
      if (!d || !d.act) continue;
      const b = V.boxOf(c);
      if (wx >= b[0] && wx <= b[2] && wy >= b[1] && wy <= b[3]) return c;
    }
    return null;
  };

  // teclado numérico de toque (campo de entrada)
  V.hmiKeypad = function (cx, cy, o) {
    document.getElementById('hmiKp')?.remove();
    const K = document.createElement('div');
    K.id = 'hmiKp'; K.className = 'hmi-kp'; K.setAttribute('role', 'dialog'); K.setAttribute('aria-label', 'Teclado numérico: ' + o.title);
    let s = String(o.value).replace('.', ',');
    K.innerHTML = `<div class="kp-t">${esc(o.title)}</div><div class="kp-d"><output></output><small>${esc(o.un || '')}</small></div>
      <div class="kp-g">${['7', '8', '9', '⌫', '4', '5', '6', '±', '1', '2', '3', 'Esc', '0', ',', 'OK'].map((k) => `<button type="button" data-k="${k}" class="${k === 'OK' ? 'ok' : k === 'Esc' ? 'esc' : ''}">${k}</button>`).join('')}</div>`;
    document.body.appendChild(K);
    const out = $('output', K), show = () => { out.textContent = s || '0'; };
    let fresh = true;
    const close = () => { K.remove(); document.removeEventListener('pointerdown', away, true); };
    const press = (k) => {
      if (k === 'OK') { const v = parseFloat((s || '0').replace(',', '.')); if (isFinite(v)) o.ok(Math.round(v * 1e6) / 1e6); close(); return; }
      if (k === 'Esc') { close(); return; }
      if (k === '⌫') s = fresh ? '' : s.slice(0, -1);
      else if (k === '±') s = s.startsWith('-') ? s.slice(1) : '-' + s;
      else if (k === ',') { if (fresh) s = '0'; if (!s.includes(',')) s += ','; }
      else s = (fresh ? '' : s) + k;
      fresh = false; show();
    };
    K.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
    K.tabIndex = -1;
    K.onkeydown = (e) => {
      const m = { Enter: 'OK', Escape: 'Esc', Backspace: '⌫', '.': ',', ',': ',', '-': '±' }[e.key] || (/^\d$/.test(e.key) ? e.key : null);
      if (m) { e.preventDefault(); e.stopPropagation(); press(m); }
    };
    const away = (e) => { if (!K.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('pointerdown', away, true));
    show();
    const r = K.getBoundingClientRect();
    K.style.left = Math.max(8, Math.min(window.innerWidth - r.width - 8, cx - r.width / 2)) + 'px';
    K.style.top = Math.max(8, Math.min(window.innerHeight - r.height - 8, cy + 14)) + 'px';
    K.focus();
  };

  // ---------------------------------------------------------------- modelo da tela no editor (cabeçalho, área útil, teclas)
  V.hmiTemplate = function (ctx, doc, o = {}) {
    const { W, H, TOP, BOT } = V.HMI;
    ctx.save();
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    if (o.grid) { ctx.fillStyle = 'rgba(26,30,34,.22)'; for (let y = TOP + 20; y < BOT; y += 20) for (let x = 20; x < W; x += 20) ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); }
    ctx.fillStyle = '#3f4b58'; ctx.fillRect(0, 0, W, TOP);
    T(ctx, 12, TOP / 2, (doc.page && doc.page.title) || doc.name, { bold: true, size: 15, color: '#fff', max: 190 });
    ctx.fillStyle = '#55626f'; ctx.fillRect(214, 7, 488, TOP - 14);
    T(ctx, 224, TOP / 2, 'Faixa de alarmes', { size: 12, color: '#dfe5ea' });
    T(ctx, W - 12, TOP / 2, '00:00:00', { size: 13, color: '#dfe5ea', align: 'right' });
    ctx.fillStyle = '#aeb3b9'; ctx.fillRect(0, BOT, W, H - BOT);
    ctx.fillStyle = '#8b9197'; ctx.fillRect(0, BOT, W, 1);
    const keys = V.hmiKeys(V.plcCpuOf(doc)), kw = (W - 12 - 30) / 6;
    keys.forEach((k, i) => {
      const x = 6 + i * (kw + 6), on = k.screen === doc.name;
      ctx.fillStyle = on ? '#3f4b58' : '#d6d9dd'; ctx.fillRect(x, BOT + 7, kw, H - BOT - 14);
      ctx.strokeStyle = on ? '#3f4b58' : '#8b9197'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, BOT + 7.5, kw - 1, H - BOT - 15);
      T(ctx, x + kw / 2, (BOT + H) / 2, k.f + ' ' + k.label, { size: 12, align: 'center', color: on ? '#fff' : INK, max: kw - 8 });
    });
    if (o.edit) {
      // área útil (o que o painel mostra entre o cabeçalho e as teclas)
      ctx.strokeStyle = 'rgba(37,99,235,.45)'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.strokeRect(0.5, TOP + 0.5, W - 1, BOT - TOP - 1); ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#121315'; ctx.lineWidth = 4; ctx.strokeRect(-2, -2, W + 4, H + 4);
    ctx.restore();
  };
  const EP = V.Editor.prototype, baseDP = EP.drawPage, baseRender = EP.render;
  EP.drawPage = function (ctx, pg, scale, cad) {
    if (!pg || !pg.screen) return baseDP.call(this, ctx, pg, scale, cad);
    V.hmiTemplate(ctx, this.doc, { grid: !this._tgt && this.showGrid && this.mode === 'edit', edit: !this._tgt && this.mode === 'edit' });
  };
  EP.render = function (target) { this._tgt = !!target; try { return baseRender.apply(this, arguments); } finally { this._tgt = false; } };

  // ---------------------------------------------------------------- integração com a aplicação
  A.newScreen = function (name, cpu) {
    return { name, cpu, kind: 'hmi', comps: [], wires: [], shapes: [], tags: {}, page: { format: 'HMI7', cols: 0, flSkip: true, title: name } };
  };
  A.addScreen = function () {
    if (this.ed.mode === 'sim') { this.toast('Pare a simulação para criar telas (F8).'); return; }
    const plcs = this.project.plcs, cur = this.view === 'fbd' && this.curPlc();
    const cards = this.allComps().filter((c) => V.defs[c.type] && V.defs[c.type].plcCard).map((c) => c.props.name).filter(Boolean);
    const cpu = cur ? V.plcCpuOf(cur) : plcs[0] ? V.plcCpuOf(plcs[0]) : cards[0] || 'CLP1';
    let i = V.hmiScreens(cpu).length + 1, name;
    do name = 'Tela ' + i++; while (plcs.some((p) => p.name === name));
    plcs.push(this.newScreen(name, cpu));
    this.showView('fbd', name);
    this.autosave();
    this.toast(`Tela "${name}" criada para o painel do ${cpu}.`);
  };
  // paleta própria da tela
  A.buildHmiPalette = function () {
    const box = $('#palHmi');
    if (!box) return;
    box.innerHTML = '';
    const cats = [
      { name: 'Textos e molduras', items: [['hmi_text'], ['hmi_frame']] },
      { name: 'Indicação', items: [['hmi_value', null, 'Campo de valor'], ['hmi_bar', null, 'Reservatório'], ['hmi_bar', { style: 'Barra vertical', w: 110 }, 'Barra vertical'], ['hmi_bar', { style: 'Barra horizontal', w: 260, h: 70 }, 'Barra horizontal'], ['hmi_lamp'], ['hmi_eq']] },
      { name: 'Comandos do operador', items: [['hmi_btn'], ['hmi_value', { tag: 'M2', mode: 'Entrada do operador', label: '', un: '' }, 'Campo de entrada'], ['hmi_nav']] },
      { name: 'Alarmes e tendência', items: [['hmi_alarms'], ['hmi_trend']] },
    ];
    for (const cat of cats) {
      const det = document.createElement('details');
      det.className = 'pal-cat'; det.open = true;
      det.innerHTML = `<summary>${esc(cat.name)}<span></span></summary>`;
      const grid = document.createElement('div');
      grid.className = 'pal-grid';
      for (const [t, preset, label] of cat.items) {
        const d = V.defs[t], b = document.createElement('button');
        b.className = 'pal-item'; b.dataset.type = t; b.title = label || d.name;
        b.appendChild(this.thumb(t, preset || undefined));
        b.insertAdjacentHTML('beforeend', `<span>${esc(label || d.name)}</span>`);
        b.onclick = () => {
          if (this.cur.mode === 'sim') { this.toast('Pare a simulação para editar (F8)'); return; }
          this.cur.setTool('place', t, preset || undefined);
          this.cur.cv.focus();
        };
        grid.appendChild(b);
      }
      det.appendChild(grid);
      box.appendChild(det);
    }
  };
  A.syncHmiPal = function () {
    const scr = this.view === 'fbd' && V.isHmi(this.curPlc());
    let ph = $('#palHmi');
    if (!ph) { ph = document.createElement('div'); ph.id = 'palHmi'; $('#palFbd').after(ph); this.buildHmiPalette(); }
    $('#palFbd').hidden = this.view !== 'fbd' || scr;
    ph.hidden = !scr;
  };
  const baseShow = A.showView;
  A.showView = function () { const r = baseShow.apply(this, arguments); this.syncHmiPal(); return r; };

  // sobreposição numa tela: a moldura de grupo pode conter objetos; os demais não podem se cruzar nem sair da área útil
  const baseOv = A.findOverlaps;
  A.findOverlaps = function (doc) {
    if (!V.isHmi(doc)) return baseOv.apply(this, arguments);
    const cs = doc.comps.filter((c) => V.defs[c.type] && c.type !== 'hmi_frame'), bx = cs.map((c) => V.boxOf(c)), hit = new Set();
    let n = 0;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = bx[i], b = bx[j];
      if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { hit.add(cs[i].id); hit.add(cs[j].id); n++; }
    }
    for (const c of doc.comps) { const b = V.defs[c.type] && V.boxOf(c); if (b && (b[0] < 0 || b[2] > V.HMI.W || b[1] < V.HMI.TOP || b[3] > V.HMI.BOT)) { hit.add(c.id); n++; } }
    return { hit, n, nb: 0, nt: 0, texts: [] };
  };

  // propriedades com nada selecionado numa tela
  const basePlcInfo = A.renderPlcInfo;
  A.renderPlcInfo = function () {
    const doc = this.fbd.doc;
    if (!V.isHmi(doc)) return basePlcInfo.apply(this, arguments);
    const cpu = V.plcCpuOf(doc), screens = V.hmiScreens(cpu), k = V.hmiKeys(cpu).find((x) => x.screen === doc.name);
    const cpus = [...new Set([...this.project.plcs.map((p) => V.plcCpuOf(p)), ...this.allComps().filter((c) => V.defs[c.type] && V.defs[c.type].plcCard).map((c) => c.props.name).filter(Boolean)])].sort();
    const io = this.plcIO(cpu), tags = this.cpuTags(cpu);
    const ms = io.m.filter((t) => !io.a.includes(t));
    $('#props').innerHTML = `<h3>${esc(doc.name)}</h3><div class="sub">${doc.comps.length} objeto(s) · tela 800 × 480 do painel 7″ do ${esc(cpu)}</div>
      <label>Nome da tela (aba e tecla do painel)</label><input type="text" id="scrName" value="${esc(doc.name)}" spellcheck="false">
      <label>Título no cabeçalho da tela</label><input type="text" id="scrTitle" value="${esc(doc.page.title || '')}" placeholder="${esc(doc.name)}">
      <label>CLP (CPU) do painel</label><select id="scrCpu">${cpus.map((c) => `<option ${c === cpu ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <div class="note">${k ? `No painel, esta tela abre pela tecla <b>${k.f}</b>.` : 'Só as 4 primeiras telas do CLP têm tecla F: abra esta por um <b>Botão de troca de tela</b>.'} Ordem das telas: ${screens.map((p) => esc(p.name)).join(' · ')} (para mudar a ordem: botão direito na aba → Mover).</div>
      <div class="row"><button class="btn danger" id="scrDel">Excluir tela</button></div>
      <div class="note"><b>Como montar a tela</b><ol class="tips">
        <li>Escolha um objeto na paleta e clique na tela, dentro da área tracejada (o cabeçalho e as teclas são do painel).</li>
        <li>Cada objeto lê um endereço do ${esc(cpu)}: DI, DO, AI, AQ, marcador ou alarme.</li>
        <li>Botões e campos de entrada escrevem em <b>marcadores</b>; o programa os lê com <b>Ler marcador</b> ou <b>Ler valor analógico</b>.</li>
        <li>Na simulação (F5), clique na CPU no esquema ou em <b>Painéis → CLP</b> para operar a tela.</li>
      </ol></div>
      ${ms.length ? `<label>Marcadores do ${esc(cpu)}</label><table class="io">${ms.map((t) => `<tr><td><b>${esc(t)}</b></td><td>${esc(tags[t] || '')}</td></tr>`).join('')}</table>` : ''}`;
    $('#scrName').onchange = (e) => this.renamePlc(e.target.value);
    $('#scrTitle').onchange = (e) => { this.fbd.edit(() => { doc.page.title = e.target.value.trim(); }); };
    $('#scrCpu').onchange = (e) => { this.fbd.edit(() => { doc.cpu = e.target.value; }); this.renderTabs(); this.renderPlcInfo(); };
    $('#scrDel').onclick = () => {
      if (!confirm(`Excluir a tela "${doc.name}"?`)) return;
      this.project.plcs = this.project.plcs.filter((p) => p !== doc);
      this.showView('el');
      this.autosave();
    };
  };
  // renomear uma tela atualiza os botões de troca de tela que apontam para ela
  const fixNav = (old, nv) => { if (!old || !nv || old === nv) return; for (const p of A.project.plcs) if (V.isHmi(p)) for (const c of p.comps) if (c.type === 'hmi_nav' && c.props.to === old) c.props.to = nv; };
  const baseRenPlc = A.renamePlc;
  A.renamePlc = function (nv) { const old = this.plcName; const r = baseRenPlc.apply(this, arguments); if (this.plcName !== old) fixNav(old, this.plcName); return r; };
  const baseRenTab = A.renameTab;
  A.renameTab = function (item) { const old = item && item.obj && item.obj.name; const r = baseRenTab.apply(this, arguments); if (item && item.kind !== 'sheet') fixNav(old, item.obj.name); return r; };

  // editor da tela em simulação: tocar nos objetos opera o CLP (como no painel)
  const hookSim = () => {
    const fb = A.fbd;
    if (!fb || !fb.sim || fb.sim._hmi) return;
    const sim = fb.sim, bp = sim.press, br = sim.release;
    sim._hmi = true;
    const ui = (e) => ({
      nav: (name) => A.showView('fbd', name),
      toast: (s) => A.toast(s),
      keypad: (o) => { const r = fb.cv.getBoundingClientRect(); V.hmiKeypad(r.left + fb.mouse.x, r.top + fb.mouse.y, o); },
    });
    sim.press = function (c, btn) {
      const d = V.defs[c.type];
      if (d && d.hmi) { const st = this.S; return btn === 0 && V.hmiAct(c, 'down', { x: fb.mouse.wx - c.x, y: fb.mouse.wy - c.y }, ui(), st); }
      return bp.apply(this, arguments);
    };
    sim.release = function (c) {
      const d = V.defs[c.type];
      if (d && d.hmi) { V.hmiAct(c, 'up', { x: 0, y: 0 }, ui(), this.S); return; }
      return br.apply(this, arguments);
    };
  };
  const baseSetup = A.setupFbd;
  A.setupFbd = function () { const r = baseSetup.apply(this, arguments); hookSim(); return r; };
  hookSim();
})();
