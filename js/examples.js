/* Voltix — esquemas de exemplo */
(function () {
  const V = window.Voltix;

  function builder(title) {
    const d = V.newDoc();
    d.page.title = title;
    d.page.project = 'Exemplos Voltix';
    const C = (type, x, y, name = '', props = {}, rot = 0) => {
      const c = { id: V.uid('c'), type, x, y, rot, mirror: false, props: Object.assign(V.clone(V.defs[type].props), { name }, props) };
      d.comps.push(c);
      return c;
    };
    const W = (...pts) => d.wires.push({ id: V.uid('w'), pts });
    return { d, C, W };
  }

  V.examples = [
    {
      name: 'Partida direta com selo',
      build() {
        const { d, C, W } = builder('Partida direta de motor trifásico');
        C('text', 80, 40, '', { text: 'Circuito de potência', size: 13 });
        C('text', 300, 40, '', { text: 'Circuito de comando', size: 13 });
        // potência
        C('src_3p', 100, 70);
        C('fuse3', 100, 120, 'F1', { In: 25 });
        for (const x of [100, 120, 140]) W([x, 90], [x, 120]);
        C('km3', 100, 220, 'K1');
        for (const x of [100, 120, 140]) W([x, 180], [x, 220]);
        C('thermal3', 100, 320, 'F2');
        for (const x of [100, 120, 140]) W([x, 280], [x, 320]);
        C('m3', 100, 430, 'M1');
        for (const x of [100, 120, 140]) W([x, 380], [x, 430]);
        // comando
        C('src_l', 320, 70);
        C('fuse1', 320, 100, 'F3', { In: 2 });
        W([320, 90], [320, 100]);
        C('th_nc', 320, 180, 'F2');
        W([320, 160], [320, 180]);
        C('pb_nc', 320, 260, 'S0');
        W([320, 240], [320, 260]);
        C('pb_no', 320, 340, 'S1');
        W([320, 320], [320, 340]);
        C('cont_no', 380, 340, 'K1');
        W([320, 330], [380, 330], [380, 340]);
        W([320, 400], [320, 440]);
        W([380, 400], [380, 420], [320, 420]);
        C('coil', 320, 440, 'K1');
        C('src_n', 320, 520, '', {}, 2);
        W([320, 480], [320, 500]);
        // sinalização
        C('cont_no', 440, 340, 'K1');
        W([380, 330], [440, 330], [440, 340]);
        C('lamp', 440, 440, 'H1', { color: 'verde' });
        W([440, 400], [440, 440]);
        W([440, 480], [440, 500], [320, 500]);
        C('th_no', 520, 340, 'F2');
        W([320, 170], [520, 170], [520, 340]);
        C('lamp', 520, 440, 'H2', { color: 'vermelha' });
        W([520, 400], [520, 440]);
        W([520, 480], [520, 500], [440, 500]);
        C('text', 300, 580, '', { text: 'S1 = liga  ·  S0 = desliga  ·  clique em F2 para simular sobrecarga', size: 10 });
        return d;
      },
    },
    {
      name: 'Temporizador acionando lâmpada',
      build() {
        const { d, C, W } = builder('Temporizador com retardo na ligação');
        C('src_1n', 100, 60);
        C('sel_no', 100, 120, 'S1');
        W([100, 80], [100, 120]);
        C('coil_ton', 100, 200, 'KT1', { t: 5 });
        W([100, 180], [100, 200]);
        C('ton_no', 200, 120, 'KT1');
        W([100, 100], [200, 100], [200, 120]);
        C('lamp', 200, 200, 'H1', { color: 'amarela' });
        W([200, 180], [200, 200]);
        C('cont_nc', 300, 120, 'KT1');
        W([200, 100], [300, 100], [300, 120]);
        C('lamp', 300, 200, 'H2', { color: 'azul' });
        W([300, 180], [300, 200]);
        W([120, 80], [120, 90], [380, 90], [380, 270], [100, 270]);
        W([100, 240], [100, 270]);
        W([200, 240], [200, 270]);
        W([300, 240], [300, 270]);
        C('text', 100, 320, '', { text: 'Gire a chave S1: H2 apaga na hora, H1 acende após 5 s.', size: 11 });
        return d;
      },
    },
    {
      name: 'Partida com reversão (intertravada)',
      build() {
        const { d, C, W } = builder('Reversão de motor com intertravamento');
        // potência
        C('src_3p', 100, 50);
        C('dtm3', 100, 100, 'Q1', { In: 16 });
        for (const x of [100, 120, 140]) W([x, 70], [x, 100]);
        C('km3', 100, 230, 'K1');
        C('km3', 220, 230, 'K2');
        // barramento de entrada K1 / K2 (K2 com L1 e L3 invertidas)
        W([100, 170], [100, 230]); W([120, 170], [120, 230]); W([140, 170], [140, 230]);
        W([100, 190], [260, 190], [260, 230]);
        W([120, 200], [240, 200], [240, 230]);
        W([140, 210], [220, 210], [220, 230]);
        // saídas
        W([100, 290], [100, 340]); W([120, 290], [120, 340]); W([140, 290], [140, 340]);
        W([220, 290], [220, 320], [100, 320]);
        W([240, 290], [240, 310], [120, 310]);
        W([260, 290], [260, 300], [140, 300]);
        C('thermal3', 100, 340, 'F2');
        C('m3', 100, 450, 'M1');
        for (const x of [100, 120, 140]) W([x, 400], [x, 450]);
        // comando
        const X0 = 400;
        C('src_l', X0, 70);
        C('fuse1', X0, 100, 'F3', { In: 2 });
        W([X0, 90], [X0, 100]);
        C('th_nc', X0, 170, 'F2');
        W([X0, 160], [X0, 170]);
        C('pb_nc', X0, 240, 'S0');
        W([X0, 230], [X0, 240]);
        // ramo K1
        C('pb_no', X0, 330, 'S1');
        W([X0, 300], [X0, 330]);
        C('cont_no', X0 + 60, 330, 'K1');
        W([X0, 315], [X0 + 60, 315], [X0 + 60, 330]);
        W([X0 + 60, 390], [X0 + 60, 400], [X0, 400]);
        C('cont_nc', X0, 410, 'K2');
        W([X0, 390], [X0, 410]);
        C('coil', X0, 490, 'K1');
        W([X0, 470], [X0, 490]);
        // ramo K2
        C('pb_no', X0 + 140, 330, 'S2');
        W([X0 + 60, 315], [X0 + 140, 315], [X0 + 140, 330]);
        C('cont_no', X0 + 200, 330, 'K2');
        W([X0 + 140, 315], [X0 + 200, 315], [X0 + 200, 330]);
        W([X0 + 200, 390], [X0 + 200, 400], [X0 + 140, 400]);
        C('cont_nc', X0 + 140, 410, 'K1');
        W([X0 + 140, 390], [X0 + 140, 410]);
        C('coil', X0 + 140, 490, 'K2');
        W([X0 + 140, 470], [X0 + 140, 490]);
        C('src_n', X0, 570, '', {}, 2);
        W([X0, 530], [X0, 550]);
        W([X0 + 140, 530], [X0 + 140, 550], [X0, 550]);
        C('text', 100, 620, '', { text: 'S1 = sentido horário  ·  S2 = anti-horário  ·  S0 = parar', size: 10 });
        return d;
      },
    },
  ];
})();
