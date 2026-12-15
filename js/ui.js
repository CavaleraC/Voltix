/* Voltix — interface: menus Editar/Desenhar/Simulação/Ver/Ajuda, paleta de componentes (variantes, recentes,
 * busca por sigla, grade ou lista) e painel de propriedades (plaqueta, seções, ligações, seleção múltipla, fio, folha). */
(function () {
  const V = window.Voltix;
  const App = V.App;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem acesso */ } };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const SIMWHY = 'pare a simulação (F8)';
  const STOP = { why: SIMWHY };

  // =====================================================================================
  // VARIANTES: um item na paleta, a escolha fina nas propriedades (como a forma do contato)
  // =====================================================================================
  const VARIANTS = [
    { name: 'Rede de alimentação CA', label: 'Condutores', def: 'src_3pnpe', items: [['src_3pnpe', '3F + N + PE'], ['src_3pn', '3F + N'], ['src_3p', '3F'], ['src_1npe', 'F + N + PE'], ['src_1n', 'F + N']] },
    { name: 'Disjuntor termomagnético', label: 'Polos', def: 'dtm3', items: [['dtm1', '1P'], ['dtm1n', '1P + N'], ['dtm2', '2P'], ['dtm3', '3P'], ['dtm3n', '3P + N'], ['dtm4', '4P']] },
    { name: 'Fusível', label: 'Polos', def: 'fuse1', items: [['fuse1', '1 polo'], ['fuse2', '2 polos'], ['fuse3', '3 polos']] },
    { name: 'Interruptor / seccionadora', label: 'Polos', def: 'sw3', items: [['sw1', 'Interruptor unipolar'], ['sw2', 'Interruptor bipolar'], ['sw3', 'Seccionadora tripolar'], ['sw4', 'Seccionadora tetrapolar']] },
    { name: 'Contator (contatos principais)', label: 'Polos', def: 'km3', items: [['km1', '1P'], ['km2', '2P'], ['km3', '3P'], ['km4', '4P'], ['km3a', '3P + auxiliar 13-14']] },
    { name: 'Temporizador', label: 'Função', def: 'coil_ton', items: [['coil_ton', 'Retardo na ligação'], ['coil_tof', 'Retardo no desligamento'], ['coil_tonof', 'Retardo na ligação e no desligamento']] },
    { name: 'Cartão de entradas digitais (DI)', label: 'Canais', def: 'plc_di8', items: [['plc_di4', '4 entradas'], ['plc_di8', '8 entradas'], ['plc_di16', '16 entradas']] },
    { name: 'Cartão de saídas digitais a relé (DO)', label: 'Canais', def: 'plc_do8', items: [['plc_do4', '4 saídas'], ['plc_do8', '8 saídas']] },
    { name: 'Cartão de entradas analógicas (AI)', label: 'Canais', def: 'plc_ai4', items: [['plc_ai4', '4 entradas'], ['plc_ai8', '8 entradas']] },
    { name: 'Cartão de saídas analógicas (AQ)', label: 'Canais', def: 'plc_aq2', items: [['plc_aq2', '2 saídas'], ['plc_aq4', '4 saídas']] },
  ];
  const varOf = {};
  for (const g of VARIANTS) {
    g.items = g.items.filter(([t]) => V.defs[t]);
    if (!V.defs[g.def]) g.def = g.items.length ? g.items[0][0] : null;
    for (const [t] of g.items) varOf[t] = g;
  }
  V.variantOf = (t) => varOf[t] || null;
  const FORM_RX = / (NA \+ NF|NA|NF|comutador)$/;
  const famLabel = (f) => V.defs[V.families[f][0].type].name.replace(FORM_RX, '');
  const famDefault = (f) => (V.families[f].find((x) => x.type === 'estop') || V.families[f][0]).type;
  // nome curto para o usuário: grupo de variantes ou família de contatos
  const shortName = (t) => { const d = V.defs[t]; if (!d) return t; if (varOf[t]) return varOf[t].name; if (d.family) return famLabel(d.family); return d.name; };

  // siglas e sinônimos usados na busca (padrão de identificação de painéis)
  const ALIAS = [
    [/^(km|coil$|cont_)/, 'k km contator rele bobina'], [/^(dtm|cb52|brk_|aux52)/, 'dj q qf qd disjuntor 52'], [/^fuse/, 'f fu fusivel'],
    [/^(pb_|mush|estop)/, 's sb botao botoeira emergencia'], [/^(lamp|horn|siren|bell|buzzer)/, 'h hl sinaleiro lampada alarme'],
    [/^(m3|m1|mdc)$/, 'm motor'], [/^(trafo|tp|tc)/, 't tr transformador'], [/^borne/, 'x regua borne terminal'],
    [/^(coil_t|ton_|tof_|tonof_)/, 'kt temporizador timer'], [/^(thermal|th_)/, 'ft f rele termico sobrecarga'],
    [/^(sec89|sw\d)/, '89 q seccionadora interruptor chave'], [/^(plc_|tx_an|ind_an)/, 'clp plc cartao io'],
    [/^rele_/, 'rele protecao ied ansi 50 51'], [/^src_/, 'rede alimentacao fonte'], [/^(sel|sw_cross)/, 'sa chave seletora comutadora'],
    [/^(ls_|sen_|cap_|mag_|opt_|press_|vac_|tstat_)/, 'b sensor fim de curso'], [/^pr$/, 'para-raios pararaios'], [/^falta$/, 'curto falta'],
  ];
  const searchText = (t, catName) => {
    const d = V.defs[t];
    return norm([d.name, shortName(t), catName, ...ALIAS.filter(([rx]) => rx.test(t)).map((a) => a[1])].join(' '));
  };
  const matches = (text, toks) => { const words = text.split(/[^a-z0-9+]+/); return toks.every((tk) => words.some((w) => w.startsWith(tk))); };

  // =====================================================================================
  // MENUS
  // =====================================================================================
  const baseMenu = App.menuDef;
  App.menuDef = function () {
    const m = baseMenu.call(this), ed = this.cur, E = this.ed, sim = () => ed.mode === 'sim', on = () => E.mode === 'sim';
    const set = (name, list, rename) => { const e = m.find((x) => x[0] === name); if (e) { e[1] = list; if (rename) e[0] = rename; } };
    const selWhy = (n = 1) => () => (sim() ? SIMWHY : n > 1 ? `selecione ${n} ou mais componentes` : 'selecione algo na folha');
    const nComp = () => ed.selected().filter((o) => ed.kindOf(o) === 'comp').length;
    const alg = (lbl, mode, n = 2) => [lbl, '', () => this.alignSel(mode), () => !sim() && nComp() >= n, { why: selWhy(n) }];
    const grpEn = () => !sim() && this.view === 'el', grpWhy = { why: () => (sim() ? SIMWHY : 'abra uma folha do esquema') };
    const hasClip = () => { try { return !!localStorage.getItem('voltix.clip'); } catch (e) { return false; } };

    set('Editar', [
      ['Desfazer', 'Ctrl+Z', () => ed.undo(), () => !sim() && ed.undoStack.length, { why: () => (sim() ? SIMWHY : 'nada para desfazer'), icon: 'undo' }],
      ['Refazer', 'Ctrl+Y', () => ed.redo(), () => !sim() && ed.redoStack.length, { why: () => (sim() ? SIMWHY : 'nada para refazer'), icon: 'redo' }],
      '-',
      ['Recortar', 'Ctrl+X', () => ed.cut(), () => !sim() && ed.sel.size, { why: selWhy() }],
      ['Copiar', 'Ctrl+C', () => ed.copy(), () => ed.sel.size, { why: 'selecione algo na folha' }],
      ['Colar', 'Ctrl+V', () => ed.paste(), () => !sim() && (ed.clip || hasClip()), { why: () => (sim() ? SIMWHY : 'nada copiado') }],
      ['Excluir', 'Del', () => ed.deleteSel(), () => !sim() && ed.sel.size, { why: selWhy(), icon: 'del' }],
      '-',
      ['Selecionar tudo', 'Ctrl+A', () => ed.selectAll(), () => !sim(), STOP],
      ['Localizar e substituir…', 'Ctrl+H', () => this.findReplaceDialog(), () => !sim(), STOP],
      '-',
      ['Girar 90°', 'R', () => ed.rotateSel(1), () => !sim() && ed.sel.size, { why: selWhy(), icon: 'rot' }],
      ['Espelhar', 'M', () => ed.mirrorSel(), () => !sim() && ed.sel.size, { why: selWhy(), icon: 'mirror' }],
      ['Alinhar e distribuir', [
        alg('À esquerda', 'left'), alg('À direita', 'right'), alg('Pelo topo', 'top'), alg('Pela base', 'bottom'),
        '-',
        alg('No eixo vertical do 1º selecionado', 'vline'), alg('No eixo horizontal do 1º selecionado', 'hline'),
        '-',
        alg('Distribuir na horizontal', 'dh', 3), alg('Distribuir na vertical', 'dv', 3),
      ]],
      '-',
      ['Biblioteca', [
        ['Guardar seleção na biblioteca…', '', () => this.saveToLibrary(), () => !sim() && ed.sel.size, { why: selWhy() }],
        ['Abrir biblioteca…', '', () => this.libraryDialog(), () => !sim(), STOP],
      ]],
      ['Grupos de colunas', [
        ['Sugerir grupos', '', () => this.suggestGroupsCmd(false), grpEn, grpWhy],
        ['Refazer todos os grupos da folha', '', () => { if (confirm('Substituir todos os grupos desta folha pelos sugeridos?')) this.suggestGroupsCmd(true); }, grpEn, grpWhy],
      ]],
    ]);

    const tl = (lbl, key, tool, icon) => [lbl, key, () => { ed.setTool(tool); this.onStatus(); }, () => !sim(), { why: SIMWHY, icon }];
    set('Desenhar', [
      tl('Selecionar', 'Esc', 'select', 'select'),
      tl('Fio', 'W', 'wire', 'wire'),
      ['Fio trifásico (3 condutores)', [tl('Vertical', 'Shift+V', 'wire3v', 'wire3v'), tl('Horizontal', 'Shift+H', 'wire3h', 'wire3h')], null, null, { icon: 'wire3v' }],
      ['Linha de trip', '', () => { ed.setTool('wire'); ed.tripDraw = true; this.onStatus(); }, () => !sim(), { why: SIMWHY, hint: 'Tracejada: liga o relé de proteção aos disjuntores que ele abre' }],
      '-',
      tl('Texto', 'T', 'text', 'text'), tl('Linha', 'L', 'line', 'line'), tl('Retângulo', 'Q', 'rect', 'rect'), tl('Elipse', 'E', 'ellipse', 'ellipse'),
      '-',
      ['Numeração de fios', [
        ['Numerar a folha atual', '', () => this.numberWires(false), () => !sim() && this.view === 'el', grpWhy],
        ['Numerar todas as folhas', '', () => this.numberWires(true), () => !sim(), STOP],
        '-',
        ['Remover a numeração', '', () => this.clearWireNumbers(), () => !sim(), STOP],
      ]],
      '-',
      ['Preencher formas', '', () => { this.drawFill = !this.drawFill; }, null, { check: () => !!this.drawFill }],
      ['Inserção contínua de componentes', '', () => { this.stickyPlace = !this.stickyPlace; }, null, { check: () => !!this.stickyPlace, hint: 'Depois de cada clique, continua inserindo o mesmo componente (o mesmo que Shift + clique)' }],
    ]);

    set('Modo', [
      ['Simular', 'F5', () => E.startSim(), () => !on() || E.paused, { why: 'já está simulando', icon: 'play' }],
      [() => (on() && E.paused ? 'Continuar' : 'Pausar'), 'F6', () => E.pauseSim(), on, { why: 'inicie a simulação (F5)', icon: 'pause' }],
      ['Passo a passo (0,1 s)', 'F7', () => E.stepSim(), null, { icon: 'step' }],
      ['Parar e voltar à edição', 'F8', () => E.stopSim(), on, { why: 'não está simulando', icon: 'stop' }],
      '-',
      ['Verificar projeto…', '', () => this.verifyDialog(), () => !on(), STOP],
      ['Verificar sobreposições da folha', '', () => this.checkOverlaps(), () => !on(), STOP],
      '-',
      ['Coordenograma (tempo × corrente)…', '', () => this.coordDialog()],
      ['Treinamento: defeitos ocultos…', '', () => this.trainingDialog()],
    ], 'Simulação');

    const sheets = this.project.sheets, plcs = this.project.plcs;
    set('Ver', [
      ['Aproximar', '+', () => ed.zoomAt(1.25, ed.W / 2, ed.H / 2), null, { icon: 'zin' }],
      ['Afastar', '−', () => ed.zoomAt(0.8, ed.W / 2, ed.H / 2), null, { icon: 'zout' }],
      ['Zoom 100%', '1', () => ed.zoomAt(1 / ed.view.z, ed.W / 2, ed.H / 2)],
      ['Ajustar tudo na tela', 'F', () => ed.fitAll(), null, { icon: 'fit' }],
      '-',
      ['Ir para a folha', [
        ...sheets.map((s) => [s.name + (s.page && s.page.title ? ' — ' + s.page.title : ''), '', () => this.showView('el', s.id), null, { check: () => this.view === 'el' && this.sheetId === s.id }]),
        ...(plcs.length ? ['-', ...plcs.map((p) => [`${p.name} (${p.kind === 'hmi' ? 'tela da IHM' : 'programa'} do ${V.plcCpuOf(p)})`, '', () => this.showView('fbd', p.name), null, { check: () => this.view === 'fbd' && this.plcName === p.name }])] : []),
      ]],
      '-',
      ['Grade', 'G', () => { ed.showGrid = !ed.showGrid; this.refreshToolbar(); }, null, { check: () => !!ed.showGrid }],
      ['Cores do DXF (fundo escuro)', '', () => { V.cadColors = !V.cadColors; try { localStorage.setItem('voltix.cadColors', V.cadColors ? '1' : '0'); } catch (e) { /* sem acesso */ } }, null, { check: () => !!V.cadColors, hint: 'Fases em amarelo, neutro em ciano, terra em azul, textos auxiliares em verde' }],
      ['Guias das colunas', '', () => { this.ed.showColGuides = this.ed.showColGuides === false; }, null, { check: () => this.ed.showColGuides !== false }],
      ['Referências cruzadas em todos os componentes', '', () => { V.xrefAll = !V.xrefAll; try { localStorage.setItem('voltix.xrefAll', V.xrefAll ? '1' : '0'); } catch (e) { /* sem acesso */ } }, null, { check: () => !!V.xrefAll }],
      ['Fundo DXF da folha', '', () => { this.hideUnderlay = !this.hideUnderlay; }, () => this.view === 'el' && !!this.ed.doc.underlay, { check: () => this.view === 'el' && !!this.ed.doc.underlay && !this.hideUnderlay, why: 'a folha não tem fundo DXF' }],
      '-',
      ['Paleta de componentes', '', () => this.togglePanel('pal'), null, { check: () => !$('#main').classList.contains('pal-off') }],
      ['Painel de propriedades', '', () => this.togglePanel('prop'), null, { check: () => !$('#main').classList.contains('prop-off') }],
    ]);

    set('Ajuda', [
      ['Como usar', 'F1', () => this.helpDialog()],
      ['Atalhos do teclado…', '', () => this.shortcutsDialog()],
      ['Paleta de comandos', 'Ctrl+K', () => this.commandPalette()],
      ['Abrir exemplo', V.examples.map((x, i) => [x.name, '', () => this.loadExample(i)])],
      '-',
      ['Sobre o Voltix', '', () => this.aboutDialog()],
    ]);
    return m;
  };

  // fundo DXF pode ser ocultado pelo menu Ver
  const baseUnder = V.drawUnderlay;
  if (baseUnder) V.drawUnderlay = function (...a) { if (App.hideUnderlay) return; return baseUnder.apply(this, a); };

  // atalhos das formas: L = linha, Q = retângulo (quadro), E = elipse
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
    if (e.target.matches && e.target.matches('input, textarea, select')) return;
    if (!$('#modal').hidden || $('#menuLayer').children.length) return;
    const t = { l: 'line', q: 'rect', e: 'ellipse' }[e.key.toLowerCase()];
    const ed = App.cur;
    if (!t || !ed || ed.mode !== 'edit') return;
    e.preventDefault();
    ed.setTool(t);
    App.onStatus();
  });

  Object.assign(App, {
    togglePanel(kind) {
      const M = $('#main');
      if (kind === 'pal') { const h = M.querySelector('.rsz.l'); if (h) h.dispatchEvent(new MouseEvent('dblclick')); return; }
      const off = !M.classList.contains('prop-off');
      M.classList.toggle('prop-off', off);
      M.style.setProperty('--propW', off ? '0px' : (this.uiPref('propW') || 290) + 'px');
      this.uiPref('propHidden', off);
    },
    shortcutsDialog() {
      const rows = [];
      const walk = (list, path) => {
        for (const it of list) {
          if (!Array.isArray(it)) continue;
          const [label, key] = it, txt = typeof label === 'function' ? label() : label;
          if (Array.isArray(key)) { walk(key, path.concat(txt)); continue; }
          if (key) rows.push([key, txt, path.join(' › ')]);
        }
      };
      for (const [name, list] of this.menuDef()) walk(list, [name]);
      const extra = [
        ['Clique na paleta + clique na folha', 'Inserir componente', 'Mouse'], ['Shift + clique na folha', 'Inserir várias vezes o mesmo componente', 'Mouse'],
        ['Arrastar a partir de um terminal', 'Desenhar fio', 'Mouse'], ['Clique durante o fio', 'Criar canto', 'Mouse'],
        ['Botão direito (desenhando fio)', 'Desfazer o último trecho', 'Mouse'], ['Roda do mouse', 'Zoom', 'Mouse'],
        ['Botão do meio ou Espaço + arrastar', 'Mover a vista', 'Mouse'], ['Setas', 'Mover a seleção', 'Teclado'], ['Shift + R', 'Girar no sentido anti-horário', 'Teclado'],
        ['Enter na busca da paleta', 'Inserir o primeiro resultado', 'Paleta'], ['↑ ↓ → ← Enter Esc', 'Navegar nos menus abertos', 'Menus'],
      ];
      const all = rows.concat(extra);
      this.modal(`<h2>Atalhos do teclado</h2>
        <input type="search" id="scQ" placeholder="Buscar atalho ou ação…" style="width:100%;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:8px">
        <div style="max-height:56vh;overflow:auto"><table class="sc-tab" id="scT"></table></div>
        <div class="actions"><button class="btn primary" data-close>Fechar</button></div>`);
      const T = $('#scT'), Q = $('#scQ');
      const draw = () => {
        const toks = norm(Q.value).split(/\s+/).filter(Boolean);
        const list = all.filter((r) => toks.every((t) => norm(r.join(' ')).includes(t)));
        T.innerHTML = list.length
          ? list.map(([k, a, w]) => `<tr><td><span class="kbd">${esc(k)}</span></td><td>${esc(a)}</td><td class="sc-w">${esc(w)}</td></tr>`).join('')
          : `<tr><td colspan="3" class="sub">Nenhum atalho para “${esc(Q.value)}”.</td></tr>`;
      };
      Q.oninput = draw;
      draw();
      setTimeout(() => Q.focus(), 0);
    },
    aboutDialog() {
      this.modal(`<h2>Voltix</h2>
        <p>Editor e simulador de esquemas elétricos: comando, potência, CLP e proteção de média tensão, com exportação para DXF e PDF.</p>
        <p style="color:#475569">Símbolos no estilo IEC 60617. A simulação mostra continuidade, energização, intertravamentos e curtos-circuitos, e calcula correntes de carga e de falta num modelo didático (sistema radial, fasores simplificados). Não substitui um estudo de proteção.</p>
        <p style="color:#64748b;font-size:12px">Arquivos <b>.vtx</b> (JSON)</p>
        <div class="actions"><button class="btn primary" data-close>Fechar</button></div>`);
    },
  });

  // =====================================================================================
  // PALETA DE COMPONENTES
  // =====================================================================================
  const PAL = Object.assign({ recent: [], list: false, closed: {} }, lsGet('voltix.pal', {}));
  const savePal = () => lsSet('voltix.pal', PAL);
  const LIST_ICON = '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const GRID_ICON = '<svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg>';

  const basePal = App.buildPalette;
  App.buildPalette = function (fbd) {
    if (fbd) { const r = basePal.call(this, true); if (this._palIn) { $('#palSearch').oninput = this._palIn; $('#palSearch').onkeydown = this._palKey; } return r; }
    const app = this, list = $('#palList');
    list.innerHTML = '';
    list.classList.toggle('as-list', !!PAL.list);
    // grade / lista
    const bar = $('#palette .pal-search');
    if (!bar.querySelector('.pal-view')) {
      bar.insertAdjacentHTML('beforeend', `<div class="pal-view" role="group" aria-label="Exibição da paleta"><button type="button" data-v="grid" title="Grade">${GRID_ICON}</button><button type="button" data-v="list" title="Lista">${LIST_ICON}</button></div>`);
      bar.querySelectorAll('.pal-view button').forEach((b) => {
        b.onclick = () => { PAL.list = b.dataset.v === 'list'; savePal(); list.classList.toggle('as-list', PAL.list); syncView(); };
      });
    }
    const syncView = () => bar.querySelectorAll('.pal-view button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v === 'list') === !!PAL.list)));
    syncView();

    const place = (t) => {
      if (app.cur.mode === 'sim') { app.toast('Pare a simulação para editar (F8)'); return; }
      if (t === 'text') app.cur.setTool('text'); else app.cur.setTool('place', t);
      PAL.recent = [t, ...PAL.recent.filter((x) => x !== t)].slice(0, 8);
      savePal();
      renderRecent();
      app.refreshToolbar();
      app.cur.cv.focus();
    };
    const mk = (t, label, n, variants) => {
      const b = document.createElement('button');
      b.className = 'pal-item';
      b.dataset.type = t;
      b.title = label + (n > 1 ? ` — ${n} variantes (${variants}); escolha nas propriedades depois de inserir` : '');
      b.appendChild(app.thumb(t));
      b.insertAdjacentHTML('beforeend', `<span>${esc(label)}</span>${n > 1 ? `<i class="pv" aria-hidden="true">${n}</i>` : ''}`);
      b.onclick = () => place(t);
      return b;
    };
    const det = (id, name, open) => {
      const d = document.createElement('details');
      d.className = 'pal-cat';
      d.dataset.cat = id;
      d.open = open;
      d.innerHTML = `<summary>${esc(name)}<span></span></summary>`;
      const grid = document.createElement('div');
      grid.className = 'pal-grid';
      d.appendChild(grid);
      return [d, grid];
    };

    // usados recentemente
    const [rDet, rGrid] = det('recent', 'Usados recentemente', true);
    rDet.classList.add('recent');
    list.appendChild(rDet);
    const renderRecent = () => {
      const items = PAL.recent.filter((t) => V.defs[t]);
      rDet.hidden = !items.length || !!$('#palSearch').value.trim();
      rGrid.innerHTML = '';
      for (const t of items) rGrid.appendChild(mk(t, V.defs[t].name, 1));
    };
    this._palRecent = renderRecent;

    // categorias: famílias de contatos e grupos de variantes viram um item só
    V.cats.forEach((c, i) => {
      const [d, grid] = det(c.id, c.name, PAL.closed[c.id] === undefined ? i < 4 : !PAL.closed[c.id]);
      d.ontoggle = () => { PAL.closed[c.id] = !d.open; savePal(); };
      const seen = new Set();
      for (const t of c.types) {
        const dd = V.defs[t];
        if (dd.family) {
          if (seen.has('f:' + dd.family)) continue;
          seen.add('f:' + dd.family);
          const fam = V.families[dd.family];
          grid.appendChild(mk(famDefault(dd.family), famLabel(dd.family), fam.length, fam.map((x) => V.FORM_NAME[x.form]).join(', ')));
        } else if (varOf[t]) {
          const g = varOf[t];
          if (seen.has('v:' + g.name)) continue;
          seen.add('v:' + g.name);
          grid.appendChild(mk(g.def, g.name, g.items.length, g.items.map((x) => x[1]).join(', ')));
        } else grid.appendChild(mk(t, dd.name, 1));
      }
      list.appendChild(d);
    });

    // resultados da busca: cada variante aparece separada, para inserir direto a certa
    const res = document.createElement('div');
    res.className = 'pal-grid pal-res';
    res.hidden = true;
    list.appendChild(res);
    const flat = V.cats.flatMap((c) => c.types.map((t) => ({ t, text: searchText(t, c.name), name: norm(V.defs[t].name) })));
    const S = $('#palSearch');
    S.placeholder = 'Nome ou sigla (K, DJ…)';
    S.oninput = () => {
      const q = S.value.trim(), toks = norm(q).split(/\s+/).filter(Boolean);
      list.querySelectorAll('.pal-cat').forEach((d) => { d.hidden = !!toks.length; });
      res.hidden = !toks.length;
      if (!toks.length) { renderRecent(); $('#palEmpty') && ($('#palEmpty').hidden = true); return; }
      const hits = flat.filter((x) => matches(x.text, toks))
        .sort((a, b) => matches(b.name, toks) - matches(a.name, toks));
      res.innerHTML = '';
      for (const x of hits.slice(0, 60)) res.appendChild(mk(x.t, V.defs[x.t].name, 1));
      let em = $('#palEmpty');
      if (!em) { em = document.createElement('div'); em.id = 'palEmpty'; list.after(em); }
      em.hidden = !!hits.length;
      em.textContent = `Nenhum componente com “${q}”. Tente o nome (contator, disjuntor) ou a sigla (K, DJ, TC, 52).`;
    };
    S.onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      const first = res.querySelector('.pal-item');
      if (first && !res.hidden) { e.preventDefault(); place(first.dataset.type); }
    };
    this._palIn = S.oninput; this._palKey = S.onkeydown;
    renderRecent();
  };

  // =====================================================================================
  // PAINEL DE PROPRIEDADES
  // =====================================================================================
  const SEC = {}; // seções abertas/fechadas nesta sessão
  const section = (id, title, nodes, open = true) => {
    nodes = nodes.filter(Boolean);
    if (!nodes.length) return null;
    const det = document.createElement('details');
    det.className = 'psec';
    det.open = SEC[id] === undefined ? open : SEC[id];
    det.innerHTML = `<summary>${esc(title)}</summary>`;
    const body = document.createElement('div');
    body.className = 'psec-b';
    nodes.forEach((n) => body.appendChild(n));
    det.appendChild(body);
    det.ontoggle = () => { SEC[id] = det.open; };
    return det;
  };
  const html = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return [...t.content.childNodes].filter((n) => n.nodeType === 1); };
  const iconBtn = (a, title, ic, danger) => `<button type="button" class="ib${danger ? ' danger' : ''}" data-a="${a}" title="${esc(title)}" aria-label="${esc(title)}">${V.uiIcon(ic)}</button>`;

  // onde está cada componente com um nome (todas as folhas do esquema)
  const whereAll = (app) => app.project.sheets.flatMap((s) => s.comps.map((c) => ({ c, s, d: V.defs[c.type] })));
  const isMaster = (d) => d && !d.family && !d.uniOf && !d.relayPart && !d.netLabel && !d.noName && !d.fbd && !d.plcCard && !d.cbCoil && !/^km\d/.test(d.type)
    && (d.coil || d.cb52 || d.sec89 || d.breaker || d.protect || d.type === 'thermal3');

  Object.assign(App, {
    plateHtml({ sym, tag, muted, type, addr, acts }) {
      return `<div class="plate">
        <i class="scr l"></i><i class="scr r"></i>
        ${sym ? '<div class="plate-sym"></div>' : ''}
        <div class="plate-id">
          <div class="plate-tag${muted ? ' muted' : ''}">${esc(tag)}</div>
          <div class="plate-type">${esc(type)}</div>
          ${addr ? `<button type="button" class="plate-addr" title="Centralizar na tela">${esc(addr)}</button>` : ''}
        </div>
        <div class="plate-act">${acts || ''}</div>
      </div>`;
    },

    decorateComp(o, focus) {
      const P = $('#props'), d = V.defs[o.type], ed = this.cur;
      if (!d) return;
      const act = document.activeElement && P.contains(document.activeElement) ? document.activeElement : null;
      const kids = [...P.children];
      const take = (el) => { const i = kids.indexOf(el); if (i >= 0) kids.splice(i, 1); return el; };
      const withLabel = (el) => { if (!el) return []; const l = el.previousElementSibling; return l && l.tagName === 'LABEL' && !l.classList.contains('chk') ? [take(l), take(el)] : [take(el)]; };
      // remove título, subtítulo, botões e posição gerados pelo painel antigo
      const h3 = kids.find((k) => k.tagName === 'H3'); if (h3) take(h3).remove();
      const sub0 = kids[0] && kids[0].classList.contains('sub') ? take(kids[0]) : null; if (sub0) sub0.remove();
      const rows = kids.filter((k) => k.classList.contains('row') && k.querySelector('[data-a]'));
      const actRow = rows[rows.length - 1];
      const prevOfRow = actRow ? actRow.previousElementSibling : null;
      if (actRow) take(actRow).remove();
      const pos = kids.length && kids[kids.length - 1].classList.contains('sub') && /Posição/.test(kids[kids.length - 1].textContent) ? take(kids[kids.length - 1]) : null;
      let link = !d.fbd && prevOfRow && prevOfRow.classList.contains('note') && kids.includes(prevOfRow) ? take(prevOfRow) : null;

      const nameIn = P.querySelector('#pName');
      const ident = [...withLabel(nameIn)];
      // aviso junto ao nome: contato sem bobina, nome repetido
      const all = whereAll(this), nm = (o.props.name || '').trim();
      if (nameIn && nm && isMaster(d)) {
        const dup = all.filter((e) => e.c !== o && (e.c.props.name || '').trim() === nm && isMaster(e.d));
        if (dup.length) ident.push(...html(`<div class="note warn">Nome repetido: já existe ${esc(dup[0].d.name.toLowerCase())} <b>${esc(nm)}</b> em ${esc(V.addrOf(dup[0].s, dup[0].c.x))}.</div>`));
      }
      if (link && link.classList.contains('warn')) { ident.push(link); link = null; }
      // sugestões de nome
      if (nameIn) {
        const pool = new Set();
        const pick = (pred) => all.filter((e) => e.c !== o && e.c.props.name && pred(e.d)).forEach((e) => pool.add(e.c.props.name));
        if (d.link === 'coil') pick((x) => x.coil);
        else if (d.link === 'timer') pick((x) => x.timer);
        else if (d.link === 'thermal') pick((x) => x.type === 'thermal3');
        else if (d.link === 'manual') pick((x) => x.link === 'manual');
        // próximo nome livre na série (K1, K2… → K3)
        const pre = (nm.match(/^([A-Za-z]+)/) || [])[1] || (all.find((e) => e.c.type === o.type && e.c !== o && e.c.props.name) || { c: { props: { name: '' } } }).c.props.name.replace(/\d.*$/, '');
        if (pre) {
          const used = new Set(all.map((e) => e.c.props.name));
          let k = 1; while (used.has(pre + k)) k++;
          pool.add(pre + k);
        }
        const opts = [...pool].filter((x) => x && x !== nm).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true })).slice(0, 40);
        if (opts.length) {
          nameIn.setAttribute('list', 'pNameList');
          ident.push(...html(`<datalist id="pNameList">${opts.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`));
        }
      }
      // variante (polos, canais, função)
      const g = varOf[o.type];
      if (g) {
        ident.push(...html(`<label>${esc(g.label)}</label><select id="pVar">${g.items.map(([t, l]) => `<option value="${t}"${t === o.type ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`));
      }
      ident.push(...withLabel(P.querySelector('#pForm')));
      ident.push(...withLabel(P.querySelector('#pDescTec')));
      ident.push(...withLabel(P.querySelector('#pDesc')));

      // desenho: referências cruzadas e posição
      const draw = [];
      kids.filter((k) => k.matches('label.chk') && k.querySelector('[data-k="xref"]')).forEach((k) => draw.push(take(k)));
      if (pos) draw.push(pos);

      // ligações: outros elementos com o mesmo nome, clicáveis
      const lig = [];
      if (link) lig.push(link);
      if (nm && !d.noName && this.view === 'el') {
        const others = all.filter((e) => e.c !== o && (e.c.props.name || '').trim() === nm && e.d && !e.d.netLabel);
        if (others.length) {
          lig.push(...html(`<div class="lk-list">${others.slice(0, 30).map((e, i) => `<button type="button" class="lk" data-go="${i}"><span>${esc(shortName(e.c.type))}</span><b>${esc(V.addrOf(e.s, e.c.x))}</b></button>`).join('')}${others.length > 30 ? `<div class="sub">e mais ${others.length - 30}</div>` : ''}</div>`));
          this._lkOthers = others;
        }
      }

      const adj = kids.splice(0); // o que sobrou: ajustes do componente
      const rot = o.type !== 'text' && !d.noRotate;
      const addr = this.view === 'el' && !d.fbd ? V.addrOf(this.curSheet(), o.x) : '';
      const cat = d.hmi ? `Objeto da tela ${this.plcName}` : d.fbd ? `Bloco do programa ${this.plcName}` : (V.cats.find((c) => c.id === d.cat) || { name: '' }).name;
      P.innerHTML = this.plateHtml({
        sym: true,
        tag: d.fbd && o.props.tag ? V.normTag(o.props.tag) : d.noName ? shortName(o.type) : nm || 'sem nome', muted: !d.noName && !nm && !(d.fbd && o.props.tag),
        type: d.noName ? cat : d.name,
        addr,
        acts: (rot ? iconBtn('rot', 'Girar (R)', 'rot') + iconBtn('mir', 'Espelhar (M)', 'mirror') : '') + iconBtn('del', 'Excluir (Del)', 'del', true),
      });
      const sym = P.querySelector('.plate-sym');
      if (sym) sym.appendChild(this.thumb(o.type, o.props));
      const parts = [
        section('ident', 'Identificação', ident),
        section('adj', d.fields.some((f) => f.type === 'relay') ? 'Funções e ajustes' : 'Ajustes', adj),
        section('lig', 'Ligações', lig),
        section('draw', 'Desenho', draw, false),
      ];
      parts.forEach((p) => p && P.appendChild(p));
      this.bindActions(P);
      const ab = P.querySelector('.plate-addr');
      if (ab) ab.onclick = () => this.goTo(this.curSheet(), [o.id]);
      P.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { const e = this._lkOthers[+b.dataset.go]; this.goTo(e.s, [e.c.id]); }; });
      // nome digitado aparece na plaqueta na hora
      if (nameIn) nameIn.addEventListener('input', () => { const t = P.querySelector('.plate-tag'); t.textContent = nameIn.value.trim() || 'sem nome'; t.classList.toggle('muted', !nameIn.value.trim()); });
      const vs = P.querySelector('#pVar');
      if (vs) vs.onchange = () => {
        const nt = vs.value;
        ed.edit(() => { o.props = Object.assign(V.clone(V.defs[nt].props), o.props); o.type = nt; });
        this.onSelection();
      };
      if (act && P.contains(act)) act.focus();
      else if (focus && nameIn) { nameIn.focus(); nameIn.select(); }
    },

    renderMulti(objs) {
      const P = $('#props'), ed = this.cur;
      const comps = objs.filter((o) => ed.kindOf(o) === 'comp'), wires = objs.filter((o) => ed.kindOf(o) === 'wire'), shapes = objs.length - comps.length - wires.length;
      const cnt = new Map();
      for (const c of comps) { const k = shortName(c.type); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const lines = [...cnt].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li><b>${n}</b> ${esc(k)}</li>`);
      if (wires.length) lines.push(`<li><b>${wires.length}</b> fio(s)</li>`);
      if (shapes) lines.push(`<li><b>${shapes}</b> forma(s) e texto(s)</li>`);
      P.innerHTML = this.plateHtml({
        tag: `${objs.length} selecionados`, type: comps.length ? `${comps.length} componente(s)` : 'Seleção',
        acts: iconBtn('rot', 'Girar (R)', 'rot') + iconBtn('mir', 'Espelhar (M)', 'mirror') + iconBtn('del', 'Excluir (Del)', 'del', true),
      });
      const parts = [section('msel', 'O que está selecionado', html(`<ul class="cnt">${lines.join('')}</ul><div class="sub">Arraste para mover; as setas movem um passo da grade.</div>`))];
      if (comps.length >= 2) {
        const B = (m, t, n = 2) => `<button type="button" class="btn" data-al="${m}"${comps.length < n ? ' disabled title="Selecione 3 ou mais"' : ''}>${t}</button>`;
        parts.push(section('align', 'Alinhar e distribuir', html(`<div class="al-grid">${B('left', 'Esquerda')}${B('right', 'Direita')}${B('top', 'Topo')}${B('bottom', 'Base')}${B('vline', 'Eixo vertical')}${B('hline', 'Eixo horizontal')}${B('dh', 'Distribuir ↔', 3)}${B('dv', 'Distribuir ↕', 3)}</div><div class="sub">Os eixos seguem o 1º selecionado; os fios ligados acompanham.</div>`)));
        // campos em comum: um valor para todos
        const OK = new Set(['select', 'number', 'text', 'check', 'volt']);
        const defs = comps.map((c) => V.defs[c.type]);
        const fields = defs[0].fields.filter((f) => OK.has(f.type) && !f.relay && comps.every((c, i) => {
          const g = defs[i].fields.find((x) => x.key === f.key && x.type === f.type);
          return g && (!g.show || g.show(c.props)) && (f.type !== 'select' || (g.options || []).join('|') === (f.options || []).join('|')) && (f.type !== 'volt' || (g.units || []).join('|') === (f.units || []).join('|'));
        }));
        if (defs.every((d) => !d.fbd && !d.noName && !d.netLabel)) fields.push({ key: 'desc', label: 'Descrição técnica (lista de componentes)', type: 'text' });
        if (fields.length) {
          let h = '';
          for (const f of fields) {
            const vals = comps.map((c) => c.props[f.key]), same = vals.every((v) => String(v ?? '') === String(vals[0] ?? ''));
            const v = same ? vals[0] : '';
            if (f.type === 'check') { h += `<label class="chk"><input type="checkbox" data-mk="${f.key}"${same && v ? ' checked' : ''}${same ? '' : ' data-mixed="1"'}> ${esc(f.label)}</label>`; continue; }
            h += `<label>${esc(f.label)}</label>`;
            if (f.type === 'select') h += `<select data-mk="${f.key}">${same ? '' : '<option value="" selected disabled>— vários valores —</option>'}${f.options.map((x) => `<option${same && x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
            else if (f.type === 'volt') {
              const us = comps.map((c) => c.props[f.key + 'U'] || f.units[0]), u = us.every((x) => x === us[0]) ? us[0] : f.units[0];
              h += `<div style="display:flex;gap:6px"><input data-mk="${f.key}" type="number" step="any" min="0" placeholder="${same ? 'não definida' : 'vários valores'}" value="${esc(same && v !== 0 ? v : '')}" style="flex:1"><select data-mku="${f.key}" style="width:auto">${f.units.map((x) => `<option${x === u ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
            } else h += `<input data-mk="${f.key}" type="${f.type}" placeholder="${same ? '' : 'vários valores'}" value="${esc(same ? v : '')}">`;
          }
          parts.push(section('common', `Valor para os ${comps.length}`, html(h)));
        }
      }
      parts.forEach((p) => p && P.appendChild(p));
      P.querySelectorAll('[data-mixed]').forEach((el) => { el.indeterminate = true; });
      this.bindActions(P);
      P.querySelectorAll('[data-al]').forEach((b) => { b.onclick = () => this.alignSel(b.dataset.al); });
      const typeOf = (k) => { for (const c of comps) { const f = V.defs[c.type].fields.find((x) => x.key === k); if (f) return f.type; } return 'text'; };
      P.querySelectorAll('[data-mk]').forEach((el) => {
        el.onchange = () => {
          const k = el.dataset.mk, t = typeOf(k);
          const val = t === 'check' ? el.checked : t === 'number' ? +el.value : t === 'volt' ? (el.value === '' ? '' : +el.value) : k === 'desc' ? el.value.trim() : el.value;
          ed.edit(() => comps.forEach((c) => { c.props[k] = val; }));
          const sc = P.scrollTop; this.onSelection(); P.scrollTop = sc;
          this.toast(`Aplicado aos ${comps.length} componentes.`);
        };
      });
      P.querySelectorAll('[data-mku]').forEach((el) => { el.onchange = () => ed.edit(() => comps.forEach((c) => { c.props[el.dataset.mku + 'U'] = el.value; })); });
    },

    decorateWire(w) {
      const P = $('#props'), ed = this.cur;
      const chk = P.querySelector('#wTrip'), note = [...P.querySelectorAll(':scope > .note')];
      const chkLbl = chk ? chk.closest('label') : null;
      const nodes = [chkLbl, ...note].filter(Boolean);
      let info = [];
      if (!w.trip && this.view === 'el' && this.netsOf) {
        const s = this.curSheet(), net = this.netsOf(s).find((n) => n.wires.includes(w));
        if (net) {
          const src = net.terms.find((x) => x.d.isSource);
          const terms = net.terms;
          const vn = src && src.c.props.vn ? ` ${V.fmtNum(+src.c.props.vn)} ${src.c.props.vnU || 'V'}` : '';
          info = html(`
            <label>Número do fio</label><input type="text" id="wNum" value="${esc(w.num || '')}" placeholder="sem número" spellcheck="false">
            <div class="sub">Vale para os ${net.wires.length} trecho(s) ligados a este condutor.</div>
            ${src ? `<label>Origem</label><div class="wsrc"><b>${esc(src.t.label || '')}</b> ${esc(src.c.props.sys || src.c.props.name || src.d.name)}${esc(vn)}</div>` : ''}
            <label>Terminais ligados (${terms.length})</label>
            <div class="lk-list">${terms.length ? terms.slice(0, 40).map((x, i) => `<button type="button" class="lk" data-t="${i}"><span>${esc(x.c.props.name || shortName(x.c.type))}</span><b>${esc(x.t.label || 'borne ' + (x.t.i + 1))}</b></button>`).join('') : '<div class="sub">Nenhum terminal: ponta solta.</div>'}</div>`);
          this._wTerms = terms;
          this._wNet = net;
        }
      }
      const segs = w.pts.length - 1;
      P.innerHTML = this.plateHtml({ tag: w.trip ? 'Linha de trip' : w.num || 'Fio', type: w.trip ? 'Não é condutor' : `Fio · ${segs} segmento(s)`, acts: iconBtn('del', 'Excluir (Del)', 'del', true) });
      [section('wire', 'Condutor', info), section('wopt', 'Tipo de linha', nodes)].forEach((p) => p && P.appendChild(p));
      this.bindActions(P);
      P.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { const x = this._wTerms[+b.dataset.t]; this.goTo(this.curSheet(), [x.c.id]); }; });
      const wn = P.querySelector('#wNum');
      if (wn) wn.onchange = () => {
        const v = wn.value.trim(), net = this._wNet, s = this.curSheet(), old = w.num;
        ed.edit(() => {
          for (const x of net.wires) { if (v) x.num = v; else delete x.num; }
          const txt = old ? s.comps.find((c) => c.type === 'text' && c.props.wno && c.props.text === old) : null;
          if (txt && v) txt.props.text = v;
          else if (txt && !v) s.comps.splice(s.comps.indexOf(txt), 1);
          else if (!txt && v) {
            const [a, b] = [w.pts[0], w.pts[1]], h = a[1] === b[1];
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            s.comps.push({ id: V.uid('c'), type: 'text', x: Math.round(h ? mx - v.length * 2 : mx + 3), y: Math.round(h ? my - 5 : my), rot: 0, mirror: false, props: { name: '', text: v, size: 7, wno: true } });
          }
        });
        this.onSelection();
      };
    },
  });

  const baseSel = App.onSelection;
  App.onSelection = function (focus) {
    baseSel.call(this, focus);
    const ed = this.cur;
    if (ed.mode === 'sim') return;
    try {
      const objs = ed.selected();
      if (objs.length > 1) this.renderMulti(objs);
      else if (objs.length === 1) {
        const k = ed.kindOf(objs[0]);
        if (k === 'comp') this.decorateComp(objs[0], focus);
        else if (k === 'wire') this.decorateWire(objs[0]);
      }
    } catch (err) { console.error(err); }
  };

  // painel da folha: números clicáveis e ajuda num link
  const baseSheet = App.renderSheetInfo;
  App.renderSheetInfo = function (...a) {
    const r = baseSheet.apply(this, a);
    try {
      const P = $('#props'), s = this.ed.doc;
      const tips = P.querySelector('#tipsBox');
      if (tips) {
        const lk = html('<div class="help-links"><button type="button" class="lnk" id="howTo">Como montar um esquema</button><button type="button" class="lnk" id="keysLnk">Atalhos do teclado</button></div>')[0];
        tips.replaceWith(lk);
        lk.querySelector('#howTo').onclick = () => this.helpDialog();
        lk.querySelector('#keysLnk').onclick = () => this.shortcutsDialog();
      }
      const sub = P.querySelector(':scope > .sub');
      if (sub && !s.legend) {
        const topo = V.buildTopo(s);
        const freeIds = new Set(topo.terms.filter((t) => !t.opt && !topo.connected.has(V.key(t.x, t.y))).map((t) => t.node.split(':')[0]));
        const noName = s.comps.filter((c) => { const d = V.defs[c.type]; return d && !d.noName && !d.netLabel && !d.fbd && c.type !== 'text' && !(c.props.name || '').trim(); });
        const nc = s.comps.filter((c) => c.type !== 'text').length;
        const chip = (id, n, t, warn) => `<button type="button" class="chip${warn && n ? ' warn' : ''}" ${n && id ? `data-chip="${id}"` : 'disabled'}><b>${n}</b> ${t}</button>`;
        const box = html(`<div class="chips">${chip('', nc, 'componentes')}${chip('', s.wires.length, 'fios')}${chip('free', freeIds.size, 'com terminal sem ligação', true)}${chip('noname', noName.length, 'sem nome', true)}</div>`)[0];
        sub.replaceWith(box);
        box.querySelectorAll('[data-chip]').forEach((b) => {
          b.onclick = () => {
            const ids = b.dataset.chip === 'free' ? [...freeIds] : noName.map((c) => c.id);
            this.goTo(s, ids);
          };
        });
      }
    } catch (err) { console.error(err); }
    return r;
  };

  // painel de propriedades oculto: reabrir com duplo clique na borda
  const baseInit = App.init;
  App.init = function () {
    baseInit.call(this);
    const M = $('#main'), h = M.querySelector('.rsz.r');
    if (this.uiPref('propHidden')) { M.classList.add('prop-off'); M.style.setProperty('--propW', '0px'); }
    if (h) {
      h.title = 'Arraste para ajustar o painel de propriedades · duplo clique recolhe ou abre';
      h.addEventListener('dblclick', () => this.togglePanel('prop'));
      h.addEventListener('pointerdown', () => { if (M.classList.contains('prop-off')) { M.classList.remove('prop-off'); this.uiPref('propHidden', false); } });
    }
  };
})();
