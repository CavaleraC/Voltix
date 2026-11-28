/* Voltix — exemplo: cubículo de média tensão 13,8 kV com relé de proteção (ensaio de 50/51, 50N/51N, 27/59, 79 e 86) */
(function () {
  const V = window.Voltix;
  const DATE = new Date().toLocaleDateString('pt-BR');
  const PROJ = 'Cubículo de média tensão 13,8 kV — proteção do alimentador';

  function sheet(name, title) {
    const s = { id: V.uid('sh'), name, comps: [], wires: [], shapes: [], page: { format: 'A3L', title, project: PROJ, author: '', date: DATE, sheet: name } };
    const C = (type, x, y, nm = '', props = {}, rot = 0, mirror = false) => {
      const c = { id: V.uid('c'), type, x, y, rot, mirror, props: Object.assign(V.clone(V.defs[type].props), { name: nm }, props) };
      s.comps.push(c);
      return c;
    };
    const W = (...pts) => s.wires.push({ id: V.uid('w'), pts });
    const T = (x, y, text, size = 10) => C('text', x, y, '', { text, size });
    return { s, C, W, T };
  }
  const TC = { cores: '1', ip: '200 A', is: '5 A', cl1: '10P20', va1: '12,5 VA' };
  const TP = { sec: '1', lig: 'fase-neutro', vp: '13,8 kV', vs: '115/√3 V', pw: '500 VA', cls: '0,3P75' };
  const BAT = { sys: 'BAT', vn: 125, vnU: 'V' };
  const VCC = { vr: 125, vrU: 'V CC' };

  // ---------------- FL.01 — trifilar de potência e medição ----------------
  function fl01() {
    const { s, C, W, T } = sheet('FL.01', 'Trifilar — entrada, medição (TP/TC), disjuntor DJ1 e carga');
    T(80, 60, 'ENTRADA 13,8 kV', 12);
    T(80, 78, 'nível de curto: 10 kA', 9);
    C('src_3pn', 400, 60, '', { vn: 13.8, vnU: 'kV', scc: 10, sccU: 'kA' });
    // fases até os TCs (abrindo o espaçamento depois das derivações dos TPs)
    W([400, 80], [400, 380]);
    W([420, 80], [420, 320], [640, 320], [640, 380]);
    W([440, 80], [440, 340], [880, 340], [880, 380]);
    // TPs fase-neutro (13,8/√3 - 0,115/√3 kV)
    const tps = [[800, 'TP-A', 'VA'], [940, 'TP-B', 'VB'], [1080, 'TP-C', 'VC']];
    tps.forEach(([x, nm]) => C('tp', x, 160, nm, TP));
    W([400, 140], [800, 140], [800, 160]);
    W([420, 130], [940, 130], [940, 160]);
    W([440, 150], [1080, 150], [1080, 160]);
    W([460, 80], [460, 95], [1240, 95], [1240, 280], [776, 280]);
    for (const [x, , lb] of tps) {
      // neutro desviado à esquerda para não cruzar a relação e a potência escritas sob o TP
      W([x, 220], [x, 225], [x - 24, 225], [x - 24, 280]);
      W([x + 40, 170], [x + 60, 170]); C('netlabel', x + 60, 170, lb, { ref: 'FL.02' });
      W([x + 40, 210], [x + 60, 210]); C('netlabel', x + 60, 210, 'VN', { ref: 'FL.02' });
    }
    // TCs de proteção 200/5 A (secundários vão ao relé na FL.02)
    [[400, 'TC-A', 'IA'], [640, 'TC-B', 'IB'], [880, 'TC-C', 'IC']].forEach(([x, nm, lb]) => {
      C('tc', x, 380, nm, TC);
      W([x + 40, 400], [x + 60, 400]); C('netlabel', x + 60, 400, lb, { ref: 'FL.02' });
      W([x + 40, 420], [x + 50, 420], [x + 50, 440], [x + 60, 440]); C('netlabel', x + 60, 440, 'IN', { ref: 'FL.02' });
    });
    // disjuntor termomagnético DJ1 (comandado pelas bobinas BA/BF da FL.02 e pela linha de trip do relé)
    W([400, 440], [400, 560]);
    W([640, 440], [640, 500], [420, 500], [420, 560]);
    W([880, 440], [880, 520], [440, 520], [440, 560]);
    C('dtm3', 400, 560, 'DJ1', { In: 630, curve: 'D' });
    // saída: carga e ponto de falta para ensaio
    for (const x of [400, 420, 440]) W([x, 630], [x, 760]);
    C('carga3', 400, 760, 'CG1', { pl: 2, plU: 'MW', fp: '0,92' });
    W([400, 660], [560, 660], [560, 700]);
    W([420, 670], [580, 670], [580, 700]);
    W([440, 680], [600, 680], [600, 700]);
    C('falta', 560, 700, 'FT1', { tipo: 'trifásica', nat: 'permanente' });
    W([620, 700], [620, 690], [660, 690], [660, 700]);
    C('earth', 660, 700);
    // símbolo de funções do relé (unifilar)
    // símbolo de funções: a medição chega pelos rótulos IA/IB/IC/VA… (FL.02); o borne DJ leva a linha de trip
    // (tracejada) ao mecanismo do disjuntor — ela pode seguir para vários disjuntores
    C('rele_f', 1040, 320, 'R1', { funcs: ['50', '51', '50N', '51N', '27', '59', '47', '79', '86'], n79: '1' });
    s.wires.push({ id: V.uid('w'), trip: true, pts: [[1100, 440], [1100, 650], [379, 650], [379, 615]] });
    T(1000, 720, 'ENSAIO (F5 para simular):', 11);
    T(1000, 740, '• clique no relé R1 (aqui ou na FL.02) para abrir a IHM;', 9);
    T(1000, 756, '• clique em FT1 para aplicar/eliminar a falta (tipo e natureza nas propriedades);', 9);
    T(1000, 772, '• clique em DJ1 para abrir/fechar o disjuntor manualmente;', 9);
    T(1000, 788, '• na IHM: abrir/fechar DJ, rearme do 86, tensão, frequência e carga do ensaio.', 9);
    return s;
  }

  // ---------------- FL.02 — comando e proteção ----------------
  function fl02() {
    const { s, C, W, T } = sheet('FL.02', 'Comando — relé de proteção, abertura e fechamento do disjuntor DJ1');
    C('src_p', 100, 60, '', BAT);
    W([100, 80], [1000, 80]);
    C('src_m', 100, 700, '', BAT, 2);
    W([100, 680], [1000, 680]);
    C('rele_c', 300, 100, 'R1');
    // alimentação auxiliar
    W([180, 80], [180, 170], [300, 170]);
    W([300, 190], [160, 190], [160, 680]);
    // BI1 = estado do disjuntor (52a)
    W([220, 80], [220, 100]);
    C('aux52_no', 220, 100, 'DJ1');
    W([220, 160], [220, 230], [300, 230]);
    W([300, 250], [160, 250]);
    // entradas de tensão (secundários dos TPs, FL.01)
    [['VA', 370], ['VB', 410], ['VC', 450]].forEach(([lb, y]) => { W([240, y], [300, y]); C('netlabel', 240, y, lb, { ref: 'FL.01' }, 0, true); });
    // neutro dos TPs: retornos de V1–V3 unidos
    for (const y of [390, 430, 470]) W([300, y], [280, y]);
    W([280, 390], [280, 470]); W([280, 470], [280, 530], [240, 530]);
    C('netlabel', 240, 530, 'VN', { ref: 'FL.01' }, 0, true);
    // entradas de corrente (secundários dos TCs, ligação residual: saídas unidas ao neutro dos TCs)
    [['IA', 390], ['IB', 430], ['IC', 470]].forEach(([lb, y]) => { W([560, y], [620, y]); C('netlabel', 620, y, lb, { ref: 'FL.01' }); });
    // ligação residual: saídas de IL1–IL3 unidas ao neutro (estrela) dos TCs
    for (const y of [410, 450, 490]) W([560, y], [580, y]);
    W([580, 410], [580, 550], [620, 550]);
    C('netlabel', 620, 550, 'IN', { ref: 'FL.01' });
    // BO1 = TRIP → 52a → bobina de abertura
    W([640, 80], [640, 170], [560, 170]);
    W([560, 190], [820, 190], [820, 220]);
    C('aux52_no', 820, 220, 'DJ1');
    W([820, 280], [820, 320]);
    C('cb_trip', 820, 320, 'DJ1', VCC);
    W([820, 360], [820, 680]);
    // BO2 = fechamento (comando da IHM/BI e religamento 79) → bobina de fechamento
    W([600, 80], [600, 210], [560, 210]);
    W([560, 230], [720, 230], [720, 260]);
    C('cb_close', 720, 260, 'DJ1', VCC);
    W([720, 300], [720, 680]);
    T(880, 250, 'BA = bobina de abertura', 9);
    T(880, 266, 'BF = bobina de fechamento', 9);
    T(880, 282, '52a em série com a BA', 9);
    T(300, 612, 'BI2 = rearme do 86 (aqui pela IHM) · BI3 = bloqueio do 79 (livre)\nBO3 = 86 atuado · BO4 = alarme · BO5 = relé OK', 9);
    return s;
  }

  V.examples.push({
    name: 'Cubículo de MT 13,8 kV com relé de proteção',
    build() { return { app: 'Voltix', version: 2, sheets: [fl01(), fl02()], plcs: [] }; },
  });
})();
