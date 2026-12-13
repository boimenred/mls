// Trades between MLS clubs: players, General Allocation Money, international
// roster slots and SuperDraft picks. Cash-for-player deals are not modelled.
const Trade = (function () {
  const SLOT_VALUE = 175000;
  const empty = () => ({ pids: [], gam: 0, intl: 0, picks: [] });

  function yrsLeft(p) { return Math.max(1, p.exp - G.L.cur.year + 1); }

  // Club strategy: contenders pay for today, rebuilders for tomorrow.
  function mode(t) {
    const Lg = G.L, S = Lg.cur;
    const c = Lg._modeCache;
    if (c && c.date === Lg.date && c.n === S.events.length) return c.m[t.tid];
    const m = {};
    const played = S.type === 'prologue' ? 0 : S.events.filter(e => e.kind === 'mls' && e.done).length;
    const strength = tt => { const ps = playersOf(tt.tid).filter(x => !x.offRoster).sort((a, b) => b.ovr - a.ovr).slice(0, 14); return U.sum(ps, x => x.ovr) / Math.max(1, ps.length); };
    for (const conf of ['E', 'W']) {
      let order;
      if (played >= 5) order = Season.table(S, conf).map(r => r.tid);
      else order = Lg.teams.filter(x => x.conf === conf).sort((a, b) => strength(b) - strength(a)).map(x => x.tid);
      order.forEach((tid, i) => m[tid] = i < 5 ? 'contend' : i >= 11 ? 'rebuild' : 'neutral');
    }
    Lg._modeCache = { date: Lg.date, n: S.events.length, m };
    return m[t.tid];
  }
  const W = { contend: [0.75, 0.25], neutral: [0.55, 0.45], rebuild: [0.3, 0.7] };
  const mv = o => 90000 * Math.pow(1.19, o - 58);

  // What a player is worth to club t: talent now and later, weighted by the
  // club's strategy, plus or minus the value of his contract.
  function valFor(p, t) {
    const md = mode(t) || 'neutral';
    const future = p.ovr + (p.pot - p.ovr) * U.clamp((26 - p.age) / 6, 0, 1) * 0.8 - Math.max(0, p.age - 29) * 1.4;
    let v = mv(p.ovr - Math.max(0, p.age - 30) * 0.6) * W[md][0] + mv(future) * W[md][1];
    if (p.pos === 'GK') v *= 0.75;
    const cap = G.L.rules.maxCharge * 1.5;
    const yrs = yrsLeft(p);
    const surplus = (Math.min(League.ask(p), cap) - Math.min(p.sal, cap)) * Math.min(yrs, 3) * 0.5;
    v += surplus;
    if (p.exp <= G.L.cur.year && (G.L.cur.phase === 'po' || md === 'rebuild')) v *= 0.6;
    if (p.inj > 60) v *= 0.7;
    return Math.max(15000, v * League.fit(p, t));
  }
  function pickVal(pk, t) {
    const base = { 1: 260000, 2: 80000, 3: 25000 }[pk.rd] || 10000;
    const md = t ? mode(t) : 'neutral';
    return base * Math.pow(0.85, Math.max(0, pk.yr - G.L.cur.year)) * (md === 'rebuild' ? 1.4 : md === 'contend' ? 0.7 : 1);
  }
  function sideVal(side, t, giving) {
    const Lg = G.L, md = mode(t);
    let v = side.gam * (md === 'rebuild' ? 1.1 : md === 'contend' ? 0.95 : 1) + side.intl * SLOT_VALUE;
    const top = playersOf(t.tid).slice().sort((a, b) => b.ovr - a.ovr).slice(0, 3).map(p => p.id);
    for (const id of side.pids) {
      const p = Lg.players[id];
      let x = valFor(p, t);
      if (giving && top.includes(id)) x *= 1.3;                       // stars cost extra
      if (giving && p.acq && p.acq > U.addDays(Lg.date, -45)) x *= 1.25; // just acquired him
      v += x;
    }
    for (const i of side.picks) v += pickVal(Lg.picks[i], t);
    return v;
  }

  // Applies (or undoes) the asset movement without logging.
  function move(offer, dir) {
    const Lg = G.L, A = Lg.teams[offer.a], B = Lg.teams[offer.b];
    for (const id of offer.give.pids) Lg.players[id].tid = dir > 0 ? B.tid : A.tid;
    for (const id of offer.get.pids) Lg.players[id].tid = dir > 0 ? A.tid : B.tid;
    A.gam += dir * (offer.get.gam - offer.give.gam); B.gam += dir * (offer.give.gam - offer.get.gam);
    A.intlSlots += dir * (offer.get.intl - offer.give.intl); B.intlSlots += dir * (offer.give.intl - offer.get.intl);
    League.reindex();
  }

  function validate(offer) {
    const Lg = G.L, A = Lg.teams[offer.a], B = Lg.teams[offer.b], errs = [];
    if (Lg.frozen && !Lg.godMode) errs.push('Trades are not allowed during the Roster Freeze.');
    if (!offer.give.pids.length && !offer.get.pids.length && !offer.give.gam && !offer.get.gam && !offer.give.intl && !offer.get.intl && !offer.give.picks.length && !offer.get.picks.length) errs.push('The trade is empty.');
    for (const [side, t] of [[offer.give, A], [offer.get, B]]) {
      for (const id of side.pids) { const p = Lg.players[id]; if (!p || p.tid !== t.tid) errs.push('A player is no longer with that club.'); else if (p.loan) errs.push(`${p.name} is on loan and cannot be traded.`); }
      const b = Rules.budget(t);
      if (side.gam > Math.max(0, b.gamLeft)) errs.push(`${t.name} only have ${U.money(Math.max(0, b.gamLeft))} of uncommitted GAM.`);
      if (side.intl > t.intlSlots) errs.push(`${t.name} do not have ${side.intl} international slots.`);
      for (const i of side.picks) if (Lg.picks[i].tid !== t.tid) errs.push('A draft pick is no longer owned by that club.');
    }
    if (errs.length) return errs;
    // check both rosters after the trade
    const inSeason = Lg.cur.dates.compliance && Lg.date >= Lg.cur.dates.compliance;
    const saveAlloc = [JSON.stringify(A.alloc), JSON.stringify(B.alloc)];
    move(offer, 1);
    for (const t of [A, B]) {
      const on = playersOf(t.tid).filter(p => !p.offRoster).length;
      if (on > Lg.rules.rosterMax) errs.push(`${t.name} would have ${on} rostered players (max ${Lg.rules.rosterMax}).`);
      if (Rules.dpCount(t) > Rules.dpMax(t)) errs.push(`${t.name} would have too many Designated Players.`);
      if (Rules.u22Count(t) > Rules.u22Max(t)) errs.push(`${t.name} would have too many U22 Initiative players.`);
      const it = Rules.intl(t);
      if (it.used > it.cap) errs.push(`${t.name} would need ${it.used} international slots and would only have ${it.cap}.`);
      if (inSeason) { const b = Rules.autoAllocate(t, false); if (b.total > Lg.rules.salaryBudget || b.rows.some(x => x.over)) errs.push(`${t.name} would be over the Salary Budget (${U.money(b.total)}).`); }
    }
    move(offer, -1);
    A.alloc = JSON.parse(saveAlloc[0]); B.alloc = JSON.parse(saveAlloc[1]);
    return errs;
  }

  // AI response from club b's point of view.
  function evaluate(offer) {
    const Lg = G.L, B = Lg.teams[offer.b];
    const gets = sideVal(offer.give, B, false), gives = sideVal(offer.get, B, true);
    const need = gives * 1.06 + 30000;
    const r = gets / need;
    const hint = r >= 1 ? 'They would accept this.' : r >= 0.9 ? 'Close. They want a little more.' : r >= 0.7 ? 'Not enough for them yet.' : 'Way off for them.';
    return { ok: gets >= need, gets, gives, gap: need - gets, ratio: r, hint, mode: mode(B) };
  }

  function execute(offer, forced) {
    const Lg = G.L, A = Lg.teams[offer.a], B = Lg.teams[offer.b];
    move(offer, 1);
    for (const i of offer.give.picks) Lg.picks[i].tid = B.tid;
    for (const i of offer.get.picks) Lg.picks[i].tid = A.tid;
    const desc = side => [...side.pids.map(id => Lg.players[id].name), side.gam ? U.money(side.gam, true) + ' GAM' : '', side.intl ? side.intl + ' international slot' + (side.intl > 1 ? 's' : '') : '',
      ...side.picks.map(i => `${Lg.picks[i].yr} SuperDraft R${Lg.picks[i].rd} pick (${Lg.teams[Lg.picks[i].orig].abbr})`)].filter(Boolean).join(', ') || 'nothing';
    for (const id of offer.give.pids) { const p = Lg.players[id]; p.offRoster = false; p.yrsClub = 0; p.acq = Lg.date; p.log.push({ d: Lg.date, t: `Traded from ${A.abbr} to ${B.abbr}` }); }
    for (const id of offer.get.pids) { const p = Lg.players[id]; p.offRoster = false; p.yrsClub = 0; p.acq = Lg.date; p.log.push({ d: Lg.date, t: `Traded from ${B.abbr} to ${A.abbr}` }); }
    for (const t of [A, B]) { t.tactics.lineup = null; Rules.autoAllocate(t, !League.isUser(t.tid)); }
    const text = `${A.name} trade ${desc(offer.give)} to ${B.name} for ${desc(offer.get)}.${forced ? ' (God Mode)' : ''}`;
    League.trans('trade', text, [A.tid, B.tid]);
    if (League.isUser(A.tid) || League.isUser(B.tid)) League.news('trade', text, [A.tid, B.tid]);
  }

  // Ask the AI what it would take: adds the smallest sufficient asset from club a.
  function balance(offer) {
    const Lg = G.L, A = Lg.teams[offer.a], B = Lg.teams[offer.b];
    let ev = evaluate(offer);
    if (ev.ok) return { text: `${B.name} would accept this.` };
    const gap = ev.gap;
    const avail = Math.max(0, Rules.budget(A).gamLeft) - offer.give.gam;
    if (avail >= gap && gap < 900000) { offer.give.gam += Math.ceil(gap / 25000) * 25000; return { text: `${B.name} would want ${U.money(Math.ceil(gap / 25000) * 25000)} more in GAM.` }; }
    const cands = playersOf(A.tid).filter(p => !offer.give.pids.includes(p.id) && !p.loan).map(p => ({ p, v: valFor(p, B) })).filter(x => x.v >= gap).sort((a, b) => a.v - b.v);
    if (cands.length) { offer.give.pids.push(cands[0].p.id); return { text: `${B.name} ask for ${cands[0].p.name} to be included.` }; }
    const pk = Lg.picks.map((p, i) => ({ p, i })).filter(x => x.p.tid === A.tid && !offer.give.picks.includes(x.i)).sort((a, b) => pickVal(b.p, B) - pickVal(a.p, B))[0];
    if (pk) { offer.give.picks.push(pk.i); return { text: `${B.name} want a draft pick added.` }; }
    return { text: `${B.name} can't find enough value on your side to make this work.` };
  }

  // Offers from AI clubs for a set of the user's players (trading block).
  function blockOffers(tid, pids) {
    const Lg = G.L, out = [];
    for (const B of Lg.teams) {
      if (B.tid === tid || League.isUser(B.tid)) continue;
      const give = { pids: pids.slice(), gam: 0, intl: 0, picks: [] };
      let worth = sideVal(give, B, false) / 1.08 - 30000;
      worth *= 0.88 + ((B.tid * 37 + pids[0]) % 20) / 100;   // clubs value the same player differently
      if (worth < 40000) continue;
      const get = { pids: [], gam: 0, intl: 0, picks: [] };
      const top = playersOf(B.tid).slice().sort((a, b) => b.ovr - a.ovr).slice(0, 4).map(p => p.id);
      let left = worth;
      const gam = Math.max(0, Rules.budget(B).gamLeft);
      const cashFirst = (B.tid + pids.length) % 3 === 0;
      if (cashFirst && gam > 100000) { get.gam = Math.min(gam, Math.floor(left * 0.9 / 25000) * 25000); left -= get.gam; }
      const cands = playersOf(B.tid).filter(p => !top.includes(p.id) && !p.loan && !Rules.isPrime(p)).map(p => ({ p, v: valFor(p, B) * 1.3 })).sort((a, b) => b.v - a.v);
      for (const c of cands) { if (left <= worth * 0.12) break; if (c.v <= left * 1.05) { get.pids.push(c.p.id); left -= c.v; } if (get.pids.length >= 2) break; }
      if (left > worth * 0.25 && gam - get.gam > 50000) { const add = Math.min(gam - get.gam, Math.ceil(left / 25000) * 25000); get.gam += add; left -= add; }
      if (!get.pids.length && !get.gam) continue;
      const offer = { a: tid, b: B.tid, give, get };
      if (validate(offer).length || !evaluate(offer).ok) continue;
      out.push(offer);
    }
    return out.sort((x, y) => sideVal(y.get, Lg.teams[tid], false) - sideVal(x.get, Lg.teams[tid], false)).slice(0, 6);
  }

  // An AI club comes to the user with an offer for a player it needs.
  function aiProposal() {
    const Lg = G.L;
    if (Lg.frozen) return null;
    const uid = U.pick(Lg.userTids), U0 = Lg.teams[uid];
    const ai = Lg.teams.filter(x => !League.isUser(x.tid));
    const B = U.pick(ai);
    const nd = AI.needs(B);
    const targets = playersOf(uid).filter(p => !p.loan && !p.offRoster && p.ovr >= 62 && (nd.includes(p.pos) || League.fit(p, B) >= 1.05) && !(Lg.offers || []).some(o => o.offer.give.pids.includes(p.id)));
    if (!targets.length) return null;
    const p = U.weighted(targets, x => Math.pow(1.15, x.ovr - 60));
    let list = blockOffers(uid, [p.id]);
    list = list.filter(o => o.b === B.tid).concat(list.filter(o => o.b !== B.tid));
    if (!list.length) return null;
    const B2 = Lg.teams[list[0].b];
    const o = { id: (Lg.nextOfferId = (Lg.nextOfferId || 0) + 1), date: Lg.date, expires: U.addDays(Lg.date, 10), offer: list[0] };
    (Lg.offers = Lg.offers || []).push(o);
    League.news('offer', `${B2.name} have made an offer for ${p.name}.`, [uid]);
    return o;
  }

  return { empty, mode, valFor, pickVal, validate, evaluate, execute, balance, blockOffers, aiProposal, SLOT_VALUE };
})();
