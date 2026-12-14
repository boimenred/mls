// Season calendars, fixtures, standings and every competition MLS clubs enter.
// 2027 is the 14-game Sprint Season (intra-conference, 8-team single-elimination
// playoffs). From 2027-28 the league plays summer-to-spring; MLS has not
// published that format, so it is modelled on the 2026 structure and marked
// "projected" in the UI.
const Season = (function () {
  const COMP = {
    mls: 'MLS Regular Season', mlspo: 'MLS Cup Playoffs', usoc: 'U.S. Open Cup', canc: 'Canadian Championship',
    lc: 'Leagues Cup', ccc: 'Concacaf Champions Cup', camp: 'Campeones Cup'
  };
  const name = id => typeof id === 'string' ? G.L.ext[id].name : G.L.teams[id].name;
  const abbr = id => typeof id === 'string' ? G.L.ext[id].abbr : G.L.teams[id].abbr;
  const isMLS = id => typeof id === 'number';

  function mk(o) { const L = G.L; const m = Object.assign({ id: L.nextMid++, played: false }, o); L.matches[m.id] = m; return m; }
  function ev(S, o) { S.events.push(Object.assign({ done: false, mids: [] }, o)); }
  function sortEv(S) {
    const pri = { milestone: 0, ko: 1, lcphase: 1, mls: 2, end: 9 };
    S.events.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (pri[a.kind] || 5) - (pri[b.kind] || 5));
  }
  const dowAfter = (d, w) => U.nextDow(d, w);

  // ---------- program ----------
  function startProgram(L) {
    const S = { id: '2026', label: '2026 Season', type: 'prologue', year: 2026, events: [], comps: {}, phase: 'po', dates: {} };
    L.cur = S; L.seasons.push({ id: S.id, label: S.label });
    const po = S.comps.mlspo = { key: 'mlspo', name: 'MLS Cup 2026', pair: 'none', rounds: [{ key: 'CUP', name: 'MLS Cup', kind: 'single', ko: 'et', ties: [] }], pts: {} };
    const van = L.teams.find(t => t.abbr === 'VAN').tid, ne = L.teams.find(t => t.abbr === 'NE').tid;
    po.rounds[0].ties.push({ a: van, b: ne, host: van, mids: [], conf: 'F' });
    po.seed = {}; po.seed[van] = 1; po.seed[ne] = 3;
    ev(S, { date: '2026-12-18', kind: 'ko', comp: 'mlspo', round: 0, leg: 0, label: 'MLS Cup 2026' });
    ev(S, { date: '2026-12-19', kind: 'end', label: 'Season wrap-up' });
    // what 2026 left behind for qualification
    L.prevTable = { E: LEAGUE_DATA.table2026.E.map(r => L.teams.find(t => t.abbr === r[0]).tid), W: LEAGUE_DATA.table2026.W.map(r => L.teams.find(t => t.abbr === r[0]).tid), pts: {} };
    L.teams.forEach(t => L.prevTable.pts[t.tid] = t.rec2026.pts);
    L.qual = { ccc2027: true };
  }

  function seasonAfter(id) {
    if (id === '2026') return { id: '2027', type: 'sprint', start: 2027 };
    const y = id === '2027' ? 2027 : +id.slice(0, 4) + 1;
    return { id: y + '-' + String(y + 1).slice(2), type: 'full', start: y };
  }

  function create(L, spec) {
    const S = { id: spec.id, type: spec.type, start: spec.start, events: [], comps: {}, phase: 'pre', dates: {} };
    S.year = spec.type === 'sprint' ? spec.start : spec.start + 1;
    S.label = spec.type === 'sprint' ? '2027 Sprint Season' : `${spec.id} Season`;
    L.cur = S; L.seasons.push({ id: S.id, label: S.label });
    if (spec.type === 'sprint') buildSprint(L, S); else buildFull(L, S);
    sortEv(S);
    return S;
  }

  function milestone(S, date, what, label) { ev(S, { date, kind: 'milestone', what, label }); S.dates[what] = date; }

  function buildSprint(L, S) {
    milestone(S, '2027-01-08', 'draft', 'MLS SuperDraft 2027');
    milestone(S, '2027-01-26', 'winOpen', 'Primary Transfer Window opens');
    milestone(S, '2027-02-19', 'compliance', 'Roster Compliance Date');
    milestone(S, '2027-03-26', 'winClose', 'Primary Transfer Window closes');
    milestone(S, '2027-04-02', 'freeze', 'Roster Freeze');
    const dates = [];
    for (let d = '2027-02-20'; d <= '2027-04-24'; d = U.addDays(d, 7)) dates.push(d);
    ['2027-03-03','2027-03-17','2027-03-31','2027-04-14','2027-04-21'].forEach(d => dates.push(d));
    dates.sort();
    const rounds = [];
    for (const conf of ['E','W']) roundRobin(L.teams.filter(t => t.conf === conf).map(t => t.tid)).forEach((r, i) => (rounds[i] = rounds[i] || []).push(...r));
    rounds.forEach((r, i) => mlsRound(S, dates[i], r, i + 1));
    S.dates.regEnd = dates[dates.length - 1];
    milestone(S, U.addDays(S.dates.regEnd, 2), 'poStart', 'Playoff field set');
    S.poFormat = 'sprint8';
    S.poDates = { R1: '2027-05-01', CSF: '2027-05-08', CF: '2027-05-15', CUP: '2027-05-22' };
    schedulePlayoffs(S);
    buildCCC2027(L, S);
    ev(S, { date: '2027-06-06', kind: 'end', label: 'Season wrap-up' });
  }

  function buildFull(L, S) {
    const y = S.start, y1 = y + 1;
    const D = (m, d, yy) => `${yy || y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    milestone(S, D(6, 15), 'winOpen', 'Summer Transfer Window opens');
    milestone(S, D(6, 18), 'draft', `MLS SuperDraft ${y1}`);
    milestone(S, D(7, 9), 'compliance', 'Roster Compliance Date');
    milestone(S, D(9, 1), 'winClose', 'Summer Transfer Window closes');
    milestone(S, D(1, 15, y1), 'winOpen2', 'Winter Transfer Window opens');
    milestone(S, D(2, 28, y1), 'winClose2', 'Winter Transfer Window closes');
    milestone(S, D(4, 1, y1), 'freeze', 'Roster Freeze');
    // MLS: Saturdays outside the Leagues Cup break and the winter break, plus midweeks
    const sats = [];
    for (let d = dowAfter(D(7, 17), 6); d <= D(12, 12); d = U.addDays(d, 7)) if (!(d >= D(8, 2) && d <= D(9, 7))) sats.push(d);
    for (let d = dowAfter(D(2, 4, y1), 6); d <= D(4, 24, y1); d = U.addDays(d, 7)) sats.push(d);
    const mids = [D(10, 20), D(11, 17), D(2, 16, y1), D(3, 9, y1), D(3, 30, y1), D(4, 13, y1), D(4, 20, y1)].map(d => dowAfter(d, 3));
    let dates = sats.concat(mids).sort();
    // calendars shift a day each year; top up with extra midweeks if needed
    for (let d = dowAfter(D(9, 15), 3); dates.length < 36; d = U.addDays(d, 14)) if (!dates.includes(d) && !(d > D(12, 12) && d < D(2, 4, y1))) dates.push(d);
    dates = dates.sort().slice(0, 36);
    const E = L.teams.filter(t => t.conf === 'E').map(t => t.tid), W = L.teams.filter(t => t.conf === 'W').map(t => t.tid);
    const confRounds = [];
    const rrE = roundRobin(E), rrW = roundRobin(W);
    const both = (a, b) => a.map((r, i) => r.concat(b[i]));
    const first = both(rrE, rrW), second = first.map(r => r.map(m => [m[1], m[0]]));
    confRounds.push(...first, ...second);
    const e = U.shuffle(E.slice()), w = U.shuffle(W.slice());
    const inter = [];
    for (let k = 0; k < 6; k++) inter.push(e.map((t, i) => k % 2 ? [w[(i + k) % 15], t] : [t, w[(i + k) % 15]]));
    const order = [];
    let ci = 0, ii = 0;
    for (let i = 0; i < 36; i++) order.push((i % 6 === 4 && ii < 6) ? inter[ii++] : confRounds[ci++] || inter[ii++]);
    order.forEach((r, i) => mlsRound(S, dates[i], r, i + 1));
    S.dates.regEnd = dates[dates.length - 1];
    milestone(S, U.addDays(S.dates.regEnd, 2), 'poStart', 'Playoff field set');
    S.poFormat = 'wc9';
    S.poDates = { WC: dowAfter(D(4, 27, y1), 3), R1: [dowAfter(D(4, 30, y1), 6), dowAfter(D(5, 6, y1), 5), dowAfter(D(5, 10, y1), 2)],
                  CSF: dowAfter(D(5, 14, y1), 6), CF: dowAfter(D(5, 21, y1), 6), CUP: dowAfter(D(5, 28, y1), 6) };
    schedulePlayoffs(S);
    buildLeaguesCup(L, S, y);
    buildUSOC(L, S, y);
    buildCanChamp(L, S, y);
    buildCampeones(L, S, y);
    buildCCC(L, S, y1);
    ev(S, { date: D(6, 8, y1), kind: 'end', label: 'Season wrap-up' });
  }

  // Circle method. Odd team counts get a bye each round.
  function roundRobin(ids) {
    const t = ids.slice(); if (t.length % 2) t.push(null);
    U.shuffle(t);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const ms = [];
      for (let i = 0; i < n / 2; i++) {
        const a = t[i], b = t[n - 1 - i];
        if (a != null && b != null) ms.push(r % 2 ? [b, a] : (i === 0 && r % 2 === 0 ? [a, b] : [a, b]));
      }
      rounds.push(ms);
      t.splice(1, 0, t.pop());
    }
    // balance home/away: flip every other appearance of the fixed team
    return rounds.map((ms, r) => ms.map((m, i) => (i === 0 && r % 2) ? [m[1], m[0]] : m));
  }

  function mlsRound(S, date, pairs, n) {
    const mids = pairs.map(([h, a]) => mk({ comp: 'mls', sid: S.id, date, home: h, away: a, round: n }).id);
    ev(S, { date, kind: 'mls', comp: 'mls', mids, label: `MLS Matchday ${n}` });
  }

  // ---------- standings ----------
  function table(S, conf) {
    S = S || G.L.cur;
    const rows = {};
    const teams = G.L.teams.filter(t => !conf || t.conf === conf);
    teams.forEach(t => rows[t.tid] = { tid: t.tid, gp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, disc: 0, hgf: 0, hga: 0, agf: 0, aga: 0, form: [] });
    const ms = S.events.filter(e => e.kind === 'mls').flatMap(e => e.mids).map(id => G.L.matches[id]).filter(m => m && m.played);
    for (const m of ms) {
      for (const [tid, gf, ga, home] of [[m.home, m.hg, m.ag, true], [m.away, m.ag, m.hg, false]]) {
        const r = rows[tid]; if (!r) continue;
        r.gp++; r.gf += gf; r.ga += ga;
        if (home) { r.hgf += gf; r.hga += ga; } else { r.agf += gf; r.aga += ga; }
        const res = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        if (res === 'W') { r.w++; r.pts += 3; } else if (res === 'D') { r.d++; r.pts++; } else r.l++;
        r.form.push(res);
        for (const e of m.ev || []) if (e.side === (home ? 0 : 1)) r.disc += e.type === 'yc' ? 1 : e.type === 'rc' ? 3 : 0;
      }
    }
    const out = Object.values(rows);
    out.forEach(r => { r.gd = r.gf - r.ga; r.form = r.form.slice(-5); });
    // MLS tiebreakers: points, wins, GD, GF, fewer disciplinary points, away GD, away GF, home GD, home GF
    out.sort((a, b) => b.pts - a.pts || b.w - a.w || b.gd - a.gd || b.gf - a.gf || a.disc - b.disc ||
      (b.agf - b.aga) - (a.agf - a.aga) || b.agf - a.agf || (b.hgf - b.hga) - (a.hgf - a.hga) || b.hgf - a.hgf || a.tid - b.tid);
    return out;
  }

  // ---------- generic knockout ----------
  function decide(tie) {
    const ms = tie.mids.map(id => G.L.matches[id]).filter(m => m.played);
    if (tie.kind === 'bo3') {
      let wa = 0, wb = 0;
      for (const m of ms) { const aHome = m.home === tie.a; const w = winnerOf(m); if (w === tie.a) wa++; else wb++; }
      tie.wa = wa; tie.wb = wb;
      if (wa === 2 || wb === 2) { tie.winner = wa === 2 ? tie.a : tie.b; tie.loser = wa === 2 ? tie.b : tie.a; }
      return;
    }
    if (tie.kind === 'two') {
      if (ms.length < 2) return;
      let ga = 0, gb = 0;
      ms.forEach(m => { if (m.home === tie.a) { ga += m.hg; gb += m.ag; } else { ga += m.ag; gb += m.hg; } });
      tie.ga = ga; tie.gb = gb;
      const last = ms[1];
      let w;
      if (ga !== gb) w = ga > gb ? tie.a : tie.b;
      else w = last.pens[0] > last.pens[1] ? last.home : last.away;
      tie.winner = w; tie.loser = w === tie.a ? tie.b : tie.a;
      return;
    }
    if (ms.length) { const w = winnerOf(ms[0]); tie.winner = w; tie.loser = w === tie.a ? tie.b : tie.a; }
  }
  function winnerOf(m) {
    if (m.hg !== m.ag) return m.hg > m.ag ? m.home : m.away;
    if (m.pens) return m.pens[0] > m.pens[1] ? m.home : m.away;
    return null;
  }

  // Returns the matches to play for a knockout event, building the round first if needed.
  function koFixtures(S, e) {
    const c = S.comps[e.comp]; const r = c.rounds[e.round];
    if (!r.ties.length) PAIR[c.pair](S, c, e.round);
    const out = [];
    r.ties.forEach((tie, ti) => {
      tie.kind = tie.kind || r.kind;
      if (tie.winner != null) return;
      let home, away, agg = null, ko = r.ko;
      if (r.kind === 'single') { home = tie.host != null ? tie.host : tie.a; away = home === tie.a ? tie.b : tie.a; }
      else if (r.kind === 'two') {
        if (e.leg === 0) { home = tie.a; away = tie.b; ko = null; }
        else { home = tie.b; away = tie.a; const m0 = G.L.matches[tie.mids[0]]; agg = [m0.ag, m0.hg]; }
      } else if (r.kind === 'bo3') { home = e.leg === 1 ? tie.b : tie.a; away = home === tie.a ? tie.b : tie.a; ko = 'pk'; }
      const m = mk({ comp: e.comp, sid: S.id, date: e.date, home, away, ko, agg, neutral: !!tie.neutral, stage: r.name + (r.kind === 'two' ? ` · Leg ${e.leg + 1}` : r.kind === 'bo3' ? ` · Game ${e.leg + 1}` : ''), tieRef: [e.comp, e.round, ti] });
      tie.mids.push(m.id); out.push(m);
    });
    return out;
  }
  function afterKO(S, m) {
    const [ck, ri, ti] = m.tieRef; const c = S.comps[ck]; const tie = c.rounds[ri].ties[ti];
    decide(tie);
    if (ck === 'lc' && c.rounds[ri].key === 'F') { /* placement handled at end */ }
  }

  // ---------- MLS playoffs ----------
  function schedulePlayoffs(S) {
    const d = S.poDates;
    const c = S.comps.mlspo = { key: 'mlspo', name: `MLS Cup Playoffs ${S.year}`, pair: 'mlspo', rounds: [], seed: {}, pts: {}, confOf: {} };
    if (S.poFormat === 'wc9') {
      c.rounds.push({ key: 'WC', name: 'Wild Card', kind: 'single', ko: 'pk', ties: [] });
      ev(S, { date: d.WC, kind: 'ko', comp: 'mlspo', round: 0, leg: 0, label: 'Playoffs: Wild Card' });
      c.rounds.push({ key: 'R1', name: 'Round One', kind: 'bo3', ko: 'pk', ties: [] });
      d.R1.forEach((dt, g) => ev(S, { date: dt, kind: 'ko', comp: 'mlspo', round: 1, leg: g, label: `Playoffs: Round One, Game ${g + 1}` }));
    } else {
      c.rounds.push({ key: 'R1', name: 'Round One', kind: 'single', ko: 'et', ties: [] });
      ev(S, { date: d.R1, kind: 'ko', comp: 'mlspo', round: 0, leg: 0, label: 'Playoffs: Round One' });
    }
    const base = c.rounds.length;
    [['CSF', 'Conference Semifinals', d.CSF], ['CF', 'Conference Finals', d.CF], ['CUP', `MLS Cup ${S.year}`, d.CUP]].forEach(([k, n, dt], i) => {
      c.rounds.push({ key: k, name: n, kind: 'single', ko: 'et', ties: [] });
      ev(S, { date: dt, kind: 'ko', comp: 'mlspo', round: base + i, leg: 0, label: k === 'CUP' ? n : 'Playoffs: ' + n });
    });
  }
  function seedPlayoffs(S) {
    const c = S.comps.mlspo; const n = S.poFormat === 'wc9' ? 9 : 8;
    c.field = {};
    for (const conf of ['E','W']) {
      const t = table(S, conf);
      c.field[conf] = t.slice(0, n).map(r => r.tid);
      t.forEach((r, i) => { c.seed[r.tid] = i + 1; c.pts[r.tid] = r.pts * 1000 + r.w; c.confOf[r.tid] = conf; });
    }
    const all = table(S);
    all.forEach((r, i) => c.pts[r.tid] = 100000 - i);   // overall rank decides MLS Cup host
    PAIR.mlspo(S, c, 0);                                // first round is known as soon as seeds are
  }

  const PAIR = {
    none() {},
    mlspo(S, c, ri) {
      const r = c.rounds[ri]; const better = (a, b) => (c.pts[a] > c.pts[b] ? a : b);
      const W = t => t.winner;
      const prevTies = ri > 0 ? c.rounds[ri - 1].ties : [];
      if (r.key === 'WC') for (const conf of ['E','W']) { const f = c.field[conf]; r.ties.push({ a: f[7], b: f[8], host: f[7], conf, mids: [] }); }
      else if (r.key === 'R1') for (const conf of ['E','W']) {
        const f = c.field[conf];
        const wc = S.poFormat === 'wc9' ? W(prevTies.find(t => t.conf === conf)) : f[7];
        [[f[0], wc], [f[3], f[4]], [f[1], f[6]], [f[2], f[5]]].forEach(([a, b]) => r.ties.push({ a, b, host: a, conf, mids: [] }));
      } else if (r.key === 'CSF' || r.key === 'CF') for (const conf of ['E','W']) {
        const ws = prevTies.filter(t => t.conf === conf).map(W);
        for (let i = 0; i < ws.length; i += 2) { const h = better(ws[i], ws[i + 1]); r.ties.push({ a: h, b: h === ws[i] ? ws[i + 1] : ws[i], host: h, conf, mids: [] }); }
      } else if (r.key === 'CUP') {
        const e = W(prevTies.find(t => t.conf === 'E')), w = W(prevTies.find(t => t.conf === 'W'));
        const h = better(e, w); r.ties.push({ a: h, b: h === e ? w : e, host: h, conf: 'F', mids: [] });
      }
    },
    draw(S, c, ri) {
      // random draw of the previous round's winners plus any teams entering now
      const r = c.rounds[ri];
      let pool = (ri > 0 ? c.rounds[ri - 1].ties.map(t => t.winner) : []).concat(r.enter || []);
      if (!r.keepOrder) U.shuffle(pool);
      // Champions Cup draws keep clubs from the same league apart where possible
      if (c.key === 'ccc') {
        const lg = id => isMLS(id) ? 'mls' : G.L.ext[id].kind;
        for (let k = 0; k < 80; k++) {
          let clash = false;
          for (let i = 0; i + 1 < pool.length; i += 2) if (lg(pool[i]) === lg(pool[i + 1])) { clash = true; break; }
          if (!clash) break;
          U.shuffle(pool);
        }
      }
      for (let i = 0; i + 1 < pool.length; i += 2) {
        let [a, b] = [pool[i], pool[i + 1]];
        // lower-division clubs host MLS clubs in the Open Cup when drawn together
        if (c.key === 'usoc' && isMLS(a) && !isMLS(b)) [a, b] = [b, a];
        else if (r.kind === 'single' && U.chance(0.5)) [a, b] = [b, a];
        r.ties.push({ a, b, host: a, mids: [], neutral: r.neutral });
      }
    },
    lc(S, c, ri) {
      const r = c.rounds[ri];
      if (r.key === 'QF') {
        const [m, x] = lcTables(c);
        [[0, 3], [1, 2], [2, 1], [3, 0]].forEach(([i, j]) => r.ties.push({ a: m[i].id, b: x[j].id, host: m[i].id, mids: [] }));
      } else if (r.key === 'SF') {
        const q = c.rounds[ri - 1].ties.map(t => t.winner);
        [[0, 3], [1, 2]].forEach(([i, j]) => r.ties.push({ a: q[i], b: q[j], host: isMLS(q[i]) ? q[i] : q[j], mids: [] }));
      } else if (r.key === 'F') {
        const s = c.rounds[ri - 1].ties;
        r.ties.push({ a: s[0].winner, b: s[1].winner, host: isMLS(s[0].winner) ? s[0].winner : s[1].winner, mids: [], label: 'Final' });
        r.ties.push({ a: s[0].loser, b: s[1].loser, host: isMLS(s[0].loser) ? s[0].loser : s[1].loser, mids: [], label: 'Third place' });
      }
    }
  };

  // ---------- Leagues Cup ----------
  function buildLeaguesCup(L, S, y) {
    const prev = L.prevTable;
    const mls = prev.E.slice(0, 9).concat(prev.W.slice(0, 9));
    const mx = Object.keys(L.ext).filter(k => L.ext[k].kind === 'ligamx');
    U.shuffle(mls); U.shuffle(mx);
    const c = S.comps.lc = { key: 'lc', name: `Leagues Cup ${y}`, pair: 'lc', mls, mx, rounds: [], projected: true };
    const pd = [`${y}-08-04`, `${y}-08-08`, `${y}-08-12`];
    pd.forEach((d, k) => {
      const mids = mls.map((t, i) => { const o = mx[(i + 6 * k) % 18]; const hm = (i + k) % 2 === 0; return mk({ comp: 'lc', sid: S.id, date: d, home: hm ? t : o, away: hm ? o : t, ko: 'pk', stage: `League Phase · Matchday ${k + 1}`, lcPhase: true }).id; });
      ev(S, { date: d, kind: 'lcphase', comp: 'lc', mids, label: `Leagues Cup: League Phase ${k + 1}` });
    });
    [['QF','Quarterfinals', `${y}-08-21`], ['SF','Semifinals', `${y}-08-28`], ['F','Final & Third Place', `${y}-09-04`]].forEach(([k, n, d], i) => {
      c.rounds.push({ key: k, name: n, kind: 'single', ko: 'pk', ties: [] });
      ev(S, { date: d, kind: 'ko', comp: 'lc', round: i, leg: 0, label: 'Leagues Cup: ' + n });
    });
  }
  function lcTables(c) {
    const rows = {};
    c.mls.concat(c.mx).forEach(id => rows[id] = { id, gp: 0, pts: 0, gf: 0, ga: 0, w: 0, pkw: 0, pkl: 0, l: 0 });
    for (const m of Object.values(G.L.matches)) {
      if (m.comp !== 'lc' || !m.lcPhase || !m.played || m.sid !== G.L.cur.id) continue;
      for (const [id, gf, ga, pw] of [[m.home, m.hg, m.ag, m.pens && m.pens[0] > m.pens[1]], [m.away, m.ag, m.hg, m.pens && m.pens[1] > m.pens[0]]]) {
        const r = rows[id]; r.gp++; r.gf += gf; r.ga += ga;
        if (gf > ga) { r.w++; r.pts += 3; } else if (gf < ga) r.l++; else if (pw) { r.pkw++; r.pts += 2; } else { r.pkl++; r.pts += 1; }
      }
    }
    const sort = a => a.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
    return [sort(c.mls.map(id => rows[id])), sort(c.mx.map(id => rows[id]))];
  }

  // ---------- U.S. Open Cup ----------
  function buildUSOC(L, S, y) {
    const ccc = new Set(((L.cccNext && L.cccNext.all) || []).filter(isMLS));
    const order = L.prevTable.E.concat(L.prevTable.W).sort((a, b) => L.prevTable.pts[b] - L.prevTable.pts[a]);
    const mls = order.filter(t => !L.teams[t].canadian && !ccc.has(t)).slice(0, 16);
    const usl = Object.keys(L.ext).filter(k => L.ext[k].kind === 'usl').sort((a, b) => L.ext[b].str - L.ext[a].str).slice(0, 16);
    U.shuffle(mls); U.shuffle(usl);
    const enter = []; mls.forEach((t, i) => enter.push(usl[i], t));
    const c = S.comps.usoc = { key: 'usoc', name: `U.S. Open Cup ${y}-${String(y + 1).slice(2)}`, pair: 'draw', rounds: [], projected: true };
    const R = [['R32','Round of 32', `${y}-09-14`], ['R16','Round of 16', `${y}-09-28`], ['QF','Quarterfinals', `${y}-10-26`], ['SF','Semifinals', `${y + 1}-02-22`], ['F','Final', `${y + 1}-03-22`]];
    R.forEach(([k, n, d], i) => {
      c.rounds.push({ key: k, name: n, kind: 'single', ko: 'et', ties: [], enter: i === 0 ? enter : undefined, keepOrder: i === 0 });
      ev(S, { date: dowAfter(d, 2), kind: 'ko', comp: 'usoc', round: i, leg: 0, label: 'U.S. Open Cup: ' + n });
    });
  }

  // ---------- Canadian Championship ----------
  function buildCanChamp(L, S, y) {
    const mls = L.teams.filter(t => t.canadian).map(t => t.tid);
    const cpl = Object.keys(L.ext).filter(k => L.ext[k].kind === 'cpl').sort((a, b) => L.ext[b].str - L.ext[a].str).slice(0, 5);
    U.shuffle(cpl);
    const enter = [mls[0], cpl[0], mls[1], cpl[1], mls[2], cpl[2], cpl[3], cpl[4]];
    const c = S.comps.canc = { key: 'canc', name: `Canadian Championship ${y}-${String(y + 1).slice(2)}`, pair: 'draw', rounds: [], projected: true };
    c.rounds.push({ key: 'QF', name: 'Quarterfinals', kind: 'two', ko: 'et', ties: [], enter, keepOrder: true });
    ev(S, { date: dowAfter(`${y}-09-21`, 2), kind: 'ko', comp: 'canc', round: 0, leg: 0, label: 'Canadian Championship: QF, Leg 1' });
    ev(S, { date: dowAfter(`${y}-10-05`, 2), kind: 'ko', comp: 'canc', round: 0, leg: 1, label: 'Canadian Championship: QF, Leg 2' });
    c.rounds.push({ key: 'SF', name: 'Semifinals', kind: 'two', ko: 'et', ties: [] });
    ev(S, { date: dowAfter(`${y}-11-02`, 2), kind: 'ko', comp: 'canc', round: 1, leg: 0, label: 'Canadian Championship: SF, Leg 1' });
    ev(S, { date: dowAfter(`${y}-11-09`, 2), kind: 'ko', comp: 'canc', round: 1, leg: 1, label: 'Canadian Championship: SF, Leg 2' });
    c.rounds.push({ key: 'F', name: 'Final', kind: 'single', ko: 'et', ties: [] });
    ev(S, { date: dowAfter(`${y + 1}-03-15`, 2), kind: 'ko', comp: 'canc', round: 2, leg: 0, label: 'Canadian Championship: Final' });
  }

  // ---------- Campeones Cup ----------
  function buildCampeones(L, S, y) {
    const champ = L.lastChampion;
    if (champ == null) return;
    const mx = U.weighted(Object.keys(L.ext).filter(k => L.ext[k].kind === 'ligamx'), k => Math.pow(L.ext[k].str - 60, 2));
    const c = S.comps.camp = { key: 'camp', name: `Campeones Cup ${y}`, pair: 'none', rounds: [{ key: 'F', name: 'Final', kind: 'single', ko: 'pk', ties: [{ a: champ, b: mx, host: champ, mids: [] }] }], projected: true };
    ev(S, { date: dowAfter(`${y}-09-29`, 3), kind: 'ko', comp: 'camp', round: 0, leg: 0, label: c.name });
  }

  // ---------- Concacaf Champions Cup ----------
  function cccSchedule(S, c, y) {
    const R = [['R1','Round One', [`${y}-02-09`, `${y}-02-16`]], ['R16','Round of 16', [`${y}-03-02`, `${y}-03-09`]], ['QF','Quarterfinals', [`${y}-04-06`, `${y}-04-13`]], ['SF','Semifinals', [`${y}-04-27`, `${y}-05-04`]]];
    R.forEach(([k, n, ds], i) => {
      c.rounds.push({ key: k, name: n, kind: 'two', ko: 'et', ties: [], enter: i === 1 ? c.byes : i === 0 ? c.r1 : undefined, keepOrder: false });
      ds.forEach((d, leg) => ev(S, { date: dowAfter(d, 2), kind: 'ko', comp: 'ccc', round: i, leg, label: `Champions Cup: ${n}, Leg ${leg + 1}` }));
    });
    c.rounds.push({ key: 'F', name: 'Final', kind: 'single', ko: 'et', ties: [] });
    ev(S, { date: dowAfter(`${y}-05-31`, 0), kind: 'ko', comp: 'ccc', round: 4, leg: 0, label: 'Champions Cup: Final' });
  }
  // The 2027 field as published (draw on Dec 21, 2026). The MLS Cup 2026 winner
  // takes the MLS bye; its other berth passes down the Supporters' Shield table.
  function buildCCC2027(L, S) {
    const T = a => L.teams.find(t => t.abbr === a).tid;
    const champ = L.lastChampion;
    const mls = ['NSH','VAN','NE','MIA','STL'].map(T).filter(t => t !== champ);
    if (mls.length < 5) mls.push(T('DAL'));
    const r1 = mls.concat(['XFOR','XOTT','XCAV','XTIG','XPUM','XGDL','XAME','XPAC','XMTY','XLEO','XPMU','XCTG','XALA','XMOT','XOLI','XSAP','XMAR']);
    const byes = [champ, 'XMPL', 'XHER', 'XTOL', 'XCAZ'];
    const c = S.comps.ccc = { key: 'ccc', name: 'Concacaf Champions Cup 2027', pair: 'draw', rounds: [], r1, byes };
    cccSchedule(S, c, 2027);
  }
  function buildCCC(L, S, y) {
    const q = L.cccNext; if (!q) return;
    const c = S.comps.ccc = { key: 'ccc', name: `Concacaf Champions Cup ${y}`, pair: 'draw', rounds: [], r1: q.r1, byes: q.byes };
    cccSchedule(S, c, y);
  }
  // Works out next season's Champions Cup field from this season's results.
  function cccQualify(L, S) {
    const used = new Set();
    const take = id => { if (id == null || used.has(id)) return false; used.add(id); return true; };
    const byes = [], r1 = [];
    const po = S.comps.mlspo; const champ = po.champion;
    const all = table(S).map(r => r.tid);
    const lc = S.comps.lc, usoc = S.comps.usoc, canc = S.comps.canc;
    const lcF = lc && lc.rounds[2] && lc.rounds[2].ties;
    const lcPlaces = lcF && lcF.length === 2 && lcF[0].winner != null ? [lcF[0].winner, lcF[0].loser, lcF[1].winner] : [];
    if (lcPlaces[0] != null && take(lcPlaces[0])) byes.push(lcPlaces[0]);
    if (take(champ)) byes.push(champ);
    const shield = all[0];
    const confW = ['E','W'].map(cf => table(S, cf)[0].tid);
    const mlsBerths = [shield, ...confW];
    for (const id of mlsBerths) if (take(id)) r1.push(id);
    let i = 0; let extra = 0;
    while (extra < 2 && i < all.length) { if (take(all[i])) { r1.push(all[i]); extra++; } i++; }
    const usocW = usoc && usoc.champion;
    if (usocW != null) { if (take(usocW)) r1.push(usocW); else while (i < all.length) { if (take(all[i++])) { r1.push(all[i - 1]); break; } } }
    const cancW = canc && canc.champion;
    if (cancW != null && take(cancW)) r1.push(cancW);
    for (const x of lcPlaces.slice(1)) if (x != null && take(x)) r1.push(x);
    const mx = Object.keys(L.ext).filter(k => L.ext[k].kind === 'ligamx').sort((a, b) => L.ext[b].str + U.ri(-4, 4) - L.ext[a].str);
    for (const x of mx) { if (byes.length >= 3) break; if (take(x)) byes.push(x); }
    const cc = Object.keys(L.ext).filter(k => L.ext[k].kind === 'concacaf').sort((a, b) => L.ext[b].str + U.ri(-3, 3) - L.ext[a].str);
    for (const x of cc) { if (byes.length >= 5) break; if (take(x)) byes.push(x); }
    for (const x of mx) { if (r1.filter(id => typeof id === 'string' && L.ext[id].kind === 'ligamx').length >= 6) break; if (take(x)) r1.push(x); }
    const cpl = Object.keys(L.ext).filter(k => L.ext[k].kind === 'cpl').sort((a, b) => L.ext[b].str - L.ext[a].str);
    if (!r1.some(id => typeof id === 'string' && L.ext[id].kind === 'cpl')) for (const x of cpl) if (take(x)) { r1.push(x); break; }
    for (const x of cc) { if (r1.length >= 22) break; if (take(x)) r1.push(x); }
    L.cccNext = { r1: r1.slice(0, 22), byes, all: r1.slice(0, 22).concat(byes) };
  }

  // Champion of a knockout comp once its last round is decided.
  function finishComps(S) {
    for (const k in S.comps) {
      const c = S.comps[k]; if (!c.rounds || !c.rounds.length) continue;
      const last = c.rounds[c.rounds.length - 1];
      if (last.ties.length && last.ties[0].winner != null && c.champion == null) {
        c.champion = last.ties[0].winner; c.runnerUp = last.ties[0].loser;
        if (k === 'lc' && last.ties[1]) c.third = last.ties[1].winner;
        onChampion(S, c);
      }
    }
  }
  function onChampion(S, c) {
    const L = G.L; const w = c.champion;
    const nm = name(w);
    const key = { mlspo: 'mlsCup', usoc: 'usoc', canc: 'canChamp', lc: 'leaguesCup', ccc: 'ccc', camp: 'campeones' }[c.key];
    const yr = c.key === 'mlspo' ? S.year : c.name.match(/\d{4}(-\d{2})?/)[0];
    (L.honours[key] = L.honours[key] || []).push([yr, nm]);
    if (isMLS(w)) L.teams[w].titles.push({ yr, comp: c.key === 'mlspo' ? 'MLS Cup' : COMP[c.key] });
    if (c.key === 'mlspo') L.lastChampion = w;
    League.news('title', `${nm} win ${c.key === 'mlspo' ? c.name.replace('MLS Cup Playoffs', 'MLS Cup') : c.name}${c.runnerUp != null ? ', beating ' + name(c.runnerUp) : ''}.`, isMLS(w) ? [w] : []);
  }

  return { COMP, startProgram, seasonAfter, create, table, koFixtures, afterKO, seedPlayoffs, lcTables, finishComps, cccQualify, name, abbr, isMLS, winnerOf, decide };
})();
