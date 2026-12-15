/* Voltix — exemplos novos (subestação 13,8 kV / 380 V e controle de nível com CLP analógico) e acabamento comum
 * de todos os exemplos ao abrir: descrição técnica de cada equipamento, revisão 0 no carimbo e grupos de colunas. */
(function () {
  const V = window.Voltix;
  const DATE = new Date().toLocaleDateString('pt-BR');

  function sheet(name, title, proj) {
    const s = { id: V.uid('sh'), name, comps: [], wires: [], shapes: [], page: { format: 'A3L', title, project: proj, author: '', date: DATE, sheet: name } };
    const C = (type, x, y, nm = '', props = {}, rot = 0, mirror = false) => {
      const c = { id: V.uid('c'), type, x, y, rot, mirror, props: Object.assign(V.clone(V.defs[type].props), { name: nm }, props) };
      s.comps.push(c);
      return c;
    };
    const W = (...pts) => s.wires.push({ id: V.uid('w'), pts });
    const T = (x, y, text, size = 10) => C('text', x, y, '', { text, size });
    return { s, C, W, T };
  }
  // três fases descendo lado a lado (x, x+20, x+40)
  const W3 = (W, x, y0, y1) => { for (let k = 0; k < 3; k++) W([x + 20 * k, y0], [x + 20 * k, y1]); };

  // =====================================================================================
  // SUBESTAÇÃO ABRIGADA 13,8 kV / 380 V
  // =====================================================================================
  const PROJ_SE = 'Subestação abrigada 13,8 kV / 380 V — 500 kVA';
  function se01() {
    const { s, C, W, T } = sheet('FL.01', 'Trifilar — entrada de MT, transformador e QGBT', PROJ_SE);
    // entrada subterrânea 13,8 kV
    T(80, 112, 'ENTRADA 13,8 kV', 12);
    T(80, 130, 'nível de curto: 10 kA', 9);
    C('src_3p', 200, 100, '', { vn: 13.8, vnU: 'kV', scc: 10, sccU: 'kA' });
    // fases abertas para 80 (muflas, para-raios e fusíveis unipolares lado a lado, com os dados escritos à direita)
    const D = 80, xa = 200, xb = 200 + D, xc = 200 + 2 * D;
    const open = (y0, y1, y2, y3) => { W([200, y0], [200, y3]); W([240, y0], [240, y1], [xc, y1], [xc, y3]); W([220, y0], [220, y2], [xb, y2], [xb, y3]); };
    const close = (y0, y1, y2, y3) => { W([xa, y0], [xa, y3]); W([xb, y0], [xb, y1], [220, y1], [220, y3]); W([xc, y0], [xc, y2], [240, y2], [240, y3]); };
    open(120, 125, 130, 140);
    for (let k = 0; k < 3; k++) C('mufla', 200 + D * k, 140, 'MF' + (k + 1), { tipo: 'terminal interna', kv: '15 kV', sec: '35' });
    // para-raios na entrada, aterrados
    [[xa, 200, 480], [xb, 210, 560], [xc, 220, 640]].forEach(([x, y, xp], k) => { W([x, y], [xp, y], [xp, 240]); C('pr', xp, 240, 'PR' + (k + 1), { ur: '12 kV', inom: '10 kA' }); });
    W([480, 310], [480, 330], [640, 330], [640, 310]);
    W([560, 310], [560, 330]); W([560, 330], [560, 350]);
    C('earth', 560, 350);
    close(190, 220, 230, 240);
    // seccionadora 89 e fusíveis HH
    C('sec89', 200, 240, 'Q0', { In: '400 A', kv: '15 kV', lam: 'com lâmina de terra' });
    open(300, 310, 320, 330);
    for (let k = 0; k < 3; k++) C('fuse_hh', 200 + D * k, 330, 'F' + (k + 1), { In: '40 A', kv: '15 kV' });
    close(390, 400, 410, 420);
    // transformador 500 kVA, neutro aterrado
    C('trafo_p', 200, 420, 'TR1', { sn: '500 kVA', vp: '13,8 kV', vs: '380/220 V', z: '4,5', lig: 'Dyn1' });
    W([260, 540], [300, 540], [300, 590]);
    C('earth', 300, 590);
    // secundário até o disjuntor geral (sem cruzar fases)
    W([240, 540], [240, 550], [540, 550], [540, 580]);
    W([220, 540], [220, 560], [520, 560], [520, 580]);
    W([200, 540], [200, 570], [500, 570], [500, 580]);
    C('dtm3', 500, 580, 'QG', { In: 800, curve: 'C' });
    // barramento do QGBT
    W([500, 650], [500, 670], [1500, 670]);
    W([520, 650], [520, 690], [1500, 690]);
    W([540, 650], [540, 710], [1500, 710]);
    // saídas: motor da bomba (com cabo), cargas gerais e ponto de falta para ensaio
    const feeder = (x, name, props) => {
      W([x, 670], [x, 720]); W([x + 20, 690], [x + 20, 720]); W([x + 40, 710], [x + 40, 720]);
      C('dtm3', x, 720, name, props);
    };
    feeder(720, 'Q1', { In: 125, curve: 'D' });
    W3(W, 720, 790, 800);
    C('cabo3', 720, 800, 'W1', { sec: '35', mat: 'Cobre', comp: 80, iso: '0,6/1 kV' });
    W3(W, 720, 880, 890);
    C('m3', 720, 890, 'M1', { pm: 55, pmU: 'kW', fp: '0,85', eta: '0,92', kp: '6', tp: '5 s' });
    feeder(1000, 'Q2', { In: 250, curve: 'C' });
    W3(W, 1000, 790, 820);
    C('carga3', 1000, 820, 'CG1', { pl: 120, plU: 'kW', fp: '0,92' });
    feeder(1280, 'Q3', { In: 63, curve: 'C' });
    W3(W, 1280, 790, 800);
    C('cabo3', 1280, 800, 'W2', { sec: '16', mat: 'Cobre', comp: 60, iso: '0,6/1 kV' });
    W3(W, 1280, 880, 890);
    C('falta', 1280, 890, 'FT1', { tipo: 'trifásica', nat: 'permanente' });
    W([1340, 890], [1340, 880], [1380, 880], [1380, 890]);
    C('earth', 1380, 890);
    T(640, 930, 'BOMBA 55 kW', 9);
    T(960, 900, 'CARGAS GERAIS 120 kW', 9);
    T(1200, 962, 'SAÍDA RESERVA (ENSAIO DE CURTO)', 9);
    // roteiro de ensaio
    T(720, 120, 'ENSAIO (F5 para simular):', 11);
    T(720, 142, '• a bomba M1 parte com 6 × In por 5 s (veja a corrente no cabo W1); abra e feche Q1 para repetir;', 9);
    T(720, 160, '• clique em FT1 para aplicar o curto no fim do cabo W2: só Q3 abre; QG e os fusíveis HH F1–F3 seguram;', 9);
    T(720, 178, '• Simulação → Coordenograma mostra as curvas de F1–F3, QG, Q1, Q2 e Q3 com as correntes de falta;', 9);
    T(720, 196, '• abra a seccionadora Q0 com carga para ver o aviso de manobra em carga.', 9);
    T(720, 230, 'O curto é calculado pela rede: nível de curto da entrada + Z % do TR1 + cabo W1.', 9);
    return s;
  }

  // =====================================================================================
  // CONTROLE DE NÍVEL COM CLP ANALÓGICO
  // =====================================================================================
  const PROJ_NV = 'Controle de nível do reservatório com CLP — entrada e saída 4–20 mA';
  const V24 = { vr: 24, vrU: 'V CC' };
  function nv01() {
    const { s, C, W, T } = sheet('FL.01', 'Potência e comando da bomba de recalque', PROJ_NV);
    T(80, 112, 'REDE 380 V', 12);
    C('src_3p', 200, 100, '', { vn: 380, vnU: 'V' });
    W3(W, 200, 120, 160);
    C('dtm3', 200, 160, 'Q1', { In: 16, curve: 'C' });
    W3(W, 200, 230, 260);
    C('km3', 200, 260, 'K1');
    W3(W, 200, 320, 340);
    C('thermal3', 200, 340, 'F2');
    W3(W, 200, 400, 430);
    C('m3', 200, 430, 'M1', { pm: 5.5, pmU: 'kW', fp: '0,85', eta: '0,90', kp: '6', tp: '2 s' });
    T(180, 520, 'BOMBA DE RECALQUE', 9);
    // comando 24 Vcc
    C('src_p', 600, 100, '', { sys: '24V', vn: 24, vnU: 'V' });
    W([600, 120], [600, 140], [1400, 140]);
    C('netlabel', 1400, 140, '+24V', { ref: 'FL.02' });
    C('src_m', 600, 620, '', { sys: '24V', vn: 24, vnU: 'V' }, 2);
    W([600, 600], [1400, 600]);
    C('netlabel', 1400, 600, '0V', { ref: 'FL.02' });
    // K1 comandado pela saída DO.01 do CLP (FL.02), com o térmico F2 em série
    C('netlabel', 660, 240, 'KC1', { ref: 'FL.02' }, 0, true);
    W([660, 240], [700, 240], [700, 260]);
    C('th_nc', 700, 260, 'F2');
    W([700, 320], [700, 360]);
    C('coil', 700, 360, 'K1', V24);
    W([700, 400], [700, 600]);
    // sinalização: bomba ligada (K1) e nível baixo (DO.02)
    W([850, 140], [850, 260]);
    C('cont_no', 850, 260, 'K1');
    W([850, 320], [850, 360]);
    C('lamp', 850, 360, 'H1', Object.assign({ color: 'verde' }, V24));
    W([850, 400], [850, 600]);
    C('netlabel', 960, 240, 'KH2', { ref: 'FL.02' }, 0, true);
    W([960, 240], [1000, 240], [1000, 360]);
    C('lamp', 1000, 360, 'H2', Object.assign({ color: 'amarela' }, V24));
    W([1000, 400], [1000, 600]);
    T(712, 440, 'K1\nbomba', 9);
    T(862, 440, 'H1\nbomba ligada', 9);
    T(1012, 440, 'H2\nnível baixo', 9);
    T(1100, 240, 'ENSAIO (F5 para simular):', 11);
    T(1100, 262, '• clique no transmissor LT1 (FL.02) e digite o nível;', 9);
    T(1100, 280, '• abaixo de 20 % a bomba liga e só desliga acima de 80 % (histerese);', 9);
    T(1100, 298, '• abaixo de 10 % acende H2; o indicador LI1 repete o nível.', 9);
    T(1100, 316, '• clique na CPU (FL.02) para abrir o painel 7″: telas Processo e Tendência.', 9);
    return s;
  }
  function nv02() {
    const { s, C, W, T } = sheet('FL.02', 'CLP — transmissor de nível, indicador e saídas', PROJ_NV);
    C('netlabel', 100, 140, '+24V', { ref: 'FL.01' }, 0, true);
    W([100, 140], [1400, 140]);
    C('netlabel', 100, 520, '0V', { ref: 'FL.01' }, 0, true);
    W([100, 520], [1400, 520]);
    // transmissor de nível 4–20 mA na entrada AI.01
    C('tx_an', 200, 260, 'LT1', { gr: 'Nível', min: 0, max: 100, un: '%', val: 50 }, 2);
    W([200, 260], [200, 320]);
    W([180, 260], [180, 280], [140, 280], [140, 520]);
    C('plc_ai4', 200, 320, 'CLP1', { start: 1, pitch: '60' });
    W([180, 380], [180, 520]);
    // indicador de painel na saída AQ.01
    C('plc_aq2', 600, 260, 'CLP1', { start: 1, pitch: '60' });
    W([600, 320], [600, 380]);
    C('ind_an', 600, 380, 'LI1', { un: '%' });
    W([620, 380], [620, 360], [700, 360], [700, 520]);
    W([580, 320], [580, 340], [540, 340], [540, 520]);
    // saídas a relé: DO.01 liga K1 (bomba), DO.02 acende H2 (nível baixo)
    W([900, 140], [900, 260]); W([940, 140], [940, 260]);
    C('plc_do4', 900, 260, 'CLP1', { start: 1 });
    W([900, 320], [900, 400]);
    C('netlabel', 900, 400, 'KC1', { ref: 'FL.01' }, 0, true);
    W([940, 320], [940, 440]);
    C('netlabel', 940, 440, 'KH2', { ref: 'FL.01' });
    // CPU
    C('plc_cpu', 1260, 260, 'CLP1');
    W([1260, 140], [1260, 260]);
    W([1280, 260], [1280, 240], [1380, 240], [1380, 520]);
    T(180, 420, 'AI.01 — LT1 (0–100 %)', 9);
    T(580, 440, 'AQ.01 — LI1', 9);
    T(880, 480, 'DO.01 → K1 · DO.02 → H2', 9);
    return s;
  }
  function nv03() {
    const tags = { 'AI.01': 'Nível do reservatório (LT1)', 'DO.01': 'Liga a bomba (K1)', 'DO.02': 'Alarme de nível baixo (H2)', 'AQ.01': 'Indicação de nível (LI1)', M1: 'Bloqueio da bomba pelo operador', S1: 'Nível baixo no reservatório' };
    const p = { name: 'FL.03 · nível', cpu: 'CLP1', comps: [], wires: [], shapes: [], tags, page: { format: 'A3L', title: 'Lógica de nível — liga a bomba abaixo de 20 %, desliga acima de 80 %', project: PROJ_NV, author: '', date: DATE, sheet: 'FL.03' } };
    const B = (type, x, y, props = {}) => p.comps.push({ id: V.uid('b'), type, x, y, rot: 0, mirror: false, props: Object.assign(V.clone(V.defs[type].props), { name: '' }, props) });
    const W = (...pts) => p.wires.push({ id: V.uid('w'), pts });
    // bomba: nível < 20 % liga; com histerese de 60 % só desliga acima de 80 %
    // o operador pode bloquear a bomba pela IHM do CLP (marcador M1, que nenhum bloco escreve)
    B('fb_ain', 300, 100, { tag: 'AI.01' }); B('fb_cmp', 440, 100, { op: '<', k: 20, hy: 60 });
    B('fb_in', 440, 150, { tag: 'M1' }); B('fb_and', 540, 110, { n: 2, neg: [false, true] }); B('fb_out', 620, 120, { tag: 'DO.01' });
    W([370, 110], [430, 110]); W([500, 120], [530, 120]); W([510, 160], [520, 160], [520, 140], [530, 140]); W([590, 130], [610, 130]);
    // alarme de nível baixo: < 10 %, volta acima de 15 %
    B('fb_ain', 300, 200, { tag: 'AI.01' }); B('fb_cmp', 440, 200, { op: '<', k: 10, hy: 5 }); B('fb_out', 580, 210, { tag: 'DO.02' });
    W([370, 210], [430, 210]); W([500, 220], [570, 220]);
    B('fb_alarm', 580, 240, { tag: 'S1' });
    W([540, 220], [540, 250], [570, 250]);
    // indicação: repete o nível no indicador de painel
    B('fb_ain', 300, 300, { tag: 'AI.01' }); B('fb_aout', 440, 300, { tag: 'AQ.01' });
    W([370, 310], [430, 310]);
    return p;
  }
  // telas da IHM do CLP1 (painel 7″): processo e tendência
  function nvScreen(name, title, build) {
    const p = { name, cpu: 'CLP1', kind: 'hmi', comps: [], wires: [], shapes: [], tags: {}, page: { format: 'HMI7', cols: 0, flSkip: true, title } };
    build((type, x, y, props = {}) => p.comps.push({ id: V.uid('h'), type, x, y, rot: 0, mirror: false, props: Object.assign(V.clone(V.defs[type].props), props) }));
    return p;
  }
  const nvProc = () => nvScreen('Processo', 'Reservatório — processo', (H) => {
    H('hmi_frame', 20, 50, { title: 'Reservatório', w: 230, h: 380 });
    H('hmi_bar', 40, 76, { tag: 'AI.01', style: 'Reservatório', w: 190, h: 340 });
    H('hmi_frame', 270, 50, { title: 'Bombeamento', w: 250, h: 200 });
    H('hmi_eq', 290, 76, { tag: 'DO.01', sym: 'Bomba', label: 'Bomba K1', w: 100 });
    H('hmi_nav', 400, 96, { to: 'Tendência', text: 'Tendência', w: 104, h: 40 });
    H('hmi_btn', 290, 190, { tag: 'M1', act: 'Alternar (liga/desliga)', text: 'Bloqueio da bomba', w: 214, h: 44 });
    H('hmi_frame', 540, 50, { title: 'Sinais', w: 240, h: 200 });
    H('hmi_lamp', 556, 80, { tag: 'DO.02', text: 'Nível baixo (H2)', on: 'Ativo', off: 'Normal', color: 'Vermelho', w: 208 });
    H('hmi_lamp', 556, 120, { tag: 'M1', text: 'Bomba', on: 'Bloqueada', off: 'Liberada', w: 208 });
    H('hmi_value', 556, 170, { tag: 'AQ.01', label: 'Indicador LI1', dec: '1', w: 208 });
    H('hmi_frame', 270, 266, { title: 'Alarmes', w: 510, h: 164 });
    H('hmi_alarms', 286, 290, { w: 478, h: 126 });
  });
  const nvTrend = () => nvScreen('Tendência', 'Nível — últimos 60 s', (H) => {
    H('hmi_trend', 20, 56, { tag1: 'AI.01', tag2: 'AQ.01', tag3: '', win: '60 s', w: 760, h: 300 });
    H('hmi_nav', 20, 380, { to: 'Processo', text: 'Voltar ao processo', w: 180, h: 44 });
    H('hmi_value', 240, 386, { tag: 'AI.01', label: 'Nível LT1', dec: '1', w: 260 });
    H('hmi_lamp', 540, 386, { tag: 'DO.01', text: 'Bomba K1', w: 240 });
  });

  V.examples.push(
    { name: 'Subestação 13,8 kV / 380 V — trafo, cabo e seletividade', build() { return { app: 'Voltix', version: 2, sheets: [se01()], plcs: [] }; } },
    { name: 'Controle de nível com CLP analógico (4–20 mA)', build() { return { app: 'Voltix', version: 2, sheets: [nv01(), nv02()], plcs: [nv03(), nvProc(), nvTrend()] }; } },
  );

  // =====================================================================================
  // ACABAMENTO COMUM: descrição técnica, revisão 0 e grupos de colunas
  // =====================================================================================
  const poles = { dtm1: '1P', dtm1n: '1P+N', dtm2: '2P', dtm3: '3P', dtm3n: '3P+N', dtm4: '4P', fuse1: '1P', fuse2: '2P', fuse3: '3P', km1: '1P', km2: '2P', km3: '3P', km4: '4P', km3a: '3P' };
  const POLO = { '1P': 'monopolar', '1P+N': 'monopolar + neutro', '2P': 'bipolar', '3P': 'tripolar', '3P+N': 'tripolar + neutro', '4P': 'tetrapolar' };
  const LCOR = { vermelha: 'vermelho', amarela: 'amarelo', branca: 'branco' };
  V.lampColor = (c) => LCOR[c.props.color] || c.props.color || '';
  const volts = (c) => `${V.fmtNum(+c.props.vr)} ${{ 'V CC': 'Vcc', 'V CA': 'Vca' }[c.props.vrU] || c.props.vrU || 'V'}`;
  const volt = (c) => (c.props.vr ? `, bobina ${volts(c)}` : '');
  // descrição a partir do equipamento principal de cada nome (o contator, não o contato auxiliar)
  function descOf(c, same) {
    const d = V.defs[c.type], P = c.props, t = c.type;
    const coil = same.find((x) => V.defs[x.type] && V.defs[x.type].coil);
    if (/^dtm/.test(t)) return `Disjuntor ${POLO[poles[t]]}, In ${P.In} A, ${+P.icu ? `Icc >= ${V.fmtNum(+P.icu)} kA, ` : ''}curva ${P.curve}, disparo termomagnético`;
    if (/^fuse\d/.test(t)) return `Fusível ${POLO[poles[t]]}, In ${P.In} A, gG`;
    if (/^km/.test(t)) return `Contator ${POLO[poles[t]]}${+P.ith ? `, ${V.fmtNum(+P.ith)} A` : ''}, AC-3${coil ? volt(coil) : ''}${t === 'km3a' ? ', auxiliar 13-14' : ''}`;
    if (t === 'thermal3') return 'Relé térmico de sobrecarga, classe 10';
    if (t === 'fuse_hh') return `Fusível HH ${P.In}, ${P.kv}`;
    if (t === 'sec89') return `Seccionadora tripolar de MT ${P.In}, ${P.kv}, ${P.lam}`;
    if (t === 'pr') return `Para-raios de óxido de zinco ${P.ur}, ${P.inom}`;
    if (t === 'mufla') return `Mufla ${P.tipo} ${P.kv}, cabo ${P.sec} mm²`;
    if (t === 'cabo3') return `Cabo ${P.mat.toLowerCase()} 3 × ${P.sec} mm², ${P.iso}, ${P.comp} m`;
    if (t === 'trafo_p') return `Transformador de potência ${P.sn}, ${P.vp} - ${P.vs}, Z ${P.z} %, ${P.lig}`;
    if (t === 'm3') return `Motor de indução trifásico${P.pm ? ` ${V.fmtNum(+P.pm)} ${P.pmU}` : ''}`;
    if (t === 'tc') return `TC ${P.ip}/${P.is}, ${P.cl1} ${P.va1}`;
    if (t === 'tp') return `TP ${P.vp} - ${P.vs}, ${P.pw}, ${P.cls}`;
    if (t === 'rele_f' || t === 'rele_c') return `Relé de proteção multifunção ${(same.find((x) => x.type === 'rele_f') || c).props.model || ''}`.trim();
    if (t === 'lamp' || t === 'lamp_blink') return `Sinaleiro LED, Ø 22 mm, ${+P.vr ? volts(c) + ', ' : ''}${V.lampColor(c)}`;
    if (t === 'tx_an') return `Transmissor de ${String(P.gr).toLowerCase()} 4–20 mA, ${P.min}–${P.max} ${P.un}`;
    if (t === 'ind_an') return `Indicador digital de painel 4–20 mA (${P.un})`;
    if (d.coil && d.timer) return `Relé temporizador ${{ ton: 'ON-delay', tof: 'OFF-delay', tonof: 'ON/OFF-delay' }[d.timer] || 'eletrônico'}${P.t !== undefined ? `, ajuste ${V.fmtNum(+P.t)} s` : ''}${volt(c)}`;
    if (d.coil) return `Relé auxiliar${volt(c)}`;
    if (d.family) {
      const forms = same.filter((x) => V.defs[x.type] && V.defs[x.type].family === d.family).map((x) => V.FORM_NAME[V.defs[x.type].form] || '');
      const na = forms.filter((f) => /NA/.test(f)).length, nf = forms.filter((f) => /NF/.test(f)).length;
      const base = V.defs[V.families[d.family][0].type].name.replace(/ (NA \+ NF|NA|NF|comutador)$/, '');
      return `${base}${na || nf ? `, ${na ? na + 'NA' : ''}${na && nf ? ' + ' : ''}${nf ? nf + 'NF' : ''}` : ''}`;
    }
    return d.name;
  }
  V.descOf = descOf;
  const MASTER = (d) => d && (/^(dtm|km|fuse|sec89|trafo_p|cb52|rele_f|thermal3)/.test(d.type) || d.coil);
  function finishExample(p) {
    const all = p.sheets.flatMap((s) => s.comps);
    const byName = new Map();
    for (const c of all) { const nm = (c.props.name || '').trim(); if (nm) { if (!byName.has(nm)) byName.set(nm, []); byName.get(nm).push(c); } }
    for (const [, list] of byName) {
      const withDef = list.filter((c) => V.defs[c.type] && !V.defs[c.type].noName && !V.defs[c.type].netLabel && !V.defs[c.type].fbd && c.type !== 'text');
      if (!withDef.length) continue;
      const cards = withDef.filter((c) => V.defs[c.type].plcCard);
      const rest = withDef.filter((c) => !V.defs[c.type].plcCard);
      // cartões do CLP: cada um com a sua descrição (o nome é o do CLP)
      for (const c of cards) if (!(c.props.desc || '').trim()) c.props.desc = V.defs[c.type].name;
      if (!rest.length) continue;
      const master = rest.find((c) => MASTER(V.defs[c.type])) || rest[0];
      const desc = (rest.find((c) => (c.props.desc || '').trim()) || {}).props;
      const text = desc ? desc.desc : descOf(master, rest);
      for (const c of rest) if (!(c.props.desc || '').trim()) c.props.desc = text;
    }
    p.stamp = p.stamp || {};
    if (!(p.stamp.revs || []).length) p.stamp.revs = [{ rev: '0', date: V.revDate(), des: 'VTX', ver: '', aprov: '', desc: 'EMISSÃO INICIAL', em: 'AP' }];
    // exemplos em A3 saem com capa
    if (!V.coverOf(p) && p.sheets.some((s) => s.page.format === 'A3L')) V.addCover(p);
    return p;
  }
  V.finishExample = finishExample;
  V.isMasterDef = MASTER;

  const App = V.App;
  App.loadExample = function (i) {
    if (this.ed && this.modified && !this.confirmDiscard()) return;
    const p = finishExample(V.migrate(V.examples[i].build()));
    for (const sh of p.sheets) {
      V.clearHeader(sh);
      if (!(sh.groups || []).length && !sh.legend && !sh.report) this.suggestGroups(sh, false);
    }
    this.loadProject(p);
    this.fileName = null; this.fileHandle = null;
    this.updateTitle();
    this.toast('Exemplo carregado: ' + V.examples[i].name + ' — pressione F5 para simular');
  };
})();
