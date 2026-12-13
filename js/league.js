// League state: creation from the real data, player helpers, valuation,
// contracts, transactions and news.
const G = { L: null };

const League = (function () {
  const POS = ['GK','CB','LB','RB','DM','CM','AM','LW','RW','ST'];
  const POS_GROUP = { GK: 'GK', CB: 'DEF', LB: 'DEF', RB: 'DEF', DM: 'MID', CM: 'MID', AM: 'MID', LW: 'FWD', RW: 'FWD', ST: 'FWD' };

  function reindex() {
    const L = G.L, idx = {};
    for (const t of L.teams) idx[t.tid] = [];
    for (const id in L.players) { const p = L.players[id]; if (p.tid >= 0 && idx[p.tid]) idx[p.tid].push(p.id); }
    L.rosterIdx = idx;
  }

  function newPlayer(o) {
    const L = G.L;
    const p = Object.assign({
      id: L.nextPid++, num: 0, pos: 'CM', nat: 'USA', name: 'Unknown', age: 22, ovr: 55, pot: 60,
      sal: 113400, desig: '', hg: false, ga: false, loan: false, gc: false, exp: 2028, tid: -1,
      offRoster: false, inj: 0, injName: '', susp: 0, yc: 0, yrsClub: 0, yrsMLS: 1, stats: {}, log: [], generated: false
    }, o);
    if (!p.attr) genAttrs(p);
    if (p.cond == null) p.cond = 100;
    if (p.morale == null) p.morale = 65;
    if (p.opt == null) p.opt = !p.generated && !p.loan && p.exp >= 2027 && seeded(p, 'opt') < 0.3;
    if (p.injp == null) p.injp = +(0.7 + seeded(p, 7) * 0.7).toFixed(2);
    if (!p.rf) p.rf = [];
    L.players[p.id] = p;
    return p;
  }

  // ---- attributes ----
  // Six match attributes per player, built around the overall rating with a
  // stable per-player shape. The match engine uses these, not just overall.
  const OUT = ['pac','sho','pas','dri','def','phy'], GKA = ['div','han','kic','ref','spd','pos'];
  const PROF = {
    GK: [1, .98, .88, 1.03, .62, 1], CB: [.86, .55, .82, .74, 1.08, 1.05], LB: [1.02, .64, .92, .9, .98, .94], RB: [1.02, .64, .92, .9, .98, .94],
    DM: [.84, .7, .97, .88, 1.04, 1.03], CM: [.88, .8, 1.04, .97, .9, .95], AM: [.92, .92, 1.06, 1.06, .6, .82],
    LW: [1.08, .92, .94, 1.07, .5, .82], RW: [1.08, .92, .94, 1.07, .5, .82], ST: [1.0, 1.07, .86, .98, .45, .98]
  };
  function seeded(p, k) { let s = 2166136261; for (const c of p.name + k) { s ^= c.charCodeAt(0); s = Math.imul(s, 16777619); } return ((s >>> 0) % 10000) / 10000; }
  const attrKeys = p => p.pos === 'GK' ? GKA : OUT;
  function genAttrs(p) {
    const prof = PROF[p.pos] || PROF.CM, keys = attrKeys(p);
    p.attr = {};
    keys.forEach((k, i) => {
      let v = p.ovr * prof[i] + (seeded(p, k) - 0.5) * 10;
      if (k === 'pac' || k === 'spd') v -= Math.max(0, p.age - 29) * 1.8;
      p.attr[k] = U.clamp(Math.round(v), 20, 97);
    });
  }
  // Keeps attributes in step when overall changes (progression, God Mode edits).
  function syncAttrs(p, d, ageing) {
    if (!p.attr || Object.keys(p.attr)[0] !== attrKeys(p)[0]) return genAttrs(p);
    for (const k in p.attr) {
      let x = d + U.gauss(0, 0.6);
      if (ageing && (k === 'pac' || k === 'spd')) x -= p.age >= 30 ? 1.6 : p.age >= 28 ? 0.6 : 0;
      if (ageing && (k === 'pas' || k === 'def' || k === 'pos') && p.age >= 29) x += 0.4;
      p.attr[k] = U.clamp(Math.round(p.attr[k] + x), 20, 97);
    }
  }
  const A = (p, k) => (p.attr && p.attr[k]) || p.ovr;

  function parseRosters(L) {
    const tByAbbr = {};
    L.teams.forEach(t => tByAbbr[t.abbr] = t);
    for (const abbr in ROSTER_DATA) {
      const t = tByAbbr[abbr];
      ROSTER_DATA[abbr].trim().split('\n').forEach(line => {
        const f = line.split('|');
        if (f.length < 10) return;
        const tag = f[8];
        newPlayer({
          num: +f[0], pos: f[1], nat: f[2], name: f[3], age: +f[4], ovr: +f[5], pot: Math.max(+f[5], +f[6]),
          sal: Math.round(+f[7] * 1000), desig: tag === 'DP' || tag === 'U22' ? tag : '', hg: tag === 'HG', ga: tag === 'GA',
          loan: tag === 'LN', exp: +f[9], tid: t.tid, yrsClub: 1, yrsMLS: Math.max(1, Math.min(12, +f[4] - 21)),
          u22Since: tag === 'U22' ? 2026 : null, salSrc: f[10] || 'E'
        });
      });
    }
  }

  function create(opts) {
    const D = LEAGUE_DATA;
    const L = G.L = {
      version: 1, created: Date.now(), name: opts.name || 'My MLS League',
      userTids: opts.userTids, godMode: !!opts.godMode, godModeEver: !!opts.godMode,
      rules: Object.assign({}, RULES_DEFAULT),
      date: '2026-12-14', teams: [], players: {}, nextPid: 1, matches: {}, nextMid: 1,
      ext: {}, news: [], trans: [], history: [], honours: JSON.parse(JSON.stringify(D.honours)),
      picks: [], seasons: [], cur: null, settings: { autoPlayUserLineup: true, simSpeed: 'normal' }, seed: U.getSeed()
    };
    D.teams.forEach((d, i) => L.teams.push(Object.assign({}, d, {
      tid: i, gam: L.rules.gamAnnual, intlSlots: L.rules.intlSlotsDefault, model: 'DP3', alloc: {}, dead: [], buyouts: 0,
      tactics: { form: '4-3-3', mentality: 'balanced', lineup: null, press: ['low','mid','mid','high'][(d.abbr.charCodeAt(0) + d.abbr.charCodeAt(1)) % 4], tempo: ['slow','normal','normal','fast'][(d.abbr.charCodeAt(1) * 3 + d.abbr.length) % 4] }, rec2026: null, titles: []
    })));
    // one extra international slot exists league-wide (241 for 30 clubs)
    L.teams.find(t => t.abbr === 'SD').intlSlots = 9;
    for (const conf of ['E','W']) D.table2026[conf].forEach((r, i) => {
      const t = L.teams.find(x => x.abbr === r[0]);
      t.rec2026 = { pos: i + 1, w: r[1], d: r[2], l: r[3], gf: r[4], ga: r[5], pts: r[1] * 3 + r[2] };
    });
    const addExt = (arr, kind, country) => arr.forEach(x => L.ext['X' + x[1]] = { id: 'X' + x[1], name: x[0], abbr: x[1], str: x[2], kind, country });
    addExt(D.ligaMX, 'ligamx', 'MEX'); addExt(D.cpl, 'cpl', 'CAN'); addExt(D.usl, 'usl', 'USA'); addExt(D.concacaf, 'concacaf', '');
    parseRosters(L);
    reindex();
    // real 2026 numbers from ESPN club pages
    if (window.STATS2026) for (const p of Object.values(L.players)) {
      const rows = STATS2026[p.name]; if (!rows) continue;
      const own = rows.find(r => r[0] === L.teams[p.tid].abbr) || rows[0];
      const tm = L.teams.find(t => t.abbr === own[0]);
      p.real26 = { club: tm ? tm.tid : own[0], gp: U.sum(rows, r => r[1]), g: U.sum(rows, r => r[2]), a: U.sum(rows, r => r[3]) };
    }
    for (const t of L.teams) prepareClub(t);
    // SuperDraft picks for the next three drafts
    for (const yr of [2027, 2028, 2029]) for (let rd = 1; rd <= 3; rd++) for (const t of L.teams) L.picks.push({ yr, rd, orig: t.tid, tid: t.tid });
    Season.startProgram(L);
    news('league', `Welcome to ${L.name}. MLS Cup 2026, Vancouver Whitecaps FC vs. New England Revolution, is on December 18 at BC Place.`);
    return L;
  }

  // Normalises a club to a legal starting state without touching real contracts.
  function prepareClub(t) {
    const ps = playersOf(t.tid);
    const dps = ps.filter(p => p.desig === 'DP').length, u22 = ps.filter(p => p.desig === 'U22').length;
    if (u22 > 3 || (dps <= 2 && u22 >= 3)) { t.model = 'U22'; t.gam += G.L.rules.u22ModelGam; }
    // Roster limit: academy players 21 and under move off-roster first.
    let on = ps.filter(p => !p.offRoster);
    if (on.length > G.L.rules.rosterMax) {
      const hgYoung = on.filter(p => p.hg && p.age <= 21).sort((a, b) => a.ovr - b.ovr);
      while (on.length > G.L.rules.rosterMax && hgYoung.length) { hgYoung.shift().offRoster = true; on = ps.filter(p => !p.offRoster); }
    }
    calibrate(t);
    // International slots: players beyond the club's slots are treated as green-card holders
    // (domestic), longest-serving first. The public lists do not carry visa status.
    const it = Rules.intl(t);
    if (it.used > it.cap) it.list.sort((a, b) => b.age - a.age).slice(0, it.used - it.cap).forEach(p => p.gc = true);
    Rules.autoAllocate(t, true);
  }

  // Published salary data lags the market, and the roster file's salaries are
  // estimates. Every real club is budget-compliant, so starting salaries are
  // nudged until this club is too: depth players move to minimum deals
  // (Supplemental Roster), then non-DP senior salaries are scaled down.
  function calibrate(t) {
    const r = G.L.rules;
    const ps = () => playersOf(t.tid).filter(p => !p.offRoster);
    for (const p of ps()) if (!Rules.isPrime(p) && p.sal > r.tamCeiling) p.sal = r.tamCeiling;
    let guard = 0;
    while (guard++ < 40) {
      const ar = Rules.arrange(t);
      if (ar.senior.length <= r.seniorMax) break;
      const cand = ar.senior.filter(p => !Rules.isPrime(p) && (p.salSrc !== 'R' || p.sal < r.seniorMin * 1.6)).sort((a, b) => a.sal - b.sal || a.ovr - b.ovr);
      const bFull = ar.B.length >= 6, aFull = ar.A.length >= 4;
      const p = cand.find(x => (x.age <= 24 && !bFull) || !aFull);
      if (!p) break;
      p.sal = p.age <= 24 && !bFull ? r.reserveMin : r.seniorMin;
    }
    for (let i = 0; i < 25; i++) {
      const b = Rules.autoAllocate(t, true);
      const over = b.total - r.salaryBudget;
      if (over <= 0 && !b.rows.some(x => x.over)) break;
      const flex = b.rows.filter(x => !Rules.isPrime(x.p) && x.p.sal > r.seniorMin && x.p.salSrc !== 'R');
      const pool = U.sum(flex, x => x.p.sal - r.seniorMin);
      if (pool <= 0) break;
      const f = Math.max(0.5, 1 - (Math.max(over, 0) + 20000) / pool);
      for (const x of flex) x.p.sal = Math.round((r.seniorMin + (x.p.sal - r.seniorMin) * f) / 1000) * 1000;
    }
    // Real salaries stay as published. Clubs cover any remaining gap with
    // allocation money, as they do in reality, so top up the GAM balance.
    let b = Rules.autoAllocate(t, true);
    if (b.total > r.salaryBudget || b.rows.some(x => x.over)) {
      t.gam += (b.total - r.salaryBudget) + U.sum(b.rows.filter(x => x.over), x => x.charge - r.maxCharge) + 50000;
      b = Rules.autoAllocate(t, true);
    }
  }

  // ---- player helpers ----
  const team = tid => G.L.teams[tid];
  const pl = id => G.L.players[id];
  const posGroup = pos => POS_GROUP[pos];
  const isUser = tid => G.L.userTids.includes(tid);
  const userTid = () => G.L.viewTid != null ? G.L.viewTid : G.L.userTids[0];

  // Estimated market value in dollars, used for trade logic and contract asks.
  function value(p) {
    let eff = p.ovr;
    if (p.age <= 23) eff += (p.pot - p.ovr) * 0.45 * Math.min(1, (25 - p.age) / 6);
    if (p.age >= 30) eff -= (p.age - 29) * 1.1;
    let v = 90000 * Math.pow(1.19, eff - 58);
    if (p.pos === 'GK') v *= 0.7;
    return Math.round(v);
  }
  // Salary a player would ask for on a new deal.
  function ask(p) {
    const r = G.L.rules;
    let s = 120000 * Math.pow(1.105, p.ovr - 58);
    if (p.ovr >= 76) s *= 1 + (p.ovr - 75) * 0.18;
    if (p.age >= 33) s *= 0.8;
    if (p.age <= 21 && p.ovr < 65) s = Math.min(s, r.seniorMin * 1.3);
    return Math.max(p.age <= 24 && p.ovr < 60 ? r.reserveMin : r.seniorMin, Math.round(s / 1000) * 1000);
  }
  // How useful a player is to a specific club right now (depth-aware).
  function fit(p, t) {
    const mates = playersOf(t.tid).filter(x => x.id !== p.id && x.pos === p.pos).sort((a, b) => b.ovr - a.ovr);
    const need = p.pos === 'CB' || p.pos === 'CM' ? 2 : 1;
    const ahead = mates.filter(x => x.ovr >= p.ovr).length;
    return ahead < need ? 1.1 : ahead < need + 1 ? 0.95 : 0.75;
  }

  function moveTo(p, tid, why) {
    const L = G.L;
    const from = p.tid;
    if (from >= 0 && L.teams[from].alloc) delete L.teams[from].alloc[p.id];
    if (from >= 0) {
      const tt = L.teams[from];
      if (tt.tactics.lineup) tt.tactics.lineup = tt.tactics.lineup.map(x => x === p.id ? null : x);
    }
    p.tid = tid; p.offRoster = false; p.yrsClub = 0;
    if (tid < 0 && p.desig) p.desig = '';
    if (why) p.log.push({ d: L.date, t: why });
    reindex();
  }

  function trans(type, text, tids) {
    G.L.trans.unshift({ d: G.L.date, type, text, tids: tids || [] });
    if (G.L.trans.length > 1500) G.L.trans.length = 1500;
  }
  function news(type, text, tids) {
    G.L.news.unshift({ d: G.L.date, type, text, tids: tids || [] });
    if (G.L.news.length > 400) G.L.news.length = 400;
  }

  // Generated players (academy, draft, overseas market). Ratings follow the
  // distribution of the real rosters.
  function genPlayer(o) {
    const nm = U.genName(o.nat);
    const pos = o.pos || U.weighted(POS, x => ({ GK: 1, CB: 2.2, LB: 1, RB: 1, DM: 1.1, CM: 1.6, AM: 1, LW: 1, RW: 1, ST: 1.6 }[x]));
    const age = o.age || 20;
    const ovr = U.clamp(Math.round(o.ovr || U.gauss(56, 5)), 42, 82);
    const pot = U.clamp(Math.round(ovr + Math.max(0, U.gauss((27 - age) * 1.6, 4))), ovr, 88);
    return newPlayer(Object.assign({ generated: true }, o, { name: nm.name, nat: o.nat || nm.nat, pos, age, ovr, pot }));
  }

  return { genAttrs, syncAttrs, A, seeded, create, reindex, newPlayer, genPlayer, team, pl, posGroup, isUser, userTid, value, ask, fit, moveTo, trans, news, POS, prepareClub };
})();
