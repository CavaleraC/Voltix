/* Voltix — interface: menus, barra de ferramentas, paleta, propriedades, arquivos */
(function () {
  const V = window.Voltix;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const ICON = {
    new: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    open: '<path d="M3 7h6l2 2h10v10H3z"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    select: '<path d="M5 3l14 8-6 2-2 6z"/>',
    wire: '<path d="M4 18h6V6h10"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
    wire3v: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="4" r="1.4"/><circle cx="12" cy="4" r="1.4"/><circle cx="18" cy="4" r="1.4"/>',
    wire3h: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="4" cy="6" r="1.4"/><circle cx="4" cy="12" r="1.4"/><circle cx="4" cy="18" r="1.4"/>',
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    line: '<path d="M5 19 19 5"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>',
    rot: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
    mirror: '<path d="M12 3v18"/><path d="M8 7 3 12l5 5zM16 7l5 5-5 5z"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    zin: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M8 11h6M11 8v6"/>',
    zout: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M8 11h6"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    grid: '<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16"/>',
    play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
    pause: '<path d="M7 5v14M17 5v14" stroke-width="3.5"/>',
    step: '<path d="M5 5v14l9-7z" fill="currentColor"/><path d="M18 5v14" stroke-width="2.6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;
  V.uiIcon = (k) => (ICON[k] ? svg(k) : '');

  const App = {
    fileName: null,
    fileHandle: null,
    drawColor: '#1b1f24',
    drawFill: false,
    stickyPlace: false,
    view: 'el', // 'el' = esquema elétrico · 'fbd' = programa do CLP
    plcName: null,

    // editor da aba ativa
    get cur() { return this.view === 'fbd' && this.fbd ? this.fbd : this.ed; },

    // ---------- preferências de interface (separadas do autosave do projeto) ----------
    uiPref(k, v) {
      let o = {};
      try { o = JSON.parse(localStorage.getItem('voltix.ui') || '{}') || {}; } catch (e) { o = {}; }
      if (v === undefined) return o[k];
      o[k] = v;
      try { localStorage.setItem('voltix.ui', JSON.stringify(o)); } catch (e) { /* sem acesso */ }
    },
    // laterais redimensionáveis: arrastar a borda ajusta; duplo clique na borda da paleta recolhe/abre
    setupPanels() {
      const M = $('#main');
      const set = (pal, prop) => {
        if (pal !== null) M.style.setProperty('--palW', pal + 'px');
        if (prop !== null) M.style.setProperty('--propW', prop + 'px');
        M.classList.toggle('pal-off', pal === 0 || (pal === null && M.classList.contains('pal-off')));
      };
      set(this.uiPref('palHidden') ? 0 : this.uiPref('palW') || 250, this.uiPref('propW') || 290);
      for (const side of ['l', 'r']) {
        const h = document.createElement('div');
        h.className = 'rsz ' + side;
        h.title = side === 'l' ? 'Arraste para ajustar a paleta · duplo clique recolhe ou abre' : 'Arraste para ajustar o painel de propriedades';
        M.appendChild(h);
        h.onpointerdown = (e) => {
          e.preventDefault();
          h.setPointerCapture(e.pointerId);
          h.classList.add('drag');
          const r = M.getBoundingClientRect();
          h.onpointermove = (ev) => {
            if (side === 'l') {
              const w = Math.round(ev.clientX - r.left);
              const pal = w < 90 ? 0 : Math.max(170, Math.min(460, w));
              set(pal, null); this.uiPref('palHidden', pal === 0); if (pal) this.uiPref('palW', pal);
            } else {
              const w = Math.max(240, Math.min(620, Math.round(r.right - ev.clientX)));
              set(null, w); this.uiPref('propW', w);
            }
          };
          h.onpointerup = () => { h.onpointermove = null; h.classList.remove('drag'); };
        };
        if (side === 'l') h.ondblclick = () => {
          const off = !M.classList.contains('pal-off');
          set(off ? 0 : this.uiPref('palW') || 250, null);
          this.uiPref('palHidden', off);
        };
      }
    },
    init() {
      this.project = V.migrate(V.newDoc());
      this.sheetId = this.project.sheets[0].id;
      this.stacks = {};
      this.ed = new V.Editor($('#cv'), this);
      this.ed.columns = true; // régua de colunas, grupos e referências cruzadas (só no esquema elétrico)
      this.fbd = new V.Editor($('#cvFbd'), this);
      this.setupSheets();
      this.setupFbd();
      this.buildToolbar();
      this.buildMenus();
      this.buildPalette();
      this.buildPalette(true);
      this.setupPanels();
      this.bindKeys();
      $('#fileInput').addEventListener('change', (e) => this.readFile(e.target.files[0]));
      const saved = localStorage.getItem('voltix.autosave');
      let ok = false;
      if (saved) { try { const o = JSON.parse(saved); this.loadProject(o.doc); this.fileName = o.name || null; ok = true; } catch (e) { console.warn(e); } }
      if (!ok) this.loadExample(0);
      this.onSelection(); this.onMode(); this.onStatus(); this.updateTitle();
      window.addEventListener('beforeunload', () => this.autosave());
    },

    // ============ projeto: folhas do esquema + programas de CLP ============
    allComps() { return this.project.sheets.flatMap((s) => s.comps); },
    curSheet() { return this.project.sheets.find((s) => s.id === this.sheetId) || this.project.sheets[0]; },
    newSheet(name) {
      const pg = (this.project && this.project.sheets[0] && this.project.sheets[0].page) || V.newDoc().page;
      return { id: V.uid('sh'), name, comps: [], wires: [], shapes: [], page: { format: 'A3L', title: '', project: pg.project || '', author: pg.author || '', date: pg.date || '', sheet: name } };
    },
    setupSheets() {
      const A = this, ed = this.ed;
      Object.defineProperty(ed, 'doc', {
        get() { return A.curSheet(); },
        set(v) {
          const arr = A.project.sheets, i = arr.findIndex((s) => s.id === A.sheetId);
          if (i >= 0) { v.id = A.sheetId; v.name = arr[i].name; arr[i] = v; }
        },
      });
      ed.simSource = () => this.project;
      ed.allCompsFn = () => this.allComps();
      this.fbd.allCompsFn = () => this.fbd.doc.comps;
      ed.topo = V.buildTopo(ed.doc);
      V.bomRows = () => this.bomRows();
    },
    // abre um projeto (formato novo com folhas ou formato antigo de folha única)
    loadProject(raw) {
      this.ed.stopSim();
      const p = V.migrate(raw);
      for (const s of p.sheets) s.comps = s.comps.filter((c) => V.defs[c.type]);
      for (const pl of p.plcs) pl.comps = pl.comps.filter((c) => V.defs[c.type]);
      this.project = p;
      const over = V.fitProject ? V.fitProject(p) : [];
      this.sheetId = (p.sheets.find((s) => !s.cover) || p.sheets[0]).id;
      this.plcName = null;
      this.view = 'el';
      this.stacks = {};
      for (const e of [this.ed, this.fbd]) { e.sel.clear(); e.undoStack = []; e.redoStack = []; e.cancelWire(); e.setTool('select'); e._fitted = {}; }
      this.ed.topo = V.buildTopo(this.ed.doc);
      this.showView('el', this.sheetId, true);
      this.onDocChanged(true);
      if (over.length) setTimeout(() => this.toast(`O carimbo do padrão é mais alto: em ${over.join(', ')} o desenho passa por cima dele. Suba o desenho ou divida a folha.`), 2200);
    },
    newPlc(name, cpu) {
      const pg = this.project.sheets[0].page;
      return {
        name, cpu: cpu || name, comps: [], wires: [], shapes: [], tags: {},
        page: { format: 'A4L', title: `Programa do ${cpu || name} — diagrama lógico`, project: pg.project || '', author: pg.author || '', date: pg.date || '', sheet: '' },
      };
    },
    curPlc() { return this.project.plcs.find((p) => p.name === this.plcName); },
    setupFbd() {
      const A = this, fb = this.fbd;
      const empty = { name: '—', comps: [], wires: [], shapes: [], tags: {}, page: { format: 'A4L' } };
      Object.defineProperty(fb, 'doc', {
        get() { return A.curPlc() || empty; },
        set(v) {
          const arr = A.project.plcs, i = arr.findIndex((p) => p.name === A.plcName);
          if (i >= 0) arr[i] = v;
        },
      });
      fb.sim = {
        get S() { const S = A.ed.sim.S; return S && S.plc ? S.plc[A.plcName] || null : null; },
        press() { return false; },
        release() {},
      };
      fb.wireStyle = (w, st) => (st.wireOn && st.wireOn(w) ? ['#16a34a', 2.6] : ['#94a3b8', 1.5]);
      // clique na ponta de uma entrada (junto à borda do bloco) liga/desliga a negação ○
      fb.hookDown = (p) => {
        for (const b of fb.doc.comps) {
          const d = V.defs[b.type];
          if (!d || !d.fbd || !d.fields.some((f) => f.type === 'neg')) continue;
          for (const t of V.termsOf(b)) {
            if (t.i >= V.fbdNIn(b)) continue;
            if (p.wx >= t.x + 5 && p.wx <= t.x + 12 && Math.abs(p.wy - t.y) <= 4) {
              fb.edit(() => { const n = (b.props.neg = b.props.neg || []); n[t.i] = !n[t.i]; });
              fb.sel = new Set([b.id]);
              this.onSelection();
              return true;
            }
          }
        }
        return false;
      };
      fb.topo = V.buildTopo(fb.doc);
      V.fbdTagDesc = (tag) => this.cpuTags(V.plcCpuOf(fb.doc))[tag];
    },
    // descrições dos sinais de um CLP (reunidas de todas as folhas de programa dele)
    cpuTags(cpu) { return Object.assign({}, ...this.project.plcs.filter((p) => V.plcCpuOf(p) === cpu).map((p) => p.tags || {})); },
    // cria programas para os CLPs que aparecem nos cartões do esquema
    ensurePlcs() {
      const names = [...new Set(this.allComps().filter((c) => V.defs[c.type].plcCard && c.props.name).map((c) => c.props.name))];
      for (const n of names) if (!this.project.plcs.some((p) => V.plcCpuOf(p) === n)) this.project.plcs.push(this.newPlc(n));
    },
    refreshXref() { V.xref = V.buildXref(this.project); },
    renderTabs() {
      this.refreshXref();
      const bar = $('#tabs');
      const { sheets, plcs } = this.project;
      if (this.view === 'fbd' && !plcs.some((p) => p.name === this.plcName)) this.view = 'el';
      bar.innerHTML = '';
      // o 1º clique troca de aba e redesenha os botões, então o duplo clique é detectado pelo intervalo entre cliques
      this._tabItems = {};
      bar.ondblclick = null;
      const mk = (label, active, fn, title, cls, item) => {
        const b = document.createElement('button');
        b.className = 'tab' + (active ? ' active' : '') + (cls ? ' ' + cls : '');
        b.innerHTML = label;
        b.title = title || '';
        b.onclick = fn;
        if (item) {
          b.oncontextmenu = (e) => { e.preventDefault(); this.tabMenu(item, b, e.clientX, e.clientY); };
          b.dataset.tab = item.kind + ':' + (item.kind === 'sheet' ? item.obj.id : item.obj.name);
          this._tabItems[b.dataset.tab] = item;
          const key = b.dataset.tab;
          b.onclick = () => {
            const now = Date.now(), last = this._lastTabClick;
            this._lastTabClick = { key, t: now };
            if (last && last.key === key && now - last.t < 450) {
              this._lastTabClick = null;
              const nb = bar.querySelector(`.tab[data-tab="${CSS.escape(key)}"]`);
              if (nb) this.tabRename(item, nb);
              return;
            }
            fn();
          };
        }
        bar.appendChild(b);
      };
      for (const s of sheets) mk(`<span class="tn">${esc(s.name)}</span>`, this.view === 'el' && this.sheetId === s.id, () => this.showView('el', s.id), (s.page.title ? s.page.title + ' · ' : '') + 'botão direito: renomear / excluir', '', { kind: 'sheet', obj: s });
      mk('+ Folha', false, () => this.addSheet(), 'Nova folha do esquema elétrico', 'add');
      for (const p of plcs) {
        const scr = p.kind === 'hmi';
        mk(`<span class="ti ${scr ? 'scrn' : 'plc'}">${scr ? '<svg width="13" height="11" viewBox="0 0 13 11" aria-hidden="true" style="vertical-align:-1px"><rect x=".75" y=".75" width="11.5" height="7.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 10.2h5" stroke="currentColor" stroke-width="1.5"/></svg>' : '▦'}</span> <span class="tn">${esc(p.name)}</span>`, this.view === 'fbd' && this.plcName === p.name, () => this.showView('fbd', p.name),
          scr ? `Tela da IHM do ${V.plcCpuOf(p)} (painel 7″) · botão direito: renomear / excluir` : `Programa do ${V.plcCpuOf(p)} em diagrama de blocos · botão direito: renomear / excluir`, '', { kind: 'plc', obj: p });
      }
      mk('+ CLP', false, () => this.addPlc(), 'Nova folha de programa de CLP', 'add');
      if (this.addScreen) mk('+ Tela', false, () => this.addScreen(), 'Nova tela da IHM do CLP (painel de operação 7″)', 'add');
    },
    // ---- menu de contexto das abas (folhas e programas), sem precisar abrir a folha ----
    tabMenu(item, btn, x, y) {
      const sim = this.ed.mode === 'sim', isSheet = item.kind === 'sheet';
      this.closeMenus();
      this.openMenu = -1;
      this.renderItems([
        ['Abrir', '', () => (isSheet ? this.showView('el', item.obj.id) : this.showView('fbd', item.obj.name))],
        ['Renomear…', 'duplo clique', () => this.tabRename(item, btn)],
        ['Duplicar', '', () => this.duplicateTab(item), () => !sim],
        '-',
        ['Mover para a esquerda', '', () => this.moveTab(item, -1), () => this.tabList(item).indexOf(item.obj) > 0],
        ['Mover para a direita', '', () => this.moveTab(item, 1), () => this.tabList(item).indexOf(item.obj) < this.tabList(item).length - 1],
        '-',
        ['Excluir', '', () => this.deleteTab(item), () => !sim && (!isSheet || this.project.sheets.length > 1)],
      ], x, y);
    },
    markModified() { this.modified = true; this.refreshXref(); this.updateTitle(); this.autosave(); },
    tabList(item) { return item.kind === 'sheet' ? this.project.sheets : this.project.plcs; },
    // edição do nome direto na aba
    tabRename(item, btn) {
      const span = btn.querySelector('.tn');
      if (!span || btn.querySelector('input')) return;
      const old = item.obj.name;
      const inp = document.createElement('input');
      inp.className = 'tab-edit'; inp.value = old; inp.spellcheck = false;
      inp.style.width = Math.max(60, old.length * 8 + 16) + 'px';
      span.replaceWith(inp);
      inp.focus(); inp.select();
      let done = false;
      const finish = (ok) => {
        if (done) return; done = true;
        const nv = inp.value.trim();
        if (ok && nv && nv !== old) this.renameTab(item, nv); else this.renderTabs();
      };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); };
      inp.onblur = () => finish(true);
      inp.onclick = (e) => e.stopPropagation();
      inp.ondblclick = (e) => e.stopPropagation();
    },
    renameTab(item, nv) {
      if (item.kind === 'sheet') {
        const s = item.obj;
        if (this.project.sheets.some((x) => x !== s && x.name === nv)) { alert('Já existe uma folha com esse nome.'); this.renderTabs(); return; }
        s.name = nv; s.page.sheet = nv;
        this.markModified();
      } else {
        const p = item.obj, old = p.name;
        if (this.project.plcs.some((x) => x !== p && x.name === nv)) { alert('Já existe uma folha de programa com esse nome.'); this.renderTabs(); return; }
        p.cpu = V.plcCpuOf(p);
        p.name = nv;
        if (this.plcName === old) this.plcName = nv;
        if (this.stacks['p:' + old]) { this.stacks['p:' + nv] = this.stacks['p:' + old]; delete this.stacks['p:' + old]; }
        if (this.ed.sim && this.ed.sim.S && this.ed.sim.S.plc && this.ed.sim.S.plc[old]) this.ed.sim.S.plc[nv] = this.ed.sim.S.plc[old];
        this.markModified();
      }
      this.renderTabs();
      this.onSelection();
    },
    deleteTab(item) {
      if (item.kind === 'sheet') {
        const s = item.obj;
        if (this.project.sheets.length < 2) return;
        if (!confirm(`Excluir a folha ${s.name} e todo o seu conteúdo?`)) return;
        const wasCur = this.view === 'el' && this.sheetId === s.id;
        this.project.sheets = this.project.sheets.filter((x) => x !== s);
        delete this.stacks['s:' + s.id];
        if (wasCur) this.showView('el', this.project.sheets[0].id, true);
        this.markModified();
        this.renderTabs();
      } else {
        const p = item.obj;
        if (!confirm(`Excluir a folha de programa "${p.name}"? Os cartões do esquema não são apagados.`)) return;
        const wasCur = this.view === 'fbd' && this.plcName === p.name;
        this.project.plcs = this.project.plcs.filter((x) => x !== p);
        delete this.stacks['p:' + p.name];
        if (wasCur) this.showView('el'); else this.renderTabs();
        this.markModified();
      }
    },
    duplicateTab(item) {
      if (item.obj.cover) { this.toast('O projeto já tem capa.'); return; }
      const list = this.tabList(item), src = item.obj, cp = V.clone(src);
      let i = 2, name;
      do name = `${src.name} (${i++})`; while (list.some((x) => x.name === name));
      cp.name = name;
      if (item.kind === 'sheet') { cp.id = V.uid('sh'); cp.page.sheet = name; }
      list.splice(list.indexOf(src) + 1, 0, cp);
      if (item.kind === 'sheet') this.showView('el', cp.id); else this.showView('fbd', cp.name);
      this.markModified();
      this.toast(`"${name}" criada.` + (item.kind === 'sheet' ? ' Componentes com o mesmo nome trabalham juntos: renomeie-os se forem outros equipamentos.' : ''));
    },
    moveTab(item, d) {
      const list = this.tabList(item), i = list.indexOf(item.obj), j = i + d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      this.markModified();
      this.renderTabs();
    },
    addCover(go = true) {
      if (V.coverOf(this.project)) { if (go) this.showView('el', V.coverOf(this.project).id); return false; }
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação para criar a capa (F8).'); return false; }
      const first = this.project.sheets[0].name, st = (this.project.stamp = V.stampOf(this.project)), cur = this.sheetId, pn = this.project.plcs.findIndex((p) => p.name === this.plcName);
      if (!(st.revs || []).length) st.revs = V.revRows(st);
      V.addCover(this.project);
      if (pn >= 0) this.plcName = this.project.plcs[pn].name;
      this.stacks = {}; this.cur.undoStack = []; this.cur.redoStack = []; // as folhas foram renumeradas: o desfazer antigo não vale mais
      this.sheetId = go ? this.project.sheets[0].id : cur;
      this.markModified();
      if (go) this.showView('el', this.sheetId, true); else this.renderTabs();
      this.toast(this.project.sheets[1].name === first ? 'Capa criada.' : 'Capa criada como FL.01; as outras folhas foram renumeradas.');
      return true;
    },
    addSheet() {
      const sheets = this.project.sheets;
      let i = sheets.length + 1, name;
      do name = 'FL.' + String(i++).padStart(2, '0'); while (sheets.some((s) => s.name === name));
      const s = this.newSheet(name);
      sheets.push(s);
      this.showView('el', s.id);
      this.autosave();
    },
    addPlc() {
      const plcs = this.project.plcs;
      const cpu = this.view === 'fbd' && this.curPlc() ? V.plcCpuOf(this.curPlc()) : 'CLP1';
      let i = 1;
      while (plcs.some((p) => p.name === `${cpu} · ${i}`) || (i === 1 && plcs.some((p) => p.name === cpu))) i++;
      const name = plcs.some((p) => p.name === cpu) ? `${cpu} · ${i}` : cpu;
      plcs.push(this.newPlc(name, cpu));
      this.showView('fbd', name);
      this.autosave();
      this.toast(`Folha de programa "${name}" criada para o ${cpu}.`);
    },
    // troca de aba; guarda o histórico (desfazer) de cada folha
    showView(v, key, fresh) {
      const fb = this.fbd, ed = this.ed;
      this.cur.cancelWire();
      const curKey = this.view === 'fbd' ? 'p:' + this.plcName : 's:' + this.sheetId;
      if (!fresh) this.stacks[curKey] = { u: this.cur.undoStack, r: this.cur.redoStack };
      const target = v === 'fbd' ? fb : ed;
      if (v === 'fbd') this.plcName = key; else if (key) this.sheetId = key;
      const newKey = v === 'fbd' ? 'p:' + this.plcName : 's:' + this.sheetId;
      if (newKey !== curKey || fresh) {
        const st = this.stacks[newKey] || { u: [], r: [] };
        target.undoStack = st.u; target.redoStack = st.r;
        target.sel.clear(); target.placing = null; target.tool = 'select';
      }
      target.topo = V.buildTopo(target.doc);
      this.view = v;
      $('#cv').style.display = v === 'el' ? '' : 'none';
      $('#cvFbd').style.display = v === 'fbd' ? '' : 'none';
      $('#palList').hidden = v !== 'el';
      $('#palFbd').hidden = v !== 'fbd';
      fb.mode = ed.mode; fb.paused = ed.paused;
      requestAnimationFrame(() => {
        target.resize();
        target._fitted = target._fitted || {};
        if (!target._fitted[newKey]) { target.fitAll(); target._fitted[newKey] = 1; }
      });
      this.renderTabs();
      this.onSelection();
      this.onStatus();
    },
    // Encontra componentes sobrepostos e fios que atravessam o corpo de um componente (sem estar ligados a ele)
    findOverlaps(doc) {
      const shrink = (b, m) => [b[0] + m, b[1] + m, b[2] - m, b[3] - m];
      const comps = doc.comps.filter((c) => V.defs[c.type]);
      const boxes = comps.map((c) => shrink(V.boxOf(c), 3));
      const hit = new Set(), pairs = [];
      for (let i = 0; i < comps.length; i++) for (let j = i + 1; j < comps.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (V.defs[comps[i].type].netLabel && V.defs[comps[j].type].netLabel) continue; // rótulos empilhados (ex.: IA / IN)
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { hit.add(comps[i].id); hit.add(comps[j].id); pairs.push([comps[i], comps[j]]); }
      }
      for (const w of doc.wires) {
        for (let k = 0; k < w.pts.length - 1; k++) {
          const [p, q] = [w.pts[k], w.pts[k + 1]];
          comps.forEach((c, i) => {
            if (c.type === 'text') return;
            const b = shrink(boxes[i], 3);
            const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
            if (x1 < b[0] || x0 > b[2] || y1 < b[1] || y0 > b[3]) return;
            const terms = V.termsOf(c);
            // ligado a um terminal deste componente e entrando pela borda: é a ligação normal
            if (terms.some((t) => V.onSeg(t.x, t.y, p, q))) return;
            hit.add(c.id); hit.add(w.id); pairs.push([c, w]);
          });
        }
      }
      // componente atravessando o limite de um grupo de colunas (tabulação)
      const G = V.colGrid(doc), edges = new Set();
      if (G) for (const g of doc.groups || []) { edges.add(V.colX(G, g.c0)); edges.add(V.colX(G, g.c1 + 1)); }
      let nb = 0;
      if (edges.size) for (const c of comps) {
        const d = V.defs[c.type];
        if (['text', 'bom', 'earth'].includes(c.type) || d.netLabel || (d.plcCard && d.channels > 1) || d.type === 'plc_cpu') continue;
        const b = shrink(V.boxOf(c), 4);
        if ([...edges].some((x) => x > b[0] && x < b[2])) { hit.add(c.id); nb++; }
      }
      return { hit, n: pairs.length + nb, nb };
    },
    checkOverlaps() {
      const ed = this.cur, r = this.findOverlaps(ed.doc);
      // TC com secundário aberto: terminal S sem ligação (perigoso na prática — sobretensão no secundário)
      const topo = V.buildTopo(ed.doc), openCT = [];
      for (const c of ed.doc.comps) {
        if (c.type !== 'tc' && c.type !== 'tc_tor') continue;
        const ts = V.termsOf(c), first = c.type === 'tc' ? 2 : ts.length - 2;
        if (ts.slice(first).some((t) => !topo.connected.has(V.key(t.x, t.y)))) { openCT.push(c.props.name || 'TC'); r.hit.add(c.id); }
      }
      ed.sel = r.hit;
      this.onSelection();
      const ct = openCT.length ? ` ${openCT.length} TC com secundário aberto (${openCT.slice(0, 4).join(', ')}${openCT.length > 4 ? '…' : ''}): ligue ou curte os bornes S.` : '';
      const nc = r.n - (r.nb || 0) - (r.nt || 0);
      const parts = [nc && `${nc} sobreposição(ões) de componentes`, r.nt && `${r.nt} texto(s) encavalado(s)`, r.nb && `${r.nb} componente(s) cruzando o limite de um grupo de colunas`].filter(Boolean);
      this.toast((r.n ? `${parts.join(', ')} — itens selecionados.` : 'Nenhuma sobreposição nesta folha.') + ct);
    },
    // Folha de simbologia gerada a partir dos símbolos usados no projeto (substitui a anterior, se houver)
    generateLegend() {
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação para gerar a simbologia (F8)'); return; }
      const order = V.cats.flatMap((c) => c.types);
      const used = new Set();
      for (const s of this.project.sheets) if (!s.legend && !s.cover) for (const c of s.comps) if (!['text', 'bom', 'interlock'].includes(c.type)) used.add(c.type);
      const types = [...used].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      if (!types.length) { this.toast('Nenhum símbolo no projeto ainda.'); return; }
      this.project.sheets = this.project.sheets.filter((s) => !s.legend);
      const pages = [];
      let sh = null, col = 0, y = 0, rowH = 0;
      const X0 = [100, 840], TOP = 90, BOTTOM = 960;
      const newPage = () => {
        sh = this.newSheet(pages.length ? `Simbologia ${pages.length + 1}` : 'Simbologia');
        sh.legend = true;
        sh.page.cols = 0;
        sh.page.title = 'Simbologia (gerada automaticamente)';
        sh.comps.push({ id: V.uid('c'), type: 'text', x: 100, y: 50, rot: 0, mirror: false, props: { name: '', text: 'SIMBOLOGIA', size: 13 } });
        pages.push(sh); col = 0; y = TOP; rowH = 0;
      };
      newPage();
      for (const t of types) {
        const d = V.defs[t];
        const c = { id: V.uid('c'), type: t, x: 0, y: 0, rot: 0, mirror: false, props: Object.assign(V.clone(d.props), { name: '' }) };
        const b = V.boxOf(c), w = b[2] - b[0], h = b[3] - b[1];
        if (y + h > BOTTOM) { if (col === 0) { col = 1; y = TOP; } else newPage(); }
        const left = X0[col];
        c.x = V.snap(left + 20 - b[0]); c.y = V.snap(y - b[1]);
        sh.comps.push(c);
        sh.comps.push({ id: V.uid('c'), type: 'text', x: left + Math.max(200, V.snap(w + 60)), y: V.snap(y + h / 2) + 4, rot: 0, mirror: false, props: { name: '', text: d.name, size: 10 } });
        rowH = Math.max(h, 30);
        y += V.snap(rowH + 30);
      }
      this.project.sheets.push(...pages);
      this.showView('el', pages[0].id);
      this.ed.changed();
      this.toast(`Simbologia gerada com ${types.length} símbolos.`);
    },
    // lista de componentes (folha FL.07): agrupa por descrição técnica, um item por nome
    // descrição = equipamento + especificação (nunca a finalidade); sinaleiros separados por cor
    bomRows() {
      const skip = (d) => !d || d.fbd || d.isSource || d.netLabel || ['text', 'devbox', 'earth', 'bom', 'interlock'].includes(d.type) || ['coil', 'timer', 'thermal'].includes(d.link) || d.plcCard === 'DI1' || d.plcCard === 'DO1';
      const items = new Map();
      for (const s of this.project.sheets) {
        if (s.legend) continue;
        for (const c of s.comps) {
          const d = V.defs[c.type];
          if (skip(d) || !c.props.name) continue;
          const key = (d.plcCard ? 'CLP:' : '') + c.props.name;
          if (!items.has(key)) items.set(key, { name: c.props.name, list: [] });
          items.get(key).list.push(c);
        }
      }
      const all = this.allComps(), groups = new Map();
      const RANK = (d) => (d.plcCard ? 8 : d.cat === 'prot' ? 0 : d.coil && d.monitor3 ? 2 : d.coil && d.timer ? 3 : d.coil ? 4 : d.cat === 'sel' || d.cat === 'btn' ? 5 : d.cat === 'sens' ? 6 : d.cat === 'sig' ? 7 : 9);
      for (const it of items.values()) {
        const same = all.filter((c) => c.props.name === it.name && !skip(V.defs[c.type])), km = all.find((c) => c.props.name === it.name && /^km\d/.test(c.type));
        const own = it.list.find((c) => (c.props.desc || '').trim()), m = km || it.list.find((c) => V.isMasterDef && V.isMasterDef(V.defs[c.type])) || it.list[0];
        let desc = own ? own.props.desc.trim() : V.descOf ? V.descOf(m, km ? [km, ...same] : same) : V.defs[m.type].name;
        const lamp = it.list.find((c) => /^lamp/.test(c.type));
        if (lamp) { const cor = V.lampColor(lamp); if (cor && !desc.toLowerCase().includes(cor.slice(0, -1))) desc += ', ' + cor; }
        if (!groups.has(desc)) groups.set(desc, { tags: new Set(), rank: km ? 1 : RANK(V.defs[m.type]) });
        groups.get(desc).tags.add(it.name);
      }
      // três ou mais números seguidos viram "KC1 a KC3"
      const join = (set) => {
        const t = [...set].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true })), out = [];
        const sp = (x) => /^(.*?)(\d+)$/.exec(x) || [x, x, NaN];
        for (let i = 0; i < t.length;) {
          let j = i;
          while (j + 1 < t.length && sp(t[j + 1])[1] === sp(t[j])[1] && +sp(t[j + 1])[2] === +sp(t[j])[2] + 1) j++;
          if (j - i >= 2) out.push(`${t[i]} a ${t[j]}`); else out.push(...t.slice(i, j + 1));
          i = j + 1;
        }
        return out.join(', ');
      };
      return [...groups].map(([desc, g]) => ({ desc, tags: join(g.tags), qty: g.tags.size, rank: g.rank }))
        .sort((a, b) => a.rank - b.rank || a.tags.localeCompare(b.tags, 'pt', { numeric: true }));
    },

    // ============ barra de ferramentas ============
    buildToolbar() {
      const groups = [
        [['new', 'Novo (Ctrl+N)', () => this.newDoc()], ['open', 'Abrir (Ctrl+O)', () => this.open()], ['save', 'Salvar (Ctrl+S)', () => this.save()]],
        [['undo', 'Desfazer (Ctrl+Z)', () => this.cur.undo(), 'undo'], ['redo', 'Refazer (Ctrl+Y)', () => this.cur.redo(), 'redo']],
        [['select', 'Selecionar (Esc)', () => this.cur.setTool('select'), 'tool:select'], ['wire', 'Fio (W)', () => this.cur.setTool('wire'), 'tool:wire'], ['wire3v', 'Fio III vertical: 3 condutores paralelos (Shift+V)', () => this.cur.setTool('wire3v'), 'tool:wire3v'], ['wire3h', 'Fio III horizontal: 3 condutores paralelos (Shift+H)', () => this.cur.setTool('wire3h'), 'tool:wire3h'], ['text', 'Texto (T)', () => this.cur.setTool('text'), 'tool:text'],
          ['line', 'Linha', () => this.cur.setTool('line'), 'tool:line'], ['rect', 'Retângulo', () => this.cur.setTool('rect'), 'tool:rect'], ['ellipse', 'Elipse', () => this.cur.setTool('ellipse'), 'tool:ellipse']],
        [['rot', 'Girar (R)', () => this.cur.rotateSel(1), 'editsel'], ['mirror', 'Espelhar (M)', () => this.cur.mirrorSel(), 'editsel'], ['del', 'Excluir (Del)', () => this.cur.deleteSel(), 'editsel']],
        [['zin', 'Zoom + (+)', () => this.cur.zoomAt(1.25, this.cur.W / 2, this.cur.H / 2)], ['zout', 'Zoom − (−)', () => this.cur.zoomAt(0.8, this.cur.W / 2, this.cur.H / 2)], ['fit', 'Ajustar tudo (F)', () => this.cur.fitAll()], ['grid', 'Grade (G)', () => { this.cur.showGrid = !this.cur.showGrid; this.refreshToolbar(); }, 'grid']],
        [['play', 'Simular (F5)', () => this.ed.startSim(), 'sim', 'Simular'], ['pause', 'Pausar (F6)', () => this.ed.pauseSim(), 'pause'], ['step', 'Passo a passo (F7)', () => this.ed.stepSim(), 'step'], ['stop', 'Parar / Editar (F8)', () => this.ed.stopSim(), 'stop', 'Editar']],
      ];
      const tb = $('#toolbar');
      tb.innerHTML = '';
      this.tbButtons = [];
      for (const g of groups) {
        const div = document.createElement('div');
        div.className = 'grp';
        for (const [ic, title, fn, role, lbl] of g) {
          const b = document.createElement('button');
          b.className = 'tb' + (ic === 'play' ? ' sim' : ic === 'stop' ? ' stop' : '');
          b.title = title;
          b.innerHTML = svg(ic) + (lbl ? `<span class="lbl">${lbl}</span>` : '');
          b.onclick = fn;
          b.dataset.role = role || '';
          div.appendChild(b);
          this.tbButtons.push(b);
        }
        tb.appendChild(div);
      }
      const cg = document.createElement('div');
      cg.className = 'grp';
      cg.innerHTML = '<input type="color" title="Cor de desenho (linhas, retângulos, elipses)" value="#1b1f24">';
      cg.querySelector('input').oninput = (e) => {
        this.drawColor = e.target.value;
        const shapes = this.cur.selected().filter((o) => this.cur.kindOf(o) === 'shape');
        if (shapes.length) this.cur.edit(() => shapes.forEach((s) => { s.color = this.drawColor; if (s.fill) s.fill = this.drawColor; }));
      };
      tb.insertBefore(cg, tb.children[3]);
    },
    refreshToolbar() {
      const ed = this.cur, sim = ed.mode === 'sim';
      for (const b of this.tbButtons) {
        const r = b.dataset.role;
        if (r.startsWith('tool:')) { b.classList.toggle('active', !sim && ed.tool === r.slice(5)); b.disabled = sim; }
        else if (r === 'undo') b.disabled = sim || !ed.undoStack.length;
        else if (r === 'redo') b.disabled = sim || !ed.redoStack.length;
        else if (r === 'editsel') b.disabled = sim || !ed.sel.size;
        else if (r === 'grid') b.classList.toggle('active', ed.showGrid);
        else if (r === 'sim') b.classList.toggle('active', sim && !ed.paused);
        else if (r === 'pause') { b.classList.toggle('active', sim && ed.paused); b.disabled = !sim; }
        else if (r === 'stop') b.disabled = !sim;
      }
      document.querySelectorAll('.pal-item').forEach((el) => el.classList.toggle('active', ed.tool === 'place' && ed.placing && ed.placing.type === el.dataset.type));
    },

    // ============ menus ============
    menuDef() {
      const ed = this.cur, sim = () => ed.mode === 'sim';
      return [
        ['Arquivo', [
          ['Novo', 'Ctrl+N', () => this.newDoc()],
          ['Abrir…', 'Ctrl+O', () => this.open()],
          ['Salvar', 'Ctrl+S', () => this.save()],
          ['Salvar como…', 'Ctrl+Shift+S', () => this.save(true)],
          '-',
          ...V.examples.map((x, i) => ['Exemplo: ' + x.name, '', () => this.loadExample(i)]),
          '-',
          ['Exportar imagem PNG…', '', () => this.exportPNG()],
          ['Exportar DXF — folha atual…', '', () => this.exportDxf(false)],
          ['Exportar DXF — todas as folhas…', '', () => this.exportDxf(true)],
          ['Exportar PDF — folha atual…', '', () => this.exportPdf(false)],
          ['Exportar PDF — todas as folhas…', '', () => this.exportPdf(true)],
          ['Imprimir folha atual…', 'Ctrl+P', () => this.print()],
          ['Imprimir todas as folhas…', '', () => this.printAll()],
          [() => (this.plotCtb() ? '✓ ' : '') + 'Imprimir em preto e branco', '', () => { try { localStorage.setItem('voltix.plotCtb', this.plotCtb() ? '0' : '1'); } catch (e) { /* sem acesso */ } }],
          ['Gerar folha de simbologia (automática)', '', () => this.generateLegend()],
          ['Configurar folha e carimbo…', '', () => this.pageDialog()],
        ]],
        ['Editar', [
          ['Desfazer', 'Ctrl+Z', () => ed.undo(), () => !sim() && ed.undoStack.length],
          ['Refazer', 'Ctrl+Y', () => ed.redo(), () => !sim() && ed.redoStack.length],
          '-',
          ['Recortar', 'Ctrl+X', () => ed.cut(), () => !sim() && ed.sel.size],
          ['Copiar', 'Ctrl+C', () => ed.copy(), () => ed.sel.size],
          ['Colar', 'Ctrl+V', () => ed.paste(), () => !sim() && ed.clip],
          ['Excluir', 'Del', () => ed.deleteSel(), () => !sim() && ed.sel.size],
          '-',
          ['Selecionar tudo', 'Ctrl+A', () => ed.selectAll(), () => !sim()],
          ['Verificar sobreposições', '', () => this.checkOverlaps(), () => !sim()],
          '-',
          ['Sugerir grupos de colunas (automático)', '', () => this.suggestGroupsCmd(false), () => !sim() && this.view === 'el'],
          ['Refazer todos os grupos da folha', '', () => { if (confirm('Substituir todos os grupos desta folha pelos sugeridos?')) this.suggestGroupsCmd(true); }, () => !sim() && this.view === 'el'],
          '-',
          ['Girar 90°', 'R', () => ed.rotateSel(1), () => !sim() && ed.sel.size],
          ['Espelhar', 'M', () => ed.mirrorSel(), () => !sim() && ed.sel.size],
        ]],
        ['Desenhar', [
          ['Selecionar', 'Esc', () => ed.setTool('select'), () => !sim()],
          ['Fio', 'W', () => ed.setTool('wire'), () => !sim()],
          ['Fio III vertical (3 condutores)', 'Shift+V', () => ed.setTool('wire3v'), () => !sim()],
          ['Fio III horizontal (3 condutores)', 'Shift+H', () => ed.setTool('wire3h'), () => !sim()],
          ['Linha de trip (tracejada: relé → disjuntores)', '', () => { ed.setTool('wire'); ed.tripDraw = true; this.onStatus(); }, () => !sim()],
          ['Texto', 'T', () => ed.setTool('text'), () => !sim()],
          ['Linha', '', () => ed.setTool('line'), () => !sim()],
          ['Retângulo', '', () => ed.setTool('rect'), () => !sim()],
          ['Elipse', '', () => ed.setTool('ellipse'), () => !sim()],
          '-',
          [() => (this.drawFill ? '✓ ' : '') + 'Preencher formas', '', () => { this.drawFill = !this.drawFill; }],
          [() => (this.stickyPlace ? '✓ ' : '') + 'Inserção contínua de componentes', '', () => { this.stickyPlace = !this.stickyPlace; }],
        ]],
        ['Modo', [
          ['Edição', 'F8', () => this.ed.stopSim()],
          ['Simulação', 'F5', () => this.ed.startSim()],
          ['Pausa', 'F6', () => this.ed.pauseSim(), () => sim()],
          ['Passo a passo (0,1 s)', 'F7', () => this.ed.stepSim()],
        ]],
        ['Ver', [
          ['Zoom +', '+', () => ed.zoomAt(1.25, ed.W / 2, ed.H / 2)],
          ['Zoom −', '−', () => ed.zoomAt(0.8, ed.W / 2, ed.H / 2)],
          ['Zoom 100%', '1', () => { ed.zoomAt(1 / ed.view.z, ed.W / 2, ed.H / 2); }],
          ['Ajustar tudo', 'F', () => ed.fitAll()],
          '-',
          [() => (ed.showGrid ? '✓ ' : '') + 'Grade', 'G', () => { ed.showGrid = !ed.showGrid; this.refreshToolbar(); }],
          [() => (this.ed.showColGuides !== false ? '✓ ' : '') + 'Guias das colunas', '', () => { this.ed.showColGuides = this.ed.showColGuides === false; }],
          [() => (V.xrefAll ? '✓ ' : '') + 'Referências cruzadas em todos os componentes', '', () => { V.xrefAll = !V.xrefAll; try { localStorage.setItem('voltix.xrefAll', V.xrefAll ? '1' : '0'); } catch (e) {} }],
        ]],
        ['Ajuda', [
          ['Como usar e atalhos', 'F1', () => this.helpDialog()],
          ['Sobre o Voltix', '', () => this.aboutDialog()],
        ]],
      ];
    },
    buildMenus() {
      const bar = $('#menubar');
      bar.innerHTML = '';
      const defs = this.menuDef();
      defs.forEach(([title], i) => {
        const b = document.createElement('button');
        b.textContent = title;
        b.onmousedown = (e) => { e.stopPropagation(); this.openMenu === i ? this.closeMenus() : this.showMenu(i, b); };
        b.onmouseenter = () => { if (this.openMenu !== undefined && this.openMenu !== i) this.showMenu(i, b); };
        bar.appendChild(b);
      });
      document.addEventListener('mousedown', (e) => { if (!e.target.closest('.dropdown')) this.closeMenus(); });
      // com um menu aberto, as setas navegam nele (fase de captura: antes dos atalhos do editor)
      window.addEventListener('keydown', (e) => {
        if (this.openMenu === undefined || !$('#menuLayer').children.length) return;
        if (this.menuKey(e)) { e.preventDefault(); e.stopPropagation(); }
      }, true);
    },
    // Itens: '-' | [rótulo, atalho, ação, habilitado?, { why, hint }] | [rótulo, [subitens]]
    // why = motivo mostrado no lugar do atalho quando o item está desabilitado; hint = dica ao passar o mouse
    renderItems(items, x, y, level = 0) {
      const layer = $('#menuLayer');
      layer.querySelectorAll('.dropdown').forEach((d) => { if (+d.dataset.level >= level) d.remove(); });
      const dd = document.createElement('div');
      dd.className = 'dropdown';
      dd.dataset.level = level;
      dd.setAttribute('role', 'menu');
      // coluna à esquerda: marca de opção ligada (✓) ou ícone da ferramenta
      const gut = items.some((it) => Array.isArray(it) && it[4] && (it[4].check || it[4].icon));
      const gutter = (opt) => {
        if (!gut) return '';
        const on = opt.check ? !!opt.check() : false;
        return `<span class="ic">${opt.check ? (on ? '✓' : '') : opt.icon ? V.uiIcon(opt.icon) : ''}</span>`;
      };
      for (const it of items) {
        if (it === '-') { dd.insertAdjacentHTML('beforeend', '<div class="sep" role="separator"></div>'); continue; }
        const [label, key, fn, en, opt = {}] = it;
        const b = document.createElement('button');
        b.className = 'mi';
        b.setAttribute('role', 'menuitem');
        const text = typeof label === 'function' ? label() : label;
        if (Array.isArray(key)) {
          // submenu
          b.classList.add('sub');
          b.setAttribute('aria-haspopup', 'true');
          b.innerHTML = `${gutter(opt)}<span>${esc(text)}</span><span class="k arrow">›</span>`;
          const visible = key.filter((x) => x !== '-');
          b.disabled = !visible.length;
          const open = (focus) => {
            dd.querySelectorAll('.mi.sub.open').forEach((o) => o.classList.remove('open'));
            b.classList.add('open');
            const r = b.getBoundingClientRect();
            const child = this.renderItems(key, r.right + 2, r.top - 6, level + 1);
            child._parentBtn = b;
            if (focus) { const f = child.querySelector('.mi:not(:disabled)'); if (f) f.focus(); }
          };
          b._openSub = open;
          b.onmouseenter = () => { clearTimeout(this._subT); this._subT = setTimeout(() => open(false), 120); };
          b.onclick = (e) => { e.stopPropagation(); open(true); };
        } else {
          const off = en ? !en() : false;
          const why = off && opt.why ? (typeof opt.why === 'function' ? opt.why() : opt.why) : '';
          b.innerHTML = `${gutter(opt)}<span>${esc(text)}</span><span class="k${why ? ' why' : ''}">${esc(why || key)}</span>`;
          b.disabled = off;
          if (opt.check) { b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', String(!!opt.check())); }
          if (opt.hint) b.title = opt.hint;
          b.onmouseenter = () => {
            clearTimeout(this._subT);
            this._subT = setTimeout(() => { layer.querySelectorAll('.dropdown').forEach((d) => { if (+d.dataset.level > level) d.remove(); }); dd.querySelectorAll('.mi.sub.open').forEach((o) => o.classList.remove('open')); }, 120);
          };
          b.onclick = () => { this.closeMenus(); fn(); };
        }
        dd.appendChild(b);
      }
      dd.style.left = x + 'px';
      dd.style.top = y + 'px';
      layer.appendChild(dd);
      const r = dd.getBoundingClientRect();
      if (r.right > innerWidth && !level) dd.style.left = innerWidth - r.width - 6 + 'px';
      if (level && r.right > innerWidth) { const pr = layer.querySelector(`.dropdown[data-level="${level - 1}"]`); if (pr) dd.style.left = pr.getBoundingClientRect().left - r.width - 2 + 'px'; }
      if (r.bottom > innerHeight) dd.style.top = Math.max(6, innerHeight - r.height - 6) + 'px';
      return dd;
    },
    // teclado no menu aberto: ↑ ↓ percorrem, → abre submenu, ← volta, Enter executa, Esc fecha
    menuKey(e) {
      const layer = $('#menuLayer'), dds = [...layer.querySelectorAll('.dropdown')];
      if (!dds.length) return false;
      let dd = document.activeElement && document.activeElement.closest && document.activeElement.closest('#menuLayer .dropdown');
      if (!dd) dd = dds[dds.length - 1];
      const items = [...dd.querySelectorAll('.mi:not(:disabled)')], i = items.indexOf(document.activeElement);
      const k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        const n = items.length, d = k === 'ArrowDown' ? 1 : -1;
        if (n) items[i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n].focus();
        return true;
      }
      if (k === 'ArrowRight') { const b = document.activeElement; if (b && b._openSub) b._openSub(true); return true; }
      if (k === 'ArrowLeft') {
        const lv = +dd.dataset.level;
        if (lv > 0) { const pb = dd._parentBtn; dd.remove(); if (pb) { pb.classList.remove('open'); pb.focus(); } }
        return true;
      }
      if (k === 'Escape') { this.closeMenus(); return true; }
      return false;
    },
    showMenu(i, btn) {
      this.closeMenus();
      this.openMenu = i;
      btn.classList.add('open');
      const r = btn.getBoundingClientRect();
      const dd = this.renderItems(this.menuDef()[i][1], r.left, r.bottom + 2);
      if (this._menuByKey) { const f = dd.querySelector('.mi:not(:disabled)'); if (f) f.focus(); }
    },
    closeMenus() {
      this.openMenu = undefined;
      $('#menuLayer').innerHTML = '';
      document.querySelectorAll('#menubar > button').forEach((b) => b.classList.remove('open'));
    },
    contextMenu(x, y, onObj) {
      const ed = this.cur;
      this.closeMenus();
      this.openMenu = -1;
      this.renderItems([
        ['Propriedades', '', () => this.onSelection(true), () => ed.sel.size === 1],
        '-',
        ['Recortar', 'Ctrl+X', () => ed.cut(), () => ed.sel.size],
        ['Copiar', 'Ctrl+C', () => ed.copy(), () => ed.sel.size],
        ['Colar', 'Ctrl+V', () => ed.paste(), () => ed.clip],
        '-',
        ['Girar 90°', 'R', () => ed.rotateSel(1), () => ed.sel.size],
        ['Espelhar', 'M', () => ed.mirrorSel(), () => ed.sel.size],
        ['Excluir', 'Del', () => ed.deleteSel(), () => ed.sel.size],
      ], x, y);
    },

    // ============ paleta ============
    thumb(type, preset) {
      const cv = document.createElement('canvas');
      const dpr = window.devicePixelRatio || 1, W = 64, H = 52;
      cv.width = W * dpr; cv.height = H * dpr;
      const ctx = cv.getContext('2d');
      const c = { id: 't', type, x: 0, y: 0, rot: 0, mirror: false, props: Object.assign({}, V.defs[type].props, { name: '' }, preset || {}) };
      if (type === 'text') c.props.text = 'Abc';
      const b = V.boxOf(c);
      const s = Math.min((W - 6) / (b[2] - b[0]), (H - 6) / (b[3] - b[1]), 1.1);
      ctx.setTransform(s * dpr, 0, 0, s * dpr, (W / 2 - ((b[0] + b[2]) / 2) * s) * dpr, (H / 2 - ((b[1] + b[3]) / 2) * s) * dpr);
      V.drawComp(ctx, c, s * dpr, { lw: 1.4 / Math.max(s, 0.6) });
      return cv;
    },
    buildPalette(fbd) {
      const list = fbd ? $('#palFbd') : $('#palList');
      list.innerHTML = '';
      const cats = fbd
        ? [
            { name: 'Sinais', items: [['fb_in', { tag: 'DI.01' }, 'Ler entrada DI'], ['fb_out', { tag: 'DO.01' }, 'Escrever saída DO'], ['fb_in', { tag: 'M1' }, 'Ler marcador'], ['fb_out', { tag: 'M1' }, 'Escrever marcador']] },
            { name: 'Lógica', items: [['fb_and'], ['fb_or'], ['fb_xor'], ['fb_not']] },
            { name: 'Temporizadores', items: [['fb_ton'], ['fb_tof'], ['fb_tp']] },
          ]
        : V.cats.map((c) => ({ name: c.name, items: c.types.map((t) => [t]) }));
      cats.forEach((cat, i) => {
        const det = document.createElement('details');
        det.className = 'pal-cat';
        det.open = fbd || i < 4;
        det.innerHTML = `<summary>${esc(cat.name)}<span></span></summary>`;
        const grid = document.createElement('div');
        grid.className = 'pal-grid';
        for (const [t, preset, label] of cat.items) {
          const d = V.defs[t];
          const b = document.createElement('button');
          b.className = 'pal-item';
          b.dataset.type = t;
          b.dataset.search = ((label || d.name) + ' ' + cat.name).toLowerCase();
          b.title = label || d.name;
          b.appendChild(this.thumb(t, preset));
          b.insertAdjacentHTML('beforeend', `<span>${esc(label || d.name)}</span>`);
          b.onclick = () => {
            if (this.cur.mode === 'sim') { this.toast('Pare a simulação para editar (F8)'); return; }
            t === 'text' ? this.cur.setTool('text') : this.cur.setTool('place', t, preset);
            this.cur.cv.focus();
          };
          grid.appendChild(b);
        }
        det.appendChild(grid);
        list.appendChild(det);
      });
      $('#palSearch').oninput = (e) => {
        const q = e.target.value.trim().toLowerCase();
        let tot = 0;
        document.querySelectorAll('#palList .pal-cat').forEach((det) => {
          let n = 0;
          det.querySelectorAll('.pal-item').forEach((el) => { const show = !q || el.dataset.search.includes(q); el.hidden = !show; n += show; });
          det.hidden = n === 0;
          tot += n;
          if (q) det.open = true;
        });
        let em = $('#palEmpty');
        if (!em) { em = document.createElement('div'); em.id = 'palEmpty'; $('#palList').after(em); }
        em.hidden = !!tot || !q;
        em.textContent = `Nenhum componente com “${e.target.value.trim()}”. Tente outro termo, como “contator”, “disjuntor” ou “TC”.`;
      };
    },

    // ============ painel de propriedades ============
    onSelection(focus) {
      this.refreshToolbar();
      const P = $('#props'), ed = this.cur;
      if (ed.mode === 'sim') { this.renderSimPanel(); return; }
      const objs = ed.selected();
      if (!objs.length && this.view === 'fbd') { this.renderPlcInfo(); return; }
      if (!objs.length && ed.selGroup && (ed.doc.groups || []).some((g) => g.id === ed.selGroup)) { this.renderGroupPanel(focus); return; }
      if (!objs.length) { this.renderSheetInfo(); return; }
      if (objs.length > 1) {
        P.innerHTML = `<h3>${objs.length} objetos selecionados</h3><div class="sub">Arraste para mover · setas movem 1 passo da grade</div>
          <div class="row"><button class="btn" data-a="rot">Girar</button><button class="btn" data-a="mir">Espelhar</button><button class="btn danger" data-a="del">Excluir</button></div>`;
        this.bindActions(P);
        return;
      }
      const o = objs[0], kind = ed.kindOf(o);
      if (kind === 'wire') {
        P.innerHTML = `<h3>${o.trip ? 'Linha de trip' : 'Fio'}</h3><div class="sub">${o.pts.length - 1} segmento(s)</div>
          <label class="chk"><input type="checkbox" id="wTrip" ${o.trip ? 'checked' : ''}> Linha de trip (tracejada)</label>
          <div class="note">${o.trip
            ? 'Linha de trip: <b>não é condutor</b>. Liga o borne DJ do símbolo de funções do relé ao borne de comando (mecanismo) de um ou mais disjuntores; quando o relé dispara, todos os disjuntores ligados por ela abrem.'
            : 'Para ligar a outro fio, termine a ponta sobre ele: aparece um ponto de junção.'}</div>
          <div class="row"><button class="btn danger" data-a="del">Excluir</button></div>`;
        $('#wTrip').onchange = (e) => { ed.edit(() => { if (e.target.checked) o.trip = true; else delete o.trip; }); this.onSelection(); };
        this.bindActions(P);
        return;
      }
      if (kind === 'shape') {
        const nm = { line: 'Linha', rect: 'Retângulo', ellipse: 'Elipse' }[o.kind];
        P.innerHTML = `<h3>${nm}</h3><div class="sub">Elemento de desenho (não elétrico)</div>
          <label>Cor</label><input type="color" id="shCol" value="${esc(o.color || '#1b1f24')}">
          <label>Espessura</label><input type="number" id="shW" min="0.5" step="0.5" value="${o.width || 1.5}">
          ${o.kind !== 'line' ? `<label><input type="checkbox" id="shFill" ${o.fill ? 'checked' : ''}> Preenchido</label>` : ''}
          <div class="row"><button class="btn danger" data-a="del">Excluir</button></div>`;
        $('#shCol').onchange = (e) => ed.edit(() => { o.color = e.target.value; if (o.fill) o.fill = o.color; });
        $('#shW').onchange = (e) => ed.edit(() => (o.width = Math.max(0.5, +e.target.value || 1.5)));
        if ($('#shFill')) $('#shFill').onchange = (e) => ed.edit(() => (o.fill = e.target.checked ? o.color || '#1b1f24' : null));
        this.bindActions(P);
        return;
      }
      const d = V.defs[o.type];
      const catName = d.hmi ? `Objeto da tela ${this.plcName}` : d.fbd ? `Bloco do programa ${this.plcName}` : V.cats.find((c) => c.id === d.cat).name;
      let h = `<h3>${esc(d.name)}</h3><div class="sub">${esc(catName)}</div>`;
      if (!d.noName) h += `<label>Nome (identificação)</label><input type="text" id="pName" value="${esc(o.props.name)}" spellcheck="false">`;
      if (d.family) {
        h += `<label>Forma do contato</label><select id="pForm">${V.families[d.family]
          .map((f) => `<option value="${f.type}" ${f.type === o.type ? 'selected' : ''}>${esc(V.FORM_NAME[f.form])}</option>`).join('')}</select>`;
      }
      for (const f of d.fields) {
        if (f.show && !f.show(o.props)) continue;
        const v = o.props[f.key];
        if (f.relay) continue; // ajustes do relé: desenhados no bloco 'relay'
        if (f.type === 'relay') { h += this.relayPanelHtml(o, d); continue; }
        if (f.type === 'checks') {
          const cur = v || [];
          h += `<label>${esc(f.label)}</label><div class="checks">${f.options.map(([k, t]) => `<label class="chk"><input type="checkbox" data-chk="${f.key}" data-v="${esc(k)}" ${cur.includes(k) ? 'checked' : ''}> <b>${esc(k)}</b> ${esc(t)}</label>`).join('')}</div>`;
          continue;
        }
        if (f.type === 'check') { h += `<label class="chk"><input type="checkbox" data-k="${f.key}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`; continue; }
        h += `<label>${esc(f.label)}</label>`;
        if (f.type === 'select') h += `<select data-k="${f.key}">${f.options.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
        else if (f.type === 'textarea') h += `<textarea data-k="${f.key}">${esc(v)}</textarea>`;
        else if (f.type === 'coilref') {
          const names = [...new Set(this.allComps().filter((c) => V.defs[c.type].coil && c.props.name && c.props.name !== o.props.name).map((c) => c.props.name))].sort();
          h += `<select data-k="${f.key}"><option value="">— sem intertravamento —</option>${names.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
            <div class="sub">Os dois contatores não fecham ao mesmo tempo: o que fechou primeiro bloqueia o outro.</div>`;
        } else if (f.type === 'tag') h += `<input data-k="${f.key}" type="text" list="tagList" spellcheck="false" value="${esc(v)}"><datalist id="tagList">${this.plcTags().map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`;
        else if (f.type === 'neg') {
          const n = V.fbdNIn(o);
          h += `<div class="negs">${[...Array(n).keys()].map((k) => `<label class="chk"><input type="checkbox" data-neg="${k}" ${(o.props.neg || [])[k] ? 'checked' : ''}> ${n > 1 ? 'Entrada ' + (k + 1) : 'Negar a entrada'}</label>`).join('')}</div>
            <div class="sub">Dica: clique na ponta da entrada, junto ao bloco, para negar ○.</div>`;
        } else if (f.type === 'volt') {
          const u = o.props[f.key + 'U'] || f.units[0];
          h += `<div class="voltrow" style="display:flex;gap:6px"><input data-k="${f.key}" type="number" step="any" min="0" placeholder="${esc(f.placeholder || 'não definida')}" value="${esc(v === 0 ? '' : v)}" style="flex:1;min-width:0">`
            + `<select data-ku="${f.key}" style="width:auto">${f.units.map((x) => `<option ${x === u ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
        } else h += `<input data-k="${f.key}" type="${f.type}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} value="${esc(v)}">`;
      }
      if (!d.fbd && !d.noName && !d.netLabel) {
        h += `<label>Descrição técnica (lista de componentes)</label><input type="text" id="pDescTec" value="${esc(o.props.desc || '')}" placeholder="ex.: Contator 4P 400 A AC-1, bobina 24 Vcc">`;
      }
      if (o.type === 'fb_in' || o.type === 'fb_out' || o.type === 'fb_alarm') {
        const tg = V.normTag(o.props.tag);
        h += `<label>Descrição de ${esc(tg)}</label><input type="text" id="pDesc" value="${esc((ed.doc.tags || {})[tg] || '')}" placeholder="ex.: TR-A disponível">`;
        h += `<div class="note">${{ DI: 'Entrada física: vem dos cartões DI do esquema com o nome ' + esc(this.curCpu()) + '.', DO: 'Saída física: aciona o contato do cartão DO do esquema.', M: 'Marcador interno (memória): um bloco "Escrever" define o valor e os blocos "Ler" com o mesmo nome o reutilizam, sem fio.' }[V.tagKind(tg)]}</div>`;
      }
      if (d.hmiNote) h += `<div class="note">${d.hmiNote(o)}</div>`;
      h += this.linkNote(o, d);
      const rot = o.type !== 'text' && !d.noRotate;
      h += `<div class="row">${rot ? '<button class="btn" data-a="rot">Girar</button><button class="btn" data-a="mir">Espelhar</button>' : ''}<button class="btn danger" data-a="del">Excluir</button></div>`;
      h += `<div class="sub" style="margin-top:12px">Posição: ${o.x}, ${o.y}${rot ? ` · ${(o.rot || 0) * 90}°${o.mirror ? ' · espelhado' : ''}` : ''}</div>`;
      P.innerHTML = h;
      P.querySelectorAll('[data-neg]').forEach((el) => {
        el.onchange = () => ed.edit(() => { const n = (o.props.neg = o.props.neg || []); n[+el.dataset.neg] = el.checked; });
      });
      const dt = $('#pDescTec');
      if (dt) dt.onchange = () => ed.edit(() => { o.props.desc = dt.value.trim(); });
      const desc = $('#pDesc');
      if (desc) desc.onchange = () => ed.edit(() => { (ed.doc.tags = ed.doc.tags || {})[V.normTag(o.props.tag)] = desc.value.trim(); });
      const nameIn = $('#pName');
      if (nameIn) {
        nameIn.onchange = () => ed.edit(() => (o.props.name = nameIn.value.trim()));
        nameIn.onkeydown = (e) => { if (e.key === 'Enter') { nameIn.blur(); } };
        if (focus) { nameIn.focus(); nameIn.select(); }
      }
      const formSel = $('#pForm');
      if (formSel) formSel.onchange = () => { ed.edit(() => (o.type = formSel.value)); this.onSelection(); };
      P.querySelectorAll('[data-k]').forEach((el) => {
        el.onchange = () => {
          const f = d.fields.find((x) => x.key === el.dataset.k);
          ed.edit(() => { o.props[f.key] = f.type === 'check' ? el.checked : f.type === 'number' ? +el.value : f.type === 'volt' ? (el.value === '' ? '' : +el.value) : f.type === 'tag' ? V.normTag(el.value) : el.value; });
          // ajuste numérico do relé: só atualiza as dicas (não redesenha, para o Tab seguir ao próximo campo)
          if (f.relay && f.type === 'number') { this.relayHints(P, o); return; }
          const sc = P.scrollTop;
          if (f.key === 'n' || f.type === 'tag' || f.relay || d.fields.some((x) => x.show)) { this.onSelection(); P.scrollTop = sc; }
        };
        if (focus && !nameIn && el === P.querySelector('[data-k]') && el.type !== 'checkbox') { el.focus(); el.select && el.select(); }
      });
      P.querySelectorAll('[data-ku]').forEach((el) => { el.onchange = () => ed.edit(() => { o.props[el.dataset.ku + 'U'] = el.value; }); });
      if (d.fields.some((f) => f.type === 'relay')) this.relayHints(P, o);
      P.querySelectorAll('[data-relf]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.relf, cur = o.props.funcs || [], sc = P.scrollTop;
          const next = cur.includes(k) ? cur.filter((x) => x !== k) : V.ANSI.map((a) => a[0]).filter((x) => x === k || cur.includes(x));
          ed.edit(() => { o.props.funcs = next; });
          this.onSelection();
          P.scrollTop = sc;
          const nb = P.querySelector(`[data-relf="${k}"]`);
          if (nb) nb.focus();
        };
        const cap = P.querySelector('#relCap'), show = () => { if (cap) cap.textContent = b.dataset.relf + ' · ' + b.title; };
        b.onmouseenter = show; b.onfocus = show;
        b.onmouseleave = b.onblur = () => { if (cap) cap.textContent = cap.dataset.rest; };
      });
      P.querySelectorAll('[data-chk]').forEach((el) => {
        el.onchange = () => {
          const key = el.dataset.chk, vals = [...P.querySelectorAll(`[data-chk="${key}"]`)].filter((x) => x.checked).map((x) => x.dataset.v);
          const sc = P.scrollTop;
          ed.edit(() => { o.props[key] = vals; });
          this.onSelection();
          P.scrollTop = sc;
        };
      });
      this.bindActions(P);
    },
    // endereços do CLP da folha de programa ativa: cartões e E/S avulsas de todas as folhas + marcadores e alarmes de todas as folhas de programa dele
    curCpu() { const p = this.curPlc(); return p ? V.plcCpuOf(p) : null; },
    plcIO(cpu) {
      cpu = cpu || this.curCpu();
      const di = new Set(), dq = new Set();
      for (const c of this.allComps()) {
        const d = V.defs[c.type];
        if (!d.plcCard || c.props.name !== cpu) continue;
        if (d.channels) for (let k = 0; k < d.channels; k++) (d.plcCard === 'DI' || d.plcCard === 'AI' ? di : dq).add(V.plcAddr(d.plcCard, (+c.props.start || 1) + k));
        if (d.plcCard === 'DI1') di.add(V.normTag(c.props.addr));
        if (d.plcCard === 'DO1') dq.add(V.normTag(c.props.addr));
      }
      const m = new Set(), a = new Set();
      for (const p of this.project.plcs) {
        if (V.plcCpuOf(p) !== cpu) continue;
        for (const b of p.comps) {
          if (!b.props.tag) continue;
          const t = V.normTag(b.props.tag);
          if (b.type === 'fb_alarm') a.add(t);
          else if (V.tagKind(t) === 'M') m.add(t);
          if (V.tagKind(t) === 'DI' || V.tagKind(t) === 'AI') di.add(t);
          if (V.tagKind(t) === 'DO' || V.tagKind(t) === 'AQ') dq.add(t);
        }
      }
      for (const t of a) m.delete(t);
      const srt = (s) => [...s].sort((x, y) => x.localeCompare(y, 'pt', { numeric: true }));
      return { di: srt(di), dq: srt(dq), m: srt(m), a: srt(a) };
    },
    plcTags() { const io = this.plcIO(); return [...io.di, ...io.dq, ...io.m, ...io.a]; },
    renderPlcInfo() {
      const plc = this.fbd.doc, cpu = V.plcCpuOf(plc), io = this.plcIO(cpu), tags = this.cpuTags(cpu);
      const row = (t) => `<tr><td><b>${esc(t)}</b></td><td>${esc(tags[t] || '')}</td></tr>`;
      const hasCards = io.di.length || io.dq.length;
      const pages = this.project.plcs.filter((p) => V.plcCpuOf(p) === cpu).map((p) => p.name);
      $('#props').innerHTML = `<h3>${esc(plc.name)}</h3><div class="sub">${plc.comps.length} bloco(s) · diagrama lógico (FBD)${pages.length > 1 ? ` · ${pages.length} folhas no ${esc(cpu)}` : ''}</div>
        <label>Nome desta folha de programa</label><input type="text" id="plcName" value="${esc(plc.name)}" spellcheck="false">
        <label>CLP (CPU) que executa esta folha</label><input type="text" id="plcCpu" value="${esc(cpu)}" spellcheck="false">
        <div class="row"><button class="btn" id="pgBtn">Folha e carimbo…</button><button class="btn danger" id="plcDel">Excluir folha</button></div>
        ${hasCards ? '' : `<div class="note warn">Nenhum cartão de E/S com o nome <b>${esc(cpu)}</b> no esquema elétrico. Insira cartões DI/DO (categoria "CLP") e dê a eles esse nome.</div>`}
        <div class="note"><b>Como programar</b><ol class="tips">
          <li>Use <b>Ler entrada DI</b> para trazer um sinal do cartão de entradas.</li>
          <li>Ligue os blocos E, OU, NÃO e temporizadores com fios, a partir dos pinos.</li>
          <li>Termine em <b>Escrever saída DO</b>, num <b>marcador</b> (reutilizável pelo nome, inclusive em outra folha do mesmo CLP) ou num <b>alarme</b> ao SCADA.</li>
          <li>Clique na ponta de uma entrada, junto ao bloco, para negá-la (○).</li>
        </ol></div>
        ${io.di.length ? `<label>Entradas</label><table class="io">${io.di.map(row).join('')}</table>` : ''}
        ${io.dq.length ? `<label>Saídas</label><table class="io">${io.dq.map(row).join('')}</table>` : ''}
        ${io.m.length ? `<label>Marcadores</label><table class="io">${io.m.map(row).join('')}</table>` : ''}
        ${io.a.length ? `<label>Alarmes</label><table class="io">${io.a.map(row).join('')}</table>` : ''}`;
      $('#pgBtn').onclick = () => this.pageDialog();
      $('#plcName').onchange = (e) => this.renamePlc(e.target.value);
      $('#plcCpu').onchange = (e) => {
        const v = e.target.value.trim();
        if (!v) return;
        this.fbd.edit(() => { plc.cpu = v; });
        this.ensurePlcs(); this.renderTabs(); this.renderPlcInfo();
      };
      $('#plcDel').onclick = () => {
        if (!confirm(`Excluir a folha de programa "${plc.name}"? Os cartões do esquema não são apagados.`)) return;
        this.project.plcs = this.project.plcs.filter((p) => p !== plc);
        this.showView('el');
        this.autosave();
      };
    },
    renamePlc(nv) {
      nv = String(nv || '').trim();
      const old = this.plcName, plcs = this.project.plcs;
      if (!nv || nv === old) return;
      if (plcs.some((p) => p.name === nv)) { alert('Já existe uma folha de programa com esse nome.'); this.renderPlcInfo(); return; }
      const p = plcs.find((x) => x.name === old);
      p.cpu = V.plcCpuOf(p);
      p.name = nv;
      this.plcName = nv;
      this.stacks['p:' + nv] = this.stacks['p:' + old];
      this.autosave();
      this.renderTabs();
      this.renderPlcInfo();
    },
    renderSheetInfo() {
      const s = this.ed.doc, n = s.comps.filter((c) => c.type !== 'text').length;
      $('#props').innerHTML = `<h3>${esc(s.name)}${s.page.title ? ' — ' + esc(s.page.title) : ''}</h3><div class="sub">${n} componente(s) · ${s.wires.length} fio(s) · projeto com ${this.project.sheets.length} folha(s)</div>
        <label>Nome da folha</label><input type="text" id="shName" value="${esc(s.name)}" spellcheck="false">
        <div class="row"><button class="btn" id="pgBtn">Folha e carimbo…</button>${this.project.sheets.length > 1 ? '<button class="btn danger" id="shDel">Excluir folha</button>' : ''}</div>
        ${V.colGrid(s) ? `<label>Tabulação (grupos de colunas)</label><div class="sub">${(s.groups || []).length} grupo(s) · ${V.colGrid(s).n} colunas</div>
        <div class="row"><button class="btn" id="grpSug">Sugerir grupos</button></div>
        <div class="note">Arraste sobre a régua de colunas, no topo da folha, para criar um grupo; clique num grupo para editar os títulos. Os endereços <b>${esc(V.sheetTag(s))}-coluna</b> aparecem nas referências cruzadas.</div>` : ''}
        <details class="help" id="tipsBox" ${this.uiPref('tipsClosed') ? '' : 'open'}><summary>Como montar um esquema</summary>
        <ol class="tips">
          <li>Escolha um componente na paleta e clique na folha.</li>
          <li>Arraste a partir de um terminal (●) para ligar um fio. Clique para fazer cantos.</li>
          <li>Componentes com o <b>mesmo nome</b> trabalham juntos, em qualquer folha: a bobina <b>K1</b> fecha os contatos <b>K1</b>.</li>
          <li>Para ligar condutores entre folhas use a <b>Referência entre folhas</b> (Conexões): rótulos com o mesmo nome (ex.: <b>+F1</b>) ficam ligados.</li>
          <li>Pressione <span class="kbd">F5</span> para simular todas as folhas juntas.</li>
          <li>Terminais em <b style="color:#dc2626">vermelho</b> estão sem ligação.</li>
        </ol></details>`;
      $('#tipsBox').ontoggle = (e) => this.uiPref('tipsClosed', !e.target.open);
      $('#pgBtn').onclick = () => this.pageDialog();
      if ($('#grpSug')) $('#grpSug').onclick = () => this.suggestGroupsCmd(false);
      $('#shName').onchange = (e) => {
        const v = e.target.value.trim();
        if (!v) return;
        s.name = v; s.page.sheet = v;
        this.ed.changed(); this.renderTabs(); this.renderSheetInfo();
      };
      if ($('#shDel')) $('#shDel').onclick = () => {
        if (!confirm(`Excluir a folha ${s.name} e todo o seu conteúdo?`)) return;
        this.project.sheets = this.project.sheets.filter((x) => x !== s);
        this.showView('el', this.project.sheets[0].id);
        this.ed.changed();
      };
    },
    renderPlcSim() {
      const S = this.ed.sim.S, st = S && S.plc[this.plcName];
      if (!st) { $('#props').innerHTML = `<h3>${esc(this.plcName)}</h3><div class="note warn">Esta folha de programa foi criada depois do início da simulação. Pare (F8) e simule de novo.</div>`; return; }
      const cpu = st.cpu, io = this.plcIO(cpu.name), tags = this.cpuTags(cpu.name);
      const raw = (t) => { const k = V.tagKind(t); return k === 'DI' || k === 'AI' ? cpu.I[t] : k === 'DO' || k === 'AQ' ? cpu.Q[t] : cpu.M[t]; };
      const v = (t) => !!raw(t);
      const isNum = (t) => typeof raw(t) === 'number' || /^A[IQ]\./.test(t);
      const row = (t, alarm) => `<tr class="${!isNum(t) && v(t) ? (alarm ? 'alarm' : 'on') : ''}"><td><span class="bit">${isNum(t) ? esc(V.fmtNum(raw(t))) : v(t) ? 1 : 0}</span></td><td><b>${esc(t)}</b></td><td>${esc(tags[t] || '')}</td></tr>`;
      const active = io.a.filter(v);
      const html = `<h3>${esc(cpu.name)} — ${cpu.run ? '<span style="color:#16a34a">RUN</span>' : '<span style="color:#dc2626">STOP</span>'}</h3>
        <div class="sub">Tempo: ${S.t.toFixed(1)} s · varredura a cada 50 ms · folha ${esc(this.plcName)}</div>
        ${io.a.length ? (active.length ? `<div class="note alarm"><b>${active.length} alarme(s) ativo(s):</b> ${active.map(esc).join(', ')}</div>` : '<div class="note ok">Nenhum alarme ativo.</div>') : ''}
        <div class="note">Linhas <b style="color:#16a34a">verdes</b> = sinal 1. Acione as chaves e fontes nas folhas do esquema e acompanhe a lógica aqui.</div>
        ${io.di.length ? `<label>Entradas</label><table class="io">${io.di.map((t) => row(t)).join('')}</table>` : ''}
        ${io.dq.length ? `<label>Saídas</label><table class="io">${io.dq.map((t) => row(t)).join('')}</table>` : ''}
        ${io.m.length ? `<label>Marcadores</label><table class="io">${io.m.map((t) => row(t)).join('')}</table>` : ''}
        ${io.a.length ? `<label>Alarmes ao SCADA</label><table class="io">${io.a.map((t) => row(t, true)).join('')}</table>` : ''}`;
      if (html !== this._plcHtml) { $('#props').innerHTML = html; this._plcHtml = html; }
    },
    linkNote(o, d) {
      const nm = o.props.name;
      const same = (pred) => this.cur.allComps().filter((c) => c !== o && c.props.name === nm && pred(V.defs[c.type]));
      if (d.link === 'coil') {
        const n = same((x) => x.coil).length;
        return n ? `<div class="note ok">Comandado pela bobina <b>${esc(nm)}</b>.</div>` : `<div class="note warn">Nenhuma bobina chamada <b>${esc(nm)}</b> no esquema. Dê a este contato o mesmo nome da bobina que deve acioná-lo.</div>`;
      }
      if (d.link === 'timer') {
        const n = same((x) => x.timer).length;
        return n ? `<div class="note ok">Comandado pelo temporizador <b>${esc(nm)}</b>.</div>` : `<div class="note warn">Nenhum temporizador chamado <b>${esc(nm)}</b> no esquema.</div>`;
      }
      if (d.link === 'thermal' && o.type !== 'thermal3') {
        const n = same((x) => x.type === 'thermal3').length;
        return n ? `<div class="note ok">Acionado pelo relé térmico <b>${esc(nm)}</b>.</div>` : `<div class="note warn">Nenhum relé térmico chamado <b>${esc(nm)}</b> no esquema.</div>`;
      }
      if (d.coil) {
        const n = same((x) => x.link === 'coil' || (d.timer && x.link === 'timer')).length;
        return `<div class="note">${n} contato(s) associado(s) a <b>${esc(nm)}</b>.</div>`;
      }
      if (d.link === 'manual') {
        const n = same((x) => x.link === 'manual').length;
        return `<div class="note">Na simulação, clique para ${d.interact === 'momentary' ? 'pressionar (pulsador)' : 'alternar a posição'}.${n ? ` Acionado junto com ${n} contato(s) chamado(s) <b>${esc(nm)}</b>.` : ''}</div>`;
      }
      if (d.link === 'dial') return `<div class="note">Na simulação, clique <b>à esquerda do eixo</b> para girar rumo a <b>${esc(d.dialLabels[0])}</b> e <b>à direita</b> para girar rumo a <b>${esc(d.dialLabels[d.dialLabels.length - 1])}</b> (o clique direito também gira para a direita). A posição atual aparece no símbolo.</div>`;
      if (o.type === 'interlock') return '<div class="note">Impede que os dois contatores fechem ao mesmo tempo: o que fechou primeiro bloqueia o outro.</div>';
      if (o.type === 'tele') return '<div class="note">Cada pulso na bobina inverte o estado dos contatos (liga / desliga), como num telerruptor de iluminação.</div>';
      if (o.type === 'coil_bist') return '<div class="note">Um pulso em A1-A2 liga e um pulso em B1-B2 desliga. O estado fica retido sem tensão.</div>';
      if (d.protect) return `<div class="note">Atua em curto-circuito. Na simulação, clique para ${o.type.startsWith('fuse') ? 'substituir o fusível queimado' : 'ligar/desligar'}.</div>`;
      if (o.type === 'thermal3') return '<div class="note">Na simulação, clique para provocar uma sobrecarga ou rearmar. Dispara sozinho se o motor ficar em falta de fase.</div>';
      return '';
    },
    // ---- grupos de colunas (tabulação da folha) ----
    renderGroupPanel(focus) {
      const ed = this.ed, doc = ed.doc, g = doc.groups.find((x) => x.id === ed.selGroup), G = V.colGrid(doc);
      const n = G ? G.n : 1;
      const used = Object.values(V.buildXref({ sheets: [doc] }).byId).filter((e) => e.col >= g.c0 && e.col <= g.c1 && !e.d.netLabel).map((e) => e.c.props.name);
      $('#props').innerHTML = `<h3>Grupo de colunas</h3><div class="sub">${esc(V.sheetTag(doc))} · colunas ${g.c0}${g.c1 > g.c0 ? '–' + g.c1 : ''} · endereço ${esc(V.sheetTag(doc))}-${g.c0}${g.c1 > g.c0 ? '…' + g.c1 : ''}</div>
        <label>Título (linha 1)</label><input type="text" id="gT1" value="${esc(g.t1 || '')}" spellcheck="false">
        <label>Subtítulo (linha 2)</label><input type="text" id="gT2" value="${esc(g.t2 || '')}" spellcheck="false">
        <div class="grid2"><div><label>Da coluna</label><input type="number" id="gC0" min="1" max="${n}" value="${g.c0}"></div><div><label>Até a coluna</label><input type="number" id="gC1" min="1" max="${n}" value="${g.c1}"></div></div>
        <div class="row"><button class="btn danger" id="gDel">Excluir grupo</button></div>
        ${used.length ? `<div class="note">Componentes nestas colunas: <b>${esc([...new Set(used)].join(', '))}</b></div>` : ''}
        <div class="note">Arraste sobre a régua de colunas para criar outro grupo. Clique num grupo para editá-lo; <span class="kbd">Del</span> exclui.</div>`;
      const set = (fn) => { ed.edit(fn); this.renderGroupPanel(); };
      $('#gT1').onchange = (e) => set(() => (g.t1 = e.target.value.trim()));
      $('#gT2').onchange = (e) => set(() => (g.t2 = e.target.value.trim()));
      const range = () => {
        let a = Math.max(1, Math.min(n, +$('#gC0').value || g.c0)), b = Math.max(1, Math.min(n, +$('#gC1').value || g.c1));
        if (a > b) [a, b] = [b, a];
        if (ed.groupsOverlap(a, b, g)) { this.toast('Essas colunas já pertencem a outro grupo.'); this.renderGroupPanel(); return; }
        set(() => { g.c0 = a; g.c1 = b; });
      };
      $('#gC0').onchange = range; $('#gC1').onchange = range;
      $('#gDel').onclick = () => ed.deleteSel();
      if (focus) { const i = $('#gT1'); i.focus(); i.select(); }
    },
    // Sugere grupos a partir dos ramos do circuito: componentes ligados por condutores que não são barramentos
    // (um barramento liga terminais em 3 ou mais colunas). Ramos que ocupam as mesmas colunas viram um grupo.
    suggestGroups(doc, replace) {
      const G = V.colGrid(doc);
      if (!G) return 0;
      const skip = (d) => !d || ['text', 'bom', 'earth', 'interlock'].includes(d.type) || d.netLabel || (d.plcCard && d.channels > 1) || d.type === 'plc_cpu';
      const comps = doc.comps.filter((c) => !skip(V.defs[c.type]));
      const topo = V.buildTopo(doc), uf = new V.UF();
      for (const [a, b] of topo.unions) uf.u(a, b);
      const netCols = new Map();
      for (const t of topo.terms) { const r = uf.f(t.node); if (!netCols.has(r)) netCols.set(r, new Set()); netCols.get(r).add(V.colAt(G, t.x)); }
      const cu = new V.UF();
      for (const c of comps) for (const t of V.termsOf(c)) { const r = uf.f(t.node); if (netCols.get(r).size <= 2) cu.u('c:' + c.id, 'n:' + r); }
      // canais de cartões de E/S do CLP por condutor (para nomear grupos de entradas/saídas)
      const chan = new Map();
      for (const c of doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.plcCard || !(d.channels > 1)) continue;
        const s0 = +c.props.start || 1;
        V.termsOf(c).forEach((t, k) => { if (k < d.channels) { const r = uf.f(t.node); if (!chan.has(r)) chan.set(r, []); chan.get(r).push(V.plcAddr(d.plcCard, s0 + k)); } });
      }
      const clusters = new Map();
      for (const c of comps) { const r = cu.f('c:' + c.id); if (!clusters.has(r)) clusters.set(r, []); clusters.get(r).push(c); }
      let ranges = [...clusters.values()].map((cs) => {
        let a = G.n, b = 1;
        for (const c of cs) { const bx = V.boxOf(c); a = Math.min(a, V.colAt(G, Math.min(bx[2] - 4, bx[0] + 4)), V.colAt(G, c.x)); b = Math.max(b, V.colAt(G, Math.max(bx[0] + 4, bx[2] - 4)), V.colAt(G, c.x)); }
        return { a, b, cs };
      });
      ranges.sort((x, y) => x.a - y.a);
      const merged = [];
      for (const r of ranges) { const last = merged[merged.length - 1]; if (last && r.a <= last.b) { last.b = Math.max(last.b, r.b); last.cs.push(...r.cs); } else merged.push({ a: r.a, b: r.b, cs: [...r.cs] }); }
      const prio = (d) => (d.coil ? 10 : d.cat === 'motor' ? 9 : d.cat === 'sig' ? 8 : d.cat === 'pow' ? 7 : d.cat === 'prot' ? 6 : d.cat === 'src' ? 5 : d.cat === 'plc' ? 4 : d.cat === 'sel' || d.cat === 'btn' ? 3 : 1);
      const word = (d, nm) => (d.coil && d.monitor3 ? 'MONITOR' : d.coil && (d.timer || d.flasher) ? 'TEMPORIZADOR' : d.coil ? (/^K\d/.test(nm) ? 'CONTATOR' : 'RELÉ') : d.cat === 'motor' ? 'MOTOR' : d.cat === 'sig' ? 'SINALIZAÇÃO' : d.cat === 'prot' ? 'PROTEÇÃO' : d.cat === 'src' ? 'ALIMENTAÇÃO' : d.cat === 'pow' ? 'FONTE' : d.cat === 'plc' ? 'CLP' : d.cat === 'sel' ? 'SELETOR' : d.cat === 'btn' ? 'COMANDO' : 'CIRCUITO');
      if (replace) doc.groups = [];
      doc.groups = doc.groups || [];
      let added = 0;
      for (const m of merged) {
        if (doc.groups.some((g) => !(m.b < g.c0 || m.a > g.c1))) continue;
        const named = m.cs.filter((c) => c.props.name);
        named.sort((x, y) => prio(V.defs[y.type]) - prio(V.defs[x.type]));
        const p = named[0];
        const others = [...new Set(named.slice(1).map((c) => c.props.name).filter((n) => p && n !== p.props.name))];
        const io = [...new Set(m.cs.flatMap((c) => V.termsOf(c).flatMap((t) => chan.get(uf.f(t.node)) || [])))].sort();
        let t1 = p ? `${word(V.defs[p.type], p.props.name)} ${p.props.name}` : 'CIRCUITO';
        let t2 = others.slice(0, 3).join(' · ') + (others.length > 3 ? ` +${others.length - 3}` : '');
        if (io.length && (!p || prio(V.defs[p.type]) <= 3)) { t1 = (io[0].startsWith('DI') ? 'ENTRADA ' : 'SAÍDA ') + io.join(' / '); t2 = [...new Set(named.map((c) => c.props.name))].join(' · '); }
        doc.groups.push({ id: V.uid('g'), c0: m.a, c1: m.b, t1, t2 });
        added++;
      }
      doc.groups.sort((x, y) => x.c0 - y.c0);
      return added;
    },
    suggestGroupsCmd(replace) {
      const ed = this.ed;
      if (this.view !== 'el' || ed.mode !== 'edit') return;
      if (!V.colGrid(ed.doc)) { this.toast('Esta folha está sem régua de colunas (Folha e carimbo → Colunas).'); return; }
      let n = 0;
      ed.edit(() => { n = this.suggestGroups(ed.doc, replace); });
      ed.selGroup = null;
      this.onSelection();
      this.toast(n ? `${n} grupo(s) sugerido(s). Clique em cada um na régua para ajustar os títulos.` : 'Nenhum grupo novo: as colunas ocupadas já têm grupos.');
    },
    bindActions(P) {
      P.querySelectorAll('[data-a]').forEach((b) => {
        b.onclick = () => ({ rot: () => this.cur.rotateSel(1), mir: () => this.cur.mirrorSel(), del: () => this.cur.deleteSel() })[b.dataset.a]();
      });
    },
    // ---------- painel de ajustes do relé (símbolo de funções) ----------
    relayPanelHtml(o, d) {
      const on = new Set(o.props.funcs || []), name = Object.fromEntries(V.ANSI);
      const n = on.size;
      let h = `<div class="relp">
        <div class="relp-pick" role="group" aria-label="Funções de proteção">`;
      for (const [g, fs] of V.REL_GROUPS) {
        h += `<div class="relp-grp"><span>${esc(g)}</span><div>${fs.map((f) => `<button type="button" class="relp-fn${on.has(f) ? ' on' : ''}${f.length > 3 ? ' sm' : ''}" data-relf="${f}" aria-pressed="${on.has(f)}" title="${esc(name[f])}">${f}</button>`).join('')}</div></div>`;
      }
      const rest = n ? `${n} ${n === 1 ? 'função ativa' : 'funções ativas'} — clique num círculo para ligar ou desligar` : 'Clique num círculo para ativar a função';
      h += `</div><div class="relp-cap" id="relCap" data-rest="${esc(rest)}">${esc(rest)}</div>`;
      const fields = d.fields.filter((f) => f.relay && on.has(f.relay));
      const order = V.ANSI.map((a) => a[0]).filter((f) => on.has(f));
      const plain = order.filter((f) => f !== '86' && !fields.some((x) => x.relay === f));
      if (fields.length) h += `<p class="relp-note">Correntes em ampères no primário; tensões em % da nominal.</p>`;
      for (const f of order) {
        const fl = fields.filter((x) => x.relay === f);
        if (!fl.length) continue;
        h += `<section class="relp-set"><header><i class="${f.length > 3 ? 'sm' : ''}">${f}</i><span>${esc(name[f])}</span></header>`;
        for (const x of fl) {
          const v = o.props[x.key], id = 'rel_' + x.key;
          const curveKey = /^k51/.test(x.key) ? 'c' + x.key.slice(1) : null;
          const dt = curveKey && /definido/i.test(o.props[curveKey] || '');
          const label = curveKey ? (dt ? 'Tempo' : 'Multiplicador TMS') : x.label, unit = curveKey ? (dt ? 's' : '') : x.unit;
          h += `<div class="relp-row${x.type === 'select' ? ' wide' : ''}"><label for="${id}">${esc(label)}</label>`;
          if (x.type === 'select') h += `<select id="${id}" data-k="${x.key}">${x.options.map((op) => `<option ${op === v ? 'selected' : ''}>${esc(op)}</option>`).join('')}</select>`;
          else h += `<span class="relp-in"><input id="${id}" data-k="${x.key}" type="number" min="0" step="any" value="${esc(v)}">${unit ? `<em>${esc(unit)}</em>` : ''}</span>`;
          h += `</div>`;
        }
        if (fl.some((x) => /^c51/.test(x.key))) h += `<div class="relp-hint" data-hint="${f}"></div>`;
        h += `</section>`;
      }
      // matriz do 86: quais atuações travam o fechamento até o rearme
      if (on.has('86')) {
        const cur = V.rel86(o.props), NT = new Set(['79', '86', '50BF', '74TC', '25']);
        const opts = [...order.filter((f) => !NT.has(f)).map((f) => [f, name[f]]), ['ext', V.REL_86_X.ext], ...(on.has('79') ? [['79LO', V.REL_86_X['79LO']]] : [])];
        h += `<section class="relp-set"><header><i>86</i><span>Atuações que travam o 86</span></header>
          <div class="checks">${opts.map(([k, t]) => `<label class="chk"><input type="checkbox" data-chk="l86" data-v="${esc(k)}" ${cur.includes(k) ? 'checked' : ''}> <b>${esc(k === '79LO' ? '79' : k === 'ext' ? 'BI' : k)}</b> ${esc(t)}</label>`).join('')}</div>
          <p class="relp-note">Sem marca, a função abre o disjuntor e o fechamento fica livre. O 86 só rearma quando a condição que o atuou desaparece; sem alimentação auxiliar ele se desfaz.</p></section>`;
      }
      if (plain.length) h += `<p class="relp-note">${plain.join(', ')}: sem ajustes — ${plain.length === 1 ? 'atua' : 'atuam'} pela lógica do relé${plain.includes('25') ? ' (25 é só desenho)' : ''}.</p>`;
      return h + '</div>';
    },
    // tempo de atuação das curvas inversas a 2× e 10× Is (atualizado sem redesenhar o painel)
    relayHints(P, o) {
      const fmt = (t) => (t >= 100 ? Math.round(t) : t.toFixed(2)).toString().replace('.', ',');
      (P || $('#props')).querySelectorAll('[data-hint]').forEach((el) => {
        const sfx = { '51': '51', '51N': '51n', '51V': '51v' }[el.dataset.hint];
        if (!sfx) return;
        const c = o.props['c' + sfx] || '', k = +o.props['k' + sfx], is = +o.props['p' + sfx];
        if (/definido/i.test(c)) { el.textContent = `Atua em ${fmt(k)} s para qualquer corrente acima de ${is} A.`; return; }
        const [K, a] = /extrem/i.test(c) ? [80, 2] : /muito/i.test(c) ? [13.5, 1] : /longa/i.test(c) ? [120, 1] : [0.14, 0.02];
        const t = (m) => (k * K) / (Math.pow(m, a) - 1);
        el.textContent = `Atua em ${fmt(t(2))} s a 2× Is (${Math.round(2 * is)} A) e em ${fmt(t(10))} s a 10× Is (${Math.round(10 * is)} A).`;
      });
    },
    renderSimPanel() {
      const ed = this.ed, S = ed.sim.S;
      if (!S) return;
      if (this.view === 'fbd') { this._plcHtml = null; this.renderPlcSim(); return; }
      const legend = [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['N', 'N'], ['PE', 'PE'], ['+@x', '+ CC'], ['-@x', '− CC'], ['a@x', 'Sec. trafo']]
        .map(([p, l]) => `<div><i style="background:${V.potColor(p)}"></i>${l}</div>`).join('') + '<div><i style="background:#a3acb9"></i>Sem tensão</div><div><i style="background:#ff00aa"></i>Curto</div>';
      const on = ed.doc.comps.filter((c) => S.en[c.id] && S.en[c.id].on && c.type !== 'trafo' && c.type !== 'psu').map((c) => c.props.name).filter(Boolean);
      this._hmi = S.hmi || null;
      this.renderHmiWin();
      $('#props').innerHTML = `<h3>Simulação ${ed.paused ? '(pausada)' : 'em andamento'}</h3>
        <div class="sub">Tempo: <b id="simT">${S.t.toFixed(1)} s</b></div>
        <div class="note">Clique nos <b>botões</b>, <b>chaves</b>, <b>sensores</b>, <b>disjuntores</b>, <b>fusíveis</b> e <b>relés térmicos</b> para acioná-los. Pulsadores ficam acionados enquanto o mouse estiver pressionado.</div>
        <label>Energizados</label><div id="simOn" class="sub">${on.length ? esc([...new Set(on)].join(', ')) : '—'}</div>
        <label>Cores dos condutores</label><div class="legend">${legend}</div>
        <label>Eventos</label><div class="log" id="simLog">${S.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
      this._logLen = S.log.length;
    },
    // IHM do relé: janela flutuante sobre a área de desenho (arrastável pelo título)
    renderHmiWin() {
      const ed = this.ed, S = ed.sim && ed.sim.S;
      let W = document.getElementById('hmiWin');
      if (!S || ed.mode !== 'sim' || !S.hmi || !V.Prot || this.view === 'fbd') { if (W) W.remove(); return; }
      if (!W) {
        W = document.createElement('div');
        W.id = 'hmiWin';
        $('#stage').appendChild(W);
      }
      const pos = this._hmiPos;
      if (pos) { W.style.left = pos.x + 'px'; W.style.top = pos.y + 'px'; W.style.right = 'auto'; }
      W.innerHTML = V.Prot.hmiStatic(S, S.hmi);
      W.querySelectorAll('[data-hmi]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.hmi === 'x') { S.hmi = null; this._hmi = null; this.renderHmiWin(); return; }
          V.Prot.request(S, S.hmi, b.dataset.hmi);
        };
      });
      W.querySelectorAll('[data-ens]').forEach((el) => {
        el.oninput = () => {
          const k = el.dataset.ens, v = +el.value, E = (S.ens = S.ens || { v: 100, f: 60, load: 100 });
          E[k] = v;
          const out = W.querySelector(`[data-ensv="${k}"]`);
          if (out) out.textContent = k === 'f' ? v.toFixed(1) + ' Hz' : v + ' %';
        };
      });
      const head = W.querySelector('.hmi-head');
      if (head) head.onpointerdown = (e) => {
        if (e.target.closest('button')) return;
        const st = $('#stage').getBoundingClientRect(), r = W.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const mv = (ev) => {
          const x = Math.max(0, Math.min(st.width - 60, ev.clientX - st.left - dx)), y = Math.max(0, Math.min(st.height - 40, ev.clientY - st.top - dy));
          this._hmiPos = { x, y };
          W.style.left = x + 'px'; W.style.top = y + 'px'; W.style.right = 'auto';
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
        e.preventDefault();
      };
    },
    onSimTick() {
      const S = this.ed.sim.S;
      if (!S || this.ed.mode !== 'sim') return;
      if (this.view === 'fbd') return this.renderPlcSim();
      const t = $('#simT');
      if ((S.hmi || null) !== this._hmi) { this._hmi = S.hmi || null; this.renderHmiWin(); }
      if (!t) return this.renderSimPanel();
      if (S.hmi && V.Prot) { const hl = $('#hmiLive'); if (hl) hl.innerHTML = V.Prot.hmiLive(S, S.hmi); V.Prot.drawTrend($('#hmiTrend'), S, S.hmi); }
      t.textContent = S.t.toFixed(1) + ' s';
      const on = this.allComps().filter((c) => S.en[c.id] && S.en[c.id].on && c.type !== 'trafo' && c.type !== 'psu').map((c) => c.props.name).filter(Boolean);
      $('#simOn').textContent = on.length ? [...new Set(on)].join(', ') : '—';
      if (S.log.length !== this._logLen || S.log[0] !== this._log0) {
        $('#simLog').innerHTML = S.log.map((l) => `<div>${esc(l)}</div>`).join('');
        this._logLen = S.log.length; this._log0 = S.log[0];
      }
    },
    onHalt(msg) {
      const b = $('#haltBanner');
      if (!b.hidden) return;
      b.textContent = '⚠ ' + msg;
      b.hidden = false;
      this.ed.paused = true;
      this.onMode();
    },

    // ============ estado ============
    onTool() { this.refreshToolbar(); this.onStatus(); },
    onMode() {
      const ed = this.ed, sim = ed.mode === 'sim';
      this.fbd.mode = ed.mode; this.fbd.paused = ed.paused;
      if (sim) { this.fbd.cancelWire(); this.fbd.setTool('select'); this.fbd.sel.clear(); }
      const b = $('#modebadge');
      b.className = 'badge ' + (sim ? (ed.paused ? 'pause' : 'sim') : 'edit');
      b.textContent = sim ? (ed.paused ? 'Simulação pausada' : 'Simulando') : 'Edição';
      $('#stage').classList.toggle('live', sim && !ed.paused);
      $('#stage').classList.toggle('paused', sim && ed.paused);
      $('#simHint').hidden = !sim;
      if (!sim) $('#haltBanner').hidden = true;
      $('#palette').style.opacity = sim ? 0.45 : 1;
      this.refreshToolbar();
      if (sim) this.renderSimPanel(); else this.onSelection();
      this.renderHmiWin();
      this.onStatus();
    },
    onStatus() {
      const ed = this.cur;
      const tools = { select: 'Selecionar', wire: 'Fio', wire3v: 'Fio III vertical', wire3h: 'Fio III horizontal', text: 'Texto', line: 'Linha', rect: 'Retângulo', ellipse: 'Elipse', place: 'Inserir' };
      $('#stMode').textContent = ed.mode === 'sim' ? 'Modo: Simulação' : 'Modo: Edição';
      $('#stTool').textContent = ed.mode === 'edit' ? 'Ferramenta: ' + (ed.tripDraw ? 'Linha de trip (tracejada)' : tools[ed.tool]) + (ed.placing ? ' — ' + V.defs[ed.placing.type].name + '  (R gira, M espelha, Esc cancela)' : ed.wireDraw ? '  (clique p/ canto, duplo clique termina, Esc cancela)' : ed.bus ? '  (clique p/ canto, duplo clique ou terminal termina, botão direito volta, Esc cancela)' : ed.tool === 'wire3v' || ed.tool === 'wire3h' ? '  (clique no ponto inicial do condutor L1)' : '') : '';
      $('#stPos').textContent = `X ${V.snap(ed.mouse.wx)}  Y ${V.snap(ed.mouse.wy)}`;
      $('#stZoom').textContent = `Zoom ${Math.round(ed.view.z * 100)}%`;
      let info = ed.sel.size ? `${ed.sel.size} selecionado(s)` : '';
      // simulação: potencial e nível de tensão do condutor sob o mouse
      const S = ed.mode === 'sim' && ed.sim && ed.sim.S;
      if (S && S.wirePot) {
        const x = V.snap(ed.mouse.wx), y = V.snap(ed.mouse.wy);
        const w = ed.doc.wires.find((w) => V.onWire(x, y, w));
        if (w) { const p = S.wirePot[w.id] || []; info = p.length ? 'Condutor: ' + p.map((q) => V.potInfo(q, S)).join(' + ') : 'Condutor sem tensão'; }
      }
      $('#stInfo').textContent = info;
    },
    onDocChanged(fresh) {
      if (!fresh) this.modified = true; else this.modified = false;
      this.refreshXref();
      if (this.fbd && this.ed) {
        const n = this.project.plcs.length;
        this.ensurePlcs();
        if (fresh || n !== this.project.plcs.length || !this._tabsDone) { this._tabsDone = true; this.renderTabs(); }
        if (fresh && this.view === 'fbd') this.showView('el');
      }
      this.updateTitle();
      this.refreshToolbar();
      clearTimeout(this._as);
      this._as = setTimeout(() => this.autosave(), 600);
      if (!fresh && this.cur.sel.size === 1) {
        const a = document.activeElement;
        if (!a || !$('#props').contains(a)) this.onSelection();
      } else if (!this.cur.sel.size) this.onSelection();
    },
    updateTitle() {
      $('#docname').textContent = (this.fileName || 'sem título.vtx') + (this.modified ? ' •' : '');
      document.title = (this.modified ? '• ' : '') + (this.fileName || 'Sem título') + ' — Voltix';
    },
    autosave() {
      try { localStorage.setItem('voltix.autosave', JSON.stringify({ name: this.fileName, doc: this.project })); } catch (e) { /* cota */ }
    },
    toast(msg) {
      const t = $('#toast');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._tt);
      this._tt = setTimeout(() => t.classList.remove('show'), 1800);
    },

    // ============ arquivos ============
    confirmDiscard() { return !this.modified || confirm('Há alterações não salvas. Descartar?'); },
    newDoc() {
      if (!this.confirmDiscard()) return;
      this.loadProject(V.newDoc());
      try { const lg = localStorage.getItem('voltix.defaultLogo'); if (lg) this.project.stamp.logo = lg; } catch (e) { /* sem acesso */ }
      this.fileName = null; this.fileHandle = null;
      this.updateTitle();
    },
    loadExample(i) {
      if (this.ed && this.modified && !this.confirmDiscard()) return;
      const p = V.migrate(V.examples[i].build());
      for (const sh of p.sheets) V.clearHeader(sh);
      this.loadProject(p);
      this.fileName = null; this.fileHandle = null;
      this.updateTitle();
      this.toast('Exemplo carregado: ' + V.examples[i].name + ' — pressione F5 para simular');
    },
    async open() {
      if (!this.confirmDiscard()) return;
      if (window.showOpenFilePicker) {
        try {
          const [h] = await window.showOpenFilePicker({ types: [{ description: 'Esquema Voltix', accept: { 'application/json': ['.vtx', '.json'] } }] });
          const f = await h.getFile();
          this.fileHandle = h;
          return this.readFile(f, true);
        } catch (e) { if (e.name === 'AbortError') return; }
      }
      $('#fileInput').value = '';
      $('#fileInput').click();
    },
    readFile(f, keepHandle) {
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const doc = JSON.parse(r.result);
          if (!(doc.sheets || (doc.comps && doc.wires))) throw new Error('formato');
          this.loadProject(doc);
          this.fileName = f.name;
          if (!keepHandle) this.fileHandle = null;
          this.updateTitle();
          this.toast('Aberto: ' + f.name);
        } catch (e) { alert('Não foi possível abrir o arquivo: não é um esquema Voltix válido.'); }
      };
      r.readAsText(f);
    },
    async save(as) {
      const data = JSON.stringify(this.project, null, 1);
      if (window.showSaveFilePicker) {
        try {
          if (as || !this.fileHandle) {
            this.fileHandle = await window.showSaveFilePicker({ suggestedName: this.fileName || 'esquema.vtx', types: [{ description: 'Esquema Voltix', accept: { 'application/json': ['.vtx'] } }] });
          }
          const w = await this.fileHandle.createWritable();
          await w.write(data); await w.close();
          this.fileName = this.fileHandle.name;
          this.modified = false; this.updateTitle(); this.autosave();
          this.toast('Salvo: ' + this.fileName);
          return;
        } catch (e) { if (e.name === 'AbortError') return; }
      }
      let name = this.fileName || 'esquema.vtx';
      if (as || !this.fileName) { const n = prompt('Nome do arquivo:', name); if (!n) return; name = /\.vtx$/i.test(n) ? n : n + '.vtx'; }
      this.download(new Blob([data], { type: 'application/json' }), name);
      this.fileName = name; this.modified = false; this.updateTitle(); this.autosave();
    },
    download(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    exportPNG() {
      const cv = this.cur.renderImage(2.5);
      const page = this.view === 'fbd' ? this.plcName : this.ed.doc.name;
      cv.toBlob((b) => this.download(b, (this.fileName || 'esquema').replace(/\.vtx$/i, '') + ' - ' + String(page).replace(/[^\w.\- ]+/g, '_') + '.png'));
    },
    plotCtb() { try { return localStorage.getItem('voltix.plotCtb') !== '0'; } catch (e) { return true; } },
    // imprime uma imagem por folha; cada folha usa o tamanho de papel do seu formato (A3/A4, paisagem/retrato)
    printImages(pages) {
      let area = document.getElementById('printArea');
      if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.appendChild(area); }
      let st = document.getElementById('printPages');
      if (!st) { st = document.createElement('style'); st.id = 'printPages'; document.head.appendChild(st); }
      const SIZE = { A3L: 'A3 landscape', A4L: 'A4 landscape', A4P: 'A4 portrait' };
      const fmts = [...new Set(pages.map((p) => p.fmt).filter((f) => SIZE[f]))];
      st.textContent = '@page { margin: 0; ' + (fmts.length === 1 ? `size: ${SIZE[fmts[0]]};` : '') + ' }\n' +
        fmts.map((f) => `@page pg_${f} { size: ${SIZE[f]}; margin: 0; } #printArea img.pg_${f} { page: pg_${f}; }`).join('\n') +
        '\n@media print { #printArea img { width: 100vw; height: 100vh; object-fit: contain; } }';
      area.innerHTML = pages.map((p) => `<img class="pg_${p.fmt}" src="${p.url}">`).join('');
      const imgs = [...area.querySelectorAll('img')];
      Promise.all(imgs.map((i) => (i.complete ? 1 : new Promise((r) => (i.onload = r))))).then(() => { window.print(); area.innerHTML = ''; });
    },
    pageImage(ed) {
      return { url: ed.renderImage(2.5, { page: true, plot: this.plotCtb() }).toDataURL('image/png'), fmt: ed.doc.page.format };
    },
    print() { this.printImages([this.pageImage(this.cur)]); },
    // todas as folhas do esquema e todas as folhas de programa, na ordem das abas
    printAll() {
      const keep = { view: this.view, sheet: this.sheetId, plc: this.plcName };
      const pages = [];
      for (const s of this.project.sheets) { this.sheetId = s.id; this.ed.topo = V.buildTopo(this.ed.doc); pages.push(this.pageImage(this.ed)); }
      for (const p of this.project.plcs.filter((x) => x.kind !== 'hmi')) { this.plcName = p.name; this.fbd.topo = V.buildTopo(this.fbd.doc); pages.push(this.pageImage(this.fbd)); }
      this.sheetId = keep.sheet; this.plcName = keep.plc;
      this.ed.topo = V.buildTopo(this.ed.doc); this.fbd.topo = V.buildTopo(this.fbd.doc);
      this.printImages(pages);
    },
    // DXF (AutoCAD R12, mm): folha atual ou todas lado a lado; camadas FORMATO, FIOS, SIMBOLOS, TEXTOS, DESENHO
    exportDxf(all) {
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação antes de exportar.'); return; }
      const r = V.exportDxf(this, all);
      const base = (this.fileName || 'esquema').replace(/\.vtx$/i, '');
      const page = this.view === 'fbd' ? this.plcName : this.ed.doc.name;
      this.download(new Blob([r.bytes], { type: 'application/dxf' }), base + (all ? ' - todas as folhas' : ' - ' + String(page).replace(/[^\p{L}\p{N}.\- ]+/gu, '_')) + '.dxf');
      this.toast(`DXF exportado: ${r.count} folha(s) e ${r.count} layout(s) prontos para plotar.` + (r.images ? ' A logo tem detalhes demais para virar desenho (foto?): insira a imagem no retângulo tracejado do carimbo.' : ''));
    },
    // PDF vetorial (linhas e textos de verdade, sem perda de qualidade no zoom), com as mesmas linhas finas do PDF que o AutoCAD gera do DXF
    async exportPdf(all) {
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação antes de exportar.'); return; }
      this.toast('Gerando PDF…');
      try {
        const r = await V.exportPdf(this, all);
        const base = (this.fileName || 'esquema').replace(/\.vtx$/i, '');
        const page = this.view === 'fbd' ? this.plcName : this.ed.doc.name;
        this.download(new Blob([r.bytes], { type: 'application/pdf' }), base + (all ? ' - todas as folhas' : ' - ' + String(page).replace(/[^\p{L}\p{N}.\- ]+/gu, '_')) + '.pdf');
        this.toast(`PDF gerado: ${r.count} página(s).`);
      } catch (e) { console.error(e); alert('Não foi possível gerar o PDF: ' + e.message); }
    },

    // ============ diálogos ============
    modal(html, onOk) {
      const m = $('#modal'), card = m.querySelector('.modal-card');
      card.style.width = '';
      card.innerHTML = html;
      m.hidden = false;
      const close = () => { m.hidden = true; };
      card.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
      const ok = card.querySelector('[data-ok]');
      if (ok) ok.onclick = () => { onOk && onOk(card); close(); };
      m.onmousedown = (e) => { if (e.target === m) close(); };
      const first = card.querySelector('input,select');
      if (first) first.focus();
    },
    // Folha e carimbo. focus = célula do carimbo clicada duas vezes (notes, refs, logo, title, client, rev, scale, fl)
    pageDialog(focus) {
      const doc = this.cur.doc, p = doc.page, proj = this.project;
      proj.stamp = V.stampOf(proj);
      const st = proj.stamp;
      let logo = st.logo || '';
      const opts = Object.entries(V.PAGES).filter(([, v]) => !v || !v.screen || doc.kind === 'hmi').map(([k, v]) => `<option value="${k}" ${p.format === k ? 'selected' : ''}>${v ? v.label : 'Sem folha (área livre)'}</option>`).join('');
      const keep = { fl: p.fl, flSkip: p.flSkip };
      p.fl = ''; p.flSkip = false;
      const autoNo = V.sheetNo(proj, doc);
      Object.assign(p, keep);
      const defLogo = (() => { try { return localStorage.getItem('voltix.defaultLogo') || ''; } catch (e) { return ''; } })();
      const isEl = this.view === 'el' && !doc.cover, cover = !!doc.cover;
      this.modal(`<h2>${cover ? 'Capa do projeto' : 'Folha e carimbo'}</h2>
        <div class="grid2">
          <div><label>Formato</label><select id="dFmt"${cover ? ' disabled' : ''}>${opts}</select></div>
          <div><label>Modelo do carimbo (projeto)</label><select id="dModel">
            <option value="ufs" ${st.model === 'ufs' ? 'selected' : ''}>Padrão de projeto (notas, logo, nº cliente)</option>
            <option value="voltix" ${st.model === 'voltix' ? 'selected' : ''}>Simples (Voltix)</option></select></div>
          ${isEl ? `<div style="grid-column:1/3"><label>Colunas da régua (vazio = padrão do formato: A3 15, A4 10; 0 = sem régua)</label><input id="dCols" type="number" min="0" max="40" value="${p.cols === undefined ? '' : esc(p.cols)}"></div>` : ''}
        </div>
        <h3 class="sec">Projeto <span>vale para a capa e todas as folhas</span></h3>
        <div class="grid2">
          <div style="grid-column:1/3"><label>Título</label><input id="dPTitle" value="${esc(st.title)}" placeholder="UFV SELVA"></div>
          <div><label>Nº cliente</label><input id="dClient" value="${esc(st.client)}" placeholder="UFS002-EL2-00003"></div>
          <div><label>Revisão atual</label><div class="rev-now"><b>${esc(V.revNow(st))}</b><button class="btn" type="button" id="dRev">Histórico de revisões…</button></div></div>
          <div><label>Escala (padrão)</label><input id="dScaleP" value="${esc(st.scale)}" placeholder="S/E"></div>
          <div><label>Nº do contrato</label><input id="dContract" value="${esc(st.contract)}"></div>
          <div style="grid-column:1/3"><label>Identificação do empreendimento</label><input id="dOwner" value="${esc(st.owner)}" placeholder="SELVA ENERGIA S.A."></div>
          <div style="grid-column:1/3"><label>Empreendimento, 2ª linha (usina, cidade, estado)</label><input id="dPlace" value="${esc(st.place)}" placeholder="UFV SELVA"></div>
          <div><label>Responsável técnico</label><input id="dResp" value="${esc(st.resp)}"></div>
          <div><label>CREA (estado/número)</label><input id="dCrea" value="${esc(st.crea)}" placeholder="SP/0000000000"></div>
          <div class="hint" style="grid-column:1/3">Contrato, empreendimento, responsável e CREA aparecem só na capa.${V.coverOf(proj) ? '' : ' Este projeto ainda não tem capa: use Arquivo → Criar capa.'}</div>
          <div style="grid-column:1/3"><label>Logo da empresa</label>
            <div class="logo-row"><div class="logo-prev" id="dLogoPrev"></div>
              <div><button class="btn" id="dLogoBtn" type="button">Enviar logo…</button> <button class="btn" id="dLogoDel" type="button">Remover</button>
              <input type="file" id="dLogoFile" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden>
              <label class="chk"><input type="checkbox" id="dLogoDef"> Usar esta logo em novos projetos</label></div></div>
            <div class="hint">PNG, JPG ou SVG. A imagem fica guardada dentro do arquivo .vtx.</div></div>
        </div>
        <h3 class="sec">Esta folha <span>${esc(doc.name || '')}</span></h3>
        <div class="grid2">
          <div style="grid-column:1/3"><label>Subtítulo 1</label><input id="dTitle" value="${esc(p.title)}" placeholder="DIAGRAMA UNIFILAR GERAL"></div>
          <div style="grid-column:1/3"><label>Subtítulo 2</label><input id="dSub2" value="${esc(p.sub2 || '')}" placeholder="UFV 2,5MW - 25kV"></div>
          <div><label>Escala desta folha</label><input id="dScale" value="${esc(p.scale || '')}" placeholder="padrão do projeto"></div>
          <div${cover ? ' hidden' : ''}><label>Nº da folha</label><input id="dFl" value="${esc(p.fl || '')}" placeholder="automático: ${esc(autoNo || '—')}"></div>
          <div style="grid-column:1/3"${cover ? ' hidden' : ''}><label class="chk"><input type="checkbox" id="dFlSkip" ${p.flSkip ? 'checked' : ''}> Não numerar esta folha (não entra na contagem)</label></div>
          <div style="grid-column:1/3"><label>Notas</label><textarea id="dNotes" rows="4" placeholder="1. ...">${esc(p.notes || '')}</textarea><div class="warn" id="wNotes"></div></div>
          <div style="grid-column:1/3"${cover ? ' hidden' : ''}><label>Documentos de referência</label><textarea id="dRefs" rows="2">${esc(p.refs || '')}</textarea><div class="warn" id="wRefs"></div></div>
        </div>
        <details class="sec"><summary>Campos do carimbo simples (Voltix)</summary>
          <div class="grid2">
            <div style="grid-column:1/3"><label>Projeto / Empresa</label><input id="dProj" value="${esc(p.project)}"></div>
            <div><label>Desenhado por</label><input id="dAuth" value="${esc(p.author)}"></div>
            <div><label>Data</label><input id="dDate" value="${esc(p.date)}"></div>
            <div><label>Folha (texto)</label><input id="dSheet" value="${esc(p.sheet)}"></div>
          </div></details>
        <div class="actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Aplicar</button></div>`, (c) => {
        const q = (id) => c.querySelector(id);
        this.cur.edit(() => Object.assign(p, {
          format: q('#dFmt').value, title: q('#dTitle').value, sub2: q('#dSub2').value, scale: q('#dScale').value.trim(),
          fl: q('#dFl').value.trim(), flSkip: q('#dFlSkip').checked, notes: q('#dNotes').value, refs: q('#dRefs').value,
          sheet: q('#dSheet').value, project: q('#dProj').value, author: q('#dAuth').value, date: q('#dDate').value,
        }, q('#dCols') ? { cols: q('#dCols').value === '' ? undefined : +q('#dCols').value } : {}));
        Object.assign(st, { model: q('#dModel').value, title: q('#dPTitle').value, client: q('#dClient').value, scale: q('#dScaleP').value, owner: q('#dOwner').value, place: q('#dPlace').value, resp: q('#dResp').value, crea: q('#dCrea').value, contract: q('#dContract').value, logo });
        try {
          if (q('#dLogoDef').checked && logo) localStorage.setItem('voltix.defaultLogo', logo);
          else if (!q('#dLogoDef').checked && defLogo && defLogo === logo) localStorage.removeItem('voltix.defaultLogo');
        } catch (e) { this.toast('Não foi possível guardar a logo padrão (espaço do navegador cheio).'); }
        if (doc.groups) { const G = V.colGrid(doc), n = G ? G.n : 0; doc.groups = doc.groups.filter((g) => g.c0 <= n).map((g) => Object.assign(g, { c1: Math.min(g.c1, n) })); }
        this.markModified();
        this.onSelection();
      });
      const card = $('#modal .modal-card');
      card.style.width = 'min(680px, 94vw)';
      const q = (id) => card.querySelector(id);
      const showLogo = () => {
        q('#dLogoPrev').innerHTML = logo ? `<img src="${logo}" alt="logo">` : '<span>sem logo</span>';
        q('#dLogoDel').disabled = !logo;
        q('#dLogoDef').checked = !!logo && logo === defLogo;
      };
      showLogo();
      q('#dLogoBtn').onclick = () => q('#dLogoFile').click();
      q('#dLogoDel').onclick = () => { logo = ''; showLogo(); };
      q('#dLogoFile').onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try { logo = await this.readLogo(f); showLogo(); } catch (err) { alert('Não foi possível ler a imagem: ' + err.message); }
      };
      // aviso quando notas / documentos não cabem no espaço do carimbo
      const warn = (key, ta, w) => {
        const pg = V.PAGES[q('#dFmt').value];
        if (cover) { const F = V.capaFit(proj, q(ta).value); q(w).textContent = key === 'notes' && F.over ? `As notas têm ${F.lines.length} linhas e só cabem ${F.max} na capa.` : ''; return; }
        if (!pg || q('#dModel').value !== 'ufs') { q(w).textContent = ''; return; }
        const cols = q('#dCols') ? q('#dCols').value : undefined;
        const G = isEl ? V.colGrid({ page: { format: q('#dFmt').value, cols: cols === '' ? undefined : cols } }) : null;
        const F = V.stampFit(pg, key, q(ta).value, G);
        q(w).textContent = F.over ? `O texto tem ${F.lines.length} linhas no carimbo e só cabem ${F.max}; o resto fica cortado.` : '';
      };
      const upd = () => { warn('notes', '#dNotes', '#wNotes'); warn('refs', '#dRefs', '#wRefs'); };
      q('#dNotes').oninput = upd; q('#dRefs').oninput = upd; q('#dFmt').onchange = upd; q('#dModel').onchange = upd;
      upd();
      // o histórico abre depois de gravar o que já foi preenchido aqui
      q('#dRev').onclick = () => { card.querySelector('[data-ok]').click(); this.revisionsDialog(); };
      if (focus === 'revs') { q('#dRev').click(); return; }
      const target = { notes: '#dNotes', refs: '#dRefs', logo: '#dLogoBtn', owner: '#dOwner', crea: '#dCrea', resp: '#dResp', contract: '#dContract', title: '#dTitle', client: '#dClient', rev: '#dRev', scale: '#dScale', fl: '#dFl' }[focus];
      if (target) { const el = q(target); el.scrollIntoView({ block: 'center' }); el.focus(); if (el.select) el.select(); }
    },
    // lê a imagem da logo: SVG fica como está; PNG/JPG são reduzidos (máx. 1200×900, ou 600×300 se ficar pesada)
    readLogo(f) {
      return new Promise((res, rej) => {
        if (f.size > 8e6) { rej(new Error('arquivo muito grande (máx. 8 MB)')); return; }
        const r = new FileReader();
        r.onerror = () => rej(new Error('falha na leitura'));
        r.onload = () => {
          const url = r.result;
          if (f.type === 'image/svg+xml') { if (url.length > 400000) rej(new Error('SVG muito grande')); else res(url); return; }
          const im = new Image();
          im.onerror = () => rej(new Error('formato de imagem não reconhecido'));
          im.onload = () => {
            const shrink = (mw, mh) => {
              const k = Math.min(1, mw / im.naturalWidth, mh / im.naturalHeight);
              const cv = document.createElement('canvas');
              cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
              const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, cv.width, cv.height);
              return f.type === 'image/jpeg' ? cv.toDataURL('image/jpeg', 0.9) : cv.toDataURL('image/png');
            };
            const big = shrink(1200, 900);
            res(big.length <= 200000 ? big : shrink(600, 300));
          };
          im.src = url;
        };
        r.readAsDataURL(f);
      });
    },
    helpDialog() {
      const rows = [
        ['Clique na paleta + clique na folha', 'Inserir componente'], ['Arrastar a partir de um terminal', 'Desenhar fio'], ['W', 'Ferramenta fio'],
        ['Clique durante o fio', 'Criar canto'], ['Duplo clique / clique em terminal', 'Terminar o fio'], ['Botão direito (desenhando fio)', 'Desfazer o último trecho'],
        ['Clique à esquerda / à direita do eixo (simulando)', 'Girar a comutadora I-0-II para I / para II'],
        ['Propriedades → Forma do contato', 'Trocar entre NA, NF, NA+NF e comutador'],
        ['R / M', 'Girar / espelhar'], ['Del', 'Excluir'], ['Setas', 'Mover seleção'], ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'],
        ['Ctrl+C / X / V', 'Copiar / recortar / colar'], ['Roda do mouse', 'Zoom'], ['Botão do meio ou Espaço + arrastar', 'Mover a vista'],
        ['F', 'Ajustar tudo na tela'], ['F5 / F6 / F7 / F8', 'Simular / pausar / passo / editar'], ['Shift + clique na folha', 'Inserir várias vezes o mesmo componente'],
      ];
      this.modal(`<h2>Como usar o Voltix</h2>
        <p style="margin-top:0;color:#475569">Monte o esquema, nomeie os dispositivos e simule. Contatos, botões e relés com o <b>mesmo nome</b> funcionam juntos: a bobina <b>K1</b> aciona todos os contatos <b>K1</b> e o relé térmico <b>F2</b> abre o contato 95-96 <b>F2</b>.</p>
        <table>${rows.map(([k, v]) => `<tr><td><span class="kbd">${esc(k)}</span></td><td>${esc(v)}</td></tr>`).join('')}</table>
        <div class="actions"><button class="btn primary" data-close>Fechar</button></div>`);
    },
    aboutDialog() {
      this.modal(`<h2>Voltix</h2>
        <p>Editor e simulador de esquemas elétricos de comando e potência: alimentação, proteção, contatores, temporizadores, sinalização e motores.</p>
        <p style="color:#475569">Símbolos no estilo IEC 60617. A simulação é lógica: mostra continuidade, energização, intertravamentos e curtos-circuitos, sem calcular correntes reais.</p>
        <p style="color:#64748b;font-size:12px">Versão 1.0 · arquivos <b>.vtx</b> (JSON)</p>
        <div class="actions"><button class="btn primary" data-close>Fechar</button></div>`);
    },

    // ============ teclado ============
    bindKeys() {
      window.addEventListener('keydown', (e) => {
        const ed = this.cur;
        const inField = e.target.matches('input, textarea, select');
        if (e.key === ' ' && !inField) { ed.spaceDown = true; if (!e.repeat) ed.cv.style.cursor = 'grab'; e.preventDefault(); return; }
        if (!$('#modal').hidden) { if (e.key === 'Escape') $('#modal').hidden = true; return; }
        const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
        const fkeys = { F1: () => this.helpDialog(), F5: () => this.ed.startSim(), F6: () => this.ed.pauseSim(), F7: () => this.ed.stepSim(), F8: () => this.ed.stopSim() };
        if (fkeys[e.key] && !ctrl && !e.shiftKey) { e.preventDefault(); fkeys[e.key](); return; }
        if (ctrl) {
          const m = { n: () => this.newDoc(), o: () => this.open(), s: () => this.save(e.shiftKey), p: () => (this.outputDialog ? this.outputDialog('print') : this.print()) };
          if (m[k]) { e.preventDefault(); m[k](); return; }
          if (inField) return;
          const m2 = { z: () => ed.undo(), y: () => ed.redo(), c: () => ed.copy(), x: () => ed.cut(), v: () => ed.paste(), a: () => ed.selectAll() };
          if (m2[k]) { e.preventDefault(); m2[k](); }
          return;
        }
        if (inField) return;
        if (e.key === 'Escape') {
          this.closeMenus();
          if (ed.bus) ed.bus = null;
          else if (ed.wireDraw) { const fs = ed.wireDraw.fromSelect; ed.cancelWire(); if (fs) ed.setTool('select'); }
          else if (ed.tool !== 'select') ed.setTool('select');
          else { ed.sel.clear(); this.onSelection(); }
          return;
        }
        if (ed.mode !== 'edit') return;
        const arrows = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
        if (arrows[e.key] && ed.sel.size) { e.preventDefault(); ed.nudge(...arrows[e.key]); return; }
        const m = {
          delete: () => ed.deleteSel(), backspace: () => ed.deleteSel(), r: () => ed.rotateSel(e.shiftKey ? -1 : 1), m: () => ed.mirrorSel(),
          w: () => ed.setTool('wire'), t: () => ed.setTool('text'), f: () => ed.fitAll(), g: () => { ed.showGrid = !ed.showGrid; this.refreshToolbar(); },
          '+': () => ed.zoomAt(1.25, ed.W / 2, ed.H / 2), '=': () => ed.zoomAt(1.25, ed.W / 2, ed.H / 2), '-': () => ed.zoomAt(0.8, ed.W / 2, ed.H / 2),
          1: () => ed.zoomAt(1 / ed.view.z, ed.W / 2, ed.H / 2),
        };
        if (e.shiftKey && (k === 'v' || k === 'h')) { e.preventDefault(); ed.setTool(k === 'v' ? 'wire3v' : 'wire3h'); this.onStatus(); return; }
        if (m[k]) { e.preventDefault(); m[k](); this.onStatus(); }
      });
      window.addEventListener('keyup', (e) => {
        if (e.key === ' ') { this.cur.spaceDown = false; this.cur.cv.style.cursor = this.cur.tool === 'select' ? 'default' : 'crosshair'; }
      });
    },
  };

  window.addEventListener('DOMContentLoaded', () => App.init());
  V.App = App;
})();
