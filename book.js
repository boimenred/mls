// Prediction market with play money, priced like Kalshi: every contract is a
// yes/no question that pays $1 if it happens. Prices come from the game's own
// models (match Poisson, season Monte Carlo) with a 1¢ spread on each side.
const Book = (function () {
  const L = () => G.L;
  const START = 1000;
  function st() {
    const Lg = L();
    if (!Lg.book) Lg.book = { bal: START, pos: [], done: [], hist: {}, nextId: 1 };
    return Lg.book;
  }

  // ---------- team goal rates ----------
  // Squad strength blended with season xG-ish output, cached per day.
  function rates() {
    const Lg = L(), S = Lg.cur, key = S.id + Lg.date;
    if (Lg._rates && Lg._rates.key === key) return Lg._rates.v;
    const tab = S.type === 'prologue' ? [] : Season.table(S);
    const v = {};
    for (const t of Lg.teams) {
      const s = Match.strength(Match.lineupFor(t.tid, 'mls'));
      const r = tab.find(x => x.tid === t.tid);
      const w = r ? Math.min(0.55, r.gp / 30) : 0;
      v[t.tid] = {
        a: (1 - w) * Math.exp((s.att - 65) * 0.05) + (r && r.gp ? w * (r.gf / r.gp) / 1.45 : 0),
        d: (1 - w) * Math.exp((65 - s.def) * 0.05) + (r && r.gp ? w * (r.ga / r.gp) / 1.45 : 0),
        q: (s.att + s.def + s.mid) / 3
      };
    }
    Lg._rates = { key, v };
    return v;
  }

  // ---------- match model ----------
  const pois = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
  function matchProbs(m) {
    const r = rates(); const h = r[m.home], a = r[m.away];
    if (!h || !a) return null;
    let lh = 1.5 * h.a * a.d, la = 1.22 * a.a * h.d, gh = 0, ga = 0, live = false;
    const lv = G.live && G.live.mid === m.id && !G.live.S.done ? G.live.S : null;
    if (lv) {
      const left = Math.max(0, (93 - Math.min(lv.min, 93)) / 93);
      lh *= left; la *= left; gh = lv.score[0]; ga = lv.score[1]; live = true;
      const reds = side => G.live.S.ev.filter(e => e.type === 'red' && e.side === side).length;
      lh *= Math.pow(0.7, reds(0)) * Math.pow(1.15, reds(1)); la *= Math.pow(0.7, reds(1)) * Math.pow(1.15, reds(0));
    }
    let H = 0, D = 0, A = 0, O = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const p = pois(i, lh) * pois(j, la), x = gh + i, y = ga + j;
      if (x > y) H += p; else if (x === y) D += p; else A += p;
      if (x + y > 2.5) O += p;
    }
    const n = H + D + A;
    H /= n; D /= n; A /= n;
    // knockout: a draw goes to extra time / penalties, roughly a coin flip tilted to the stronger side
    const tilt = 0.5 + Math.max(-0.12, Math.min(0.12, (h.q - a.q) * 0.01));
    return { H, D, A, O, W: H + D * tilt, X: A + D * (1 - tilt), live, lh, la };
  }

  // ---------- season markets ----------
  function shieldProbs() { const o = Views.odds(); if (!o) return null; const v = {}; for (const k in o) v[k] = o[k].shield; return v; }
  function cupProbs() {
    const Lg = L(), S = Lg.cur, r = rates();
    if (S.type === 'prologue') return null;
    const c = S.comps.mlspo;
    if (c && c.champion != null) return null;
    let base = {};
    if (S.phase === 'po' && c && Object.keys(c.seed || {}).length) {
      const out = new Set(); c.rounds.forEach(rd => rd.ties.forEach(t => { if (t.loser != null) out.add(t.loser); }));
      for (const tid in c.seed) if (!out.has(+tid)) base[tid] = 1;
    } else {
      const o = Views.odds();
      if (o) for (const k in o) base[k] = o[k].po;
      else if (S.phase === 'pre') for (const t of Lg.teams) base[t.tid] = 0.55;
      else return null;
    }
    let sum = 0;
    for (const k in base) { base[k] *= Math.exp((r[k].q - 63) * 0.22); sum += base[k]; }
    for (const k in base) base[k] /= sum;
    return base;
  }
  // Player awards: simulate the rest of the season from each player's rates.
  function awardProbs() {
    const Lg = L(), S = Lg.cur;
    if (S.type === 'prologue' || S.phase !== 'reg') return null;
    const key = S.id + Lg.date;
    if (Lg._aw && Lg._aw.key === key) return Lg._aw.v;
    const tab = Season.table(S), gpOf = {}; tab.forEach(r => gpOf[r.tid] = r.gp);
    const games = S.type === 'sprint' ? 14 : 34;
    const rows = [];
    for (const p of Object.values(Lg.players)) {
      if (p.tid < 0) continue;
      const s = p.stats[S.id] && p.stats[S.id].mls; if (!s || !s.gp) continue;
      const left = Math.max(0, games - (gpOf[p.tid] || 0));
      // early-season numbers regress toward what's normal for the player
      const xgRate = (s.xg || 0) / s.gp, prior = xgRate * 0.7 + 0.03;
      const avg = s.rt / s.gp, pAvg = 6.55 + (p.ovr - 65) * 0.035;
      rows.push({ p, s, left, gr: (s.g + (s.xg || 0) + prior * 8) / (2 * s.gp + 8), ar: (s.a + 0.08 * 6) / (s.gp + 6), avg, fut: (avg * s.gp + pAvg * 6) / (s.gp + 6), play: Math.min(1, s.gp / Math.max(1, gpOf[p.tid] || 1)) });
    }
    if (rows.length < 20) return null;
    const minGp = S.type === 'sprint' ? 8 : 20;
    const bootPool = rows.sort((a, b) => (b.s.g + b.gr * b.left * b.play) - (a.s.g + a.gr * a.left * a.play)).slice(0, 25);
    const proj = x => { const nl = x.left * x.play, n = x.s.gp + nl; return 2 * (x.avg * x.s.gp + x.fut * nl) / n + (x.s.g + x.gr * nl) * 0.12 + (x.s.a + x.ar * nl) * 0.08; };
    const mvpPool = rows.slice().sort((a, b) => proj(b) - proj(a)).slice(0, 30);
    const N = 500, boot = {}, mvp = {};
    const rp = l => { let k = 0, p = 1, e = Math.exp(-l); do { k++; p *= Math.random(); } while (p > e); return k - 1; };
    for (let i = 0; i < N; i++) {
      let best = -1, who = [];
      for (const x of bootPool) { const g = x.s.g + rp(x.gr * x.left * x.play); if (g > best) { best = g; who = [x]; } else if (g === best) who.push(x); }
      for (const x of who) boot[x.p.id] = (boot[x.p.id] || 0) + 1 / who.length;
      let bm = -1e9, wm = null;
      for (const x of mvpPool) {
        const gpEnd = x.s.gp + Math.round(x.left * x.play); if (gpEnd < minGp) continue;
        const g = x.s.g + rp(x.gr * x.left * x.play), a = x.s.a + rp(x.ar * x.left * x.play);
        const nl = Math.round(x.left * x.play), futAvg = nl ? x.fut + U.gauss(0, 0.7 / Math.sqrt(nl)) : 0;
        const avg = (x.avg * x.s.gp + futAvg * nl) / (x.s.gp + nl);
        const sc = avg * 2 + g * 0.12 + a * 0.08;
        if (sc > bm) { bm = sc; wm = x; }
      }
      if (wm) mvp[wm.p.id] = (mvp[wm.p.id] || 0) + 1;
    }
    for (const k in boot) boot[k] /= N; for (const k in mvp) mvp[k] /= N;
    const v = { boot, mvp };
    Lg._aw = { key, v };
    return v;
  }

  // ---------- market catalogue ----------
  // A key identifies one yes/no contract.
  //   m:<mid>:H|D|A|O|W|X   match result / over 2.5 / to win incl. ET & pens
  //   shield:<sid>:<tid>    cup:<sid>:<tid>    mvp:<sid>:<pid>    boot:<sid>:<pid>
  function prob(key) {
    const [k, a, b] = key.split(':');
    if (k === 'm') { const m = L().matches[a]; if (!m || m.played) return null; const pr = matchProbs(m); return pr ? pr[b] : null; }
    if (a !== L().cur.id) return null;
    const src = k === 'shield' ? shieldProbs() : k === 'cup' ? cupProbs() : (awardProbs() || {})[k];
    if (!src) return null;
    return src[b] || 0;
  }
  const clamp = p => Math.min(0.99, Math.max(0.01, p));
  // cents; yes and no asks add up to 101-102¢ (the spread)
  function quote(key, pr) {
    const p = pr != null ? pr : prob(key); if (p == null) return null;
    const c = Math.round(clamp(p) * 100);
    const yes = Math.min(99, Math.max(1, c + 1)), no = Math.min(99, Math.max(1, 100 - c + 1));
    return { p, yes, no, yesBid: Math.max(1, yes - 2), noBid: Math.max(1, no - 2) };
  }
  function label(key) {
    const Lg = L(), [k, a, b] = key.split(':');
    if (k === 'm') {
      const m = Lg.matches[a]; if (!m) return { title: 'Match', q: '' };
      const hn = Season.name(m.home), an = Season.name(m.away);
      const title = `${hn} vs ${an}`;
      const q = { H: `${hn} win`, D: 'Draw', A: `${an} win`, O: 'Over 2.5 goals', W: `${hn} advance`, X: `${an} advance` }[b];
      return { title, q, date: m.date };
    }
    const nm = k === 'shield' || k === 'cup' ? Season.name(+b) : (Lg.players[b] || { name: 'Player' }).name;
    const what = { shield: "Supporters' Shield", cup: 'MLS Cup', mvp: 'Landon Donovan MVP', boot: 'Golden Boot' }[k];
    return { title: what, q: `${nm} wins the ${what}` };
  }

  // Lists open markets for the UI.
  function matchMarkets(days) {
    const Lg = L(), lim = U.addDays(Lg.date, days || 8);
    const S = Lg.cur;
    // build upcoming knockout rounds early so they can be traded, once the rounds before them are finished
    for (const e of S.events) {
      if (e.done || e.kind !== 'ko' || e.built || e.date > lim) continue;
      if (S.events.some(x => !x.done && x !== e && x.comp === e.comp && x.date <= e.date)) continue;
      if (G.live) continue;
      try { const ms = Season.koFixtures(S, e); if (ms && ms.length) { e.mids = ms.map(m => m.id); e.built = true; } } catch (err) { }
    }
    return S.events.filter(e => !e.done && e.mids && e.date <= lim).flatMap(e => e.mids.map(id => Lg.matches[id]))
      .filter(m => m && !m.played && Season.isMLS(m.home) && Season.isMLS(m.away))
      .map(m => {
        const pr = matchProbs(m); if (!pr) return null;
        const ko = m.comp !== 'mls';
        return { m, ko, pr, rows: (ko ? ['W', 'X'] : ['H', 'D', 'A', 'O']).map(o => ({ key: `m:${m.id}:${o}`, q: quote(null, pr[o]), o })) };
      }).filter(Boolean);
  }
  function futures() {
    const S = L().cur, out = [];
    const add = (k, src, title, rows) => { if (!src) return; const keys = Object.keys(src).filter(x => src[x] > 0.002).sort((a, b) => src[b] - src[a]).slice(0, rows || 12); if (keys.length) out.push({ k, title, rows: keys.map(x => ({ key: `${k}:${S.id}:${x}`, id: +x, q: quote(null, src[x]) })) }); };
    add('cup', cupProbs(), `MLS Cup ${S.year}`);
    add('shield', shieldProbs(), "Supporters' Shield");
    const aw = awardProbs();
    if (aw) { add('mvp', aw.mvp, 'Landon Donovan MVP', 10); add('boot', aw.boot, 'Golden Boot', 10); }
    return out;
  }

  // ---------- trading ----------
  function buy(key, side, qty) {
    const b = st(), q = quote(key); qty = Math.floor(qty);
    if (!q) return { err: 'This market is closed.' };
    if (!(qty > 0)) return { err: 'Enter how many contracts to buy.' };
    const px = side === 'yes' ? q.yes : q.no, cost = px * qty / 100;
    if (cost > b.bal + 1e-9) return { err: `That costs $${cost.toFixed(2)}; you have $${b.bal.toFixed(2)}.` };
    b.bal = +(b.bal - cost).toFixed(2);
    let pos = b.pos.find(x => x.key === key && x.side === side);
    if (!pos) { pos = { id: b.nextId++, key, side, qty: 0, cost: 0, opened: L().date }; b.pos.push(pos); }
    pos.qty += qty; pos.cost = +(pos.cost + cost).toFixed(2);
    return { ok: true, cost, px };
  }
  function sell(id, qty) {
    const b = st(), pos = b.pos.find(x => x.id === id); if (!pos) return { err: 'Position not found.' };
    const q = quote(pos.key); if (!q) return { err: 'This market is closed and waiting to settle.' };
    qty = Math.min(pos.qty, Math.floor(qty || pos.qty));
    const px = pos.side === 'yes' ? q.yesBid : q.noBid, got = px * qty / 100;
    const basis = pos.cost * qty / pos.qty;
    b.bal = +(b.bal + got).toFixed(2);
    b.done.unshift({ key: pos.key, side: pos.side, qty, cost: +basis.toFixed(2), paid: +got.toFixed(2), how: 'sold', date: L().date });
    pos.qty -= qty; pos.cost = +(pos.cost - basis).toFixed(2);
    if (pos.qty <= 0) b.pos = b.pos.filter(x => x !== pos);
    return { ok: true, got, px };
  }
  function value(pos) { const q = quote(pos.key); return q ? (pos.side === 'yes' ? q.yesBid : q.noBid) * pos.qty / 100 : null; }

  // ---------- settlement ----------
  function outcome(key) {
    const Lg = L(), [k, a, b] = key.split(':');
    if (k === 'm') {
      const m = Lg.matches[a]; if (!m) return 'void';
      if (!m.played) return null;
      if (b === 'O') return m.hg + m.ag > 2.5;
      if (b === 'W' || b === 'X') { const w = Season.winnerOf(m); return w == null ? 'void' : (b === 'W' ? w === m.home : w === m.away); }
      const r = m.et && m.reg ? m.reg : [m.hg, m.ag];
      return b === 'H' ? r[0] > r[1] : b === 'A' ? r[1] > r[0] : r[0] === r[1];
    }
    const S = Lg.cur.id === a ? Lg.cur : null;
    const hist = Lg.history.find(x => x.sid === a);
    if (k === 'shield') {
      if (S && S.phase === 'reg') return null;
      const champ = S ? Season.table(S)[0].tid : hist && hist.table ? hist.table.E.concat(hist.table.W).sort((x, y) => y[6] - x[6] || y[1] - x[1])[0][0] : null;
      return champ == null ? 'void' : champ === +b;
    }
    if (k === 'cup') {
      const c = S ? S.comps.mlspo : null;
      const champ = c ? c.champion : hist && hist.comps && hist.comps.mlspo ? hist.comps.mlspo.champion : undefined;
      if (champ == null) return S ? null : 'void';
      return champ === +b;
    }
    const aw = S ? S.awards : hist && hist.awards;
    if (!aw) return S ? null : 'void';
    return aw[k] ? aw[k].pid === +b : 'void';
  }
  function settle() {
    const Lg = L(); if (!Lg.book || !Lg.book.pos.length) return;
    const b = Lg.book;
    for (const pos of b.pos.slice()) {
      const o = outcome(pos.key); if (o === null) continue;
      const lb = label(pos.key);
      let paid = 0, how;
      if (o === 'void') { paid = pos.cost; how = 'void'; }
      else { const win = pos.side === 'yes' ? o : !o; paid = win ? pos.qty : 0; how = win ? 'won' : 'lost'; }
      b.bal = +(b.bal + paid).toFixed(2);
      b.done.unshift({ key: pos.key, side: pos.side, qty: pos.qty, cost: pos.cost, paid, how, date: Lg.date });
      b.pos = b.pos.filter(x => x !== pos);
      if (how === 'won') League.news('book', `Your ${pos.side.toUpperCase()} on “${lb.q}” paid $${paid.toFixed(2)} (+$${(paid - pos.cost).toFixed(2)}).`, []);
    }
    if (b.done.length > 300) b.done.length = 300;
  }
  // Daily price history for futures, used for the little charts.
  function record() {
    const Lg = L(), b = st();
    for (const f of futures()) for (const r of f.rows) {
      const h = b.hist[r.key] || (b.hist[r.key] = []);
      const c = Math.round(clamp(r.q.p) * 100);
      if (!h.length || h[h.length - 1][0] !== Lg.date) h.push([Lg.date, c]); else h[h.length - 1][1] = c;
      if (h.length > 60) h.shift();
    }
    for (const k in b.hist) if (k.split(':')[1] !== Lg.cur.id && !k.startsWith('m:')) delete b.hist[k];
  }
  function reset() { const Lg = L(); Lg.book = { bal: START, pos: [], done: [], hist: {}, nextId: 1 }; }

  return { st, quote, prob, label, matchProbs, matchMarkets, futures, buy, sell, value, settle, record, reset, START };
})();
