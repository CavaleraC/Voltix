/* Voltix — proteção: correntes (cargas, motores e faltas), o que chega aos TCs/TPs e a lógica do relé.
 * Modelo fasorial simplificado (didático):
 *  - tensões: fases a 0°, −120°, +120°; níveis vindos das fontes/TPs (S.vl);
 *  - correntes de carga: P/S + fp na tensão do sistema; faltas pelo nível de curto da fonte (X/R alto, ~80°);
 *  - um TC enxerga a corrente de uma carga quando, sem o TC, a fonte e a carga ficam em lados opostos do primário. */
(function () {
  const V = window.Voltix;
  const D2R = Math.PI / 180, SQ3 = Math.sqrt(3);
  const cx = (re = 0, im = 0) => ({ re, im });
  const pol = (m, deg) => ({ re: m * Math.cos(deg * D2R), im: m * Math.sin(deg * D2R) });
  const add = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
  const sub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
  const mul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
  const sc = (a, k) => ({ re: a.re * k, im: a.im * k });
  const abs = (a) => Math.hypot(a.re, a.im);
  const ang = (a) => Math.atan2(a.im, a.re) / D2R;
  const conj = (a) => ({ re: a.re, im: -a.im });
  const Z = cx();
  const PH_ANG = { L1: 0, L2: -120, L3: 120 };
  const ABC = [0, -120, 120];
  const A1 = pol(1, 120), A2 = pol(1, -120);
  const seq = (a, b, c) => ({ s0: add(add(a, b), c), s1: sc(add(add(a, mul(A1, b)), mul(A2, c)), 1 / 3), s2: sc(add(add(a, mul(A2, b)), mul(A1, c)), 1 / 3) });
  const num = (s) => parseFloat(String(s === undefined || s === null ? '' : s).replace(',', '.')) || 0;
  const rootSys = (k) => { const i = k.indexOf('/TP'); return i < 0 ? k : k.slice(0, i); };
  const ens = (S) => S.ens || (S.ens = { v: 100, f: 60, load: 100 });
  const fA = (i) => V.fmtA(i);
  const fV = (v) => V.fmtVolt(Math.max(v, 0.0001));
  const fDeg = (a) => (abs(a) > 1e-9 ? ` ∠${Math.round(ang(a))}°` : '');
  const fPow = (w) => { const a = Math.abs(w), s = w < 0 ? '−' : ''; return a >= 1e6 ? s + (a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' M' : s + (a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' k'; };
  const pct = (x) => Math.round(x * 100) + ' %';
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // topologia sem um componente (o primário do TC "aberto")
  const ufSkip = (sim, skipId) => {
    const uf = new V.UF(), S = sim.S;
    for (const [a, b] of sim.topo.unions) uf.u(a, b);
    for (const c of sim.doc.comps) {
      const d = V.defs[c.type];
      if (!d || !d.conduct || c.id === skipId) continue;
      for (const [i, j] of d.conduct(c, S)) uf.u(c.id + ':' + i, c.id + ':' + j);
    }
    return uf;
  };

  // ======================= CORRENTES =======================
  // Cargas e faltas "injetam" corrente; um elemento em série (TC, disjuntor, cabo…) enxerga as injeções cuja fonte
  // fica de um lado e o consumo do outro (topologia sem o elemento).
  // Curto pela rede: Z = fonte (nível de curto) + transformadores (Z %) + cabos (R e X) entre a fonte e a falta.
  function currents(sim) {
    const S = sim.S, n = sim.last, comps = sim.doc.comps, E = ens(S);
    const potAt = (node) => [...(n.pots.get(n.uf.f(node)) || [])];
    const phaseAt = (node) => potAt(node).find(V.isPhase);
    const byId = {};
    for (const c of comps) byId[c.id] = c;
    // borne de origem de cada potencial (fonte ou secundário de transformador de potência)
    const srcOf = {};
    for (const c of comps) {
      const d = V.defs[c.type];
      if (!d || !(d.isSource || d.trafoP)) continue;
      const m = d.sources(c, S) || {};
      for (const i in m) if (m[i] && !srcOf[m[i]]) srcOf[m[i]] = c.id + ':' + i;
    }
    const ufc = new Map();
    const ufOf = (id) => { if (!ufc.has(id)) ufc.set(id, ufSkip(sim, id)); return ufc.get(id); };
    const zElems = comps.filter((c) => { const d = V.defs[c.type]; return d && d.zSer && !d.trafoP; });
    // impedância (Ω, no nível do ponto) da fonte até o ponto + impedância a montante de cada barramento
    const zTo = (node, pot, depth = 0) => {
      const so = srcOf[pot];
      if (!so || depth > 5) return null;
      const sys = V.sysKey(pot), L = V.vlGet(S, sys) || {};
      let Zl = Z;
      for (const e of zElems) { const u = ufOf(e.id); if (u.f(so) !== u.f(node)) Zl = add(Zl, V.defs[e.type].zSer(e)); }
      const src = byId[so.split(':')[0]], sd = V.defs[src.type];
      let up, levels = [];
      if (sd.trafoP) {
        const pp = phaseAt(src.id + ':0');
        const prev = pp ? zTo(src.id + ':0', pp, depth + 1) : null;
        const Lp = pp ? V.vlGet(S, V.sysKey(pp)) || {} : {};
        const k = Lp.vll && L.vll ? Math.pow(L.vll / Lp.vll, 2) : 1;
        up = sd.zSer(src);
        if (prev) { up = add(up, sc(prev.Z, k)); levels = prev.levels.map((l) => ({ sys: l.sys, Zup: sc(l.Zup, k) })); }
      } else {
        const ik3 = L.ik3 || 10000, vll = L.vll || 13800;
        up = pol(vll / (SQ3 * ik3), 80);
      }
      levels.push({ sys, Zup: up });
      return { Z: add(up, Zl), levels };
    };
    const inj = [];
    S.cur = {}; S.vdip = {}; S.mstart = S.mstart || {};
    for (const c of comps) {
      const d = V.defs[c.type];
      if (!d) continue;
      if (d.loadCur) {
        if (d.motor3) {
          if (!(S.en[c.id] && S.en[c.id].on)) { delete S.mstart[c.id]; continue; }
          if (S.mstart[c.id] === undefined) S.mstart[c.id] = S.t;
        }
        const r = d.loadCur(c, S);
        if (!r) continue;
        const ph = [0, 1, 2].map((i) => phaseAt(c.id + ':' + i));
        if (!ph.every(Boolean) || new Set(ph.map(V.potBase)).size < 3) continue;
        const L = V.vlGet(S, V.sysKey(ph[0]));
        let I = r.I, fp = r.fp, starting = false;
        if (!I) { if (!L || !L.vll) { S.cur[c.id] = { why: 'tensão da fonte não definida' }; continue; } I = r.S / (SQ3 * L.vll); }
        I *= E.load / 100;
        // partida direta: Ip/In durante o tempo de partida, com fator de potência baixo
        if (d.motor3) {
          const kp = num(c.props.kp), tp = num(c.props.tp);
          if (kp > 1 && S.t - S.mstart[c.id] < tp) { I *= kp; fp = 0.3; starting = true; }
        }
        const phi = Math.acos(Math.min(1, fp)) / D2R;
        ph.forEach((p, k) => inj.push({ node: c.id + ':' + k, pot: p, I: pol(I, PH_ANG[V.potBase(p)] - phi + (r.gen ? 180 : 0)) }));
        S.cur[c.id] = { I, starting };
      }
      if (c.type === 'falta') {
        const dv = V.dev(S, c);
        if (!dv.fault) continue;
        const ph = [0, 1, 2].map((i) => phaseAt(c.id + ':' + i)), live = ph.filter(Boolean);
        if (!live.length) {
          if (/trans/.test(c.props.nat)) { dv.fault = false; sim.log(`${c.props.name}: falta transitória extinta (ponto desenergizado)`); }
          continue;
        }
        const k0 = ph.findIndex(Boolean), sys = V.sysKey(live[0]), L = V.vlGet(S, sys) || {};
        const zr = zTo(c.id + ':' + k0, live[0]);
        const vln = L.vln || (L.vll ? L.vll / SQ3 : 0);
        const Ik3 = zr && vln ? vln / abs(zr.Z) : L.ik3 || 10000, aZ = zr ? ang(zr.Z) : 80;
        const by = {};
        ph.forEach((p, k) => { if (p) by[V.potBase(p)] = { node: c.id + ':' + k, pot: p }; });
        const dip = { L1: cx(1), L2: cx(1), L3: cx(1) };
        const tipo = c.props.tipo || 'trifásica';
        let Ik = 0;
        if (tipo === 'trifásica') {
          for (const b of V.PHASES) if (by[b]) { inj.push(Object.assign({ I: pol(Ik3, PH_ANG[b] - aZ) }, by[b])); dip[b] = cx(0.05); }
          Ik = Ik3;
        } else if (tipo === 'bifásica') {
          const [x, y] = String(c.props.fases2 || 'L2-L3').split('-');
          if (by[x] && by[y]) {
            const Ex = pol(1, PH_ANG[x]), Ey = pol(1, PH_ANG[y]);
            const Ix = mul(sc(sub(Ex, Ey), Ik3 / 2), pol(1, -aZ));
            inj.push(Object.assign({ I: Ix }, by[x]), Object.assign({ I: sc(Ix, -1) }, by[y]));
            const p = V.PHASES.find((b) => b !== x && b !== y), mid = sc(pol(1, PH_ANG[p]), -0.5);
            dip[x] = mul(mid, conj(Ex)); dip[y] = mul(mid, conj(Ey));
            Ik = abs(Ix);
          }
        } else {
          const x = c.props.fase1 || 'L1', k = num(c.props.ift || '100') / 100;
          if (by[x]) { inj.push(Object.assign({ I: pol(Ik3 * k, PH_ANG[x] - aZ + 5) }, by[x])); dip[x] = cx(1 - 0.9 * k); Ik = Ik3 * k; }
        }
        // afundamento em cada barramento entre a fonte e a falta: retida = |Z após o barramento| / |Z total|
        const lv = zr ? zr.levels : [{ sys, Zup: Z }];
        for (const l of lv) {
          const rr = zr ? Math.max(0, Math.min(1, abs(sub(zr.Z, l.Zup)) / abs(zr.Z))) : 0;
          const o = {};
          for (const b of V.PHASES) o[b] = add(sc(cx(1), rr), sc(dip[b], 1 - rr));
          S.vdip[rootSys(l.sys)] = o;
        }
        S.cur[c.id] = { Ik, Ik3, Z: zr ? abs(zr.Z) : null };
      }
    }
    // cargas e faltas atrás de um transformador de potência aparecem no primário (× relação de tensões)
    const trafos = comps.filter((c) => V.defs[c.type] && V.defs[c.type].trafoP);
    for (let pass = 0; pass < 3; pass++) {
      for (const tr of trafos) {
        const pp = [0, 1, 2].map((i) => phaseAt(tr.id + ':' + i));
        if (!pp.every(Boolean)) continue;
        const sec = V.defs[tr.type].sources(tr, S) || {}, sp = sec[3] || sec[4];
        const Ls = sp && V.vlGet(S, V.sysKey(sp)), Lp = V.vlGet(S, V.sysKey(pp[0]));
        const ratio = Ls && Lp && Lp.vll ? Ls.vll / Lp.vll : 0;
        if (!ratio) continue;
        for (const q of inj.slice()) {
          const so = srcOf[q.pot];
          if (q.viaT || !so || so.split(':')[0] !== tr.id) continue;
          const k = +so.split(':')[1] - 3;
          if (k < 0 || k > 2) continue;
          q.viaT = true;
          inj.push({ node: tr.id + ':' + k, pot: pp[k], I: sc(q.I, ratio) });
        }
      }
    }
    // corrente que atravessa um elemento (polo a→b) com a topologia sem ele
    const thru = (uf, a, b) => {
      const r1 = uf.f(a), r2 = uf.f(b);
      if (r1 === r2) return Z;
      let s = Z;
      for (const q of inj) {
        const so = srcOf[q.pot];
        if (!so) continue;
        const rs = uf.f(so), rl = uf.f(q.node);
        const sd = rs === r1 ? 1 : rs === r2 ? 2 : 0, ld = rl === r1 ? 1 : rl === r2 ? 2 : 0;
        if (sd && ld && sd !== ld) s = add(s, sd === 1 ? q.I : sc(q.I, -1));
      }
      return s;
    };
    // disjuntores, fusíveis, seccionadoras e cabos: corrente por polo e queda de tensão (cabo)
    S.brI = {};
    for (const c of comps) {
      const d = V.defs[c.type];
      if (!d || !d.ser || !d.conduct || !d.conduct(c, S).length) continue;
      if (!inj.length) { S.brI[c.id] = { I: [], Imax: 0 }; continue; }
      const uf = ufOf(c.id), Ip = d.ser(c).map(([i, j]) => thru(uf, c.id + ':' + i, c.id + ':' + j));
      const o = { I: Ip.map(abs), Imax: Math.max(0, ...Ip.map(abs)) };
      if (d.zSer && o.Imax > 0.01) {
        const p = phaseAt(c.id + ':0'), L = p && V.vlGet(S, V.sysKey(p)), z = d.zSer(c);
        if (L && L.vll) {
          const phi = ((PH_ANG[V.potBase(p)] || 0) - ang(Ip[0])) * D2R;
          o.dv = Math.abs((100 * SQ3 * abs(Ip[0]) * (z.re * Math.cos(phi) + z.im * Math.sin(phi))) / L.vll);
        }
      }
      S.brI[c.id] = o;
    }
    // primário de cada TC e injeção no secundário
    S.tcI = {};
    const secAt = new Map();
    const addAt = (node, I, k, is) => { const r = n.uf.f(node); if (!secAt.has(r)) secAt.set(r, []); secAt.get(r).push({ I, k, is }); };
    for (const t of comps) {
      const d = V.defs[t.type];
      if (!d || !d.ctPoles) continue;
      const uf = ufOf(t.id);
      const Ip = d.ctPoles(t).map(([i, j]) => thru(uf, t.id + ':' + i, t.id + ':' + j));
      const sum = Ip.reduce(add, Z), info = V.tcInfo(Object.assign({}, t.props, t.type === 'tc_tor' ? { cores: '1' } : {}));
      let k = info.k, is = info.is;
      if (!k) { const m = String(info.ratio || '').match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/); k = m ? num(m[1]) / num(m[2]) : 1; is = m ? num(m[2]) : 5; }
      S.tcI[t.id] = { prim: Ip.map(abs), sum: abs(sum), k };
      const Isec = sc(t.type === 'tc_tor' ? sum : Ip[0], 1 / k);
      for (const [s1, s2] of d.ctSec(t)) { addAt(t.id + ':' + s1, Isec, k, is); addAt(t.id + ':' + s2, sc(Isec, -1), k, is); }
    }
    return { secAt, zTo, srcOf };
  }

  // ======================= CURVAS (disjuntor termomagnético, fusível HH) =======================
  const Curves = {
    // termomagnético: térmico ~60 s a 2,55·In; magnético instantâneo acima de 5 / 10 / 20·In (curvas B / C / D)
    mag: (curve) => ({ B: 5, C: 10, D: 20 }[String(curve || 'C').toUpperCase()] || 10),
    dtm(curve, m) {
      if (m >= Curves.mag(curve)) return 0.01;
      if (m <= 1.13) return Infinity;
      return (60 * (2.55 * 2.55 - 1)) / (m * m - 1);
    },
    // fusível HH (limitador "back-up"): não funde abaixo de ~2,5·In; ~0,2 s a 10·In
    hh: (m) => (m < 2.5 ? Infinity : Math.max(0.004, 0.2 * Math.pow(10 / m, 4))),
  };
  V.Curves = Curves;

  // atuação dos disjuntores termomagnéticos e fusíveis HH pela corrente calculada
  function devices(sim, dt) {
    const S = sim.S;
    S.dtmTh = S.dtmTh || {};
    for (const c of sim.doc.comps) {
      const d = V.defs[c.type], b = S.brI && S.brI[c.id];
      if (!d || !b || !(d.dtmCurve || d.hhCurve)) continue;
      const In = num(c.props.In);
      if (!In) continue;
      const m = b.Imax / In;
      const t = d.dtmCurve ? Curves.dtm(c.props.curve, m) : Curves.hh(m);
      const acc = (S.dtmTh[c.id] = isFinite(t) ? (S.dtmTh[c.id] || 0) + dt / t : Math.max(0, (S.dtmTh[c.id] || 0) - dt / 120));
      if (acc < 1) continue;
      S.dtmTh[c.id] = 0;
      const why = d.hhCurve ? 'fusível HH fundiu' : m >= Curves.mag(c.props.curve) ? 'disparo magnético' : 'disparo térmico';
      d.trip(c, S);
      sim.log(`${c.props.name}: ${why} (${fA(b.Imax)} = ${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×In)`);
    }
  }

  // tensão (fasor) de um potencial: valor do sistema × ensaio × afundamento por falta; relação até o primário
  const vPh = (S, p) => {
    if (!p) return null;
    const b = V.potBase(p);
    if (b === 'N' || b === 'PE') return { V: Z };
    if (!V.PHASES.includes(b)) return null;
    const k = V.sysKey(p), L = V.vlGet(S, k);
    if (!L || !L.vln) return { unknown: true, V: Z };
    const R = V.vlGet(S, rootSys(k)), dip = (S.vdip[rootSys(k)] || {})[b] || cx(1);
    return { V: mul(pol((L.vln * ens(S).v) / 100, PH_ANG[b]), dip), ratio: R && R.vln ? R.vln / L.vln : 1, vn: R && R.vln ? R.vln : L.vln };
  };

  // ======================= MEDIÇÃO DO RELÉ =======================
  function measure(sim, box, L, ctx, R) {
    const S = sim.S, n = sim.last, P = box.props;
    const potAt = (node) => [...(n.pots.get(n.uf.f(node)) || [])];
    const pick = (node) => { const ps = potAt(node); return ps.find(V.isPhase) || ps.find((p) => ['N', 'PE'].includes(V.potBase(p))) || null; };
    // correntes nas entradas IL1..IL4 (secundário): injeções dos TCs na rede do borne de entrada + saídas de outras entradas (ligação residual)
    const ins = L.idx.il.map(([i, j]) => ({ inR: n.uf.f(box.id + ':' + i), outR: n.uf.f(box.id + ':' + j), I: Z, k: null, is: null }));
    for (let it = 0; it < 4; it++) {
      for (const x of ins) {
        if (x.inR === x.outR) { x.I = Z; continue; }
        let s = Z, k = null, is = null;
        for (const q of ctx.secAt.get(x.inR) || []) { s = add(s, q.I); k = k || q.k; is = is || q.is; }
        for (const y of ins) if (y !== x && y.outR === x.inR) { s = add(s, y.I); k = k || y.k; is = is || y.is; }
        x.I = s; x.k = k; x.is = is;
      }
    }
    const kCT = ins.slice(0, 3).map((x) => x.k).find(Boolean) || null, kG = ins[3].k || kCT || 1;
    const Ip = ins.slice(0, 3).map((x) => sc(x.I, x.k || kCT || 1)), Ig = sc(ins[3].I, kG);
    const isCT = ins.map((x) => x.is).find(Boolean);
    // tensões
    const vin = L.idx.v.map(([i, j]) => {
      const a = vPh(S, pick(box.id + ':' + i)), b = vPh(S, pick(box.id + ':' + j));
      const unknown = (a && a.unknown) || (b && b.unknown);
      const ratio = (a && a.ratio) || (b && b.ratio) || null, vn = (a && a.vn) || (b && b.vn) || null;
      return { V: unknown ? Z : sub(a ? a.V : Z, b ? b.V : Z), ratio, vn, unknown };
    });
    let Vp = null, kVT = null;
    const vnNow = vin.map((x) => x.vn).find(Boolean);
    if (vnNow) R.vnMem = vnNow;
    const vn = R.vnMem || null;
    if (L.nV >= 3 && vn && !vin.slice(0, 3).some((x) => x.unknown)) {
      kVT = vin.map((x) => x.ratio).find(Boolean) || 1;
      const r = (x) => sc(x.V, x.ratio || kVT);
      if (P.vcon && /aberto/.test(P.vcon)) {
        const Vab = r(vin[0]), Vbc = r(vin[1]), Va = sc(add(sc(Vab, 2), Vbc), 1 / 3), Vb = sub(Va, Vab);
        Vp = [Va, Vb, sub(Vb, Vbc)];
      } else Vp = [r(vin[0]), r(vin[1]), r(vin[2])];
    }
    const M = { Ip, Ig, Isec: ins.map((x) => abs(x.I)), kCT, isCT, kVT, Vp, vn, f: ens(S).f, hasG: ins[3].k !== null || abs(ins[3].I) > 0 };
    const si = seq(Ip[0], Ip[1], Ip[2]);
    M.I0x3 = si.s0; M.I1 = abs(si.s1); M.I2 = abs(si.s2);
    M.Iph = Ip.map(abs); M.Imax = Math.max(...M.Iph); M.In = abs(si.s0);
    if (Vp) {
      const sv = seq(Vp[0], Vp[1], Vp[2]);
      M.V0x3 = sv.s0; M.V1 = abs(sv.s1); M.V2 = abs(sv.s2);
      M.Vll = [sub(Vp[0], Vp[1]), sub(Vp[1], Vp[2]), sub(Vp[2], Vp[0])].map(abs);
      let Sp = Z;
      for (let i = 0; i < 3; i++) Sp = add(Sp, mul(Vp[i], conj(Ip[i])));
      M.P = Sp.re; M.Q = Sp.im;
    }
    // V4 ligada ao delta aberto de um conjunto tp_da: 3V0 medido (soma das tensões fase-terra do primário)
    if (L.idx.v[3]) {
      const [i4, j4] = L.idx.v[3], r4 = n.uf.f(box.id + ':' + i4), s4 = n.uf.f(box.id + ':' + j4);
      for (const t of sim.doc.comps) {
        if (t.type !== 'tp_da') continue;
        const ra = n.uf.f(t.id + ':4'), rb = n.uf.f(t.id + ':5');
        if (!((ra === r4 && rb === s4) || (ra === s4 && rb === r4))) continue;
        let sum = Z, ok = true;
        for (let k = 0; k < 3; k++) { const v = vPh(S, pick(t.id + ':' + k)); if (!v || v.unknown) { ok = false; break; } sum = add(sum, sc(v.V, v.ratio || 1)); }
        if (ok) { M.V4meas = sum; M.V4tp = t.props.name; if (!M.vn) M.vn = R.vnMem = vPh(S, pick(t.id + ':0')).vn; }
        break;
      }
    }
    return M;
  }

  // ======================= LÓGICA DO RELÉ =======================
  const OC = ['50', '51', '50N', '51N', '50G', '51V', '67', '67N'];
  const NOTRIP = new Set(['74TC', '50BF', '79', '86', '25']);
  // o 86 (saída de rearme manual) trava conforme a matriz do relé (V.rel86): por padrão disparos por falta,
  // disparo externo e o último disparo do 79; subtensão, sobretensão, frequência etc. abrem o DJ sem travar
  const GRP = { ph: ['50', '51', '51V', '46', '67'], gnd: ['50N', '51N', '50G', '67N'], volt: ['27', '59', '59N', '47'], freq: ['81U', '81O'], other: ['32', '37', '49'] };
  const curveT = (curve, tms, m) => {
    const c = String(curve || '');
    if (/defin/i.test(c)) return tms;
    const [k, a] = /extrem/i.test(c) ? [80, 2] : /muito/i.test(c) ? [13.5, 1] : /longa/i.test(c) ? [120, 1] : [0.14, 0.02];
    return (tms * k) / (Math.pow(m, a) - 1);
  };
  V.Curves.iec = curveT;
  const newRelay = () => ({ st: {}, flags: {}, lock: false, trip: false, tripPrev: false, ok: false, ar: { st: 'pronto', shot: 0, t: 0 }, th: 0, bf: { t: 0, op: false }, cmd: { open: 0, close: 0 }, req: {}, biPrev: [], bo: [], events: [] });

  // topologia das linhas de trip (separada dos condutores)
  function tripUF(sim) {
    const tu = (sim.topo && sim.topo.tunions) || [];
    if (sim._tuf && sim._tufSrc === tu) return sim._tuf;
    const uf = new V.UF();
    for (const [a, b] of tu) uf.u(a, b);
    sim._tuf = uf; sim._tufSrc = tu;
    return uf;
  }
  function relays(sim, dt, ctx) {
    const S = sim.S, comps = sim.doc.comps;
    S.relay = S.relay || {};
    S.tripOn = new Set();
    const parts = comps.filter((c) => V.defs[c.type] && V.defs[c.type].relayPart && c.props.name);
    const names = [...new Set(parts.map((c) => c.props.name))];
    for (const name of names) {
      const box = parts.find((c) => c.type === 'rele_c' && c.props.name === name), fs = parts.find((c) => c.type === 'rele_f' && c.props.name === name);
      const R = S.relay[name] || (S.relay[name] = newRelay());
      const ev = (msg) => { sim.log(`${name}: ${msg}`); R.events.unshift(`[${S.t.toFixed(2)} s] ${msg}`); if (R.events.length > 12) R.events.pop(); };
      R.hasBox = !!box; R.hasF = !!fs;
      R.funcs = fs ? V.ANSI.map((a) => a[0]).filter((f) => (fs.props.funcs || []).includes(f)) : [];
      if (!box) { R.ok = false; R.bo = []; continue; }
      const F = fs ? fs.props : V.REL_DEF, set = (k) => { const x = F[k] === undefined || F[k] === null ? NaN : parseFloat(String(F[k]).replace(',', '.')); return Number.isFinite(x) ? x : num(V.REL_DEF[k]); };
      const funcs = new Set(R.funcs), P = box.props, L = V.relLayout(P), e = S.en[box.id];
      // alimentação auxiliar
      const pa = e && e.pots && e.pots[0];
      let ok = !!pa, why = pa ? '' : 'sem alimentação auxiliar';
      if (pa) {
        const pv = V.pairVolt(pa[0], pa[1], S);
        if (pv) {
          const lowR = /24/.test(P.aux) && /60/.test(P.aux);
          const inR = lowR ? pv.dc && pv.v >= 19 && pv.v <= 72 : pv.v >= 64 && pv.v <= 300;
          if (!inR) { ok = false; why = `alimentação auxiliar fora da faixa (${fV(pv.v)}${pv.dc ? ' CC' : ' CA'} em ${P.aux})`; }
        }
      }
      if (ok !== R.ok) ev(ok ? 'relé energizado (alimentação auxiliar OK)' : 'relé DESLIGADO — ' + why);
      R.ok = ok; R.why = why;
      // entradas binárias
      const vbi = num(P.vbi) || 125;
      const biOn = L.idx.bi.map((_, k) => {
        const p = e && e.pots && e.pots[k + 1];
        if (!p) return false;
        const pv = V.pairVolt(p[0], p[1], S);
        return !pv || pv.v >= 0.6 * vbi;
      });
      const biFn = L.idx.bi.map((_, k) => V.relKey(V.REL_BI, P['bi' + (k + 1)]));
      const bi = (fn) => biFn.some((f, k) => f === fn && biOn[k]);
      const biRise = (fn) => biFn.some((f, k) => f === fn && biOn[k] && !R.biPrev[k]);
      const hasBi = (fn) => biFn.includes(fn);
      R.biOn = biOn; R.biFn = biFn;
      const M = (R.meas = measure(sim, box, L, ctx, R));
      // oscilografia simplificada: valores eficazes de corrente/tensão, BI e BO ao longo do tempo
      R.trend = R.trend || [];
      R.trend.push({ t: S.t, I: (M.Iph || [0, 0, 0]).slice(), V: M.Vll ? M.Vll.slice() : null, bi: (R.biPrev || []).slice(), bo: (R.bo || []).slice(), trip: !!R.trip });
      if (R.trend.length > 600) R.trend.splice(0, R.trend.length - 600);
      if (!ok) {
        // sem alimentação auxiliar a saída de rearme manual (86) se desfaz; os LEDs memorizados permanecem
        if (R.lock) { R.lock = false; R.lockLost = true; }
        R.ar = { st: 'pronto', shot: 0, t: 0 };
        R.st = {}; R.trip = false; R.tripPrev = false; R.bo = L.idx.bo.map(() => false); R.cmd = { open: 0, close: 0 }; R.req = {};
        R.biPrev = biOn; continue;
      }
      const closed = hasBi('s52a') ? bi('s52a') : hasBi('s52b') ? !bi('s52b') : null;
      // disjuntores comandados pelo borne DJ do símbolo de funções (linha de trip)
      const TU = fs ? tripUF(sim) : null, troot = fs ? TU.f(fs.id + ':0') : null;
      const linked = fs ? comps.filter((c) => { const d = V.defs[c.type]; return d && d.cmdTerm !== undefined && TU.f(c.id + ':' + d.cmdTerm) === troot; }) : [];
      // estado do disjuntor: pela BI 52a/52b; sem ela, pelo próprio disjuntor ligado à linha de trip
      const brk = closed !== null ? closed : linked.length ? linked.every((c) => V.dev(S, c).on !== false) : null;
      R.closed = brk;
      const L86 = new Set(V.rel86(F));
      if (R.lockLost) { R.lockLost = false; ev('alimentação auxiliar restabelecida: o 86 desfez-se na falta de alimentação (volta a travar só se a condição persistir)'); }
      // 79 LO: o fechamento manual (DJ passa de aberto a fechado fora do ciclo do 79) desfaz o bloqueio do religamento
      if (R.arLO && brk === true && R.brkPrev === false) { R.arLO = false; ev('79 — bloqueio do religamento desfeito pelo fechamento manual'); }
      R.brkPrev = brk;
      // pedidos da IHM e comandos por BI
      if (R.req.reset || biRise('reset')) {
        // o 86 não rearma enquanto a condição que o atuou estiver presente
        const held = [...L86].filter((f) => (f === 'ext' ? bi('ext') : R.st[f] && R.st[f].op));
        const any = R.lock || R.arLO || Object.keys(R.flags).length;
        if (R.lock && held.length) ev('rearme: LEDs apagados, mas o 86 continua BLOQUEADO — condição ainda presente (' + held.map((f) => (f === 'ext' ? 'disparo externo' : f)).join(', ') + ')');
        else if (any) ev('rearme: 86 e LEDs restabelecidos' + (R.arLO ? ', 79 desbloqueado' : '') + (R.closed === false ? ' — o disjuntor segue aberto: feche pela tecla I' : ''));
        if (!held.length) R.lock = false;
        R.flags = {}; R.tripLatch = false; R.arLO = false; R.ar = { st: 'pronto', shot: 0, t: 0 };
      }
      const block = bi('blk');
      const { Iph, Imax, In, Ig, I2, Vp, vn } = M;
      const hasV = !!Vp && !!vn, Vnll = vn ? vn * SQ3 : 0;
      const VllMin = hasV ? Math.min(...M.Vll) : 0, VllMax = hasV ? Math.max(...M.Vll) : 0;
      // imagem térmica
      if (funcs.has('49')) { const ib = set('ib49') || 1, tau = Math.max(1, set('tau49') * 60); R.th += (dt / tau) * ((Imax / ib) ** 2 - R.th); } else R.th = 0;
      const ocInv = (I, Is, curve, tms, lab) => {
        const m = Is > 0 ? I / Is : 0, T = m > 1 ? curveT(curve, tms, m) : 0;
        return { pk: m > 1, T, info: `${lab} ${fA(I)} · Is ${fA(Is)}${m > 1 ? ` · M ${m.toFixed(2)} · t ${T.toFixed(2)} s` : ''}` };
      };
      const fwd = (I, Vref, rca) => abs(I) > 0 && Math.cos((ang(I) - ang(Vref) + rca) * D2R) > 0;
      const dirOk = (isFwd, d) => (/rever/.test(d || '') ? !isFwd : isFwd);
      const noV = { pk: false, info: 'sem medição de tensão' };
      const EV = {
        50: () => ({ pk: Imax > set('p50'), T: set('t50'), info: `Imáx ${fA(Imax)} · ajuste ${fA(set('p50'))}` }),
        51: () => ocInv(Imax, set('p51'), F.c51, set('k51'), 'Imáx'),
        '50N': () => ({ pk: In > set('p50n'), T: set('t50n'), info: `3I0 ${fA(In)} · ajuste ${fA(set('p50n'))}` }),
        '51N': () => ocInv(In, set('p51n'), F.c51n, set('k51n'), '3I0'),
        '50G': () => (M.hasG ? { pk: abs(Ig) > set('p50g'), T: set('t50g'), info: `IG ${fA(abs(Ig))} · ajuste ${fA(set('p50g'))}` } : { pk: false, info: 'IL4 não ligada' }),
        '51V': () => {
          const f = hasV && Vnll ? Math.min(1, Math.max(0.25, VllMin / Vnll)) : 1;
          const r = ocInv(Imax, set('p51v') * f, F.c51v, set('k51v'), 'Imáx');
          if (hasV) r.info += ` · restrição ${pct(f)}`;
          return r;
        },
        46: () => ({ pk: I2 > set('p46'), T: set('t46'), info: `I2 ${fA(I2)} · ajuste ${fA(set('p46'))}` }),
        37: () => ({ pk: closed === true ? Imax < set('p37') : Imax > 0.5 && Imax < set('p37'), T: set('t37'), info: `Imáx ${fA(Imax)} · abaixo de ${fA(set('p37'))}` }),
        49: () => ({ pk: R.th >= 1, T: 0, info: `θ ${pct(R.th)} (disparo em 100 %)` }),
        67: () => {
          const ph = [0, 1, 2].filter((i) => Iph[i] > set('p67') && dirOk(fwd(M.Ip[i], pol(1, ABC[i]), 45), F.d67));
          return { pk: ph.length > 0, T: set('t67'), info: `Imáx ${fA(Imax)} · ${ph.length ? 'direção ' + (/rever/.test(F.d67 || '') ? 'reversa' : 'frente') : 'fora da direção ou abaixo do ajuste'}` };
        },
        '67N': () => {
          if (!hasV) return noV;
          const known = abs(M.V0x3) > 0.02 * vn, isF = known && fwd(M.I0x3, sc(M.V0x3, -1), 60);
          return { pk: In > set('p67n') && known && dirOk(isF, F.d67n), T: set('t67n'), info: `3I0 ${fA(In)} · ${known ? (isF ? 'falta à frente' : 'falta reversa') : '3V0 insuficiente para polarizar'}` };
        },
        32: () => (hasV ? { pk: -M.P / 1000 > set('p32'), T: set('t32'), info: `P ${fPow(M.P)}W · partida −${set('p32')} kW` } : noV),
        27: () => (hasV ? { pk: closed !== false && (closed === true || Imax > 0.5) && VllMin < (set('v27') / 100) * Vnll, T: set('t27'), info: `Vmín ${fV(VllMin)} · ${set('v27')} % = ${fV((set('v27') / 100) * Vnll)}` } : noV),
        59: () => (hasV ? { pk: VllMax > (set('v59') / 100) * Vnll, T: set('t59'), info: `Vmáx ${fV(VllMax)} · ${set('v59')} % = ${fV((set('v59') / 100) * Vnll)}` } : noV),
        '59N': () => (M.V4meas && M.vn ? { pk: abs(M.V4meas) > (set('v59n') / 100) * M.vn, T: set('t59n'), info: `3V0 medido (delta aberto ${M.V4tp}) ${fV(abs(M.V4meas))} · ajuste ${fV((set('v59n') / 100) * M.vn)}` }
          : hasV ? { pk: abs(M.V0x3) > (set('v59n') / 100) * vn, T: set('t59n'), info: `3V0 calculado ${fV(abs(M.V0x3))} · ajuste ${fV((set('v59n') / 100) * vn)}` } : noV),
        47: () => (hasV ? { pk: M.V2 > (set('v47') / 100) * vn, T: set('t47'), info: `V2 ${fV(M.V2)} · ajuste ${fV((set('v47') / 100) * vn)}${M.V2 > M.V1 ? ' · SEQUÊNCIA INVERTIDA' : ''}` } : noV),
        '81U': () => (hasV ? { pk: VllMax > 0.5 * Vnll && M.f < set('f81u'), T: set('t81u'), info: `f ${M.f.toFixed(2)} Hz · partida < ${set('f81u')} Hz` } : noV),
        '81O': () => (hasV ? { pk: VllMax > 0.5 * Vnll && M.f > set('f81o'), T: set('t81o'), info: `f ${M.f.toFixed(2)} Hz · partida > ${set('f81o')} Hz` } : noV),
        '74TC': () => (hasBi('tcs') ? { pk: !bi('tcs'), T: 0.5, info: bi('tcs') ? 'circuito de disparo íntegro' : 'circuito de disparo INTERROMPIDO' } : { pk: false, info: 'nenhuma BI configurada como 74TC' }),
      };
      const opNow = [];
      for (const f of R.funcs) {
        if (f === '79' || f === '86' || f === '50BF') continue;
        const st = R.st[f] || (R.st[f] = { acc: 0, op: false, pk: false });
        if (!EV[f]) { st.ns = true; st.info = 'função só de desenho (não simulada)'; continue; }
        const r = EV[f]();
        st.info = r.info;
        st.pk = !!r.pk && !block;
        if (st.pk) {
          st.acc = Math.min(1, st.acc + (r.T > 0 ? dt / r.T : 1));
          if (st.acc >= 1 && !st.op) { st.op = true; R.flags[f] = true; opNow.push(f); }
        } else { st.acc = 0; st.op = false; }
      }
      for (const f of Object.keys(R.st)) if (!funcs.has(f)) delete R.st[f];
      const ext = bi('ext');
      const protOps = R.funcs.filter((f) => !NOTRIP.has(f) && R.st[f] && R.st[f].op);
      const trip = protOps.length > 0 || ext;
      const tripRise = trip && !R.tripPrev;
      R.tripPrev = trip; R.trip = trip;
      if (trip) R.cmd.close = 0; // disparo cancela qualquer pulso de fechamento (antibombeamento)
      if (tripRise) {
        R.tripLatch = true;
        const why = [...protOps, ...(ext ? ['disparo externo'] : [])].join(', ');
        ev(`TRIP — ${why} | IA ${fA(Iph[0])} · IB ${fA(Iph[1])} · IC ${fA(Iph[2])}${In > 0.5 ? ' · 3I0 ' + fA(In) : ''}`);
        R.last = `t = ${S.t.toFixed(2)} s · ${why} · IA ${fA(Iph[0])} IB ${fA(Iph[1])} IC ${fA(Iph[2])}`;
      }
      for (const f of opNow) if (NOTRIP.has(f)) ev(`${f} atuou (${R.st[f].info})`);
      // 79 — religamento automático (só para disparos de sobrecorrente)
      const AR = R.ar, shots = +F.n79 || 1, open = brk === null ? Imax < 0.5 : !brk;
      // m86: o disparo vem de uma atuação marcada na matriz do 86; lo79: o 79 encerrou o ciclo sem sucesso (79 LO)
      const m86 = (ext && L86.has('ext')) || protOps.some((f) => L86.has(f));
      let lock86 = false, lo79 = false;
      if (tripRise) {
        const arOn = funcs.has('79') && !bi('blk79') && !R.arLO, oc = protOps.some((f) => OC.includes(f));
        if (arOn && oc && !R.lock && AR.shot < shots) { AR.st = 'aguardando abertura'; AR.t = 0; }
        else {
          // disparo dentro do ciclo do 79 (depois de religar): quem decide o 86 é o 79 LO; fora do ciclo, a matriz
          if (funcs.has('79') && AR.shot > 0) { lo79 = true; ev(`79 — religamento sem sucesso: disparo definitivo após ${AR.shot} religamento(s)`); }
          else lock86 = m86;
          if (!lock86 && !lo79 && funcs.has('86')) ev(R.lock ? 'disparo com o 86 já travado' : 'disparo sem bloqueio 86 (atuação não marcada na matriz do 86): feche o disjuntor pela tecla I quando a condição normalizar');
          AR.st = 'pronto'; AR.shot = 0;
        }
      }
      if (AR.st === 'aguardando abertura') {
        AR.t += dt;
        if (!trip && open) { AR.st = 'tempo morto'; AR.t = 0; ev(`79 — tempo morto iniciado (${set('dt79')} s)`); }
        else if (AR.t > 3) { AR.st = 'pronto'; AR.shot = 0; lo79 = true; ev('79 — disjuntor não abriu: religamento cancelado'); }
      } else if (AR.st === 'tempo morto') {
        AR.t += dt;
        if (AR.t >= set('dt79')) { AR.shot++; AR.st = 'recuperação'; AR.t = 0; R.cmd.close = 0.3; ev(`79 — RELIGAMENTO ${AR.shot}/${shots}`); }
      } else if (AR.st === 'recuperação') {
        AR.t += dt;
        // o pulso de fechamento já passou e o disjuntor continua aberto: o religamento falhou
        if (brk === false && AR.t >= 0.6) { AR.st = 'pronto'; AR.shot = 0; lo79 = true; ev('79 — disjuntor não fechou no religamento: ciclo encerrado (verifique a saída "Liga o disjuntor" ou a linha de trip)'); }
        else if (AR.t >= set('tr79')) { AR.st = 'pronto'; AR.shot = 0; ev('79 — religamento bem-sucedido (tempo de recuperação concluído)'); }
      }
      if (lo79) { R.arLO = true; ev('79 LO — religamento bloqueado: desfaz com o fechamento manual do disjuntor ou o rearme'); }
      const to86 = lock86 || (lo79 && L86.has('79LO'));
      if (to86 && funcs.has('86') && !R.lock) { R.lock = true; R.lockBy = lock86 ? protOps.concat(ext ? ['disparo externo'] : []).join(', ') : '79 LO'; ev(`86 — BLOQUEIO atuado (${R.lockBy}): rearme necessário para fechar o disjuntor`); }
      else if (lo79 && !to86 && funcs.has('86')) ev('79 LO sem 86 (último disparo do 79 não marcado na matriz): o fechamento manual está liberado');
      // 50BF — falha de disjuntor
      if (funcs.has('50BF')) {
        const st = R.st['50BF'] || (R.st['50BF'] = { acc: 0, op: false });
        const still = Imax > set('i50bf') || closed === true;
        if (trip && still) {
          R.bf.t += dt; st.pk = true; st.acc = Math.min(1, R.bf.t / Math.max(0.01, set('t50bf')));
          if (R.bf.t >= set('t50bf') && !R.bf.op) { R.bf.op = st.op = true; R.flags['50BF'] = true; ev('50BF — FALHA DE DISJUNTOR: redisparo a montante'); }
        } else { R.bf.t = 0; R.bf.op = st.op = st.pk = false; st.acc = 0; }
        st.info = R.bf.op ? 'disjuntor não abriu' : trip ? `aguardando abertura (${R.bf.t.toFixed(2)} s)` : 'normal';
      }
      if (funcs.has('79')) R.st['79'] = { info: R.arLO ? 'BLOQUEADO (79 LO): feche o DJ ou rearme' : AR.st + (AR.shot ? ` · religamento ${AR.shot}/${shots}` : ''), pk: AR.st !== 'pronto', op: false, lo: !!R.arLO };
      if (funcs.has('86')) R.st['86'] = { info: R.lock ? `BLOQUEADO (${R.lockBy || 'disparo'}) — rearme pela IHM ou BI` : 'rearmado', op: R.lock, pk: false };
      // comandos de abertura/fechamento (IHM e BIs)
      const doClose = (src) => {
        if (R.lock) { ev(`fechamento (${src}) BLOQUEADO pelo 86`); return; }
        if (trip) { ev(`fechamento (${src}) recusado: TRIP ativo`); return; }
        R.cmd.close = 0.3; ev(`comando de fechamento (${src})`);
      };
      if (R.req.open || biRise('open')) { R.cmd.open = 0.3; ev(`comando de abertura (${R.req.open ? 'IHM' : 'BI'})`); }
      if (R.req.close || biRise('close')) doClose(R.req.close ? 'IHM' : 'BI');
      R.req = {};
      const alarm = (R.st['74TC'] && R.st['74TC'].op) || R.th >= 0.9 || R.bf.op;
      const grp = (g) => GRP[g].some((f) => R.st[f] && R.st[f].op);
      const BOF = {
        trip: () => trip || R.cmd.open > 0, close: () => R.cmd.close > 0 && !trip && !R.lock, lock: () => R.lock, rel: () => !R.lock, alarm: () => alarm, ok: () => true,
        bf: () => R.bf.op, ar: () => AR.st !== 'pronto', lo79: () => !!R.arLO, ph: () => grp('ph'), gnd: () => grp('gnd'), volt: () => grp('volt'), freq: () => grp('freq'), other: () => grp('other'),
      };
      const boFn = L.idx.bo.map((_, k) => V.relKey(V.REL_BO, P['bo' + (k + 1)]));
      const bo = boFn.map((f) => (BOF[f] ? !!BOF[f]() : false));
      bo.forEach((on, k) => { if (on !== !!R.bo[k] && boFn[k] !== 'ok' && boFn[k] !== 'rel') ev(`BO${k + 1} (${V.REL_BO[boFn[k]]}) ${on ? 'FECHOU' : 'abriu'}`); });
      R.bo = bo; R.boFn = boFn;
      // linha de trip (tracejada) do símbolo de funções: abre todos os disjuntores ligados a ela
      // também leva o fechamento (religamento 79 e "Fechar DJ" da IHM) aos disjuntores sem bobina de fechamento própria
      if (fs) {
        const out = trip || R.cmd.open > 0, shut = !out && R.cmd.close > 0 && !R.lock;
        R.tripTo = [];
        for (const c of linked) {
          R.tripTo.push(c.props.name);
          const dv = V.dev(S, c);
          if (out) { if (dv.on !== false) { dv.on = false; ev(`linha de trip → ${c.props.name} ABRIU`); } continue; }
          const ownCoil = comps.some((k) => V.defs[k.type] && V.defs[k.type].cbCoil === 'close' && k.props.name === c.props.name);
          if (shut && !ownCoil && dv.on === false) { dv.on = true; ev(`linha de trip → ${c.props.name} FECHOU (comando de fechamento)`); }
        }
        if (out && R.tripTo.length) for (const w of sim.doc.wires) if (w.trip && TU.f(w.id) === troot) S.tripOn.add(w.id);
      }
      R.cmd.open = Math.max(0, R.cmd.open - dt); R.cmd.close = Math.max(0, R.cmd.close - dt);
      R.biPrev = biOn;
    }
    for (const k of Object.keys(S.relay)) if (!names.includes(k)) delete S.relay[k];
  }

  // ======================= IHM (painel lateral) =======================
  const led = (on, col, txt) => `<span class="hled"><i class="${on ? col : ''}"></i>${txt}</span>`;
  function hmiStatic(S, name) {
    const E = ens(S);
    return `<div class="hmi">
      <div class="hmi-head"><b>IHM do relé ${esc(name)}</b><button class="btn" data-hmi="x" title="Fechar a IHM">✕</button></div>
      <div class="sub">Painel didático: mostra o que o relé enxerga nas entradas (valores primários; secundário entre parênteses).</div>
      <div id="hmiLive">${hmiLive(S, name)}</div>
      <div class="row"><button class="btn" data-hmi="open">Abrir DJ</button><button class="btn" data-hmi="close">Fechar DJ</button><button class="btn" data-hmi="reset">Rearme (86 / LEDs)</button></div>
      <label>Ensaio — condições do sistema</label>
      <div class="hmi-ens">
        <span>Tensão das fontes</span><input type="range" min="0" max="130" step="1" data-ens="v" value="${E.v}"><b data-ensv="v">${E.v} %</b>
        <span>Frequência</span><input type="range" min="55" max="65" step="0.1" data-ens="f" value="${E.f}"><b data-ensv="f">${E.f.toFixed(1)} Hz</b>
        <span>Carga</span><input type="range" min="0" max="400" step="5" data-ens="load" value="${E.load}"><b data-ensv="load">${E.load} %</b>
      </div>
      <div class="sub">A falta é aplicada clicando no componente "Ponto de falta". A tensão e a carga valem para todo o circuito.</div>
      <label>Oscilografia (últimos 30 s) — IA / IB / IC, tensão e saídas BO</label>
      <canvas id="hmiTrend" width="560" height="230"></canvas>
    </div>`;
  }
  function hmiLive(S, name) {
    const R = S.relay && S.relay[name];
    if (!R) return '<div class="note">Aguardando a simulação…</div>';
    if (!R.hasBox) return '<div class="note warn">Este relé ainda não tem a <b>caixa de bornes</b> (Relé de proteção — caixa de bornes) com o mesmo nome. É nela que ficam a alimentação auxiliar e as entradas de corrente (IL) e de tensão (V).</div>';
    const M = R.meas || {}, ar = R.ar || {};
    const anyPk = Object.values(R.st).some((s) => s.pk);
    let h = `<div class="hled-row">${led(R.ok, 'g', 'Relé OK')}${led(R.ok && anyPk, 'y', 'Partida')}${led(R.ok && (R.trip || R.tripLatch), 'r', 'TRIP')}${led(R.ok && R.lock, 'r', '86')}${led(R.ok && ar.st && ar.st !== 'pronto', 'y', '79')}${led(R.ok && R.arLO, 'r', '79 LO')}${led(R.ok && R.closed === true, 'r', 'DJ fechado')}${led(R.ok && R.closed === false, 'g', 'DJ aberto')}</div>`;
    if (!R.ok) return h + `<div class="hmi-lcd off">${esc(R.why || 'relé desligado')}</div>`;
    const row = (a, b, c) => `<tr><td>${a}</td><td>${b}</td><td>${c || ''}</td></tr>`;
    const Ip = M.Ip || [Z, Z, Z], kC = M.kCT;
    const sec = (i) => (kC ? `(${fA(abs(Ip[i]) / kC)})` : '');
    let t = '';
    t += row('IA', fA(abs(Ip[0])) + fDeg(Ip[0]), sec(0)) + row('IB', fA(abs(Ip[1])) + fDeg(Ip[1]), sec(1)) + row('IC', fA(abs(Ip[2])) + fDeg(Ip[2]), sec(2));
    t += row('3I0 (calc.)', fA(M.In || 0), '') + row('IG (IL4)', M.hasG ? fA(abs(M.Ig)) : '—', '') + row('I1 / I2', `${fA(M.I1 || 0)} / ${fA(M.I2 || 0)}`, '');
    if (M.Vp) {
      const k = M.kVT || 1;
      ['VA', 'VB', 'VC'].forEach((nm, i) => (t += row(nm, fV(abs(M.Vp[i])) + fDeg(M.Vp[i]), k > 1 ? `(${fV(abs(M.Vp[i]) / k)})` : '')));
      t += row('VAB / VBC / VCA', M.Vll.map(fV).join(' / '), '') + row('3V0 / V2', `${fV(abs(M.V0x3))} / ${fV(M.V2)}`, '');
      const Sa = Math.hypot(M.P, M.Q);
      t += row('P / Q', `${fPow(M.P)}W / ${fPow(M.Q)}var`, '') + row('FP', Sa > 1 ? (M.P / Sa).toFixed(2) : '—', '');
    } else t += row('Tensões', L_noV(R), '');
    t += row('Frequência', `${(M.f || 60).toFixed(2)} Hz`, '');
    h += `<table class="hmi-lcd">${t}</table>`;
    const notes = [];
    if (!kC) notes.push('nenhum TC ligado em IL1–IL3');
    else notes.push(`TC detectado: relação ${String(kC).replace('.', ',')}:1`);
    if (M.isCT && R.hasBox) {
      const inom = num((S._inom = S._inom || {})[name]);
      if (inom && inom !== M.isCT) notes.push(`atenção: TC de ${M.isCT} A em entrada de ${inom} A`);
    }
    if (M.kVT && M.kVT > 1) notes.push(`TP detectado: relação ${Math.round(M.kVT).toLocaleString('pt-BR')}:1`);
    if (R.hasF) notes.push(R.tripTo && R.tripTo.length ? `linha de trip → ${R.tripTo.join(', ')}` : 'sem linha de trip no símbolo de funções');
    h += `<div class="sub">${esc(notes.join(' · '))}</div>`;
    // funções
    if (R.funcs && R.funcs.length) {
      h += '<label>Funções</label><table class="hmi-fn">';
      for (const f of R.funcs) {
        const s = R.st[f] || {};
        const state = s.ns ? '<span class="mute">—</span>' : s.op || (R.flags[f] && f !== '79') ? '<b class="r">ATUOU</b>' : s.pk ? `<b class="y">PARTIDA ${s.acc !== undefined ? Math.round(s.acc * 100) + ' %' : ''}</b>` : '<span class="g">normal</span>';
        h += `<tr><td><b>${f}</b></td><td>${state}</td><td>${esc(s.info || '')}</td></tr>`;
      }
      h += '</table>';
    } else h += '<div class="note warn">Nenhuma função: coloque o símbolo "Relé de proteção — funções" com o mesmo nome e marque as funções.</div>';
    // entradas e saídas binárias
    const io = [];
    (R.biFn || []).forEach((f, k) => io.push(`<span class="io ${R.biOn[k] ? 'on' : ''}">BI${k + 1} ${esc(f === 'none' ? '' : V.REL_BI[f].split(' (')[0])}</span>`));
    (R.boFn || []).forEach((f, k) => io.push(`<span class="io ${R.bo[k] ? 'on r' : ''}">BO${k + 1} ${esc(f === 'none' ? '' : V.REL_BO[f].split(' (')[0])}</span>`));
    h += `<label>Entradas e saídas binárias</label><div class="io-list">${io.join('')}</div>`;
    if (R.last) h += `<label>Último disparo</label><div class="sub">${esc(R.last)}</div>`;
    if (R.events.length) h += `<label>Eventos do relé</label><div class="log">${R.events.map((x) => `<div>${esc(x)}</div>`).join('')}</div>`;
    return h;
  }
  const L_noV = () => 'sem entradas de tensão (ou TPs sem nível de tensão definido na fonte)';

  // desenha a tendência do relé (valores eficazes primários)
  function drawTrend(cv, S, name) {
    const R = S.relay && S.relay[name], ctx = cv && cv.getContext('2d');
    if (!ctx) return;
    const W = cv.width, H = cv.height, tr = (R && R.trend) || [];
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    if (tr.length < 2) { ctx.fillStyle = '#666'; ctx.font = '12px sans-serif'; ctx.fillText('Aguardando amostras…', 10, 20); return; }
    const t1 = tr[tr.length - 1].t, t0 = Math.max(tr[0].t, t1 - 30), pts = tr.filter((p) => p.t >= t0);
    const nBo = Math.max(0, ...pts.map((p) => p.bo.length)), boH = 9;
    const xL = 46, xR = W - 8, yT = 8, yIb = 112, yVt = 124, yVb = H - 14 - nBo * boH;
    const X = (t) => xL + ((t - t0) / Math.max(1e-6, t1 - t0)) * (xR - xL);
    const Imax = Math.max(1, ...pts.flatMap((p) => p.I)) * 1.1;
    const Vmax = Math.max(1, ...pts.flatMap((p) => p.V || [0])) * 1.1;
    ctx.font = '10px sans-serif'; ctx.lineWidth = 1;
    ctx.strokeStyle = '#e5e7eb'; ctx.strokeRect(xL, yT, xR - xL, yIb - yT); ctx.strokeRect(xL, yVt, xR - xL, yVb - yVt);
    ctx.fillStyle = '#444';
    ctx.fillText(fA(Imax / 1.1), 2, yT + 9); ctx.fillText('0', 2, yIb);
    ctx.fillText(fV(Vmax / 1.1), 2, yVt + 9); ctx.fillText('0', 2, yVb);
    const COL = ['#c2185b', '#d99a00', '#00838f'];
    const plot = (get, k, y0, y1, mx) => {
      ctx.strokeStyle = COL[k]; ctx.beginPath();
      pts.forEach((p, i) => { const v = get(p); const y = y1 - (Math.min(v, mx) / mx) * (y1 - y0); i ? ctx.lineTo(X(p.t), y) : ctx.moveTo(X(p.t), y); });
      ctx.stroke();
    };
    for (let k = 0; k < 3; k++) plot((p) => p.I[k] || 0, k, yT, yIb, Imax);
    if (pts.some((p) => p.V)) for (let k = 0; k < 3; k++) plot((p) => (p.V ? p.V[k] : 0), k, yVt, yVb, Vmax);
    else { ctx.fillStyle = '#999'; ctx.fillText('sem medição de tensão', xL + 6, yVt + 14); }
    // trip (faixa vermelha) e BO
    ctx.fillStyle = 'rgba(220,38,38,.12)';
    pts.forEach((p, i) => { if (p.trip && pts[i + 1]) ctx.fillRect(X(p.t), yT, X(pts[i + 1].t) - X(p.t), yVb - yT); });
    for (let b = 0; b < nBo; b++) {
      const y = yVb + 4 + b * boH;
      ctx.fillStyle = '#444'; ctx.fillText('BO' + (b + 1), 2, y + 7);
      ctx.fillStyle = '#b91c1c';
      pts.forEach((p, i) => { if (p.bo[b] && pts[i + 1]) ctx.fillRect(X(p.t), y + 1, X(pts[i + 1].t) - X(p.t), boH - 3); });
    }
    ctx.fillStyle = '#444'; ctx.fillText('IA IB IC', xR - 46, yT + 10); ctx.fillText('VAB VBC VCA', xR - 66, yVt + 10);
    ctx.fillText(t0.toFixed(1) + ' s', xL, H - 2); ctx.fillText(t1.toFixed(1) + ' s', xR - 36, H - 2);
  }

  V.Prot = {
    drawTrend,
    step(sim, dt) {
      const S = sim.S;
      if (!sim.last) return;
      const comps = sim.doc.comps;
      // símbolos unifilares: o clique opera o equipamento trifilar de mesmo nome (52 ou 89)
      for (const u of S.uniToggle || []) {
        const m = comps.filter((c) => { const d = V.defs[c.type]; return d && c.props.name === u.name && !d.uniOf && (u.kind === 'cb' ? d.breaker : d.sec89); });
        if (m.length) for (const c of m) V.defs[c.type].toggle(c, S);
        else { const c = comps.find((x) => x.id === u.id), dv = c && V.dev(S, c); if (dv) dv.on = !dv.on; }
      }
      S.uniToggle = [];
      S.nameOn = {};
      for (const c of comps) { const d = V.defs[c.type]; if (d && (d.breaker || d.sec89) && !d.uniOf && c.props.name) S.nameOn[c.props.name] = !!V.dev(S, c).on; }
      for (const w of S.warnQ || []) sim.log(w);
      S.warnQ = [];
      if (!comps.some((c) => { const d = V.defs[c.type]; return d && (d.loadCur || d.ctPoles || d.relayPart || d.ser || d.trafoP || c.type === 'falta'); })) return;
      for (const c of sim.doc.comps) if (c.type === 'rele_c') (S._inom = S._inom || {})[c.props.name] = c.props.inom;
      const ctx = currents(sim);
      devices(sim, dt);
      relays(sim, dt, ctx);
    },
    request(S, name, what) { const R = S.relay && S.relay[name]; if (R) R.req[what] = true; },
    hmiStatic, hmiLive,
  };
})();
