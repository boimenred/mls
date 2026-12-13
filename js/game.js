// Game loop, offseason, contracts, draft, transfer market, AI club behaviour.
const Game = (function () {
  const L = () => G.L;

  // ---------- day loop ----------
  function nextEvent() { return L().cur.events.find(e => !e.done); }

  // Advances until `stop(e)` says to stop before event e, or something needs the user.
  function advance(stop, onProgress) {
    let guard = 0, last = null;
    while (guard++ < 5000) {
      const e = nextEvent();
      if (!e) return { msg: 'Nothing scheduled.' };
      if (stop && last && stop(e, last)) return { ev: last };
      const block = blocker(e);
      if (block) return { msg: block, blocked: true };
      if (e.date > L().date) dailyBetween(L().date, e.date);
      L().date = e.date;
      const r = process(e);
      e.done = true;
      last = e;
      if (r && r.pause) return { msg: r.pause, ev: e };
      if (onProgress) onProgress(e);
      if (!stop) return { ev: e };
    }
    return {};
  }

  function blocker(e) {
    const Lg = L();
    if (G.live && !G.live.S.done) return 'A match is being played live. Finish it on the match page first.';
    if (G.live && G.live.S.done) completeLive();
    if (Lg.draft && !Lg.draft.done) return 'The SuperDraft is in progress. Finish it on the Draft page.';
    if (e.kind === 'milestone' && e.what === 'compliance' && !Lg.ignoreCompliance) {
      const bad = Lg.userTids.filter(t => !Rules.isCompliant(Lg.teams[t]));
      if (bad.length) return `${bad.map(t => Lg.teams[t].name).join(', ')} must be roster compliant by the Roster Compliance Date (${U.fmtDate(e.date)}). Fix the issues on the Cap & Compliance page.`;
    }
    return null;
  }

  function process(e) {
    const Lg = L(), S = Lg.cur;
    if (e.kind === 'mls' || e.kind === 'lcphase') {
      if (e.kind === 'mls' && S.phase === 'pre') S.phase = 'reg';
      for (const id of e.mids) playOne(Lg.matches[id]);
      if (e.kind === 'mls') {
        matchdayUpkeep(e);
        maybeAITrades();
        for (const t of Lg.teams) if (!League.isUser(t.tid) && !Rules.isCompliant(t)) AI.makeCompliant(t);
      }
    } else if (e.kind === 'ko') {
      const ms = e.built ? e.mids.map(id => Lg.matches[id]) : Season.koFixtures(S, e);
      e.mids = ms.map(m => m.id);
      for (const m of ms) { if (m.played) continue; playOne(m); Season.afterKO(S, m); }
      Season.finishComps(S);
    } else if (e.kind === 'milestone') return milestone(e);
    else if (e.kind === 'end') { seasonEnd(); return { pause: `${S.label} is complete. The ${Lg.cur.label} has been scheduled.` }; }
  }

  function playOne(m) {
    if (m.played) return;
    const snaps = [m.home, m.away].filter(Season.isMLS).map(t => Match.snapshot(t));
    Match.play(m);
    snaps.forEach(s => Match.afterMatch(s, m.comp));
  }

  function milestone(e) {
    const Lg = L(), S = Lg.cur;
    switch (e.what) {
      case 'draft': Draft.start(); if (Lg.userTids.some(t => Lg.draft.order.some(p => p.tid === t))) return { pause: 'The SuperDraft has started.' }; Draft.autoAll(); break;
      case 'winOpen': case 'winOpen2': Lg.window = true; Market.refresh(); League.news('league', e.label + '.'); break;
      case 'winClose': case 'winClose2': Lg.window = false; AI.windowClose(); League.news('league', e.label + '.'); break;
      case 'compliance':
        for (const t of Lg.teams) if (!League.isUser(t.tid)) AI.makeCompliant(t);
        League.news('league', 'Roster Compliance Date: every club has met the roster and budget rules.');
        break;
      case 'freeze': Lg.frozen = true; League.news('league', 'Roster Freeze is in effect through the end of the season.'); break;
      case 'poStart':
        Season.seedPlayoffs(S); S.phase = 'po';
        Awards.regularSeason(S);
        League.news('league', `The ${S.comps.mlspo.name} field is set. ${Season.name(Season.table(S)[0].tid)} win the Supporters' Shield.`);
        return { pause: 'Regular season complete. The playoff field is set.' };
    }
  }

  // Things that happen on days without fixtures (injury healing in the break, AI signings).
  function dailyBetween(from, to) {
    const days = Math.round((U.toD(to) - U.toD(from)) / 864e5);
    if (days > 0) for (const p of Object.values(L().players)) {
      if (p.tid < 0) continue;
      if (p.inj > 0) { p.inj = Math.max(0, p.inj - days); if (!p.inj && League.isUser(p.tid)) League.news('injury', `${p.name} is back in training.`, [p.tid]); }
      // recovery: about 11 points a day, slower for older players
      if (p.cond < 100) p.cond = Math.min(100, p.cond + days * (p.age >= 31 ? 7.5 : 8.5));
    }
    if (L().window && days > 0) AI.dailySignings(days);
  }

  // ---------- season end ----------
  function seasonEnd() {
    const Lg = L(), S = Lg.cur;
    Season.finishComps(S);
    Awards.season(S);
    Season.cccQualify(Lg, S);
    const t = Season.table(S);
    Lg.prevTable = { E: Season.table(S, 'E').map(r => r.tid), W: Season.table(S, 'W').map(r => r.tid), pts: {} };
    t.forEach(r => Lg.prevTable.pts[r.tid] = r.pts);
    if (S.type === 'prologue') {
      // keep the real 2026 table for 2027 qualification and the draft order
      Lg.prevTable = { E: LEAGUE_DATA.table2026.E.map(r => Lg.teams.find(x => x.abbr === r[0]).tid), W: LEAGUE_DATA.table2026.W.map(r => Lg.teams.find(x => x.abbr === r[0]).tid), pts: {} };
      Lg.teams.forEach(x => Lg.prevTable.pts[x.tid] = x.rec2026.pts);
    }
    Offseason.run(S);
    pruneMatches();
    Lg.frozen = false;
    const spec = Season.seasonAfter(S.id);
    Season.create(Lg, spec);
    Offseason.newSeasonMoney();
  }

  // Old seasons keep scores but drop play-by-play to keep saves small.
  function pruneMatches() {
    const keep = L().cur.id;
    for (const m of Object.values(L().matches)) if (m.sid !== keep && m.ev) { m.ev = m.ev.filter(e => e.type === 'goal' || e.type === 'rc'); delete m.lu; delete m.ratings; delete m.ps; delete m.mom; delete m.ts; }
  }

  // ---------- per-matchday upkeep ----------
  // Morale, Team of the Matchday, AI offers to the user.
  function matchdayUpkeep(e) {
    const Lg = G.L, S = Lg.cur;
    const ms = e.mids.map(id => Lg.matches[id]).filter(m => m && m.played && m.ps);
    for (const m of ms) for (const [si, tid] of [[0, m.home], [1, m.away]]) {
      if (typeof tid !== 'number') continue;
      const res = (si === 0 ? m.hg - m.ag : m.ag - m.hg);
      const core = playersOf(tid).filter(p => !p.offRoster).sort((a, b) => b.ovr - a.ovr);
      core.forEach((p, rank) => {
        const x = m.ps[p.id];
        let d = res > 0 ? 1 : res < 0 ? -1 : 0;
        if (x && x.st) d += 1.2; else if (x) d += 0.3; else if (p.inj <= 0 && rank < 13) d -= 2.2; else if (p.inj <= 0 && rank < 18) d -= 0.6;
        p.morale = U.clamp((p.morale == null ? 65 : p.morale) + d, 0, 100);
        if (p.morale < 22 && League.isUser(tid) && p.unhappy !== S.id) { p.unhappy = S.id; League.news('morale', `${p.name} is unhappy with his playing time.`, [tid]); }
      });
    }
    // Team of the Matchday: best rating at each position group in a 4-3-3
    const pool = [];
    for (const m of ms) for (const pid in m.ps) { const x = m.ps[pid]; if (x.min >= 45) pool.push({ pid: +pid, rt: x.rt, sl: x.sl, tid: x.s === 0 ? m.home : m.away, mid: m.id }); }
    const grp = sl => sl === 'GK' ? 'GK' : ['CB','LB','RB'].includes(sl) ? 'DEF' : ['DM','CM','AM'].includes(sl) ? 'MID' : 'FWD';
    const need = { GK: 1, DEF: 4, MID: 3, FWD: 3 }, xi = [];
    for (const k in need) pool.filter(x => grp(x.sl) === k).sort((a, b) => b.rt - a.rt).slice(0, need[k]).forEach(x => xi.push(x));
    if (xi.length === 11) {
      const round = (Lg.matches[e.mids[0]] || {}).round;
      (S.totw = S.totw || []).push({ round, date: e.date, xi });
      for (const x of xi) { const p = Lg.players[x.pid]; if (p) p.totw = (p.totw || 0) + 1; }
      if (xi.some(x => Lg.userTids.includes(x.tid))) League.news('totw', `Team of the Matchday ${round}: ${xi.filter(x => Lg.userTids.includes(x.tid)).map(x => Lg.players[x.pid].name).join(', ')} selected.`, xi.filter(x => Lg.userTids.includes(x.tid)).map(x => x.tid));
    }
    // offers from AI clubs
    Lg.offers = (Lg.offers || []).filter(o => o.expires >= Lg.date);
    if (U.chance(0.14) && Lg.offers.length < 4) Trade.aiProposal();
  }

  // ---------- trading between AI clubs ----------
  // Contenders buy from rebuilders; depth players move for GAM.
  function maybeAITrades() {
    const Lg = G.L;
    if (Lg.frozen) return;
    const ai = Lg.teams.filter(t => !League.isUser(t.tid));
    if (U.chance(0.4)) {
      const buyers = ai.filter(t => Trade.mode(t) === 'contend'), sellers = ai.filter(t => Trade.mode(t) === 'rebuild');
      const B = U.pick(buyers.length ? buyers : ai), Sx = U.pick(sellers.length ? sellers : ai.filter(t => t !== B));
      if (B && Sx && B !== Sx) {
        const nd = AI.needs(B).concat(weakestStarter(B));
        const cands = playersOf(Sx.tid).filter(p => nd.includes(p.pos) && !p.loan && !p.offRoster && p.ovr >= 64 && p.age >= 24 && !Rules.isPrime(p));
        const p = cands.sort((a, b) => b.ovr - a.ovr)[0];
        if (p) {
          const price = Trade.valFor(p, Sx) * 1.1;
          const get = { pids: [p.id], gam: 0, intl: 0, picks: [] }, give = { pids: [], gam: 0, intl: 0, picks: [] };
          let left = price;
          const gam = Math.max(0, Rules.budget(B).gamLeft);
          const g = Math.min(gam, Math.floor(left / 25000) * 25000 * (U.chance(0.6) ? 1 : 0.5)); give.gam = g; left -= g;
          if (left > 40000) {
            const pk = Lg.picks.map((x, i) => ({ x, i })).filter(o => o.x.tid === B.tid).sort((a, b) => Trade.pickVal(b.x, Sx) - Trade.pickVal(a.x, Sx));
            for (const o of pk) { if (left <= 20000) break; give.picks.push(o.i); left -= Trade.pickVal(o.x, Sx); if (give.picks.length >= 2) break; }
          }
          if (left > 40000) {
            const y = playersOf(B.tid).filter(q => q.age <= 23 && q.pot >= 68 && !Rules.isPrime(q) && !q.loan).sort((a, b) => Trade.valFor(a, Sx) - Trade.valFor(b, Sx)).find(q => Trade.valFor(q, Sx) >= left * 0.8);
            if (y) { give.pids.push(y.id); left = 0; }
          }
          const offer = { a: B.tid, b: Sx.tid, give, get };
          if (left <= 40000 && !Trade.validate(offer).length && Trade.evaluate(offer).ok) { Trade.execute(offer); return; }
        }
      }
    }
    if (U.chance(0.3)) {
      const buyer = U.pick(ai), nd = AI.needs(buyer);
      const gam = Math.max(0, Rules.budget(buyer).gamLeft);
      if (nd.length && gam > 150000) {
        const seller = U.pick(ai.filter(t => t !== buyer));
        const depth = playersOf(seller.tid).filter(p => nd.includes(p.pos) && !Rules.isPrime(p) && !p.loan && !p.offRoster && p.ovr >= 60 && playersOf(seller.tid).filter(x => x.pos === p.pos && x.ovr > p.ovr).length >= 1);
        const p = U.pick(depth.length ? depth : []);
        if (p) {
          const price = Math.round(Trade.valFor(p, seller) * 1.1 / 25000) * 25000;
          if (price <= gam) {
            const offer = { a: buyer.tid, b: seller.tid, give: { pids: [], gam: price, intl: 0, picks: [] }, get: { pids: [p.id], gam: 0, intl: 0, picks: [] } };
            if (!Trade.validate(offer).length) Trade.execute(offer);
          }
        }
      }
    }
  }
  // Position where the club's best player is weakest relative to its squad.
  function weakestStarter(t) {
    const ps = playersOf(t.tid).filter(p => !p.offRoster);
    const avg = U.sum(ps.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 11), p => p.ovr) / 11;
    let worst = null, gap = 0;
    for (const pos of ['GK','CB','LB','RB','DM','CM','AM','LW','RW','ST']) {
      const best = ps.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr)[0];
      const g = avg - (best ? best.ovr : 40);
      if (g > gap) { gap = g; worst = pos; }
    }
    return worst ? [worst] : [];
  }

  // ---------- live matches ----------
  const userIn = m => Lg0().userTids.includes(m.home) || Lg0().userTids.includes(m.away);
  function Lg0() { return G.L; }
  // Plays events until the next one with a user match, then starts that match live.
  function startLive() {
    const Lg = L();
    for (let guard = 0; guard < 3000; guard++) {
      const e = nextEvent();
      if (!e) return { msg: 'Nothing scheduled.' };
      const block = blocker(e);
      if (block) return { msg: block, blocked: true };
      if (e.kind === 'mls' || e.kind === 'lcphase' || e.kind === 'ko') {
        if (e.date > Lg.date) dailyBetween(Lg.date, e.date);
        Lg.date = e.date;
        let ms;
        if (e.kind === 'ko') { ms = e.built ? e.mids.map(id => Lg.matches[id]) : Season.koFixtures(Lg.cur, e); e.mids = ms.map(m => m.id); e.built = true; }
        else ms = e.mids.map(id => Lg.matches[id]);
        const mine = ms.find(m => !m.played && userIn(m));
        if (mine) {
          if (e.kind === 'mls' && Lg.cur.phase === 'pre') Lg.cur.phase = 'reg';
          for (const m of ms) if (m !== mine && !m.played) { playOne(m); if (e.kind === 'ko') Season.afterKO(Lg.cur, m); }
          const snaps = [mine.home, mine.away].filter(Season.isMLS).map(t => Match.snapshot(t));
          G.live = { eIdx: Lg.cur.events.indexOf(e), mid: mine.id, S: Match.create(mine), snaps };
          Lg.liveMid = mine.id;
          return { live: true };
        }
      }
      const r = advance(null);
      if (r.msg) return r;
    }
    return {};
  }
  // Called when the live match has reached full time.
  function completeLive() {
    const Lg = L(), lv = G.live; if (!lv) return;
    if (!lv.S.done) { while (!lv.S.done) Match.step(lv.S); }
    const e = Lg.cur.events[lv.eIdx], m = Lg.matches[lv.mid];
    lv.snaps.forEach(s => Match.afterMatch(s, m.comp));
    G.live = null; Lg.liveMid = null;
    if (e.kind === 'ko') { Season.afterKO(Lg.cur, m); Season.finishComps(Lg.cur); }
    if (e.kind === 'mls') { matchdayUpkeep(e); maybeAITrades(); for (const t of Lg.teams) if (!League.isUser(t.tid) && !Rules.isCompliant(t)) AI.makeCompliant(t); }
    e.done = true;
  }
  // A save reloaded mid-match: finish the match instantly.
  function recoverLive() {
    const Lg = L(); if (!Lg.liveMid) return;
    const m = Lg.matches[Lg.liveMid];
    const e = Lg.cur.events.find(x => !x.done && x.mids && x.mids.includes(Lg.liveMid));
    if (!m || !e) { Lg.liveMid = null; return; }
    if (!m.played) Match.play(m);
    G.live = { eIdx: Lg.cur.events.indexOf(e), mid: m.id, S: { done: true }, snaps: [] };
    completeLive();
  }

  return { advance, nextEvent, playOne, startLive, completeLive, recoverLive, weakestStarter };
})();

// ---------- awards ----------
const Awards = (function () {
  function rows(S, comp) {
    const sid = S.id;
    return Object.values(G.L.players).map(p => {
      const s = p.stats[sid] && p.stats[sid][comp]; if (!s || !s.gp) return null;
      return { p, s, avg: s.rt / s.gp };
    }).filter(Boolean);
  }
  function regularSeason(S) {
    const r = rows(S, 'mls');
    if (!r.length) return;
    const gpMin = S.type === 'sprint' ? 8 : 20;
    const qual = r.filter(x => x.s.gp >= gpMin);
    const by = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0];
    const aw = {};
    const boot = r.slice().sort((a, b) => b.s.g - a.s.g || b.s.a - a.s.a || a.s.min - b.s.min)[0];
    aw.boot = boot && { pid: boot.p.id, v: boot.s.g + ' goals' };
    const tag = x => x && Object.assign(x, { name: G.L.players[x.pid].name, tid: G.L.players[x.pid].tid });
    const mvp = by(qual, x => x.avg * 2 + x.s.g * 0.12 + x.s.a * 0.08);
    aw.mvp = mvp && { pid: mvp.p.id, v: `${mvp.s.g} G, ${mvp.s.a} A, ${mvp.avg.toFixed(2)} avg` };
    const gk = by(qual.filter(x => x.p.pos === 'GK'), x => x.avg * 2 + x.s.cs * 0.1);
    aw.gk = gk && { pid: gk.p.id, v: `${gk.s.cs} clean sheets` };
    const df = by(qual.filter(x => ['CB','LB','RB'].includes(x.p.pos)), x => x.avg);
    aw.def = df && { pid: df.p.id, v: `${df.avg.toFixed(2)} avg rating` };
    const yp = by(qual.filter(x => x.p.age <= 22), x => x.avg * 2 + x.s.g * 0.1);
    aw.young = yp && { pid: yp.p.id, v: `${yp.s.g} G, ${yp.s.a} A` };
    const nw = by(qual.filter(x => x.p.yrsMLS <= 1), x => x.avg);
    aw.newcomer = nw && { pid: nw.p.id, v: `${nw.avg.toFixed(2)} avg rating` };
    const xiSlots = { GK: 1, DEF: 4, MID: 3, FWD: 3 };
    aw.best11 = [];
    for (const g in xiSlots) qual.filter(x => League.posGroup(x.p.pos) === g).sort((a, b) => b.avg - a.avg).slice(0, xiSlots[g]).forEach(x => aw.best11.push(x.p.id));
    ['boot','mvp','gk','def','young','newcomer'].forEach(k => tag(aw[k]));
    aw.best11 = aw.best11.map(id => ({ pid: id, name: G.L.players[id].name, pos: G.L.players[id].pos, tid: G.L.players[id].tid }));
    S.awards = aw;
    for (const k of ['mvp','boot','gk','def','young','newcomer']) if (aw[k]) G.L.players[aw[k].pid].log.push({ d: G.L.date, t: `${S.label}: ${AWARD_NAMES[k]}` });
    if (aw.mvp) League.news('award', `${G.L.players[aw.mvp.pid].name} is the ${S.label} Landon Donovan MVP.`);
  }
  function season(S) {
    const Lg = G.L;
    const t = Season.table(S);
    const h = { sid: S.id, label: S.label, type: S.type, awards: S.awards || null, comps: {} };
    if (S.type !== 'prologue') {
      h.shield = t[0].tid; h.confW = { E: Season.table(S, 'E')[0].tid, W: Season.table(S, 'W')[0].tid };
      Lg.honours.shield.push([S.year + (S.type === 'sprint' ? ' Sprint' : ''), Lg.teams[t[0].tid].name]);
      Lg.teams[t[0].tid].titles.push({ yr: S.year, comp: "Supporters' Shield" });
      h.table = { E: Season.table(S, 'E').map(r => [r.tid, r.w, r.d, r.l, r.gf, r.ga, r.pts]), W: Season.table(S, 'W').map(r => [r.tid, r.w, r.d, r.l, r.gf, r.ga, r.pts]) };
    }
    for (const k in S.comps) { const c = S.comps[k]; h.comps[k] = { name: c.name, champion: c.champion, runnerUp: c.runnerUp }; }
    Lg.history.push(h);
  }
  const AWARD_NAMES = { mvp: 'Landon Donovan MVP', boot: 'Golden Boot', gk: 'Goalkeeper of the Year', def: 'Defender of the Year', young: 'Young Player of the Year', newcomer: 'Newcomer of the Year' };
  return { regularSeason, season, AWARD_NAMES };
})();

// ---------- offseason ----------
const Offseason = (function () {
  function run(S) {
    const Lg = G.L;
    const full = S.type === 'full';
    // contracts
    for (const p of Object.values(Lg.players)) {
      if (p.tid < 0) continue;
      p.yrsClub++; p.yrsMLS++;
      if (p.exp <= S.year) expire(p);
    }
    // aging & progression
    for (const p of Object.values(Lg.players)) {
      if (p.tid === -2) continue;
      develop(p, S.type === 'sprint' ? 0.5 : S.type === 'prologue' ? 0 : 1);
      if (full) p.age++;
      p.inj = Math.max(0, p.inj - 40); p.susp = 0; p.yc = 0; p.cond = 100;
      if (p.desig === 'U22' && p.age > 25) { p.desig = ''; }
    }
    if (S.type !== 'prologue') retirements();
    for (const t of Lg.teams) { t.dead = []; t.buyouts = 0; }
    if (S.type !== 'prologue') academyIntake();
    League.reindex();
    for (const t of Lg.teams) if (!League.isUser(t.tid)) AI.offseason(t);
  }

  function expire(p) {
    const Lg = G.L, t = Lg.teams[p.tid];
    if (p.loan) { League.trans('loan', `${p.name} returns to his parent club after his loan with ${t.name}.`, [t.tid]); League.moveTo(p, -3, `Loan with ${t.abbr} ended`); p.loan = false; p.exp = 0; return; }
    if (p.resign) { const opt = p.resign.option; p.sal = p.resign.sal; p.exp = p.resign.exp; delete p.resign; p.opt = false; League.trans('contract', opt ? `${t.name} exercised the option on ${p.name} through ${p.exp}.` : `${t.name} re-signed ${p.name} through ${p.exp}.`, [t.tid]); return; }
    if (p.opt && !League.isUser(p.tid) && AI.wantsToKeep(p, t) && p.sal <= League.ask(p) * 1.15) { p.exp++; p.opt = false; League.trans('contract', `${t.name} exercised the option on ${p.name} through ${p.exp}.`, [t.tid]); return; }
    if (!League.isUser(p.tid) && AI.wantsToKeep(p, t)) {
      p.sal = Math.round(League.ask(p) * (0.9 + U.rand() * 0.2) / 1000) * 1000;
      p.exp = G.L.cur.year + U.ri(1, p.age >= 31 ? 1 : 3);
      League.trans('contract', `${t.name} re-signed ${p.name} through ${p.exp}.`, [t.tid]);
      return;
    }
    League.trans('release', `${p.name}'s contract with ${t.name} expired. He is a free agent.`, [t.tid]);
    p.lastClub = t.tid;
    if (p.desig) p.desig = '';
    League.moveTo(p, -1, `Out of contract at ${t.abbr}`);
  }

  function develop(p, f) {
    if (!f) return;
    let d;
    if (p.age <= 20) d = U.gauss(3.2, 2.2);
    else if (p.age <= 23) d = U.gauss(2, 2);
    else if (p.age <= 27) d = U.gauss(0.6, 1.5);
    else if (p.age <= 30) d = U.gauss(-0.3, 1.4);
    else if (p.age <= 33) d = U.gauss(-1.6, 1.5);
    else d = U.gauss(-3, 1.8);
    if (d > 0) d = Math.min(d, Math.max(0.5, (p.pot - p.ovr) * 0.6));
    // young players need minutes to grow
    if (p.age <= 24 && d > 0) {
      const sid = G.L.cur.id; const st = p.stats[sid] || {};
      const mins = U.sum(Object.values(st), x => x.min || 0);
      const full = G.L.cur.type === 'sprint' ? 900 : 2000;
      d *= 0.55 + 0.75 * Math.min(1, mins / full);
    }
    d *= f;
    const before = p.ovr;
    p.ovr = U.clamp(Math.round(p.ovr + d), 35, 92);
    League.syncAttrs(p, p.ovr - before, true);
    if (p.age > 24) p.pot = Math.max(p.ovr, Math.round(p.pot - U.rand() * 1.5 * f));
    else p.pot = U.clamp(Math.round(p.pot + U.gauss(0, 1.5) * f), p.ovr, 92);
  }

  function retirements() {
    for (const p of Object.values(G.L.players)) {
      if (p.tid === -2 || p.age < 33) continue;
      let ch = (p.age - 32) * 0.11 + (p.ovr < 62 ? 0.2 : 0) + (p.tid === -1 ? 0.25 : 0);
      if (p.age >= 39) ch += 0.4;
      if (U.chance(ch)) {
        const t = p.tid >= 0 ? G.L.teams[p.tid] : null;
        League.news('retire', `${p.name} has retired${t ? ' after his season with ' + t.name : ''}.`, t ? [t.tid] : []);
        League.moveTo(p, -2, 'Retired');
      }
    }
    // free agents and abroad players nobody wants eventually disappear from the pool
    // unsigned free agents drift out of the league; sold/returned players leave the database
    for (const p of Object.values(G.L.players)) {
      if (p.tid === -1) { p.faYears = (p.faYears || 0) + 1; if (p.faYears >= 2 || (p.age >= 31 && U.chance(0.4)) || (p.ovr < 56 && U.chance(0.5))) delete G.L.players[p.id]; }
      else if (p.tid === -3 && !p.market) delete G.L.players[p.id];
    }
  }

  function academyIntake() {
    for (const t of G.L.teams) {
      const n = U.ri(1, 3);
      for (let i = 0; i < n; i++) {
        const p = League.genPlayer({ age: U.ri(16, 18), ovr: U.gauss(50, 4), nat: t.canadian ? (U.chance(0.75) ? 'CAN' : 'USA') : U.randomNat(true), hg: true, sal: G.L.rules.reserveMin, exp: G.L.cur.year + 3, tid: t.tid, offRoster: true });
        p.pot = U.clamp(p.pot + U.ri(4, 12), p.ovr, 86);
        p.log.push({ d: G.L.date, t: `Signed a Homegrown contract with ${t.abbr} (off-roster)` });
      }
    }
    League.reindex();
  }

  // Annual allocation money and transfer budgets for the new season.
  function newSeasonMoney() {
    const Lg = G.L;
    for (const t of Lg.teams) {
      const b = Rules.budget(t);
      t.gam = Math.max(0, t.gam - b.gamUsed) + Lg.rules.gamAnnual;
      if (t.model === 'U22') t.gam += Lg.rules.u22ModelGam;
      t.alloc = {};
      t.cash = 4e6 + (t.marketBoost || 0);
      t.gamFromSales = 0;
      Rules.autoAllocate(t, !League.isUser(t.tid));
    }
    for (const yr of [Lg.cur.year + 2]) if (!Lg.picks.some(p => p.yr === yr)) for (let rd = 1; rd <= 3; rd++) for (const t of Lg.teams) Lg.picks.push({ yr, rd, orig: t.tid, tid: t.tid });
  }

  return { run, newSeasonMoney, develop };
})();

// ---------- SuperDraft ----------
const Draft = (function () {
  function start() {
    const Lg = G.L, yr = Lg.cur.year;
    const pool = [];
    for (let i = 0; i < 115; i++) {
      const age = U.ri(19, 23);
      const p = League.genPlayer({ age, ovr: U.gauss(54, 4.5), tid: -4, nat: U.randomNat(true), exp: 0, sal: 0 });
      p.college = U.pick(['Wake Forest','Indiana','Stanford','Clemson','Maryland','Georgetown','UCLA','Virginia','Marshall','Akron','Denver','Duke','Ohio State','Washington','Notre Dame','SMU','Portland','Kentucky','UNC','Syracuse','Creighton','West Virginia','Oregon State','Pitt']);
      pool.push(p.id);
    }
    // a few underclassmen get Generation adidas deals
    pool.map(id => Lg.players[id]).sort((a, b) => b.pot - a.pot).slice(0, 5).forEach(p => { p.ga = true; p.age = Math.min(p.age, 20); });
    const t = Lg.prevTable;
    const rankAsc = Object.keys(t.pts).map(Number).sort((a, b) => t.pts[a] - t.pts[b]);
    const champ = Lg.lastChampion;
    const order1 = rankAsc.filter(x => x !== champ).concat(champ != null ? [champ] : []);
    const order = [];
    for (let rd = 1; rd <= 3; rd++) order1.forEach(orig => {
      const pk = Lg.picks.find(p => p.yr === yr && p.rd === rd && p.orig === orig);
      order.push({ rd, orig, tid: pk ? pk.tid : orig, pid: null });
    });
    Lg.draft = { yr, pool, order, idx: 0, done: false };
    League.news('draft', `The MLS SuperDraft ${yr} is underway.`);
  }
  function best(tid) {
    const Lg = G.L, d = Lg.draft;
    return d.pool.map(id => Lg.players[id]).filter(p => p.tid === -4).sort((a, b) => (b.ovr + b.pot * 0.8 + (b.ga ? 4 : 0)) - (a.ovr + a.pot * 0.8 + (a.ga ? 4 : 0)))[0];
  }
  function pick(pid) {
    const Lg = G.L, d = Lg.draft, slot = d.order[d.idx];
    const p = Lg.players[pid]; if (!p || p.tid !== -4) return;
    slot.pid = pid;
    const t = Lg.teams[slot.tid];
    const room = playersOf(t.tid).filter(x => !x.offRoster).length < Lg.rules.rosterMax;
    if (room && (slot.rd === 1 || U.chance(League.isUser(t.tid) ? 1 : 0.45))) {
      p.sal = p.ga ? Math.round(Lg.rules.seniorMin * 1.4) : slot.rd === 1 ? Lg.rules.seniorMin : Lg.rules.reserveMin;
      p.exp = Lg.cur.year + (p.ga ? 3 : 2);
      League.moveTo(p, t.tid, `Drafted ${U.ord(d.idx + 1)} overall by ${t.abbr} (${Lg.draft.yr} SuperDraft)`);
      p.yrsMLS = 0;
    } else {
      p.draftRights = t.tid;
      League.moveTo(p, -1, `Drafted by ${t.abbr}; unsigned`);
    }
    League.trans('draft', `${t.name} select ${p.name} (${p.pos}, ${p.college}) with pick ${d.idx + 1}.`, [t.tid]);
    d.idx++;
    if (d.idx >= d.order.length) finish();
  }
  function untilUser() {
    const d = G.L.draft;
    while (d && !d.done && !League.isUser(d.order[d.idx].tid)) pick(best(d.order[d.idx].tid).id);
  }
  function autoAll() { const d = G.L.draft; while (d && !d.done) pick(best(d.order[d.idx].tid).id); }
  function finish() {
    const Lg = G.L;
    for (const id of Lg.draft.pool) { const p = Lg.players[id]; if (p && p.tid === -4) delete Lg.players[id]; }
    Lg.picks = Lg.picks.filter(p => p.yr !== Lg.draft.yr);
    Lg.draft.done = true;
    League.reindex();
    League.news('draft', `The ${Lg.draft.yr} SuperDraft is complete.`);
  }
  return { start, pick, best, untilUser, autoAll };
})();

// ---------- transfer market (players abroad) ----------
const Market = (function () {
  const LEAGUES = [['Argentina','ARG'],['Brazil','BRA'],['Colombia','COL'],['Uruguay','URU'],['Ecuador','ECU'],['Mexico','MEX'],['Denmark','DEN'],['Norway','NOR'],
    ['Serbia','SRB'],['Germany 2','GER'],['England (Championship)','ENG'],['Belgium','BEL'],['Netherlands','NED'],['Scotland','SCO'],['Portugal','POR'],['Ghana','GHA'],['Croatia','CRO'],['Venezuela','VEN']];
  function refresh() {
    const Lg = G.L;
    for (const p of Object.values(Lg.players)) if (p.tid === -3 && p.market) delete Lg.players[p.id];
    for (let i = 0; i < 70; i++) {
      const lg = U.pick(LEAGUES);
      const age = U.weighted([18,19,20,21,22,23,24,25,26,27,28,29,30,31,32], a => a < 21 ? 1 : a < 29 ? 2.2 : 1);
      const ovr = U.gauss(66 + (age > 23 ? 2 : -2), 5.5);
      const p = League.genPlayer({ age, ovr, nat: lg[1] === 'ENG' ? 'ENG' : lg[1] === 'BEL' ? 'BEL' : lg[1] === 'NED' ? 'NED' : lg[1] === 'SCO' ? 'SCO' : lg[1] === 'GER' ? 'GER' : lg[1], tid: -3 });
      p.market = true; p.abroad = lg[0];
      p.fee = Math.round(League.value(p) * (0.8 + U.rand() * 0.7) / 25000) * 25000;
      p.sal = 0; p.exp = 0;
    }
  }
  const list = () => Object.values(G.L.players).filter(p => p.tid === -3 && p.market);
  return { refresh, list };
})();

// ---------- contracts & signings (shared by user UI and AI) ----------
const Contracts = (function () {
  // Checks a proposed signing against the roster rules. Returns error strings.
  function check(t, p, sal, desig) {
    const Lg = G.L, r = Lg.rules, errs = [];
    if (Lg.frozen) errs.push('The Roster Freeze is in effect.');
    if (p.tid === -3 && !Lg.window) errs.push('Players from abroad can only be registered while a transfer window is open.');
    const on = playersOf(t.tid).filter(x => !x.offRoster);
    if (on.length >= r.rosterMax && p.tid !== t.tid) errs.push(`Roster is full (${r.rosterMax}).`);
    if (desig === 'DP' && Rules.dpCount(t) >= Rules.dpMax(t) && p.desig !== 'DP') errs.push('No Designated Player slot available.');
    if (desig === 'U22') {
      if (Rules.u22Count(t) >= Rules.u22Max(t) && p.desig !== 'U22') errs.push('No U22 Initiative slot available.');
      if (p.age > 22) errs.push('U22 Initiative signings must be 22 or younger.');
      if (sal > r.maxCharge) errs.push(`U22 Initiative salaries are capped at ${U.money(r.maxCharge)}.`);
    }
    if (!desig && sal > r.tamCeiling) errs.push(`Non-DP salaries above ${U.money(r.tamCeiling)} cannot be bought down with TAM. Use a DP slot.`);
    if (sal < (p.age <= 24 ? r.reserveMin : r.seniorMin) - 1) errs.push(`Below the league minimum (${U.money(p.age <= 24 ? r.reserveMin : r.seniorMin)}).`);
    if (Rules.isIntl(p, t) && p.tid !== t.tid) { const it = Rules.intl(t); if (it.used >= it.cap) errs.push('No international slot available.'); }
    if (p.fee && (t.cash || 0) < p.fee) errs.push(`Transfer fee ${U.money(p.fee)} exceeds the club's transfer budget (${U.money(t.cash || 0)}).`);
    // budget simulation
    if (!errs.length) {
      const old = { tid: p.tid, sal: p.sal, desig: p.desig, off: p.offRoster };
      p.tid = t.tid; p.sal = sal; p.desig = desig; p.offRoster = false; League.reindex();
      const saved = JSON.stringify(t.alloc);
      const b = Rules.autoAllocate(t, false);
      const over = b.total > r.salaryBudget || b.rows.some(x => x.over);
      const seniorFull = b.ar.senior.length > r.seniorMax;
      t.alloc = JSON.parse(saved);
      p.tid = old.tid; p.sal = old.sal; p.desig = old.desig; p.offRoster = old.off; League.reindex();
      if (over) errs.push(`The club cannot fit this contract under the ${U.money(r.salaryBudget)} Salary Budget, even after using available TAM and GAM.`);
      if (seniorFull) errs.push(`All ${r.seniorMax} Senior Roster slots are full and this player is not Supplemental-eligible at that salary.`);
    }
    return errs;
  }
  // How keen a player is on a club: strength, expected playing time, loyalty.
  function interest(p, t) {
    const Lg = G.L, why = [];
    const strength = tt => { const ps = playersOf(tt.tid).filter(x => !x.offRoster).sort((a, b) => b.ovr - a.ovr).slice(0, 14); return U.sum(ps, x => x.ovr) / Math.max(1, ps.length); };
    const ranks = Lg.teams.map(tt => ({ tid: tt.tid, s: strength(tt) })).sort((a, b) => b.s - a.s);
    const rank = ranks.findIndex(x => x.tid === t.tid);
    let s = 0.5 + (14.5 - rank) / 14.5 * 0.18;
    why.push(rank < 8 ? 'likes the squad' : rank > 21 ? 'worried about the squad' : 'neutral on the squad');
    const ahead = playersOf(t.tid).filter(x => x.id !== p.id && x.pos === p.pos && x.ovr > p.ovr).length;
    const need = p.pos === 'CB' || p.pos === 'CM' ? 2 : 1;
    if (ahead < need) { s += 0.14; why.push('would start'); } else if (ahead >= need + 1) { s -= 0.15; why.push('worried about minutes'); }
    if (p.tid === t.tid) {
      const mo = p.morale == null ? 65 : p.morale;
      s += 0.1 + (mo - 60) / 250;
      why.push(mo >= 70 ? 'happy at the club' : mo < 35 ? 'unhappy with his role' : 'settled at the club');
    }
    if (p.age >= 31 && rank < 10) { s += 0.05; why.push('wants to win now'); }
    let seed = 0; for (const c of p.name) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
    s += ((seed + t.tid * 7) % 100 - 50) / 1000;
    s = U.clamp(s, 0.05, 0.95);
    const label = s >= 0.65 ? 'Very keen' : s >= 0.5 ? 'Interested' : s >= 0.38 ? 'Lukewarm' : 'Not keen';
    return { score: s, label, why: why.join(', ') };
  }
  function askFor(p, t) {
    const base = League.ask(p);
    const i = interest(p, t).score;
    const mult = 1 + Math.max(0, 0.55 - i) * 0.6 - Math.max(0, i - 0.7) * 0.15;
    return Math.round(base * mult / 1000) * 1000;
  }
  // Will the player accept? Returns {ok, why}.
  function accepts(p, t, sal, yrs) {
    const want = askFor(p, t);
    const mood = p.tid === -3 ? 1.03 : 1;
    if (interest(p, t).score < 0.22 && !(sal > want * 1.3)) return { ok: false, why: `${p.name} isn't interested in joining right now. A big offer might change his mind.` };
    if (sal < want * mood * 0.95) return { ok: false, why: `${p.name} wants about ${U.money(Math.round(want * mood / 1000) * 1000)} a year.` };
    if (p.age >= 32 && yrs > 2) return { ok: false, why: `${p.name} prefers a shorter deal.` };
    if (p.age <= 23 && yrs < 2 && sal < want * 1.2) return { ok: false, why: `${p.name} wants at least two years.` };
    return { ok: true };
  }
  function sign(t, p, sal, yrs, desig) {
    const Lg = G.L;
    const from = p.tid === -3 ? (p.abroad || 'abroad') : 'free agency';
    if (p.fee) { t.cash -= p.fee; }
    p.sal = sal; p.exp = Lg.cur.year + yrs - 1;
    p.desig = desig || ''; p.market = false; p.faYears = 0; delete p.fee; p.yrsMLS = p.yrsMLS || 0;
    if (p.desig === 'DP' && (Lg.cur.dates.winOpen2 && Lg.date >= Lg.cur.dates.winOpen2 || Lg.cur.type === 'sprint' && Lg.date > '2027-07-01')) p.lateDP = true;
    if (p.desig === 'U22') p.u22Since = Lg.cur.year;
    League.moveTo(p, t.tid, `Signed by ${t.abbr} from ${from} (${U.money(sal)}, through ${p.exp})`);
    League.trans('sign', `${t.name} sign ${p.name} (${p.pos}, ${p.age}) from ${from}${desig ? ' as a ' + (desig === 'DP' ? 'Designated Player' : 'U22 Initiative player') : ''}.`, [t.tid]);
    Rules.autoAllocate(t, !League.isUser(t.tid));
  }
  // Release: the remaining guaranteed salary stays on the budget this season unless a buyout is used.
  function release(t, p, buyout) {
    const Lg = G.L;
    const b = Rules.budget(t); const row = b.rows.find(x => x.p.id === p.id);
    if (buyout) t.buyouts++;
    else if (row && row.charge > 0) t.dead.push({ pid: p.id, name: p.name, amount: row.charge });
    League.trans('release', `${t.name} ${buyout ? 'bought out' : 'waived'} ${p.name}.`, [t.tid]);
    p.desig = ''; p.exp = 0; p.lastClub = t.tid;
    League.moveTo(p, -1, `${buyout ? 'Bought out' : 'Waived'} by ${t.abbr}`);
    Rules.autoAllocate(t, !League.isUser(t.tid));
  }
  return { check, accepts, sign, release, interest, askFor };
})();

// ---------- AI clubs ----------
const AI = (function () {
  function wantsToKeep(p, t) {
    if (p.age >= 35) return p.ovr >= 70 && U.chance(0.4);
    const rank = playersOf(t.tid).filter(x => x.pos === p.pos && x.id !== p.id && x.ovr > p.ovr).length;
    return (p.ovr >= 64 || p.pot >= 70) && rank < 3 && U.chance(0.8);
  }
  function makeCompliant(t) {
    let guard = 0;
    Rules.autoAllocate(t, true);
    while (!Rules.isCompliant(t) && guard++ < 40) {
      const iss = Rules.compliance(t).filter(x => x.level === 'error');
      const b = Rules.budget(t);
      if (b.ar.all.length > G.L.rules.rosterMax || b.ar.senior.length > G.L.rules.seniorMax) {
        const yhg = b.ar.all.filter(p => p.hg && p.age <= 21 && !Rules.isPrime(p)).sort((a, c) => a.ovr - c.ovr)[0];
        if (yhg) { yhg.offRoster = true; continue; }
        const w = b.ar.all.filter(p => !Rules.isPrime(p)).sort((a, c) => (a.ovr + a.pot * .3) - (c.ovr + c.pot * .3))[0];
        if (w) { Contracts.release(t, w, true); continue; }
      }
      if (iss.some(x => /international/.test(x.text))) {
        const it = Rules.intl(t); const w = it.list.filter(p => !Rules.isPrime(p)).sort((a, c) => a.ovr - c.ovr)[0];
        if (w) { Contracts.release(t, w, true); continue; }
      }
      if (iss.some(x => /Designated Players/.test(x.text))) { const d = playersOf(t.tid).filter(p => p.desig === 'DP').sort((a, c) => a.ovr - c.ovr)[0]; if (d) d.desig = ''; Rules.autoAllocate(t, false); continue; }
      if (iss.some(x => /U22/.test(x.text))) { const d = playersOf(t.tid).filter(p => p.desig === 'U22').sort((a, c) => a.ovr - c.ovr)[0]; if (d) d.desig = ''; Rules.autoAllocate(t, false); continue; }
      // over budget: drop the worst value contract
      const worst = b.rows.filter(x => !Rules.isPrime(x.p)).sort((a, c) => (a.charge / Math.max(1, League.value(a.p))) - (c.charge / Math.max(1, League.value(c.p))))[0];
      const pick = b.rows.filter(x => !Rules.isPrime(x.p) && x.charge > G.L.rules.seniorMin).sort((a, c) => c.charge / League.value(c.p) - a.charge / League.value(a.p))[0];
      if (pick) { Contracts.release(t, pick.p, true); continue; }
      if (worst) { Contracts.release(t, worst.p, true); continue; }
      break;
    }
    // also keep a usable squad
    fillSquad(t, true);
  }

  function needs(t) {
    const ps = playersOf(t.tid).filter(p => !p.offRoster);
    const want = { GK: 3, CB: 5, LB: 2, RB: 2, DM: 2, CM: 4, AM: 2, LW: 2, RW: 2, ST: 3 };
    const out = [];
    for (const pos in want) { const have = ps.filter(p => p.pos === pos).length; if (have < want[pos]) out.push(pos); }
    return out;
  }

  // Keeps an AI squad at a workable size, Canadian quota included.
  function fillSquad(t, any) {
    const Lg = G.L, target = any ? 27 : 25;
    let guard = 0;
    const rostered = () => playersOf(t.tid).filter(p => !p.offRoster);
    // promote academy players first: they cost nothing against the budget
    for (const p of playersOf(t.tid).filter(p => p.offRoster).sort((a, b) => b.ovr - a.ovr)) {
      if (rostered().length >= target - 3) break;
      p.offRoster = false;
    }
    if (t.canadian) {
      let can = rostered().filter(p => p.nat === 'CAN').length;
      while (can < Lg.rules.canadianMinDomestic) {
        const fa = Object.values(Lg.players).filter(p => p.tid === -1 && p.nat === 'CAN').sort((a, b) => b.ovr - a.ovr)[0];
        if (fa && !Contracts.check(t, fa, Math.max(League.ask(fa), Lg.rules.seniorMin), '').length) Contracts.sign(t, fa, Math.max(League.ask(fa), Lg.rules.seniorMin), 2, '');
        else { const p = League.genPlayer({ age: U.ri(18, 21), ovr: U.gauss(56, 3), nat: 'CAN', hg: true, sal: Lg.rules.reserveMin, exp: Lg.cur.year + 2, tid: t.tid }); p.log.push({ d: Lg.date, t: `Signed a Homegrown contract with ${t.abbr}` }); League.reindex(); }
        can++;
      }
    }
    const tried = new Set();
    while (guard++ < 20 && rostered().length < target) {
      const nd = needs(t);
      let pool = Object.values(Lg.players).filter(p => p.tid === -1 && !tried.has(p.id) && p.ovr >= 50 && (!nd.length || nd.includes(p.pos)));
      if (!pool.length) pool = Object.values(Lg.players).filter(p => p.tid === -1 && !tried.has(p.id) && p.ovr >= 50);
      if (!pool.length) break;
      const p = pool.sort((a, b) => (b.ovr + (b.age < 26 ? 2 : 0)) - (a.ovr + (a.age < 26 ? 2 : 0)))[0];
      tried.add(p.id);
      const room = Rules.budget(t).room;
      let sal = Math.min(League.ask(p), Lg.rules.maxCharge);
      if (sal > room) sal = Math.max(p.age <= 24 ? Lg.rules.reserveMin : Lg.rules.seniorMin, Math.min(sal, room));
      if (!Contracts.accepts(p, t, sal, 1).ok && sal < League.ask(p) * 0.8) continue;
      if (Contracts.check(t, p, sal, '').length) continue;
      Contracts.sign(t, p, sal, U.ri(1, 2), '');
    }
  }

  function dailySignings(days) {
    const Lg = G.L;
    for (const t of Lg.teams) {
      if (League.isUser(t.tid) || !U.chance(Math.min(0.5, days * 0.02))) continue;
      // fill an open DP slot with a market player
      if (Rules.dpCount(t) < Rules.dpMax(t) && U.chance(0.35)) {
        const weak = Game.weakestStarter(t);
        const c = Market.list().filter(p => p.ovr >= 71 && p.age <= 31 && p.fee <= (t.cash || 0)).sort((a, b) => (b.ovr + (weak.includes(b.pos) ? 4 : 0)) - (a.ovr + (weak.includes(a.pos) ? 4 : 0)))[0];
        if (c) { const sal = Math.max(Lg.rules.maxCharge + 200000, League.ask(c)); if (!Contracts.check(t, c, sal, 'DP').length) { Contracts.sign(t, c, sal, U.ri(2, 4), 'DP'); continue; } }
      }
      if (Rules.u22Count(t) < Rules.u22Max(t) && U.chance(0.25)) {
        const c = Market.list().filter(p => p.age <= 22 && p.pot >= 72 && p.fee <= (t.cash || 0)).sort((a, b) => b.pot - a.pot)[0];
        if (c) { const sal = Math.min(Lg.rules.maxCharge, Math.max(League.ask(c), 300000)); if (!Contracts.check(t, c, sal, 'U22').length) { Contracts.sign(t, c, sal, U.ri(3, 4), 'U22'); continue; } }
      }
      // TAM-level upgrade at the weakest starting spot
      if (U.chance(0.2)) {
        const weak = Game.weakestStarter(t);
        const best = playersOf(t.tid).filter(p => weak.includes(p.pos)).sort((a, b) => b.ovr - a.ovr)[0];
        const c = Market.list().filter(p => weak.includes(p.pos) && p.ovr >= (best ? best.ovr + 3 : 62) && p.fee <= (t.cash || 0) * 0.6).sort((a, b) => b.ovr - a.ovr)[0];
        if (c) { const sal = Math.min(Lg.rules.tamCeiling, League.ask(c)); if (!Contracts.check(t, c, sal, '').length) { Contracts.sign(t, c, sal, U.ri(2, 3), ''); continue; } }
      }
      fillSquad(t, false);
    }
  }

  function windowClose() {
    // a few young MLS players are sold abroad each window
    const Lg = G.L;
    for (const t of Lg.teams) {
      if (League.isUser(t.tid)) continue;
      const cand = playersOf(t.tid).filter(p => p.age <= 25 && p.ovr >= 70 && !p.loan);
      if (cand.length && U.chance(0.12)) {
        const p = U.pick(cand); const fee = Math.round(League.value(p) * (1.4 + U.rand()) / 50000) * 50000;
        const conv = Math.min(fee, 3e6 - (t.gamFromSales || 0));
        t.gam += Math.max(0, conv); t.gamFromSales = (t.gamFromSales || 0) + Math.max(0, conv);
        League.trans('transfer', `${t.name} transfer ${p.name} abroad for a reported ${U.money(fee, true)}.`, [t.tid]);
        League.news('transfer', `${p.name} leaves ${t.name} in a ${U.money(fee, true)} transfer.`, [t.tid]);
        Contracts.release(t, p, true); p.tid = -3; p.market = false; p.abroad = 'Sold abroad'; League.reindex();
      }
    }
  }

  function offseason(t) {
    Rules.autoAllocate(t, true);
    for (const p of playersOf(t.tid).filter(p => p.offRoster && p.ovr >= 58)) if (playersOf(t.tid).filter(x => !x.offRoster).length < 28) p.offRoster = false;
    fillSquad(t, true);
    makeCompliant(t);
  }

  return { wantsToKeep, makeCompliant, dailySignings, windowClose, offseason, fillSquad, needs };
})();
