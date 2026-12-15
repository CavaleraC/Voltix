/* Voltix — fonte de traço dos desenhos (tela, PDF e DXF).
 * O AutoCAD desenha os textos do padrão do projeto com a ROMANS (romans.shx). O desenho das letras é o alfabeto
 * Hershey "Roman Simplex" (domínio público), o mesmo que deu origem à ROMANS, com as larguras da ROMANS: um texto ocupa
 * na tela e no PDF exatamente o espaço que ocupa no AutoCAD. Altura de maiúscula = 21 unidades.
 *   V.ROMW[ch]        largura do caractere (unidades)
 *   V.romansGlyph(ch) traços do caractere: [[ [x, y], … ], …] ou null se a fonte não o tem
 *   'Voltix Romans'   fonte TrueType montada aqui mesmo a partir dos traços, para o canvas */
(function () {
  const V = window.Voltix;

  // ASCII 32–126: largura|traços (x y, separados por vírgula; ";" levanta a pena)
  const SRC = `16|
10|5 21,5 7;5 2,4 1,5 0,6 1,5 2
14|4 21,4 14;10 21,10 14
21|11 25,4 -7;17 25,10 -7;4 12,18 12;3 6,17 6
20|8 25,8 -4;12 25,12 -4;17 18,15 20,12 21,8 21,5 20,3 18,3 16,4 14,5 13,7 12,13 10,15 9,16 8,17 6,17 3,15 1,12 0,8 0,5 1,3 3
24|21 21,3 0;8 21,10 19,10 17,9 15,7 14,5 14,3 16,3 18,4 20,6 21,8 21,10 20,13 19,16 19,19 20,21 21;17 7,15 6,14 4,14 2,16 0,18 0,20 1,21 3,21 5,19 7,17 7
26|23 12,23 13,22 14,21 14,20 13,19 11,17 6,15 3,13 1,11 0,7 0,5 1,4 2,3 4,3 6,4 8,5 9,12 13,13 14,14 16,14 18,13 20,11 21,9 20,8 18,8 16,9 13,11 10,16 3,18 1,20 0,22 0,23 1,23 2
10|5 19,4 20,5 21,6 20,6 18,5 16,4 15
14|11 25,9 23,7 20,5 16,4 11,4 7,5 2,7 -2,9 -5,11 -7
14|3 25,5 23,7 20,9 16,10 11,10 7,9 2,7 -2,5 -5,3 -7
16|8 21,8 9;3 18,13 12;13 18,3 12
26|13 18,13 0;4 9,22 9
10|6 1,5 0,4 1,5 2,6 1,6 -1,5 -3,4 -4
26|4 9,22 9
10|5 2,4 1,5 0,6 1,5 2
22|20 25,2 -7
20|9 21,6 20,4 17,3 12,3 9,4 4,6 1,9 0,11 0,14 1,16 4,17 9,17 12,16 17,14 20,11 21,9 21
20|6 17,8 18,11 21,11 0
20|4 16,4 17,5 19,6 20,8 21,12 21,14 20,15 19,16 17,16 15,15 13,13 10,3 0,17 0
20|5 21,16 21,10 13,13 13,15 12,16 11,17 8,17 6,16 3,14 1,11 0,8 0,5 1,4 2,3 4
20|13 21,3 7,18 7;13 21,13 0
20|15 21,5 21,4 12,5 13,8 14,11 14,14 13,16 11,17 8,17 6,16 3,14 1,11 0,8 0,5 1,4 2,3 4
20|16 18,15 20,12 21,10 21,7 20,5 17,4 12,4 7,5 3,7 1,10 0,11 0,14 1,16 3,17 6,17 7,16 10,14 12,11 13,10 13,7 12,5 10,4 7
20|17 21,7 0;3 21,17 21
20|8 21,5 20,4 18,4 16,5 14,7 13,11 12,14 11,16 9,17 7,17 4,16 2,15 1,12 0,8 0,5 1,4 2,3 4,3 7,4 9,6 11,9 12,13 13,15 14,16 16,16 18,15 20,12 21,8 21
20|16 14,15 11,13 9,10 8,9 8,6 9,4 11,3 14,3 15,4 18,6 20,9 21,10 21,13 20,15 18,16 14,16 9,15 4,13 1,10 0,8 0,5 1,4 3
10|5 14,4 13,5 12,6 13,5 14;5 2,4 1,5 0,6 1,5 2
10|5 14,4 13,5 12,6 13,5 14;6 1,5 0,4 1,5 2,6 1,6 -1,5 -3,4 -4
24|20 18,4 9,20 0
26|4 12,22 12;4 6,22 6
24|4 18,20 9,4 0
18|3 16,3 17,4 19,5 20,7 21,11 21,13 20,14 19,15 17,15 15,14 13,13 12,9 10,9 7;9 2,8 1,9 0,10 1,9 2
27|18 13,17 15,15 16,12 16,10 15,9 14,8 11,8 8,9 6,11 5,14 5,16 6,17 8;12 16,10 14,9 11,9 8,10 6,11 5;18 16,17 8,17 6,19 5,21 5,23 7,24 10,24 12,23 15,22 17,20 19,18 20,15 21,12 21,9 20,7 19,5 17,4 15,3 12,3 9,4 6,5 4,7 2,9 1,12 0,15 0,18 1,20 2,21 3;19 16,18 8,18 6,19 5
18|9 21,1 0;9 21,17 0;4 7,14 7
21|4 21,4 0;4 21,13 21,16 20,17 19,18 17,18 15,17 13,16 12,13 11;4 11,13 11,16 10,17 9,18 7,18 4,17 2,16 1,13 0,4 0
21|18 16,17 18,15 20,13 21,9 21,7 20,5 18,4 16,3 13,3 8,4 5,5 3,7 1,9 0,13 0,15 1,17 3,18 5
21|4 21,4 0;4 21,11 21,14 20,16 18,17 16,18 13,18 8,17 5,16 3,14 1,11 0,4 0
19|4 21,4 0;4 21,17 21;4 11,12 11;4 0,17 0
18|4 21,4 0;4 21,17 21;4 11,12 11
21|18 16,17 18,15 20,13 21,9 21,7 20,5 18,4 16,3 13,3 8,4 5,5 3,7 1,9 0,13 0,15 1,17 3,18 5,18 8;13 8,18 8
22|4 21,4 0;18 21,18 0;4 11,18 11
8|4 21,4 0
16|12 21,12 5,11 2,10 1,8 0,6 0,4 1,3 2,2 5,2 7
21|4 21,4 0;18 21,4 7;9 12,18 0
17|4 21,4 0;4 0,16 0
24|4 21,4 0;4 21,12 0;20 21,12 0;20 21,20 0
22|4 21,4 0;4 21,18 0;18 21,18 0
22|9 21,7 20,5 18,4 16,3 13,3 8,4 5,5 3,7 1,9 0,13 0,15 1,17 3,18 5,19 8,19 13,18 16,17 18,15 20,13 21,9 21
21|4 21,4 0;4 21,13 21,16 20,17 19,18 17,18 14,17 12,16 11,13 10,4 10
22|9 21,7 20,5 18,4 16,3 13,3 8,4 5,5 3,7 1,9 0,13 0,15 1,17 3,18 5,19 8,19 13,18 16,17 18,15 20,13 21,9 21;12 4,18 -2
21|4 21,4 0;4 21,13 21,16 20,17 19,18 17,18 15,17 13,16 12,13 11,4 11;11 11,18 0
20|17 18,15 20,12 21,8 21,5 20,3 18,3 16,4 14,5 13,7 12,13 10,15 9,16 8,17 6,17 3,15 1,12 0,8 0,5 1,3 3
16|8 21,8 0;1 21,15 21
22|4 21,4 6,5 3,7 1,10 0,12 0,15 1,17 3,18 6,18 21
18|1 21,9 0;17 21,9 0
24|2 21,7 0;12 21,7 0;12 21,17 0;22 21,17 0
20|3 21,17 0;17 21,3 0
18|1 21,9 11,9 0;17 21,9 11
20|17 21,3 0;3 21,17 21;3 0,17 0
14|4 25,4 -7;5 25,5 -7;4 25,11 25;4 -7,11 -7
22|2 25,20 -7
13|9 25,9 -7;10 25,10 -7;3 25,10 25;3 -7,10 -7
22|4 14,11 21,18 14
24|0 -2,24 -2
12|4 21,8 17
19|15 14,15 0;15 11,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
19|4 21,4 0;4 11,6 13,8 14,11 14,13 13,15 11,16 8,16 6,15 3,13 1,11 0,8 0,6 1,4 3
18|15 11,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
19|15 21,15 0;15 11,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
18|3 8,15 8,15 10,14 12,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
12|10 21,8 21,6 20,5 17,5 0;2 14,9 14
19|15 14,15 -2,14 -5,13 -6,11 -7,8 -7,6 -6;15 11,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
19|4 21,4 0;4 10,7 13,9 14,12 14,14 13,15 10,15 0
8|3 21,4 20,5 21,4 22,3 21;4 14,4 0
10|5 21,6 20,7 21,6 22,5 21;6 14,6 -3,5 -6,3 -7,1 -7
17|4 21,4 0;14 14,4 4;8 8,15 0
8|4 21,4 0
30|4 14,4 0;4 10,7 13,9 14,12 14,14 13,15 10,15 0;15 10,18 13,20 14,23 14,25 13,26 10,26 0
19|4 14,4 0;4 10,7 13,9 14,12 14,14 13,15 10,15 0
19|8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3,16 6,16 8,15 11,13 13,11 14,8 14
19|4 14,4 -7;4 11,6 13,8 14,11 14,13 13,15 11,16 8,16 6,15 3,13 1,11 0,8 0,6 1,4 3
19|15 14,15 -7;15 11,13 13,11 14,8 14,6 13,4 11,3 8,3 6,4 3,6 1,8 0,11 0,13 1,15 3
13|4 14,4 0;4 8,5 11,7 13,9 14,12 14
17|14 11,13 13,10 14,7 14,4 13,3 11,4 9,6 8,11 7,13 6,14 4,14 3,13 1,10 0,7 0,4 1,3 3
12|5 21,5 4,6 1,8 0,10 0;2 14,9 14
19|4 14,4 4,5 1,7 0,10 0,12 1,15 4;15 14,15 0
16|2 14,8 0;14 14,8 0
22|3 14,7 0;11 14,7 0;11 14,15 0;19 14,15 0
17|3 14,14 0;14 14,3 0
16|2 14,8 0;14 14,8 0,6 -4,4 -6,2 -7,1 -7
17|14 14,3 0;3 14,14 14;3 0,14 0
14|9 25,7 24,6 23,5 21,5 19,6 17,7 16,8 14,8 12,6 10;7 24,6 22,6 20,7 18,8 17,9 15,9 13,8 11,4 9,8 7,9 5,9 3,8 1,7 0,6 -2,6 -4,7 -6;6 8,8 6,8 4,7 2,6 1,5 -1,5 -3,6 -5,7 -6,9 -7
8|4 25,4 -7
14|5 25,7 24,8 23,9 21,9 19,8 17,7 16,6 14,6 12,8 10;7 24,8 22,8 20,7 18,6 17,5 15,5 13,6 11,10 9,6 7,5 5,5 3,6 1,7 0,8 -2,8 -4,7 -6;8 8,6 6,6 4,7 2,8 1,9 -1,9 -3,8 -5,7 -6,5 -7
26|3 6,3 8,4 11,6 12,8 12,10 11,14 8,16 7,18 7,20 8,21 10;3 8,4 10,6 11,8 11,10 10,14 7,16 6,18 6,20 7,21 10,21 12`.split('\n');

  // larguras dos caracteres da romans.shx, agrupadas por largura
  const ROMW = (V.ROMW = (() => {
    const T = { 7:"\u00f8", 8: "Iil|\u00cc\u00cd\u00ce\u00cf", 9: "\u00b0", 10: "!',.:;j", 11: "\u00b2\u00ec\u00ed\u00ee\u00ef\u0119\u0142\u2082", 12: "`ft\u0165", 13: "]r\u00a1\u00aa\u00ba\u0159\u0445", 14: "\"()[{}\u0104\u0437\u0443", 15: "\u0105\u0118", 16: "*JTvy\u00fd\u00ff\u0164\u0422\u0423\u0425\u043a", 17: "Lksxz\u00bf\u015b\u0161\u017a\u017c\u017e\u0413\u0433\u0441\u044d\u044f", 18: "?AFVYce\u00a2\u00a3\u00ab\u00bb\u00c0\u00c1\u00c2\u00c3\u00c4\u00c5\u00dd\u00df\u00e7\u00e8\u00e9\u00ea\u00eb\u00f7\u0107\u010d\u011b\u0141\u0394\u0410\u0417\u0435\u043b\u0447\u044a\u044c", 19: "Eabdghnopqu\u00c6\u00c8\u00c9\u00ca\u00cb\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f9\u00fa\u00fb\u00fc\u010f\u011a\u0144\u0148\u0151\u016f\u0171\u0415\u042d\u0430\u0431\u0432\u0434\u0438\u0439\u043d\u043e\u043f\u0440\u0446\u2205", 20: "$0123456789SXZ\u00a7\u00b5\u00e6\u015a\u0160\u0179\u017b\u017d\u03a9\u03c6\u041a\u041b\u0420\u0421\u042c\u042f\u20ac\u2302", 21: " #BCDGKPR\u0080\u00a0\u00c7\u00d2\u00d3\u00d4\u0106\u010c\u010e\u0158\u0411\u0427\u042a\u044b\u20a0", 22: "/HNOQU\\^w\u00a5\u00d1\u00d5\u00d6\u00d8\u00d9\u00da\u00db\u00dc\u0143\u0147\u0150\u016e\u0170\u0412\u0418\u0419\u041d\u041e\u041f\u0426\u0436\u043c\u0444\u20a7\u2126\u221e\u2220", 24: "%<>MW_\u0414\u0416\u041c\u042b\u044e\u2104\u214a", 26: "&+-=~\u00b1\u0424\u042e\u2248\u2260\u2261\u2264", 27: "@", 28: "\u00bc\u00bd\u0442\u0448\u0449", 29: "\u0428\u0429", 30: "m"}, W = {};
    for (const [w, chars] of Object.entries(T)) for (const ch of chars) W[ch] = Math.max(8, +w);
    return W;
  })());

  const G = new Map();
  SRC.forEach((s, i) => {
    const k = s.indexOf('|'), ch = String.fromCharCode(32 + i), body = s.slice(k + 1);
    G.set(ch, { w: ROMW[ch] || +s.slice(0, k), st: body ? body.split(';').map((q) => q.split(',').map((p) => p.split(' ').map(Number))) : [] });
  });
  // ---------- acentos e símbolos ----------
  const shift = (st, dx, dy = 0, k = 1) => st.map((q) => q.map(([x, y]) => [x * k + dx, y * k + dy]));
  const MARK = { // traços centrados em x = 0, base em y = 0
    '\u0301': [[[-2, 0], [2, 4]]], '\u0300': [[[2, 0], [-2, 4]]], '\u0302': [[[-4, 0], [0, 4], [4, 0]]], '\u030c': [[[-4, 4], [0, 0], [4, 4]]],
    '\u0303': [[[-5, 1], [-4, 2.5], [-2, 3], [2, 1], [4, 1.5], [5, 3]]],
    '\u0308': [[[-3, 1], [-3, 2]], [[3, 1], [3, 2]]], '\u030a': [[[0, 0], [-2, 1], [-2, 3], [0, 4], [2, 3], [2, 1], [0, 0]]],
  };
  const DOTLESS_I = [[[4, 14], [4, 0]]];
  const CEDIL = [[[0, 0], [0, -2], [2, -3], [2, -5], [0, -6], [-2, -5]]];
  const compose = (ch) => {
    const d = ch.normalize('NFD');
    if (d.length !== 2 || !G.has(d[0])) return null;
    const b = G.get(d[0]), low = d[0] >= 'a', base = d[0] === 'i' ? DOTLESS_I : b.st, W = ROMW[ch] || b.w, dx = (W - b.w) / 2;
    const xs = base.flat().map((p) => p[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2 + dx;
    if (d[1] === '\u0327') return { w: W, st: [...shift(base, dx), ...shift(CEDIL, cx)] };
    const m = MARK[d[1]];
    return m ? { w: W, st: [...shift(base, dx), ...shift(m, cx, low ? 17 : 23)] } : null;
  };
  for (const ch of 'áàâãäåéèêëíìîïóòôõöúùûüçñýÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝšžčŠŽČ') { const g = compose(ch); if (g) G.set(ch, g); }
  const poly = (n, cx, cy, rx, ry) => { const p = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; };
  const set = (ch, w, st) => G.set(ch, { w: ROMW[ch] || w, st });
  const g = (ch) => G.get(ch).st;
  set('°', 9, [poly(10, 4.5, 18, 2.6, 2.6)]);
  set('º', 13, [poly(12, 6.5, 17, 3.4, 4), [[3, 10], [10, 10]]]);
  set('ª', 13, [poly(12, 6, 17, 3, 4), [[9, 21], [9, 13]], [[3, 10], [10, 10]]]);
  set('Ø', 22, [...g('O'), [[3, -2], [19, 23]]]);
  set('ø', 19, [...shift(g('o'), 0), [[4, -2], [15, 16]]]);
  set('²', 11, shift(g('2'), 0, 10, 0.55)); set('³', 11, shift(g('3'), 0, 10, 0.55)); set('¹', 11, shift(g('1'), 0, 10, 0.55));
  set('₂', 11, shift(g('2'), 0, -4, 0.55));
  set('±', 26, [[[13, 19], [13, 5]], [[4, 12], [22, 12]], [[4, 1], [22, 1]]]);
  set('×', 22, [[[5, 3], [17, 15]], [[5, 15], [17, 3]]]);
  set('÷', 26, [[[4, 9], [22, 9]], [[13, 15], [13, 16]], [[13, 2], [13, 3]]]);
  set('·', 10, [[[5, 10], [5, 9], [5.6, 9.5]]]); set('•', 10, [poly(6, 5, 9, 1.5, 1.5)]);
  set('−', 26, g('-')); set('–', 20, [[[3, 9], [17, 9]]]); set('—', 26, g('-'));
  set('…', 24, [...g('.'), ...shift(g('.'), 7), ...shift(g('.'), 14)]);
  set('≥', 26, [[[4, 18], [22, 11], [4, 4]], [[4, 0], [22, 0]]]); set('≤', 26, [[[22, 18], [4, 11], [22, 4]], [[4, 0], [22, 0]]]);
  set('Ω', 22, [[[3, 0], [8, 0], [8, 2], [5, 6], [4, 10], [4, 14], [6, 18], [9, 21], [13, 21], [16, 18], [18, 14], [18, 10], [17, 6], [14, 2], [14, 0], [19, 0]]]);
  set('Δ', 18, [[[1, 0], [9, 21], [17, 0], [1, 0]]]); set('△', 18, [[[1, 1], [9, 17], [17, 1], [1, 1]]]); set('▽', 18, [[[1, 17], [9, 1], [17, 17], [1, 17]]]);
  set('√', 22, [[[2, 10], [5, 11], [9, 0], [14, 23], [21, 23]]]); set('θ', 19, [poly(16, 9.5, 10.5, 6, 10.5), [[3.5, 10.5], [15.5, 10.5]]]);
  set('µ', 20, [...shift(g('u'), 1), [[5, 4], [5, -7]]]);
  set('→', 24, [[[3, 9], [21, 9]], [[15, 14], [21, 9], [15, 4]]]); set('←', 24, [[[3, 9], [21, 9]], [[9, 14], [3, 9], [9, 4]]]);
  set('↑', 16, [[[8, 0], [8, 19]], [[3, 13], [8, 19], [13, 13]]]); set('↓', 16, [[[8, 0], [8, 19]], [[3, 6], [8, 0], [13, 6]]]);
  set('“', 14, g('"')); set('”', 14, g('"')); set('‘', 10, g("'")); set('’', 10, g("'")); set('\u00a0', ROMW[' '], []);
  set('«', 18, [[[9, 14], [3, 8], [9, 2]], [[15, 14], [9, 8], [15, 2]]]); set('»', 18, [[[3, 14], [9, 8], [3, 2]], [[9, 14], [15, 8], [9, 2]]]);
  V.romansGlyph = (ch) => G.get(ch) || null;
  V.romansWidth = (s, h) => { let u = 0; for (const ch of s) { const q = G.get(ch); u += q ? q.w : ROMW[ch] || 19; } return (u / 21) * h; };

  // ---------- fonte TrueType a partir dos traços ----------
  // cada segmento vira um retângulo com pontas arredondadas (contornos sobrepostos, mesmo sentido)
  const K = 700 / 21, HALF = 33; // maiúscula = 0,7 em; meia espessura do traço
  const outline = (st) => {
    const C = [];
    const disc = (x, y) => { const c = []; for (let i = 0; i < 8; i++) { const a = -(i + 0.5) * Math.PI / 4; c.push([Math.round(x + HALF * 1.04 * Math.cos(a)), Math.round(y + HALF * 1.04 * Math.sin(a))]); } C.push(c); };
    for (const q of st) {
      const p = q.map(([x, y]) => [x * K, y * K]);
      p.forEach(([x, y]) => disc(x, y));
      for (let i = 1; i < p.length; i++) {
        const [x0, y0] = p[i - 1], [x1, y1] = p[i], L = Math.hypot(x1 - x0, y1 - y0);
        if (L < 1) continue;
        const nx = (-(y1 - y0) / L) * HALF, ny = ((x1 - x0) / L) * HALF;
        C.push([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]].map((v) => v.map(Math.round)));
      }
    }
    return C;
  };
  const buildTtf = () => {
    const chars = [...G.keys()].filter((c) => c.length === 1).sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0));
    const glyphs = [{ w: 19, st: [[[3, 0], [3, 21], [16, 21], [16, 0], [3, 0]]] }, ...chars.map((c) => G.get(c))];
    const W = () => { const a = []; return { a, u8: (v) => a.push(v & 255), u16: (v) => a.push((v >> 8) & 255, v & 255), u32: (v) => a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), tag: (s) => { for (const ch of s) a.push(ch.charCodeAt(0)); } }; };
    const glyf = W(), loca = W(), hmtx = W();
    let maxP = 0, maxC = 0, bb = [0, 0, 0, 0];
    for (const gl of glyphs) {
      loca.u32(glyf.a.length);
      const C = outline(gl.st), P = C.flat();
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      const x0 = P.length ? Math.min(...xs) : 0, y0 = P.length ? Math.min(...ys) : 0, x1 = P.length ? Math.max(...xs) : 0, y1 = P.length ? Math.max(...ys) : 0;
      hmtx.u16(Math.round(gl.w * K)); hmtx.u16(x0);
      if (!P.length) continue;
      bb = [Math.min(bb[0], x0), Math.min(bb[1], y0), Math.max(bb[2], x1), Math.max(bb[3], y1)];
      maxP = Math.max(maxP, P.length); maxC = Math.max(maxC, C.length);
      glyf.u16(C.length); [x0, y0, x1, y1].forEach(glyf.u16);
      let n = -1; for (const c of C) { n += c.length; glyf.u16(n); }
      glyf.u16(0);
      P.forEach((_, i) => glyf.u8(i ? 1 : 0x41)); // 0x40 = contornos sobrepostos
      let q = 0; for (const x of xs) { glyf.u16(x - q); q = x; }
      q = 0; for (const y of ys) { glyf.u16(y - q); q = y; }
      while (glyf.a.length % 4) glyf.u8(0);
    }
    loca.u32(glyf.a.length);
    const head = W(); head.u32(0x10000); head.u32(0x10000); head.u32(0); head.u32(0x5f0f3cf5); head.u16(3); head.u16(1000); for (let i = 0; i < 4; i++) head.u32(0); bb.forEach(head.u16); head.u16(0); head.u16(6); head.u16(2); head.u16(1); head.u16(0);
    const hhea = W(); hhea.u32(0x10000); [950, -260, 0, 1010, 0, 0, bb[2], 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length].forEach(hhea.u16);
    const maxp = W(); maxp.u32(0x10000); [glyphs.length, maxP, maxC, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].forEach(maxp.u16);
    const os2 = W(); [3, 600, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0].forEach(os2.u16); for (let i = 0; i < 10; i++) os2.u8(0); for (let i = 0; i < 4; i++) os2.u32(0); os2.tag('VLTX');
    [0x40, 32, 0xfffd, 950, -260, 0, 950, 260].forEach(os2.u16); os2.u32(1); os2.u32(0); [467, 700, 0, 32, 0].forEach(os2.u16);
    // cmap formato 4: um segmento por caractere
    const segs = chars.map((c, i) => [c.charCodeAt(0), i + 1]), n = segs.length + 1, lg = Math.floor(Math.log2(n)), sr = 2 * 2 ** lg;
    const cmap = W(); [0, 1, 3, 1].forEach(cmap.u16); cmap.u32(12); [4, 16 + 8 * n, 0, n * 2, sr, lg, n * 2 - sr].forEach(cmap.u16);
    segs.forEach((s) => cmap.u16(s[0])); cmap.u16(0xffff); cmap.u16(0); segs.forEach((s) => cmap.u16(s[0])); cmap.u16(0xffff);
    segs.forEach((s) => cmap.u16(s[1] - s[0])); cmap.u16(1); for (let i = 0; i < n; i++) cmap.u16(0);
    const name = W(), recs = [[1, 'Voltix Romans'], [2, 'Regular'], [4, 'Voltix Romans'], [6, 'VoltixRomans']];
    [0, recs.length, 6 + 12 * recs.length].forEach(name.u16); let off = 0;
    for (const [id, s] of recs) { [3, 1, 0x409, id, s.length * 2, off].forEach(name.u16); off += s.length * 2; }
    for (const [, s] of recs) for (const ch of s) name.u16(ch.charCodeAt(0));
    const post = W(); post.u32(0x30000); post.u32(0); post.u16(-100); post.u16(50); for (let i = 0; i < 5; i++) post.u32(0);
    const T = { 'OS/2': os2, cmap, glyf, head, hhea, hmtx, loca, maxp, name, post }, tags = Object.keys(T).sort();
    const sum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s = (s + ((a[i] << 24) | ((a[i + 1] || 0) << 16) | ((a[i + 2] || 0) << 8) | (a[i + 3] || 0))) >>> 0; return s; };
    const H = W(), nt = tags.length, l2 = Math.floor(Math.log2(nt)); H.u32(0x10000); [nt, 16 * 2 ** l2, l2, nt * 16 - 16 * 2 ** l2].forEach(H.u16);
    let pos = 12 + 16 * nt; const body = [];
    for (const t of tags) { const a = T[t].a; H.tag(t); H.u32(sum(a)); H.u32(pos); H.u32(a.length); for (const b of a) body.push(b); let p = a.length; while (p % 4) { body.push(0); p++; } pos += p; }
    return new Uint8Array([...H.a, ...body]);
  };
  V.CADFONT = '"Voltix Romans", "Segoe UI", system-ui, sans-serif';
  V.romansReady = (async () => {
    try {
      const ff = new FontFace('Voltix Romans', buildTtf(), { weight: '100 900' }); // o negrito usa o mesmo traço, como no AutoCAD
      await ff.load(); document.fonts.add(ff);
      return true;
    } catch (err) { console.warn('Fonte de traço indisponível:', err); return false; }
  })();
})();
