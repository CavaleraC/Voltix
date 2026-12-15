/* Voltix — ferramentas: coordenograma, verificação do projeto, treinamento com defeitos, numeração de fios,
 * régua de bornes, listas em Excel, revisões, SVG, alinhar/distribuir, localizar e substituir, biblioteca do usuário,
 * área de transferência entre projetos, paleta de comandos (Ctrl+K), histórico de versões, DXF de fundo e tags do CLP. */
(function () {
  const V = window.Voltix;
  const App = V.App;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (s) => parseFloat(String(s ?? '').replace(',', '.')) || 0;
  const fmt = (v, d = 2) => (isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: d }) : '—');
  const fA = (i) => (V.fmtA ? V.fmtA(i) : fmt(i, 1) + ' A');
  const fT = (t) => (!isFinite(t) ? 'não atua' : t < 1 ? fmt(t * 1000, 0) + ' ms' : fmt(t, 2) + ' s');
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const sheetsOf = (app) => app.project.sheets.filter((s) => !s.legend && !s.report && !s.cover);
  const pickFile = (accept, cb) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => { const f = i.files && i.files[0]; if (f) cb(f); };
    i.click();
  };
  const wideModal = (app, html, w) => { app.modal(html); $('#modal .modal-card').style.width = w || 'min(980px, 94vw)'; return $('#modal .modal-card'); };
  // sessão de simulação "silenciosa" para análises (não mexe na simulação da tela)
  const quietSim = (project, steps = 4) => {
    const sim = new V.Sim();
    sim.start(project);
    for (let i = 0; i < steps; i++) sim.step(0.05);
    return sim;
  };
  const phaseSys = (sim, c, k = 0) => {
    if (!sim.last) return null;
    const ps = [...(sim.last.pots.get(sim.last.uf.f(c.id + ':' + k)) || [])], p = ps.find(V.isPhase);
    return p ? V.sysKey(p) : null;
  };

  Object.assign(App, {
    // =====================================================================================
    // EXPORTAR / IMPRIMIR: escolha de folhas (e preto e branco na impressão) num só diálogo
    // =====================================================================================
    outputDialog(kind) {
      if (kind !== 'print' && this.ed.mode === 'sim') { this.toast('Pare a simulação antes de exportar (F8).'); return; }
      const nSheets = this.project.sheets.length + this.project.plcs.length, many = nSheets > 1;
      const cur = this.view === 'fbd' ? this.plcName : this.ed.doc.name;
      const T = { pdf: ['Exportar PDF', 'Exportar'], dxf: ['Exportar DXF para AutoCAD', 'Exportar'], print: ['Imprimir', 'Imprimir'] }[kind];
      const card = wideModal(this, `<h2>${T[0]}</h2>
        <div class="out-opts">
          <label class="chk"><input type="radio" name="outW" value="cur"${many ? '' : ' checked'}> Folha atual <span class="sub">(${esc(cur)})</span></label>
          <label class="chk"><input type="radio" name="outW" value="all"${many ? ' checked' : ''}${many ? '' : ' disabled'}> Todas as folhas <span class="sub">(${nSheets})</span></label>
          ${kind === 'print' ? `<label class="chk"><input type="checkbox" id="outBw"${this.plotCtb() ? ' checked' : ''}> Preto e branco, com as espessuras de plotagem</label>` : ''}
        </div>
        ${kind !== 'print' && !V.coverOf(this.project) ? `<label class="chk" id="outCvL"><input type="checkbox" id="outCv"${this.project.sheets.some((s) => s.page.format === 'A3L') ? ' checked' : ''}> Criar a capa do projeto <span class="sub">(vira FL.01 e as outras folhas são renumeradas)</span></label>` : ''}
        ${kind === 'dxf' ? '<div class="sub">Cada folha vira um layout pronto para plotar em A3.</div>' : kind === 'pdf' ? '<div class="sub">PDF vetorial com marcadores por folha e links nas referências cruzadas.</div>' : ''}
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>${T[1]}</button></div>`, 'min(460px, 94vw)');
      card.querySelector('[data-ok]').onclick = () => {
        const all = card.querySelector('input[name="outW"]:checked').value === 'all';
        const bw = card.querySelector('#outBw');
        if (bw) { try { localStorage.setItem('voltix.plotCtb', bw.checked ? '1' : '0'); } catch (e) { /* sem acesso */ } }
        const cv = card.querySelector('#outCv');
        $('#modal').hidden = true;
        if (cv && cv.checked && all) this.addCover(false);
        if (kind === 'pdf') this.exportPdf(all);
        else if (kind === 'dxf') this.exportDxf(all);
        else if (all) this.printAll(); else this.print();
      };
      const cvL = card.querySelector('#outCvL'), sync = () => { if (cvL) cvL.hidden = card.querySelector('input[name="outW"]:checked').value !== 'all'; };
      card.querySelectorAll('input[name="outW"]').forEach((i) => (i.onchange = sync)); sync();
      const ok = card.querySelector('[data-ok]');
      setTimeout(() => ok.focus(), 0);
    },
    // arquivos recentes = última cópia de cada nome no histórico de versões do navegador
    async refreshRecent() {
      if (!window.indexedDB) return;
      try {
        const seen = new Set(), out = [];
        for (const v of await this.listVersions()) {
          if (/^sem título/i.test(v.name) || seen.has(v.name)) continue;
          seen.add(v.name); out.push(v);
          if (out.length >= 6) break;
        }
        this._recent = out;
      } catch (e) { /* histórico indisponível */ }
    },
    openRecent(v) {
      if (!this.confirmDiscard()) return;
      if (this.modified) this.snapshotVersion('antes de abrir outro projeto');
      this.loadProject(JSON.parse(v.data));
      this.fileName = v.name; this.fileHandle = null; this.modified = false; this.updateTitle(); this.autosave();
      this.toast(`Aberto ${v.name} (cópia de ${new Date(v.t).toLocaleString('pt-BR')}). Use Salvar como para gravar no disco.`);
    },

    // =====================================================================================
    // COORDENOGRAMA (tempo × corrente): relés 50/51, disjuntores termomagnéticos e fusíveis HH
    // =====================================================================================
    coordData() {
      const P = this.project, base = quietSim(P), S = base.S, comps = base.doc.comps;
      const vllOf = (sys) => (sys && (V.vlGet(S, sys) || {}).vll) || 0;
      const devs = [];
      const firstTcSys = (() => { const t = comps.find((c) => c.type === 'tc' || c.type === 'tc_tor'); return t ? phaseSys(base, t, 0) : null; })();
      for (const c of comps) {
        const d = V.defs[c.type];
        if (!d) continue;
        if (c.type === 'rele_f') {
          const F = c.props, fs = new Set(F.funcs || []);
          if (!fs.has('51') && !fs.has('50')) continue;
          const set = (k) => { const x = parseFloat(String(F[k] ?? '').replace(',', '.')); return Number.isFinite(x) ? x : num(V.REL_DEF[k]); };
          const R = S.relay && S.relay[F.name], vn = R && R.meas && R.meas.vn;
          const sys = firstTcSys;
          devs.push({
            id: c.id, name: F.name, kind: 'Relé', sys, vll: vn ? vn * Math.sqrt(3) : vllOf(sys),
            pick: fs.has('51') ? set('p51') : set('p50'),
            info: [fs.has('51') ? `51: Is ${fmt(set('p51'))} A, ${F.c51 || V.REL_DEF.c51}, TMS ${fmt(set('k51'))}` : '', fs.has('50') ? `50: ${fmt(set('p50'))} A em ${fmt(set('t50'))} s` : ''].filter(Boolean).join(' · '),
            t: (I) => Math.min(fs.has('51') && I > set('p51') * 1.05 ? V.Curves.iec(F.c51 || V.REL_DEF.c51, set('k51'), I / set('p51')) : Infinity, fs.has('50') && I > set('p50') ? Math.max(0.02, set('t50')) : Infinity),
          });
        } else if (d.dtmCurve) {
          const In = num(c.props.In), cv = c.props.curve || 'C', sys = phaseSys(base, c, 0);
          if (!In) continue;
          devs.push({ id: c.id, name: c.props.name, kind: 'Disjuntor', sys, vll: vllOf(sys), pick: 1.13 * In, info: `In ${fmt(In)} A, curva ${cv} (magnético ${V.Curves.mag(cv)}×In)`, t: (I) => V.Curves.dtm(cv, I / In) });
        } else if (d.hhCurve) {
          const In = num(c.props.In), sys = phaseSys(base, c, 0);
          if (!In) continue;
          devs.push({ id: c.id, name: c.props.name, kind: 'Fusível HH', sys, vll: vllOf(sys), pick: 2.5 * In, info: `In ${fmt(In, 1)} A`, t: (I) => V.Curves.hh(I / In) });
        }
      }
      // corrente de carga em cada dispositivo (regime) e corrente de cada falta através deles
      const load = {};
      for (const dv of devs) load[dv.id] = (S.brI && S.brI[dv.id] && S.brI[dv.id].Imax) || (S.relay && S.relay[dv.name] && S.relay[dv.name].meas && S.relay[dv.name].meas.Imax) || 0;
      const faults = [];
      for (const f of comps.filter((c) => c.type === 'falta')) {
        const sim = quietSim(P, 3);
        V.dev(sim.S, sim.doc.comps.find((c) => c.id === f.id)).fault = true;
        sim.step(0.001);
        const cur = sim.S.cur[f.id];
        if (!cur || !cur.Ik) continue;
        const thru = {};
        for (const dv of devs) {
          const b = sim.S.brI && sim.S.brI[dv.id];
          let I = b ? b.Imax : 0;
          if (dv.kind === 'Relé') { const R = sim.S.relay && sim.S.relay[dv.name]; I = R && R.meas ? R.meas.Imax : 0; }
          thru[dv.id] = I;
        }
        const sys = phaseSys(sim, f, ['L1', 'L2', 'L3'].indexOf((f.props.fase1 || 'L1')) >= 0 && f.props.tipo === 'fase-terra' ? ['L1', 'L2', 'L3'].indexOf(f.props.fase1) : 0) || phaseSys(base, f, 0);
        faults.push({ id: f.id, name: f.props.name, tipo: f.props.tipo || 'trifásica', Ik: cur.Ik, Ik3: cur.Ik3, sys, vll: vllOf(sys) || vllOf(phaseSys(base, f, 0)), thru });
      }
      const systems = [...new Set([...devs, ...faults].map((x) => x.sys).filter(Boolean))].map((s) => ({ sys: s, vll: vllOf(s) })).filter((x) => x.vll);
      return { devs, faults, load, systems };
    },
    coordDialog() {
      let D;
      try { D = this.coordData(); } catch (e) { console.error(e); this.toast('Não foi possível analisar o circuito: ' + e.message); return; }
      if (!D.devs.length) { this.toast('Nenhum relé (50/51), disjuntor termomagnético ou fusível HH no projeto.'); return; }
      const sysOpts = D.systems.sort((a, b) => b.vll - a.vll);
      const card = wideModal(this, `<h2>Coordenograma — tempo × corrente</h2>
        <div class="sub">Curvas dos dispositivos de proteção com as correntes de falta calculadas pela rede (fonte + transformadores + cabos) e a corrente de carga.</div>
        ${sysOpts.length > 1 ? `<label>Correntes referidas à tensão de</label><select id="coBase">${sysOpts.map((s, i) => `<option value="${i}">${esc(s.sys)} — ${V.fmtVolt(s.vll)}</option>`).join('')}</select>` : ''}
        <canvas id="coCv" width="940" height="520" style="width:100%;border:1px solid #d0d5dc;border-radius:6px;background:#fff"></canvas>
        <div id="coTab"></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" id="coPng">Salvar imagem PNG</button><button class="btn primary" data-close>Fechar</button></div>`);
      const draw = () => {
        const b = sysOpts.length ? sysOpts[+(card.querySelector('#coBase') || { value: 0 }).value || 0] : null;
        const ref = (I, vll) => (b && vll ? (I * vll) / b.vll : I);
        this.drawCoord(card.querySelector('#coCv'), D, ref);
        // tabela de seletividade
        let h = '<label>Dispositivos</label><table class="io"><tr><th>Dispositivo</th><th>Ajuste</th><th>Corrente de carga</th></tr>';
        for (const dv of D.devs) h += `<tr><td><b>${esc(dv.name)}</b> · ${dv.kind}</td><td>${esc(dv.info)}</td><td>${D.load[dv.id] ? fA(D.load[dv.id]) : '—'}</td></tr>`;
        h += '</table>';
        for (const f of D.faults) {
          const rows = D.devs.map((dv) => ({ dv, I: f.thru[dv.id] || 0 })).filter((r) => r.I > 0.01).map((r) => Object.assign(r, { t: r.dv.t(r.I) })).sort((a, b2) => a.t - b2.t);
          h += `<label>Falta ${esc(f.name)} (${esc(f.tipo)}) — ${fA(f.Ik)}${f.vll ? ' em ' + V.fmtVolt(f.vll) : ''}</label>`;
          if (!rows.length) { h += '<div class="note">Nenhum dispositivo enxerga esta falta (verifique se está energizada).</div>'; continue; }
          h += '<table class="io"><tr><th>Ordem</th><th>Dispositivo</th><th>Corrente vista</th><th>Tempo de atuação</th></tr>';
          rows.forEach((r, i) => { h += `<tr class="${i === 0 && isFinite(r.t) ? 'on' : ''}"><td>${isFinite(r.t) ? i + 1 + 'º' : '—'}</td><td>${esc(r.dv.name)}</td><td>${fA(r.I)}</td><td>${fT(r.t)}</td></tr>`; });
          h += '</table>';
          const ok = rows.filter((r) => isFinite(r.t));
          if (ok.length > 1 && ok[1].t - ok[0].t < 0.2) h += `<div class="note warn">Intervalo de coordenação entre ${esc(ok[0].dv.name)} e ${esc(ok[1].dv.name)} é de ${fT(ok[1].t - ok[0].t)} (recomendado ≥ 200 ms entre relés; para fusível/disjuntor de baixa tensão, observe a margem nas curvas).</div>`;
        }
        if (!D.faults.length) h += '<div class="note">Insira um <b>Ponto de falta</b> no circuito para ver as correntes de curto e a ordem de atuação.</div>';
        card.querySelector('#coTab').innerHTML = h;
      };
      const sel = card.querySelector('#coBase');
      if (sel) sel.onchange = draw;
      card.querySelector('#coPng').onclick = () => card.querySelector('#coCv').toBlob((bl) => this.download(bl, 'coordenograma.png'));
      draw();
    },
    drawCoord(cv, D, ref) {
      const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
      const L = 64, R = W - 16, T = 14, B = H - 40;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      const curr = [];
      for (const dv of D.devs) { curr.push(ref(dv.pick, dv.vll)); if (D.load[dv.id]) curr.push(ref(D.load[dv.id], dv.vll)); }
      for (const f of D.faults) curr.push(ref(f.Ik, f.vll));
      const lo = Math.pow(10, Math.floor(Math.log10(Math.max(0.1, Math.min(...curr) * 0.5))));
      const hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...curr) * 2)));
      const t0 = 0.01, t1 = 1000;
      const X = (I) => L + ((Math.log10(I) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (R - L);
      const Y = (t) => B - ((Math.log10(Math.max(t0, Math.min(t1, t))) - Math.log10(t0)) / (Math.log10(t1) - Math.log10(t0))) * (B - T);
      // grade logarítmica
      ctx.font = '11px sans-serif'; ctx.lineWidth = 1;
      for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e++) {
        for (let m = 1; m < 10; m++) {
          const I = m * Math.pow(10, e);
          if (I > hi * 1.0001) break;
          ctx.strokeStyle = m === 1 ? '#cbd5e1' : '#eef2f7';
          ctx.beginPath(); ctx.moveTo(X(I), T); ctx.lineTo(X(I), B); ctx.stroke();
        }
        ctx.fillStyle = '#475569'; ctx.textAlign = 'center';
        ctx.fillText(fmt(Math.pow(10, e), 1), X(Math.pow(10, e)), B + 14);
      }
      for (let e = -2; e <= 3; e++) {
        for (let m = 1; m < 10; m++) {
          const t = m * Math.pow(10, e);
          if (t > t1) break;
          ctx.strokeStyle = m === 1 ? '#cbd5e1' : '#eef2f7';
          ctx.beginPath(); ctx.moveTo(L, Y(t)); ctx.lineTo(R, Y(t)); ctx.stroke();
        }
        ctx.fillStyle = '#475569'; ctx.textAlign = 'right';
        ctx.fillText(fmt(Math.pow(10, e), 2) + ' s', L - 4, Y(Math.pow(10, e)) + 4);
      }
      ctx.strokeStyle = '#334155'; ctx.strokeRect(L, T, R - L, B - T);
      ctx.fillStyle = '#334155'; ctx.textAlign = 'center'; ctx.fillText('Corrente (A)', (L + R) / 2, H - 8);
      // faltas e cargas
      ctx.setLineDash([6, 4]);
      for (const f of D.faults) {
        const x = X(ref(f.Ik, f.vll));
        ctx.strokeStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
        ctx.save(); ctx.translate(x - 4, T + 6); ctx.rotate(-Math.PI / 2); ctx.fillStyle = '#dc2626'; ctx.textAlign = 'right';
        ctx.fillText(`${f.name} ${fA(f.Ik)}`, 0, 0); ctx.restore();
      }
      ctx.setLineDash([2, 4]);
      for (const dv of D.devs) {
        if (!D.load[dv.id]) continue;
        const x = X(ref(D.load[dv.id], dv.vll));
        ctx.strokeStyle = '#16a34a'; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, B); ctx.stroke();
      }
      ctx.setLineDash([]);
      // curvas
      const COL = ['#1d4ed8', '#c2185b', '#00838f', '#d99a00', '#7c3aed', '#0f766e', '#b45309', '#334155'];
      D.devs.forEach((dv, i) => {
        ctx.strokeStyle = COL[i % COL.length]; ctx.lineWidth = 2.2; ctx.beginPath();
        let started = false, last = null;
        for (let k = 0; k <= 400; k++) {
          const Ir = lo * Math.pow(hi / lo, k / 400);
          const I = dv.vll && ref(1, dv.vll) ? Ir / ref(1, dv.vll) : Ir, t = dv.t(I);
          if (!isFinite(t) || t > t1) { started = false; continue; }
          const p = [X(Ir), Y(t)];
          if (!started) { ctx.moveTo(...p); started = true; } else ctx.lineTo(...p);
          last = p;
        }
        ctx.stroke(); ctx.lineWidth = 1;
        // legenda
        const ly = T + 14 + i * 15;
        ctx.fillStyle = COL[i % COL.length]; ctx.fillRect(R - 210, ly - 8, 14, 4);
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'left'; ctx.fillText(`${dv.name} (${dv.kind})`, R - 190, ly - 3);
        void last;
      });
      ctx.fillStyle = '#16a34a'; ctx.textAlign = 'left'; ctx.fillText('— — corrente de carga', L + 6, B - 8);
      ctx.fillStyle = '#dc2626'; ctx.fillText('— — corrente de falta', L + 150, B - 8);
    },

    // =====================================================================================
    // VERIFICAR PROJETO
    // =====================================================================================
    verifyProject() {
      const P = this.project, issues = [];
      const add = (kind, msg, sheet, ids) => issues.push({ kind, msg, sheet, ids: ids || [] });
      const sheets = sheetsOf(this);
      const where = new Map();
      for (const s of sheets) for (const c of s.comps) where.set(c.id, s);
      // desenho: sobreposições, TC aberto, para-raios sem terra
      for (const s of sheets) {
        const r = this.findOverlaps(Object.assign({}, s, { comps: s.comps.filter((c) => !(c.type === 'text' && c.props.wno)) }));
        if (r.n) {
          const nc = r.n - (r.nt || 0);
          add('Desenho', [nc && `${nc} sobreposição(ões) de componentes${r.nb ? ` (${r.nb} cruzando grupo de colunas)` : ''}`, r.nt && `${r.nt} texto(s) encavalado(s): ${r.texts.slice(0, 3).map((o) => `${o.str.slice(0, 24)} × ${o.with}`).join('; ')}${r.nt > 3 ? '…' : ''}`].filter(Boolean).join(' · '), s, [...r.hit]);
        }
        const topo = V.buildTopo(s);
        for (const c of s.comps) {
          const conn = (i) => { const t = V.termsOf(c)[i]; return t && topo.connected.has(V.key(t.x, t.y)); };
          if (c.type === 'tc' || c.type === 'tc_tor') {
            const ts = V.termsOf(c), first = c.type === 'tc' ? 2 : ts.length - 2;
            if (ts.slice(first).some((t) => !topo.connected.has(V.key(t.x, t.y)))) add('Segurança', `${c.props.name || 'TC'}: secundário aberto (ligue ou curte os bornes S)`, s, [c.id]);
          }
          if (c.type === 'pr' && !conn(1)) add('Segurança', `${c.props.name || 'Para-raios'}: borne de terra não ligado`, s, [c.id]);
        }
      }
      // nomes duplicados e referências
      const masterKind = (d) => {
        if (!d || d.uniOf || d.relayPart || d.netLabel || d.noName || d.family || d.fbd || d.plcCard || d.cbCoil || /^km\d/.test(d.type)) return null;
        if (d.coil) return 'bobina';
        if (d.cb52 || d.sec89 || (d.protect && !d.family) || d.breaker) return 'disjuntor/proteção';
        if (d.type === 'thermal3') return 'relé térmico';
        if (d.motor3 || d.trafoP || d.isSource) return null;
        return null;
      };
      const all = sheets.flatMap((s) => s.comps.map((c) => ({ c, s, d: V.defs[c.type] })));
      const byName = new Map();
      for (const e of all) {
        const k = masterKind(e.d), nm = (e.c.props.name || '').trim();
        if (!k || !nm) continue;
        if (!byName.has(nm)) byName.set(nm, []);
        byName.get(nm).push(e);
      }
      for (const [nm, list] of byName) if (list.length > 1) add('Nomes', `"${nm}" usado em ${list.length} elementos (${[...new Set(list.map((e) => e.d.name))].slice(0, 3).join(', ')})`, list[0].s, list.map((e) => e.c.id));
      const isContact = (d) => d && (d.family || /^km\d/.test(d.type)) && ['coil', 'timer', 'thermal', 'breaker'].includes(d.link);
      const masterOk = { coil: (d) => d.coil, timer: (d) => d.coil, thermal: (d) => d.type === 'thermal3', breaker: (d) => (d.protect && !d.family) || d.cb52 || d.sec89 || d.breaker };
      for (const e of all) {
        const nm = (e.c.props.name || '').trim();
        if (isContact(e.d)) {
          if (!nm) { add('Referências', `Contato sem nome (${e.d.name})`, e.s, [e.c.id]); continue; }
          if (!all.some((m) => m.c.props.name === nm && masterOk[e.d.link](m.d) && !isContact(m.d))) add('Referências', `Contato ${nm} (${e.d.name}): não existe ${e.d.link === 'breaker' ? 'disjuntor' : e.d.link === 'thermal' ? 'relé térmico' : 'bobina'} com esse nome`, e.s, [e.c.id]);
        }
        if (e.d && e.d.uniOf && nm && !all.some((m) => m.c.props.name === nm && !m.d.uniOf && (e.d.uniOf === 'cb' ? m.d.breaker : m.d.sec89))) add('Referências', `${nm} (unifilar): não existe ${e.d.uniOf === 'cb' ? 'disjuntor' : 'seccionadora'} trifilar com esse nome (opera sozinho)`, e.s, [e.c.id]);
        if (e.d && e.d.coil && !e.d.cbCoil && nm && !all.some((m) => m.c.props.name === nm && isContact(m.d))) add('Referências', `Bobina ${nm}: nenhum contato usa esta bobina`, e.s, [e.c.id]);
      }
      // análise elétrica (fontes, TC × relé)
      let sim = null;
      try { sim = quietSim(P, 2); } catch (e) { add('Simulação', 'Não foi possível analisar o circuito: ' + e.message, sheets[0], []); }
      if (sim && sim.last) {
        const uf = sim.last.uf;
        for (const box of sim.doc.comps.filter((c) => c.type === 'rele_c')) {
          const L = V.relLayout(box.props), inom = num(box.props.inom) || 5;
          const roots = new Set(L.idx.il.flat().map((i) => uf.f(box.id + ':' + i)));
          for (const t of sim.doc.comps) {
            const d = V.defs[t.type];
            if (!d || !d.ctSec) continue;
            if (!d.ctSec(t).flat().some((k) => roots.has(uf.f(t.id + ':' + k)))) continue;
            const info = V.tcInfo(t.props), is = info.is || num(String(info.ratio || '').split('/')[1]);
            if (is && Math.abs(is - inom) > 0.01) add('Proteção', `${t.props.name}: secundário ${fmt(is)} A ligado ao relé ${box.props.name} de entrada ${fmt(inom)} A`, where.get(t.id), [t.id, box.id]);
          }
        }
        // fonte sem proteção: o condutor que sai da fonte chega direto numa carga
        const wuf = new V.UF();
        for (const [a, b] of sim.topo.unions) wuf.u(a, b);
        const members = new Map();
        for (const c of sim.doc.comps) {
          const d = V.defs[c.type];
          if (!d || !d.terms) continue;
          V.termsOf(c).forEach((t) => { const r = wuf.f(t.node); if (!members.has(r)) members.set(r, []); members.get(r).push({ c, d, i: t.i }); });
        }
        const isProt = (d) => d.protect || d.breaker || d.hhCurve || d.dtmCurve || d.type === 'thermal3';
        const isLoad = (d) => !isProt(d) && (d.motor3 || d.loadCur || (d.loads && !d.plcCard && !d.relayPart && !d.isSource && !d.trafoP && d.type !== 'tp' && d.type !== 'trafo'));
        for (const src of sim.doc.comps) {
          const d = V.defs[src.type];
          if (!d || !d.isSource) continue;
          const m = d.sources(src, sim.S) || {};
          const bad = new Set(), hasProt = { v: false };
          for (const i in m) {
            if (!m[i] || !V.isPhase(m[i]) && !/^\+/.test(m[i])) continue;
            const list = members.get(wuf.f(src.id + ':' + i)) || [];
            for (const x of list) { if (x.c.id === src.id) continue; if (isProt(x.d)) hasProt.v = true; else if (isLoad(x.d)) bad.add(x.c); }
          }
          for (const c of bad) add('Proteção', `${c.props.name || V.defs[c.type].name}: ligado direto à fonte ${src.props.sys || src.props.name || V.defs[src.type].name}, sem disjuntor ou fusível`, where.get(c.id), [c.id, src.id]);
        }
        if (sim.S.halt) add('Simulação', sim.S.halt, sheets[0], []);
      }
      return issues;
    },
    verifyDialog() {
      const issues = this.verifyProject();
      const kinds = [...new Set(issues.map((i) => i.kind))];
      const card = wideModal(this, `<h2>Verificar projeto</h2>
        ${issues.length ? `<div class="sub">${issues.length} ponto(s) para revisar em ${new Set(issues.map((i) => i.sheet && i.sheet.id)).size} folha(s).</div>` : '<div class="note ok">Nenhum problema encontrado: nomes, referências, TCs, fontes e desenho conferidos.</div>'}
        ${kinds.map((k) => `<label>${esc(k)}</label><table class="io">${issues.map((it, n) => (it.kind === k ? `<tr><td>${esc(it.msg)}</td><td>${esc(it.sheet ? it.sheet.name : '')}</td><td>${it.sheet ? `<button class="btn" data-go="${n}">Mostrar</button>` : ''}</td></tr>` : '')).join('')}</table>`).join('')}
        <div class="sub">Verificações: sobreposições; TC com secundário aberto; para-raios sem terra; nomes duplicados; bobina sem contatos; contato sem bobina/disjuntor; símbolo unifilar sem equipamento; TC com secundário diferente da entrada do relé; carga ligada direto à fonte sem proteção.</div>
        <div class="row" style="justify-content:flex-end"><button class="btn primary" data-close>Fechar</button></div>`, 'min(820px, 94vw)');
      card.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { const it = issues[+b.dataset.go]; $('#modal').hidden = true; this.goTo(it.sheet, it.ids); }));
    },
    goTo(sheet, ids) {
      if (this.ed.mode === 'sim') this.ed.stopSim();
      if (this.view !== 'el' || this.sheetId !== sheet.id) this.showView('el', sheet.id);
      this.ed.sel = new Set(ids.filter((id) => sheet.comps.some((c) => c.id === id) || sheet.wires.some((w) => w.id === id)));
      this.onSelection();
      const objs = this.ed.selected();
      if (objs.length) {
        const bx = objs.map((o) => (o.pts ? [Math.min(...o.pts.map((p) => p[0])), Math.min(...o.pts.map((p) => p[1])), Math.max(...o.pts.map((p) => p[0])), Math.max(...o.pts.map((p) => p[1]))] : V.boxOf(o)));
        const cx = (Math.min(...bx.map((b) => b[0])) + Math.max(...bx.map((b) => b[2]))) / 2, cy = (Math.min(...bx.map((b) => b[1])) + Math.max(...bx.map((b) => b[3]))) / 2;
        const ed = this.ed;
        ed.view.x = cx - ed.W / 2 / ed.view.z; ed.view.y = cy - ed.H / 2 / ed.view.z;
      }
    },

    // =====================================================================================
    // MODO TREINAMENTO (defeitos ocultos)
    // =====================================================================================
    trainingDialog() {
      const T = V.training;
      const reveal = T && T.on ? T.list.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.label)}</td><td>${esc(x.where)}</td><td><button class="btn" data-go="${i}">Mostrar</button></td></tr>`).join('') : '';
      const card = wideModal(this, `<h2>Treinamento — localizar defeitos</h2>
        <div class="sub">O Voltix sorteia defeitos ocultos no circuito e inicia a simulação. Encontre-os observando o que não funciona e as cores dos condutores, como numa bancada.</div>
        ${T && T.on ? `<div class="note warn">Treinamento em andamento: <b>${T.list.length} defeito(s)</b> oculto(s).</div>` : ''}
        <div class="grid2">
          <div><label>Quantidade de defeitos</label><select id="trN"><option>1</option><option selected>2</option><option>3</option></select></div>
          <div><label>Tipos</label>
            <label class="chk"><input type="checkbox" id="trW" checked> Fio rompido</label>
            <label class="chk"><input type="checkbox" id="trC" checked> Bobina queimada</label>
            <label class="chk"><input type="checkbox" id="trS" checked> Contato colado (NA que não abre)</label></div>
        </div>
        <div class="row"><button class="btn primary" id="trGo">Sortear defeitos e simular</button>${T && T.on ? '<button class="btn" id="trRev">Revelar defeitos</button><button class="btn danger" id="trEnd">Encerrar treinamento</button>' : ''}</div>
        <div id="trList">${T && T.shown ? `<table class="io">${reveal}</table>` : ''}</div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`, 'min(640px, 94vw)');
      const bindGo = () => card.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { const x = V.training.list[+b.dataset.go]; $('#modal').hidden = true; this.goTo(x.sheet, [x.id]); }));
      bindGo();
      card.querySelector('#trGo').onclick = () => {
        const n = +card.querySelector('#trN').value, kinds = [];
        if (card.querySelector('#trW').checked) kinds.push('wire');
        if (card.querySelector('#trC').checked) kinds.push('coil');
        if (card.querySelector('#trS').checked) kinds.push('stuck');
        if (!kinds.length) { this.toast('Escolha ao menos um tipo de defeito.'); return; }
        const r = this.startTraining(n, kinds);
        if (!r) return;
        $('#modal').hidden = true;
        this.toast(`Treinamento iniciado: ${r} defeito(s) oculto(s). Bons testes!`);
      };
      const rev = card.querySelector('#trRev');
      if (rev) rev.onclick = () => { V.training.shown = true; card.querySelector('#trList').innerHTML = `<table class="io">${V.training.list.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.label)}</td><td>${esc(x.where)}</td><td><button class="btn" data-go="${i}">Mostrar</button></td></tr>`).join('')}</table>`; bindGo(); };
      const end = card.querySelector('#trEnd');
      if (end) end.onclick = () => { V.training = null; if (this.ed.mode === 'sim') this.ed.stopSim(); $('#modal').hidden = true; this.toast('Treinamento encerrado: circuito sem defeitos.'); };
    },
    startTraining(n, kinds) {
      const sheets = sheetsOf(this), cand = { wire: [], coil: [], stuck: [] };
      for (const s of sheets) {
        for (const w of s.wires) if (!w.trip && w.pts.length >= 2) cand.wire.push({ kind: 'wire', id: w.id, sheet: s, label: 'Fio rompido', where: V.addrOf(s, w.pts[0][0]) });
        for (const c of s.comps) {
          const d = V.defs[c.type];
          if (!d || !c.props.name) continue;
          if (d.coil && !d.cbCoil && d.loads) cand.coil.push({ kind: 'coil', id: c.id, sheet: s, label: `Bobina ${c.props.name} queimada`, where: V.addrOf(s, c.x) });
          if (((d.family && (d.link === 'coil' || d.link === 'timer') && (d.form === 'no' || d.form === 'nonc' || d.form === 'co')) || /^km\d/.test(c.type))) cand.stuck.push({ kind: 'stuck', id: c.id, sheet: s, label: `Contato ${c.props.name} colado`, where: V.addrOf(s, c.x) });
        }
      }
      const pool = kinds.filter((k) => cand[k].length);
      if (!pool.length) { this.toast('O projeto não tem fios, bobinas ou contatos para sortear defeitos.'); return 0; }
      const T = { on: true, wire: new Set(), coil: new Set(), stuck: new Set(), list: [], shown: false };
      for (let i = 0; i < n; i++) {
        const k = pool[Math.floor(Math.random() * pool.length)], arr = cand[k].filter((x) => !T[k].has(x.id));
        if (!arr.length) continue;
        const x = arr[Math.floor(Math.random() * arr.length)];
        T[k].add(x.id); T.list.push(x);
      }
      V.training = T;
      if (this.ed.mode === 'sim') this.ed.stopSim();
      this.ed.startSim();
      return T.list.length;
    },

    // =====================================================================================
    // NUMERAÇÃO DE FIOS (folha-coluna-sequência)
    // =====================================================================================
    netsOf(sheet) {
      const topo = V.buildTopo(sheet), uf = new V.UF();
      for (const [a, b] of topo.unions) uf.u(a, b);
      const nets = new Map();
      for (const w of sheet.wires) {
        if (w.trip) continue;
        const r = uf.f(w.id);
        if (!nets.has(r)) nets.set(r, { wires: [], terms: [] });
        nets.get(r).wires.push(w);
      }
      for (const c of sheet.comps) {
        const d = V.defs[c.type];
        if (!d || !d.terms) continue;
        for (const t of V.termsOf(c)) { const n = nets.get(uf.f(t.node)); if (n) n.terms.push({ c, d, t }); }
      }
      return [...nets.values()];
    },
    numberWires(all) {
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação para numerar os fios (F8).'); return; }
      const sheets = all ? sheetsOf(this) : [this.curSheet()];
      this.ed.checkpoint();
      let count = 0;
      for (const s of sheets) {
        s.comps = s.comps.filter((c) => !(c.type === 'text' && c.props.wno));
        for (const w of s.wires) delete w.num;
        const G = V.colGrid(s), tag = V.sheetTag(s);
        const nets = this.netsOf(s).filter((n) => !n.terms.some((x) => x.d.netLabel));
        const segs = (n) => n.wires.flatMap((w) => w.pts.slice(1).map((p, i) => [w.pts[i], p, w]));
        const info = nets.map((n) => {
          const pts = n.wires.flatMap((w) => w.pts);
          const x = Math.min(...pts.map((p) => p[0])), y = Math.min(...pts.map((p) => p[1]));
          return { n, col: G ? V.colAt(G, x) : 0, x, y };
        }).sort((a, b) => a.col - b.col || a.y - b.y || a.x - b.x);
        const seq = {};
        for (const it of info) {
          seq[it.col] = (seq[it.col] || 0) + 1;
          const label = G ? `${tag}-${it.col}-${seq[it.col]}` : `${tag}-${seq[it.col]}`;
          for (const w of it.n.wires) w.num = label;
          // rótulo no trecho mais longo (horizontal: acima; vertical: ao lado)
          const sg = segs(it.n).map(([a, b]) => ({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]), h: a[1] === b[1] })).sort((p, q) => (q.h - p.h) * 15 + q.len - p.len)[0];
          if (!sg) continue;
          const mx = (sg.a[0] + sg.b[0]) / 2, my = (sg.a[1] + sg.b[1]) / 2;
          const x = sg.h ? mx - label.length * 2 : mx + 3, y = sg.h ? my - 5 : my;
          s.comps.push({ id: V.uid('c'), type: 'text', x: Math.round(x), y: Math.round(y), rot: 0, mirror: false, props: { name: '', text: label, size: 7, wno: true } });
          count++;
        }
      }
      this.ed.topo = V.buildTopo(this.ed.doc);
      this.ed.changed();
      this.markModified();
      this.toast(`${count} fio(s) numerado(s) no padrão folha-coluna-sequência${all ? ' em todas as folhas' : ''}.`);
    },
    clearWireNumbers() {
      this.ed.checkpoint();
      for (const s of this.project.sheets) { s.comps = s.comps.filter((c) => !(c.type === 'text' && c.props.wno)); for (const w of s.wires) delete w.num; }
      this.ed.changed(); this.markModified();
      this.toast('Numeração de fios removida.');
    },

    // =====================================================================================
    // RÉGUA DE BORNES, LISTA DE FIOS E CABOS
    // =====================================================================================
    endpointName(x) {
      if (x.d.netLabel) return '→ ' + (x.c.props.name || '') + (x.c.props.ref ? ' (' + x.c.props.ref + ')' : '');
      const nm = x.c.props.name || (x.d.isSource ? x.c.props.sys || 'Fonte' : x.d.name);
      return nm + (x.t.label ? ':' + x.t.label : '');
    },
    terminalRows() {
      const rows = [];
      for (const s of sheetsOf(this)) {
        const nets = this.netsOf(s);
        const netOf = new Map();
        for (const n of nets) for (const x of n.terms) netOf.set(x.c.id + ':' + x.t.i, n);
        for (const c of s.comps.filter((x) => x.type === 'borne')) {
          const nm = String(c.props.name || '').trim();
          const m = nm.match(/^(.*?)[:.\-/](\w+)$/), strip = m ? m[1] : nm, no = m ? m[2] : '';
          const side = (i) => {
            const n = netOf.get(c.id + ':' + i);
            if (!n) return { wire: '', dest: '' };
            return { wire: (n.wires[0] && n.wires[0].num) || '', dest: n.terms.filter((x) => x.c.id !== c.id).map((x) => this.endpointName(x)).join(', ') };
          };
          const a = side(0), b = side(1);
          rows.push({ strip: strip || 'X', no: no || nm, wa: a.wire, da: a.dest, wb: b.wire, db: b.dest, sheet: V.addrOf(s, c.x) });
        }
      }
      return rows.sort((p, q) => p.strip.localeCompare(q.strip, 'pt', { numeric: true }) || String(p.no).localeCompare(String(q.no), 'pt', { numeric: true }));
    },
    wireRows() {
      const rows = [];
      for (const s of sheetsOf(this)) {
        for (const n of this.netsOf(s)) {
          if (!n.terms.length) continue;
          const ends = n.terms.filter((x) => x.c.type !== 'text').map((x) => this.endpointName(x));
          rows.push({ num: (n.wires[0] && n.wires[0].num) || '', sheet: V.addrOf(s, Math.min(...n.wires.flatMap((w) => w.pts.map((p) => p[0])))), from: ends[0] || '', to: ends.slice(1).join(', ') });
        }
      }
      return rows.sort((a, b) => a.num.localeCompare(b.num, 'pt', { numeric: true }) || a.sheet.localeCompare(b.sheet, 'pt', { numeric: true }));
    },
    cableRows() {
      const rows = [];
      let sim = null;
      try { sim = quietSim(this.project, 3); } catch (e) { /* sem cálculo */ }
      for (const s of sheetsOf(this)) for (const c of s.comps) {
        if (c.type !== 'cabo3') continue;
        const P = c.props, b = sim && sim.S.brI && sim.S.brI[c.id];
        rows.push({ name: P.name, sec: P.sec + ' mm²', mat: P.mat, comp: P.comp + ' m', iso: P.iso, I: b && b.Imax ? fA(b.Imax) : '', dv: b && b.dv ? fmt(b.dv, 2) + ' %' : '', loc: V.addrOf(s, c.x) });
      }
      return rows;
    },
    terminalSheet() {
      const rows = this.terminalRows();
      if (!rows.length) { this.toast('Nenhum borne (categoria Conexões → Borne) no projeto.'); return; }
      if (this.ed.mode === 'sim') this.ed.stopSim();
      this.project.sheets = this.project.sheets.filter((s) => s.report !== 'bornes');
      const COLS = [['Régua', 70], ['Borne', 60], ['Fio (ext.)', 110], ['Destino externo', 330], ['Fio (int.)', 110], ['Destino interno', 330], ['Local', 90]];
      const RH = 18, X0 = 100, Y0 = 110, perPage = Math.floor((960 - Y0) / RH) - 1;
      let made = 0;
      for (let p = 0; p * perPage < rows.length; p++) {
        const sh = this.newSheet(p ? `Bornes ${p + 1}` : 'Bornes');
        sh.report = 'bornes'; sh.page.cols = 0; sh.page.title = 'Régua de bornes (gerada automaticamente)';
        const part = rows.slice(p * perPage, (p + 1) * perPage);
        const T = (x, y, text, size = 8) => sh.comps.push({ id: V.uid('c'), type: 'text', x, y, rot: 0, mirror: false, props: { name: '', text: String(text || ''), size } });
        const Ln = (x1, y1, x2, y2) => sh.shapes.push({ id: V.uid('s'), kind: 'line', x1, y1, x2, y2, color: '#1b1f24', width: 1 });
        const W = COLS.reduce((a, c) => a + c[1], 0), Y1 = Y0 + RH * (part.length + 1);
        T(X0, Y0 - 16, 'RÉGUA DE BORNES', 12);
        for (let r = 0; r <= part.length + 1; r++) Ln(X0, Y0 + r * RH, X0 + W, Y0 + r * RH);
        let x = X0;
        for (const [h, w] of COLS) { Ln(x, Y0, x, Y1); T(x + 5, Y0 + 12, h, 8); x += w; }
        Ln(X0 + W, Y0, X0 + W, Y1);
        part.forEach((r, i) => {
          const y = Y0 + RH * (i + 1) + 12, cells = [r.strip, r.no, r.wa, r.da, r.wb, r.db, r.sheet];
          let cx = X0;
          cells.forEach((v, k) => { const w = COLS[k][1], max = Math.floor((w - 8) / 4.7); T(cx + 5, y, String(v).length > max ? String(v).slice(0, max - 1) + '…' : v, 8); cx += w; });
        });
        this.project.sheets.push(sh);
        made++;
      }
      this.renderTabs();
      this.showView('el', this.project.sheets[this.project.sheets.length - made].id);
      this.markModified();
      this.toast(`Régua de bornes gerada: ${rows.length} borne(s) em ${made} folha(s). Ela também sai no DXF/PDF e na planilha Excel.`);
    },
    // planilha Excel (XML 2003, abre direto no Excel): materiais, fios, cabos, bornes e tags do CLP
    exportExcel() {
      const xmlEsc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const sheet = (name, head, rows) => `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${head.map(() => '<Column ss:AutoFitWidth="1" ss:Width="120"/>').join('')}<Row>${head.map((h) => `<Cell ss:StyleID="h"><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>`).join('')}</Row>${rows.map((r) => `<Row>${r.map((v) => (typeof v === 'number' ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`)).join('')}</Row>`).join('')}</Table></Worksheet>`;
      const bom = this.bomRows();
      const tags = [];
      for (const cpu of [...new Set(this.project.plcs.map((p) => V.plcCpuOf(p)))]) {
        const io = this.plcIO(cpu), d = this.cpuTags(cpu);
        for (const [kind, list] of [['Entrada', io.di], ['Saída', io.dq], ['Marcador', io.m], ['Alarme', io.a]]) for (const t of list) tags.push([cpu, t, kind, d[t] || '']);
      }
      const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style></Styles>
${sheet('Materiais', ['TAG', 'Descrição', 'QTD'], bom.map((r) => [r.tags, r.desc, r.qty]))}
${sheet('Fios', ['Nº do fio', 'Folha-coluna', 'De', 'Para'], this.wireRows().map((r) => [r.num, r.sheet, r.from, r.to]))}
${sheet('Cabos', ['Cabo', 'Seção', 'Material', 'Comprimento', 'Isolação', 'Corrente (simulação)', 'Queda de tensão', 'Localização'], this.cableRows().map((r) => [r.name, r.sec, r.mat, r.comp, r.iso, r.I, r.dv, r.loc]))}
${sheet('Bornes', ['Régua', 'Borne', 'Fio externo', 'Destino externo', 'Fio interno', 'Destino interno', 'Local'], this.terminalRows().map((r) => [r.strip, r.no, r.wa, r.da, r.wb, r.db, r.sheet]))}
${sheet('Tags CLP', ['CLP', 'Tag', 'Tipo', 'Descrição'], tags)}
</Workbook>`;
      const base = (this.fileName || 'esquema').replace(/\.vtx$/i, '');
      this.download(new Blob([xml], { type: 'application/vnd.ms-excel' }), base + ' - listas.xls');
      this.toast('Planilha gerada: materiais, fios, cabos, bornes e tags do CLP (abas separadas).');
    },

    // =====================================================================================
    // HISTÓRICO DE REVISÕES (só na capa; a 1ª linha é sempre a emissão inicial)
    // =====================================================================================
    revisionsDialog() {
      const st = (this.project.stamp = V.stampOf(this.project)), revs = V.revRows(st);
      const F = [['rev', 'Rev.', 44], ['date', 'Data', 78], ['des', 'Des.', 54], ['ver', 'Ver.', 54], ['aprov', 'Aprov.', 60], ['desc', 'Descrição', 0], ['em', 'Emissão', 0]];
      const cell = (r, i, [k, lb, w]) => {
        if (k === 'em') return `<select data-r="${i}" data-k="em" aria-label="${lb}" style="width:150px">${V.ISSUE.map(([c, t]) => `<option value="${c}"${r.em === c ? ' selected' : ''}>${c} ${esc(t.split(' / ')[0])}</option>`).join('')}</select>`;
        return `<input data-r="${i}" data-k="${k}" aria-label="${lb}" value="${esc(r[k])}" ${i === 0 && k === 'desc' ? 'disabled' : ''} style="width:${w ? w + 'px' : '100%'}">`;
      };
      const table = () => `<tr>${F.map((c) => `<th>${c[1]}</th>`).join('')}<th></th></tr>${revs.map((r, i) => `<tr>${F.map((c) => `<td>${cell(r, i, c)}</td>`).join('')}<td>${i ? `<button class="btn" data-del="${i}" aria-label="Excluir a revisão ${esc(r.rev)}">✕</button>` : ''}</td></tr>`).join('')}`;
      const card = wideModal(this, `<h2>Histórico de revisões</h2>
        <div class="sub">Aparece na capa. A última revisão vai para o campo "Rev." de todas as folhas.</div>
        <table class="io" id="rvT">${table()}</table>
        <div class="row"><button class="btn" id="rvAdd">Nova revisão</button></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Salvar</button></div>`, 'min(900px, 94vw)');
      const read = () => card.querySelectorAll('[data-r]').forEach((el) => { revs[+el.dataset.r][el.dataset.k] = el.value.trim(); });
      const bind = () => card.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { read(); revs.splice(+b.dataset.del, 1); render(); }));
      const render = () => { card.querySelector('#rvT').innerHTML = table(); bind(); };
      bind();
      card.querySelector('#rvAdd').onclick = () => {
        read();
        revs.push(V.nextRev({ revs })); render();
        const el = card.querySelector(`[data-r="${revs.length - 1}"][data-k="desc"]`); if (el) el.focus();
      };
      card.querySelector('[data-ok]').onclick = () => {
        read();
        const clean = V.revRows({ revs });
        this.project.stamp = Object.assign(V.stampOf(this.project), { revs: clean, rev: clean[clean.length - 1].rev });
        $('#modal').hidden = true;
        this.markModified();
        this.toast(V.coverOf(this.project) ? `${clean.length} revisão(ões) na capa.` : 'Revisões guardadas. Elas aparecem na capa: Arquivo → Criar capa.');
      };
    },

    // =====================================================================================
    // EXPORTAR SVG (vetorial, a partir da mesma gravação do DXF/PDF)
    // =====================================================================================
    exportSvg() {
      if (this.ed.mode === 'sim') { this.toast('Pare a simulação antes de exportar.'); return; }
      const sh = V.recordProject(this, false)[0];
      const H = sh.h, f = (v) => Math.round(v * 100) / 100, P = (p) => `${f(p[0])},${f(H - p[1])}`;
      const out = [];
      for (const it of [...sh.items, ...(sh.paper || [])]) {
        const dash = it.lt === 'DASHED' || it.layer === 'CONTORNO' ? ' stroke-dasharray="2.2 1.2"' : it.lt === 'HIDDEN' ? ' stroke-dasharray="1 0.8"' : '';
        if (it.t === 'poly') out.push(`<polyline points="${it.pts.map(P).join(' ')}${it.closed ? ' ' + P(it.pts[0]) : ''}" fill="none"${dash}/>`);
        else if (it.t === 'circle') out.push(`<circle cx="${f(it.c[0])}" cy="${f(H - it.c[1])}" r="${f(it.r)}" fill="none"${dash}/>`);
        else if (it.t === 'arc') {
          const a0 = (it.a0 * Math.PI) / 180, a1 = (it.a1 * Math.PI) / 180;
          const s = [it.c[0] + it.r * Math.cos(a0), it.c[1] + it.r * Math.sin(a0)], e = [it.c[0] + it.r * Math.cos(a1), it.c[1] + it.r * Math.sin(a1)];
          const sw = (((it.a1 - it.a0) % 360) + 360) % 360;
          out.push(`<path d="M${P(s)} A${f(it.r)},${f(it.r)} 0 ${sw > 180 ? 1 : 0} 0 ${P(e)}" fill="none"${dash}/>`);
        } else if (it.t === 'dot') out.push(`<circle cx="${f(it.c[0])}" cy="${f(H - it.c[1])}" r="${f(it.r)}" fill="#000" stroke="none"/>`);
        else if (it.t === 'solid') out.push(`<polygon points="${it.pts.map(P).join(' ')}" fill="#000" stroke="none"/>`);
        else if (it.t === 'text') for (const st of V.textStrokes(it).strokes) out.push(`<polyline points="${st.map(P).join(' ')}" fill="none"/>`);
      }
      const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(sh.w)}mm" height="${f(H)}mm" viewBox="0 0 ${f(sh.w)} ${f(H)}">\n<rect width="100%" height="100%" fill="#fff"/>\n<g stroke="#000" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round" font-family="Arial, Helvetica, sans-serif" fill="#000">\n${out.join('\n')}\n</g>\n</svg>\n`;
      const base = (this.fileName || 'esquema').replace(/\.vtx$/i, '');
      this.download(new Blob([svg], { type: 'image/svg+xml' }), `${base} - ${String(sh.name || 'folha').replace(/[^\p{L}\p{N}.\- ]+/gu, '_')}.svg`);
      this.toast('SVG exportado (vetorial, em milímetros).');
    },

    // =====================================================================================
    // ALINHAR E DISTRIBUIR (os fios ligados acompanham)
    // =====================================================================================
    alignSel(mode) {
      const ed = this.cur;
      if (ed.mode !== 'edit') return;
      const comps = ed.selected().filter((o) => ed.kindOf(o) === 'comp');
      if (comps.length < 2) { this.toast('Selecione dois ou mais componentes.'); return; }
      const bx = new Map(comps.map((c) => [c.id, V.boxOf(c)]));
      const snap = (v) => Math.round(v / 10) * 10;
      const target = new Map();
      const minX = Math.min(...comps.map((c) => bx.get(c.id)[0])), maxX = Math.max(...comps.map((c) => bx.get(c.id)[2]));
      const minY = Math.min(...comps.map((c) => bx.get(c.id)[1])), maxY = Math.max(...comps.map((c) => bx.get(c.id)[3]));
      const ref = comps[0];
      for (const c of comps) {
        const b = bx.get(c.id);
        let dx = 0, dy = 0;
        if (mode === 'left') dx = minX - b[0];
        else if (mode === 'right') dx = maxX - b[2];
        else if (mode === 'top') dy = minY - b[1];
        else if (mode === 'bottom') dy = maxY - b[3];
        else if (mode === 'vline') dx = ref.x - c.x; // mesmo eixo vertical (bornes alinhados)
        else if (mode === 'hline') dy = ref.y - c.y;
        target.set(c.id, [snap(dx), snap(dy)]);
      }
      if (mode === 'dh' || mode === 'dv') {
        const k = mode === 'dh' ? 0 : 1, srt = comps.slice().sort((a, b) => (k ? a.y - b.y : a.x - b.x));
        const first = srt[0], last = srt[srt.length - 1], step = ((k ? last.y - first.y : last.x - first.x)) / (srt.length - 1);
        srt.forEach((c, i) => { const want = (k ? first.y : first.x) + step * i; target.set(c.id, k ? [0, snap(want - c.y)] : [snap(want - c.x), 0]); });
      }
      const keep = new Set(ed.sel);
      ed.edit(() => {
        for (const c of comps) {
          const [dx, dy] = target.get(c.id) || [0, 0];
          if (!dx && !dy) continue;
          ed.sel = new Set([c.id]);
          ed.startMove({ wx: 0, wy: 0 });
          ed.applyMove(dx, dy);
          ed.drag = null;
        }
      });
      ed.sel = keep;
      ed.topo = V.buildTopo(ed.doc);
      this.onSelection();
    },

    // =====================================================================================
    // LOCALIZAR E SUBSTITUIR
    // =====================================================================================
    findReplaceDialog() {
      const card = wideModal(this, `<h2>Localizar e substituir</h2>
        <div class="grid2"><div><label>Localizar</label><input type="text" id="frA" spellcheck="false"></div><div><label>Substituir por</label><input type="text" id="frB" spellcheck="false"></div></div>
        <div class="row"><label class="chk"><input type="checkbox" id="frN" checked> Nomes de componentes</label><label class="chk"><input type="checkbox" id="frT" checked> Textos</label><label class="chk"><input type="checkbox" id="frL" checked> Rótulos de rede</label><label class="chk"><input type="checkbox" id="frC"> Diferenciar maiúsculas</label><label class="chk"><input type="checkbox" id="frW"> Palavra inteira</label></div>
        <div id="frRes" class="sub">Digite o texto a localizar.</div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button><button class="btn primary" id="frGo">Substituir em todas as folhas</button></div>`, 'min(760px, 94vw)');
      const q = (id) => card.querySelector(id);
      const find = () => {
        const a = q('#frA').value;
        if (!a) return [];
        const rx = new RegExp((q('#frW').checked ? '\\b' : '') + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (q('#frW').checked ? '\\b' : ''), q('#frC').checked ? 'g' : 'gi');
        const hits = [];
        for (const s of this.project.sheets) for (const c of s.comps) {
          const d = V.defs[c.type];
          if (!d) continue;
          // nomes: também as referências a eles (intertravamento mecânico)
          const keys = c.type === 'text' ? (q('#frT').checked ? ['text'] : []) : d.netLabel ? (q('#frL').checked ? ['name'] : []) : q('#frN').checked ? (c.type === 'interlock' ? ['a', 'b'] : ['name', 'ilock']) : [];
          for (const key of keys) {
            if (c.props[key] === undefined || c.props[key] === '') continue;
            if (rx.test(String(c.props[key]))) hits.push({ s, c, key });
            rx.lastIndex = 0;
          }
        }
        return { hits, rx };
      };
      const show = () => {
        const r = find();
        if (!r.hits) { q('#frRes').textContent = 'Digite o texto a localizar.'; return; }
        q('#frRes').innerHTML = r.hits.length ? `${r.hits.length} ocorrência(s): ` + r.hits.slice(0, 30).map((h) => `<b>${esc(String(h.c.props[h.key]).split('\n')[0])}</b> (${esc(h.s.name)})`).join(', ') + (r.hits.length > 30 ? '…' : '') : 'Nenhuma ocorrência.';
      };
      ['#frA', '#frN', '#frT', '#frL', '#frC', '#frW'].forEach((id) => (q(id).oninput = show));
      q('#frGo').onclick = () => {
        const r = find();
        if (!r.hits || !r.hits.length) return;
        const b = q('#frB').value;
        if (this.ed.mode === 'sim') this.ed.stopSim();
        this.ed.checkpoint();
        for (const h of r.hits) { h.c.props[h.key] = String(h.c.props[h.key]).replace(r.rx, b); r.rx.lastIndex = 0; }
        this.ed.changed(); this.markModified(); this.onSelection();
        $('#modal').hidden = true;
        this.toast(`${r.hits.length} item(ns) alterado(s).`);
      };
    },

    // =====================================================================================
    // BIBLIOTECA DO USUÁRIO (trechos salvos) E ÁREA DE TRANSFERÊNCIA ENTRE PROJETOS
    // =====================================================================================
    saveToLibrary() {
      const ed = this.cur;
      if (!ed.sel.size) { this.toast('Selecione o trecho do desenho que deseja guardar.'); return; }
      const s = ed.sel;
      const clip = V.clone({ comps: ed.doc.comps.filter((o) => s.has(o.id)), wires: ed.doc.wires.filter((o) => s.has(o.id)), shapes: ed.doc.shapes.filter((o) => s.has(o.id)) });
      const name = prompt('Nome do trecho na biblioteca (ex.: Partida direta com reversão):', '');
      if (!name) return;
      const lib = lsGet('voltix.lib', []);
      lib.push({ name: name.trim(), date: new Date().toLocaleDateString('pt-BR'), fbd: ed === this.fbd, n: s.size, clip });
      if (!lsSet('voltix.lib', lib)) { this.toast('Sem espaço no navegador para guardar o trecho.'); return; }
      this.toast(`"${name}" guardado na biblioteca (${s.size} objeto(s)).`);
    },
    libraryDialog() {
      const lib = lsGet('voltix.lib', []);
      const card = wideModal(this, `<h2>Biblioteca do usuário</h2>
        <div class="sub">Trechos guardados neste navegador. "Inserir" cola o trecho na folha atual (como Ctrl+V); depois arraste para o lugar.</div>
        ${lib.length ? `<table class="io">${lib.map((x, i) => `<tr><td><b>${esc(x.name)}</b><div class="sub">${x.n} objeto(s) · ${esc(x.date)}${x.fbd ? ' · programa do CLP' : ''}</div></td><td><button class="btn primary" data-ins="${i}">Inserir</button></td><td><button class="btn" data-ren="${i}">Renomear</button></td><td><button class="btn danger" data-del="${i}">Excluir</button></td></tr>`).join('')}</table>` : '<div class="note">A biblioteca está vazia. Selecione um trecho do desenho e use <b>Editar → Guardar seleção na biblioteca</b>.</div>'}
        <div class="row"><button class="btn" id="libExp">Exportar biblioteca…</button><button class="btn" id="libImp">Importar biblioteca…</button></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`, 'min(700px, 94vw)');
      card.querySelectorAll('[data-ins]').forEach((b) => (b.onclick = () => {
        const x = lib[+b.dataset.ins], ed = x.fbd ? this.fbd : this.ed;
        if (ed !== this.cur) { this.toast(x.fbd ? 'Este trecho é de programa do CLP: abra uma aba de programa.' : 'Este trecho é do esquema elétrico: abra uma folha do esquema.'); return; }
        ed.clip = V.clone(x.clip); ed.paste();
        $('#modal').hidden = true;
        this.toast(`"${x.name}" inserido.`);
      }));
      card.querySelectorAll('[data-ren]').forEach((b) => (b.onclick = () => { const x = lib[+b.dataset.ren], n = prompt('Novo nome:', x.name); if (!n) return; x.name = n; lsSet('voltix.lib', lib); this.libraryDialog(); }));
      card.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { if (!confirm(`Excluir "${lib[+b.dataset.del].name}" da biblioteca?`)) return; lib.splice(+b.dataset.del, 1); lsSet('voltix.lib', lib); this.libraryDialog(); }));
      card.querySelector('#libExp').onclick = () => this.download(new Blob([JSON.stringify({ app: 'Voltix', library: lib }, null, 1)], { type: 'application/json' }), 'biblioteca voltix.json');
      card.querySelector('#libImp').onclick = () => pickFile('.json', (f) => {
        const r = new FileReader();
        r.onload = () => {
          try { const o = JSON.parse(r.result); if (!Array.isArray(o.library)) throw 0; lsSet('voltix.lib', lsGet('voltix.lib', []).concat(o.library)); this.libraryDialog(); this.toast(`${o.library.length} trecho(s) importado(s).`); } catch (e) { alert('Arquivo de biblioteca inválido.'); }
        };
        r.readAsText(f);
      });
    },

    // =====================================================================================
    // PALETA DE COMANDOS (Ctrl+K)
    // =====================================================================================
    commandPalette() {
      const items = [];
      const walk = (menu, path) => {
        for (const it of menu) {
          if (it === '-' || !Array.isArray(it)) continue;
          const [label, key, fn, en] = it;
          if (Array.isArray(key)) { walk(key, path.concat(typeof label === 'function' ? label() : label)); continue; }
          if (typeof fn !== 'function') continue;
          items.push({ label: (typeof label === 'function' ? label() : label).replace(/^✓ /, ''), path: path.join(' › '), key: key || '', fn, en });
        }
      };
      for (const [name, list] of this.menuDef()) walk(list, [name]);
      if (this.cur === this.ed && this.ed.mode === 'edit') {
        for (const t of V.cats.flatMap((c) => c.types)) {
          const d = V.defs[t];
          if (!d || d.fbd) continue;
          items.push({ label: 'Inserir: ' + d.name, path: 'Componente', key: '', fn: () => { this.ed.setTool('place', t); this.onTool(); } });
        }
      }
      const card = wideModal(this, `<input type="text" id="cmdQ" placeholder="Digite um comando ou componente… (Enter executa, Esc fecha)" spellcheck="false" style="font-size:15px;padding:10px 12px">
        <div id="cmdL" class="cmd-list"></div>`, 'min(640px, 94vw)');
      const qi = card.querySelector('#cmdQ'), list = card.querySelector('#cmdL');
      const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      let shown = [], sel = 0;
      const render = () => {
        const words = norm(qi.value).split(/\s+/).filter(Boolean);
        shown = items.filter((x) => { const h = norm(x.label + ' ' + x.path); return words.every((w) => h.includes(w)); }).slice(0, 60);
        sel = Math.min(sel, Math.max(0, shown.length - 1));
        list.innerHTML = shown.length ? shown.map((x, i) => { const off = x.en && !x.en(); return `<div class="cmd-item${i === sel ? ' sel' : ''}${off ? ' off' : ''}" data-i="${i}"><span>${esc(x.label)}</span><span class="cmd-path">${esc(x.path)}${x.key ? ' · ' + esc(x.key) : ''}</span></div>`; }).join('') : '<div class="sub" style="padding:8px">Nada encontrado.</div>';
        list.querySelectorAll('[data-i]').forEach((el) => (el.onclick = () => run(+el.dataset.i)));
        const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
      };
      const run = (i) => {
        const x = shown[i];
        if (!x || (x.en && !x.en())) return;
        $('#modal').hidden = true;
        setTimeout(() => x.fn(), 0);
      };
      qi.onkeydown = (e) => {
        if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); render(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
        else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
      };
      qi.oninput = () => { sel = 0; render(); };
      render();
      qi.focus();
    },

    // =====================================================================================
    // HISTÓRICO DE VERSÕES (IndexedDB deste navegador)
    // =====================================================================================
    versionsDb() {
      if (this._vdb) return this._vdb;
      this._vdb = new Promise((res, rej) => {
        const r = indexedDB.open('voltix-versoes', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('v', { keyPath: 'id', autoIncrement: true });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      return this._vdb;
    },
    async snapshotVersion(reason) {
      if (this.noVersions || !window.indexedDB) return;
      try {
        const data = JSON.stringify(this.project);
        if (data === this._lastVer) return;
        this._lastVer = data;
        const db = await this.versionsDb();
        await new Promise((res, rej) => { const tx = db.transaction('v', 'readwrite'); tx.objectStore('v').add({ t: Date.now(), name: this.fileName || 'sem título.vtx', reason, size: data.length, data }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
        // guarda as 40 mais recentes
        const all = await this.listVersions();
        this.refreshRecent();
        if (all.length > 40) {
          const tx = db.transaction('v', 'readwrite');
          for (const v of all.slice(40)) tx.objectStore('v').delete(v.id);
        }
      } catch (e) { console.warn('histórico de versões:', e); }
    },
    async listVersions() {
      const db = await this.versionsDb();
      return new Promise((res) => {
        const out = [], tx = db.transaction('v', 'readonly');
        tx.objectStore('v').openCursor(null, 'prev').onsuccess = (e) => { const c = e.target.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
      });
    },
    async versionsDialog() {
      let list = [];
      try { list = await this.listVersions(); } catch (e) { this.toast('Histórico indisponível neste navegador.'); return; }
      const card = wideModal(this, `<h2>Histórico de versões</h2>
        <div class="sub">Cópias guardadas neste navegador ao salvar, a cada 5 minutos de edição e antes de abrir outro arquivo (até 40).</div>
        <div class="row"><button class="btn" id="vNow">Guardar versão agora</button></div>
        ${list.length ? `<table class="io">${list.map((v, i) => `<tr><td><b>${new Date(v.t).toLocaleString('pt-BR')}</b><div class="sub">${esc(v.name)} · ${esc(v.reason)} · ${fmt(v.size / 1024, 0)} kB</div></td><td><button class="btn primary" data-res="${i}">Restaurar</button></td><td><button class="btn" data-dl="${i}">Baixar .vtx</button></td></tr>`).join('')}</table>` : '<div class="note">Ainda não há versões guardadas.</div>'}
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close>Fechar</button></div>`, 'min(640px, 94vw)');
      card.querySelector('#vNow').onclick = async () => { this._lastVer = null; await this.snapshotVersion('manual'); this.versionsDialog(); };
      card.querySelectorAll('[data-res]').forEach((b) => (b.onclick = async () => {
        const v = list[+b.dataset.res];
        if (!confirm(`Restaurar a versão de ${new Date(v.t).toLocaleString('pt-BR')}? O projeto aberto será guardado no histórico antes.`)) return;
        await this.snapshotVersion('antes de restaurar');
        $('#modal').hidden = true;
        this.loadProject(JSON.parse(v.data));
        this.fileName = v.name; this.modified = true; this.updateTitle(); this.autosave();
        this.toast('Versão restaurada.');
      }));
      card.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = () => { const v = list[+b.dataset.dl]; this.download(new Blob([v.data], { type: 'application/json' }), v.name.replace(/\.vtx$/i, '') + ' - ' + new Date(v.t).toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.vtx'); }));
    },

    // =====================================================================================
    // DXF COMO FUNDO (referência visual, não sai na impressão nem nas exportações)
    // =====================================================================================
    importDxfUnderlay() {
      if (this.view !== 'el') { this.toast('Abra uma folha do esquema elétrico.'); return; }
      pickFile('.dxf', (f) => {
        const r = new FileReader();
        r.onload = () => {
          try {
            const U = V.parseDxfUnderlay(String(r.result), this.curSheet());
            if (!U.n) { alert('Nenhuma linha, arco, círculo ou texto encontrado no DXF.'); return; }
            this.ed.edit(() => { this.ed.doc.underlay = U; });
            this.toast(`Fundo DXF importado: ${U.n} elemento(s)${U.fit ? ', ajustado à folha' : ' em escala 1:1 (mm)'}. Ele não sai na impressão nem nas exportações.`);
          } catch (e) { console.error(e); alert('Não foi possível ler o DXF: ' + e.message); }
        };
        r.readAsText(f);
      });
    },
    removeUnderlay() { if (!this.ed.doc.underlay) return; this.ed.edit(() => { delete this.ed.doc.underlay; }); this.toast('Fundo DXF removido.'); },

    // =====================================================================================
    // TABELA DE TAGS DO CLP (CSV)
    // =====================================================================================
    exportTags() {
      const rows = [['CLP', 'Tag', 'Tipo', 'Descrição']];
      for (const cpu of [...new Set(this.project.plcs.map((p) => V.plcCpuOf(p)))]) {
        const io = this.plcIO(cpu), d = this.cpuTags(cpu);
        for (const [kind, list] of [['Entrada', io.di], ['Saída', io.dq], ['Marcador', io.m], ['Alarme', io.a]]) for (const t of list) rows.push([cpu, t, kind, d[t] || '']);
      }
      if (rows.length < 2) { this.toast('Nenhum CLP com tags no projeto.'); return; }
      const csv = '﻿' + rows.map((r) => r.map((v) => (/[;"\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(';')).join('\r\n');
      const base = (this.fileName || 'esquema').replace(/\.vtx$/i, '');
      this.download(new Blob([csv], { type: 'text/csv' }), base + ' - tags CLP.csv');
      this.toast(`${rows.length - 1} tag(s) exportada(s).`);
    },
    importTags() {
      if (!this.project.plcs.length) { this.toast('O projeto não tem programa de CLP.'); return; }
      pickFile('.csv,.txt', (f) => {
        const r = new FileReader();
        r.onload = () => {
          const txt = String(r.result).replace(/^﻿/, ''), sep = (txt.split('\n')[0].match(/;/g) || []).length >= (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
          const parse = (ln) => { const out = []; let cur = '', q = false; for (let i = 0; i < ln.length; i++) { const ch = ln[i]; if (q) { if (ch === '"' && ln[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); };
          const lines = txt.split(/\r?\n/).filter((l) => l.trim()).map(parse);
          const head = lines[0].map((h) => h.toLowerCase());
          const iTag = head.findIndex((h) => /^tag/.test(h)), iDesc = head.findIndex((h) => /descri/.test(h)), iCpu = head.findIndex((h) => /^clp|cpu/.test(h));
          const body = iTag >= 0 ? lines.slice(1) : lines;
          const ti = iTag >= 0 ? iTag : 0, di = iDesc >= 0 ? iDesc : 1;
          let n = 0;
          for (const row of body) {
            const tag = V.normTag(row[ti] || ''), desc = row[di] || '';
            if (!tag) continue;
            const cpu = iCpu >= 0 && row[iCpu] ? row[iCpu] : this.curCpu() || V.plcCpuOf(this.project.plcs[0]);
            const p = this.project.plcs.find((x) => V.plcCpuOf(x) === cpu) || this.project.plcs[0];
            (p.tags = p.tags || {})[tag] = desc; n++;
          }
          this.markModified();
          if (this.view === 'fbd') this.renderPlcInfo();
          this.toast(`${n} descrição(ões) de tag importada(s).`);
        };
        r.readAsText(f);
      });
    },
  });

  // ---------------- leitura de DXF (entidades simples + blocos) para o fundo ----------------
  V.parseDxfUnderlay = (text, sheet) => {
    const L = text.split(/\r?\n/), pairs = [];
    for (let i = 0; i + 1 < L.length; i += 2) pairs.push([+L[i].trim(), L[i + 1].replace(/\s+$/, '')]);
    // agrupa por entidade
    const ents = [], blocks = {};
    let sec = '', cur = null, blk = null;
    for (const [code, val] of pairs) {
      if (code === 0) {
        if (cur) (blk ? blk.ents : ents).push(cur);
        cur = null;
        if (val === 'SECTION') { sec = '?'; continue; }
        if (val === 'ENDSEC') { sec = ''; continue; }
        if (val === 'BLOCK') { blk = { name: '', ents: [], bx: 0, by: 0, _hdr: true }; continue; }
        if (val === 'ENDBLK') { if (blk) blocks[blk.name] = blk; blk = null; continue; }
        if (sec === 'ENTITIES' || sec === 'BLOCKS') cur = { type: val, g: [] };
        continue;
      }
      if (sec === '?' && code === 2) { sec = val; continue; }
      if (blk && blk._hdr && !cur) { if (code === 2) blk.name = val; if (code === 10) blk.bx = +val; if (code === 20) blk.by = +val; continue; }
      if (cur) cur.g.push([code, val]);
    }
    if (cur) ents.push(cur);
    const segs = [], circ = [], arcs = [], texts = [];
    const getAll = (e, c) => e.g.filter((p) => p[0] === c).map((p) => +p[1]);
    const get = (e, c, d = 0) => { const p = e.g.find((q) => q[0] === c); return p ? (isNaN(+p[1]) ? p[1] : +p[1]) : d; };
    const emit = (list, M, depth) => {
      const T = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
      const sc = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) || 1, rot = (Math.atan2(M[1], M[0]) * 180) / Math.PI;
      let poly = null;
      for (const e of list) {
        const t = e.type;
        if (t === 'LINE') { const a = T(get(e, 10), get(e, 20)), b = T(get(e, 11), get(e, 21)); segs.push(a[0], a[1], b[0], b[1]); }
        else if (t === 'LWPOLYLINE') {
          const xs = getAll(e, 10), ys = getAll(e, 20), closed = get(e, 70) & 1;
          for (let i = 1; i < xs.length; i++) { const a = T(xs[i - 1], ys[i - 1]), b = T(xs[i], ys[i]); segs.push(a[0], a[1], b[0], b[1]); }
          if (closed && xs.length > 2) { const a = T(xs[xs.length - 1], ys[ys.length - 1]), b = T(xs[0], ys[0]); segs.push(a[0], a[1], b[0], b[1]); }
        } else if (t === 'POLYLINE') poly = { pts: [], closed: get(e, 70) & 1 };
        else if (t === 'VERTEX' && poly) poly.pts.push(T(get(e, 10), get(e, 20)));
        else if (t === 'SEQEND' && poly) {
          const p = poly.pts;
          for (let i = 1; i < p.length; i++) segs.push(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]);
          if (poly.closed && p.length > 2) segs.push(p[p.length - 1][0], p[p.length - 1][1], p[0][0], p[0][1]);
          poly = null;
        } else if (t === 'CIRCLE') { const c = T(get(e, 10), get(e, 20)); circ.push(c[0], c[1], get(e, 40) * sc); }
        else if (t === 'ARC') { const c = T(get(e, 10), get(e, 20)); arcs.push(c[0], c[1], get(e, 40) * sc, get(e, 50) + rot, get(e, 51) + rot); }
        else if (t === 'TEXT' || t === 'MTEXT') {
          const p = T(get(e, 10), get(e, 20));
          let s = String(get(e, 1, ''));
          if (t === 'MTEXT') s = s.replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '');
          if (s) texts.push([p[0], p[1], get(e, 40, 2.5) * sc, get(e, 50, 0) + rot, s]);
        } else if (t === 'INSERT' && depth < 4) {
          const b = blocks[get(e, 2, '')];
          if (!b) continue;
          const sx = get(e, 41, 1) || 1, sy = get(e, 42, 1) || 1, a = (get(e, 50, 0) * Math.PI) / 180, ix = get(e, 10), iy = get(e, 20);
          const c = Math.cos(a), s = Math.sin(a);
          // M_insert = T(ix,iy)·R(a)·S(sx,sy)·T(-bx,-by)
          const Mi = [c * sx, s * sx, -s * sy, c * sy, 0, 0];
          Mi[4] = ix - (Mi[0] * b.bx + Mi[2] * b.by); Mi[5] = iy - (Mi[1] * b.bx + Mi[3] * b.by);
          const Mc = [M[0] * Mi[0] + M[2] * Mi[1], M[1] * Mi[0] + M[3] * Mi[1], M[0] * Mi[2] + M[2] * Mi[3], M[1] * Mi[2] + M[3] * Mi[3], M[0] * Mi[4] + M[2] * Mi[5] + M[4], M[1] * Mi[4] + M[3] * Mi[5] + M[5]];
          emit(b.ents, Mc, depth + 1);
        }
      }
    };
    emit(ents, [1, 0, 0, 1, 0, 0], 0);
    // extensão em mm (DXF) → unidades da folha (y para baixo)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ext = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    for (let i = 0; i < segs.length; i += 4) { ext(segs[i], segs[i + 1]); ext(segs[i + 2], segs[i + 3]); }
    for (let i = 0; i < circ.length; i += 3) { ext(circ[i] - circ[i + 2], circ[i + 1] - circ[i + 2]); ext(circ[i] + circ[i + 2], circ[i + 1] + circ[i + 2]); }
    for (let i = 0; i < arcs.length; i += 5) ext(arcs[i], arcs[i + 1]);
    for (const t of texts) ext(t[0], t[1]);
    if (!isFinite(x0)) return { n: 0 };
    const pg = V.PAGES[sheet.page.format], k = V.mmPerUnit(sheet.page.format);
    const PW = pg ? pg.w : 1600, PH = pg ? pg.h : 1100, PX = pg ? pg.x : 0, PY = pg ? pg.y : 0;
    let s = 1 / k, fit = false;
    const wmm = x1 - x0, hmm = y1 - y0;
    // desenho maior que a folha (ou minúsculo): ajusta à área útil
    if (wmm * s > PW - 40 || hmm * s > PH - 40 || wmm * s < PW / 8) { s = Math.min((PW - 80) / Math.max(wmm, 1e-6), (PH - 160) / Math.max(hmm, 1e-6)); fit = true; }
    const ox = PX + (fit ? (PW - wmm * s) / 2 : 0), oy = PY + (fit ? 100 + (PH - 160 - hmm * s) / 2 : 0);
    const X = (x) => Math.round((ox + (x - x0) * s) * 10) / 10, Y = (y) => Math.round((fit ? oy + (y1 - y) * s : PY + PH - (y - y0) * s) * 10) / 10;
    const U = { segs: [], circ: [], arcs: [], texts: [], fit };
    for (let i = 0; i < segs.length; i += 4) U.segs.push(X(segs[i]), Y(segs[i + 1]), X(segs[i + 2]), Y(segs[i + 3]));
    for (let i = 0; i < circ.length; i += 3) U.circ.push(X(circ[i]), Y(circ[i + 1]), Math.round(circ[i + 2] * s * 10) / 10);
    for (let i = 0; i < arcs.length; i += 5) U.arcs.push(X(arcs[i]), Y(arcs[i + 1]), Math.round(arcs[i + 2] * s * 10) / 10, arcs[i + 3], arcs[i + 4]);
    for (const t of texts) U.texts.push([X(t[0]), Y(t[1]), Math.max(2, t[2] * s), t[3], t[4]]);
    U.n = U.segs.length / 4 + U.circ.length / 3 + U.arcs.length / 5 + U.texts.length;
    return U;
  };
  V.drawUnderlay = (ctx, U, z) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(100,116,139,.55)'; ctx.fillStyle = 'rgba(100,116,139,.7)'; ctx.lineWidth = 1 / z;
    ctx.beginPath();
    const S = U.segs || [];
    for (let i = 0; i < S.length; i += 4) { ctx.moveTo(S[i], S[i + 1]); ctx.lineTo(S[i + 2], S[i + 3]); }
    const C = U.circ || [];
    for (let i = 0; i < C.length; i += 3) { ctx.moveTo(C[i] + C[i + 2], C[i + 1]); ctx.arc(C[i], C[i + 1], C[i + 2], 0, Math.PI * 2); }
    const A = U.arcs || [];
    // y invertido: ângulos do DXF (anti-horário) viram horários na tela
    for (let i = 0; i < A.length; i += 5) { const a0 = (-A[i + 3] * Math.PI) / 180, a1 = (-A[i + 4] * Math.PI) / 180; ctx.moveTo(A[i] + A[i + 2] * Math.cos(a0), A[i + 1] + A[i + 2] * Math.sin(a0)); ctx.arc(A[i], A[i + 1], A[i + 2], a0, a1, true); }
    ctx.stroke();
    for (const t of U.texts || []) {
      ctx.save(); ctx.translate(t[0], t[1]); if (t[3]) ctx.rotate((-t[3] * Math.PI) / 180);
      ctx.font = `${t[2] * 1.35}px sans-serif`; ctx.fillText(t[4], 0, 0); ctx.restore();
    }
    ctx.restore();
  };
  V.Curves = V.Curves || {};

  // ---------------- menus: acrescenta os novos comandos ----------------
  const baseMenu = App.menuDef;
  App.menuDef = function () {
    const m = baseMenu.call(this), ed = this.cur, sim = () => ed.mode === 'sim';
    const menu = (name) => (m.find((x) => x[0] === name) || [])[1];
    const after = (list, pred, items) => { const i = list.findIndex((it) => Array.isArray(it) && pred(String(typeof it[0] === 'function' ? it[0]() : it[0]))); list.splice(i < 0 ? list.length : i + 1, 0, ...items); };
    const arq = menu('Arquivo'), edt = menu('Editar'), dsn = menu('Desenhar'), modo = menu('Modo');
    // Arquivo: agrupado por intenção, com submenus
    const STOP = { why: 'pare a simulação (F8)' };
    const recent = (this._recent || []).map((v) => [v.name, '', () => this.openRecent(v), null, { hint: `Cópia guardada no navegador em ${new Date(v.t).toLocaleString('pt-BR')}` }]);
    const newArq = [
      ['Novo', 'Ctrl+N', () => this.newDoc()],
      ['Abrir…', 'Ctrl+O', () => this.open()],
      ['Abrir recente', [...(recent.length ? recent : [['Nenhum arquivo recente', '', () => {}, () => false]]), '-', ['Histórico de versões…', '', () => this.versionsDialog()]]],
      ['Abrir exemplo', V.examples.map((x, i) => [x.name, '', () => this.loadExample(i)])],
      '-',
      ['Salvar', 'Ctrl+S', () => this.save()],
      ['Salvar como…', 'Ctrl+Shift+S', () => this.save(true)],
      '-',
      ['Exportar', [
        ['PDF…', '', () => this.outputDialog('pdf'), () => !sim(), STOP],
        ['DXF para AutoCAD…', '', () => this.outputDialog('dxf'), () => !sim(), STOP],
        ['SVG da folha atual', '', () => this.exportSvg(), () => !sim(), STOP],
        ['Imagem PNG da folha atual', '', () => this.exportPNG()],
        '-',
        ['Listas em Excel…', '', () => this.exportExcel(), null, { hint: 'Materiais, fios, cabos, bornes e tags do CLP, uma aba para cada' }],
        ['Tags do CLP (CSV)…', '', () => this.exportTags()],
      ]],
      ['Imprimir…', 'Ctrl+P', () => this.outputDialog('print')],
      '-',
      ['Folha e carimbo…', '', () => this.pageDialog()],
      [V.coverOf(this.project) ? 'Ir para a capa' : 'Criar capa', '', () => this.addCover(), () => !sim(), STOP],
      ['Histórico de revisões…', '', () => this.revisionsDialog(), null, { hint: 'Aparece na capa; a última revisão vai para o carimbo das folhas' }],
      ['Gerar documentos', [
        ['Folha de simbologia', '', () => this.generateLegend(), () => !sim(), STOP],
        ['Régua de bornes', '', () => this.terminalSheet(), () => !sim(), STOP],
      ]],
      '-',
      ['Importar', [
        ['DXF como fundo da folha…', '', () => this.importDxfUnderlay(), () => !sim() && this.view === 'el', { why: () => (sim() ? 'pare a simulação (F8)' : 'abra uma folha do esquema'), hint: 'Referência em cinza, só na tela: não sai na impressão nem nas exportações' }],
        ['Tags do CLP (CSV)…', '', () => this.importTags(), () => !sim(), STOP],
      ]],
    ];
    arq.splice(0, arq.length, ...newArq);
    // Editar
    const vi = edt.findIndex((it) => Array.isArray(it) && /^Verificar sobreposições/.test(it[0]));
    if (vi >= 0) edt.splice(vi, 1, ['Verificar projeto…', '', () => this.verifyDialog(), () => !sim()], ['Verificar sobreposições (folha atual)', '', () => this.checkOverlaps(), () => !sim()]);
    after(edt, (s) => /^Selecionar tudo/.test(s), [
      ['Localizar e substituir…', 'Ctrl+H', () => this.findReplaceDialog(), () => !sim()],
      ['Guardar seleção na biblioteca…', '', () => this.saveToLibrary(), () => !sim() && ed.sel.size],
      ['Biblioteca do usuário…', '', () => this.libraryDialog(), () => !sim()],
    ]);
    const two = () => !sim() && ed.selected().filter((o) => ed.kindOf(o) === 'comp').length >= 2;
    edt.push('-',
      ['Alinhar à esquerda', '', () => this.alignSel('left'), two],
      ['Alinhar à direita', '', () => this.alignSel('right'), two],
      ['Alinhar pelo topo', '', () => this.alignSel('top'), two],
      ['Alinhar pela base', '', () => this.alignSel('bottom'), two],
      ['Alinhar no mesmo eixo vertical (1º selecionado)', '', () => this.alignSel('vline'), two],
      ['Alinhar no mesmo eixo horizontal (1º selecionado)', '', () => this.alignSel('hline'), two],
      ['Distribuir na horizontal', '', () => this.alignSel('dh'), () => two() && ed.sel.size >= 3],
      ['Distribuir na vertical', '', () => this.alignSel('dv'), () => two() && ed.sel.size >= 3],
    );
    // Desenhar
    dsn.push('-',
      ['Numerar fios — folha atual', '', () => this.numberWires(false), () => !sim() && this.view === 'el'],
      ['Numerar fios — todas as folhas', '', () => this.numberWires(true), () => !sim()],
      ['Remover numeração de fios', '', () => this.clearWireNumbers(), () => !sim()],
    );
    // Modo / análise
    modo.push('-',
      ['Coordenograma (tempo × corrente)…', '', () => this.coordDialog()],
      ['Treinamento: defeitos ocultos…', '', () => this.trainingDialog()],
    );
    const ajuda = menu('Ajuda');
    if (ajuda) ajuda.unshift(['Paleta de comandos', 'Ctrl+K', () => this.commandPalette()]);
    return m;
  };

  // ---------------- barra de ferramentas: rótulos nos botões principais ----------------
  const baseToolbar = App.buildToolbar;
  App.buildToolbar = function () {
    baseToolbar.call(this);
    const LBL = { 'Abrir (Ctrl+O)': 'Abrir', 'Salvar (Ctrl+S)': 'Salvar', 'Selecionar (Esc)': 'Selecionar', 'Fio (W)': 'Fio', 'Texto (T)': 'Texto' };
    for (const b of this.tbButtons || []) if (LBL[b.title] && !b.querySelector('.lbl')) { b.insertAdjacentHTML('beforeend', `<span class="lbl">${LBL[b.title]}</span>`); b.classList.add('wl'); }
  };

  // ---------------- atalhos: Ctrl+K e Ctrl+H ----------------
  window.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (!ctrl || e.shiftKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); e.stopPropagation(); if ($('#modal').hidden) App.commandPalette(); }
    else if (k === 'h' && $('#modal').hidden && !e.target.matches('input, textarea, select')) { e.preventDefault(); e.stopPropagation(); if (App.cur.mode === 'edit') App.findReplaceDialog(); }
  }, true);

  // ---------------- área de transferência entre folhas, projetos e abas ----------------
  const E = V.Editor.prototype, baseCopy = E.copy, basePaste = E.paste;
  E.copy = function () {
    baseCopy.call(this);
    if (!this.clip) return;
    this._clipT = Date.now();
    lsSet('voltix.clip', { t: this._clipT, fbd: !!(this.app && this === this.app.fbd), clip: this.clip });
  };
  E.paste = function () {
    const o = lsGet('voltix.clip', null);
    const mine = !!(this.app && this === this.app.fbd);
    if (o && o.clip && o.fbd === mine && (!this.clip || (o.t || 0) > (this._clipT || 0))) { this.clip = o.clip; this._clipT = o.t; }
    basePaste.call(this);
  };

  // ---------------- histórico: ao salvar, a cada 5 min com alterações e antes de abrir outro projeto ----------------
  const baseSave = App.save, baseLoad = App.loadProject;
  App.save = async function (...a) { const r = await baseSave.apply(this, a); this.snapshotVersion('salvo'); return r; };
  App.loadProject = function (raw) {
    if (this.project && this.modified && this._booted) this.snapshotVersion('antes de abrir outro projeto');
    return baseLoad.call(this, raw);
  };
  const baseRead = App.readFile;
  App.readFile = function (f, keep) { this._snapOpen = true; return baseRead.call(this, f, keep); };
  const baseTitle = App.updateTitle;
  App.updateTitle = function () {
    baseTitle.call(this);
    if (this._snapOpen && this.fileName) { this._snapOpen = false; this._lastVer = null; this.snapshotVersion('aberto'); }
  };
  // painel da folha: remover o fundo DXF (só aparece quando há fundo)
  const baseSheetInfo = App.renderSheetInfo;
  App.renderSheetInfo = function (...a) {
    const r = baseSheetInfo.apply(this, a);
    if (this.view === 'el' && this.ed.doc.underlay && this.ed.mode !== 'sim') {
      const P = $('#props'), n = document.createElement('div');
      n.className = 'note';
      n.innerHTML = 'Esta folha tem um <b>DXF de fundo</b> (cinza, só na tela). <div class="row"><button class="btn" id="ulDel">Remover fundo DXF</button></div>';
      P.appendChild(n);
      n.querySelector('#ulDel').onclick = () => { this.removeUnderlay(); this.onSelection(); };
    }
    return r;
  };
  const baseInit = App.init;
  App.init = function () {
    baseInit.call(this);
    this._booted = true;
    if (!this.noVersions) this.refreshRecent().then(() => {});
    setInterval(() => { if (this.modified) this.snapshotVersion('automático'); }, 5 * 60 * 1000);
  };
})();
