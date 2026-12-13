// Match engine. Every match, watched or not, is played minute by minute:
// possession, chances, shots with an xG value, saves, fouls, cards, corners,
// offsides, injuries and substitutions. Player ratings are worked out from the
// match events the way live-score apps do it, so they move during the game.
const Fmt0 = { dur: d => d >= 14 ? `${Math.round(d / 7)} weeks` : `${d} day${d === 1 ? '' : 's'}` };
const Match = (function () {
  const FORMS = {
    '4-3-3':   ['GK','LB','CB','CB','RB','DM','CM','CM','LW','RW','ST'],
    '4-2-3-1': ['GK','LB','CB','CB','RB','DM','DM','AM','LW','RW','ST'],
    '4-4-2':   ['GK','LB','CB','CB','RB','LW','CM','CM','RW','ST','ST'],
    '3-5-2':   ['GK','CB','CB','CB','LB','DM','CM','AM','RB','ST','ST'],
    '5-3-2':   ['GK','LB','CB','CB','CB','RB','DM','CM','CM','ST','ST'],
    '4-1-4-1': ['GK','LB','CB','CB','RB','DM','LW','CM','CM','RW','ST']
  };
  const NEAR = {
    GK: {}, CB: { DM: .9, LB: .86, RB: .86 }, LB: { RB: .9, LW: .85, CB: .85 }, RB: { LB: .9, RW: .85, CB: .85 },
    DM: { CM: .95, CB: .88 }, CM: { DM: .95, AM: .93 }, AM: { CM: .93, LW: .88, RW: .88, ST: .86 },
    LW: { RW: .94, AM: .88, ST: .85, LB: .78 }, RW: { LW: .94, AM: .88, ST: .85, RB: .78 }, ST: { LW: .87, RW: .87, AM: .86 }
  };
  const fam = (slot, pos) => slot === pos ? 1 : (slot === 'GK' || pos === 'GK') ? 0.35 : (NEAR[slot][pos] || 0.74);

  const ATT_W = { GK: 0, CB: .08, LB: .25, RB: .25, DM: .25, CM: .5, AM: .9, LW: .9, RW: .9, ST: 1 };
  const DEF_W = { GK: 1.6, CB: 1, LB: .75, RB: .75, DM: .8, CM: .45, AM: .15, LW: .12, RW: .12, ST: .05 };
  const MID_W = { GK: 0, CB: .2, LB: .4, RB: .4, DM: 1, CM: 1, AM: .8, LW: .5, RW: .5, ST: .25 };
  const SHOT_W = { GK: 0, CB: .06, LB: .05, RB: .05, DM: .08, CM: .13, AM: .22, LW: .24, RW: .24, ST: .3 };
  const KP_W = { GK: .005, CB: .03, LB: .11, RB: .11, DM: .07, CM: .16, AM: .26, LW: .22, RW: .22, ST: .12 };
  const PASS_W = { GK: .5, CB: 1.1, LB: .95, RB: .95, DM: 1.25, CM: 1.3, AM: 1, LW: .8, RW: .8, ST: .55 };
  const TKL_W = { GK: 0, CB: .9, LB: .8, RB: .8, DM: 1.2, CM: .8, AM: .4, LW: .35, RW: .35, ST: .25 };
  const CLR_W = { GK: .1, CB: 1.4, LB: .5, RB: .5, DM: .4, CM: .15, AM: .05, LW: .05, RW: .05, ST: .1 };
  const DRB_W = { GK: 0, CB: .05, LB: .3, RB: .3, DM: .2, CM: .4, AM: .9, LW: 1.2, RW: 1.2, ST: .6 };
  const FOUL_W = { GK: .05, CB: 1, LB: .8, RB: .8, DM: 1.2, CM: .9, AM: .6, LW: .5, RW: .5, ST: .7 };

  const MENT = { defensive: { att: 0.86, opp: 0.88, poss: -0.03 }, balanced: { att: 1, opp: 1, poss: 0 }, attacking: { att: 1.12, opp: 1.1, poss: 0.03 } };

  const available = (p, comp) => p.inj <= 0 && !((comp === 'mls' || comp === 'mlspo') && (p.susp > 0 || p.offRoster));

  // Condition (0-100) carries between matches; recent ratings give form.
  const condF = p => 0.86 + 0.14 * (p.cond == null ? 100 : p.cond) / 100;
  const formF = p => { const r = p.rf || []; if (!r.length) return 1; const a = U.sum(r) / r.length; return 1 + U.clamp(a - 6.6, -0.6, 0.8) * 0.025; };
  const eff = (p, slot) => p.ovr * fam(slot, p.pos) * condF(p) * formF(p);
  function autoXI(tid, form, comp) {
    const slots = FORMS[form] || FORMS['4-3-3'];
    const cup = comp !== 'mls' && comp !== 'mlspo';
    // AI rests tired players, and rotates more in cups
    const tired = p => p.pos !== 'GK' && (p.cond < (cup ? 80 : 68));
    let pool = playersOf(tid).filter(p => available(p, comp));
    if (!League.isUser(tid) || (G.L.teams[tid].tactics.rotate !== false)) { const rested = pool.filter(p => !tired(p)); if (rested.length >= 14) pool = rested; }
    const used = new Set(), xi = new Array(slots.length).fill(null);
    const order = slots.map((s, i) => i).sort((a, b) => (slots[a] === 'GK' ? -1 : 0) - (slots[b] === 'GK' ? -1 : 0));
    for (const i of order) {
      let best = null, bv = -1;
      for (const p of pool) { if (used.has(p.id)) continue; const v = eff(p, slots[i]); if (v > bv) { bv = v; best = p; } }
      if (best) { used.add(best.id); xi[i] = best.id; }
    }
    return xi;
  }
  function lineupFor(tid, comp) {
    const t = G.L.teams[tid];
    const form = FORMS[t.tactics.form] ? t.tactics.form : '4-3-3';
    let xi = t.tactics.lineup;
    if (!League.isUser(tid) || !xi || xi.length !== FORMS[form].length) xi = autoXI(tid, form, comp);
    else {
      const ok = new Set(), slots = FORMS[form];
      const rot = t.tactics.rotate !== false;
      xi = xi.map(id => { const p = id && G.L.players[id]; return p && p.tid === tid && available(p, comp) && !(rot && p.pos !== 'GK' && p.cond < 60) && !ok.has(id) ? (ok.add(id), id) : null; });
      for (let i = 0; i < xi.length; i++) if (xi[i] == null) {
        const c = playersOf(tid).filter(p => available(p, comp) && !xi.includes(p.id)).sort((a, b) => b.ovr * fam(slots[i], b.pos) - a.ovr * fam(slots[i], a.pos))[0];
        xi[i] = c ? c.id : null;
      }
    }
    const inXI = new Set(xi);
    const bench = playersOf(tid).filter(p => available(p, comp) && !inXI.has(p.id)).sort((a, b) => b.ovr - a.ovr).slice(0, G.L.rules.benchSize).map(p => p.id);
    return { form, xi, bench, slots: FORMS[form] };
  }
  function strength(lu) {
    let a = 0, aw = 0, d = 0, dw = 0, m = 0, mw = 0;
    lu.xi.forEach((id, i) => {
      const p = G.L.players[id]; const s = lu.slots[i];
      const r = p ? eff(p, s) : 35;
      a += r * ATT_W[s]; aw += ATT_W[s]; d += r * DEF_W[s]; dw += DEF_W[s]; m += r * MID_W[s]; mw += MID_W[s];
    });
    return { att: a / aw, def: d / dw, mid: m / mw };
  }

  // ---------------- live state ----------------
  function blankPS(slot) { return { slot, min: 0, on: 0, off: null, start: false, g: 0, a: 0, sh: 0, sot: 0, xg: 0, xa: 0, kp: 0, bcc: 0, bcm: 0, pas: 0, pasc: 0, tkl: 0, int: 0, clr: 0, drb: 0, dsp: 0, sav: 0, gc: 0, yc: 0, rc: 0, fls: 0, fld: 0, ofs: 0, err: 0, psv: 0, pms: 0, tch: 0, gfOn: 0, gaOn: 0 }; }
  function blankTS() { return { poss: 0, xg: 0, sh: 0, sot: 0, blk: 0, bc: 0, bcm: 0, cor: 0, fls: 0, yc: 0, rc: 0, offs: 0, pas: 0, pasc: 0, sav: 0, tkl: 0, int: 0, clr: 0, fk: 0, thr: 0 }; }

  function makeSide(id, comp) {
    if (typeof id === 'string') {
      const e = G.L.ext[id];
      return { ext: true, id, name: e.name, abbr: e.abbr, att: e.str, def: e.str, mid: e.str, gk: e.str, ment: 'balanced', on: [], bench: [], subs: 0 };
    }
    const t = G.L.teams[id];
    const lu = lineupFor(id, comp);
    const on = lu.xi.map((pid, i) => ({ pid, slot: lu.slots[i], idx: i })).filter(x => x.pid != null);
    return { ext: false, id, name: t.name, abbr: t.abbr, form: lu.form, ment: t.tactics.mentality || 'balanced', press: t.tactics.press || 'mid', tempo: t.tactics.tempo || 'normal', on, bench: lu.bench.slice(), subs: 0, subWin: 0, startXI: lu.xi.slice() };
  }

  function create(m) {
    const H = makeSide(m.home, m.comp), A = makeSide(m.away, m.comp);
    const S = { m, sides: [H, A], min: 0, sec: 0, period: 1, added: [U.ri(1, 4), U.ri(3, 8)], score: [0, 0], ev: [], ts: [blankTS(), blankTS()], ps: {}, mom: [], possTicks: [0, 0], done: false, needET: false, fat: {} };
    S.sides.forEach((s, si) => s.on.forEach(o => { S.ps[o.pid] = Object.assign(blankPS(o.slot), { start: true, side: si }); S.fat[o.pid] = (P(o.pid).cond || 100) / 100; }));
    // home advantage; altitude in Utah and Colorado is worth a little more
    const ht = typeof m.home === 'number' ? G.L.teams[m.home] : null;
    S.homeAdv = m.neutral ? 1 : ht && ['RSL', 'COL'].includes(ht.abbr) ? 1.18 : 1.14;
    S.altitude = !m.neutral && ht && ['RSL', 'COL'].includes(ht.abbr);
    recalc(S);
    S.ev.push({ min: 0, type: 'ko', text: `Kick-off at ${typeof m.home === 'number' && !m.neutral ? G.L.teams[m.home].stadium : 'a neutral venue'}.` });
    return S;
  }

  function recalc(S) {
    for (const s of S.sides) {
      if (s.ext) continue;
      const lu = { xi: s.on.map(o => o.pid), slots: s.on.map(o => o.slot) };
      // ten men: pad with a phantom weak slot so a red card hurts
      while (lu.xi.length < 11) { lu.xi.push(null); lu.slots.push('CM'); }
      const st = strength(lu);
      const fat = U.sum(s.on, o => S.fat[o.pid] || 1) / Math.max(1, s.on.length);
      s.att = st.att * (0.92 + 0.08 * fat); s.def = st.def * (0.94 + 0.06 * fat); s.mid = st.mid * (0.92 + 0.08 * fat);
      const gk = s.on.find(o => o.slot === 'GK'); const gp = gk && G.L.players[gk.pid];
      s.gk = gp ? (League.A(gp, 'div') + League.A(gp, 'ref') + gp.ovr) / 3 : 40;
      const outs = s.on.filter(o => o.slot !== 'GK').map(o => G.L.players[o.pid]);
      s.pace = outs.length ? U.sum(outs, p => League.A(p, 'pac')) / outs.length : 60;
      s.passQ = outs.length ? U.sum(outs, p => League.A(p, 'pas')) / outs.length : 60;
    }
  }

  const P = id => G.L.players[id];
  const nm = id => { const p = P(id); return p ? p.name : ''; };
  const sname = p => p.name.split(' ').slice(-1)[0];
  function pickOn(s, w, pow, exclude) {
    const pool = s.on.filter(o => o.pid !== exclude);
    if (!pool.length) return null;
    return U.weighted(pool, o => (w[o.slot] || .01) * Math.pow(P(o.pid).ovr / 70, pow || 1) + 0.0005);
  }
  function clock(S) {
    const base = S.period === 1 ? 45 : S.period === 2 ? 90 : S.period === 3 ? 105 : 120;
    return S.min > base ? `${base}+${S.min - base}` : `${S.min}`;
  }
  function addEv(S, e) { e.min = S.min; e.clock = clock(S); S.ev.push(e); return e; }

  // One minute of football.
  function step(S) {
    if (S.done) return;
    const m = S.m;
    // period boundaries
    const end1 = 45 + S.added[0], end2 = 90 + S.added[1];
    if (S.period === 1 && S.min >= end1) { S.period = 2; S.min = 45; addEv(S, { type: 'ht', text: `Half-time: ${S.sides[0].abbr} ${S.score[0]}–${S.score[1]} ${S.sides[1].abbr}.` }); return; }
    if (S.period === 2 && S.min >= end2) { return fullTime(S); }
    if (S.period === 3 && S.min >= 105) { S.period = 4; addEv(S, { type: 'ht', text: 'End of the first period of extra time.' }); return; }
    if (S.period === 4 && S.min >= 120) { return extraTimeOver(S); }
    S.min++;
    const [H, A] = S.sides;
    // possession
    const mh = MENT[H.ment] || MENT.balanced, ma = MENT[A.ment] || MENT.balanced;
    let pH = 0.5 + (H.mid - A.mid) * 0.012 + mh.poss - ma.poss + (m.neutral ? 0 : 0.02);
    const diff = S.score[0] - S.score[1];
    if (S.min > 60) pH += diff < 0 ? 0.05 : diff > 0 ? -0.05 : 0;
    pH = U.clamp(pH + U.gauss(0, 0.06), 0.25, 0.75);
    S.possTicks[0] += pH; S.possTicks[1] += 1 - pH;
    const poss = [pH, 1 - pH];
    let threat = [0, 0];
    for (let si = 0; si < 2; si++) {
      const s = S.sides[si], o = S.sides[1 - si];
      const ms = MENT[s.ment] || MENT.balanced, mo = MENT[o.ment] || MENT.balanced;
      const lead = si === 0 ? diff : -diff;
      const state = S.min > 70 ? (lead < 0 ? 1.28 : lead > 0 ? 0.84 : 1) : 1;
      const home = m.neutral ? 1 : si === 0 ? S.homeAdv : 2 - S.homeAdv;
      const red = s.on.length < 11 ? 0.75 : 1, oppRed = o.on.length < 11 ? 1.2 : 1;
      const PR = { high: [1.05, 1.03], mid: [1, 1], low: [0.95, 0.94] }, TP = { fast: 1.06, normal: 1, slow: 0.93 };
      const tac = (PR[s.press] || PR.mid)[0] * (PR[o.press] || PR.mid)[1] * (TP[s.tempo] || 1) * (TP[o.tempo] || 1);
      const rate = 0.106 * Math.pow(poss[si] / 0.5, 0.65) * Math.exp(0.05 * (s.att - o.def)) * ms.att * mo.opp * state * home * red * oppRed * tac;
      const shots = U.poisson(rate);
      for (let k = 0; k < shots; k++) threat[si] += shot(S, si);
      // team passing for the minute
      passing(S, si, poss[si]);
      // defensive actions by the other side
      if (U.chance(0.2 * poss[si] * 2)) duel(S, 1 - si, si);
      if (U.chance(0.13)) foul(S, si);
      if (U.chance(0.014 * poss[si] * 2)) corner(S, si);
      if (U.chance(0.022 * poss[si] * 2)) { S.ts[si].offs++; const o2 = pickOn(s, { ST: 1, LW: .5, RW: .5, AM: .2 }); if (o2 && S.ps[o2.pid]) S.ps[o2.pid].ofs++; }
      if (U.chance(0.00125)) injury(S, si);
      threat[si] += poss[si] * 0.02;
    }
    S.mom.push({ min: S.min, v: +(threat[0] - threat[1]).toFixed(3) });
    // minutes and fatigue
    for (let si = 0; si < 2; si++) {
      const s = S.sides[si];
      const pressCost = s.press === 'high' ? 1.25 : s.press === 'low' ? 0.85 : 1;
      const alt = S.altitude && si === 1 ? 1.15 : 1;
      for (const o of s.on) {
        const ps = S.ps[o.pid]; if (ps) ps.min++;
        const p = P(o.pid); if (!p) continue;
        const stamina = 1.15 - League.A(p, p.pos === 'GK' ? 'pos' : 'phy') / 200;
        const drain = o.slot === 'GK' ? 0.0008 : 0.0042 * stamina * pressCost * alt * (p.age >= 32 ? 1.1 : 1);
        S.fat[o.pid] = Math.max(0.5, (S.fat[o.pid] || 1) - drain);
      }
    }
    if (S.min % 5 === 0) recalc(S);
    aiSubs(S);
  }

  function passing(S, si, poss) {
    const s = S.sides[si];
    const n = Math.round(9.0 * poss + U.gauss(0, 1.2));
    if (n <= 0) return;
    const o = S.sides[1 - si];
    const q = s.ext ? s.mid : (s.passQ * 0.6 + s.mid * 0.4);
    const pressAdj = o.press === 'high' ? -0.03 : o.press === 'low' ? 0.02 : 0;
    const tempoAdj = s.tempo === 'fast' ? -0.02 : s.tempo === 'slow' ? 0.02 : 0;
    const acc = U.clamp(0.83 + (q - 68) * 0.006 + pressAdj + tempoAdj, 0.68, 0.94);
    S.ts[si].pas += n;
    let comp = 0;
    for (let i = 0; i < n; i++) {
      let ok;
      if (!s.ext) { const pk = pickOn(s, PASS_W, 0.5); ok = U.rand() < U.clamp(acc + (pk ? (League.A(P(pk.pid), 'pas') - q) * 0.004 : 0), 0.55, 0.97); if (pk) { const ps = S.ps[pk.pid]; ps.pas++; ps.tch++; if (ok) ps.pasc++; } }
      else ok = U.rand() < acc;
      if (ok) comp++;
    }
    S.ts[si].pasc += comp;
  }
  function duel(S, defSi, attSi) {
    const d = S.sides[defSi], a = S.sides[attSi];
    const r = U.rand();
    const dp = d.ext ? null : U.weighted(d.on, o => (TKL_W[o.slot] || .1) * Math.pow(League.A(P(o.pid), 'def') / 70, 1.5) + 0.001);
    const ap = a.ext ? null : U.weighted(a.on, o => (DRB_W[o.slot] || .1) * Math.pow(League.A(P(o.pid), 'dri') / 70, 1.5) + 0.001);
    const dq = dp ? League.A(P(dp.pid), 'def') : d.def, aq = ap ? League.A(P(ap.pid), 'dri') : a.att;
    if (r < 0.62) {
      // one-on-one duel: dribbler against defender
      if (U.chance(U.clamp(0.42 + (aq - dq) * 0.012, 0.15, 0.75))) { if (ap) S.ps[ap.pid].drb++; }
      else { S.ts[defSi].tkl++; if (dp) S.ps[dp.pid].tkl++; if (ap) S.ps[ap.pid].dsp++; }
    } else if (r < 0.86) { S.ts[defSi].int++; if (dp) S.ps[dp.pid].int++; }
    else { S.ts[defSi].clr++; if (!d.ext) { const o = pickOn(d, CLR_W, 1); if (o) S.ps[o.pid].clr++; } }
  }
  function foul(S, si) {
    // si is the side in possession; the other side commits
    const d = S.sides[1 - si], a = S.sides[si];
    S.ts[1 - si].fls++; S.ts[si].fk++;
    let offender = null;
    if (!d.ext) { offender = U.weighted(d.on, o => (FOUL_W[o.slot] || .3) * (S.ps[o.pid] && S.ps[o.pid].yc ? 0.3 : 1)); if (offender) S.ps[offender.pid].fls++; }
    if (!a.ext) { const v = pickOn(a, DRB_W, 1); if (v) S.ps[v.pid].fld++; }
    if (U.chance(0.155)) card(S, 1 - si, offender, false);
    else if (U.chance(0.0016)) card(S, 1 - si, offender, true);
    if (U.chance(0.013)) { shot(S, si, 'pen', offender && offender.pid); return; }
    if (U.chance(0.055)) shot(S, si, 'fk');
  }
  function corner(S, si) {
    S.ts[si].cor++;
    const d = S.sides[1 - si];
    if (U.chance(0.011) && !d.ext && d.on.length) {
      const og = U.weighted(d.on, o => ({ CB: 1, LB: .4, RB: .4, DM: .4, GK: .2 }[o.slot] || .1));
      ownGoal(S, si, og.pid); return;
    }
    if (U.chance(0.3)) shot(S, si, 'cor');
  }
  function ownGoal(S, si, pid) {
    const s = S.sides[si], o = S.sides[1 - si];
    S.score[si]++; S.ts[si].xg += 0.02;
    for (const x of s.on) if (S.ps[x.pid]) S.ps[x.pid].gfOn++;
    for (const x of o.on) if (S.ps[x.pid]) S.ps[x.pid].gaOn++;
    const gk = o.on.find(x => x.slot === 'GK'); if (gk) S.ps[gk.pid].gc++;
    if (S.ps[pid]) S.ps[pid].err++;
    addEv(S, { type: 'goal', og: true, side: si, pid, text: `Own goal: ${nm(pid)} turns the ball into his own net.`, score: S.score.slice() });
  }
  function card(S, si, o, straightRed) {
    const s = S.sides[si];
    if (s.ext || !o) { if (straightRed) S.ts[si].rc++; else S.ts[si].yc++; addEv(S, { type: straightRed ? 'rc' : 'yc', side: si, text: `${straightRed ? 'Red' : 'Yellow'} card for ${s.name}.` }); return; }
    const ps = S.ps[o.pid];
    if (!straightRed && ps.yc >= 1) straightRed = 'second';
    if (straightRed) {
      ps.rc++; if (straightRed === 'second') ps.yc++;
      S.ts[si].rc++;
      addEv(S, { type: 'rc', side: si, pid: o.pid, second: straightRed === 'second', text: straightRed === 'second' ? `Second yellow for ${nm(o.pid)}. ${s.abbr} are down to ${s.on.length - 1}.` : `Straight red card for ${nm(o.pid)} after a reckless challenge.` });
      ps.off = S.min; s.on = s.on.filter(x => x !== o); recalc(S);
    } else {
      ps.yc++; S.ts[si].yc++;
      addEv(S, { type: 'yc', side: si, pid: o.pid, text: `${nm(o.pid)} is booked.` });
    }
  }
  function injury(S, si) {
    const s = S.sides[si]; if (s.ext || !s.on.length) return;
    const pool = s.on.filter(x => x.slot !== 'GK');
    const o = (pool.length ? U.weighted(pool, x => (P(x.pid).injp || 1) * (1.6 - (S.fat[x.pid] || 1))) : s.on[0]);
    // [days min, days max, name, weight]
    const sev = U.weighted([[2, 6, 'Knock', 30], [10, 28, 'Hamstring strain', 22], [7, 21, 'Ankle sprain', 18], [12, 24, 'Calf strain', 12], [21, 56, 'Knee sprain', 8], [42, 70, 'Broken foot', 4], [200, 280, 'Torn ACL', 1.2]], x => x[3]);
    const e = addEv(S, { type: 'inj', side: si, pid: o.pid, sev: [U.ri(sev[0], sev[1]), sev[2]], text: `${nm(o.pid)} goes down and needs treatment (${sev[2].toLowerCase()}).` });
    sev[1] = sev[2];
    S.ps[o.pid].injured = e.sev;
    // forced change if possible
    if (s.subs < G.L.rules.subsAllowed && s.bench.length) doSub(S, si, o.pid, bestReplacement(S, si, o.slot), true);
    else { S.fat[o.pid] = 0.55; }
    return e;
  }
  function bestReplacement(S, si, slot) {
    const s = S.sides[si];
    const c = s.bench.map(id => P(id)).filter(p => p && (slot === 'GK' ? p.pos === 'GK' : p.pos !== 'GK')).sort((a, b) => b.ovr * fam(slot, b.pos) - a.ovr * fam(slot, a.pos))[0];
    return c ? c.id : null;
  }
  function doSub(S, si, offId, onId, forced) {
    const s = S.sides[si]; if (onId == null || s.subs >= G.L.rules.subsAllowed) return false;
    const o = s.on.find(x => x.pid === offId); if (!o) return false;
    s.bench = s.bench.filter(id => id !== onId);
    S.ps[offId].off = S.min;
    o.pid = onId;
    S.ps[onId] = Object.assign(blankPS(o.slot), { on: S.min, side: si });
    S.fat[onId] = 1;
    s.subs++;
    addEv(S, { type: 'sub', side: si, pid: onId, out: offId, text: `Substitution for ${s.abbr}: ${nm(onId)} on, ${nm(offId)} off${forced ? ' (injury)' : ''}.` });
    recalc(S);
    return true;
  }
  function aiSubs(S) {
    for (let si = 0; si < 2; si++) {
      const s = S.sides[si];
      if (s.ext || s.manual) continue;
      if (![58, 67, 76, 84].includes(S.min) && !(S.period >= 3 && S.min === 95)) continue;
      const n = S.min === 58 ? U.ri(0, 2) : S.min === 67 ? U.ri(1, 2) : U.ri(0, 2);
      for (let k = 0; k < n && s.subs < G.L.rules.subsAllowed && s.bench.length; k++) {
        const cand = s.on.filter(o => o.slot !== 'GK' && S.ps[o.pid].on === 0 || (o.slot !== 'GK' && S.ps[o.pid].on < S.min - 25))
          .sort((a, b) => (S.fat[a.pid] + rating(S, a.pid) * 0.05) - (S.fat[b.pid] + rating(S, b.pid) * 0.05));
        const off = cand[0]; if (!off) break;
        const on = bestReplacement(S, si, off.slot); if (on == null) break;
        doSub(S, si, off.pid, on);
      }
    }
  }

  const SHOT_TXT = {
    goal: ['{p} finishes {how}.', '{p} scores {how}.', '{p} buries it {how}.'],
    saved: ['{p} tries {how}, but {gk} saves.', '{gk} gets down to stop {p}\'s effort {how}.', 'Shot by {p} {how} is saved by {gk}.'],
    off: ['{p} shoots {how} and misses {miss}.', '{p} fires {how}, {miss}.', 'Attempt by {p} {how} goes {miss}.'],
    blk: ['{p}\'s shot {how} is blocked.', 'Effort from {p} {how} is blocked by a defender.']
  };
  const HOW = { fk: ['from a direct free kick'], cor: ['with a header from the corner'], far: ['from outside the box', 'from 25 yards', 'from distance'], mid: ['from the edge of the box', 'from the centre of the box', 'from a tight angle'], near: ['from close range', 'from six yards', 'with a header from close in'] };
  const MISS = ['just wide', 'over the bar', 'wide of the left post', 'high and wide', 'wide of the right post'];

  // Resolves one shot. Returns its threat (xG) for the momentum graph.
  function shot(S, si, kind, fouler) {
    const s = S.sides[si], o = S.sides[1 - si], ts = S.ts[si];
    const pen = kind === 'pen';
    let xg, dist;
    if (pen) { xg = 0.78; dist = 'pen'; }
    else if (kind === 'fk') { xg = 0.04 + U.rand() * 0.05; dist = 'fk'; }
    else if (kind === 'cor') { xg = 0.03 + U.rand() * 0.13; dist = 'cor'; }
    else {
      const r = U.rand();
      if (r < 0.68) { xg = 0.02 + U.rand() * 0.06; dist = 'far'; }
      else if (r < 0.91) { xg = 0.08 + U.rand() * 0.16; dist = 'mid'; }
      else { xg = 0.25 + U.rand() * 0.35; dist = 'near'; }
      xg *= Math.exp(0.02 * (s.att - o.def));
      xg = U.clamp(xg, 0.01, 0.9);
    }
    const big = xg >= 0.25 || pen;
    ts.sh++; ts.xg += xg; if (big) ts.bc++;
    let shooter = null, assister = null;
    if (!s.ext) {
      const A = (o2, k) => League.A(P(o2.pid), k);
      if (pen || kind === 'fk') shooter = s.on.slice().sort((a, b) => (A(b, 'sho') + A(b, 'pas') * (kind === 'fk' ? 0.6 : 0.2)) - (A(a, 'sho') + A(a, 'pas') * (kind === 'fk' ? 0.6 : 0.2)))[0];
      else if (kind === 'cor') shooter = U.weighted(s.on, x => ({ CB: 1, ST: 1, DM: .5, CM: .35, LB: .3, RB: .3, AM: .25, LW: .25, RW: .25, GK: 0 }[x.slot]) * Math.pow(A(x, x.slot === 'GK' ? 'pos' : 'phy') / 70, 2) + 0.0005);
      else shooter = U.weighted(s.on, x => (SHOT_W[x.slot] || .01) * Math.pow(A(x, x.slot === 'GK' ? 'kic' : 'sho') / 70, 1.15) + 0.0005);
      if (kind === 'cor') { const tk = s.on.slice().sort((a, b) => A(b, 'pas') - A(a, 'pas'))[0]; if (tk && tk !== shooter && U.chance(0.85)) assister = tk; }
      else if (!pen && kind !== 'fk' && U.chance(0.72)) assister = U.weighted(s.on.filter(x => x !== shooter), x => (KP_W[x.slot] || .01) * Math.pow(A(x, x.slot === 'GK' ? 'kic' : 'pas') / 70, 1.7) * Math.pow(A(x, x.slot === 'GK' ? 'kic' : 'dri') / 70, 0.5) + 0.0005);
      // pace on the break: quick attackers against slow back lines create better chances
      if (!pen && kind == null && !o.ext) xg = U.clamp(xg * Math.exp((s.pace - o.pace) * 0.006), 0.01, 0.9);
    }
    const sp = shooter && S.ps[shooter.pid];
    if (sp) { sp.sh++; sp.xg += xg; sp.tch++; }
    if (assister) { const ap = S.ps[assister.pid]; ap.kp++; ap.xa += xg; if (big) ap.bcc++; }
    // finishing quality vs goalkeeper
    const fin = shooter ? Math.pow((League.A(P(shooter.pid), kind === 'cor' ? 'phy' : 'sho') * 0.7 + P(shooter.pid).ovr * 0.3) / 70, 1.15) * (0.92 + 0.08 * (S.fat[shooter.pid] || 1)) : Math.pow(s.att / 70, 1.1);
    const gkq = Math.pow(68 / Math.max(45, o.gk), 0.9);
    const pg = U.clamp(xg * fin * gkq, 0.005, 0.95);
    const gkId = !o.ext && (o.on.find(x => x.slot === 'GK') || {}).pid;
    const tmpl = (k, extra) => U.pick(SHOT_TXT[k]).replace('{p}', shooter ? nm(shooter.pid) : s.name).replace('{gk}', gkId ? nm(gkId) : 'the goalkeeper').replace('{how}', U.pick(HOW[dist] || ['from the spot'])).replace('{miss}', U.pick(MISS));
    if (U.rand() < pg) {
      S.score[si]++; ts.sot++;
      if (sp) { sp.sot++; sp.g++; if (pen) sp.psv++; }
      if (assister) S.ps[assister.pid].a++;
      for (const x of s.on) if (S.ps[x.pid]) S.ps[x.pid].gfOn++;
      for (const x of o.on) if (S.ps[x.pid]) S.ps[x.pid].gaOn++;
      if (gkId) S.ps[gkId].gc++;
      if (!o.ext && U.chance(0.06)) { const e = pickOn(o, { CB: 1, DM: .6, GK: .5, LB: .5, RB: .5 }); if (e) S.ps[e.pid].err++; }
      const txt = pen ? `${shooter ? nm(shooter.pid) : s.name} converts the penalty${fouler ? ` after ${nm(fouler)} gave it away` : ''}.` : kind === 'fk' ? `${shooter ? nm(shooter.pid) : s.name} curls the free kick into the net!` : kind === 'cor' ? `${shooter ? nm(shooter.pid) : s.name} heads home from the corner${assister ? ` delivered by ${nm(assister.pid)}` : ''}.` : tmpl('goal') + (assister ? ` Assisted by ${nm(assister.pid)}.` : '');
      addEv(S, { type: 'goal', side: si, pid: shooter && shooter.pid, aid: assister && assister.pid, pen, setp: kind === 'fk' ? 'Free kick' : kind === 'cor' ? 'Header from a corner' : null, xg: +xg.toFixed(2), text: txt, score: S.score.slice() });
      return xg + 0.3;
    }
    if (pen) {
      const saved = U.chance(0.6);
      if (saved) { ts.sot++; if (gkId) { S.ps[gkId].sav++; S.ps[gkId].pms++; } S.ts[1 - si].sav++; }
      if (sp) { sp.bcm++; if (saved) sp.sot++; }
      addEv(S, { type: 'penmiss', side: si, pid: shooter && shooter.pid, text: saved ? `Penalty saved! ${gkId ? nm(gkId) : 'The goalkeeper'} denies ${shooter ? nm(shooter.pid) : s.name}.` : `${shooter ? nm(shooter.pid) : s.name} misses the penalty.` });
      return xg;
    }
    if (big && sp) sp.bcm++;
    if (big) ts.bcm++;
    const r = U.rand();
    let res, corn = false;
    if (r < 0.26) { res = 'saved'; ts.sot++; if (sp) sp.sot++; S.ts[1 - si].sav++; if (gkId) S.ps[gkId].sav++; corn = U.chance(0.45); }
    else if (r < 0.58) { res = 'blk'; ts.blk++; if (!o.ext) { const d = pickOn(o, CLR_W, 1); if (d) S.ps[d.pid].clr++; } corn = U.chance(0.55); }
    else res = 'off';
    if (big || dist !== 'far' || U.chance(0.25)) addEv(S, { type: 'shot', kind: res, side: si, pid: shooter && shooter.pid, big, xg: +xg.toFixed(2), text: tmpl(res) });
    if (corn && kind !== 'cor') corner(S, si); else if (corn) ts.cor++;
    return xg;
  }

  function fullTime(S) {
    const m = S.m;
    const level = () => m.agg ? (m.agg[0] + S.score[0] === m.agg[1] + S.score[1]) : S.score[0] === S.score[1];
    if (m.ko && level()) {
      if (m.ko === 'et') { S.period = 3; S.min = 90; S.et = true; addEv(S, { type: 'ht', text: 'Full-time. We go to extra time.' }); return; }
      return shootout(S);
    }
    finish(S);
  }
  function extraTimeOver(S) {
    const m = S.m;
    const level = m.agg ? (m.agg[0] + S.score[0] === m.agg[1] + S.score[1]) : S.score[0] === S.score[1];
    if (level) return shootout(S);
    finish(S);
  }
  function shootout(S) {
    addEv(S, { type: 'ht', text: 'Penalty shootout.' });
    const takers = S.sides.map(s => s.ext ? [] : s.on.slice().sort((a, b) => P(b.pid).ovr * (b.slot === 'GK' ? 0.3 : 1) - P(a.pid).ovr * (a.slot === 'GK' ? 0.3 : 1)).map(o => o.pid));
    const kq = si => { const s = S.sides[si]; return s.ext ? 0.75 : 0.71 + (s.att - 65) * 0.004; };
    const gk = si => { const s = S.sides[si]; return (s.gk - 65) * 0.003; };
    const sc = [0, 0], kicks = [];
    let n = 0;
    const kick = si => { const t = takers[si]; const pid = t.length ? t[n % t.length] : null; const ok = U.chance(kq(si) - gk(1 - si)); sc[si] += ok ? 1 : 0; kicks.push({ side: si, pid, ok }); };
    for (n = 0; n < 5; n++) {
      kick(0); if (sc[0] > sc[1] + (5 - n)) break; if (sc[1] > sc[0] + (5 - n - 1)) break;
      kick(1); if (sc[0] > sc[1] + (4 - n) || sc[1] > sc[0] + (4 - n)) break;
    }
    while (sc[0] === sc[1]) { kick(0); kick(1); n++; }
    S.pens = sc; S.kicks = kicks;
    kicks.forEach(k => S.ev.push({ min: S.min, clock: 'PEN', type: k.ok ? 'pengoal' : 'penfail', side: k.side, pid: k.pid, text: `${k.pid ? nm(k.pid) : S.sides[k.side].name} ${k.ok ? 'scores' : 'misses'}.` }));
    finish(S);
  }

  // FotMob-style rating from the player's match events.
  function rating(S, pid) {
    const x = S.ps[pid]; if (!x) return null;
    const p = P(pid); const slot = x.slot;
    const def = ['CB','LB','RB'].includes(slot), gk = slot === 'GK', att = ['ST','LW','RW','AM'].includes(slot);
    let r = 6.3;
    r += x.g * (def ? 1.2 : att ? 0.95 : 1.05);
    r += x.a * 0.65 + x.kp * 0.13 + x.bcc * 0.18;
    r += x.sot * 0.08 - Math.max(0, x.sh - x.sot) * 0.03 - x.bcm * 0.22;
    r += x.tkl * 0.07 + x.int * 0.06 + x.clr * (def ? 0.04 : 0.02) + x.drb * 0.06 - x.dsp * 0.035;
    r += x.pasc * 0.005 - (x.pas - x.pasc) * 0.012;
    r += x.fld * 0.03 - x.fls * 0.05 - x.yc * 0.3 - x.rc * 1.6 - x.err * 0.9 - x.ofs * 0.02;
    if (gk) r += x.sav * 0.28 + x.pms * 0.6 - x.gc * 0.32;
    else if (def) r -= x.gaOn * 0.12;
    r += (x.gfOn - x.gaOn) * 0.07;
    if (S.done && x.min >= 60 && x.gaOn === 0 && (gk || def)) r += gk ? 0.45 : 0.3;
    if (x.min < 15) r = 6.3 + (r - 6.3) * 0.6;
    return U.clamp(Math.round(r * 10) / 10, 3, 10);
  }

  // Writes the result, player stats, ratings, discipline and injuries.
  function finish(S) {
    if (S.done) return;
    S.done = true;
    const m = S.m;
    addEv(S, { type: 'ft', text: `Full-time: ${S.sides[0].name} ${S.score[0]}–${S.score[1]} ${S.sides[1].name}${S.pens ? ` (${S.pens[0]}–${S.pens[1]} on penalties)` : ''}.` });
    m.hg = S.score[0]; m.ag = S.score[1]; m.et = !!S.et; if (S.pens) m.pens = S.pens;
    const tot = S.possTicks[0] + S.possTicks[1];
    S.ts[0].poss = Math.round(S.possTicks[0] / tot * 100); S.ts[1].poss = 100 - S.ts[0].poss;
    m.ts = S.ts.map(t => Object.assign({}, t, { xg: +t.xg.toFixed(2) }));
    m.xg = [m.ts[0].xg, m.ts[1].xg];
    m.ev = S.ev.filter(e => ['goal','yc','rc','inj','sub','penmiss','pengoal','penfail'].includes(e.type)).map(e => ({ min: e.min, clock: e.clock, type: e.type, side: e.side, pid: e.pid, aid: e.aid, out: e.out, pen: e.pen, og: e.og, setp: e.setp, text: e.type === 'inj' ? e.sev[1] : undefined, second: e.second }));
    m.mom = S.mom.map(x => x.v);
    m.lu = S.sides.map((s, si) => s.ext ? null : { form: s.form, xi: s.startXI });
    m.ps = {};
    m.ratings = [{}, {}];
    for (const pid in S.ps) {
      const x = S.ps[pid]; const rt = rating(S, +pid);
      x.rt = rt; m.ratings[x.side][pid] = rt;
      m.ps[pid] = { s: x.side, sl: x.slot, st: x.start ? 1 : 0, on: x.on, off: x.off, min: x.min, g: x.g, a: x.a, sh: x.sh, sot: x.sot, kp: x.kp, pas: x.pas, pasc: x.pasc, tkl: x.tkl, int: x.int, sav: x.sav, yc: x.yc, rc: x.rc, xg: +x.xg.toFixed(2), rt };
    }
    let best = null; for (const pid in S.ps) if (!best || S.ps[pid].rt > S.ps[best].rt) best = pid;
    m.potm = best ? +best : null;
    m.played = true;
    record(S);
  }

  function statBucket(p, sid, comp) {
    const k = comp === 'mls' ? 'mls' : comp === 'mlspo' ? 'po' : 'cup';
    const s = p.stats[sid] || (p.stats[sid] = {});
    const b = s[k] || (s[k] = { gp: 0, gs: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0, cs: 0, ga: 0, rt: 0, tid: p.tid });
    for (const f of ['sh','sot','kp','pas','pasc','tkl','int','sav','xg','xa','potm','drb']) if (b[f] == null) b[f] = 0;
    return b;
  }
  function record(S) {
    const sid = G.L.cur.id, m = S.m;
    for (const pidS in S.ps) {
      const x = S.ps[pidS], p = P(+pidS); if (!p) continue;
      const st = statBucket(p, sid, m.comp);
      st.tid = S.sides[x.side].id;
      st.gp++; if (x.start) st.gs++; st.min += x.min;
      st.g += x.g; st.a += x.a; st.yc += x.yc; st.rc += x.rc; st.rt += x.rt;
      st.sh += x.sh; st.sot += x.sot; st.kp += x.kp; st.pas += x.pas; st.pasc += x.pasc; st.tkl += x.tkl; st.int += x.int; st.sav += x.sav; st.xg += x.xg; st.xa += x.xa; st.drb += x.drb;
      if (m.potm === +pidS) st.potm++;
      if (x.slot === 'GK') { st.ga += x.gc; if (x.gaOn === 0 && x.min >= 60) st.cs++; }
      else if (['CB','LB','RB'].includes(x.slot) && x.gaOn === 0 && x.min >= 60) st.cs++;
      // discipline carries into the league
      if (m.comp === 'mls') { if (x.yc && !x.rc) { p.yc = (p.yc || 0) + 1; if (p.yc % G.L.rules.yellowAccum === 0) p.susp += 1; } }
      if (x.rc && (m.comp === 'mls' || m.comp === 'mlspo')) p.susp += U.chance(0.25) ? 2 : 1;
      if (x.injured) {
        const [days, what] = x.injured;
        p.inj = Math.max(p.inj, Math.round(days * (0.8 + (p.injp || 1) * 0.2))); p.injName = what;
        if (League.isUser(st.tid) && p.inj >= 7) League.news('injury', `${p.name} (${G.L.teams[st.tid].abbr}) is out ${Fmt0.dur(p.inj)} with a ${what.toLowerCase()}.`, [st.tid]);
      }
      // condition and form
      if (x.min > 0) {
        const phy = League.A(p, p.pos === 'GK' ? 'pos' : 'phy');
        const drop = x.slot === 'GK' ? x.min / 90 * 8 : x.min / 90 * (27 + (70 - phy) * 0.18 + (p.age >= 31 ? 3 : 0)) * (S.altitude && x.side === 1 ? 1.12 : 1);
        p.cond = U.clamp(Math.round(Math.min(p.cond == null ? 100 : p.cond, (S.fat[pidS] || 1) * 100 + 20) - drop * 0.45), 35, 100);
        p.rf = (p.rf || []).concat([x.rt]).slice(-6);
      }
      if (x.g >= 3) League.news('milestone', `Hat-trick for ${p.name}: ${x.g} goals for ${S.sides[x.side].name} against ${S.sides[1 - x.side].name}.`, [S.sides[x.side].id].filter(v => typeof v === 'number'));
    }
    // team season stats
    S.sides.forEach((s, si) => {
      if (s.ext) return;
      const t = G.L.teams[s.id];
      const tsAll = t.seasonStats || (t.seasonStats = {});
      const b = tsAll[sid] || (tsAll[sid] = { gp: 0, poss: 0, xg: 0, xga: 0, sh: 0, sot: 0, sha: 0, cor: 0, fls: 0, yc: 0, rc: 0, pas: 0, pasc: 0, gf: 0, ga: 0, cs: 0, bc: 0 });
      const me = S.ts[si], op = S.ts[1 - si];
      b.gp++; b.poss += me.poss; b.xg += me.xg; b.xga += op.xg; b.sh += me.sh; b.sot += me.sot; b.sha += op.sh; b.cor += me.cor; b.fls += me.fls; b.yc += me.yc; b.rc += me.rc; b.pas += me.pas; b.pasc += me.pasc; b.bc += me.bc;
      b.gf += S.score[si]; b.ga += S.score[1 - si]; if (S.score[1 - si] === 0) b.cs++;
    });
  }

  // Instant simulation used for every match nobody is watching.
  function play(m) {
    const S = create(m);
    let guard = 0;
    while (!S.done && guard++ < 400) step(S);
    return m;
  }

  function snapshot(tid) {
    const ps = playersOf(tid);
    return { susp: ps.filter(p => p.susp > 0).map(p => p.id), inj: ps.filter(p => p.inj > 0).map(p => p.id) };
  }
  function afterMatch(before, comp) {
    if (comp === 'mls' || comp === 'mlspo') for (const id of before.susp) { const p = G.L.players[id]; if (p && p.susp > 0) p.susp--; }
  }

  return { eff, condF, formF, FORMS, MENT, play, create, step, finish, rating, doSub, recalc, autoXI, lineupFor, strength, fam, available, afterMatch, snapshot, statBucket, clock };
})();
