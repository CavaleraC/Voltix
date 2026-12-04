/* Voltix — exemplo completo: QTA (quadro de transferência automática) com CLP, 8 folhas + 2 folhas de programa.
 * Reconstrução do projeto QTA_CLP_Revisado_R3 (FL.01 a FL.08). */
(function () {
  const V = window.Voltix;
  const DATE = new Date().toLocaleDateString('pt-BR');
  const PROJ = 'QTA — transferência automática TR-A / TR-B';

  function sheet(name, title, opts = {}) {
    const s = {
      id: V.uid('sh'), name, comps: [], wires: [], shapes: [], legend: !!opts.legend,
      page: { format: opts.format || 'A3L', title, project: PROJ, author: '', date: DATE, sheet: name },
    };
    const C = (type, x, y, name = '', props = {}, rot = 0, mirror = false) => {
      const c = { id: V.uid('c'), type, x, y, rot, mirror, props: Object.assign(V.clone(V.defs[type].props), { name }, props) };
      s.comps.push(c);
      return c;
    };
    const W = (...pts) => s.wires.push({ id: V.uid('w'), pts });
    const T = (x, y, text, size = 10) => C('text', x, y, '', { text, size });
    return { s, C, W, T };
  }
  const GR = (c0, c1, t1, t2) => ({ id: V.uid('g'), c0, c1, t1, t2 });

  const D = {
    Q12: 'Disjuntor 4P 400 A, Ir 262 A, Icu ≥ 10 kA (rec. 25 kA) — entradas',
    QG: 'Disjuntor 4P geral de saída (a dimensionar)',
    Q56: 'Disjuntor 4P de saída para QDFL1 e QDFL2 (a dimensionar)',
    K: 'Contator 4P 400 A AC-1, bobina 24 Vcc, intertrav. mecânico, aux. 3NA + 2NF',
    RM: 'Relé de monitoramento 3F+N (sub/sobretensão, sequência, falta de fase), 2 reversores',
    KT3: 'Temporizador ON-delay 24 Vcc, 10 s',
    KC: 'Relé auxiliar 24 Vcc, 1 NA (KC1, KC2: interposição do CLP; KC3: lâmpada H6 modo local)',
    S0: 'Seletor 3 posições 1-0-2 (REMOTO / ABERTO / LOCAL)',
    S3: 'Seletor RETORNO AUTOMÁTICO / SEM RETORNO, 1 NA',
    S1x: 'Botoeira LIGA (NA)',
    S2x: 'Botoeira DESLIGA (NF)',
    H: 'Sinaleiro LED 24 Vcc (H1, H2 verde; H3, H4, H6 amarelo; H5 vermelho)',
    CLP: 'CPU com 10 DI 24 Vcc (9 usadas), 4 DO a relé (2 usadas), porta Ethernet',
    FC1: 'Fonte 24 Vcc com bateria (comando e CLP no-break)',
    F1: 'Disjuntor 24 Vcc (comando)',
    F2: 'Disjuntor 2P 2 A (entrada de FC1)',
  };

  // ============================== FL.01 — potência ==============================
  // Tabulação (como no projeto): ENTRADA 1 col. 1–5 · SAÍDA 6–8 · ENTRADA 2 9–11 · alimentação do comando 12–13
  function fl01() {
    const { s, C, W, T } = sheet('FL.01', 'Potência — entradas TR-A / TR-B, transferência e saídas');
    s.groups = [GR(1, 5, 'ENTRADA 1', 'TR-A (FONTE PREFERENCIAL)'), GR(6, 8, 'SAÍDA', 'BARRAMENTO / QG / Q5 / Q6'), GR(9, 11, 'ENTRADA 2', 'TR-B (FONTE RESERVA)'), GR(12, 13, 'ALIMENTAÇÃO DO COMANDO', 'F2 · FC1 · F1 (24 Vcc)')];
    const XA = 140, XB = 920, BX = 640; // TR-A, TR-B e barramento de transferência (L1 em BX, N em BX + 60)
    T(XA + 100, 132, 'Trafo auxiliar TR-A\nSE 25 kV | 100 kVA', 8);
    T(XB + 100, 132, 'Trafo auxiliar TR-B\nSE 13,8 kV | 100 kVA', 8);
    for (const [X, tr, q, rm, k] of [[XA, 'TR-A', 'Q1', 'RM1', 'K1'], [XB, 'TR-B', 'Q2', 'RM2', 'K2']]) {
      C('src_3pn', X, 120, '', { sys: tr });
      C('dtm4', X, 180, q, { In: 400, desc: D.Q12 });
      for (let i = 0; i < 4; i++) W([X + 20 * i, 140], [X + 20 * i, 180]);
      for (let i = 0; i < 4; i++) W([X + 20 * i, 250], [X + 20 * i, 400]);
      // derivações para o relé de monitoramento
      C('rm3n', X + 120, 320, rm, { desc: D.RM });
      for (let i = 0; i < 4; i++) W([X + 20 * i, 300 - 10 * i], [X + 120 + 20 * i, 300 - 10 * i], [X + 120 + 20 * i, 320]);
      C('km4', X, 400, k, { ilock: k === 'K1' ? 'K2' : 'K1' });
    }
    T(600, 430, 'K1 × K2: intertravamento mecânico\n(propriedade dos contatores)\ne elétrico (NF cruzado, FL.02)', 7);
    // barramento de transferência 3F+N
    for (let i = 0; i < 4; i++) W([XA + 20 * i, 460], [XA + 20 * i, 640 - 10 * i], [BX + 20 * i, 640 - 10 * i]);
    for (let i = 0; i < 4; i++) W([XB + 20 * i, 460], [XB + 20 * i, 730 - 10 * i], [BX + 20 * i, 730 - 10 * i]);
    for (let i = 0; i < 3; i++) W([BX + 20 * i, 640 - 10 * i], [BX + 20 * i, 800]);
    W([BX + 60, 610], [BX + 60, 800]);
    T(720, 590, 'BARRAMENTO DE\nTRANSFERÊNCIA (3F+N)', 8);
    // alimentação do comando: F2 → FC1 (no-break) → F1 → +F1 / −F1
    const XF = 1220;
    C('dtm1n', XF, 700, 'F2', { In: 2, desc: D.F2 });
    W([BX, 680], [XF, 680], [XF, 700]);
    W([BX + 60, 690], [XF + 20, 690], [XF + 20, 700]);
    C('psu_ups', XF, 790, 'FC1', { desc: D.FC1 });
    W([XF, 770], [XF, 790]); W([XF + 20, 770], [XF + 20, 790]);
    C('dtm2', XF, 880, 'F1', { In: 6, desc: D.F1 });
    W([XF, 870], [XF, 880]); W([XF + 20, 870], [XF + 20, 880]);
    // referências automáticas saem uma por linha abaixo da bandeira: −F1 sobe para não encostar no carimbo
    C('netlabel', XF + 80, 962, '+F1', { ref: '' });
    C('netlabel', XF + 80, 1008, '-F1', { ref: '' });
    W([XF, 950], [XF, 962], [XF + 80, 962]);
    W([XF + 20, 950], [XF + 20, 1008], [XF + 80, 1008]);
    // geral de saída e distribuição
    C('dtm4', BX, 800, 'QG', { In: 250, desc: D.QG });
    // distribuição em y 880–910: acima da fileira de bornes de Q5/Q6 (y 920) — um fio passando sobre os bornes os uniria
    for (let i = 0; i < 4; i++) {
      W([BX + 20 * i, 870], [BX + 20 * i, 880 + 10 * i]);
      W([BX - 20 + 20 * i, 880 + 10 * i], [BX + 140 + 20 * i, 880 + 10 * i]);
      W([BX - 20 + 20 * i, 880 + 10 * i], [BX - 20 + 20 * i, 920]);
      W([BX + 140 + 20 * i, 880 + 10 * i], [BX + 140 + 20 * i, 920]);
    }
    C('dtm4', BX - 20, 920, 'Q5', { In: 100, desc: D.Q56 });
    C('dtm4', BX + 140, 920, 'Q6', { In: 100, desc: D.Q56 });
    T(BX - 30, 1010, 'AO QDFL1', 9);
    T(BX + 130, 1010, 'AO QDFL2', 9);
    T(900, 940, 'Na simulação: clique nas fontes TR-A / TR-B\npara simular falta de energia, e nos\ndisjuntores para abrir/fechar.\nRM1/RM2 supervisionam as fontes.', 8);
    return s;
  }

  // ============================== FL.02 — comando 24 Vcc ==============================
  // Tabulação: SELETOR 1 · K1 2–4 · K2 5–7 · MODO LOCAL 8 · CHAVEAMENTO (CLP) 9–11 · SEM FONTE 12
  function fl02() {
    const { s, C, W, T } = sheet('FL.02', 'Comando 24 Vcc — K1, K2, modo local, CLP e sem fonte');
    s.groups = [GR(1, 1, 'SELETOR', 'S0'), GR(2, 4, 'CONTATOR K1', 'TR-A (PREFERENCIAL)'), GR(5, 7, 'CONTATOR K2', 'TR-B (RESERVA)'), GR(8, 8, 'MODO LOCAL', 'SINALIZAÇÃO'), GR(9, 11, 'CHAVEAMENTO (CLP)', 'FONTE 1 / FONTE 2'), GR(12, 12, 'SEM FONTE', 'KT3')];
    C('netlabel', 160, 120, '+F1', { ref: '' }, 0, true);
    W([160, 120], [1300, 120]);
    C('netlabel', 160, 900, '-F1', { ref: '' }, 0, true);
    W([160, 900], [1300, 900]);
    // seletor S0: posição I = REMOTO, 0 = ABERTO, II = LOCAL
    C('sel102c', 160, 160, 'S0', { desc: D.S0, initPos: 'I' });
    W([160, 120], [160, 160]);
    W([150, 220], [150, 260], [520, 260]);
    W([170, 220], [170, 240], [640, 240]);
    T(420, 232, 'barramento LOCAL', 7);
    T(420, 274, 'barramento REMOTO', 7);
    T(210, 150, 'S0: I = REMOTO · 0 = ABERTO · II = LOCAL', 8);
    // K1 e K2 (mesma estrutura, 3 colunas cada)
    for (const [X, kc, sOff, sOn, k, rm, kx] of [[220, 'KC1', 'S21', 'S11', 'K1', 'RM1', 'K2'], [520, 'KC2', 'S22', 'S12', 'K2', 'RM2', 'K1']]) {
      const L = X + 120, J = X + 80;
      C('cont_no', X, 280, kc);
      W([X, 260], [X, 280]);
      C('pb_nc', L, 280, sOff, { desc: D.S2x });
      W([L, 240], [L, 280]);
      W([L, 340], [L, 360]);
      C('pb_no', L, 360, sOn, { desc: D.S1x });
      C('cont_no', L + 60, 360, k);
      W([L, 350], [L + 60, 350], [L + 60, 360]);
      W([L + 60, 420], [L + 60, 430], [L, 430]);
      W([X, 340], [X, 450], [J, 450]);
      W([L, 420], [L, 450], [J, 450]);
      W([J, 450], [J, 480]);
      C('cont_no', J, 480, rm);
      W([J, 540], [J, 560]);
      C('cont_nc', J, 560, kx);
      W([J, 620], [J, 640]);
      C('coil', J, 640, k, { desc: D.K });
      W([J, 680], [J, 900]);
      T(J - 50, 930, `${k} — ${k === 'K1' ? 'TR-A\nfonte preferencial' : 'TR-B\nfonte reserva'}`, 8);
      T(X + 16, 362, 'remoto', 7); // ao lado do fio (centralizado em X - 6 ficava em cima dele)
    }
    // KC3: modo local → lâmpada H6, por contato DEDICADO de S0 (posição II)
    C('sel102c', 830, 160, 'S0', { desc: D.S0, initPos: 'I' });
    W([830, 120], [830, 160]);
    W([840, 220], [840, 230], [830, 230], [830, 640]);
    C('coil', 830, 640, 'KC3', { desc: D.KC });
    W([830, 680], [830, 900]);
    T(800, 930, 'KC3\nlâmpada H6', 8);
    // KC1 / KC2: interposição das saídas do CLP
    for (const [X, a, kc] of [[980, 'DO.01', 'KC1'], [1080, 'DO.02', 'KC2']]) {
      C('plc_do1', X, 160, 'CLP1', { addr: a });
      W([X, 120], [X, 160]);
      W([X, 220], [X, 640]);
      C('coil', X, 640, kc, { desc: D.KC });
      W([X, 680], [X, 900]);
      T(X - 30, 930, `${kc}\ninterposição ${kc === 'KC1' ? 'K1' : 'K2'}`, 8);
    }
    // KT3: sem fonte = RM1 e RM2 sem tensão (NF) e K1, K2 abertos
    const XT = 1230;
    C('cont_nc', XT, 200, 'K1');
    W([XT, 120], [XT, 200]); W([XT, 260], [XT, 300]);
    C('cont_nc', XT, 300, 'K2');
    W([XT, 360], [XT, 400]);
    C('cont_nc', XT, 400, 'RM1');
    W([XT, 460], [XT, 500]);
    C('cont_nc', XT, 500, 'RM2');
    W([XT, 560], [XT, 640]);
    C('coil_ton', XT, 640, 'KT3', { t: 10, desc: D.KT3 });
    W([XT, 680], [XT, 900]);
    T(XT - 30, 930, 'KT3 — sem fonte\nRM1, RM2 sem tensão', 8);
    return s;
  }

  // ============================== FL.03 — sinalização ==============================
  // Tabulação: ALIMENTAÇÃO 1 · uma lâmpada por coluna (2 a 7)
  function fl03() {
    const { s, C, W, T } = sheet('FL.03', 'Sinalização local (independe do CLP)');
    s.groups = [GR(1, 1, 'ALIMENTAÇÃO', '24 Vcc'), GR(2, 2, 'TR-A', 'H1'), GR(3, 3, 'TR-B', 'H2'), GR(4, 4, 'K1 FECHADO', 'H3'), GR(5, 5, 'K2 FECHADO', 'H4'), GR(6, 6, 'SEM FONTE', 'H5'), GR(7, 7, 'MODO LOCAL', 'H6')];
    C('netlabel', 160, 120, '+F1', { ref: '' }, 0, true);
    W([160, 120], [880, 120]);
    C('netlabel', 160, 700, '-F1', { ref: '' }, 0, true);
    W([160, 700], [880, 700]);
    const items = [
      ['cont_no', 'RM1', 'H1', 'verde', 'H1 — TR-A OK'], ['cont_no', 'RM2', 'H2', 'verde', 'H2 — TR-B OK'],
      ['cont_no', 'K1', 'H3', 'amarela', 'H3 — K1 fechado'], ['cont_no', 'K2', 'H4', 'amarela', 'H4 — K2 fechado'],
      ['ton_no', 'KT3', 'H5', 'vermelha', 'H5 — sem fonte'], ['cont_no', 'KC3', 'H6', 'amarela', 'H6 — modo local'],
    ];
    items.forEach(([type, by, h, col, label], i) => {
      const x = 230 + 100 * i;
      C(type, x, 200, by);
      W([x, 120], [x, 200]); W([x, 260], [x, 500]);
      C('lamp', x, 500, h, { color: col, desc: D.H });
      W([x, 540], [x, 700]);
      T(x - 40, 730, label, 8);
    });
    return s;
  }

  // ============================== FL.04 — entradas e saídas do CLP ==============================
  // Tabulação: uma entrada por coluna (cartões com espaçamento = largura da coluna)
  function fl04() {
    const { s, C, W, T } = sheet('FL.04', 'CLP — entradas digitais (24 Vcc) e saídas a relé');
    s.groups = [GR(1, 1, 'ALIMENTAÇÃO', 'CLP 24 Vcc'), GR(2, 2, 'TR-A', 'DISPONÍVEL'), GR(3, 3, 'TR-B', 'DISPONÍVEL'), GR(4, 4, 'K1 FECHADO', 'TR-A'), GR(5, 5, 'K2 FECHADO', 'TR-B'),
      GR(6, 6, 'DISPARO', 'Q1'), GR(7, 7, 'DISPARO', 'Q2'), GR(8, 9, 'MODO REMOTO / LOCAL', 'S0 (I / II)'), GR(10, 10, 'RETORNO', 'AUTOM. (S3)'), GR(11, 11, 'RESERVA', 'DI.10'), GR(14, 15, 'CPU', 'CLP1')];
    C('plc_cpu', 1400, 300, 'CLP1', { desc: D.CLP });
    C('netlabel', 160, 100, '+F1', { ref: '' }, 0, true);
    W([160, 100], [1400, 100]);
    C('netlabel', 160, 500, '-F1', { ref: '' }, 0, true);
    W([160, 500], [1520, 500]);
    // um contato por coluna, no centro da coluna e alinhado com a entrada do cartão
    const col = (type, x, name, props) => { C(type, x, 160, name, props); W([x, 100], [x, 160]); W([x, 220], [x, 300]); };
    col('cont_no', 230, 'RM1');
    col('cont_no', 330, 'RM2');
    col('cont_no', 430, 'K1');
    col('cont_no', 530, 'K2');
    col('brk_no', 630, 'Q1');
    col('brk_no', 730, 'Q2');
    C('sel102c', 880, 160, 'S0', { desc: D.S0, initPos: 'I' });
    W([880, 100], [880, 160]);
    W([870, 220], [870, 250], [830, 250], [830, 300]);
    W([890, 220], [890, 250], [930, 250], [930, 300]);
    col('sel_no', 1030, 'S3', { desc: D.S3, init: 'acionado' });
    C('plc_di8', 230, 300, 'CLP1', { start: 1, pitch: '100' });
    C('plc_di4', 1030, 300, 'CLP1', { start: 9, pitch: '100' });
    W([1400, 100], [1400, 300]);
    W([1420, 300], [1420, 280], [1520, 280], [1520, 500]);
    W([210, 360], [210, 500]);
    W([1010, 360], [1010, 500]);
    T(200, 530, 'retorno comum das entradas (−F1)', 8);
    T(200, 600, 'CLP1 — MÓDULO DE SAÍDAS DIGITAIS (CONTATO SECO)\nDO.01 → KC1: comando K1 (TR-A) — FL.02\nDO.02 → KC2: comando K2 (TR-B) — FL.02\nDO.03 / DO.04 — reserva', 9);
    T(760, 600, 'SCADA / SUPERVISÃO (REDE DO CLP)\nStatus DI.01–DI.09 · saídas DO.01 e DO.02\nAlarmes S1 a S10 (FL.06) · estado K1/K2 · modo local/remoto\nRede Ethernet — protocolo a definir', 9);
    return s;
  }

  // ============================== FL.05 / FL.06 — programa do CLP ==============================
  const TAGS = {
    'DI.01': 'TR-A disponível (RM1)', 'DI.02': 'TR-B disponível (RM2)', 'DI.03': 'K1 fechado (TR-A)', 'DI.04': 'K2 fechado (TR-B)',
    'DI.05': 'Disparo Q1', 'DI.06': 'Disparo Q2', 'DI.07': 'Modo remoto (S0)', 'DI.08': 'Modo local (S0)', 'DI.09': 'Retorno automático (S3)',
    MR: 'Modo remoto: S0 em remoto', ML: 'Modo local: S0 em local', TA: 'TR-A estável há 30 s', TB: 'TR-B estável há 5 s',
    BR: 'Bloqueio de retorno (mantém K2)', PR: 'Permite reserva: TR-A ausente, K2 mantido até TR-A estabilizar, ou BR', 'DO.01': 'KC1: fecha K1 — fonte principal (TR-A)', 'DO.02': 'KC2: fecha K2 — fonte reserva (TR-B)',
    S1: 'Sem fonte (RM1 e RM2 sem tensão)', S2: 'Falha de transferência (fonte OK, K1 e K2 abertos, remoto > 60 s)',
    S3: 'Sem tensão na saída (K1 e K2 abertos > 10 s)', S4: 'Disparo de disjuntor de entrada (Q1 ou Q2)', S5: 'QTA em local (ML = 1; CLP sem comando)',
    S6: 'K1 sem resposta (DO.01 ativo e K1 aberto > 5 s)', S7: 'K2 sem resposta (DO.02 ativo e K2 aberto > 5 s)',
    S8: 'K1 e K2 fechados juntos (falha do intertravamento)', S9: 'Falha do seletor S0 (DI.07 e DI.08 = 1 há > 2 s)', S10: 'Seletor S0 na posição 0 — aberto (DI.07 e DI.08 = 0 há > 2 s)',
  };
  function program(name, title, sheetName, tags) {
    const p = {
      name, cpu: 'CLP1', comps: [], wires: [], shapes: [], tags,
      page: { format: 'A3L', title, project: PROJ, author: '', date: DATE, sheet: sheetName },
    };
    const mk = (OX) => {
      const B = (type, x, y, props = {}) => { const b = { id: V.uid('b'), type, x: x + OX, y, rot: 0, mirror: false, props: Object.assign(V.clone(V.defs[type].props), { name: '' }, props) }; p.comps.push(b); return b; };
      const W = (...pts) => p.wires.push({ id: V.uid('w'), pts: pts.map(([x, y]) => [x + OX, y]) });
      return { B, W, IN: (tag, x, y) => B('fb_in', x, y, { tag }), OUT: (tag, x, y) => B('fb_out', x, y, { tag }) };
    };
    return { p, mk };
  }

  function fl05() {
    const { p, mk } = program('FL.05 · lógica', 'Lógica no CLP — DI → MR, ML, BR, DO.01 e DO.02', 'FL.05', V.clone(TAGS));
    const { B, W, IN, OUT } = mk(260);
    IN('DI.07', 40, 80); IN('DI.08', 40, 100); B('fb_and', 180, 80, { n: 2, neg: [false, true] }); OUT('MR', 320, 90);
    W([110, 90], [170, 90]); W([110, 110], [170, 110]); W([230, 100], [310, 100]);
    IN('DI.08', 40, 140); IN('DI.07', 40, 160); B('fb_and', 180, 140, { n: 2, neg: [false, true] }); OUT('ML', 320, 150);
    W([110, 150], [170, 150]); W([110, 170], [170, 170]); W([230, 160], [310, 160]);
    IN('DI.01', 40, 210); B('fb_ton', 180, 200, { t: 30 }); OUT('TA', 320, 210);
    W([110, 220], [170, 220]); W([250, 220], [310, 220]);
    IN('DI.02', 40, 270); B('fb_ton', 180, 260, { t: 5 }); OUT('TB', 320, 270);
    W([110, 280], [170, 280]); W([250, 280], [310, 280]);
    IN('DI.09', 40, 320); IN('DI.04', 40, 340); B('fb_and', 180, 320, { n: 2, neg: [true, false] }); OUT('BR', 320, 330);
    W([110, 330], [170, 330]); W([110, 350], [170, 350]); W([230, 340], [310, 340]);
    IN('MR', 40, 400); IN('TA', 40, 420); IN('DI.04', 40, 440); B('fb_and', 180, 400, { n: 3, neg: [false, false, true] }); OUT('DO.01', 320, 420);
    W([110, 410], [170, 410]); W([110, 430], [170, 430]); W([110, 450], [170, 450]); W([230, 430], [310, 430]);
    // PR = permite reserva: (NÃO TA E (NÃO DI.01 OU DI.04)) OU BR  — partida prefere TR-A
    IN('DI.01', 40, 480); IN('DI.04', 40, 500); B('fb_or', 180, 480, { n: 2, neg: [true, false] });
    W([110, 490], [170, 490]); W([110, 510], [170, 510]);
    IN('TA', 40, 520);
    B('fb_and', 300, 490, { n: 2, neg: [false, true] });
    W([230, 500], [290, 500]); W([110, 530], [250, 530], [250, 520], [290, 520]);
    IN('BR', 40, 560);
    B('fb_or', 400, 500, { n: 2 });
    W([350, 510], [390, 510]); W([110, 570], [370, 570], [370, 530], [390, 530]);
    OUT('PR', 510, 510); W([450, 520], [500, 520]);
    // DO.02 = MR E TB E PR E NÃO DI.03
    IN('MR', 40, 610); IN('TB', 40, 630); IN('PR', 40, 650); IN('DI.03', 40, 670);
    B('fb_and', 180, 610, { n: 4, neg: [false, false, false, true] }); OUT('DO.02', 320, 640);
    for (const y of [620, 640, 660, 680]) W([110, y], [170, y]);
    W([230, 650], [310, 650]);
    return p;
  }

  function fl06() {
    const { p, mk } = program('FL.06 · alarmes', 'Lógica no CLP — DI → alarmes ao SCADA (S1 a S10)', 'FL.06', {});
    const { B, W, IN } = mk(300);
    // linha genérica: entradas → porta → (temporizador) → alarme
    function row(y0, ins, gate, t, alarm) {
      const n = ins.length;
      ins.forEach(([tag, neg], k) => { IN(tag, 40, y0 + 20 * k); W([110, y0 + 10 + 20 * k], [170, y0 + 10 + 20 * k]); });
      B(gate, 180, y0, gate === 'fb_buf' ? {} : { n, neg: ins.map((x) => !!x[1]) });
      const yo = gate === 'fb_buf' ? y0 + 10 : y0 + 10 * n;
      if (t) {
        B('fb_ton', 280, yo - 20, { t });
        W([230, yo], [270, yo]); W([350, yo], [410, yo]);
      } else W([230, yo], [410, yo]);
      B('fb_alarm', 420, yo - 10, { tag: alarm });
    }
    row(80, [['DI.01', 1], ['DI.02', 1]], 'fb_and', 0, 'S1');
    // S2: (DI.01 OU DI.02) E NÃO DI.03 E NÃO DI.04 E MR, por 60 s
    IN('DI.03', 40, 140); IN('DI.04', 40, 160); IN('MR', 40, 180);
    W([110, 150], [170, 150]); W([110, 170], [170, 170]); W([110, 190], [170, 190]);
    IN('DI.01', -100, 200); IN('DI.02', -100, 220);
    B('fb_or', 40, 200, { n: 2 });
    W([-30, 210], [30, 210]); W([-30, 230], [30, 230]);
    W([90, 220], [130, 220], [130, 210], [170, 210]);
    B('fb_and', 180, 140, { n: 4, neg: [true, true, false, false] });
    B('fb_ton', 280, 160, { t: 60 });
    W([230, 180], [270, 180]); W([350, 180], [410, 180]);
    B('fb_alarm', 420, 170, { tag: 'S2' });
    row(260, [['DI.03', 1], ['DI.04', 1]], 'fb_and', 10, 'S3');
    row(320, [['DI.05'], ['DI.06']], 'fb_or', 0, 'S4');
    row(380, [['ML']], 'fb_buf', 0, 'S5');
    row(420, [['DO.01'], ['DI.03', 1]], 'fb_and', 5, 'S6');
    row(480, [['DO.02'], ['DI.04', 1]], 'fb_and', 5, 'S7');
    row(540, [['DI.03'], ['DI.04']], 'fb_and', 0, 'S8');
    row(600, [['DI.07'], ['DI.08']], 'fb_and', 2, 'S9');
    row(660, [['DI.07', 1], ['DI.08', 1]], 'fb_and', 2, 'S10');
    for (const k of Object.keys(TAGS)) if (/^S\d+$/.test(k)) p.tags[k] = TAGS[k];
    return p;
  }

  // ============================== FL.07 — lista de componentes ==============================
  function fl07() {
    const { s, C, T } = sheet('FL.07', 'Lista de componentes');
    s.page.cols = 0; // folha de lista: sem régua de colunas
    T(60, 60, 'LISTA DE COMPONENTES (gerada automaticamente a partir das folhas do projeto)', 12);
    C('bom', 60, 90);
    return s;
  }

  V.examples.push({
    name: 'QTA completo — 7 folhas com CLP',
    build() {
      return { app: 'Voltix', version: 2, sheets: [fl01(), fl02(), fl03(), fl04(), fl07()], plcs: [fl05(), fl06()] };
    },
  });
})();
