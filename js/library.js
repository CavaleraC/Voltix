/* Voltix — biblioteca de componentes (símbolos IEC desenhados do zero) */
(function () {
  const V = window.Voltix;
  const D = (V.defs = {});
  V.cats = [];
  V.families = {}; // família de contatos → [{form, type}]
  const PI = Math.PI;

  const cat = (id, name) => V.cats.push({ id, name, types: [] });
  const def = (d) => {
    d.props = Object.assign({ name: '' }, d.props || {});
    d.fields = d.fields || [];
    D[d.type] = d;
    const c = V.cats.find((k) => k.id === d.cat);
    if (c && !d.hidden) c.types.push(d.type);
  };
  V.dev = (S, c) => S.dev[c.id] || (S.dev[c.id] = { on: true, blown: false });
  V.defineComp = def;

  cat('src', 'Alimentação');
  cat('prot', 'Fusíveis, disjuntores e seccionadoras');
  cat('kont', 'Contatores e contatos auxiliares');
  cat('timed', 'Contatos temporizados');
  cat('btn', 'Botões');
  cat('sel', 'Chaves seletoras e comutadoras');
  cat('sens', 'Fins de curso e sensores');
  cat('coil', 'Bobinas, relés e temporizadores');
  cat('sig', 'Sinalização');
  cat('motor', 'Motores');
  cat('pow', 'Potência');
  cat('inst', 'TC, TP e média tensão');
  cat('plc', 'CLP — CPU e cartões de E/S');
  cat('conn', 'Conexões e desenho');

  const nameLabel = (g, x, y) => g.text(x, y, g.c.props.name || '', { bold: true, size: 12 });
  const small = (g, x, y, s) => g.text(x, y, s, { size: 7.5, color: '#555' });

  // ======================= ALIMENTAÇÃO =======================
  // Fontes: "sistema" separa fontes independentes (ex.: TR-A e TR-B). Na simulação, clique para desligar/religar a fonte.
  function srcDef(type, name, labels, pots) {
    const dc = pots.some((p) => p.includes('@')), live = dc || pots.some((p) => V.PHASES.includes(p));
    const three = pots.filter((p) => V.PHASES.includes(p)).length > 1;
    def({
      type, cat: 'src', name, noName: true, isSource: true, interact: 'toggle',
      props: Object.assign(live ? { sys: '', vn: '', vnU: dc ? 'V' : three ? 'kV' : 'V' } : { sys: '' }, three ? { scc: '', sccU: 'kA' } : {}),
      fields: [{ key: 'sys', label: dc ? 'Identificação da fonte CC (ex.: F1)' : 'Sistema / origem (ex.: TR-A)', type: 'text' },
        ...(live ? [{ key: 'vn', type: 'volt', units: dc ? ['V', 'mV', 'kV'] : ['V', 'kV', 'MV'],
          label: dc ? 'Tensão nominal CC (vazio = não definida)' : three ? 'Tensão nominal entre fases (vazio = não definida; fase-neutro = ÷√3)' : 'Tensão nominal fase-neutro (vazio = não definida)' }] : []),
        ...(three ? [{ key: 'scc', type: 'volt', units: ['kA', 'MVA'], placeholder: '10 kA', label: 'Nível de curto-circuito trifásico no ponto (vazio = 10 kA) — corrente das faltas' }] : [])],
      terms: labels.map((l, i) => [i * 20, 20, l]),
      box: (c) => [-8, c.props.sys || c.props.vn ? -24 : -14, (labels.length - 1) * 20 + 8, 22],
      draw(g) {
        const off = g.S && V.dev(g.S, g.c).off;
        labels.forEach((l, i) => {
          const x = i * 20;
          g.line(x, 7, x, 20);
          g.circle(x, 4, 3, g.S && !off ? V.potColor(pots[i]) : null);
          g.text(x, -7, l, { align: 'center', size: 9, bold: true, role: 'aux', color: off ? '#9aa3ad' : V.potColor(pots[i]) });
        });
        const w = (labels.length - 1) * 20;
        const vv = V.voltOf(g.c.props, 'vn'), vt = vv ? V.fmtVolt(vv.v) + (dc ? 'cc' : '') : '';
        // só a tensão identificando a fonte: escreve uma vez (no negativo, "0 Vcc")
        const tag = dc && vt && String(g.c.props.sys || vt).replace(/[\s+]|cc$/gi, '').toUpperCase() === vt.replace(/\s|cc$/gi, '').toUpperCase() ? (type === 'src_m' ? '0 Vcc' : vt) : [g.c.props.sys, vt].filter(Boolean).join(' - ');
        if (tag) g.text(w / 2, -19, tag, { align: 'center', size: 8, bold: true, color: '#334155' });
        if (off) { g.color('#dc2626'); g.line(-6, -2, w + 6, 10); g.line(-6, 10, w + 6, -2); g.color(null); }
      },
      sources(c, S) {
        if (S && V.dev(S, c).off) return {};
        // sem "sistema", a própria tensão nominal separa as fontes: níveis diferentes unidos = erro
        const pv = V.voltOf(c.props, 'vn'), s = (c.props.sys || '').trim() || (pv ? V.fmtVolt(pv.v) + (dc ? 'cc' : '') : ''), m = {};
        pots.forEach((p, i) => (m[i] = p.includes('@') ? p.replace('@dc', '@' + (s || 'dc')) : s ? p + '~' + s : p));
        if (pv && S && S.vl) {
          const a = pv.v, b = pv.v2;
          if (dc) S.vl['@' + (s || 'dc')] = { v: a, dc: true };
          else if (three) {
            const sc = parseFloat(String(c.props.scc || '').replace(',', '.')) || 0;
            const ik3 = sc > 0 ? (c.props.sccU === 'MVA' ? (sc * 1e6) / (Math.sqrt(3) * a) : sc * 1000) : 10000;
            S.vl[s] = { vll: a, vln: b || a / Math.sqrt(3), ik3 };
          }
          else { const vln = b || a; S.vl[s] = { vln, vll: vln * Math.sqrt(3) }; }
        }
        return m;
      },
      toggle(c, S) { const d = V.dev(S, c); d.off = !d.off; },
    });
  }
  srcDef('src_3pnpe', 'Rede 3F + N + PE', ['L1', 'L2', 'L3', 'N', 'PE'], ['L1', 'L2', 'L3', 'N', 'PE']);
  srcDef('src_3pn', 'Rede 3F + N', ['L1', 'L2', 'L3', 'N'], ['L1', 'L2', 'L3', 'N']);
  srcDef('src_3p', 'Rede 3F', ['L1', 'L2', 'L3'], ['L1', 'L2', 'L3']);
  srcDef('src_1npe', 'Rede F + N + PE', ['L', 'N', 'PE'], ['L1', 'N', 'PE']);
  srcDef('src_1n', 'Rede F + N', ['L', 'N'], ['L1', 'N']);
  srcDef('src_l', 'Fase (L)', ['L'], ['L1']);
  srcDef('src_n', 'Neutro (N)', ['N'], ['N']);
  srcDef('src_pe', 'Terra (PE)', ['PE'], ['PE']);
  srcDef('src_dc', 'Fonte CC (+ / −)', ['+', '−'], ['+@dc', '-@dc']);
  srcDef('src_p', 'Positivo CC (+)', ['+'], ['+@dc']);
  srcDef('src_m', 'Negativo CC (−)', ['−'], ['-@dc']);

  // ======================= PRIMITIVAS DE CONTATO =======================
  // Contato vertical na coluna x, terminais em y=0 e y=60
  function contact(g, x, kind, closed) {
    g.line(x, 0, x, 20);
    g.line(x, 40, x, 60);
    if (kind === 'no') closed ? g.line(x, 40, x - 2, 19) : g.line(x, 40, x - 12, 21);
    else { g.line(x, 20, x + 8, 20); closed ? g.line(x, 40, x + 9, 17) : g.line(x, 40, x - 9, 22); }
  }
  const bladeX = (x, kind, closed) => (kind === 'no' ? (closed ? x - 1 : x - 6) : closed ? x + 4 : x - 4);
  function link(g, x0, x1) { g.dash(true); g.line(x0, 30, x1, 30); g.dash(false); }
  const diamond = (g) => g.lines([[-26, 22], [-18, 30], [-26, 38], [-34, 30]], true);
  const roundAct = (g, s) => { g.circle(-25, 30, 7); g.text(-25, 30, s, { align: 'center', size: 8, bold: true, plain: false }); };

  const deco = {
    push(g, bx) { link(g, bx, -20); g.line(-20, 24, -20, 36); g.line(-20, 24, -16, 24); g.line(-20, 36, -16, 36); },
    mushroom(g, bx) { link(g, bx, -18); g.arc(-18, 30, 7, PI / 2, (3 * PI) / 2); g.line(-18, 23, -18, 37); },
    rotary(g, bx) { link(g, bx, -18); g.lines([[-24, 24], [-18, 24], [-18, 36], [-12, 36]]); },
    limit(g, bx) { link(g, bx, -18); g.lines([[-18, 24], [-26, 30], [-18, 36]], true); },
    sensor(g, bx) { link(g, bx, -18); diamond(g); g.line(-30, 30, -22, 30); },
    capac(g, bx) { link(g, bx, -18); diamond(g); g.line(-28, 26, -28, 34); g.line(-24, 26, -24, 34); },
    magnet(g, bx) { link(g, bx, -18); diamond(g); g.rect(-29, 27, 6, 6); },
    optic(g, bx) { link(g, bx, -18); diamond(g); g.line(-31, 27, -23, 33); g.lines([[-26, 33], [-23, 33], [-23, 30]]); },
    pressure(g, bx) { link(g, bx, -18); roundAct(g, 'P'); },
    vacuum(g, bx) { link(g, bx, -18); roundAct(g, 'V'); },
    thermo(g, bx) { link(g, bx, -18); roundAct(g, 'θ'); },
    thermal(g, bx) { link(g, bx, -18); g.lines([[-30, 26], [-26, 26], [-26, 34], [-22, 34], [-22, 26], [-18, 26]]); },
    ton(g, bx) { link(g, bx, -16); g.arc(-22, 30, 6, -PI / 2, PI / 2); g.line(-22, 24, -22, 36); },
    tof(g, bx) { link(g, bx, -16); g.arc(-16, 30, 6, PI / 2, (3 * PI) / 2); g.line(-16, 24, -16, 36); },
    tonof(g, bx) { link(g, bx, -16); g.line(-26, 24, -26, 36); g.arc(-32, 30, 6, -PI / 2, PI / 2); g.arc(-20, 30, 6, PI / 2, (3 * PI) / 2); },
  };

  // Desenha um contato de uma família numa das formas: no, nc, nonc (NA+NF), co (comutador)
  const FORM_NAME = (V.FORM_NAME = { no: 'NA', nc: 'NF', nonc: 'NA + NF', co: 'comutador' });
  function drawForm(g, form, act, dk, n) {
    if (form === 'no' || form === 'nc') {
      const cl = form === 'no' ? act : !act;
      contact(g, 0, form, cl);
      if (dk) deco[dk](g, bladeX(0, form, cl));
      small(g, 5, 5, n[0]); small(g, 5, 55, n[1]);
      nameLabel(g, 14, 30);
    } else if (form === 'nonc') {
      contact(g, 0, 'no', act);
      contact(g, 20, 'nc', !act);
      link(g, bladeX(0, 'no', act), bladeX(20, 'nc', !act));
      if (dk) deco[dk](g, bladeX(0, 'no', act));
      small(g, 4, 5, n[0]); small(g, 4, 55, n[1]); small(g, 24, 5, n[2]); small(g, 24, 55, n[3]);
      nameLabel(g, 34, 30);
    } else {
      // comutador: NF em (0,0), NA em (20,0), comum em (0,60)
      g.line(0, 0, 0, 20); g.line(0, 20, 7, 20);
      g.line(20, 0, 20, 22);
      g.line(0, 40, 0, 60);
      act ? g.line(0, 40, 19, 23) : g.line(0, 40, 9, 17);
      if (dk) deco[dk](g, act ? 11 : 4);
      small(g, -9, 5, n[0]); small(g, 24, 5, n[1]); small(g, 4, 55, n[2]);
      nameLabel(g, 30, 30);
    }
  }
  const FORM_TERMS = {
    no: (n) => [[0, 0, n[0]], [0, 60, n[1]]],
    nc: (n) => [[0, 0, n[0]], [0, 60, n[1]]],
    nonc: (n) => [[0, 0, n[0]], [0, 60, n[1]], [20, 0, n[2]], [20, 60, n[3]]],
    co: (n) => [[0, 0, n[0]], [20, 0, n[1]], [0, 60, n[2]]],
  };
  const FORM_BOX = { no: [-36, -2, 12, 62], nc: [-36, -2, 12, 62], nonc: [-36, -2, 30, 62], co: [-36, -2, 24, 62] };
  const formConduct = (form, act) =>
    form === 'no' ? (act ? [[0, 1]] : []) : form === 'nc' ? (act ? [] : [[0, 1]]) : form === 'nonc' ? (act ? [[0, 1]] : [[2, 3]]) : act ? [[2, 1]] : [[2, 0]];

  // Numeração padrão dos bornes por tipo de família
  const NUMS = {
    aux: { no: ['13', '14'], nc: ['21', '22'], nonc: ['13', '14', '21', '22'], co: ['12', '14', '11'] },
    timed: { no: ['67', '68'], nc: ['55', '56'], nonc: ['67', '68', '55', '56'], co: ['16', '18', '15'] },
    therm: { no: ['97', '98'], nc: ['95', '96'], nonc: ['97', '98', '95', '96'], co: ['96', '98', '95'] },
    cmd: { no: ['13', '14'], nc: ['11', '12'], nonc: ['13', '14', '21', '22'], co: ['12', '14', '11'] },
    sens: { no: ['BN', 'BK'], nc: ['BN', 'BK'], nonc: ['1', '4', '1', '2'], co: ['2', '4', '1'] },
  };

  const coilOn = (c, S) => !!S.coil[c.props.name];
  const timerOut = (c, S) => !!(S.timer[c.props.name] && S.timer[c.props.name].out);
  const man = (c, S) => !!S.manual[c.props.name];
  const therm = (c, S) => !!S.thermal[c.props.name];

  // Gera os tipos de uma família de contatos
  function family(o) {
    V.families[o.id] = [];
    for (const form of o.forms || ['no', 'nc', 'nonc', 'co']) {
      const type = (o.alias && o.alias[form]) || o.id + '_' + form;
      const n = NUMS[o.nums][form];
      V.families[o.id].push({ form, type });
      def({
        type, cat: o.cat, family: o.id, form,
        name: `${o.name} ${FORM_NAME[form]}`,
        prefix: o.prefix, link: o.link, interact: o.interact,
        terms: FORM_TERMS[form](n), box: FORM_BOX[form],
        draw(g) { drawForm(g, form, g.S ? o.act(g.c, g.S) : false, o.deco, n); },
        conduct(c, S) { return formConduct(form, o.act(c, S)); },
        toggle: o.interact === 'toggle' ? (c, S) => { S.manual[c.props.name] = !S.manual[c.props.name]; } : undefined,
      });
    }
  }

  // ======================= CONTATORES E CONTATOS AUXILIARES =======================
  // Intertravamento mecânico: propriedade do contator (com qual outro contator ele é travado)
  const ILOCK = { key: 'ilock', label: 'Intertravamento mecânico com (contator)', type: 'coilref' };
  const ilockMark = (g, x, y) => { if (g.c.props.ilock) g.text(x, y, '▽ ' + g.c.props.ilock, { size: 8, color: '#475569' }); };
  function kmDef(type, name, poles, aux) {
    const xs = [...Array(poles).keys()].map((i) => i * 20);
    const tops = xs.map((_, i) => String(2 * i + 1)), bots = xs.map((_, i) => String(2 * i + 2));
    const ax = poles * 20;
    const terms = [...xs.map((x, i) => [x, 0, tops[i]]), ...xs.map((x, i) => [x, 60, bots[i]])];
    if (aux) terms.push([ax, 0, '13'], [ax, 60, '14']);
    const last = aux ? ax : xs[xs.length - 1];
    def({
      type, cat: 'kont', name, prefix: 'K', link: 'coil', terms, box: [-14, -2, last + 6, 62],
      props: { ilock: '', ith: '' }, fields: [{ key: 'ith', label: 'Corrente nominal (A) — aparece junto ao nome', type: 'number', min: 1 }, ILOCK],
      draw(g) {
        const cl = g.S ? coilOn(g.c, g.S) : false, In = +g.c.props.ith;
        if (In) g.text(last + 12, 43, `${poles}P - ${V.fmtNum(In)} A`, { size: 7.5, role: 'aux', color: '#555' });
        ilockMark(g, last + (In ? 22 : 12), In ? 55 : 44);
        xs.forEach((x, i) => { contact(g, x, 'no', cl); g.arc(x, 20, 3, 0, PI); small(g, x + 4, 5, tops[i]); small(g, x + 4, 55, bots[i]); });
        if (aux) { contact(g, ax, 'no', cl); small(g, ax + 4, 5, '13'); small(g, ax + 4, 55, '14'); }
        if (last > 0) link(g, bladeX(0, 'no', cl), bladeX(last, 'no', cl));
        nameLabel(g, last + 12, 30);
      },
      conduct(c, S) {
        if (!coilOn(c, S)) return [];
        const r = xs.map((_, i) => [i, i + poles]);
        if (aux) r.push([2 * poles, 2 * poles + 1]);
        return r;
      },
    });
  }
  kmDef('km1', 'Contator unipolar (contato principal)', 1);
  kmDef('km2', 'Contator bipolar', 2);
  kmDef('km3', 'Contator tripolar', 3);
  kmDef('km4', 'Contator tetrapolar', 4);
  kmDef('km3a', 'Contator tripolar + auxiliar 13-14', 3, true);

  family({ id: 'cont', cat: 'kont', name: 'Contato auxiliar', prefix: 'K', link: 'coil', nums: 'aux', act: coilOn });

  def({
    type: 'interlock', cat: 'kont', name: 'Intertravamento mecânico (antigo)', noName: true, hidden: true,
    props: { a: 'K1', b: 'K2' },
    fields: [{ key: 'a', label: 'Contator A', type: 'text' }, { key: 'b', label: 'Contator B', type: 'text' }],
    terms: [], box: [-34, -10, 34, 10],
    draw(g) {
      g.dash(true); g.line(-30, 0, -8, 0); g.line(8, 0, 30, 0); g.dash(false);
      g.lines([[-8, -6], [0, 6], [8, -6]], true);
      g.text(-32, -7, g.c.props.a, { size: 8, align: 'center' }); g.text(32, -7, g.c.props.b, { size: 8, align: 'center' });
    },
  });

  // ======================= CONTATOS TEMPORIZADOS =======================
  family({ id: 'ton', cat: 'timed', name: 'Contato retardo na ligação', prefix: 'KT', link: 'timer', nums: 'timed', deco: 'ton', act: timerOut });
  family({ id: 'tof', cat: 'timed', name: 'Contato retardo no desligamento', prefix: 'KT', link: 'timer', nums: 'timed', deco: 'tof', act: timerOut });
  family({ id: 'tonof', cat: 'timed', name: 'Contato retardo lig./deslig.', prefix: 'KT', link: 'timer', nums: 'timed', deco: 'tonof', act: timerOut });

  // ======================= BOTÕES =======================
  def({
    type: 'pb_head', cat: 'btn', name: 'Acionador de botão (só o cabeçote)', prefix: 'S', link: 'manual', interact: 'momentary',
    terms: [], box: [-14, 18, 14, 42],
    draw(g) {
      const p = g.S && man(g.c, g.S);
      g.line(-10, 24, -10, 36); g.line(-10, 24, -6, 24); g.line(-10, 36, -6, 36);
      g.dash(true); g.line(-10, 30, 10, 30); g.dash(false);
      if (p) g.circle(-12, 30, 2, '#16a34a');
      nameLabel(g, 14, 30);
    },
  });
  family({ id: 'pb', cat: 'btn', name: 'Botão pulsador', prefix: 'S', link: 'manual', interact: 'momentary', nums: 'cmd', deco: 'push', act: man });
  family({ id: 'mush', cat: 'btn', name: 'Botão cogumelo (emergência, com trava)', prefix: 'S', link: 'manual', interact: 'toggle', nums: 'cmd', deco: 'mushroom', act: man, alias: { nc: 'estop' } });

  // ======================= CHAVES SELETORAS E COMUTADORAS =======================
  family({ id: 'sel', cat: 'sel', name: 'Chave seletora 2 posições', prefix: 'S', link: 'manual', interact: 'toggle', nums: 'cmd', deco: 'rotary', act: man });

  // Comutador multiposição: posições exibidas como texto; clique esq./dir. gira
  function dialDef(type, name, labels, contactsFor) {
    const n = contactsFor.length; // nº de contatos
    const xs = [...Array(n).keys()].map((i) => i * 20);
    const terms = [];
    xs.forEach((x, i) => terms.push([x, 0, `${i + 1}3`], [x, 60, `${i + 1}4`]));
    def({
      type, cat: 'sel', name, prefix: 'S', link: 'dial', dialLabels: labels, dialCenter: xs[n - 1] / 2,
      terms, box: [-30, -12, xs[n - 1] + 10, 62],
      draw(g) {
        const pos = g.S ? V.dialPos(g.S, g.c) : -1;
        xs.forEach((x, i) => {
          const cl = contactsFor[i] === pos;
          contact(g, x, 'no', cl);
          small(g, x + 4, 5, terms[2 * i][2]); small(g, x + 4, 55, terms[2 * i + 1][2]);
          g.text(x - 1, -7, labels[contactsFor[i]], { size: 7, align: 'center', color: '#a15c00', bold: true });
        });
        link(g, -18, bladeX(xs[n - 1], 'no', false));
        g.lines([[-24, 24], [-18, 24], [-18, 36], [-12, 36]]);
        nameLabel(g, xs[n - 1] + 12, 24);
        const txt = g.S ? 'pos. ' + labels[pos] : labels.join('-');
        g.text(xs[n - 1] + 12, 38, txt, { size: 8, color: '#a15c00' });
      },
      conduct(c, S) {
        const pos = V.dialPos(S, c);
        const r = [];
        contactsFor.forEach((p, i) => { if (p === pos) r.push([2 * i, 2 * i + 1]); });
        return r;
      },
      dial(c, S, dir) {
        const k = c.props.name, cur = V.dialPos(S, c);
        S.dial[k] = Math.max(0, Math.min(labels.length - 1, cur + dir));
      },
    });
  }
  V.dialPos = (S, c) => {
    const d = D[c.type];
    const k = c.props.name;
    if (S.dial[k] === undefined) S.dial[k] = d.dialLabels.indexOf('0') >= 0 ? d.dialLabels.indexOf('0') : 0;
    return S.dial[k];
  };
  // posições em ordem no "mostrador": I à esquerda, II à direita
  dialDef('sel102', 'Comutadora 1-0-2 (I-0-II)', ['I', '0', 'II'], [0, 2]);
  dialDef('sel123', 'Comutadora 3 posições (I-II-III)', ['I', 'II', 'III'], [0, 1, 2]);
  dialDef('sel10', 'Comutadora 0-1 (2 posições)', ['0', 'I'], [1]);

  // Seletora 1-0-2 com borne comum (símbolo no padrão do CADe SIMU):
  // acionamento rotativo com "I -0 -II", lâmina presa no borne 1, saídas 2 (esquerda) e 3 (direita) com gancho.
  // Posição I liga 1→2, posição 0 abre, posição II liga 1→3.
  def({
    type: 'sel102c', cat: 'sel', name: 'Seletora 1-0-2 com comum (I-0-II)', prefix: 'S', link: 'dial', dialLabels: ['I', '0', 'II'], dialCenter: 0,
    terms: [[0, 0, '1'], [-10, 60, '2'], [10, 60, '3']], box: [-50, -2, 22, 62],
    draw(g) {
      const pos = g.S ? V.dialPos(g.S, g.c) : 1;
      const tip = pos === 0 ? [-7, 44] : pos === 2 ? [7, 44] : [0, 47];
      g.line(0, 0, 0, 16);
      g.line(0, 16, tip[0], tip[1]);
      g.line(-10, 60, -10, 44); g.line(-10, 44, -5, 44);
      g.line(10, 60, 10, 44); g.line(10, 44, 5, 44);
      // acionamento rotativo e ligação mecânica
      g.lines([[-46, 36], [-40, 36], [-40, 24], [-34, 24]]);
      g.line(-40, 30, -36, 30);
      g.dash(true); g.line(-32, 30, (tip[0] * 14) / (tip[1] - 16) - 1, 30); g.dash(false);
      g.text(-38, 12, 'I -0 -II', { size: 8, align: 'center' });
      g.text(-50, 30, g.c.props.name, { size: 12, bold: true, align: 'right' });
      g.text(4, 6, '1', { size: 9 }); g.text(-7, 55, '2', { size: 9 }); g.text(13, 55, '3', { size: 9 });
      if (g.S) g.text(-38, 48, 'pos. ' + ['I', '0', 'II'][pos], { size: 8, bold: true, align: 'center', color: '#a15c00' });
    },
    conduct(c, S) { const pos = V.dialPos(S, c); return pos === 0 ? [[0, 1]] : pos === 2 ? [[0, 2]] : []; },
    dial(c, S, dir) { S.dial[c.props.name] = Math.max(0, Math.min(2, V.dialPos(S, c) + dir)); },
  });

  def({
    type: 'sw_cross', cat: 'sel', name: 'Comutador de cruzamento (intermediário)', prefix: 'S', link: 'manual', interact: 'toggle',
    terms: [[0, 0, '1'], [20, 0, '3'], [0, 60, '2'], [20, 60, '4']], box: [-30, -2, 26, 62],
    draw(g) {
      const x = g.S && man(g.c, g.S);
      g.line(0, 0, 0, 18); g.line(20, 0, 20, 18); g.line(0, 42, 0, 60); g.line(20, 42, 20, 60);
      if (x) { g.line(0, 42, 20, 18); g.line(20, 42, 0, 18); } else { g.line(0, 42, -2, 18); g.line(20, 42, 18, 18); }
      link(g, -18, 0);
      g.lines([[-24, 24], [-18, 24], [-18, 36], [-12, 36]]);
      ['1', '3'].forEach((s, i) => small(g, i * 20 + 4, 5, s)); ['2', '4'].forEach((s, i) => small(g, i * 20 + 4, 55, s));
      nameLabel(g, 30, 30);
    },
    conduct(c, S) { return man(c, S) ? [[0, 3], [1, 2]] : [[0, 2], [1, 3]]; },
    toggle(c, S) { S.manual[c.props.name] = !S.manual[c.props.name]; },
  });

  // ======================= FINS DE CURSO E SENSORES =======================
  family({ id: 'ls', cat: 'sens', name: 'Fim de curso', prefix: 'B', link: 'manual', interact: 'toggle', nums: 'cmd', deco: 'limit', act: man });
  family({
    id: 'brk', cat: 'kont', name: 'Contato auxiliar de disjuntor (desligado/disparado)', prefix: 'Q', link: 'breaker', nums: 'therm', deco: 'thermal',
    act: (c, S) => !!(S.brkOff && S.brkOff[c.props.name]), forms: ['no', 'nc'],
  });
  family({ id: 'th', cat: 'sens', name: 'Contato do relé térmico', prefix: 'F', link: 'thermal', nums: 'therm', deco: 'thermal', act: therm });
  const sensor = (id, name, dk) => family({ id, cat: 'sens', name, prefix: 'B', link: 'manual', interact: 'toggle', nums: 'sens', deco: dk, act: man, forms: ['no', 'nc'] });
  sensor('sen', 'Sensor indutivo', 'sensor');
  sensor('cap', 'Sensor capacitivo', 'capac');
  sensor('mag', 'Sensor magnético', 'magnet');
  sensor('opt', 'Barreira óptica receptor', 'optic');
  sensor('press', 'Pressostato', 'pressure');
  sensor('vac', 'Vacuostato', 'vacuum');
  sensor('tstat', 'Termostato', 'thermo');

  // ======================= BOBINAS, RELÉS E TEMPORIZADORES =======================
  const coilBox = (g, x, y, on, inner) => {
    g.rect(x - 10, y, 20, 14, on ? '#ffc93c' : null);
    if (inner) inner(g, x, y);
  };
  function coilDef(type, name, prefix, opt = {}) {
    const fields = [];
    const props = {};
    if (opt.timer || opt.flasher) { props.t = opt.flasher ? 1 : 3; fields.push({ key: 't', label: opt.timer === 'tonof' ? 'Retardo na ligação (s)' : opt.flasher ? 'Meio período (s)' : 'Tempo (s)', type: 'number', step: 0.1, min: 0 }); }
    if (opt.timer === 'tonof') { props.t2 = 3; fields.push({ key: 't2', label: 'Retardo no desligamento (s)', type: 'number', step: 0.1, min: 0 }); }
    if (opt.ilock) { props.ilock = ''; fields.push(ILOCK); }
    def({
      type, cat: 'coil', name, prefix, coil: true, timer: opt.timer, flasher: opt.flasher, relay: opt.relay,
      props, fields,
      terms: [[0, 0, 'A1'], [0, 40, 'A2']], box: [-30, -2, 12, 42], loads: [[0, 1]],
      draw(g) {
        const on = g.on && g.on.on;
        g.line(0, 0, 0, 13); g.line(0, 27, 0, 40);
        coilBox(g, 0, 13, on, opt.inner);
        small(g, 4, 6, 'A1'); small(g, 4, 34, 'A2');
        nameLabel(g, 14, 20);
        if (opt.ilock) ilockMark(g, 14, 33);
        if (opt.timer || opt.flasher) {
          let s = (+g.c.props.t || 0) + ' s';
          if (opt.timer === 'tonof') s = `${+g.c.props.t || 0}/${+g.c.props.t2 || 0} s`;
          const tm = g.S && g.S.timer[g.c.props.name];
          if (opt.timer && tm && tm.acc > 0) s = tm.acc.toFixed(1) + ' s';
          g.text(-14, 20, s, { size: 8, align: 'right', color: '#a15c00' });
        }
        if (opt.relay && g.S && g.S.coil[g.c.props.name] && !on) g.text(14, 33, 'retido', { size: 7, color: '#a15c00' });
      },
    });
  }
  coilDef('coil', 'Bobina de contator / relé', 'K', { ilock: true });
  coilDef('coil_ton', 'Temporizador retardo na ligação', 'KT', { timer: 'ton', inner: (g, x, y) => g.rect(x - 10, y, 6, 14, '#333') });
  coilDef('coil_tof', 'Temporizador retardo no desligamento', 'KT', { timer: 'tof', inner: (g, x, y) => { g.rect(x - 10, y, 6, 14); g.line(x - 10, y, x - 4, y + 14); g.line(x - 4, y, x - 10, y + 14); } });
  coilDef('coil_tonof', 'Temporizador retardo lig. e deslig.', 'KT', { timer: 'tonof', inner: (g, x, y) => { g.rect(x - 10, y, 6, 14, '#333'); g.rect(x + 4, y, 6, 14); g.line(x + 4, y, x + 10, y + 14); } });
  coilDef('coil_valve', 'Bobina de eletroválvula', 'Y', { inner: (g, x, y) => g.line(x - 6, y + 14, x + 6, y) });
  coilDef('flasher', 'Relé intermitente (pisca)', 'K', {
    flasher: true,
    inner: (g, x, y) => g.lines([[x - 7, y + 10], [x - 4, y + 10], [x - 4, y + 4], [x, y + 4], [x, y + 10], [x + 4, y + 10], [x + 4, y + 4], [x + 7, y + 4]]),
    relay: (c, S, info) => !!info && !!(S.flash[c.props.name] ? S.flash[c.props.name].ph : true),
  });
  coilDef('tele', 'Telerruptor (relé de impulso)', 'K', {
    inner: (g, x, y) => g.lines([[x - 6, y + 10], [x - 2, y + 10], [x - 2, y + 4], [x + 2, y + 4], [x + 2, y + 10], [x + 6, y + 10]]),
    relay: (c, S, info) => {
      const on = !!info, k = c.props.name;
      const st = S.tele[c.id] || (S.tele[c.id] = { prev: false });
      if (on && !st.prev) S.latch[k] = !S.latch[k];
      st.prev = on;
      return !!S.latch[k];
    },
  });
  def({
    type: 'rm3n', cat: 'coil', name: 'Relé de monitoramento 3F+N', prefix: 'RM', coil: true, monitor3: true,
    terms: [[0, 0, 'L1'], [20, 0, 'L2'], [40, 0, 'L3'], [60, 0, 'N']], box: [-10, -2, 130, 52],
    draw(g) {
      const ok = g.on && g.on.on, bad = g.on && g.on.fault;
      for (const x of [0, 20, 40, 60]) g.line(x, 0, x, 10);
      ['L1', 'L2', 'L3', 'N'].forEach((s, i) => small(g, i * 20 + 3, 5, s));
      g.rect(-10, 10, 140, 40, ok ? '#dcfce7' : bad ? '#fee2e2' : '#f8fafc');
      g.text(60, 22, g.c.props.name, { size: 12, bold: true, align: 'center' });
      // descrição em duas linhas: numa só ela passava da largura da caixa (na tela e no DXF)
      g.text(60, 33, 'monitor 3F+N:', { size: 6.5, align: 'center', color: '#475569' });
      g.text(60, 42, 'falta, sequência, sub/sobretensão', { size: 6.5, align: 'center', color: '#475569' });
      g.circle(118, 20, 3, ok ? '#22c55e' : bad ? '#ef4444' : '#e5e7eb');
    },
  });

  def({
    type: 'coil_bist', cat: 'coil', name: 'Bobina biestável (liga / desliga)', prefix: 'K', coil: true,
    terms: [[0, 0, 'A1'], [0, 40, 'A2'], [30, 0, 'B1'], [30, 40, 'B2']], box: [-12, -2, 42, 42], loads: [[0, 1], [2, 3]],
    relay(c, S, info) {
      const k = c.props.name;
      if (info && info.pairs[1]) S.latch[k] = false; // desligamento tem prioridade
      else if (info && info.pairs[0]) S.latch[k] = true;
      return !!S.latch[k];
    },
    draw(g) {
      const p = (g.on && g.on.pairs) || [];
      for (const [x, i, l] of [[0, 0, 'liga'], [30, 1, 'desl.']]) {
        g.line(x, 0, x, 13); g.line(x, 27, x, 40);
        g.rect(x - 10, 13, 20, 14, p[i] ? '#ffc93c' : null);
        g.text(x, 20, l, { size: 6, align: 'center' });
      }
      g.dash(true); g.line(10, 20, 20, 20); g.dash(false);
      small(g, 4, 6, 'A1'); small(g, 4, 34, 'A2'); small(g, 34, 6, 'B1'); small(g, 34, 34, 'B2');
      nameLabel(g, 44, 20);
      if (g.S && g.S.coil[g.c.props.name]) g.text(44, 32, 'ligado', { size: 7, color: '#a15c00' });
    },
  });

  // ======================= SINALIZAÇÃO =======================
  V.LAMP_COLORS = { verde: '#22c55e', vermelha: '#ef4444', amarela: '#facc15', azul: '#3b82f6', branca: '#f8fafc', laranja: '#fb923c' };
  function lampDef(type, name, blink) {
    def({
      type, cat: 'sig', name, prefix: 'H',
      props: { color: blink ? 'amarela' : 'verde' },
      fields: [{ key: 'color', label: 'Cor', type: 'select', options: Object.keys(V.LAMP_COLORS) }],
      terms: [[0, 0, 'X1'], [0, 40, 'X2']], box: [-12, -2, 12, 42], loads: [[0, 1]],
      draw(g) {
        const col = V.LAMP_COLORS[g.c.props.color] || '#22c55e';
        const lit = g.on && g.on.on && (!blink || Math.floor(g.S.t * 2.5) % 2 === 0);
        g.line(0, 0, 0, 10); g.line(0, 30, 0, 40);
        if (lit) { g.glow(col); g.circle(0, 20, 10, col); g.glow(null); } else g.circle(0, 20, 10);
        g.line(-7, 13, 7, 27); g.line(7, 13, -7, 27);
        if (!lit) g.circle(0, 20, 3, col);
        if (blink) { g.line(-14, 12, -11, 15); g.line(14, 12, 11, 15); }
        nameLabel(g, 14, 20);
      },
    });
  }
  lampDef('lamp', 'Sinaleiro / lâmpada', false);
  lampDef('lamp_blink', 'Sinaleiro intermitente', true);

  function soundDef(type, name, body) {
    def({
      type, cat: 'sig', name, prefix: 'H',
      terms: [[0, 0, 'X1'], [0, 40, 'X2']], box: [-14, -2, 26, 42], loads: [[0, 1]],
      draw(g) {
        body(g);
        if (g.on && g.on.on) {
          g.alpha(0.5 + 0.5 * Math.sin(g.S.t * 20));
          g.arc(10, 20, 7, -0.7, 0.7); g.arc(10, 20, 12, -0.7, 0.7);
          g.alpha(1);
        }
        nameLabel(g, 26, 20);
      },
    });
  }
  soundDef('horn', 'Buzina', (g) => { g.line(0, 0, 0, 12); g.line(0, 28, 0, 40); g.rect(-6, 12, 6, 16); g.lines([[0, 12], [10, 6], [10, 34], [0, 28]]); });
  soundDef('siren', 'Sirene', (g) => { g.line(0, 0, 0, 14); g.line(0, 24, 0, 40); g.line(-10, 14, 10, 14); g.arc(0, 14, 10, 0, PI); g.line(-4, 18, 4, 18); });
  soundDef('bell', 'Campainha', (g) => { g.line(0, 0, 0, 14); g.line(0, 30, 0, 40); g.arc(0, 26, 10, PI, 2 * PI); g.line(-10, 26, 10, 26); g.line(0, 26, 0, 30); });
  soundDef('buzzer', 'Cigarra (zumbador)', (g) => { g.line(0, 0, 0, 14); g.line(0, 24, 0, 40); g.line(-10, 14, 10, 14); g.arc(0, 14, 10, 0, PI); g.line(-10, 14, -10, 8); g.line(10, 14, 10, 8); });

  // ======================= FUSÍVEIS, DISJUNTORES E SECCIONADORAS =======================
  function fuseDef(type, name, poles) {
    const xs = [...Array(poles).keys()].map((i) => i * 20);
    const tops = xs.map((_, i) => String(2 * i + 1)), bots = xs.map((_, i) => String(2 * i + 2));
    def({
      type, cat: 'prot', name, prefix: 'F', protect: true,
      props: { In: 10 }, fields: [{ key: 'In', label: 'Corrente nominal (A)', type: 'number', min: 0.5 }],
      terms: [...xs.map((x, i) => [x, 0, tops[i]]), ...xs.map((x, i) => [x, 60, bots[i]])],
      box: [-8, -2, xs[xs.length - 1] + 8, 62],
      draw(g) {
        const blown = g.S && V.dev(g.S, g.c).blown;
        xs.forEach((x, i) => {
          g.line(x, 0, x, 15); g.line(x, 45, x, 60);
          g.rect(x - 5, 15, 10, 30, blown ? '#fecaca' : null);
          if (!blown) g.line(x, 15, x, 45);
          else { g.color('#dc2626'); g.line(x - 5, 15, x + 5, 45); g.line(x + 5, 15, x - 5, 45); g.color(null); }
          small(g, x + 7, 5, tops[i]); small(g, x + 7, 55, bots[i]);
        });
        nameLabel(g, xs[xs.length - 1] + 14, 26);
        g.text(xs[xs.length - 1] + 14, 38, g.c.props.In + ' A', { size: 8, color: '#666' });
      },
      conduct(c, S) { return V.dev(S, c).blown ? [] : xs.map((_, i) => [i, i + poles]); },
      trip(c, S) { V.dev(S, c).blown = true; },
      toggle(c, S) { V.dev(S, c).blown = false; },
      tripLabel: 'fusível queimou',
    });
  }
  fuseDef('fuse1', 'Fusível unipolar', 1);
  fuseDef('fuse2', 'Fusível bipolar', 2);
  fuseDef('fuse3', 'Fusível tripolar', 3);

  function breakerDef(type, name, poles, magnet, protect) {
    const xs = [...Array(poles).keys()].map((i) => i * 20);
    def({
      type, cat: 'prot', name, prefix: 'Q', protect, interact: 'toggle',
      props: protect ? { In: 16 } : {}, fields: protect ? [{ key: 'In', label: 'Corrente nominal (A)', type: 'number', min: 0.5 }] : [],
      terms: [...xs.map((x, i) => [x, 0, String(2 * i + 1)]), ...xs.map((x, i) => [x, 60, String(2 * i + 2)])],
      box: [-30, -2, xs[xs.length - 1] + 12, 62],
      draw(g) {
        const on = g.S ? V.dev(g.S, g.c).on : true;
        xs.forEach((x, i) => {
          contact(g, x, 'no', on);
          if (magnet) { g.line(x - 3, 17, x + 3, 23); g.line(x - 3, 23, x + 3, 17); }
          else g.line(x - 3, 20, x + 3, 20);
          small(g, x + 4, 5, String(2 * i + 1)); small(g, x + 4, 55, String(2 * i + 2));
        });
        link(g, -18, bladeX(xs[xs.length - 1], 'no', on));
        if (magnet) { g.rect(-26, 26, 8, 8); g.lines([[-25, 32], [-22, 28], [-19, 32]]); }
        else g.lines([[-24, 24], [-18, 24], [-18, 36], [-12, 36]]);
        nameLabel(g, xs[xs.length - 1] + 14, 26);
        if (protect) g.text(xs[xs.length - 1] + 14, 38, g.c.props.In + ' A', { size: 8, color: '#666' });
      },
      conduct(c, S) { return V.dev(S, c).on ? xs.map((_, i) => [i, i + poles]) : []; },
      trip(c, S) { V.dev(S, c).on = false; },
      toggle(c, S) { const d = V.dev(S, c); d.on = !d.on; },
      tripLabel: 'disjuntor desarmou',
    });
  }
  breakerDef('cb1', 'Disjuntor unipolar', 1, true, true);
  breakerDef('cb2', 'Disjuntor bipolar', 2, true, true);
  breakerDef('cb3', 'Disjuntor tripolar', 3, true, true);
  breakerDef('cb4', 'Disjuntor tetrapolar (3F+N)', 4, true, true);
  breakerDef('sw1', 'Interruptor unipolar', 1, false, false);
  breakerDef('sw2', 'Interruptor bipolar', 2, false, false);
  breakerDef('sw3', 'Seccionadora tripolar', 3, false, false);
  breakerDef('sw4', 'Seccionadora tetrapolar', 4, false, false);

  // Disjuntor termomagnético: manopla ⊞, ligação mecânica, disparador térmico + magnético (I>) por polo.
  // poles = nº de polos; prot = nº de polos com disparador (o restante é neutro, sem proteção)
  function dtmDef(type, name, poles, prot) {
    const xs = [...Array(poles).keys()].map((i) => i * 20);
    const last = xs[xs.length - 1];
    def({
      type, cat: 'prot', name, prefix: 'Q', protect: true, breaker: true, interact: 'toggle',
      props: { In: 16, curve: 'C', icu: '' },
      fields: [
        { key: 'In', label: 'Corrente nominal (A)', type: 'number', min: 0.5 },
        { key: 'curve', label: 'Curva de disparo', type: 'select', options: ['B', 'C', 'D'] },
        { key: 'icu', label: 'Corrente de curto-circuito Icu (kA) — vai para a lista', type: 'number', min: 0 },
      ],
      // Geometria medida no símbolo do CADe SIMU (passo entre polos = 20):
      // contato fixo 0→10, lâmina do pivô (x,30) até (x-10,11), ligação mecânica em y=20,
      // caixa de disparo y 40→60 (térmico 40-50, magnético 50-60), células de x-10 a x+10, borne inferior em y=70.
      // último borne = comando (mecanismo): ponto de chegada opcional da linha de trip do relé
      terms: [...xs.map((x, i) => [x, 0, String(2 * i + 1)]), ...xs.map((x, i) => [x, 70, String(2 * i + 2)]), [-21, 55, 'CMD']],
      optTerms: [2 * poles], cmdTerm: 2 * poles,
      box: [-38, -2, last + 10, 72],
      draw(g) {
        const on = g.S ? V.dev(g.S, g.c).on : false;
        const tripped = g.S && !on;
        // caixa de disparo (somente polos protegidos)
        if (prot) {
          const x0 = -10, x1 = xs[prot - 1] + 10;
          g.rect(x0, 40, x1 - x0, 20, tripped ? '#fecaca' : null);
          g.line(x0, 50, x1, 50);
          for (let i = 1; i < prot; i++) g.line(xs[i] - 10, 40, xs[i] - 10, 60);
        }
        xs.forEach((x, i) => {
          g.line(x, 0, x, 10); // contato fixo
          on ? g.line(x, 30, x - 1, 10) : g.line(x, 30, x - 10, 11); // lâmina
          if (i < prot) {
            g.line(x, 30, x, 43);
            g.lines([[x, 43], [x + 3, 43], [x + 3, 47], [x, 47]]); // térmico ⊐
            g.line(x, 47, x, 70); // condutor = "I" do magnético
            g.lines([[x + 3, 52.5], [x + 6.5, 55], [x + 3, 57.5]]); // ">"
          } else g.line(x, 30, x, 70); // neutro sem disparador
          g.text(x + 3, 4, String(2 * i + 1), { size: 9 });
          g.text(x + 3, 66, String(2 * i + 2), { size: 9 });
        });
        // manopla ⊞
        g.line(-35, 15, -35, 25); g.line(-35, 20, -29, 20);
        g.rect(-29, 12, 16, 16);
        g.line(-21, 12, -21, 28); g.line(-29, 20, -13, 20);
        // ligação mecânica: até as lâminas e descendo até o disparador
        const blade20 = (x) => (on ? x - 0.5 : x - 5.3);
        g.dash(true);
        g.line(-13, 20, blade20(last) + 3, 20);
        if (prot) { g.line(-21, 28, -21, 55); g.line(-21, 45, -10, 45); g.line(-21, 55, -10, 55); }
        g.dash(false);
        g.text(-38, 20, g.c.props.name, { size: 12, bold: true, align: 'right' });
        if (+g.c.props.In) g.text(-38, 34, `${name.split(' ').pop()} - ${V.fmtNum(+g.c.props.In)} A`, { size: 7.5, align: 'right', role: 'aux', color: '#555' });
        if (tripped) g.text(last + 6, 34, 'desligado', { size: 7, color: '#dc2626' });
      },
      conduct(c, S) { return V.dev(S, c).on ? xs.map((_, i) => [i, i + poles]) : []; },
      ser: () => xs.slice(0, prot).map((_, i) => [i, i + poles]),
      dtmCurve: true,
      trip(c, S) { V.dev(S, c).on = false; },
      toggle(c, S) { const d = V.dev(S, c); d.on = !d.on; if (d.on && S.dtmTh) delete S.dtmTh[c.id]; },
      tripLabel: 'disjuntor desarmou',
    });
  }
  dtmDef('dtm1', 'Disjuntor termomagnético 1P', 1, 1);
  dtmDef('dtm1n', 'Disjuntor termomagnético 1P+N', 2, 1);
  dtmDef('dtm2', 'Disjuntor termomagnético 2P', 2, 2);
  dtmDef('dtm3', 'Disjuntor termomagnético 3P', 3, 3);
  dtmDef('dtm3n', 'Disjuntor termomagnético 3P+N', 4, 3);
  dtmDef('dtm4', 'Disjuntor termomagnético 4P', 4, 4);
  // os disjuntores antigos continuam abrindo em arquivos salvos, mas saem da paleta
  {
    const k = V.cats.find((c) => c.id === 'prot');
    k.types = k.types.filter((t) => !/^cb\d$/.test(t));
    k.types.sort((a, b) => (a.startsWith('dtm') ? -1 : 0) - (b.startsWith('dtm') ? -1 : 0));
  }

  def({
    type: 'thermal3', cat: 'prot', name: 'Relé térmico de sobrecarga', prefix: 'F', link: 'thermal', interact: 'toggle',
    terms: [[0, 0, '1'], [20, 0, '3'], [40, 0, '5'], [0, 60, '2'], [20, 60, '4'], [40, 60, '6']],
    box: [-10, -2, 50, 62],
    draw(g) {
      const tr = g.S && g.S.thermal[g.c.props.name];
      g.rect(-8, 18, 56, 24, tr ? '#fecaca' : null);
      for (const x of [0, 20, 40]) {
        g.line(x, 0, x, 22);
        g.lines([[x, 22], [x, 26], [x + 6, 26], [x + 6, 34], [x, 34], [x, 38]]);
        g.line(x, 38, x, 60);
      }
      ['1', '3', '5'].forEach((s, i) => small(g, i * 20 + 4, 5, s));
      ['2', '4', '6'].forEach((s, i) => small(g, i * 20 + 4, 55, s));
      nameLabel(g, 54, 30);
      if (tr) g.text(54, 44, 'DISPARADO', { size: 7, color: '#dc2626', bold: true });
    },
    conduct() { return [[0, 3], [1, 4], [2, 5]]; },
    toggle(c, S) { S.thermal[c.props.name] = !S.thermal[c.props.name]; },
  });

  // ======================= MOTORES =======================
  const motorBody = (g, cx, cy, r, l1, l2, state) => {
    const fill = state === 'run' ? '#dcfce7' : state === 'fault' ? '#fee2e2' : null;
    g.circle(cx, cy, r, fill);
    g.text(cx, cy - 5, l1, { align: 'center', size: 13, bold: true });
    g.text(cx, cy + 9, l2, { align: 'center', size: 9 });
    if (state === 'run' && g.S) {
      const a = g.S.t * 7 * (g.on.dir || 1);
      g.color('#15803d');
      for (let k = 0; k < 3; k++) {
        const b = a + (k * 2 * PI) / 3;
        g.arc(cx, cy, r - 4, b, b + 0.8);
      }
      g.color(null);
    }
  };
  def({
    type: 'm3', cat: 'motor', name: 'Motor trifásico', prefix: 'M', motor3: true,
    terms: [[0, 0, 'U'], [20, 0, 'V'], [40, 0, 'W']], box: [-6, -2, 46, 70],
    draw(g) {
      const cx = 20, cy = 45, r = 22;
      for (const x of [0, 20, 40]) g.line(x, 0, x, cy - Math.sqrt(r * r - (x - cx) * (x - cx)));
      ['U', 'V', 'W'].forEach((s, i) => small(g, i * 20 + 3, 6, s));
      const st = g.on ? (g.on.fault ? 'fault' : g.on.on ? 'run' : null) : null;
      motorBody(g, cx, cy, r, 'M', '3~', st);
      nameLabel(g, 48, 40);
      if (st === 'fault') g.text(48, 54, 'falta de fase', { size: 8, color: '#dc2626' });
    },
  });
  def({
    type: 'm1', cat: 'motor', name: 'Motor monofásico', prefix: 'M',
    terms: [[0, 0, 'U1'], [20, 0, 'U2']], box: [-6, -2, 26, 60], loads: [[0, 1]],
    draw(g) {
      for (const x of [0, 20]) g.line(x, 0, x, 40 - Math.sqrt(18 * 18 - 100));
      motorBody(g, 10, 40, 18, 'M', '1~', g.on && g.on.on ? 'run' : null);
      nameLabel(g, 32, 40);
    },
  });
  def({
    type: 'mdc', cat: 'motor', name: 'Motor de corrente contínua', prefix: 'M',
    terms: [[0, 0, 'A1'], [20, 0, 'A2']], box: [-6, -2, 26, 60], loads: [[0, 1]], dcDir: true,
    draw(g) {
      for (const x of [0, 20]) g.line(x, 0, x, 40 - Math.sqrt(18 * 18 - 100));
      motorBody(g, 10, 40, 18, 'M', '=', g.on && g.on.on ? 'run' : null);
      small(g, -6, 6, '+'); nameLabel(g, 32, 40);
    },
  });

  // ======================= POTÊNCIA =======================
  // trafo de comando: [primário, secundário] em V (listas; projetos antigos com texto "220/24 V" continuam valendo)
  const trafoV = (P) => {
    if (P.vp !== undefined) return [parseFloat(P.vp), parseFloat(P.vs)];
    const r = V.parseVolt(P.v); return r && r.vals.length > 1 ? r.vals : null;
  };
  def({
    type: 'trafo', cat: 'pow', name: 'Transformador de comando', prefix: 'T', loads: [[0, 1]],
    props: { vp: '220 V', vs: '24 V' },
    fields: [
      { key: 'vp', label: 'Tensão primária', type: 'select', options: ['127 V', '220 V', '380 V', '440 V', '480 V'] },
      { key: 'vs', label: 'Tensão secundária', type: 'select', options: ['12 V', '24 V', '48 V', '110 V', '115 V', '127 V', '220 V'] },
    ],
    vRated: (c) => { const r = trafoV(c.props); return r ? { v: r[0], ac: true } : null; },
    terms: [[0, 0, 'H1'], [20, 0, 'H2'], [0, 80, 'X1'], [20, 80, 'X2']], box: [-6, -2, 26, 82],
    draw(g) {
      g.line(0, 0, 0, 22); g.line(20, 0, 20, 22); g.line(0, 22, 20, 22);
      g.line(0, 58, 0, 80); g.line(20, 58, 20, 80); g.line(0, 58, 20, 58);
      g.line(10, 22, 10, 25); g.line(10, 55, 10, 58);
      g.circle(10, 34, 10, g.on && g.on.on ? '#fef3c7' : null); g.circle(10, 46, 10, g.on && g.on.on ? '#fef3c7' : null);
      nameLabel(g, 30, 34); g.text(30, 47, g.c.props.vp ? `${parseFloat(g.c.props.vp)}/${g.c.props.vs}` : g.c.props.v, { size: 8, color: '#666' });
    },
    sources(c, S) {
      const e = S.en[c.id];
      if (!e || !e.on) return {};
      const r = trafoV(c.props), pv = e.pots && e.pots[0] && V.pairVolt(e.pots[0][0], e.pots[0][1], S);
      if (r && S.vl) S.vl['@' + c.id] = { v: pv ? (pv.v * r[1]) / r[0] : r[1] };
      return { 2: 'a@' + c.id, 3: 'b@' + c.id };
    },
  });
  function psuDef(type, name, prefix, ups) {
    def({
      type, cat: 'pow', name, prefix, loads: [[0, 1]],
      terms: [[0, 0, 'L'], [20, 0, 'N'], [0, 80, '+'], [20, 80, '−']], box: [-10, -2, 30, 82],
      draw(g) {
        const mains = g.on && g.on.on;
        g.line(0, 0, 0, 20); g.line(20, 0, 20, 20); g.line(0, 60, 0, 80); g.line(20, 60, 20, 80);
        g.rect(-8, 20, 36, 40, mains || (ups && g.S) ? '#e0f2fe' : null);
        g.line(-8, 60, 28, 20);
        g.text(-2, 29, '~', { size: 10 }); g.text(14, 51, '=', { size: 10 });
        small(g, 3, 5, 'L'); small(g, 23, 5, 'N'); small(g, 3, 75, '+'); small(g, 23, 75, '−');
        nameLabel(g, 34, 34);
        if (ups) {
          // símbolo de bateria
          g.line(34, 46, 34, 54); g.line(38, 48, 38, 52); g.line(42, 46, 42, 54); g.line(46, 48, 46, 52);
          if (g.S) g.text(34, 64, mains ? 'rede' : 'BATERIA', { size: 7, bold: !mains, color: mains ? '#166534' : '#b45309' });
        }
      },
      sources(c, S) {
        if (!(ups || (S.en[c.id] && S.en[c.id].on))) return {};
        if (S.vl) S.vl['@' + c.id] = { v: 24, dc: true };
        return { 2: '+@' + c.id, 3: '-@' + c.id };
      },
    });
  }
  psuDef('psu', 'Fonte chaveada 24 Vcc', 'G', false);
  psuDef('psu_ups', 'Fonte 24 Vcc com bateria (no-break)', 'FC', true);
  def({
    type: 'opt_tx', cat: 'pow', name: 'Barreira óptica emissor', prefix: 'B', loads: [[0, 1]],
    terms: [[0, 0, 'BN'], [0, 40, 'BU']], box: [-12, -2, 22, 42],
    draw(g) {
      g.line(0, 0, 0, 12); g.line(0, 28, 0, 40);
      g.lines([[0, 12], [8, 20], [0, 28], [-8, 20]], true);
      if (g.on && g.on.on) g.color('#dc2626');
      g.line(10, 16, 18, 16); g.lines([[15, 13], [18, 16], [15, 19]]);
      g.line(10, 24, 18, 24); g.lines([[15, 21], [18, 24], [15, 27]]);
      g.color(null);
      nameLabel(g, 22, 34);
    },
  });

  // ======================= TC, TP E MÉDIA TENSÃO =======================
  // enrolamento desenhado como "corcovas" (padrão dos trifilares de MT): n semicírculos de raio 5 a partir de y0
  const winding = (g, x, y0, n, right) => { for (let k = 0; k < n; k++) g.arc(x, y0 + 5 + 10 * k, 5, right ? -PI / 2 : PI / 2, right ? PI / 2 : (3 * PI) / 2); };
  const dot = (g, x, y) => g.circle(x, y, 1.8, '#1b1f24');
  const infoLines = (g, x, y, lines, o = {}) => lines.filter(Boolean).forEach((s, i) => g.text(x, y + 11 * i, s, Object.assign({ size: i ? 7.5 : 10, bold: !i, color: i ? '#444' : undefined }, o)));
  // secundário do TP: mesma fase do primário, num "sistema" próprio (…/TP); o 2º secundário é isolado (a@/b@)
  const tpSec = (p) => {
    const b = V.potBase(p), i = p.indexOf('~'), sys = i < 0 ? '' : p.slice(i + 1);
    return { b, sys };
  };
  // ---------- valores comerciais (listas fechadas: TC NBR 6856, TP NBR 6855, fusível HH IEC 60282-1) ----------
  const TC_IP = ['5', '10', '15', '20', '25', '30', '40', '50', '60', '75', '100', '125', '150', '200', '250', '300', '400', '500', '600', '750', '800', '1000', '1200', '1500', '1600', '2000', '2500', '3000', '4000', '5000', '6000'].map((x) => x + ' A');
  const TC_IS = ['5 A', '1 A'];
  const TC_CL = ['10P20', '10P10', '5P20', '5P10', '0,3', '0,6', '1,2'];
  const TC_VA = ['2,5', '5', '10', '12,5', '15', '20', '25', '30', '37,5', '50'].map((x) => x + ' VA');
  const TOR_IP = ['50', '75', '100', '150', '200', '300', '400', '500', '600'].map((x) => x + ' A');
  const TP_VP = ['380 V', '440 V', '480 V', '2,3 kV', '4,16 kV', '6,6 kV', '11,4 kV', '13,8 kV', '22 kV', '23 kV', '34,5 kV', '69 kV', '88 kV', '138 kV'];
  const TP_VS = ['115/√3 V', '115 V', '110/√3 V', '110 V', '120/√3 V', '120 V', '127 V', '220 V'];
  const TP_PW = ['12,5', '25', '35', '50', '75', '100', '200', '400', '500', '1000', '1500', '2000', '3000'].map((x) => x + ' VA');
  const TP_CL = ['0,3P75', '0,3P200', '0,6P75', '0,6P200', '1,2P75', '1,2P200', '0,3P25', '0,6P25', '1,2P25'];
  const HH_IN = ['0,5', '1', '2', '3,15', '4', '6,3', '10', '16', '20', '25', '31,5', '40', '50', '63', '80', '100'].map((x) => x + ' A');
  const HH_KV = ['7,2 kV', '12 kV', '15 kV', '17,5 kV', '24 kV', '36 kV'];
  const num = (s) => parseFloat(String(s).replace(',', '.')) || 0;
  const bare = (s) => String(s || '').replace(/\s*(VA|A)$/, '');
  // texto de cada núcleo no padrão dos projetos: proteção "10P20-37,5VA (PROT)", medição "0,3C12,5VA (MED)"
  const coreTxt = (cl, va) => (!TC_CL.includes(cl) ? cl || '' : /P/.test(cl) ? `${cl}-${bare(va)}VA (PROT)` : `${cl}C${bare(va)}VA (MED)`);
  // dados do TC a partir das listas (componentes antigos, com texto livre, continuam como estavam)
  V.tcInfo = (P) => {
    if (P.ip === undefined) return { ratio: P.ratio || '', k: null, l1: P.cl1 || '', l2: P.cl2 || '' };
    const s = bare(P.is);
    return { ratio: `${bare(P.ip)}/${s}${P.cores === '1' || P.cores === undefined ? '' : '+' + s} A`, ip: num(P.ip), is: num(P.is), k: num(P.ip) / num(P.is), l1: coreTxt(P.cl1, P.va1), l2: coreTxt(P.cl2, P.va2) };
  };
  // dados do TP: relação no padrão "13,8/√3 - 0,115/√3 kV"; p e s = tensões do enrolamento (V)
  V.tpInfo = (P) => {
    if (P.vp === undefined) { const r = V.parseVolt(P.ratio); return { ratio: P.ratio || '', p: r && r.vals[0], s: r && r.vals[1], pw: P.pw || '', cls: P.cls || '' }; }
    const fn = P.lig !== 'fase-fase', pv = V.parseVolt(P.vp).vals[0], sq = /√3/.test(P.vs), sv = num(P.vs);
    const f = (x, d) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: 3 });
    const ratio = pv >= 1000
      ? `${f(pv / 1000, 0)}${fn ? '/√3' : ''} - ${f(sv / 1000, 3)}${sq ? '/√3' : ''} kV`
      : `${f(pv, 0)}${fn ? '/√3' : ''} - ${f(sv, 0)}${sq ? '/√3' : ''} V`;
    const w = bare(P.pw) + 'VA';
    return { ratio, p: fn ? pv / Math.sqrt(3) : pv, s: sq ? sv / Math.sqrt(3) : sv, pw: P.sec === '2' ? w + '+' + w : w, cls: P.cls || '' };
  };
  const tcFields = [
    { key: 'cores', label: 'Núcleos (secundários)', type: 'select', options: ['1', '2'] },
    { key: 'ip', label: 'Corrente primária', type: 'select', options: TC_IP },
    { key: 'is', label: 'Corrente secundária', type: 'select', options: TC_IS },
    { key: 'cl1', label: 'Núcleo 1 — classe de exatidão', type: 'select', options: TC_CL },
    { key: 'va1', label: 'Núcleo 1 — carga nominal', type: 'select', options: TC_VA },
    { key: 'cl2', label: 'Núcleo 2 — classe de exatidão', type: 'select', options: TC_CL },
    { key: 'va2', label: 'Núcleo 2 — carga nominal', type: 'select', options: TC_VA },
  ];
  const tcProps = { cores: '2', ip: '100 A', is: '5 A', cl1: '10P20', va1: '37,5 VA', cl2: '0,3', va2: '12,5 VA' };
  const tpFields = [
    { key: 'sec', label: 'Secundários', type: 'select', options: ['1', '2'] },
    { key: 'lig', label: 'Ligação do primário', type: 'select', options: ['fase-neutro', 'fase-fase'] },
    { key: 'vp', label: 'Tensão primária (do sistema, entre fases)', type: 'select', options: TP_VP },
    { key: 'vs', label: 'Tensão secundária', type: 'select', options: TP_VS },
    { key: 'pw', label: 'Potência por secundário', type: 'select', options: TP_PW },
    { key: 'cls', label: 'Classe de exatidão', type: 'select', options: TP_CL },
  ];
  const tpProps = { sec: '2', lig: 'fase-neutro', vp: '13,8 kV', vs: '115/√3 V', pw: '500 VA', cls: '0,3P75' };
  def({
    type: 'tc', cat: 'inst', name: 'TC — transformador de corrente', prefix: 'TC',
    props: Object.assign({}, tcProps), fields: tcFields,
    terms(c) {
      return c.props.cores === '1'
        ? [[0, 0, 'P1'], [0, 60, 'P2'], [40, 20, 'S1'], [40, 40, 'S2']]
        : [[0, 0, 'P1'], [0, 100, 'P2'], [40, 20, '1S1'], [40, 40, '1S2'], [40, 60, '2S1'], [40, 80, '2S2']];
    },
    box: (c) => [-10, -2, 42, c.props.cores === '1' ? 62 : 102],
    draw(g) {
      const two = g.c.props.cores !== '1', H = two ? 100 : 60, P = g.c.props;
      g.line(0, 0, 0, H);
      small(g, 4, 4, 'P1'); small(g, 4, H - 4, 'P2');
      dot(g, -5, 12);
      (two ? [30, 70] : [30]).forEach((yc, k) => {
        g.circle(0, yc, 8);
        g.line(14, yc - 10, 14, yc + 10); g.line(16, yc - 10, 16, yc + 10);
        winding(g, 24, yc - 10, 2, false);
        g.line(24, yc - 10, 40, yc - 10); g.line(24, yc + 10, 40, yc + 10);
        dot(g, 27, yc - 14);
        const pre = two ? k + 1 + '' : '';
        small(g, 31, yc - 15, pre + 'S1'); small(g, 33, yc + 15, pre + 'S2');
      });
      const I = V.tcInfo(P);
      infoLines(g, -12, two ? 30 : 16, [P.name, I.ratio, I.l1, two ? I.l2 : ''], { align: 'right' });
    },
    conduct() { return [[0, 1]]; },
  });
  def({
    type: 'tc_tor', cat: 'inst', name: 'TC toroidal (sequência zero)', prefix: 'TC',
    props: { poles: '3', ip: '50 A', is: '1 A' },
    fields: [
      { key: 'poles', label: 'Condutores que passam pelo toroide', type: 'select', options: ['3', '4'] },
      { key: 'ip', label: 'Corrente primária', type: 'select', options: TOR_IP },
      { key: 'is', label: 'Corrente secundária', type: 'select', options: TC_IS },
    ],
    terms(c) {
      const n = +c.props.poles || 3, W = (n - 1) * 20, xs = [...Array(n).keys()].map((i) => i * 20);
      const lb = ['L1', 'L2', 'L3', 'N'];
      return [...xs.map((x, i) => [x, 0, lb[i]]), ...xs.map((x, i) => [x, 60, lb[i]]), [W + 40, 20, 'S1'], [W + 40, 40, 'S2']];
    },
    box: (c) => [-12, -2, ((+c.props.poles || 3) - 1) * 20 + 42, 62],
    draw(g) {
      const n = +g.c.props.poles || 3, W = (n - 1) * 20;
      for (let i = 0; i < n; i++) g.line(i * 20, 0, i * 20, 60);
      g.arc(0, 30, 10, PI / 2, (3 * PI) / 2); g.arc(W, 30, 10, -PI / 2, PI / 2);
      g.line(0, 20, W, 20); g.line(0, 40, W, 40);
      winding(g, W + 24, 20, 2, false);
      g.line(W + 10, 30, W + 19, 30);
      g.line(W + 24, 20, W + 40, 20); g.line(W + 24, 40, W + 40, 40);
      small(g, W + 33, 15, 'S1'); small(g, W + 33, 45, 'S2');
      infoLines(g, -14, 24, [g.c.props.name, V.tcInfo(Object.assign({}, g.c.props, { cores: '1' })).ratio], { align: 'right' });
    },
    conduct(c) { const n = +c.props.poles || 3; return [...Array(n).keys()].map((i) => [i, i + n]); },
  });
  def({
    type: 'tp', cat: 'inst', name: 'TP — transformador de potencial', prefix: 'TP', loads: [[0, 1]],
    props: Object.assign({}, tpProps), fields: tpFields,
    vRated: (c) => { const I = V.tpInfo(c.props); return I.p ? { v: I.p, ac: true } : null; },
    terms(c) {
      return c.props.sec === '1'
        ? [[0, 0, 'H1'], [0, 60, 'H2'], [40, 10, 'X1'], [40, 50, 'X2']]
        : [[0, 0, 'H1'], [0, 100, 'H2'], [40, 10, '1X1'], [40, 40, '1X2'], [40, 60, '2X1'], [40, 90, '2X2']];
    },
    box: (c) => [-14, -2, 46, c.props.sec === '1' ? 62 : 102],
    draw(g) {
      const two = g.c.props.sec !== '1', H = two ? 100 : 60, B = H - 10, P = g.c.props, on = g.on && g.on.on;
      g.lines([[0, 0], [0, 10], [10, 10]]); g.lines([[0, H], [0, B], [10, B]]);
      winding(g, 10, 10, (B - 10) / 10, true);
      g.line(19, 10, 19, B); g.line(21, 10, 21, B);
      if (on) g.color('#b45309');
      if (two) { winding(g, 30, 10, 3, false); winding(g, 30, 60, 3, false); }
      else winding(g, 30, 10, 4, false);
      g.color(null);
      const ends = two ? [10, 40, 60, 90] : [10, 50];
      for (const y of ends) g.line(30, y, 40, y);
      dot(g, 5, 15); dot(g, 35, 15); if (two) dot(g, 35, 65);
      small(g, -12, 4, 'H1'); small(g, -12, H - 4, 'H2');
      const lb = two ? ['1X1', '1X2', '2X1', '2X2'] : ['X1', 'X2'];
      ends.forEach((y, i) => small(g, 42, y + (i % 2 ? 6 : -6), lb[i]));
      const I = V.tpInfo(P);
      infoLines(g, 20, H + 12, [P.name, I.ratio, [I.pw, I.cls].filter(Boolean).join(' ')], { align: 'center' });
    },
    sources(c, S) {
      const e = S.en[c.id];
      if (!e || !e.on || !e.pots || !e.pots[0]) return {};
      const [a, b] = e.pots[0].map(tpSec);
      const ok = (x) => V.PHASES.includes(x.b) || x.b === 'N' || x.b === 'PE';
      if (!ok(a) || !ok(b)) return {};
      // secundário = tensão real do primário × relação (das listas de valores comerciais)
      const I = V.tpInfo(c.props), k = I.p && I.s ? I.s / I.p : null;
      const pv = V.pairVolt(e.pots[0][0], e.pots[0][1], S), sec = pv && k ? pv.v * k : I.s;
      const ph = V.PHASES.includes(a.b) ? a : b, sys = (ph.sys ? ph.sys + '/' : '') + 'TP' + (I.p && I.s ? ' ' + V.fmtVolt(I.p) + ':' + V.fmtVolt(I.s) : '');
      const m = { 2: ph.b + '~' + sys, 3: 'N~' + sys };
      if (sec && S.vl) S.vl[sys] = { vln: sec, vll: sec * Math.sqrt(3) };
      if (c.props.sec !== '1') { m[4] = 'a@' + c.id; m[5] = 'b@' + c.id; if (sec && S.vl) S.vl['@' + c.id] = { v: sec }; }
      return m;
    },
  });
  def({
    type: 'fuse_hh', cat: 'inst', name: 'Fusível HH de média tensão', prefix: 'HH', protect: true,
    props: { In: '0,5 A', kv: '15 kV' },
    fields: [{ key: 'In', label: 'Corrente nominal', type: 'select', options: HH_IN }, { key: 'kv', label: 'Tensão nominal', type: 'select', options: HH_KV }],
    terms: [[0, 0, '1'], [0, 60, '2']], box: [-8, -2, 8, 62],
    draw(g) {
      const blown = g.S && V.dev(g.S, g.c).blown;
      g.line(0, 0, 0, 15); g.line(0, 45, 0, 60);
      g.rect(-5, 15, 10, 30, blown ? '#fecaca' : null);
      g.rect(-5, 15, 10, 6, '#1b1f24');
      if (!blown) g.line(0, 21, 0, 45);
      else { g.color('#dc2626'); g.line(-5, 21, 5, 45); g.line(5, 21, -5, 45); g.color(null); }
      small(g, 4, 5, '1'); small(g, 4, 55, '2');
      const In = typeof g.c.props.In === 'number' ? String(g.c.props.In).replace('.', ',') + ' A' : g.c.props.In;
      infoLines(g, 12, 26, [g.c.props.name, In + ' - ' + (g.c.props.kv || '')]);
    },
    conduct(c, S) { return V.dev(S, c).blown ? [] : [[0, 1]]; },
    ser: () => [[0, 1]],
    hhCurve: true,
    trip(c, S) { V.dev(S, c).blown = true; },
    toggle(c, S) { V.dev(S, c).blown = false; },
    tripLabel: 'fusível HH queimou',
  });
  def({
    type: 'baf', cat: 'inst', name: 'Bloco de aferição (teste de TC/TP)', prefix: 'BAF', interact: 'toggle',
    props: { n: '6', model: '' },
    fields: [{ key: 'n', label: 'Número de circuitos', type: 'select', options: ['2', '3', '4', '6', '8', '10', '12'] }, { key: 'model', label: 'Modelo (ex.: CWBAN 3TC)', type: 'text' }],
    terms(c) { const n = +c.props.n || 6; return [...[...Array(n).keys()].map((k) => [0, 20 * k, String(2 * k + 1)]), ...[...Array(n).keys()].map((k) => [60, 20 * k, String(2 * k + 2)])]; },
    box: (c) => [-2, -26, 62, 20 * ((+c.props.n || 6) - 1) + 12],
    draw(g) {
      const n = +g.c.props.n || 6, open = g.S && V.dev(g.S, g.c).on === false;
      g.rect(8, -10, 44, 20 * (n - 1) + 20, null);
      g.text(30, -18, g.c.props.name, { size: 12, bold: true, align: 'center' });
      if (g.c.props.model) g.text(30, 20 * (n - 1) + 18, g.c.props.model, { size: 7, align: 'center', color: '#444' });
      for (let k = 0; k < n; k++) {
        const y = 20 * k;
        g.line(0, y, 14, y); g.line(46, y, 60, y);
        g.circle(16, y, 2); g.circle(44, y, 2);
        if (open) g.line(18, y, 40, y - 8); else g.line(18, y, 42, y);
        small(g, 1, y - 5, String(2 * k + 1)); small(g, 54, y - 5, String(2 * k + 2));
      }
      if (open) g.text(30, 20 * (n - 1) + 28, 'EM TESTE', { size: 7, bold: true, align: 'center', color: '#b45309' });
    },
    conduct(c, S) { if (V.dev(S, c).on === false) return []; const n = +c.props.n || 6; return [...Array(n).keys()].map((k) => [k, k + n]); },
    toggle(c, S) { const d = V.dev(S, c); d.on = d.on === false; },
  });
  // ---------- símbolos unifilares (desenho; o nome liga ao TC/TP trifilar e ao relé) ----------
  def({
    type: 'tc_u', cat: 'inst', name: 'TC (unifilar)', prefix: 'TC',
    props: Object.assign({}, tcProps), fields: tcFields,
    terms(c) { return c.props.cores === '1' ? [[0, 0, ''], [0, 80, ''], [-30, 40, 'S']] : [[0, 0, ''], [0, 120, ''], [-30, 40, 'S1'], [-30, 80, 'S2']]; },
    box: (c) => [-30, -2, 24, c.props.cores === '1' ? 82 : 122],
    draw(g) {
      const two = g.c.props.cores !== '1', H = two ? 120 : 80, P = g.c.props;
      const ys = two ? [40, 80] : [40];
      g.line(0, 0, 0, H);
      for (const y of ys) { g.circle(0, y, 15); g.line(-30, y, -15, y); }
      g.line(22, ys[0] - 20, 22, ys[ys.length - 1] + 20);
      const I = V.tcInfo(P);
      infoLines(g, 28, ys[0] - 12, [P.name, I.ratio, I.l1, two ? I.l2 : '']);
    },
    conduct() { return [[0, 1]]; },
  });
  def({
    type: 'tp_u', cat: 'inst', name: 'TP (unifilar)', prefix: 'TP',
    props: Object.assign({}, tpProps), fields: tpFields,
    terms: [[0, 0, 'H'], [-30, 40, 'X']], box: [-30, -2, 14, 52],
    draw(g) {
      const P = g.c.props;
      g.line(0, 0, 0, 16); g.circle(0, 26, 10); g.circle(0, 40, 10); g.line(-30, 40, -10, 40);
      const I = V.tpInfo(P);
      infoLines(g, 16, 18, [P.name, I.ratio, [I.pw, I.cls].filter(Boolean).join(' ')]);
    },
  });

  // ======================= PROTEÇÃO: CORRENTES, DISJUNTOR 52 E RELÉ =======================
  // grandezas com unidade escolhida numa lista (potência ou corrente): { v (W, VA ou A), u }
  const QMULT = { A: 1, kA: 1e3, W: 1, kW: 1e3, MW: 1e6, VA: 1, kVA: 1e3, MVA: 1e6, cv: 735.5 };
  V.qty = (P, key) => { const v = num(P[key]); if (!(v > 0)) return null; const u = String(P[key + 'U'] || ''); return { v: v * (QMULT[u] || 1), u }; };
  const fmtA = (i) => (i >= 1000 ? (i / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kA' : i.toLocaleString('pt-BR', { maximumFractionDigits: i < 10 ? 2 : 1 }) + ' A');
  V.fmtA = fmtA;
  const FP = ['1,00', '0,98', '0,95', '0,92', '0,90', '0,85', '0,80', '0,70'];

  // Carga trifásica equivalente: é ela que faz circular corrente pelos TCs (potência ou corrente + fator de potência).
  // A fonte define a tensão e o nível de curto; a carga diz quanto e por onde a corrente passa.
  def({
    type: 'carga3', cat: 'inst', name: 'Carga trifásica equivalente (define a corrente)', prefix: 'CG',
    props: { pl: 500, plU: 'kW', fp: '0,92', modo: 'consumo' },
    fields: [
      { key: 'pl', label: 'Potência ou corrente da carga (a corrente sai da potência e da tensão da fonte)', type: 'volt', units: ['kW', 'MW', 'kVA', 'MVA', 'A', 'kA'], placeholder: 'sem carga' },
      { key: 'fp', label: 'Fator de potência (indutivo)', type: 'select', options: FP },
      { key: 'modo', label: 'Sentido da potência', type: 'select', options: ['consumo', 'geração (potência reversa)'] },
    ],
    terms: [[0, 0, 'L1'], [20, 0, 'L2'], [40, 0, 'L3']], box: [-8, -2, 48, 58],
    draw(g) {
      const P = g.c.props, gen = /gera/.test(P.modo), cur = g.S && g.S.cur && g.S.cur[g.c.id];
      for (const x of [0, 20, 40]) g.line(x, 0, x, 14);
      g.line(0, 14, 40, 14); g.line(20, 14, 20, 22);
      if (gen) g.lines([[12, 34], [20, 22], [28, 34]], true); else g.lines([[12, 22], [28, 22], [20, 34]], true);
      ['L1', 'L2', 'L3'].forEach((s, i) => small(g, i * 20 + 3, 5, s));
      const q = V.qty(P, 'pl');
      infoLines(g, 34, 28, [P.name, q ? `${String(P.pl).replace('.', ',')} ${P.plU} · fp ${P.fp}${gen ? ' · geração' : ''}` : 'sem carga']);
      if (cur && cur.I) g.text(20, 46, 'I = ' + fmtA(cur.I), { size: 8, bold: true, align: 'center', color: '#b91c1c' });
    },
    loadCur(c) {
      const q = V.qty(c.props, 'pl'), fp = num(c.props.fp) || 1, gen = /gera/.test(c.props.modo);
      if (!q) return null;
      if (/A$/.test(q.u) && !/VA$/.test(q.u)) return { I: q.v, fp, gen };
      return { S: /VA$/.test(q.u) ? q.v : q.v / fp, fp, gen };
    },
  });
  // motor trifásico: potência opcional (a corrente nominal entra nos TCs)
  Object.assign(D.m3.props, { pm: '', pmU: 'kW', fp: '0,85', eta: '0,92' });
  D.m3.fields.push(
    { key: 'pm', label: 'Potência no eixo (vazio = não entra no cálculo de corrente)', type: 'volt', units: ['kW', 'cv'], placeholder: 'não calcula' },
    { key: 'fp', label: 'Fator de potência', type: 'select', options: ['0,95', '0,90', '0,87', '0,85', '0,82', '0,80', '0,75'] },
    { key: 'eta', label: 'Rendimento', type: 'select', options: ['0,97', '0,96', '0,95', '0,94', '0,92', '0,90', '0,88', '0,85'] },
  );
  Object.assign(D.m3.props, { kp: '6', tp: '3 s' });
  D.m3.fields.push(
    { key: 'kp', label: 'Partida direta: corrente de partida (Ip/In)', type: 'select', options: ['1', '4', '5', '6', '7', '8'], show: (P) => !!P.pm },
    { key: 'tp', label: 'Tempo de partida', type: 'select', options: ['1 s', '2 s', '3 s', '5 s', '8 s', '10 s', '15 s'], show: (P) => !!P.pm && P.kp !== '1' },
  );
  D.m3.loadCur = (c) => { const q = V.qty(c.props, 'pm'), fp = num(c.props.fp) || 0.85, eta = num(c.props.eta) || 0.92; return q ? { S: q.v / (eta * fp), fp } : null; };

  // Ponto de falta: clique na simulação para aplicar/eliminar. Corrente pelo nível de curto da fonte.
  def({
    type: 'falta', cat: 'inst', name: 'Ponto de falta (curto-circuito para ensaio do relé)', prefix: 'FT', interact: 'toggle',
    props: { tipo: 'trifásica', fases2: 'L2-L3', fase1: 'L1', ift: '100 %', nat: 'permanente' },
    fields: [
      { key: 'tipo', label: 'Tipo de falta', type: 'select', options: ['trifásica', 'bifásica', 'fase-terra'] },
      { key: 'fases2', label: 'Fases em curto', type: 'select', options: ['L1-L2', 'L2-L3', 'L3-L1'], show: (P) => P.tipo === 'bifásica' },
      { key: 'fase1', label: 'Fase para a terra', type: 'select', options: ['L1', 'L2', 'L3'], show: (P) => P.tipo === 'fase-terra' },
      { key: 'ift', label: 'Corrente fase-terra (% da trifásica)', type: 'select', options: ['100 %', '60 %', '30 %', '10 %', '2 % (alta impedância)'], show: (P) => P.tipo === 'fase-terra' },
      { key: 'nat', label: 'Natureza', type: 'select', options: ['permanente', 'transitória (extingue ao desenergizar)'] },
    ],
    terms: [[0, 0, 'L1'], [20, 0, 'L2'], [40, 0, 'L3'], [60, 0, 'PE']], box: [-8, -2, 68, 52],
    draw(g) {
      const P = g.c.props, on = g.S && V.dev(g.S, g.c).fault, cur = g.S && g.S.cur && g.S.cur[g.c.id];
      for (const x of [0, 20, 40, 60]) g.line(x, 0, x, 12);
      ['L1', 'L2', 'L3', 'PE'].forEach((s, i) => small(g, i * 20 + 3, 5, s));
      g.rect(-4, 12, 68, 18, on ? '#fecaca' : null);
      if (on) g.color('#dc2626');
      g.lines([[24, 14], [34, 21], [28, 21], [38, 28]]); g.lines([[34, 28], [38, 28], [37, 24]]);
      g.color(null);
      const tx = P.tipo === 'trifásica' ? '3F' : P.tipo === 'bifásica' ? P.fases2 : P.fase1 + '-T';
      g.text(4, 21, tx, { size: 7, bold: true });
      g.text(62, 21, /trans/.test(P.nat) ? 'trans.' : 'perm.', { size: 6.5, align: 'right', color: '#64748b' });
      g.text(-6, 40, P.name, { size: 9, bold: true });
      if (on) g.text(30, 40, cur && cur.Ik ? 'FALTA ' + fmtA(cur.Ik) : 'FALTA (sem tensão)', { size: 7.5, bold: true, color: '#dc2626' });
    },
    toggle(c, S) { const d = V.dev(S, c); d.fault = !d.fault; },
    describe(c, S) { return V.dev(S, c).fault ? `falta ${c.props.tipo} APLICADA` : 'falta eliminada'; },
  });

  // ---------- kit de média tensão: transformador de potência, cabo, mufla, para-raios, seccionadora 89, unifilares ----------
  const kvNum = (s) => { const t = String(s || ''); const v = num(t); return /kV/i.test(t) ? v * 1000 : v; };
  // "380/220 V" → { vll: 380, vln: 220 } · "13,8 kV" → { vll: 13800 }
  const vPair = (s) => { const t = String(s || ''), m = t.match(/([\d.,]+)\s*\/\s*([\d.,]+)/), k = /kV/i.test(t) ? 1000 : 1; return m ? { vll: num(m[1]) * k, vln: num(m[2]) * k } : { vll: kvNum(t), vln: kvNum(t) / Math.sqrt(3) }; };
  V.vPair = vPair;
  const TRP_S = ['75 kVA', '112,5 kVA', '150 kVA', '225 kVA', '300 kVA', '500 kVA', '750 kVA', '1000 kVA', '1500 kVA', '2000 kVA', '2500 kVA', '3750 kVA', '5 MVA', '10 MVA', '12,5 MVA', '20 MVA'];
  const TRP_VP = ['13,8 kV', '11,4 kV', '23,1 kV', '34,5 kV', '69 kV', '138 kV'];
  const TRP_VS = ['380/220 V', '220/127 V', '440/254 V', '480/277 V', '4,16 kV', '13,8 kV', '23,1 kV', '34,5 kV'];
  const sVA = (s) => { const t = String(s || ''); return num(t) * (/MVA/.test(t) ? 1e6 : /kVA/.test(t) ? 1e3 : 1); };
  // impedância série em ohms (fasor) — usada no cálculo de curto pela rede
  const zPol = (m, deg) => ({ re: m * Math.cos((deg * Math.PI) / 180), im: m * Math.sin((deg * Math.PI) / 180) });
  def({
    type: 'trafo_p', cat: 'inst', name: 'Transformador de potência (trifásico)', prefix: 'TR', trafoP: true,
    props: { sn: '500 kVA', vp: '13,8 kV', vs: '380/220 V', z: '4,5', lig: 'Dyn1', sys: '' },
    fields: [
      { key: 'sn', label: 'Potência nominal', type: 'select', options: TRP_S },
      { key: 'vp', label: 'Tensão primária (entre fases)', type: 'select', options: TRP_VP },
      { key: 'vs', label: 'Tensão secundária', type: 'select', options: TRP_VS },
      { key: 'z', label: 'Impedância percentual Z (%)', type: 'select', options: ['3,5', '4,0', '4,5', '5,0', '5,5', '6,0', '7,0', '8,0', '10,0', '12,0'] },
      { key: 'lig', label: 'Ligação', type: 'select', options: ['Dyn1', 'Dyn11', 'YNyn0', 'Dd0', 'YNd1'] },
      { key: 'sys', label: 'Nome do sistema secundário (vazio = nome do transformador)', type: 'text' },
    ],
    terms: [[0, 0, 'H1'], [20, 0, 'H2'], [40, 0, 'H3'], [0, 120, 'X1'], [20, 120, 'X2'], [40, 120, 'X3'], [60, 120, 'X0']],
    optTerms: [6],
    box: [-6, -2, 66, 122],
    loads: [[0, 1], [1, 2]],
    vRated: (c) => ({ v: kvNum(c.props.vp), ac: true }),
    zSer(c) { const P = c.props, vs = vPair(P.vs).vll, sn = sVA(P.sn) || 5e5; return zPol(((num(P.z) || 5) / 100) * (vs * vs) / sn, 80); },
    draw(g) {
      const P = g.c.props, on = g.on && g.on.on;
      for (const x of [0, 20, 40]) g.line(x, 0, x, 12);
      g.line(0, 12, 40, 12); g.line(20, 12, 20, 22);
      g.circle(20, 40, 18, on ? '#fef3c7' : null); g.circle(20, 66, 18, on ? '#fef3c7' : null);
      g.line(20, 84, 20, 98); g.line(0, 98, 60, 98);
      for (const x of [0, 20, 40, 60]) g.line(x, 98, x, 120);
      // símbolos dos enrolamentos (D = triângulo, Y = estrela)
      const wind = (cy, kind) => {
        if (kind === 'd') g.lines([[14, cy + 5], [26, cy + 5], [20, cy - 6]], true);
        else { g.line(20, cy, 20, cy - 7); g.line(20, cy, 14, cy + 4); g.line(20, cy, 26, cy + 4); }
      };
      const L = String(P.lig || 'Dyn1');
      wind(38, L[0].toLowerCase()); wind(68, (L.match(/^[A-Z]+N?([a-z])/) || [0, 'y'])[1]);
      ['H1', 'H2', 'H3'].forEach((s, i) => small(g, i * 20 + 3, 6, s));
      ['X1', 'X2', 'X3', 'X0'].forEach((s, i) => small(g, i * 20 + 3, 116, s));
      infoLines(g, 44, 34, [P.name, P.sn, `${P.vp} / ${P.vs}`, `Z ${P.z} % · ${P.lig}`]);
    },
    sources(c, S) {
      const e = S.en[c.id];
      if (!e || !e.on || !e.pots || !e.pots[0] || !e.pots[1]) return {};
      const pp = [e.pots[0][0], e.pots[0][1], e.pots[1][1]];
      const bases = pp.map(V.potBase);
      if (!bases.every((b) => V.PHASES.includes(b)) || new Set(bases).size < 3) return {};
      const P = c.props, sys = (P.sys || '').trim() || P.name || 'TR', vp = kvNum(P.vp), vs = vPair(P.vs);
      const pv = V.pairVolt(pp[0], pp[1], S), vll = pv && vp ? (pv.v * vs.vll) / vp : vs.vll;
      if (S.vl) S.vl[sys] = { vll, vln: vll / Math.sqrt(3), trafo: c.id };
      const m = { 3: bases[0] + '~' + sys, 4: bases[1] + '~' + sys, 5: bases[2] + '~' + sys };
      if (/n/.test(String(P.lig).slice(1))) m[6] = 'N~' + sys;
      return m;
    },
  });
  // transformador de potência — símbolo unifilar (só desenho; o nome liga ao trifilar)
  def({
    type: 'trafo_u', cat: 'inst', name: 'Transformador de potência (unifilar)', prefix: 'TR',
    props: { sn: '500 kVA', vp: '13,8 kV', vs: '380/220 V', z: '4,5', lig: 'Dyn1' },
    fields: [
      { key: 'sn', label: 'Potência nominal', type: 'select', options: TRP_S },
      { key: 'vp', label: 'Tensão primária', type: 'select', options: TRP_VP },
      { key: 'vs', label: 'Tensão secundária', type: 'select', options: TRP_VS },
      { key: 'z', label: 'Impedância Z (%)', type: 'select', options: ['3,5', '4,0', '4,5', '5,0', '5,5', '6,0', '7,0', '8,0', '10,0', '12,0'] },
      { key: 'lig', label: 'Ligação', type: 'select', options: ['Dyn1', 'Dyn11', 'YNyn0', 'Dd0', 'YNd1'] },
    ],
    terms: [[0, 0, ''], [0, 100, '']], box: [-22, -2, 22, 102],
    draw(g) {
      const P = g.c.props;
      g.line(0, 0, 0, 22); g.circle(0, 40, 18); g.circle(0, 60, 18); g.line(0, 78, 0, 100);
      infoLines(g, 24, 30, [P.name, P.sn, `${P.vp} / ${P.vs}`, `Z ${P.z} % · ${P.lig}`]);
    },
    conduct() { return [[0, 1]]; },
  });

  // cabo de potência trifásico: impedância (curto e queda de tensão)
  const CAB_S = ['2,5', '4', '6', '10', '16', '25', '35', '50', '70', '95', '120', '150', '185', '240', '300', '400', '500', '630'];
  def({
    type: 'cabo3', cat: 'inst', name: 'Cabo de potência trifásico (comprimento e seção)', prefix: 'CB',
    props: { sec: '50', mat: 'Cobre', comp: 100, iso: '8,7/15 kV' },
    fields: [
      { key: 'sec', label: 'Seção por fase (mm²)', type: 'select', options: CAB_S },
      { key: 'mat', label: 'Condutor', type: 'select', options: ['Cobre', 'Alumínio'] },
      { key: 'comp', label: 'Comprimento (m)', type: 'number', min: 1 },
      { key: 'iso', label: 'Isolação', type: 'select', options: ['0,6/1 kV', '3,6/6 kV', '6/10 kV', '8,7/15 kV', '12/20 kV', '15/25 kV', '20/35 kV'] },
    ],
    terms: [[0, 0, ''], [20, 0, ''], [40, 0, ''], [0, 80, ''], [20, 80, ''], [40, 80, '']], box: [-8, -2, 48, 82],
    zSer(c) {
      const P = c.props, A = num(P.sec) || 50, L = Math.max(0, num(P.comp)), rho = /Al/i.test(P.mat) ? 0.036 : 0.0225;
      const R = (rho * L) / A, X = (/0,6\/1/.test(P.iso) ? 0.08 : 0.12) * (L / 1000);
      return { re: R, im: X };
    },
    draw(g) {
      const P = g.c.props, cur = g.S && g.S.brI && g.S.brI[g.c.id];
      for (const x of [0, 20, 40]) g.line(x, 0, x, 80);
      g.lines([[-6, 34], [46, 34], [46, 46], [-6, 46]], true);
      g.line(-6, 34, -6, 46);
      infoLines(g, 52, 30, [P.name, `3 × ${P.sec} mm² ${/Al/i.test(P.mat) ? 'Al' : 'Cu'} · ${String(P.comp).replace('.', ',')} m`, P.iso]);
      if (cur && cur.Imax > 0.05) g.text(52, 64, `I = ${fmtA(cur.Imax)}${cur.dv ? ' · ΔV ' + cur.dv.toFixed(2).replace('.', ',') + ' %' : ''}`, { size: 7.5, bold: true, color: '#b91c1c' });
    },
    conduct() { return [[0, 3], [1, 4], [2, 5]]; },
    ser: () => [[0, 3], [1, 4], [2, 5]],
  });
  // mufla (terminação de cabo) — unipolar, passa a corrente
  def({
    type: 'mufla', cat: 'inst', name: 'Mufla (terminação de cabo)', prefix: 'MF',
    props: { tipo: 'terminal externa', kv: '15 kV', sec: '50' },
    fields: [
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['terminal externa', 'terminal interna', 'desconectável (cotovelo)', 'emenda'] },
      { key: 'kv', label: 'Tensão', type: 'select', options: HH_KV },
      { key: 'sec', label: 'Seção do cabo (mm²)', type: 'select', options: CAB_S },
    ],
    terms: [[0, 0, ''], [0, 50, '']], box: [-10, -2, 10, 52],
    draw(g) {
      const P = g.c.props;
      g.line(0, 0, 0, 14);
      if (/emenda/.test(P.tipo)) { g.lines([[-8, 18], [8, 18], [8, 32], [-8, 32]], true); g.line(0, 32, 0, 50); }
      else { g.lines([[-9, 14], [9, 14], [0, 32]], true); g.line(0, 32, 0, 50); if (/interna/.test(P.tipo)) g.line(-9, 10, 9, 10); }
      infoLines(g, 12, 18, [P.name, `${P.sec} mm² · ${P.kv}`]);
    },
    conduct() { return [[0, 1]]; },
  });
  // para-raios: linha ↔ terra (não conduz em regime; aparece no Verificar se a terra estiver solta)
  def({
    type: 'pr', cat: 'inst', name: 'Para-raios (pára-raios de óxido de zinco)', prefix: 'PR',
    props: { ur: '12 kV', inom: '10 kA' },
    fields: [
      { key: 'ur', label: 'Tensão nominal (Ur)', type: 'select', options: ['3 kV', '6 kV', '9 kV', '12 kV', '15 kV', '18 kV', '21 kV', '24 kV', '30 kV', '36 kV'] },
      { key: 'inom', label: 'Corrente de descarga nominal', type: 'select', options: ['5 kA', '10 kA', '20 kA'] },
    ],
    terms: [[0, 0, 'L'], [0, 70, 'T']], box: [-10, -2, 10, 72],
    draw(g) {
      const P = g.c.props;
      g.line(0, 0, 0, 16); g.rect(-7, 16, 14, 34); g.line(0, 50, 0, 70);
      g.line(0, 22, 0, 40); g.lines([[-3, 35], [0, 41], [3, 35]]);
      g.line(-6, 66, 6, 66); g.line(-4, 69, 4, 69);
      infoLines(g, 12, 24, [P.name, `${P.ur} · ${P.inom}`]);
    },
  });
  // seccionadora tripolar de média tensão (89): não interrompe carga
  def({
    type: 'sec89', cat: 'inst', name: 'Seccionadora tripolar de média tensão (89)', prefix: 'SC', sec89: true, interact: 'toggle',
    props: { In: '630 A', kv: '15 kV', lam: 'sem lâmina de terra' },
    fields: [
      { key: 'In', label: 'Corrente nominal', type: 'select', options: ['400 A', '630 A', '800 A', '1250 A', '2000 A'] },
      { key: 'kv', label: 'Tensão nominal', type: 'select', options: HH_KV },
      { key: 'lam', label: 'Lâmina de terra', type: 'select', options: ['sem lâmina de terra', 'com lâmina de terra'] },
    ],
    terms: [[0, 0, '1'], [20, 0, '3'], [40, 0, '5'], [0, 60, '2'], [20, 60, '4'], [40, 60, '6']], box: [-32, -2, 54, 62],
    draw(g) {
      const on = g.S ? V.dev(g.S, g.c).on : true;
      [0, 20, 40].forEach((x, i) => {
        g.line(x, 0, x, 20); g.line(x, 40, x, 60);
        g.line(x - 4, 20, x + 4, 20);
        on ? g.line(x, 40, x - 2, 19) : g.line(x, 40, x - 12, 22);
        small(g, x + 4, 5, String(2 * i + 1)); small(g, x + 4, 55, String(2 * i + 2));
      });
      link(g, -22, bladeX(40, 'no', on));
      g.text(-26, 30, '89', { size: 7, bold: true, align: 'center' });
      if (/com/.test(g.c.props.lam)) { g.line(-8, 48, -8, 56); g.line(-12, 56, -4, 56); g.line(-11, 58, -5, 58); g.line(0, 48, -8, 48); }
      nameLabel(g, 50, 24);
      g.text(50, 36, `${g.c.props.In} · ${g.c.props.kv}`, { size: 7, color: '#666' });
      if (g.S) g.text(50, 47, on ? 'FECHADA' : 'ABERTA', { size: 7, bold: true, color: on ? '#b91c1c' : '#15803d' });
    },
    conduct(c, S) { return V.dev(S, c).on ? [[0, 3], [1, 4], [2, 5]] : []; },
    ser: () => [[0, 3], [1, 4], [2, 5]],
    toggle(c, S) {
      const d = V.dev(S, c), b = S.brI && S.brI[c.id];
      if (d.on && b && b.Imax > 1) (S.warnQ || (S.warnQ = [])).push(`${c.props.name}: seccionadora aberta EM CARGA (${fmtA(b.Imax)}) — a 89 não interrompe corrente; abra antes o disjuntor`);
      d.on = !d.on;
    },
    describe(c, S) { return V.dev(S, c).on ? 'seccionadora FECHADA' : 'seccionadora ABERTA'; },
  });
  // símbolos unifilares do 52 e da 89: espelham o equipamento trifilar de mesmo nome (clique opera os dois)
  const uniDef = (type, name, prefix, kind) => def({
    type, cat: 'inst', name, prefix, uniOf: kind, interact: 'toggle',
    props: {},
    terms: [[0, 0, ''], [0, 60, '']], box: [-14, -2, 40, 62],
    draw(g) {
      const S = g.S, nm = g.c.props.name, m = S && S.nameOn && S.nameOn[nm];
      const on = S ? (m !== undefined ? m : V.dev(S, g.c).on) : kind === 'sec';
      g.line(0, 0, 0, 18); g.line(0, 42, 0, 60);
      on ? g.line(0, 42, -2, 18) : g.line(0, 42, -12, 21);
      if (kind === 'cb') { g.line(-3, 15, 3, 21); g.line(-3, 21, 3, 15); }
      else g.line(-4, 18, 4, 18);
      nameLabel(g, 8, 30);
      g.text(8, 41, kind === 'cb' ? '52' : '89', { size: 7, color: '#666' });
      if (S) g.text(8, 51, on ? (kind === 'cb' ? 'FECHADO' : 'FECHADA') : kind === 'cb' ? 'ABERTO' : 'ABERTA', { size: 7, bold: true, color: on ? '#b91c1c' : '#15803d' });
    },
    conduct(c, S) { const m = S.nameOn && S.nameOn[c.props.name]; return (m !== undefined ? m : V.dev(S, c).on) ? [[0, 1]] : []; },
    toggle(c, S) { (S.uniToggle || (S.uniToggle = [])).push({ name: c.props.name, id: c.id, kind }); },
  });
  uniDef('cb52_u', 'Disjuntor 52 (unifilar)', 'DJ', 'cb');
  uniDef('sec89_u', 'Seccionadora 89 (unifilar)', 'SC', 'sec');

  // conjunto de 3 TPs fase-terra com secundário em delta aberto (3V0 medido para o 59N, entrada V4 do relé)
  def({
    type: 'tp_da', cat: 'inst', name: 'TPs com secundário em delta aberto (3V0)', prefix: 'TP',
    props: { vp: '13,8 kV', vsd: '115/3 V' },
    fields: [
      { key: 'vp', label: 'Tensão primária (entre fases)', type: 'select', options: TRP_VP },
      { key: 'vsd', label: 'Tensão por enrolamento do delta aberto', type: 'select', options: ['115/3 V', '110/3 V', '115/√3 V', '110/√3 V'] },
    ],
    terms: [[0, 0, 'A'], [20, 0, 'B'], [40, 0, 'C'], [60, 0, 'N'], [90, 30, 'da'], [90, 50, 'dn']], box: [-6, -2, 92, 72],
    daRatio(c) { const t = String(c.props.vsd), v = num(t) / (/√3/.test(t) ? Math.sqrt(3) : 3); return v / (kvNum(c.props.vp) / Math.sqrt(3) || 1); },
    draw(g) {
      const P = g.c.props;
      for (const x of [0, 20, 40]) { g.line(x, 0, x, 14); g.circle(x, 22, 7); g.circle(x, 32, 7); g.line(x, 39, x, 46); }
      g.line(0, 46, 60, 46); g.line(60, 0, 60, 46);
      // delta aberto
      g.lines([[66, 60], [74, 24], [82, 60]]); g.line(66, 60, 72, 60);
      g.line(82, 50, 90, 50); g.line(74, 24, 74, 30); g.line(74, 30, 90, 30);
      small(g, 3, 6, 'A'); small(g, 23, 6, 'B'); small(g, 43, 6, 'C'); small(g, 63, 6, 'N');
      small(g, 84, 26, 'da'); small(g, 84, 58, 'dn');
      infoLines(g, 0, 58, [P.name, `${P.vp}/√3 : ${P.vsd}`]);
    },
  });

  // ---------- disjuntor de média tensão (52), bobinas e contatos auxiliares ----------
  def({
    type: 'cb52', cat: 'inst', name: 'Disjuntor de média tensão (52)', prefix: 'DJ', cb52: true, breaker: true, interact: 'toggle',
    props: { In: '630 A', kv: '15 kV', icc: '16 kA' },
    fields: [
      { key: 'In', label: 'Corrente nominal', type: 'select', options: ['400 A', '630 A', '800 A', '1250 A', '1600 A', '2000 A', '2500 A', '3150 A'] },
      { key: 'kv', label: 'Tensão nominal', type: 'select', options: HH_KV },
      { key: 'icc', label: 'Capacidade de interrupção', type: 'select', options: ['12,5 kA', '16 kA', '20 kA', '25 kA', '31,5 kA', '40 kA'] },
    ],
    // borne 7 = mecanismo (ligação opcional ao símbolo de funções do relé, como no unifilar)
    terms: [[0, 0, '1'], [20, 0, '3'], [40, 0, '5'], [0, 60, '2'], [20, 60, '4'], [40, 60, '6'], [-28, 36, 'CMD']], optTerms: [6], cmdTerm: 6,
    box: [-36, -2, 54, 62],
    draw(g) {
      const on = g.S ? V.dev(g.S, g.c).on : false;
      [0, 20, 40].forEach((x, i) => {
        contact(g, x, 'no', on);
        g.line(x - 3, 17, x + 3, 23); g.line(x - 3, 23, x + 3, 17);
        small(g, x + 4, 5, String(2 * i + 1)); small(g, x + 4, 55, String(2 * i + 2));
      });
      link(g, -22, bladeX(40, 'no', on));
      g.rect(-34, 24, 12, 12, g.S ? (on ? '#fecaca' : '#bbf7d0') : null);
      g.text(-28, 30, '52', { size: 6.5, bold: true, align: 'center' });
      nameLabel(g, 50, 24);
      g.text(50, 36, `${g.c.props.In} · ${g.c.props.kv}`, { size: 7, color: '#666' });
      if (g.S) g.text(50, 47, on ? 'FECHADO' : 'ABERTO', { size: 7, bold: true, color: on ? '#b91c1c' : '#15803d' });
    },
    conduct(c, S) { return V.dev(S, c).on ? [[0, 3], [1, 4], [2, 5]] : []; },
    ser: () => [[0, 3], [1, 4], [2, 5]],
    toggle(c, S) { const d = V.dev(S, c); d.on = !d.on; },
    describe(c, S) { return V.dev(S, c).on ? 'disjuntor FECHADO (manual)' : 'disjuntor ABERTO (manual)'; },
  });
  // bobinas de abertura / fechamento: o nome é o do disjuntor que elas comandam
  const cbCoilDef = (type, name, kind, lbl) => def({
    type, cat: 'inst', name, prefix: 'DJ', cbCoil: kind,
    terms: [[0, 0, 'A1'], [0, 40, 'A2']], box: [-30, -2, 12, 42], loads: [[0, 1]],
    draw(g) {
      const on = g.on && g.on.on;
      g.line(0, 0, 0, 13); g.line(0, 27, 0, 40);
      g.rect(-10, 13, 20, 14, on ? '#ffc93c' : null);
      g.text(0, 20, lbl, { size: 7, bold: true, align: 'center' });
      small(g, 4, 6, 'A1'); small(g, 4, 34, 'A2');
      nameLabel(g, 14, 20);
    },
  });
  cbCoilDef('cb_trip', 'Bobina de abertura do disjuntor 52 (BA)', 'trip', 'BA');
  cbCoilDef('cb_close', 'Bobina de fechamento do disjuntor 52 (BF)', 'close', 'BF');
  family({ id: 'aux52', cat: 'inst', name: 'Contato auxiliar do disjuntor 52 (NA = 52a, NF = 52b)', prefix: 'DJ', link: 'breaker', nums: 'aux', act: (c, S) => !(S.brkOff && S.brkOff[c.props.name]), forms: ['no', 'nc'] });

  // ---------- relé de proteção ----------
  V.ANSI = [
    ['50', 'Sobrecorrente instantânea de fase'],
    ['51', 'Sobrecorrente temporizada de fase'],
    ['50N', 'Sobrecorrente instantânea de neutro (residual)'],
    ['51N', 'Sobrecorrente temporizada de neutro (residual)'],
    ['50G', 'Sobrecorrente de terra medida (IL4 / TC toroidal)'],
    ['51V', 'Sobrecorrente com restrição de tensão'],
    ['46', 'Desequilíbrio de corrente (sequência negativa)'],
    ['37', 'Subcorrente'],
    ['49', 'Sobrecarga (imagem térmica)'],
    ['67', 'Direcional de sobrecorrente de fase'],
    ['67N', 'Direcional de sobrecorrente de neutro'],
    ['32', 'Direcional de potência (potência reversa)'],
    ['27', 'Subtensão'],
    ['59', 'Sobretensão'],
    ['59N', 'Sobretensão de neutro (3V0)'],
    ['47', 'Tensão de sequência negativa (sequência de fases)'],
    ['81U', 'Subfrequência'],
    ['81O', 'Sobrefrequência'],
    ['50BF', 'Falha de disjuntor'],
    ['79', 'Religamento automático'],
    ['86', 'Bloqueio (lockout) com rearme'],
    ['74TC', 'Supervisão do circuito de disparo'],
    ['25', 'Verificação de sincronismo (só desenho)'],
  ];
  const CURVES = (V.REL_CURVES = ['IEC NI — normalmente inversa', 'IEC MI — muito inversa', 'IEC EI — extremamente inversa', 'IEC LI — inversa longa', 'Tempo definido']);
  const DIRS = ['frente (para a carga)', 'reversa (para a fonte)'];
  // ajustes de cada função: [chave, rótulo curto, padrão, unidade] — número ou lista
  // correntes em A primário; tensões em % da nominal (fase-fase, ou fase-neutro em 59N/47)
  const REL_SET = (V.REL_SET = [
    ['50', [['p50', 'Partida', 2000, 'A'], ['t50', 'Tempo', 0.05, 's']]],
    ['51', [['p51', 'Partida Is', 120, 'A'], ['c51', 'Curva', CURVES[0]], ['k51', 'Multiplicador TMS', 0.1, '']]],
    ['50N', [['p50n', 'Partida 3I0', 400, 'A'], ['t50n', 'Tempo', 0.05, 's']]],
    ['51N', [['p51n', 'Partida 3I0', 20, 'A'], ['c51n', 'Curva', CURVES[0]], ['k51n', 'Multiplicador TMS', 0.1, '']]],
    ['50G', [['p50g', 'Partida IL4', 5, 'A'], ['t50g', 'Tempo', 0.3, 's']]],
    ['51V', [['p51v', 'Partida Is', 150, 'A'], ['c51v', 'Curva', CURVES[0]], ['k51v', 'Multiplicador TMS', 0.1, '']]],
    ['46', [['p46', 'Partida I2', 30, 'A'], ['t46', 'Tempo', 3, 's']]],
    ['37', [['p37', 'Atua abaixo de', 10, 'A'], ['t37', 'Tempo', 5, 's']]],
    ['49', [['ib49', 'Corrente de disparo k·IB', 150, 'A'], ['tau49', 'Constante de tempo τ', 1, 'min']]],
    ['67', [['p67', 'Partida', 200, 'A'], ['t67', 'Tempo', 0.3, 's'], ['d67', 'Direção', DIRS[0]]]],
    ['67N', [['p67n', 'Partida 3I0', 20, 'A'], ['t67n', 'Tempo', 0.3, 's'], ['d67n', 'Direção', DIRS[0]]]],
    ['32', [['p32', 'Potência reversa', 100, 'kW'], ['t32', 'Tempo', 2, 's']]],
    ['27', [['v27', 'Partida', 80, '% Vn'], ['t27', 'Tempo', 2, 's']]],
    ['59', [['v59', 'Partida', 110, '% Vn'], ['t59', 'Tempo', 2, 's']]],
    ['59N', [['v59n', 'Partida 3V0', 20, '% Vfn'], ['t59n', 'Tempo', 1, 's']]],
    ['47', [['v47', 'Partida V2', 10, '% Vfn'], ['t47', 'Tempo', 1, 's']]],
    ['81U', [['f81u', 'Partida', 58.5, 'Hz'], ['t81u', 'Tempo', 1, 's']]],
    ['81O', [['f81o', 'Partida', 61.5, 'Hz'], ['t81o', 'Tempo', 1, 's']]],
    ['50BF', [['t50bf', 'Tempo de falha', 0.2, 's'], ['i50bf', 'Corrente de detecção', 10, 'A']]],
    ['79', [['n79', 'Religamentos', '1'], ['dt79', 'Tempo morto', 1, 's'], ['tr79', 'Tempo de recuperação', 10, 's']]],
  ]);
  // famílias do seletor de funções (mesma ordem de V.ANSI dentro de cada família)
  V.REL_GROUPS = [
    ['Fase', ['50', '51', '51V', '67']],
    ['Neutro e terra', ['50N', '51N', '50G', '67N']],
    ['Carga e potência', ['46', '37', '49', '32']],
    ['Tensão', ['27', '59', '59N', '47']],
    ['Frequência', ['81U', '81O']],
    ['Lógica e supervisão', ['79', '86', '50BF', '74TC', '25']],
  ];
  // matriz do 86 (saída de rearme manual): o que trava o fechamento até o rearme
  // padrão: disparos por falta (sobrecorrente, direcional, sequência negativa), disparo externo e o último disparo do 79
  V.REL_86_DEF = ['50', '51', '50N', '51N', '50G', '51V', '67', '67N', '46', 'ext', '79LO'];
  V.REL_86_X = { ext: 'Disparo externo (BI)', '79LO': 'Último disparo do 79 (religamento sem sucesso)' };
  V.rel86 = (P) => (Array.isArray(P.l86) ? P.l86 : V.REL_86_DEF);
  const relHas = (f) => (P) => (P.funcs || []).includes(f);
  const REL_DEF = (V.REL_DEF = {});
  const relFields = [
    { key: 'model', label: 'Modelo', type: 'text' },
    { key: 'funcs', label: 'Funções de proteção', type: 'relay' },
  ];
  for (const [f, list] of REL_SET) {
    for (const [key, txt, dv, unit] of list) {
      REL_DEF[key] = dv;
      const opts = /^c51/.test(key) ? CURVES : /^d67/.test(key) ? DIRS : key === 'n79' ? ['1', '2', '3', '4'] : null;
      relFields.push(opts ? { key, label: txt, type: 'select', options: opts, relay: f } : { key, label: txt, type: 'number', min: 0, step: 'any', unit, relay: f });
    }
  }
  const relFuncs = (P) => V.ANSI.map((a) => a[0]).filter((f) => (P.funcs || []).includes(f));
  const relFGeo = (P) => { const rows = Math.max(1, Math.ceil(relFuncs(P).length / 4)); return { rows, H: 30 * rows + 30 }; };
  // símbolo de força: grade de funções ANSI (padrão dos diagramas unifilares)
  def({
    type: 'rele_f', cat: 'inst', name: 'Relé de proteção — funções (símbolo do unifilar)', prefix: 'R', interact: 'hmi', relayPart: true,
    props: Object.assign({ model: '7SR5111', funcs: ['50', '51', '50N', '51N', '86'] }, REL_DEF),
    fields: relFields,
    // borne DJ: linha de trip (tracejada) até o borne de comando de um ou mais disjuntores
    terms: (c) => [[60, relFGeo(c.props).H, 'DJ']],
    box: (c) => [-2, -2, 132, relFGeo(c.props).H + 2],
    draw(g) {
      const P = g.c.props, G = relFGeo(P), fs = relFuncs(P), R = g.S && g.S.relay && g.S.relay[P.name];
      g.dash(true); g.rect(0, 20, 130, G.H - 20); g.dash(false);
      g.text(65, 9, [P.name, P.model].filter(Boolean).join(' - '), { size: 9, bold: true, align: 'center' });
      for (let k = 0; k < G.rows * 4; k++) {
        const x = 20 + 30 * (k % 4), y = 40 + 30 * Math.floor(k / 4), f = fs[k];
        const st = f && R && R.st && R.st[f];
        const red = R && R.ok && ((st && st.op) || (R.flags && R.flags[f]) || (f === '86' && R.lock));
        const fill = red ? '#fca5a5' : st && st.pk ? '#fde68a' : f === '79' && R && R.ok && R.arLO ? '#fca5a5' : f === '79' && R && R.ar && R.ar.st !== 'pronto' ? '#fde68a' : null;
        g.circle(x, y, 12, fill);
        if (f) g.text(x, y, f, { size: f.length > 3 ? 6 : 7.5, bold: true, align: 'center' });
      }
      if (R && !R.ok && R.hasBox) g.text(65, G.H + 9, 'relé sem alimentação auxiliar', { size: 7, color: '#dc2626', align: 'center' });
    },
  });

  // caixa de bornes de comando: BO, BI, entradas de tensão e corrente, alimentação e comunicação
  const BO = (V.REL_BO = {
    none: '— (não usada)', trip: 'TRIP — abre o disjuntor', close: 'Liga o disjuntor (comando / religamento)', lock: '86 — bloqueio atuado',
    rel: 'Fechamento liberado (86 rearmado)', alarm: 'Alarme', ok: 'Relé OK (watchdog)', bf: '50BF — redisparo a montante', ar: '79 — religamento em curso', lo79: '79 — bloqueio do religamento (79 LO)',
    ph: 'Atuação de fase (50/51/51V/46/67)', gnd: 'Atuação de neutro/terra (50N/51N/50G/67N)', volt: 'Atuação de tensão (27/59/59N/47)', freq: 'Atuação de frequência (81U/81O)', other: 'Atuação 32 / 37 / 49',
  });
  const BI = (V.REL_BI = {
    none: '— (não usada)', s52a: 'Estado do DJ — fechado (52a)', s52b: 'Estado do DJ — aberto (52b)', reset: 'Rearme do 86 e dos LEDs', blk79: 'Bloqueio do 79',
    open: 'Comando: abrir o DJ', close: 'Comando: fechar o DJ', ext: 'Disparo externo', tcs: 'Supervisão do circuito de disparo (74TC)', blk: 'Bloqueio das proteções',
  });
  const BO_SHORT = { none: '', trip: 'TRIP', close: 'LIGA DJ', lock: '86 ATUADO', rel: 'FECH. LIBERADO', alarm: 'ALARME', ok: 'RELÉ OK', bf: '50BF', ar: '79 EM CURSO', lo79: '79 BLOQUEADO', ph: 'ATUAÇÃO FASE', gnd: 'ATUAÇÃO N/T', volt: 'ATUAÇÃO TENSÃO', freq: 'ATUAÇÃO 81', other: 'ATUAÇÃO 32/37/49' };
  const BI_SHORT = { none: '', s52a: 'DJ FECHADO (52a)', s52b: 'DJ ABERTO (52b)', reset: 'REARME 86', blk79: 'BLOQUEIO 79', open: 'ABRIR DJ', close: 'FECHAR DJ', ext: 'DISPARO EXTERNO', tcs: '74TC', blk: 'BLOQUEIO PROT.' };
  V.relKey = (map, txt) => Object.keys(map).find((k) => map[k] === txt) || 'none';
  const T_BO = [['B2', 'B4'], ['B6', 'B8'], ['B10', 'B12'], ['B14', 'B16'], ['B18', 'B20'], ['B1', 'B3'], ['B5', 'B7'], ['C1', 'C3']];
  const T_BI = [['B9', 'B11'], ['C18', 'C20'], ['C22', 'C24'], ['C26', 'C28'], ['C9', 'C11'], ['C13', 'C15'], ['C17', 'C19'], ['C21', 'C23'], ['C25', 'C27']];
  const T_V = [['B13', 'B15'], ['B17', 'B19'], ['B21', 'B23'], ['B25', 'B27']];
  const T_I = [['C6', 'C8'], ['C10', 'C12'], ['C14', 'C16'], ['C2', 'C4']];
  const VCON = ['estrela (3 TPs fase-neutro)', 'V aberto (2 TPs fase-fase)'];
  const AUX = ['24–60 Vcc', '80–250 Vcc / 115 Vca'];
  const RW = 260;
  const relLayoutCache = new Map();
  V.relLayout = (P) => {
    const nBI = Math.min(9, +P.nBI || 3), nBO = Math.min(8, +P.nBO || 5), nV = P.nV === undefined ? 4 : +P.nV;
    const ck = [nBI, nBO, nV].join('|');
    if (relLayoutCache.has(ck)) return relLayoutCache.get(ck);
    const terms = [], idx = { bi: [], bo: [], v: [], il: [] }, secs = [], items = [];
    const pair = (x, y, a, b) => { const i = terms.length; terms.push([x, y, a], [x, y + 20, b]); return [i, i + 1]; };
    let y = 60;
    const group = (x, title, n, f) => { if (!n) return; secs.push({ x, y, t: title }); y += 10; for (let k = 0; k < n; k++) { f(k, y); y += 40; } y += 10; };
    group(0, 'ALIMENTAÇÃO AUXILIAR', 1, (k, yy) => { idx.aux = pair(0, yy, 'B22', 'B24'); items.push({ kind: 'aux', y: yy }); });
    group(0, 'ENTRADAS BINÁRIAS (BI)', nBI, (k, yy) => { idx.bi.push(pair(0, yy, ...T_BI[k])); items.push({ kind: 'bi', k, y: yy }); });
    group(0, 'ENTRADAS DE TENSÃO', nV, (k, yy) => { idx.v.push(pair(0, yy, ...T_V[k])); items.push({ kind: 'v', k, y: yy }); });
    const yL = y;
    y = 60;
    group(RW, 'SAÍDAS BINÁRIAS (BO)', nBO, (k, yy) => { idx.bo.push(pair(RW, yy, ...T_BO[k])); items.push({ kind: 'bo', k, y: yy }); });
    group(RW, 'ENTRADAS DE CORRENTE', 4, (k, yy) => { idx.il.push(pair(RW, yy, ...T_I[k])); items.push({ kind: 'il', k, y: yy }); });
    const H = Math.max(yL, y) + 30;
    const L = { terms, idx, secs, items, H, nBI, nBO, nV };
    relLayoutCache.set(ck, L);
    return L;
  };
  const relCFields = [
    { key: 'model', label: 'Modelo / código de pedido', type: 'text' },
    { key: 'maker', label: 'Fabricante / linha', type: 'text' },
    { key: 'nBI', label: 'Entradas binárias (BI)', type: 'select', options: ['3', '6', '9'] },
    { key: 'nBO', label: 'Saídas binárias (BO)', type: 'select', options: ['5', '8'] },
    { key: 'nV', label: 'Entradas de tensão', type: 'select', options: ['0', '3', '4'] },
    { key: 'vcon', label: 'Ligação dos TPs nas entradas V1–V3', type: 'select', options: VCON, show: (P) => P.nV !== '0' },
    { key: 'inom', label: 'Corrente nominal das entradas IL', type: 'select', options: ['5 A', '1 A'] },
    { key: 'aux', label: 'Alimentação auxiliar', type: 'select', options: AUX },
    { key: 'vbi', label: 'Tensão das entradas binárias', type: 'select', options: ['24 Vcc', '48 Vcc', '110 Vcc', '125 Vcc', '220 Vcc'] },
  ];
  const relCProps = { model: '7SR5111-1AA11-0AA0', maker: 'Siemens — Reyrolle 7SR5', nBI: '3', nBO: '5', nV: '4', vcon: VCON[0], inom: '5 A', aux: AUX[1], vbi: '125 Vcc' };
  const boDef = ['trip', 'close', 'lock', 'alarm', 'ok', 'none', 'none', 'none'], biDef = ['s52a', 'reset', 'blk79', 'none', 'none', 'none', 'none', 'none', 'none'];
  for (let k = 0; k < 8; k++) { relCProps['bo' + (k + 1)] = BO[boDef[k]]; relCFields.push({ key: 'bo' + (k + 1), label: `BO${k + 1} (${T_BO[k].join('/')}) — função`, type: 'select', options: Object.values(BO), show: (P) => (+P.nBO || 5) > k }); }
  for (let k = 0; k < 9; k++) { relCProps['bi' + (k + 1)] = BI[biDef[k]]; relCFields.push({ key: 'bi' + (k + 1), label: `BI${k + 1} (${T_BI[k].join('/')}) — função`, type: 'select', options: Object.values(BI), show: (P) => (+P.nBI || 3) > k }); }
  def({
    type: 'rele_c', cat: 'inst', name: 'Relé de proteção — caixa de bornes (diagrama de comando)', prefix: 'R', interact: 'hmi', relayPart: true, noVr: true,
    props: relCProps, fields: relCFields,
    terms: (c) => V.relLayout(c.props).terms,
    loads: (c) => { const L = V.relLayout(c.props); return [L.idx.aux, ...L.idx.bi]; },
    box: (c) => [-2, -2, RW + 2, V.relLayout(c.props).H + 2],
    draw(g) {
      const P = g.c.props, L = V.relLayout(P), R = g.S && g.S.relay && g.S.relay[P.name], e = g.on;
      const star = P.vcon !== VCON[1];
      g.rect(20, 0, RW - 40, L.H, '#ffffff');
      g.text(RW / 2, 13, P.name, { size: 11, bold: true, align: 'center' });
      g.text(RW / 2, 27, P.model, { size: 7.5, align: 'center', color: '#334155' });
      g.text(RW / 2, 38, P.maker, { size: 7, align: 'center', color: '#64748b' });
      if (R && R.hasBox) {
        const st = !R.ok ? ['SEM ALIMENTAÇÃO', '#dc2626'] : R.trip ? ['TRIP', '#dc2626'] : R.lock ? ['86 BLOQUEADO', '#dc2626'] : ['EM SERVIÇO', '#15803d'];
        g.text(RW / 2, 49, st[0], { size: 7, bold: true, align: 'center', color: st[1] });
      }
      for (const s of L.secs) g.text(s.x ? RW - 26 : 26, s.y, s.t, { size: 6, bold: true, color: '#475569', align: s.x ? 'right' : 'left' });
      for (const it of L.items) {
        const y = it.y, left = it.kind === 'aux' || it.kind === 'bi' || it.kind === 'v';
        const xs = left ? 0 : RW, xi = left ? 20 : RW - 20, xc = left ? 37 : RW - 37;
        const tl = it.kind === 'aux' ? ['B22', 'B24'] : it.kind === 'bi' ? T_BI[it.k] : it.kind === 'v' ? T_V[it.k] : it.kind === 'bo' ? T_BO[it.k] : T_I[it.k];
        g.line(xs, y, xi, y); g.line(xs, y + 20, xi, y + 20);
        small(g, left ? 2 : RW - 18, y - 4, tl[0]); small(g, left ? 2 : RW - 18, y + 16, tl[1]);
        g.line(xi, y, xc, y); g.line(xi, y + 20, xc, y + 20);
        const tx = left ? 52 : RW - 52, al = left ? 'left' : 'right';
        if (it.kind === 'aux') {
          g.line(xc, y, xc, y + 4); g.line(xc, y + 16, xc, y + 20); g.rect(xc - 5, y + 4, 10, 12, R && R.ok ? '#bbf7d0' : null);
          g.text(xc, y + 10, '~', { size: 7, align: 'center' });
          g.text(tx, y + 6, 'Vaux (+/−)', { size: 7, bold: true }); g.text(tx, y + 15, P.aux, { size: 6.5, color: '#64748b' });
        } else if (it.kind === 'bi') {
          const on = e && e.pairs && e.pairs[it.k + 1];
          g.line(xc, y, xc, y + 3); g.line(xc, y + 17, xc, y + 20); g.rect(xc - 6, y + 3, 12, 14, on ? '#ffc93c' : null);
          g.text(tx, y + 6, `BI${it.k + 1}`, { size: 7, bold: true });
          g.text(tx, y + 15, BI_SHORT[V.relKey(BI, P['bi' + (it.k + 1)])], { size: 6.5, color: '#64748b' });
        } else if (it.kind === 'v') {
          g.line(xc, y, xc, y + 4); g.line(xc, y + 16, xc, y + 20); g.circle(xc, y + 10, 6);
          const nm = it.k === 3 ? 'V4 (3V0 / sincronismo)' : star ? ['VA', 'VB', 'VC'][it.k] : ['VAB', 'VBC', '—'][it.k];
          g.text(tx, y + 6, `V${it.k + 1}`, { size: 7, bold: true }); g.text(tx, y + 15, nm, { size: 6.5, color: '#64748b' });
        } else if (it.kind === 'bo') {
          const on = R && R.bo && R.bo[it.k];
          g.line(xc, y, xc, y + 5); g.line(xc, y + 15, xc, y + 20);
          if (on) { g.color('#dc2626'); g.line(xc, y + 15, xc - 1, y + 5); g.color(null); } else g.line(xc, y + 15, xc - 6, y + 6);
          g.text(tx, y + 6, `BO${it.k + 1}`, { size: 7, bold: true, align: al });
          g.text(tx, y + 15, BO_SHORT[V.relKey(BO, P['bo' + (it.k + 1)])], { size: 6.5, color: on ? '#dc2626' : '#64748b', align: al });
        } else {
          winding(g, xc, y, 2, false);
          const I = R && R.meas && R.meas.Isec && R.meas.Isec[it.k];
          g.text(tx, y + 6, `IL${it.k + 1} ${['(IA)', '(IB)', '(IC)', '(IG / IN)'][it.k]}`, { size: 7, bold: true, align: al });
          g.text(tx, y + 15, I ? fmtA(I) + ' sec.' : '', { size: 6.5, color: '#b91c1c', align: al });
        }
      }
      g.line(20, L.H - 24, RW - 20, L.H - 24);
      g.text(RW / 2, L.H - 15, 'COMUNICAÇÃO: RS-485 (B · A · SC) · Ethernet (CH1 · CH2)', { size: 6.5, align: 'center', color: '#475569' });
      g.text(RW / 2, L.H - 6, 'IEC 61850 / Modbus / DNP3', { size: 6, align: 'center', color: '#94a3b8' });
    },
    conduct(c, S) {
      const R = S && S.relay && S.relay[c.props.name];
      if (!R || !R.bo) return [];
      return V.relLayout(c.props).idx.bo.filter((_, k) => R.bo[k]);
    },
  });

  // TCs: polos do primário e núcleos do secundário (cálculo de corrente) + corrente medida na simulação
  D.tc.ctPoles = () => [[0, 1]];
  D.tc.ctSec = (c) => (c.props.cores === '1' ? [[2, 3]] : [[2, 3], [4, 5]]);
  D.tc_tor.ctPoles = (c) => { const n = +c.props.poles || 3; return [...Array(n).keys()].map((i) => [i, i + n]); };
  D.tc_tor.ctSec = (c) => { const n = +c.props.poles || 3; return [[2 * n, 2 * n + 1]]; };
  for (const t of ['tc', 'tc_tor']) {
    const d0 = D[t].draw;
    D[t].draw = function (g) {
      d0(g);
      const I = g.S && g.S.tcI && g.S.tcI[g.c.id];
      if (!I) return;
      const s = t === 'tc' ? 'I = ' + fmtA(I.prim[0]) : '3I0 = ' + fmtA(I.sum);
      g.text(t === 'tc' ? -12 : -14, t === 'tc' ? (g.c.props.cores === '1' ? 4 : 18) : 10, s, { size: 7.5, bold: true, align: 'right', color: '#b91c1c' });
    };
  }

  // ======================= CLP: CPU E CARTÕES DE E/S =======================
  // O nome do cartão é o nome do CLP (ex.: CLP1) — liga o hardware ao programa da aba do CLP.
  const plcSt = (S, c) => S && S.cpu && S.cpu[c.props.name];
  const led = (g, x, y, on, col) => g.circle(x, y, 3, on ? col || '#22c55e' : '#e5e7eb');
  def({
    type: 'plc_cpu', cat: 'plc', name: 'CPU do CLP (alimentação 24 Vcc)', prefix: 'CLP', plcCard: 'CPU', interact: 'plcHmi',
    terms: [[0, 0, 'L+'], [20, 0, 'M']], box: [-10, -2, 90, 52], loads: [[0, 1]],
    draw(g) {
      const on = g.on && g.on.on;
      g.line(0, 0, 0, 10); g.line(20, 0, 20, 10);
      g.rect(-10, 10, 100, 40, '#f8fafc');
      small(g, 3, 16, 'L+'); small(g, 23, 16, 'M');
      g.text(40, 24, 'CPU', { size: 10, bold: true, align: 'center' });
      g.text(40, 38, g.c.props.name, { size: 9, align: 'center' });
      led(g, 74, 22, on); small(g, 69, 32, on ? 'RUN' : 'STOP');
    },
  });
  // Passo entre canais ajustável (40, 60 ou 80) para caber contatos e textos sem sobreposição
  const pitchOf = (c) => Math.max(40, Math.min(120, +c.props.pitch || 40));
  const PITCH = { key: 'pitch', label: 'Espaçamento entre canais', type: 'select', options: ['40', '50', '60', '70', '80', '90', '100', '110', '120'] };
  // Alça de arraste na borda direita: o editor ajusta props.pitch (passo múltiplo de 10)
  const STRETCH = { key: 'pitch', min: 40, max: 120, step: 10 };
  function diCard(type, n) {
    def({
      type, cat: 'plc', name: `Cartão de ${n} entradas digitais 24 Vcc (DI)`, prefix: 'CLP', plcCard: 'DI', channels: n, stretch: STRETCH,
      props: { start: 1, pitch: '40' }, fields: [{ key: 'start', label: 'Primeira entrada (nº)', type: 'number', min: 1 }, PITCH],
      terms(c) { const P = pitchOf(c); return [...[...Array(n).keys()].map((k) => [k * P, 0, '']), [-20, 60, 'M']]; },
      box: (c) => [-30, -2, (n - 1) * pitchOf(c) + 20, 62],
      loads: [...Array(n).keys()].map((k) => [k, n]),
      draw(g) {
        const P = pitchOf(g.c);
        const p = (g.on && g.on.pairs) || [];
        const s0 = +g.c.props.start || 1;
        g.rect(-30, 10, (n - 1) * P + 50, 40, '#f0fdf4');
        for (let k = 0; k < n; k++) {
          const x = k * P;
          g.line(x, 0, x, 10);
          led(g, x, 20, !!p[k]);
          g.text(x, 33, V.plcAddr('DI', s0 + k), { size: 7, align: 'center' });
        }
        g.line(-20, 50, -20, 60); small(g, -16, 56, 'M');
        g.text(-26, 44, `${g.c.props.name} · entradas digitais 24 Vcc`, { size: 7, color: '#166534' });
      },
    });
  }
  diCard('plc_di8', 8);
  diCard('plc_di4', 4);
  diCard('plc_di16', 16);
  function doCard(type, n) {
    def({
      type, cat: 'plc', name: `Cartão de ${n} saídas digitais a relé (DO)`, prefix: 'CLP', plcCard: 'DO', channels: n, stretch: STRETCH,
      props: { start: 1, pitch: '40' }, fields: [{ key: 'start', label: 'Primeira saída (nº)', type: 'number', min: 1 }, PITCH],
      terms(c) { const P = pitchOf(c); return [...[...Array(n).keys()].map((k) => [k * P, 0, '']), ...[...Array(n).keys()].map((k) => [k * P, 60, ''])]; },
      box: (c) => [-44, -2, (n - 1) * pitchOf(c) + 30, 62],
      draw(g) {
        const P = pitchOf(g.c);
        const st = plcSt(g.S, g.c);
        const s0 = +g.c.props.start || 1;
        g.rect(-44, 10, (n - 1) * P + 74, 40, '#fff7ed');
        // nome numa margem própria à esquerda: os condutores dos contatos cruzam toda a faixa de baixo
        g.text(-40, 22, g.c.props.name || '', { size: 7, bold: true, color: '#9a3412' });
        g.text(-40, 32, 'saídas', { size: 7, color: '#9a3412' });
        g.text(-40, 41, 'a relé', { size: 7, color: '#9a3412' });
        for (let k = 0; k < n; k++) {
          const x = k * P, a = V.plcAddr('DO', s0 + k), on = !!(st && st.Q[a]);
          g.line(x, 0, x, 16); g.line(x, 40, x, 60);
          on ? g.line(x, 40, x - 1, 16) : g.line(x, 40, x - 7, 18);
          led(g, x + 12, 20, on, '#f97316');
          g.text(x + 5, 33, a, { size: 7 });
        }
      },
      conduct(c, S) {
        const st = plcSt(S, c), s0 = +c.props.start || 1, r = [];
        if (st) for (let k = 0; k < n; k++) if (st.Q[V.plcAddr('DO', s0 + k)]) r.push([k, k + n]);
        return r;
      },
    });
  }
  doCard('plc_do4', 4);
  doCard('plc_do8', 8);
  // ---------- E/S analógicas ----------
  // Cartão de entradas analógicas: cada canal lê o transmissor ligado ao seu borne (valor em unidade de engenharia)
  function aiCard(type, n) {
    def({
      type, cat: 'plc', name: `Cartão de ${n} entradas analógicas 4–20 mA (AI)`, prefix: 'CLP', plcCard: 'AI', channels: n, stretch: STRETCH,
      props: { start: 1, pitch: '60' }, fields: [{ key: 'start', label: 'Primeira entrada (nº)', type: 'number', min: 1 }, PITCH],
      terms(c) { const P = pitchOf(c); return [...[...Array(n).keys()].map((k) => [k * P, 0, '']), [-20, 60, 'M']]; },
      box: (c) => [-30, -2, (n - 1) * pitchOf(c) + 30, 62],
      draw(g) {
        const P = pitchOf(g.c), st = plcSt(g.S, g.c), s0 = +g.c.props.start || 1;
        g.rect(-30, 10, (n - 1) * P + 60, 40, '#eff6ff');
        for (let k = 0; k < n; k++) {
          const x = k * P, a = V.plcAddr('AI', s0 + k), v = st ? st.I[a] : undefined;
          g.line(x, 0, x, 10);
          g.text(x, 22, a, { size: 7, align: 'center' });
          if (g.S) g.text(x, 34, typeof v === 'number' ? V.fmtNum(v) : '—', { size: 7.5, bold: true, align: 'center', color: '#1d4ed8' });
        }
        g.line(-20, 50, -20, 60); small(g, -16, 56, 'M');
        g.text(-26, 46, `${g.c.props.name} · entradas analógicas 4–20 mA`, { size: 7, color: '#1e40af' });
      },
    });
  }
  aiCard('plc_ai4', 4);
  aiCard('plc_ai8', 8);
  function aqCard(type, n) {
    def({
      type, cat: 'plc', name: `Cartão de ${n} saídas analógicas 4–20 mA (AQ)`, prefix: 'CLP', plcCard: 'AQ', channels: n, stretch: STRETCH,
      props: { start: 1, pitch: '60' }, fields: [{ key: 'start', label: 'Primeira saída (nº)', type: 'number', min: 1 }, PITCH],
      terms(c) { const P = pitchOf(c); return [...[...Array(n).keys()].map((k) => [k * P, 60, '']), [-20, 60, 'M']]; },
      box: (c) => [-30, 8, (n - 1) * pitchOf(c) + 30, 62],
      draw(g) {
        const P = pitchOf(g.c), st = plcSt(g.S, g.c), s0 = +g.c.props.start || 1;
        g.rect(-30, 10, (n - 1) * P + 60, 40, '#fdf4ff');
        for (let k = 0; k < n; k++) {
          const x = k * P, a = V.plcAddr('AQ', s0 + k), v = st ? st.Q[a] : undefined;
          g.line(x, 50, x, 60);
          g.text(x, 43, a, { size: 7, align: 'center' });
          if (g.S) g.text(x, 31, typeof v === 'number' ? V.fmtNum(v) : '—', { size: 7.5, bold: true, align: 'center', color: '#a21caf' });
        }
        g.line(-20, 50, -20, 60); small(g, -16, 56, 'M');
        g.text(-26, 18, `${g.c.props.name} · saídas analógicas`, { size: 7, color: '#86198f' });
      },
    });
  }
  aqCard('plc_aq2', 2);
  aqCard('plc_aq4', 4);
  // Transmissor analógico (campo): valor em unidade de engenharia; na simulação, clique para mudar o valor
  const AN_UNITS = ['%', 'm', 'bar', 'kPa', '°C', 'm³/h', 'A', 'V', 'kW', 'Hz', 'rpm'];
  def({
    type: 'tx_an', cat: 'plc', name: 'Transmissor analógico 4–20 mA (nível, pressão, temperatura…)', prefix: 'LT', interact: 'toggle',
    props: { gr: 'Nível', min: 0, max: 100, un: '%', val: 50 },
    fields: [
      { key: 'gr', label: 'Grandeza', type: 'select', options: ['Nível', 'Pressão', 'Temperatura', 'Vazão', 'Corrente', 'Tensão', 'Potência', 'Velocidade', 'Genérico'] },
      { key: 'min', label: 'Início da faixa (4 mA)', type: 'number' },
      { key: 'max', label: 'Fim da faixa (20 mA)', type: 'number' },
      { key: 'un', label: 'Unidade', type: 'select', options: AN_UNITS },
      { key: 'val', label: 'Valor inicial na simulação', type: 'number' },
    ],
    terms: [[0, 0, '+'], [20, 0, '−']], box: [-14, -2, 34, 52],
    draw(g) {
      const P = g.c.props, v = g.S && g.S.anv && g.S.anv[g.c.id] !== undefined ? g.S.anv[g.c.id] : +P.val;
      g.line(0, 0, 0, 12); g.line(20, 0, 20, 12);
      g.circle(10, 30, 16);
      g.text(10, 26, String(P.name || '').slice(0, 4), { size: 8, bold: true, align: 'center' });
      g.line(-6, 30, 26, 30);
      g.text(10, 38, P.un, { size: 7, align: 'center' });
      small(g, 3, 6, '+'); small(g, 23, 6, '−');
      g.text(30, 26, `${P.gr} ${V.fmtNum(+P.min)}…${V.fmtNum(+P.max)} ${P.un}`, { size: 7, color: '#475569' });
      if (g.S) g.text(30, 38, `${V.fmtNum(v)} ${P.un}`, { size: 9, bold: true, color: '#1d4ed8' });
    },
    toggle(c, S) {
      const P = c.props, cur = S.anv && S.anv[c.id] !== undefined ? S.anv[c.id] : +P.val;
      const r = prompt(`${P.name}: novo valor (${P.min} a ${P.max} ${P.un})`, String(cur).replace('.', ','));
      if (r === null) return;
      const v = parseFloat(String(r).replace(',', '.'));
      if (!isFinite(v)) return;
      (S.anv || (S.anv = {}))[c.id] = Math.max(+P.min, Math.min(+P.max, v));
    },
  });
  // Indicador analógico (painel): mostra o valor da saída AQ ligada a ele
  def({
    type: 'ind_an', cat: 'plc', name: 'Indicador analógico de painel (recebe 4–20 mA de uma saída AQ)', prefix: 'PI',
    props: { un: '%' }, fields: [{ key: 'un', label: 'Unidade exibida', type: 'select', options: AN_UNITS }],
    terms: [[0, 0, '+'], [20, 0, '−']], box: [-14, -2, 34, 46],
    draw(g) {
      const v = g.S && g.S.anv ? g.S.anv[g.c.id] : undefined;
      g.line(0, 0, 0, 12); g.line(20, 0, 20, 12);
      g.rect(-10, 12, 40, 28, g.S ? '#0f172a' : null);
      g.text(10, 26, g.S ? (typeof v === 'number' ? V.fmtNum(v) : '—') : '0.0', { size: 10, bold: true, align: 'center', color: g.S ? '#4ade80' : '#1b1f24' });
      small(g, 3, 6, '+'); small(g, 23, 6, '−');
      g.text(34, 22, g.c.props.name, { size: 9, bold: true });
      g.text(34, 34, g.c.props.un, { size: 7, color: '#475569' });
    },
  });

  // Entrada e saída avulsas: permitem desenhar um canal do CLP em qualquer folha
  def({
    type: 'plc_di1', cat: 'plc', name: 'Entrada digital avulsa (DI)', prefix: 'CLP', plcCard: 'DI1',
    props: { addr: 'DI.01' }, fields: [{ key: 'addr', label: 'Endereço da entrada', type: 'text' }],
    terms: [[0, 0, ''], [0, 40, 'M']], box: [-16, -2, 50, 42], loads: [[0, 1]],
    draw(g) {
      const on = g.on && g.on.on;
      g.line(0, 0, 0, 13); g.line(0, 27, 0, 40);
      g.rect(-16, 13, 32, 14, on ? '#bbf7d0' : '#f0fdf4');
      g.text(0, 20, V.normTag(g.c.props.addr), { size: 7.5, bold: true, align: 'center' });
      g.text(20, 20, g.c.props.name, { size: 7, color: '#166534' });
    },
  });
  def({
    type: 'plc_do1', cat: 'plc', name: 'Saída digital avulsa (DO, contato)', prefix: 'CLP', plcCard: 'DO1',
    props: { addr: 'DO.01' }, fields: [{ key: 'addr', label: 'Endereço da saída', type: 'text' }],
    terms: [[0, 0, ''], [0, 60, '']], box: [-20, -2, 52, 62],
    draw(g) {
      const st = plcSt(g.S, g.c), a = V.normTag(g.c.props.addr), on = !!(st && st.Q[a]);
      g.rect(-20, 6, 70, 48, '#fff7ed');
      g.line(0, 0, 0, 20); g.line(0, 40, 0, 60);
      on ? g.line(0, 40, -1, 20) : g.line(0, 40, -8, 22);
      g.text(8, 26, a, { size: 8, bold: true, color: on ? '#c2410c' : '#1b1f24' });
      g.text(8, 38, g.c.props.name, { size: 7, color: '#9a3412' });
    },
    conduct(c, S) { const st = plcSt(S, c); return st && st.Q[V.normTag(c.props.addr)] ? [[0, 1]] : []; },
  });

  // ======================= CONEXÕES E DESENHO =======================
  def({
    type: 'borne', cat: 'conn', name: 'Borne (terminal)', prefix: 'X',
    terms: [[0, 0, ''], [0, 20, '']], box: [-6, -2, 6, 22],
    draw(g) { g.line(0, 0, 0, 6); g.line(0, 14, 0, 20); g.circle(0, 10, 4); g.text(8, 10, g.c.props.name, { size: 8 }); },
    conduct() { return [[0, 1]]; },
  });
  // ---------- Referências cruzadas automáticas (folha-coluna) ----------
  // contato → onde está o elemento que o comanda; bobina / disjuntor / térmico → espelho dos seus contatos
  const masterOf = { coil: (d) => d.coil, timer: (d) => d.coil, thermal: (d) => d.type === 'thermal3', breaker: (d) => (d.protect && !d.family) || !!d.cb52 || !!d.sec89 };
  const isContactDef = (d) => !!(d.family || /^km\d/.test(d.type)) && !!masterOf[d.link];
  const termLabels = (c, d) => (typeof d.terms === 'function' ? d.terms(c) : d.terms).map((t) => t[2]);
  V.termLabels = (c) => { const d = V.defs[c.type]; return d && d.terms ? termLabels(c, d).map(String) : []; };
  const FORM_SHORT = { no: 'NA', nc: 'NF', nonc: 'NA+NF', co: 'COM' };
  const contactRow = (e) => {
    const L = termLabels(e.c, e.d);
    let kind, nums;
    if (/^km\d/.test(e.d.type)) {
      const poles = L.findIndex((x, i) => i > 0 && x === '2') > 0 ? L.findIndex((x, i) => i > 0 && x === '2') : L.length / 2;
      kind = 'princ.'; nums = [...Array(poles).keys()].map((i) => `${L[i]}-${L[i + poles]}`).join(' ');
      if (L.includes('13')) nums += ' · 13-14';
    } else {
      kind = FORM_SHORT[e.d.form] || '';
      nums = e.d.form === 'nonc' ? `${L[0]}-${L[1]} ${L[2]}-${L[3]}` : e.d.form === 'co' ? `${L[2]}-${L[0]}/${L[1]}` : `${L[0]}-${L[1]}`;
    }
    return `${kind} ${nums} → ${e.addr}`;
  };
  V.xrefContacts = (c, d) => {
    const nm = c.props.name, all = (V.xref && V.xref.byName[nm]) || [];
    return all.filter((e) => isContactDef(e.d) && masterOf[e.d.link](d));
  };
  V.xrefDraw = (g, c, d) => {
    const X = V.xref && V.xref.byId[c.id];
    if (!X || !(c.props.xref || V.xrefAll)) return;
    const all = V.xref.byName[c.props.name] || [];
    const st = { size: 6.5, color: '#1d4ed8' };
    if (isContactDef(d)) {
      const m = all.filter((e) => e.c !== c && masterOf[d.link](e.d));
      if (!m.length) return;
      const tx = Math.max(...termLabels(c, d).map((_, i) => (typeof d.terms === 'function' ? d.terms(c) : d.terms)[i][0])) + 14;
      g.text(tx, /^km\d/.test(d.type) ? 54 : 42, '(' + [...new Set(m.map((e) => e.addr))].join(' · ') + ')', st);
      return;
    }
    if (!Object.values(masterOf).some((f) => f(d))) return;
    const rows = V.xrefContacts(c, d);
    if (!rows.length) return;
    const b = typeof d.box === 'function' ? d.box(c) : d.box;
    const isCoil2 = d.coil && termLabels(c, d).length === 2;
    const x = isCoil2 ? 14 : b[2] + 4, y0 = isCoil2 ? 50 : b[1] + 8;
    const max = 8;
    rows.slice(0, max).forEach((e, i) => g.text(x, y0 + 8 * i, contactRow(e), st));
    if (rows.length > max) g.text(x, y0 + 8 * max, `+${rows.length - max} contato(s)`, st);
  };

  // Referência / rótulo de rede: rótulos com o mesmo nome ficam ligados, inclusive em folhas diferentes
  const flagW = (c) => Math.max(40, String(c.props.name || '').length * 7 + 14);
  // referência automática: endereços (folha-coluna) dos outros rótulos com o mesmo nome
  V.netAutoRef = (c) => {
    if (!V.xref || !V.xref.byId[c.id]) return '';
    const others = [...new Set((V.xref.labels[c.props.name] || []).filter((e) => e.c !== c).map((e) => e.addr))];
    if (!others.length) return '';
    return '→ ' + others.slice(0, 3).join(' · ') + (others.length > 3 ? ` +${others.length - 3}` : '');
  };
  const netRefLines = (c) => {
    if (c.props.ref) return [c.props.ref];
    const r = V.netAutoRef(c);
    return r ? r.split(' · ') : [];
  };
  def({
    type: 'netlabel', cat: 'conn', name: 'Referência entre folhas (rótulo de rede)', prefix: 'R', netLabel: true,
    props: { ref: '' }, fields: [{ key: 'ref', label: 'Referência (vazio = automática: folha-coluna dos rótulos de mesmo nome)', type: 'text' }],
    terms: [[0, 0, '']],
    box: (c) => { const n = netRefLines(c).length; return [0, -8, 12 + flagW(c) + 8, n ? 12 + 8 * n : 8]; },
    draw(g) {
      const w = flagW(g.c);
      g.line(0, 0, 12, 0);
      g.lines([[12, -7], [12 + w, -7], [20 + w, 0], [12 + w, 7], [12, 7]], true);
      g.text(12 + w / 2 + 2, 0, g.c.props.name, { size: 9, bold: true, align: 'center' });
      // um endereço por linha, centralizado sob a bandeira: numa linha só a referência passava da bandeira
      // (cruzava o fio do terminal ou a moldura, conforme a orientação do rótulo)
      const color = g.c.props.ref ? '#64748b' : '#1d4ed8';
      netRefLines(g.c).forEach((s, i) => g.text(12 + w / 2 + 2, 15 + 8 * i, s, { size: 7, align: 'center', color }));
    },
  });
  def({
    type: 'earth', cat: 'conn', name: 'Barra de terra (PE)', noName: true,
    terms: [[0, 0, 'PE']], box: [-12, -2, 12, 24],
    draw(g) { g.line(0, 0, 0, 10); g.line(-10, 10, 10, 10); g.line(-6, 15, 6, 15); g.line(-2, 20, 2, 20); },
  });
  // Lista de componentes gerada a partir do projeto (V.bomRows é fornecido pela aplicação)
  V.bomRows = V.bomRows || (() => []);
  // colunas TAG, DESCRIÇÃO e QTD com as larguras do padrão (23,4 · 214,3 · 18,5 mm no A3) e linhas de 5,98 mm
  const BOMW = [91, 833, 72], BOMH = 23.26, BOMT = 8.34;
  def({
    type: 'bom', cat: 'conn', name: 'Lista de componentes (automática)', noName: true, terms: [],
    box: () => [0, 0, BOMW[0] + BOMW[1] + BOMW[2], BOMH * (V.bomRows().length + 1)],
    draw(g) {
      const rows = V.bomRows(), W = BOMW[0] + BOMW[1] + BOMW[2], H = BOMH * (rows.length + 1), xD = BOMW[0], xQ = BOMW[0] + BOMW[1];
      g.rect(0, 0, W, H, '#ffffff');
      g.line(xD, 0, xD, H); g.line(xQ, 0, xQ, H);
      const cell = (s, x, y, w, o) => g.text(x, y, s, Object.assign({ size: BOMT, role: 'main', wf: Math.max(0.55, Math.min(1, w / Math.max(1, V.romansWidth(String(s), BOMT * 0.7)))) }, o));
      [['TAG', 'DESCRIÇÃO', 'QTD'], ...rows.map((r) => [r.tags, r.desc, r.qty])].forEach((r, i) => {
        const y = BOMH * (i + 0.5);
        if (i) g.line(0, BOMH * i, W, BOMH * i);
        cell(r[0], xD / 2, y, BOMW[0] - 6, { align: 'center' });
        cell(r[1], xD + 5.7, y, BOMW[1] - 10);
        cell(r[2], xQ + BOMW[2] / 2, y, BOMW[2] - 6, { align: 'center' });
      });
    },
  });
  // estilo: principal (amarelo no DXF) ou auxiliar (verde). Automático: textos de altura 10 ou mais são principais;
  // nos menores com várias linhas, a primeira é principal e as outras auxiliares (título + complemento)
  const textRole = (c, i, n) => { const e = c.props.estilo; return e === 'principal' ? 'main' : e === 'auxiliar' ? 'aux' : (+c.props.size || 12) >= 10 || (n > 1 && i === 0) ? 'main' : 'aux'; };
  def({
    type: 'text', cat: 'conn', name: 'Texto', noName: true,
    props: { text: 'Texto', size: 12, estilo: 'automático' },
    fields: [{ key: 'text', label: 'Texto', type: 'textarea' }, { key: 'size', label: 'Tamanho', type: 'number', min: 6 },
      { key: 'estilo', label: 'Estilo no DXF e no PDF (principal = amarelo, auxiliar = verde)', type: 'select', options: ['automático', 'principal', 'auxiliar'] }],
    terms: [],
    box(c) {
      const lines = String(c.props.text || ' ').split('\n');
      const s = +c.props.size || 12;
      const w = Math.max(...lines.map((l) => V.romansWidth(l, s * 0.7)));
      return [0, -s * 0.7, Math.max(w, 10), -s * 0.7 + lines.length * s * 1.25];
    },
    draw(g) {
      const s = +g.c.props.size || 12, L = String(g.c.props.text || '').split('\n');
      L.forEach((l, i) => g.text(0, i * s * 1.25, l, { size: s, plain: true, role: textRole(g.c, i, L.length) }));
    },
  });

  // Posição inicial das chaves na simulação (chaves retentivas, sensores, fins de curso e comutadoras)
  for (const d of Object.values(D)) {
    // tensão nominal das cargas (vazio = qualquer): subtensão não opera, sobretensão alarma, CA/CC trocado não opera
    if (d.loads && !d.noVr && !['trafo', 'psu', 'psu_ups', 'tp'].includes(d.type) && !d.fields.some((f) => f.key === 'vr')) {
      d.props.vr = ''; d.props.vrU = d.plcCard ? 'V CC' : 'V CA';
      d.fields.push({ key: 'vr', label: 'Tensão nominal da carga (vazio = qualquer)', type: 'volt', placeholder: 'qualquer', units: ['V CA', 'V CC', 'kV CA', 'mV CC'] });
    }
    // referências cruzadas: opcionais, marcadas por componente (desligadas por padrão)
    if (isContactDef(d)) { d.props.xref = false; d.fields.push({ key: 'xref', label: 'Mostrar onde está a bobina / o comando (folha-coluna)', type: 'check' }); }
    else if (Object.values(masterOf).some((f) => f(d))) { d.props.xref = false; d.fields.push({ key: 'xref', label: 'Mostrar o espelho de contatos (folha-coluna de cada contato)', type: 'check' }); }
    if (d.link === 'manual' && d.interact === 'toggle') {
      d.props.init = 'repouso';
      d.fields.push({ key: 'init', label: 'Posição inicial na simulação', type: 'select', options: ['repouso', 'acionado'] });
    } else if (d.link === 'dial') {
      d.props.initPos = d.dialLabels.includes('0') ? '0' : d.dialLabels[0];
      d.fields.push({ key: 'initPos', label: 'Posição inicial na simulação', type: 'select', options: d.dialLabels });
    }
  }
})();
