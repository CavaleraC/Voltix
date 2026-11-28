/* Voltix — IHMs da simulação
 * • Relé de proteção: frente do relé (LEDs com etiqueta, LCD com páginas navegadas pelas teclas ◄ ▲ ▼ ►,
 *   teclas O / I do disjuntor e rearme) + bancada de ensaio com a oscilografia.
 * • CLP: painel do operador em tons de cinza (cor só para alarme), com barras analógicas que mostram os
 *   limites dos comparadores do programa, alarmes com reconhecimento, E/S e comandos do operador
 *   (marcadores que o programa lê e nenhum bloco escreve). */
(function () {
  const V = window.Voltix, A = V.App;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fA = (i) => V.fmtA(i);
  const fV = (v) => V.fmtVolt(Math.max(v, 0.0001));
  const mag = (z) => (z ? Math.hypot(z.re, z.im) : 0);
  const deg = (z) => (mag(z) > 1e-9 ? Math.round(Math.atan2(z.im, z.re) * 180 / Math.PI) + '°' : '');
  const fPow = (w) => { const a = Math.abs(w || 0), s = w < 0 ? '−' : ''; return a >= 1e6 ? s + (a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' M' : s + (a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' k'; };
  const dec = (s) => String(s).replace(/(\d)\.(\d)/g, '$1,$2');
  const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };

  // ---------------------------------------------------------------- janela flutuante comum
  function floatWin(id, cls, posKey) {
    let W = document.getElementById(id);
    if (!W) { W = document.createElement('div'); W.id = id; $('#stage').appendChild(W); }
    W.className = 'hwin ' + cls;
    const pos = A[posKey];
    if (pos) { W.style.left = pos.x + 'px'; W.style.top = pos.y + 'px'; W.style.right = 'auto'; }
    return W;
  }
  function dragBy(W, head, posKey) {
    head.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      const st = $('#stage').getBoundingClientRect(), r = W.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => {
        const x = Math.max(0, Math.min(st.width - 80, ev.clientX - st.left - dx)), y = Math.max(0, Math.min(st.height - 40, ev.clientY - st.top - dy));
        A[posKey] = { x, y };
        W.style.left = x + 'px'; W.style.top = y + 'px'; W.style.right = 'auto';
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault();
    };
  }

  // ================================================================ RELÉ DE PROTEÇÃO
  const GRP = { ph: ['50', '51', '51V', '46', '67'], gnd: ['50N', '51N', '50G', '67N'], volt: ['27', '59', '59N', '47'], freq: ['81U', '81O'] };
  const grpOn = (R, g) => GRP[g].some((f) => R.flags[f]);
  // LEDs da frente (cor, rótulo da etiqueta, aceso?)
  const LEDS = [
    ['g', 'Relé OK', (R) => R.ok],
    ['y', 'Partida', (R) => Object.values(R.st).some((s) => s.pk)],
    ['r', 'Trip', (R) => R.trip || R.tripLatch],
    ['r', 'Fase', (R) => grpOn(R, 'ph')],
    ['r', 'Neutro / terra', (R) => grpOn(R, 'gnd')],
    ['r', 'Tensão', (R) => grpOn(R, 'volt')],
    ['r', 'Frequência', (R) => grpOn(R, 'freq')],
    ['y', 'Religamento 79', (R) => R.ar && R.ar.st && R.ar.st !== 'pronto'],
    ['r', 'Bloqueio 79 (LO)', (R) => R.arLO],
    ['r', 'Bloqueio 86', (R) => R.lock],
    ['y', 'Alarme', (R) => (R.st['74TC'] && R.st['74TC'].op) || R.th >= 0.9 || (R.bf && R.bf.op)],
  ];
  const PAGES = ['Medições', 'Funções', 'Entradas e saídas', 'Eventos', 'Último disparo'];
  const rp = () => (A._rp = A._rp || { page: 0, cur: 0 });

  function lcdLines(S, name) {
    const R = S.relay && S.relay[name], P = rp();
    if (!R) return { off: false, lines: ['Aguardando a simulação…'] };
    if (!R.hasBox) return { off: true, lines: ['Sem caixa de bornes', `com o nome ${name}.`, '', 'Coloque o "Relé de proteção —', 'caixa de bornes" no comando.'] };
    if (!R.ok) return { off: true, lines: [R.why || 'relé desligado'] };
    const M = R.meas || {};
    const L = [];
    if (P.page === 0) {
      const Ip = M.Ip || [], kC = M.kCT;
      ['IA', 'IB', 'IC'].forEach((n, i) => L.push(pad(n, 5) + pad(fA(mag(Ip[i])), 11) + pad(deg(Ip[i]), 7) + (kC ? '(' + fA(mag(Ip[i]) / kC) + ')' : '')));
      L.push(pad('3I0', 5) + pad(fA(M.In || 0), 11) + pad('I2', 4) + fA(M.I2 || 0));
      if (M.Vp) {
        L.push(pad('VAB', 5) + pad(fV(M.Vll[0]), 11) + pad('VBC', 4) + fV(M.Vll[1]));
        L.push(pad('VCA', 5) + pad(fV(M.Vll[2]), 11) + pad('3V0', 4) + fV(mag(M.V0x3)));
        const Sa = Math.hypot(M.P || 0, M.Q || 0);
        L.push(pad('P', 5) + pad(fPow(M.P) + 'W', 11) + pad('Q', 4) + fPow(M.Q) + 'var');
        L.push(pad('FP', 5) + pad(Sa > 1 ? (M.P / Sa).toFixed(2).replace('.', ',') : '—', 11) + pad('f', 4) + (M.f || 60).toFixed(2).replace('.', ',') + ' Hz');
      } else {
        L.push('Sem entradas de tensão');
        L.push(pad('f', 5) + (M.f || 60).toFixed(2).replace('.', ',') + ' Hz');
      }
      return { lines: L };
    }
    if (P.page === 1) {
      const fs = R.funcs || [];
      if (!fs.length) return { lines: ['Nenhuma função marcada.', 'Use o símbolo "Relé de proteção —', 'funções" com o mesmo nome.'] };
      P.cur = Math.max(0, Math.min(fs.length - 1, P.cur));
      const top = Math.max(0, Math.min(P.cur - 3, fs.length - 6));
      const rows = fs.slice(top, top + 6).map((f, i) => {
        const s = R.st[f] || {}, k = top + i;
        const state = s.ns ? '—' : f === '79' && R.arLO ? 'BLOQ. (79 LO)' : f === '86' && R.lock ? 'BLOQUEADO' : s.op || (R.flags[f] && f !== '79') ? 'ATUOU' : s.pk ? 'PARTIDA ' + Math.round((s.acc || 0) * 100) + '%' : 'normal';
        const bar = s.pk && !s.op ? ' ' + '▮'.repeat(Math.round((s.acc || 0) * 8)) + '▯'.repeat(8 - Math.round((s.acc || 0) * 8)) : '';
        return { sel: k === P.cur, t: pad(f, 6) + pad(state, 13) + bar };
      });
      const s = R.st[fs[P.cur]] || {};
      return { rows, foot: (s.info || '').slice(0, 52), more: fs.length > 6 ? `${P.cur + 1}/${fs.length}` : '' };
    }
    if (P.page === 2) {
      const bi = (R.biFn || []).map((f, k) => (R.biOn[k] ? '■' : '□') + ' BI' + (k + 1) + ' ' + (f === 'none' ? '' : (V.REL_BI[f] || '').split(' (')[0]));
      const bo = (R.boFn || []).map((f, k) => (R.bo[k] ? '■' : '□') + ' BO' + (k + 1) + ' ' + (f === 'none' ? '' : (V.REL_BO[f] || '').split(' (')[0]));
      const n = Math.max(bi.length, bo.length);
      for (let i = 0; i < n; i++) L.push(pad((bi[i] || '').slice(0, 24), 26) + (bo[i] || '').slice(0, 24));
      return { lines: L.length ? L : ['Sem entradas e saídas binárias'] };
    }
    if (P.page === 3) {
      const ev = R.events || [];
      if (!ev.length) return { lines: ['Nenhum evento registrado'] };
      P.cur = Math.max(0, Math.min(ev.length - 1, P.cur));
      return { rows: ev.slice(P.cur, P.cur + 4).map((e, i) => ({ sel: i === 0, wrap: true, t: dec(e) })), more: `${P.cur + 1}/${ev.length}` };
    }
    // último disparo e o que o relé enxerga
    if (R.last) dec(R.last).split(' · ').forEach((x) => L.push(x));
    else L.push('Nenhum disparo desde o início');
    L.push('');
    L.push(M.kCT ? 'TC: relação ' + String(M.kCT).replace('.', ',') + ':1' : 'TC: nenhum em IL1–IL3');
    if (M.kVT && M.kVT > 1) L.push('TP: relação ' + Math.round(M.kVT).toLocaleString('pt-BR') + ':1');
    if (R.hasF) L.push(R.tripTo && R.tripTo.length ? 'Linha de trip → ' + R.tripTo.join(', ') : 'Sem linha de trip');
    return { lines: L };
  }

  function lcdHtml(S, name) {
    const P = rp(), o = lcdLines(S, name);
    const body = o.rows
      ? o.rows.map((r) => `<div class="${r.sel ? 'inv' : ''}${r.wrap ? ' wrap' : ''}">${esc(r.t)}</div>`).join('') + (o.foot ? `<div class="foot">${esc(o.foot)}</div>` : '')
      : o.lines.map((l) => `<div>${esc(l) || '&nbsp;'}</div>`).join('');
    return { off: !!o.off, title: PAGES[P.page], more: o.more || '', body };
  }

  const tri = (rot) => `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1 L9 5 L2 9 Z" fill="currentColor" transform="rotate(${rot} 5 5)"/></svg>`;
  const hz = (v) => v.toFixed(1).replace('.', ',') + ' Hz';
  function breakerOf(R) { return (R && R.tripTo && R.tripTo[0]) || 'DJ'; }

  A.renderHmiWin = function () {
    const ed = this.ed, S = ed.sim && ed.sim.S;
    const old = document.getElementById('hmiWin');
    if (!S || ed.mode !== 'sim' || !S.hmi || !V.Prot || this.view === 'fbd') { if (old) old.remove(); return; }
    const W = floatWin('hmiWin', 'rly', '_hmiPos'), name = S.hmi, E = S.ens || (S.ens = { v: 100, f: 60, load: 100 });
    W.innerHTML = `
      <div class="rly-head"><b>${esc(name)}</b><span>Relé de proteção</span><button class="hx" data-hmi="x" title="Fechar a IHM">✕</button></div>
      <div class="rly-face">
        <ul class="rly-leds" aria-label="Sinalização">${LEDS.map(([c, t], k) => `<li><i data-led="${k}" class="${c}"></i><span>${esc(t)}</span></li>`).join('')}</ul>
        <div class="rly-main">
          <div class="lcd" id="rlyLcd" tabindex="0" aria-label="Visor do relé (setas navegam)"></div>
          <div class="rly-keys">
            <button data-k="left" title="Página anterior (←)" aria-label="Página anterior">${tri(180)}</button><button data-k="up" title="Sobe (↑)" aria-label="Sobe">${tri(270)}</button><button data-k="down" title="Desce (↓)" aria-label="Desce">${tri(90)}</button><button data-k="right" title="Próxima página (→)" aria-label="Próxima página">${tri(0)}</button>
            <button class="wide" data-hmi="reset" title="Rearma o 86 e apaga os LEDs">Rearme</button>
          </div>
          <div class="rly-ctl">
            <div class="mimic" id="rlyMimic"><i></i><span></span></div>
            <button class="key o" data-hmi="open" title="Abrir o disjuntor">O</button>
            <button class="key i" data-hmi="close" title="Fechar o disjuntor">I</button>
          </div>
        </div>
      </div>
      <details class="rly-bench" ${A._benchOpen === false ? '' : 'open'}>
        <summary>Bancada de ensaio e oscilografia</summary>
        <div class="bench-grid">
          <span>Tensão das fontes</span><input type="range" min="0" max="130" step="1" data-ens="v" value="${E.v}"><b data-ensv="v">${E.v} %</b>
          <span>Frequência</span><input type="range" min="55" max="65" step="0.1" data-ens="f" value="${E.f}"><b data-ensv="f">${hz(E.f)}</b>
          <span>Carga</span><input type="range" min="0" max="400" step="5" data-ens="load" value="${E.load}"><b data-ensv="load">${E.load} %</b>
        </div>
        <p class="bench-note">A falta é aplicada clicando no ponto de falta do esquema. Tensão e carga valem para todo o circuito.</p>
        <canvas id="hmiTrend" width="560" height="230" aria-label="Oscilografia: correntes, tensões e saídas BO dos últimos 30 s"></canvas>
      </details>`;
    W.querySelectorAll('[data-hmi]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.hmi === 'x') { S.hmi = null; this._hmi = null; this.renderHmiWin(); return; }
        V.Prot.request(S, S.hmi, b.dataset.hmi);
      };
    });
    const key = (k) => {
      const P = rp();
      if (k === 'left') { P.page = (P.page + PAGES.length - 1) % PAGES.length; P.cur = 0; }
      if (k === 'right') { P.page = (P.page + 1) % PAGES.length; P.cur = 0; }
      if (k === 'up') P.cur = Math.max(0, P.cur - 1);
      if (k === 'down') P.cur++;
      this.updateRelayHmi();
    };
    W.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => key(b.dataset.k); });
    const lcd = $('#rlyLcd', W);
    lcd.onkeydown = (e) => {
      const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
      if (m) { key(m); e.preventDefault(); e.stopPropagation(); }
    };
    W.querySelectorAll('[data-ens]').forEach((el) => {
      el.oninput = () => {
        const k = el.dataset.ens, v = +el.value;
        E[k] = v;
        const out = W.querySelector(`[data-ensv="${k}"]`);
        if (out) out.textContent = k === 'f' ? hz(v) : v + ' %';
      };
    });
    $('details', W).ontoggle = (e) => { A._benchOpen = e.target.open; };
    dragBy(W, $('.rly-head', W), '_hmiPos');
    this.updateRelayHmi();
  };

  A.updateRelayHmi = function () {
    const W = document.getElementById('hmiWin'), S = this.ed.sim && this.ed.sim.S;
    if (!W || !S || !S.hmi) return;
    const R = S.relay && S.relay[S.hmi];
    W.querySelectorAll('[data-led]').forEach((el) => { const f = LEDS[+el.dataset.led][2]; el.classList.toggle('on', !!(R && R.ok && f(R))); });
    const o = lcdHtml(S, S.hmi), lcd = $('#rlyLcd', W);
    lcd.classList.toggle('off', o.off);
    const html = `<div class="lcd-top"><span>${esc(o.title)}</span><span>${esc(o.more || rp().page + 1 + '/' + PAGES.length)}</span></div><div class="lcd-body">${o.body}</div>`;
    if (html !== lcd._h) { lcd.innerHTML = html; lcd._h = html; }
    const mim = $('#rlyMimic', W), st = R && R.ok ? R.closed : null;
    mim.className = 'mimic ' + (st === true ? 'closed' : st === false ? 'open' : 'unk');
    $('span', mim).textContent = `${breakerOf(R)} ${st === true ? 'fechado' : st === false ? 'aberto' : '—'}`;
    mim.title = st === null ? 'Estado do disjuntor desconhecido: ligue o contato 52a ou 52b a uma entrada binária' : '';
  };

  // ================================================================ CLP — painel do operador
  // limites dos comparadores (IN1 vindo de um "Ler valor analógico" e IN2 livre) por endereço
  function cmpMarks(cpu) {
    const out = {};
    for (const p of A.project.plcs) {
      if (V.plcCpuOf(p) !== cpu || V.isHmi(p)) continue;
      const comp = V.plcCompile(p), { uf, drivers, byId } = comp;
      for (const b of p.comps) {
        if (b.type !== 'fb_cmp') continue;
        const src = (drivers.get(uf.f(b.id + ':0')) || []).map((id) => byId.get(id)).find((x) => x && x.type === 'fb_ain');
        if (!src || (drivers.get(uf.f(b.id + ':1')) || []).length) continue;
        const r = uf.f(b.id + ':2');
        const dst = p.comps.filter((x) => (x.type === 'fb_out' || x.type === 'fb_alarm') && uf.f(x.id + ':0') === r).map((x) => V.normTag(x.props.tag));
        (out[V.normTag(src.props.tag)] ||= []).push({ op: b.props.op, k: +b.props.k || 0, hy: Math.max(0, +b.props.hy || 0), to: dst, id: b.id });
      }
    }
    return out;
  }
  // comandos do operador: marcadores lidos pelo programa e que nenhum bloco escreve
  function operatorTags(cpu) {
    const read = new Map(), written = new Set();
    for (const p of A.project.plcs) {
      if (V.plcCpuOf(p) !== cpu || V.isHmi(p)) continue;
      for (const b of p.comps) {
        if (!b.props.tag) continue;
        const t = V.normTag(b.props.tag);
        if (V.tagKind(t) !== 'M') continue;
        if (b.type === 'fb_in') read.set(t, read.get(t) === 'num' ? 'num' : 'bit');
        if (b.type === 'fb_ain') read.set(t, 'num');
        if (b.type === 'fb_out' || b.type === 'fb_aout' || b.type === 'fb_alarm') written.add(t);
      }
    }
    return [...read].filter(([t]) => !written.has(t)).sort((a, b) => a[0].localeCompare(b[0], 'pt', { numeric: true }));
  }
  // faixa e unidade de cada AI (do transmissor ligado ao canal) e de cada AQ (do indicador)
  function analogInfo(cpu) {
    const info = {}, sim = A.ed.sim, last = sim && sim.last;
    if (!last) return info;
    for (const c of sim.doc.comps) {
      const d = V.defs[c.type];
      if (!d || c.props.name !== cpu || (d.plcCard !== 'AI' && d.plcCard !== 'AQ')) continue;
      for (let k = 0; k < d.channels; k++) {
        const r = last.uf.f(c.id + ':' + k), tag = V.plcAddr(d.plcCard, (+c.props.start || 1) + k);
        const dev = sim.doc.comps.find((t) => (t.type === (d.plcCard === 'AI' ? 'tx_an' : 'ind_an')) && last.uf.f(t.id + ':0') === r);
        if (!dev) continue;
        info[tag] = d.plcCard === 'AI' ? { min: +dev.props.min || 0, max: +dev.props.max || 100, un: dev.props.un, dev: dev.props.name, gr: dev.props.gr } : { un: dev.props.un, dev: dev.props.name };
      }
    }
    // AQ sem faixa: usa a do AI de mesma unidade
    for (const [t, i] of Object.entries(info)) if (i.max === undefined) { const a = Object.values(info).find((x) => x.max !== undefined && x.un === i.un); i.min = a ? a.min : 0; i.max = a ? a.max : 100; }
    return info;
  }

  V.hmiMarks = cmpMarks;
  // contexto de cada CLP para as telas e o painel (montado na 1ª varredura da simulação; V.hmiX[cpu])
  function hmiCtx(cpu) {
    const box = (V.hmiX = V.hmiX || {});
    if (box[cpu]) return box[cpu];
    const io = A.plcIO(cpu), sample = new Set([...io.di, ...io.dq].filter((t) => /^A[IQ]\./.test(t)));
    for (const p of V.hmiScreens(cpu)) for (const c of p.comps) if (c.type === 'hmi_trend') for (const k of ['tag1', 'tag2', 'tag3']) if (c.props[k]) sample.add(V.normTag(c.props[k]));
    const x = { cpu, io, tags: A.cpuTags(cpu), marks: cmpMarks(cpu), an: analogInfo(cpu), alm: almState(cpu), hist: hist(cpu), sample: [...sample] };
    if (A.ed.sim && A.ed.sim.last) box[cpu] = x;
    return x;
  }
  // a cada varredura: hora de entrada/saída dos alarmes e amostras para as tendências (0,25 s, últimos 62 s)
  function track(cpuName, S) {
    const cpu = S.cpu[cpuName];
    if (!cpu) return null;
    const x = hmiCtx(cpuName), H = x.hist, al = x.alm;
    if (!H.length || S.t - H[H.length - 1].t >= 0.25) { const v = {}; for (const t of x.sample) v[t] = V.hmiVal(cpu, t); H.push({ t: S.t, v }); while (H.length && S.t - H[0].t > 62) H.shift(); }
    for (const t of x.io.a) {
      const on = !!cpu.A[t], a = al[t];
      if (on && (!a || !a.on)) al[t] = { on: true, at: S.t, ack: false };
      else if (!on && a && a.on) { a.on = false; a.out = S.t; }
    }
    x.t = S.t; x.run = cpu.run;
    return x;
  }

  // ---------------------------------------------------------------- painel de operação 7″ (tela + teclas F1–F6)
  // Teclas físicas sob a tela; a função de cada uma aparece na faixa inferior da tela, logo acima dela.
  const SCREENS = { ov: 'Visão geral', alm: 'Alarmes', trend: 'Tendência', io: 'Entradas e saídas', sys: 'Sistema' };
  const FKEYS = [['F1', 'ov', 'Visão geral'], ['F2', 'alm', 'Alarmes'], ['F3', 'trend', 'Tendência'], ['F4', 'io', 'E/S'], ['F5', 'ack', 'Reconhecer'], ['F6', 'sys', 'Sistema']];
  const ops = () => (A._op = A._op || { page: 'ov' });
  const almState = (cpu) => ((A._alm = A._alm || {})[cpu] = (A._alm || {})[cpu] || {});
  const hist = (cpu) => ((A._opHist = A._opHist || {})[cpu] = (A._opHist || {})[cpu] || []);
  const PENS = ['#1f5fa8', '#7b3f98', '#2f7a55', '#a35a14'];
  const clock = (t) => { const s = Math.floor(t), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return [h, m, s % 60].map((x) => String(x).padStart(2, '0')).join(':'); };

  // símbolo do equipamento conforme a descrição do endereço (bomba, motor, sinalização ou contator)
  function eqKind(desc) {
    if (/bomba|pump/i.test(desc)) return 'pump';
    if (/motor|ventila|exaust|compressor/i.test(desc)) return 'motor';
    if (/alarme|sinaliz|l[âa]mpada|luz|buzina|sirene|\(H\d/i.test(desc)) return 'lamp';
    return 'coil';
  }
  function eqSvg(kind, on) {
    const f = on ? '#2a2f34' : '#dde0e3', s = '#2a2f34', t = on ? '#dde0e3' : '#2a2f34';
    if (kind === 'pump') return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="22" cy="26" r="15" fill="${f}" stroke="${s}" stroke-width="2"/><path d="M22 11 H44 V19 H34" fill="none" stroke="${s}" stroke-width="2"/><path d="M14 18 L32 26 L14 34 Z" fill="${t}"/></svg>`;
    if (kind === 'motor') return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="${f}" stroke="${s}" stroke-width="2"/><text x="24" y="30" text-anchor="middle" font-size="17" font-weight="700" fill="${t}">M</text></svg>`;
    if (kind === 'lamp') return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="14" fill="${f}" stroke="${s}" stroke-width="2"/><path d="M14 14 L34 34 M34 14 L14 34" stroke="${t}" stroke-width="2"/></svg>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="12" width="28" height="24" fill="${f}" stroke="${s}" stroke-width="2"/><path d="M16 30 L32 18" stroke="${t}" stroke-width="2"/></svg>`;
  }
  // reservatório / indicador vertical com os limites do programa
  function vessel(t, v, i, marks, desc, alarmTags) {
    const lo = i ? i.min : 0, hi = i ? i.max : 100, span = hi - lo || 1;
    const p = (x) => Math.max(0, Math.min(100, ((x - lo) / span) * 100));
    const tank = i && /n[íi]vel/i.test((i.gr || '') + ' ' + desc);
    const mk = (marks || []).map((k) => {
      const alm = k.to.some((x) => alarmTags.includes(x));
      const back = k.hy && (k.op === '<' || k.op === '≤') ? k.k + k.hy : k.hy && (k.op === '>' || k.op === '≥') ? k.k - k.hy : null;
      const tip = `${k.op} ${V.fmtNum(k.k)}${back !== null ? `, volta em ${V.fmtNum(back)}` : ''}${k.to.length ? ' → ' + k.to.join(', ') : ''}`;
      return `<i class="lim${alm ? ' a' : ''}" style="bottom:${p(k.k)}%" title="${esc(tip)}"><b>${esc(k.op + ' ' + V.fmtNum(k.k))}</b></i>` +
        (back !== null ? `<i class="lim back${alm ? ' a' : ''}" style="bottom:${p(back)}%" title="${esc(tip)}"></i>` : '');
    }).join('');
    const num = typeof v === 'number';
    return `<figure class="vsl${tank ? ' tank' : ''}">
      <figcaption><b>${esc((i && i.dev) || t)}</b><span>${esc(desc)}</span></figcaption>
      <div class="vsl-body"><span class="lvl" style="height:${num ? p(v) : 0}%"></span>${mk}<em class="ax hi">${esc(V.fmtNum(hi))}</em><em class="ax lo">${esc(V.fmtNum(lo))}</em></div>
      <div class="vsl-val"><span class="io-f">${num ? esc(V.fmtNum(v)) : '—'}</span><small>${esc(i ? i.un : '')}</small></div>
    </figure>`;
  }

  A.renderPlcHmi = function () {
    const ed = this.ed, S = ed.sim && ed.sim.S;
    const old = document.getElementById('plcHmi');
    const cpuName = S && S.plcHmi;
    if (!S || ed.mode !== 'sim' || !cpuName || !S.cpu || !S.cpu[cpuName]) { if (old) old.remove(); return; }
    const W = floatWin('plcHmi', 'dev', '_opPos');
    const tags = this.cpuTags(cpuName), io = this.plcIO(cpuName);
    const used = new Set();
    for (const p of this.project.plcs) if (V.plcCpuOf(p) === cpuName) for (const b of p.comps) if (b.props.tag) used.add(V.normTag(b.props.tag));
    // com telas montadas no editor: F1–F4 = telas, depois Alarmes e Reconhecer; sem telas: páginas automáticas
    const screens = V.hmiScreens(cpuName);
    const keys = screens.length ? V.hmiKeys(cpuName).map((k) => [k.f, k.a, k.label]) : FKEYS;
    const O0 = ops(), okPage = (pg) => (pg.startsWith('scr:') ? screens.some((p) => 'scr:' + p.name === pg) : !!SCREENS[pg] && !(screens.length && pg === 'ov'));
    if (O0.cpu !== cpuName || !okPage(O0.page || '')) { O0.cpu = cpuName; O0.page = keys[0][1]; O0.sel = null; }
    this._opCtx = { cpu: cpuName, tags, io, used, keys, marks: cmpMarks(cpuName), opTags: operatorTags(cpuName), an: analogInfo(cpuName), sheets: this.project.plcs.filter((p) => V.plcCpuOf(p) === cpuName && !V.isHmi(p)).map((p) => p.name), screens: screens.map((p) => p.name) };
    W.innerHTML = `
      <div class="dev-top"><b>${esc(cpuName)}</b><span>Painel de operação 7″</span>
        <span class="dev-led" id="ledRun"><i></i>Run</span><span class="dev-led" id="ledAlm"><i></i>Alarme</span>
        <button class="hx" data-op="x" title="Fechar o painel">✕</button></div>
      <div class="scr">
        <div class="scr-head"><b id="scrTitle"></b><button class="scr-alm" id="scrAlm" title="Abrir os alarmes"></button><span id="scrClock"></span></div>
        <div class="scr-body" id="opPage"></div>
        <div class="scr-soft">${keys.map(([k, , t]) => `<span data-soft="${k}">${esc(t)}</span>`).join('')}</div>
      </div>
      <div class="dev-keys">${keys.map(([k, a, t]) => `<button data-fk="${esc(a)}" title="${esc(t)}">${k}</button>`).join('')}</div>`;
    $('[data-op="x"]', W).onclick = () => { S.plcHmi = null; this.renderPlcHmi(); };
    const ackAll = () => { for (const a of Object.values(almState(cpuName))) a.ack = true; };
    W.querySelectorAll('[data-fk]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.fk, O = ops();
        if (a === 'ack') { if (O.page === 'alm' && O.sel) { const x = almState(cpuName)[O.sel]; if (x) x.ack = true; O.sel = null; } else ackAll(); }
        else { O.page = a; O.sel = null; }
        this.updatePlcHmi(true);
      };
    });
    $('#scrAlm', W).onclick = () => { ops().page = 'alm'; this.updatePlcHmi(true); };
    // ações de toque dentro da tela (delegadas: a página é redesenhada a cada varredura)
    const page = $('#opPage', W);
    page.onclick = (e) => {
      const cpu = S.cpu[cpuName], row = e.target.closest('[data-row]'), b = e.target.closest('button');
      if (row) { const O = ops(); O.sel = O.sel === row.dataset.row ? null : row.dataset.row; }
      if (b && b.dataset.bit) cpu.M[b.dataset.bit] = !cpu.M[b.dataset.bit];
      if (b && b.dataset.step) { const [t, d] = b.dataset.step.split('|'); cpu.M[t] = Math.round(((+cpu.M[t] || 0) + +d) * 100) / 100; }
      this.updatePlcHmi(true);
    };
    // telas desenhadas: toque nos objetos (botões, campos, troca de tela, lista de alarmes)
    let held = null;
    const scrOf = () => { const O = ops(); return O.page.startsWith('scr:') ? this.project.plcs.find((p) => V.isHmi(p) && p.name === O.page.slice(4)) : null; };
    const ui = { nav: (n) => { ops().page = 'scr:' + n; this.updatePlcHmi(true); }, toast: (s) => this.toast(s), keypad: null };
    page.onpointerdown = (e) => {
      const cv = e.target.closest('canvas.scr-cv'), scr = cv && scrOf(), st = scr && S.plc[scr.name];
      if (!st || e.button !== 0) return;
      const r = cv.getBoundingClientRect(), wx = ((e.clientX - r.left) / r.width) * V.HMI.W, wy = ((e.clientY - r.top) / r.height) * (V.HMI.BOT - V.HMI.TOP) + V.HMI.TOP;
      const c = V.hmiHit(scr, wx, wy);
      if (!c) return;
      e.preventDefault();
      ui.keypad = (o) => V.hmiKeypad(e.clientX, e.clientY, Object.assign({}, o, { ok: (v) => { o.ok(v); this.updatePlcHmi(true); } }));
      if (V.hmiAct(c, 'down', { x: wx - c.x, y: wy - c.y }, ui, st)) { held = { c, st }; this.updatePlcHmi(true); }
    };
    const up = () => { if (held) { V.hmiAct(held.c, 'up', { x: 0, y: 0 }, ui, held.st); held = null; this.updatePlcHmi(true); } };
    page.onpointerup = up; page.onpointerleave = up;
    page.onchange = (e) => {
      const el = e.target;
      if (!el.dataset.sp) return;
      const v = parseFloat(String(el.value).replace(',', '.'));
      if (isFinite(v)) S.cpu[cpuName].M[el.dataset.sp] = v;
      this.updatePlcHmi(true);
    };
    dragBy(W, $('.dev-top', W), '_opPos');
    this.updatePlcHmi(true);
  };

  function drawTrendPlc(cv, H, tags, an) {
    const ctx = cv && cv.getContext('2d');
    if (!ctx) return;
    const Wd = cv.width, Ht = cv.height, xL = 44, xR = Wd - 10, yT = 10, yB = Ht - 22;
    ctx.clearRect(0, 0, Wd, Ht);
    ctx.fillStyle = '#eef0f2'; ctx.fillRect(xL, yT, xR - xL, yB - yT);
    ctx.font = '11px Tahoma, Verdana, sans-serif'; ctx.fillStyle = '#3b4249'; ctx.strokeStyle = '#c3c8cd'; ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const y = yT + ((yB - yT) * k) / 4; ctx.beginPath(); ctx.moveTo(xL, y); ctx.lineTo(xR, y); ctx.stroke(); ctx.fillText(String(100 - 25 * k), 8, y + 4); }
    ctx.strokeStyle = '#8b9197'; ctx.strokeRect(xL, yT, xR - xL, yB - yT);
    if (H.length < 2) { ctx.fillText('Aguardando amostras…', xL + 8, yT + 18); return; }
    const t1 = H[H.length - 1].t, t0 = Math.max(H[0].t, t1 - 60);
    const X = (t) => xL + ((t - t0) / Math.max(1e-6, t1 - t0)) * (xR - xL);
    tags.forEach((tag, k) => {
      const i = an[tag], lo = i ? i.min : 0, hi = i ? i.max : 100, span = hi - lo || 1;
      ctx.strokeStyle = PENS[k % PENS.length]; ctx.lineWidth = 2; ctx.beginPath();
      let first = true;
      for (const s of H) {
        if (s.t < t0 || typeof s.v[tag] !== 'number') continue;
        const y = yB - Math.max(0, Math.min(1, (s.v[tag] - lo) / span)) * (yB - yT);
        first ? ctx.moveTo(X(s.t), y) : ctx.lineTo(X(s.t), y); first = false;
      }
      ctx.stroke();
    });
    ctx.fillStyle = '#3b4249';
    ctx.fillText(clock(t0), xL, Ht - 6); ctx.textAlign = 'right'; ctx.fillText(clock(t1), xR, Ht - 6); ctx.fillText('% da faixa', xR, yT - 0 + 12); ctx.textAlign = 'left';
  }

  A.updatePlcHmi = function (force) {
    const W = document.getElementById('plcHmi'), S = this.ed.sim && this.ed.sim.S, X = this._opCtx;
    if (!W || !S || !X || !S.cpu || !S.cpu[X.cpu]) return;
    const cpu = S.cpu[X.cpu], { tags, io, used, marks, opTags, an } = X, O = ops();
    const shown = (t) => used.has(t) || !!tags[t] || !!an[t];
    const val = (t) => { const k = V.tagKind(t); return k === 'DI' || k === 'AI' ? cpu.I[t] : k === 'DO' || k === 'AQ' ? cpu.Q[t] : cpu.M[t]; };
    const desc = (t) => tags[t] || (an[t] && an[t].dev) || '';
    const anaTags = [...io.di, ...io.dq].filter((t) => /^A[IQ]\./.test(t) && shown(t));
    // histórico para a tendência (uma amostra a cada 0,25 s de simulação, últimos 60 s)
    track(X.cpu, S);
    const H = hist(X.cpu), al = almState(X.cpu);
    const pend = io.a.map((t) => ({ ...(al[t] || { on: false }), t })).filter((a) => a.on || (a.at !== undefined && !a.ack));
    const unack = pend.filter((a) => !a.ack), active = pend.filter((a) => a.on);
    // moldura: LEDs
    $('#ledRun', W).className = 'dev-led' + (cpu.run ? ' g' : '');
    $('#ledAlm', W).className = 'dev-led' + (unack.length ? ' r blink' : active.length ? ' r' : '');
    // cabeçalho da tela
    const scr = O.page.startsWith('scr:') ? this.project.plcs.find((p) => V.isHmi(p) && p.name === O.page.slice(4)) : null;
    $('#scrTitle', W).textContent = scr ? scr.page.title || scr.name : SCREENS[O.page];
    $('#scrClock', W).textContent = clock(S.t);
    const top = unack.sort((a, b) => b.at - a.at)[0] || active[0];
    const ab = $('#scrAlm', W);
    ab.className = 'scr-alm' + (top ? (top.on ? (top.ack ? ' act' : ' new') : ' ret') : '');
    ab.innerHTML = top ? `<b>${esc(top.t)}</b> ${esc(tags[top.t] || 'Alarme')}${pend.length > 1 ? `<span>+${pend.length - 1}</span>` : ''}` : cpu.run ? 'Sem alarmes' : 'CPU em STOP';
    W.querySelectorAll('[data-soft]').forEach((s, k) => s.classList.toggle('on', X.keys[k][1] === O.page));
    let h = '';
    if (!cpu.run) h += '<div class="scr-msg">A CPU está em STOP: sem alimentação 24 Vcc nos bornes L+ e M. As saídas estão desligadas.</div>';
    if (scr) h += '<canvas class="scr-cv" width="1200" height="612"></canvas>';
    else if (O.page === 'ov') {
      const ai = anaTags.filter((t) => /^AI/.test(t)), aq = anaTags.filter((t) => /^AQ/.test(t));
      const dq = io.dq.filter((t) => V.tagKind(t) === 'DO' && shown(t));
      h += '<div class="ov">';
      if (ai.length) h += `<div class="ov-an">${ai.map((t) => vessel(t, val(t), an[t], marks[t], desc(t), io.a)).join('')}</div>`;
      h += '<div class="ov-side">';
      if (dq.length) h += `<div class="ov-eq">${dq.map((t) => { const on = !!val(t); return `<div class="eqi${on ? ' on' : ''}" title="${esc(t)}">${eqSvg(eqKind(desc(t)), on)}<span><b>${esc(desc(t) || t)}</b><em>${on ? 'Ligado' : 'Desligado'}</em></span></div>`; }).join('')}</div>`;
      const di = io.di.filter((t) => V.tagKind(t) === 'DI' && tags[t]);
      if (di.length) h += `<div class="ov-di">${di.map((t) => `<span class="${val(t) ? 'on' : ''}" title="${esc(t)}"><i></i>${esc(tags[t])}</span>`).join('')}</div>`;
      if (aq.length) h += `<div class="ov-aq">${aq.map((t) => `<div class="aqf"><span>${esc(desc(t) || t)}</span><b class="io-f">${esc(V.fmtNum(val(t)))}<small>${esc(an[t] ? an[t].un : '')}</small></b></div>`).join('')}</div>`;
      if (opTags.length) {
        h += '<div class="ov-cmd">';
        for (const [t, kind] of opTags) {
          const v = cpu.M[t];
          if (kind === 'bit') h += `<button class="tbtn${v ? ' on' : ''}" data-bit="${esc(t)}" aria-pressed="${!!v}"><span>${esc(tags[t] || t)}</span><b>${v ? 'Ligado' : 'Desligado'}</b></button>`;
          else h += `<div class="spf"><span>${esc(tags[t] || t)}</span><span class="sp"><button class="tbtn sm" data-step="${esc(t)}|-1" aria-label="Diminuir">−</button><input class="io-f" data-sp="${esc(t)}" value="${esc(V.fmtNum(+v || 0))}" inputmode="decimal" aria-label="${esc(tags[t] || t)}"><button class="tbtn sm" data-step="${esc(t)}|1" aria-label="Aumentar">+</button></span></div>`;
        }
        h += '</div>';
      }
      if (!ai.length && !dq.length && !aq.length && !opTags.length) h += '<div class="scr-msg">O programa deste CLP ainda não usa entradas, saídas ou marcadores.</div>';
      h += '</div></div>';
    } else if (O.page === 'alm') {
      if (!io.a.length) h += '<div class="scr-msg">O programa não tem blocos "Alarme ao SCADA". Cada um deles vira uma linha desta lista.</div>';
      else {
        const rows = io.a.map((t) => ({ ...(al[t] || { on: false }), t })).sort((a, b) => (b.on - a.on) || ((b.at || 0) - (a.at || 0)));
        h += '<table class="almv"><thead><tr><th>Hora</th><th>Nº</th><th>Texto do alarme</th><th>Estado</th></tr></thead><tbody>';
        for (const a of rows) {
          const cls = a.on ? (a.ack ? 'act' : 'new') : a.at !== undefined && !a.ack ? 'ret' : 'ok';
          const st = { new: 'Ativo', act: 'Ativo, reconhecido', ret: 'Normalizado', ok: 'Normal' }[cls];
          h += `<tr class="${cls}${O.sel === a.t ? ' sel' : ''}" data-row="${esc(a.t)}"><td>${a.at !== undefined ? clock(a.at) : '—'}</td><td>${esc(a.t)}</td><td>${esc(tags[a.t] || '')}</td><td>${st}</td></tr>`;
        }
        h += `</tbody></table><div class="scr-note">${unack.length ? `${unack.length} sem reconhecimento. F5 reconhece ${O.sel ? 'o alarme selecionado' : 'todos'}.` : 'Todos os alarmes estão reconhecidos.'}</div>`;
      }
    } else if (O.page === 'trend') {
      if (!anaTags.length) h += '<div class="scr-msg">Nenhum valor analógico em uso: ligue um transmissor a uma entrada AI.</div>';
      else h += `<canvas id="opTrend" width="600" height="214"></canvas><div class="pens">${anaTags.map((t, k) => `<span><i style="background:${PENS[k % PENS.length]}"></i><b>${esc(t)}</b> ${esc(desc(t))} <em class="io-f">${esc(V.fmtNum(val(t)))} ${esc(an[t] ? an[t].un : '')}</em></span>`).join('')}</div>`;
    } else if (O.page === 'io') {
      const cell = (t) => { const v = val(t), num = typeof v === 'number' || /^A[IQ]\./.test(t); return `<tr class="${!num && v ? 'on' : ''}"><td><i></i>${esc(t)}</td><td>${esc(desc(t))}</td><td class="io-f">${num ? esc(V.fmtNum(v)) : v ? '1' : '0'}</td></tr>`; };
      const tbl = (title, list) => (list.length ? `<table class="iov"><caption>${title}</caption><tbody>${list.map(cell).join('')}</tbody></table>` : '');
      h += `<div class="io-cols">${tbl('Entradas', io.di)}${tbl('Saídas', io.dq)}${tbl('Marcadores', io.m)}</div>`;
    } else {
      const rows = [['Nome do CLP', X.cpu], ['Estado da CPU', cpu.run ? 'RUN' : 'STOP'], ['Ciclo de varredura', '50 ms'], ['Tempo de simulação', clock(S.t)], ['Folhas de programa', X.sheets.join(', ') || '—'],
        ['Entradas', String(io.di.length)], ['Saídas', String(io.dq.length)], ['Marcadores', String(io.m.length)], ['Alarmes ativos', String(active.length)]];
      h += `<table class="sysv"><tbody>${rows.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>`;
    }
    const page = $('#opPage', W);
    // não redesenha enquanto o operador digita um valor de ajuste
    if (!force && page.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    if (force || h !== page._h) { page.innerHTML = h; page._h = h; }
    page.classList.toggle('cv', !!scr);
    if (O.page === 'trend') drawTrendPlc($('#opTrend', W), H, anaTags, an);
    if (scr) {
      const cv = $('canvas.scr-cv', page), ctx = cv.getContext('2d'), k = cv.width / V.HMI.W, st = S.plc[scr.name];
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#c6cacf'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(k, 0, 0, k, 0, -V.HMI.TOP * k);
      if (st) for (const c of scr.comps) V.drawComp(ctx, c, k, { S: st });
    }
  };

  // ---------------------------------------------------------------- ligações com o resto da aplicação
  const baseTick = A.onSimTick;
  A.onSimTick = function () {
    baseTick.apply(this, arguments);
    const S = this.ed.sim && this.ed.sim.S;
    if (!S || this.ed.mode !== 'sim') return;
    for (const n of Object.keys(S.cpu || {})) track(n, S);
    if (S.hmi && this.view !== 'fbd') this.updateRelayHmi();
    if ((S.plcHmi || null) !== (this._plcHmiOpen || null)) { this._plcHmiOpen = S.plcHmi || null; this.renderPlcHmi(); }
    else if (S.plcHmi) this.updatePlcHmi();
  };
  const baseMode = A.onMode;
  A.onMode = function () {
    baseMode.apply(this, arguments);
    V.hmiX = {};
    if (this._opMode !== this.ed.mode) { this._op = null; this._opMode = this.ed.mode; } // cada simulação começa na 1ª tela do painel
    if (this.ed.mode !== 'sim') { this._alm = {}; this._opHist = {}; this._plcHmiOpen = null; }
    this.renderPlcHmi();
  };
  // painel da simulação: atalhos para abrir as IHMs
  const basePanel = A.renderSimPanel;
  A.renderSimPanel = function () {
    basePanel.apply(this, arguments);
    const S = this.ed.sim && this.ed.sim.S, box = $('#props');
    if (!S || !box || this.view === 'fbd' || $('#simIhms', box)) return;
    const relays = [...new Set(this.allComps().filter((c) => c.type === 'rele_c' && c.props.name).map((c) => c.props.name))];
    const cpus = Object.keys(S.cpu || {});
    if (!relays.length && !cpus.length) return;
    const d = document.createElement('div');
    d.id = 'simIhms';
    d.innerHTML = '<label>Painéis</label><div class="ihm-btns">' + relays.map((n) => `<button class="btn" data-r="${esc(n)}">Relé ${esc(n)}</button>`).join('') + cpus.map((n) => `<button class="btn" data-c="${esc(n)}">CLP ${esc(n)}</button>`).join('') + '</div>';
    const sub = $('.sub', box);
    (sub ? sub.nextSibling : box.firstChild) ? box.insertBefore(d, sub ? sub.nextSibling : box.firstChild) : box.appendChild(d);
    d.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => { S.hmi = b.dataset.r; this.renderHmiWin(); this._hmi = S.hmi; }; });
    d.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { S.plcHmi = b.dataset.c; }; });
  };
})();
