/* Voltix — motor de simulação lógica-elétrica
 * Modelo: redes equipotenciais por união de fios + contatos fechados.
 * Cargas (bobinas, lâmpadas, motores) são energizadas quando seus terminais
 * enxergam um par válido de potenciais (fase/neutro, fase/fase, +/−).
 * Duas redes com par válido unidas por condutor = curto-circuito → atua a proteção. */
(function () {
  const V = window.Voltix;

  class Sim {
    constructor() { this.S = null; }

    // Aceita um projeto com várias folhas ({sheets, plcs}) ou um documento simples ({comps, wires, plcs}).
    // As folhas são simuladas juntas: a topologia é calculada por folha e os rótulos de rede com o
    // mesmo nome ligam condutores de folhas diferentes.
    start(src) {
      let sheets = src.sheets ? src.sheets.filter((s) => !s.legend) : [src];
      // modo treinamento: fios rompidos (ocultos) saem da topologia
      const TR = V.training && V.training.on ? V.training : null;
      this.train = TR;
      if (TR && TR.wire.size) sheets = sheets.map((s) => Object.assign({}, s, { wires: s.wires.filter((w) => !TR.wire.has(w.id)) }));
      this.doc = { comps: sheets.flatMap((s) => s.comps), wires: sheets.flatMap((s) => s.wires) };
      const unions = [], tunions = [];
      for (const s of sheets) { const t = V.buildTopo(s); unions.push(...t.unions); tunions.push(...t.tunions); }
      const byNet = {};
      for (const c of this.doc.comps) if (V.defs[c.type] && V.defs[c.type].netLabel && c.props.name) (byNet[c.props.name] ||= []).push(c.id + ':0');
      for (const ids of Object.values(byNet)) for (let i = 1; i < ids.length; i++) unions.push([ids[0], ids[i]]);
      this.topo = { unions, tunions };
      this.S = { t: 0, coil: {}, timer: {}, manual: {}, thermal: {}, dev: {}, en: {}, wirePot: {}, log: [], halt: null, faultT: {}, shortNet: null, dial: {}, latch: {}, tele: {}, flash: {}, plc: {}, cpu: {} };
      // posição inicial das chaves
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !c.props.name) continue;
        if (d.link === 'manual' && d.interact === 'toggle' && c.props.init === 'acionado') this.S.manual[c.props.name] = true;
        if (d.link === 'dial' && c.props.initPos !== undefined && this.S.dial[c.props.name] === undefined) {
          const k = d.dialLabels.indexOf(c.props.initPos);
          if (k >= 0) this.S.dial[c.props.name] = k;
        }
      }
      // programas de CLP: várias folhas de programa podem pertencer ao mesmo CLP (CPU)
      this.plcs = (src.plcs || []).map((p) => {
        const cpuName = V.plcCpuOf(p);
        const cpu = this.S.cpu[cpuName] || (this.S.cpu[cpuName] = { I: {}, Q: {}, M: {}, A: {}, run: null, name: cpuName });
        const st = V.plcNewState(p, cpu);
        st.comp = V.plcCompile(p);
        this.S.plc[p.name] = st;
        return { p, st, cpu };
      });
      this.solve();
      this.scanPlcs(0);
      this.solve();
    }

    // Ciclo de varredura: lê as entradas (cartões DI e entradas avulsas), executa as folhas do programa e atualiza as saídas
    scanPlcs(dt) {
      const S = this.S;
      const clear = (o) => { for (const k of Object.keys(o)) delete o[k]; };
      for (const cpu of Object.values(S.cpu)) {
        const mine = this.doc.comps.filter((c) => V.defs[c.type] && V.defs[c.type].plcCard && c.props.name === cpu.name);
        const cpus = mine.filter((c) => c.type === 'plc_cpu');
        const run = !cpus.length || cpus.some((c) => S.en[c.id] && S.en[c.id].on);
        clear(cpu.I);
        for (const c of mine) {
          const d = V.defs[c.type];
          const pairs = (S.en[c.id] && S.en[c.id].pairs) || [];
          if (d.plcCard === 'DI') for (let k = 0; k < d.channels; k++) cpu.I[V.plcAddr('DI', (+c.props.start || 1) + k)] = !!pairs[k];
          if (d.plcCard === 'DI1') cpu.I[V.normTag(c.props.addr)] = cpu.I[V.normTag(c.props.addr)] || !!pairs[0];
          // entradas analógicas: valor do transmissor ligado ao borne do canal
          if (d.plcCard === 'AI' && this.last) for (let k = 0; k < d.channels; k++) {
            const r = this.last.uf.f(c.id + ':' + k);
            const tx = this.doc.comps.find((t) => t.type === 'tx_an' && this.last.uf.f(t.id + ':0') === r);
            if (tx) cpu.I[V.plcAddr('AI', (+c.props.start || 1) + k)] = S.anv && S.anv[tx.id] !== undefined ? S.anv[tx.id] : +tx.props.val || 0;
          }
        }
        const before = { ...cpu.Q }, beforeA = { ...cpu.A };
        const pages = this.plcs.filter((x) => x.cpu === cpu);
        if (run) for (const { st } of pages) V.plcRun(st.comp, st, dt);
        // saídas analógicas → indicadores ligados ao borne do canal
        if (this.last) for (const c of mine) {
          const d = V.defs[c.type];
          if (d.plcCard !== 'AQ') continue;
          for (let k = 0; k < d.channels; k++) {
            const r = this.last.uf.f(c.id + ':' + k), v = cpu.Q[V.plcAddr('AQ', (+c.props.start || 1) + k)];
            for (const t of this.doc.comps) if (t.type === 'ind_an' && this.last.uf.f(t.id + ':0') === r) (S.anv || (S.anv = {}))[t.id] = run && typeof v === 'number' ? v : undefined;
          }
        }
        else { clear(cpu.Q); clear(cpu.M); clear(cpu.A); for (const { st } of pages) { st.val = {}; st.tm = {}; st.net = new Map(); } }
        if (run !== cpu.run) this.log(`${cpu.name}: ${run ? 'RUN' : 'STOP (CPU sem alimentação)'}`);
        cpu.run = run;
        for (const k of Object.keys({ ...before, ...cpu.Q }).sort()) if (V.tagKind(k) !== 'AQ' && !!before[k] !== !!cpu.Q[k]) this.log(`${cpu.name}: ${k} = ${cpu.Q[k] ? 1 : 0}`);
        for (const k of Object.keys({ ...beforeA, ...cpu.A }).sort()) if (!!beforeA[k] !== !!cpu.A[k]) this.log(`${cpu.name}: alarme ${k} ${cpu.A[k] ? 'ATIVO' : 'normalizado'}`);
      }
    }

    log(msg) {
      const t = this.S.t.toFixed(1);
      this.S.log.unshift(`[${t} s] ${msg}`);
      if (this.S.log.length > 60) this.S.log.pop();
    }

    nets(skipId) {
      const S = this.S, uf = new V.UF();
      // níveis de tensão registrados pelas fontes/transformadores nesta passada (a anterior serve de apoio)
      S.vlPrev = Object.assign({}, S.vlPrev || {}, S.vl || {}); S.vl = {};
      // disjuntores/interruptores desligados (para os contatos auxiliares de disjuntor)
      S.brkOff = {};
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (d && d.toggle && d.interact === 'toggle' && !d.isSource && S.dev[c.id] && S.dev[c.id].on === false) S.brkOff[c.props.name] = true;
      }
      for (const [a, b] of this.topo.unions) uf.u(a, b);
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.conduct || c.id === skipId) continue;
        for (const [i, j] of this.conductOf(c, d, S)) uf.u(c.id + ':' + i, c.id + ':' + j);
      }
      const pots = new Map();
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.sources) continue;
        const m = d.sources(c, S);
        for (const i in m) {
          const r = uf.f(c.id + ':' + i);
          if (!pots.has(r)) pots.set(r, new Set());
          pots.get(r).add(m[i]);
        }
      }
      const shorts = [];
      for (const [r, set] of pots) {
        const a = [...set];
        let bad = false;
        for (let i = 0; i < a.length && !bad; i++) for (let j = i + 1; j < a.length; j++) if (V.validPair(a[i], a[j])) { bad = true; break; }
        if (bad) shorts.push(r);
      }
      return { uf, pots, shorts };
    }

    // condução de um componente; no modo treinamento, contato colado conduz como se a bobina estivesse energizada
    conductOf(c, d, S) {
      const T = this.train;
      if (T && T.stuck.has(c.id)) {
        const nm = c.props.name;
        const S2 = Object.assign({}, S, { coil: Object.assign({}, S.coil, { [nm]: true }), timer: Object.assign({}, S.timer, { [nm]: { acc: 0, out: true } }) });
        return d.conduct(c, S2);
      }
      return d.conduct(c, S);
    }

    potsAt(n, node) { return n.pots.get(n.uf.f(node)) || new Set(); }

    pair(n, c, i, j) {
      const A = this.potsAt(n, c.id + ':' + i), B = this.potsAt(n, c.id + ':' + j);
      for (const a of A) for (const b of B) if (V.validPair(a, b)) return { a, b };
      return null;
    }

    clearShort(n) {
      const S = this.S, before = n.shorts.length;
      let best = null;
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.protect || !d.conduct(c, S).length) continue;
        const m = this.nets(c.id);
        if (m.shorts.length < before) {
          const In = (x) => parseFloat(String(x.props.In || 0).replace(',', '.')) || 0;
          if (!best || In(c) < In(best)) best = c;
        }
      }
      if (!best) return false;
      const d = V.defs[best.type];
      d.trip(best, S);
      this.log(`${best.props.name || d.name}: ${d.tripLabel} (curto-circuito)`);
      return true;
    }

    voltCheck(c, p) {
      const d = V.defs[c.type], r = d.vRated ? d.vRated(c) : V.voltOf(c.props, 'vr');
      if (!r) return null;
      const dcPair = p.a.includes('@') && (p.a[0] === '+' || p.a[0] === '-');
      if (r.dc && !dcPair) return { block: true, why: 'tensão CA numa carga CC' };
      if (r.ac && dcPair) return { block: true, why: 'tensão CC numa carga CA' };
      const pv = V.pairVolt(p.a, p.b, this.S), vn = r.v;
      if (!pv || !vn) return null;
      if (pv.v < 0.85 * vn) return { block: true, why: `subtensão: ${V.fmtVolt(pv.v)} (nominal ${V.fmtVolt(vn)})` };
      if (pv.v > 1.1 * vn) return { block: false, why: `SOBRETENSÃO: ${V.fmtVolt(pv.v)} (nominal ${V.fmtVolt(vn)})` };
      return null;
    }

    solve() {
      const S = this.S;
      S.vwarn = S.vwarn || {};
      if (S.halt) return;
      let n, prevSig = null;
      for (let it = 0; it < 40; it++) {
        n = this.nets();
        if (n.shorts.length) {
          if (this.clearShort(n)) continue;
          const sp = [...(n.pots.get(n.shorts[0]) || [])];
          const mix = sp.find((a) => sp.some((b) => b !== a && V.potBase(a) === V.potBase(b) && V.sysKey(a) !== V.sysKey(b)));
          S.halt = mix
            ? `Sistemas ou níveis de tensão diferentes unidos (${sp.filter((b) => V.potBase(b) === V.potBase(mix)).map((b) => V.potInfo(b, S)).join(' com ')}). Revise o circuito.`
            : 'Curto-circuito sem proteção! Revise o circuito (há fases/polos unidos diretamente).';
          S.shortNet = n.shorts[0];
          this.log('CURTO-CIRCUITO sem dispositivo de proteção');
          break;
        }
        const en = {}, coil = {};
        for (const c of this.doc.comps) {
          const d = V.defs[c.type];
          if (!d) continue;
          if (d.loads) {
            const ps = (typeof d.loads === 'function' ? d.loads(c) : d.loads).map(([i, j]) => this.pair(n, c, i, j));
            const p = ps.find(Boolean);
            let info = p ? { on: true, dir: d.dcDir ? (p.a[0] === '+' ? 1 : -1) : 1, pairs: ps.map(Boolean), pots: ps.map((q) => (q ? [q.a, q.b] : null)) } : null;
            // tensão nominal da carga: CA/CC, subtensão (não opera) e sobretensão (opera com alarme)
            const chk = p && this.voltCheck(c, p);
            if (chk) {
              if (S.vwarn[c.id] !== chk.why) { S.vwarn[c.id] = chk.why; this.log(`${c.props.name || d.name}: ${chk.why}`); }
              if (chk.block) { en[c.id] = { on: false, fault: true, why: chk.why }; info = null; }
              else info.why = chk.why;
            } else if (S.vwarn[c.id]) delete S.vwarn[c.id];
            if (info) en[c.id] = info;
            if (d.coil && (d.relay ? d.relay(c, S, info) : !!info) && !(this.train && this.train.coil.has(c.id))) coil[c.props.name] = true;
          }
          if (d.monitor3) {
            // relé de monitoramento 3F+N: 3 fases distintas, sequência direta e neutro presente
            const ph = [0, 1, 2].map((i) => [...this.potsAt(n, c.id + ':' + i)].filter(V.isPhase));
            const hasN = [...this.potsAt(n, c.id + ':3')].some((p) => V.potBase(p) === 'N');
            const one = ph.every((p) => p.length === 1);
            const idx = one ? ph.map((p) => V.PHASES.indexOf(V.potBase(p[0]))) : [];
            const ok = one && new Set(idx).size === 3 && (idx[1] - idx[0] + 3) % 3 === 1 && hasN;
            if (ok) { en[c.id] = { on: true }; coil[c.props.name] = true; }
            else if (ph.some((p) => p.length)) en[c.id] = { on: false, fault: true };
          }
          if (d.motor3) {
            const ph = [0, 1, 2].map((i) => [...this.potsAt(n, c.id + ':' + i)].filter(V.isPhase));
            const ok = ph.every((p) => p.length === 1) && new Set(ph.map((p) => V.potBase(p[0]))).size === 3;
            if (ok) {
              const idx = ph.map((p) => V.PHASES.indexOf(V.potBase(p[0])));
              en[c.id] = { on: true, dir: (idx[1] - idx[0] + 3) % 3 === 1 ? 1 : -1 };
            } else {
              const present = new Set(ph.flat());
              if (present.size >= 1 && ph.filter((p) => p.length).length >= 2) en[c.id] = { on: false, fault: true };
            }
          }
        }
        // intertravamento mecânico: os dois contatores não fecham juntos
        const pairs = [];
        for (const il of this.doc.comps) {
          if (il.type === 'interlock') pairs.push([il.props.a, il.props.b]);
          else if (il.props.ilock && il.props.name) pairs.push([il.props.name, il.props.ilock.trim()]);
        }
        for (const [a, b] of pairs) {
          if (coil[a] && coil[b]) {
            if (S.coil[a] && !S.coil[b]) delete coil[b];
            else if (S.coil[b] && !S.coil[a]) delete coil[a];
            else delete coil[b];
          }
        }
        // bobinas de abertura / fechamento dos disjuntores 52: abertura tem prioridade (trip-free); fechamento só na borda de subida
        S.cbPrev = S.cbPrev || {};
        const cbTrip = new Set();
        for (const c of this.doc.comps) { const d = V.defs[c.type]; if (d && d.cbCoil === 'trip' && en[c.id] && en[c.id].on) cbTrip.add(c.props.name); }
        for (const c of this.doc.comps) {
          const d = V.defs[c.type];
          if (!d || !d.cbCoil) continue;
          const on = !!(en[c.id] && en[c.id].on), prev = !!S.cbPrev[c.id];
          S.cbPrev[c.id] = on;
          if (!on) continue;
          for (const b of this.doc.comps) {
            if (!V.defs[b.type] || !V.defs[b.type].breaker || b.props.name !== c.props.name) continue;
            const dv = V.dev(S, b);
            if (d.cbCoil === 'trip' && dv.on) { dv.on = false; this.log(`${b.props.name}: disjuntor ABRIU (bobina de abertura)`); }
            else if (d.cbCoil === 'close' && !prev && !dv.on && !cbTrip.has(b.props.name)) { dv.on = true; this.log(`${b.props.name}: disjuntor FECHOU (bobina de fechamento)`); }
          }
        }
        const devSig = Object.keys(S.dev).filter((k) => S.dev[k].on === false || S.dev[k].blown).sort().join('|');
        const sig = Object.keys(coil).sort().join('|') + '#' + Object.keys(en).filter((k) => en[k].on).sort().join('|') + '#' + devSig;
        S.en = en; S.coil = coil;
        if (sig === prevSig) break;
        prevSig = sig;
      }
      this.last = n;
      S.wirePot = {};
      if (n) for (const w of this.doc.wires) {
        const set = n.pots.get(n.uf.f(w.id));
        S.wirePot[w.id] = set ? [...set] : [];
      }
    }

    step(dt) {
      const S = this.S;
      if (!S || S.halt) return;
      S.t += dt;
      // temporizadores
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.timer) continue;
        const name = c.props.name;
        const tm = S.timer[name] || (S.timer[name] = { acc: 0, out: false });
        const on = !!(S.en[c.id] && S.en[c.id].on), T = Math.max(0, +c.props.t || 0);
        if (d.timer === 'ton') {
          if (on) { tm.acc += dt; if (!tm.out && tm.acc >= T) { tm.out = true; this.log(`${name}: tempo de ${T} s concluído`); } }
          else { tm.acc = 0; tm.out = false; }
        } else if (d.timer === 'tonof') {
          const T2 = Math.max(0, +c.props.t2 || 0);
          if (on) {
            tm.off = 0;
            if (!tm.out) { tm.acc += dt; if (tm.acc >= T) { tm.out = true; tm.acc = 0; this.log(`${name}: retardo de ligação concluído`); } }
          } else {
            tm.acc = 0;
            if (tm.out) { tm.off = (tm.off || 0) + dt; if (tm.off >= T2) { tm.out = false; tm.off = 0; this.log(`${name}: retardo de desligamento concluído`); } }
          }
        } else {
          if (on) { tm.out = true; tm.acc = 0; }
          else if (tm.out) { tm.acc += dt; if (tm.acc >= T) { tm.out = false; tm.acc = 0; this.log(`${name}: retardo de desligamento concluído`); } }
        }
      }
      // relés intermitentes
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.flasher) continue;
        const f = S.flash[c.props.name] || (S.flash[c.props.name] = { acc: 0, ph: true });
        if (S.en[c.id] && S.en[c.id].on) {
          f.acc += dt;
          const T = Math.max(0.05, +c.props.t || 1);
          if (f.acc >= T) { f.acc = 0; f.ph = !f.ph; }
        } else { f.acc = 0; f.ph = true; }
      }
      // motores com falta de fase → relé térmico a montante dispara
      for (const c of this.doc.comps) {
        const d = V.defs[c.type];
        if (!d || !d.motor3) continue;
        const e = S.en[c.id];
        if (e && e.fault) {
          S.faultT[c.id] = (S.faultT[c.id] || 0) + dt;
          if (S.faultT[c.id] > 2.5 && this.last) {
            S.faultT[c.id] = 0;
            const uf = this.last.uf;
            const roots = new Set([0, 1, 2].map((i) => uf.f(c.id + ':' + i)));
            for (const th of this.doc.comps) {
              if (th.type !== 'thermal3' || S.thermal[th.props.name]) continue;
              if ([3, 4, 5].some((i) => roots.has(uf.f(th.id + ':' + i)))) {
                S.thermal[th.props.name] = true;
                this.log(`${th.props.name}: relé térmico disparou (falta de fase em ${c.props.name})`);
              }
            }
          }
        } else S.faultT[c.id] = 0;
      }
      // proteção: correntes nos TCs, medição e lógica dos relés (as saídas BO valem para o solve a seguir)
      if (V.Prot) V.Prot.step(this, dt);
      this.scanPlcs(dt);
      this.solve();
    }

    // Interação do usuário com componentes durante a simulação
    // lx = coordenada x local do clique (comutadoras: à esquerda do eixo gira para I, à direita para II)
    press(c, button = 0, lx) {
      const d = V.defs[c.type], S = this.S;
      if (!d || S.halt) return false;
      if (d.interact === 'momentary') { S.manual[c.props.name] = true; this.solve(); return true; }
      if (d.interact === 'hmi') { S.hmi = c.props.name; return true; }
      if (d.interact === 'plcHmi') { S.plcHmi = c.props.name; return true; }
      if (d.dial) {
        const dir = button === 2 ? 1 : lx === undefined ? -1 : lx < (d.dialCenter || 0) ? -1 : 1;
        d.dial(c, S, dir);
        this.log(`${c.props.name}: posição ${d.dialLabels[V.dialPos(S, c)]}`);
        this.solve();
        return true;
      }
      if (d.toggle) {
        d.toggle(c, S);
        this.log(`${c.props.name || d.name}: ${this.describe(c)}`);
        this.solve();
        return true;
      }
      return false;
    }
    release(c) {
      const d = V.defs[c.type];
      if (d && d.interact === 'momentary') { this.S.manual[c.props.name] = false; this.solve(); }
    }
    describe(c) {
      const d = V.defs[c.type], S = this.S;
      if (d.describe) return d.describe(c, S);
      if (d.isSource) return V.dev(S, c).off ? 'fonte desligada (falta de energia)' : 'fonte restabelecida';
      if (d.protect && c.type.startsWith('fuse')) return V.dev(S, c).blown ? 'queimado' : 'substituído';
      if (c.type === 'thermal3') return S.thermal[c.props.name] ? 'disparado manualmente (sobrecarga)' : 'rearmado';
      if (d.link === 'manual') return S.manual[c.props.name] ? 'acionado' : 'desacionado';
      if (d.toggle && S.dev[c.id]) return S.dev[c.id].on ? 'ligado' : 'desligado';
      return 'alterado';
    }
  }
  V.Sim = Sim;
})();
