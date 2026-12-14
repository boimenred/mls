// Page views. Each returns HTML for <main>; App wires events by data-act.
const UI = { sort: {}, tab: {}, trade: null, filter: {}, block: { pids: [], offers: null }, mcTab: 'facts' };
const h = U.esc;

const Fmt = (function () {
  const L = () => G.L;
  function contrast(hex) { const c = (hex || '#000').replace('#', ''); const r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff'; }
  function crest(id, size) {
    if (id == null) return '';
    if (typeof id === 'string') { const e = L().ext[id]; return `<span class="crest ${size || ''}" style="background:#80868b;color:#fff" title="${h(e.name)}">${h(e.abbr.replace(/\d/g, ''))}</span>`; }
    const t = L().teams[id];
    return `<span class="crest ${size || ''}" style="background:${t.c1};color:${contrast(t.c1)};box-shadow:inset 0 0 0 2px ${t.c2}" title="${h(t.name)}">${h(t.abbr)}</span>`;
  }
  function team(id, short) {
    if (id == null) return '<span class="dim">TBD</span>';
    if (typeof id === 'string') { const e = L().ext[id]; return `<span class="tm">${crest(id, 'sm')}${h(short ? e.abbr : e.name)}</span>`; }
    const t = L().teams[id];
    return `<a class="tm" href="#team-${t.tid}">${crest(id, 'sm')}${h(short ? t.abbr : t.name)}</a>`;
  }
  const player = (p, face) => p ? `<a class="pname" href="#player-${p.id}">${face ? Face.html(p) : ''}${h(p.name)}</a>` : '<span class="dim">—</span>';
  const ovr = o => `<span class="ovr ${o >= 75 ? 'o5' : o >= 70 ? 'o4' : o >= 64 ? 'o3' : o >= 58 ? 'o2' : 'o1'}">${o}</span>`;
  const pos = p => `<span class="pos ${p}">${p}</span>`;
  const rt = r => r == null ? '' : `<span class="rt ${r >= 9 ? 'r9' : r >= 7 ? 'r7' : r >= 6 ? 'r6' : 'r5'}">${(+r).toFixed(1)}</span>`;
  function tags(p) {
    const t = p.tid >= 0 ? L().teams[p.tid] : null;
    let s = '';
    if (p.desig) s += `<span class="tag ${p.desig}" title="${p.desig === 'DP' ? 'Designated Player' : 'U22 Initiative'}">${p.desig}</span>`;
    if (p.hg) s += '<span class="tag HG" title="Homegrown">HG</span>';
    if (p.ga) s += '<span class="tag GA" title="Generation adidas">GA</span>';
    if (p.loan) s += '<span class="tag" title="On loan from another club">Loan</span>';
    if (t && Rules.isIntl(p, t)) s += '<span class="tag INT" title="Uses an international slot">Intl</span>';
    if (p.offRoster) s += '<span class="tag" title="Off-roster Homegrown">Off</span>';
    if (p.inj > 0) s += `<span class="tag" style="color:var(--bad)" title="${h(p.injName)}, ${Fmt0.dur(p.inj)}">Inj ${p.inj >= 14 ? Math.round(p.inj / 7) + 'w' : p.inj + 'd'}</span>`;
    if (p.susp > 0) s += '<span class="tag" style="color:var(--warn)" title="Suspended">Susp</span>';
    return s;
  }
  const form = arr => `<span class="form">${arr.map(r => `<span class="f${r}">${r}</span>`).join('')}</span>`;
  function res(m, tid) {
    if (!m.played) return '<span class="dim">—</span>';
    const us = m.home === tid ? m.hg : m.ag, them = m.home === tid ? m.ag : m.hg;
    let r = us > them ? 'W' : us < them ? 'L' : 'D', extra = '';
    if (m.pens) { const pu = m.home === tid ? m.pens[0] : m.pens[1], pt = m.home === tid ? m.pens[1] : m.pens[0]; r = pu > pt ? 'W' : 'L'; extra = ` (${pu}–${pt} p)`; }
    else if (m.et) extra = ' aet';
    return `<a href="#match-${m.id}" class="${r}">${r} ${us}–${them}${extra}</a>`;
  }
  const score = m => m.played ? `<a href="#match-${m.id}">${m.hg}–${m.ag}${m.pens ? ` (${m.pens[0]}–${m.pens[1]} p)` : m.et ? ' aet' : ''}</a>` : '<span class="dim">v</span>';
  const compName = k => Season.COMP[k] || k;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  return { crest, team, player, ovr, pos, rt, tags, form, res, score, compName, contrast, pct };
})();

function table(id, cols, rows, opts = {}) {
  const st = UI.sort[id] || opts.sort || {};
  if (st.k) {
    const c = cols.find(c => c.k === st.k);
    if (c && c.v) rows = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); return (x > y ? 1 : x < y ? -1 : 0) * (st.d === 'asc' ? 1 : -1); });
  }
  if (opts.limit) rows = rows.slice(0, opts.limit);
  const head = cols.map(c => `<th class="${c.n ? 'n ' : ''}${c.v ? 's ' : ''}${st.k === c.k ? st.d : ''}" ${c.v ? `data-act="sort" data-t="${id}" data-k="${c.k}"` : ''} ${c.t ? `title="${h(c.t)}"` : ''}>${c.l}</th>`).join('');
  const body = rows.map((r, i) => `<tr class="${opts.rowCls ? opts.rowCls(r, i) : ''}">${cols.map(c => `<td class="${c.n ? 'n ' : ''}${c.cls || ''}">${c.r ? c.r(r, i) : h(c.v(r))}</td>`).join('')}</tr>`).join('');
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length}" class="empty">${opts.empty || 'Nothing here yet.'}</td></tr>`}</tbody></table></div>`;
}

// Derived attribute profile for the player page. Seeded so it never changes.
const ATTR_NAMES = { pac: 'Pace', sho: 'Shooting', pas: 'Passing', dri: 'Dribbling', def: 'Defending', phy: 'Physical', div: 'Diving', han: 'Handling', kic: 'Kicking', ref: 'Reflexes', spd: 'Speed', pos: 'Positioning' };
function attributes(p) {
  if (p.attr) return Object.keys(p.attr).map(k => [ATTR_NAMES[k] || k, p.attr[k]]);
  let s = 0; for (const c of p.name) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { s = (s * 1103515245 + 12345) >>> 0; return (s % 1000) / 1000; };
  const o = p.ovr;
  const prof = {
    GK: [['Diving', 1], ['Handling', 0.98], ['Kicking', 0.9], ['Reflexes', 1.02], ['Positioning', 1], ['Speed', 0.7]],
    CB: [['Pace', 0.88], ['Passing', 0.85], ['Tackling', 1.06], ['Marking', 1.05], ['Heading', 1.04], ['Strength', 1.03]],
    LB: [['Pace', 1.04], ['Crossing', 0.98], ['Tackling', 0.98], ['Stamina', 1.04], ['Passing', 0.92], ['Dribbling', 0.9]],
    RB: [['Pace', 1.04], ['Crossing', 0.98], ['Tackling', 0.98], ['Stamina', 1.04], ['Passing', 0.92], ['Dribbling', 0.9]],
    DM: [['Tackling', 1.04], ['Passing', 1], ['Vision', 0.93], ['Positioning', 1.04], ['Stamina', 1.02], ['Strength', 0.98]],
    CM: [['Passing', 1.04], ['Vision', 1], ['Stamina', 1.03], ['Dribbling', 0.95], ['Tackling', 0.92], ['Shooting', 0.88]],
    AM: [['Vision', 1.06], ['Passing', 1.04], ['Dribbling', 1.03], ['Shooting', 0.97], ['Pace', 0.92], ['Tackling', 0.6]],
    LW: [['Pace', 1.06], ['Dribbling', 1.05], ['Crossing', 0.98], ['Shooting', 0.95], ['Passing', 0.93], ['Tackling', 0.55]],
    RW: [['Pace', 1.06], ['Dribbling', 1.05], ['Crossing', 0.98], ['Shooting', 0.95], ['Passing', 0.93], ['Tackling', 0.55]],
    ST: [['Finishing', 1.07], ['Positioning', 1.04], ['Heading', 0.96], ['Pace', 0.97], ['Strength', 0.98], ['Passing', 0.84]]
  }[p.pos] || [];
  return prof.map(([k, f]) => {
    let v = o * f + (rnd() - 0.5) * 8;
    if (/Pace|Speed|Stamina/.test(k)) v -= Math.max(0, p.age - 29) * 1.6;
    return [k, U.clamp(Math.round(v), 25, 95)];
  });
}

const Views = (function () {
  const L = () => G.L;
  const me = () => League.userTid();
  const T = () => L().teams[me()];
  const sid = () => L().cur.id;

  function userMatches(tid, all) {
    return Object.values(L().matches).filter(m => (all || m.sid === sid()) && (m.home === tid || m.away === tid)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);
  }
  const stage = m => m.comp === 'mls' ? `Matchday ${m.round}` : m.stage || '';
  function seasonLine(tid) {
    const S = L().cur, t = L().teams[tid];
    if (S.type === 'prologue') { const r = t.rec2026; return { txt: `2026: ${r.w}-${r.d}-${r.l}, ${r.pts} pts, ${U.ord(r.pos)} in the ${t.conf === 'E' ? 'East' : 'West'}`, pos: r.pos, pts: r.pts }; }
    const tb = Season.table(null, t.conf); const i = tb.findIndex(r => r.tid === tid); const r = tb[i];
    return { txt: `${r.w}-${r.d}-${r.l}, ${r.pts} pts, ${U.ord(i + 1)} in the ${t.conf === 'E' ? 'Eastern' : 'Western'} Conference`, pos: i + 1, pts: r.pts };
  }
  function seasonTot(p, s) {
    const x = p.stats[s || sid()]; const r = { gp: 0, gs: 0, min: 0, g: 0, a: 0, rt: 0, sh: 0, sot: 0, kp: 0, pas: 0, pasc: 0, tkl: 0, int: 0, sav: 0, cs: 0, yc: 0, rc: 0, xg: 0, xa: 0, potm: 0 };
    if (!x) return r;
    for (const k in x) for (const f in r) r[f] += x[k][f] || 0;
    r.avg = r.gp ? r.rt / r.gp : 0;
    return r;
  }
  const pageHead = (title, sub, acts, crestId) => `<div class="ph">${crestId != null ? Fmt.crest(crestId, 'lg') : ''}<div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;

  // ---------------- dashboard ----------------
  const cond = p => { const c = Math.round(p.cond == null ? 100 : p.cond); return `<span class="${c < 70 ? 'err' : c < 85 ? 'wrn' : ''}" title="Match fitness">${c}%</span>`; };
  const morale = p => { const m = p.morale == null ? 65 : p.morale; const [t, c] = m >= 80 ? ['Delighted', 'ok'] : m >= 62 ? ['Content', ''] : m >= 40 ? ['Restless', 'wrn'] : ['Unhappy', 'err']; return `<span class="${c}" title="${Math.round(m)}/100">${t}</span>`; };
  const formDots = p => (p.rf && p.rf.length) ? p.rf.map(r => Fmt.rt(r)).join(' ') : '<span class="dim">—</span>';

  // Playoff odds: Monte Carlo over the rest of the regular season.
  // Each club gets a goal rate from squad strength blended with its xG so far.
  function odds() {
    const Lg = L(), S = Lg.cur;
    if (S.type === 'prologue' || S.phase !== 'reg') return null;
    const key = S.id + Lg.date;
    if (UI._odds && UI._odds.key === key) return UI._odds.v;
    const ms = S.events.filter(e => e.kind === 'mls').flatMap(e => e.mids).map(id => Lg.matches[id]).filter(Boolean);
    const left = ms.filter(m => !m.played);
    const base = Season.table(S);
    const str = {}, played = {};
    for (const t of Lg.teams) {
      const s = Match.strength(Match.lineupFor(t.tid, 'mls'));
      const r = base.find(x => x.tid === t.tid);
      played[t.tid] = r.gp;
      const w = Math.min(0.6, r.gp / 30);
      str[t.tid] = { a: (1 - w) * Math.exp((s.att - 65) * 0.05) + w * (r.gf / Math.max(1, r.gp)) / 1.45, d: (1 - w) * Math.exp((65 - s.def) * 0.05) + w * (r.ga / Math.max(1, r.gp)) / 1.45 };
    }
    const N = 400, cut = S.type === 'sprint' ? 8 : 9;
    const cnt = {}; Lg.teams.forEach(t => cnt[t.tid] = { po: 0, top: 0, shield: 0, pts: 0 });
    const rng = U.rng ? U.rng(7) : Math.random;
    const pois = l => { let k = 0, p = 1, e = Math.exp(-l); do { k++; p *= rng(); } while (p > e); return k - 1; };
    for (let i = 0; i < N; i++) {
      const pts = {}, gd = {};
      base.forEach(r => { pts[r.tid] = r.pts; gd[r.tid] = r.gd; });
      for (const m of left) {
        const hg = pois(1.55 * str[m.home].a * str[m.away].d), ag = pois(1.3 * str[m.away].a * str[m.home].d);
        if (hg > ag) pts[m.home] += 3; else if (ag > hg) pts[m.away] += 3; else { pts[m.home]++; pts[m.away]++; }
        gd[m.home] += hg - ag; gd[m.away] += ag - hg;
      }
      const ord = tids => tids.sort((a, b) => pts[b] - pts[a] || gd[b] - gd[a] || rng() - 0.5);
      for (const c of ['E', 'W']) ord(Lg.teams.filter(t => t.conf === c).map(t => t.tid)).forEach((tid, k) => { if (k < cut) cnt[tid].po++; if (k === 0) cnt[tid].top++; });
      cnt[ord(Lg.teams.map(t => t.tid))[0]].shield++;
      for (const t of Lg.teams) cnt[t.tid].pts += pts[t.tid];
    }
    const v = {}; for (const tid in cnt) v[tid] = { po: cnt[tid].po / N, top: cnt[tid].top / N, shield: cnt[tid].shield / N, pts: cnt[tid].pts / N };
    UI._odds = { key, v };
    return v;
  }
  const pctTxt = x => x >= 0.995 ? '>99%' : x <= 0.005 ? (x > 0 ? '<1%' : '—') : Math.round(x * 100) + '%';

  function home() {
    const t = T(), tid = t.tid, S = L().cur;
    const ms = userMatches(tid);
    const next = ms.find(m => !m.played);
    const last = ms.filter(m => m.played).slice(-6).reverse();
    const errs = Rules.compliance(t).filter(x => x.level === 'error');
    const b = Rules.budget(t), it = Rules.intl(t);
    const line = seasonLine(tid);
    const conf = S.type === 'prologue' ? null : Season.table(null, t.conf);
    const ps = playersOf(tid);
    const tops = (f, n) => ps.map(p => ({ p, s: seasonTot(p) })).filter(x => x.s.gp).sort((a, c) => f(c.s) - f(a.s)).slice(0, n || 3);
    const nextEv = Game.nextEvent();
    const myNews = L().news.filter(n => !n.tids.length || n.tids.includes(tid)).slice(0, 10);
    const expiring = ps.filter(p => p.exp <= S.year && !p.resign && !p.loan);
    const inj = ps.filter(p => p.inj > 0 || p.susp > 0);
    const opp = next && (next.home === tid ? next.away : next.home);
    return `${pageHead(h(t.name), `${h(line.txt)} · ${h(t.coach)} · ${h(t.stadium)}`, '', tid)}
    <div class="links"><a href="#roster">Roster</a><a href="#tactics">Lineup</a><a href="#schedule">Schedule</a><a href="#cap">Cap &amp; compliance</a><a href="#resign">Re-sign players</a><a href="#freeagents">Free agents</a><a href="#teamstats">Team stats</a></div>
    ${G.live ? `<div class="alert info"><b>Match in progress.</b> <a href="#live">Return to the live match</a></div>` : ''}
    ${(() => { const sg = Tasks.suggested().filter(x => x.tid == null || x.tid === tid); return sg.length ? `<section class="todo-list"><h2>To do</h2><div class="box">${sg.map(x => `<a class="tdi" href="${x.href}"><b>${h(x.title)}</b>${x.text ? `<span>${h(x.text)}</span>` : ''}<i>›</i></a>`).join('')}</div></section>` : ''; })()}
    ${(() => { const o = odds(); return o ? `<div class="alert"><b>Projection:</b> ${Math.round(o[tid].pts)} points · playoffs ${pctTxt(o[tid].po)} · conference top seed ${pctTxt(o[tid].top)} · Supporters' Shield ${pctTxt(o[tid].shield)}</div>` : ''; })()}
    ${errs.length ? `<div class="alert err"><b>Not roster compliant:</b> ${h(errs[0].text)} <a href="#cap">Fix it</a></div>` : ''}
    <div class="cols c21">
      <div>
        <section><h2>Next match</h2>
          ${next ? `<div class="box"><div class="in row" style="gap:14px">
            ${Fmt.crest(opp, 'lg')}<div><div style="font-weight:700;font-size:16px">${next.home === tid ? 'vs' : '@'} ${h(Season.name(opp))}</div>
            <div class="note">${U.fmtDate(next.date, true)} · ${h(Fmt.compName(next.comp))} · ${h(stage(next))}</div></div>
            <span class="spacer"></span><button class="btn go" data-act="play" data-m="live">Watch live</button><button class="btn" data-act="play" data-m="tomatch">Sim to match</button></div></div>`
            : `<div class="box"><div class="in note">No fixture scheduled yet. ${nextEv ? 'Next on the calendar: ' + h(nextEv.label) + ', ' + U.shortDate(nextEv.date) + '.' : ''}</div></div>`}
        </section>
        <section><h2>Recent results <small><a href="#schedule">Full schedule</a></small></h2>
          ${table('h-last', [
            { k: 'd', l: 'Date', r: m => U.shortDate(m.date) },
            { k: 'c', l: 'Comp', r: m => h(Fmt.compName(m.comp)) },
            { k: 'o', l: 'Opponent', r: m => (m.home === tid ? 'vs ' : '@ ') + Fmt.team(m.home === tid ? m.away : m.home) },
            { k: 'r', l: 'Result', r: m => Fmt.res(m, tid) },
            { k: 'p', l: 'Player of the match', r: m => m.potm && L().players[m.potm] ? Fmt.player(L().players[m.potm]) + ' ' + Fmt.rt(m.ratings && (m.ratings[0][m.potm] || m.ratings[1][m.potm])) : '' }
          ], last, { empty: 'No matches played yet this season.' })}
        </section>
        <section><h2>News <small><a href="#transactions">All transactions</a></small></h2>
          <div class="box"><ul class="plain">${myNews.map(n => `<li><span class="d">${U.shortDate(n.d)}</span> ${h(n.text)}</li>`).join('') || '<li class="empty">Quiet so far.</li>'}</ul></div></section>
      </div>
      <div>
        <section><h2>${t.conf === 'E' ? 'Eastern' : 'Western'} Conference <small><a href="#standings">Standings</a></small></h2>
          ${conf ? table('h-conf', [
            { k: 'p', l: '#', r: (r, i) => i + 1 }, { k: 't', l: 'Club', r: r => Fmt.team(r.tid, true) },
            { k: 'gp', l: 'GP', n: 1, r: r => r.gp }, { k: 'gd', l: 'GD', n: 1, r: r => (r.gd > 0 ? '+' : '') + r.gd }, { k: 'pts', l: 'Pts', n: 1, r: r => `<b>${r.pts}</b>` }, { k: 'f', l: 'Form', r: r => Fmt.form(r.form) }
          ], conf, { rowCls: (r, i) => (r.tid === tid ? 'me ' : '') + (i === (S.type === 'sprint' ? 7 : 8) ? 'line' : '') })
          : `<div class="box"><div class="in note">The 2027 Sprint Season starts February 20, 2027. The final 2026 tables are on the <a href="#standings">Standings</a> page.</div></div>`}
        </section>
        <section><h2>Club status</h2><div class="box"><div class="in"><dl class="kv">
          <dt>Roster</dt><dd>${b.ar.all.length}/${L().rules.rosterMax} (${b.ar.senior.length} senior)</dd>
          <dt>Budget room</dt><dd class="${b.room < 0 ? 'err' : ''}">${U.money(b.room, true)}</dd>
          <dt>GAM available</dt><dd>${U.money(Math.max(0, b.gamLeft), true)}</dd>
          <dt>Intl slots</dt><dd>${it.used} of ${it.cap} used</dd>
          <dt>DP / U22</dt><dd>${Rules.dpCount(t)}/${Rules.dpMax(t)} · ${Rules.u22Count(t)}/${Rules.u22Max(t)}</dd>
          <dt>Unavailable</dt><dd>${inj.length ? inj.map(p => Fmt.player(p)).join(', ') : 'None'}</dd>
          <dt>Expiring deals</dt><dd>${expiring.length ? `<a href="#resign">${expiring.length} to resolve</a>` : 'None'}</dd>
        </dl></div></div></section>
        ${S.type !== 'prologue' ? `<section><h2>Team leaders</h2><div class="box"><div class="in"><dl class="kv">
          <dt>Goals</dt><dd>${tops(s => s.g, 1).map(x => `${Fmt.player(x.p)} ${x.s.g}`).join('') || '—'}</dd>
          <dt>Assists</dt><dd>${tops(s => s.a, 1).map(x => `${Fmt.player(x.p)} ${x.s.a}`).join('') || '—'}</dd>
          <dt>Avg rating</dt><dd>${tops(s => s.gp >= 3 ? s.avg : 0, 1).map(x => `${Fmt.player(x.p)} ${Fmt.rt(x.s.avg)}`).join('') || '—'}</dd>
        </dl></div></div></section>` : ''}
      </div>
    </div>`;
  }

  // ---------------- roster ----------------
  function rosterTable(tid, editable) {
    const t = L().teams[tid];
    const b = Rules.budget(t);
    const slot = p => p.offRoster ? 'Off' : b.ar.A.includes(p) ? 'Supp' : b.ar.B.includes(p) ? 'Supp' : 'Senior';
    const charge = p => { const r = b.rows.find(x => x.p === p); return r ? r.charge : 0; };
    const S = L().cur;
    return table('roster-' + tid, [
      { k: 'num', l: '#', n: 1, v: p => p.num || 99, r: p => p.num || '' },
      { k: 'name', l: 'Name', v: p => p.name, r: p => Fmt.player(p, true) },
      { k: 'pos', l: 'Pos', v: p => League.POS.indexOf(p.pos), r: p => Fmt.pos(p.pos) },
      { k: 'age', l: 'Age', n: 1, v: p => p.age },
      { k: 'nat', l: 'Nat', v: p => p.nat },
      { k: 'ovr', l: 'Ovr', n: 1, v: p => p.ovr, r: p => Fmt.ovr(p.ovr) },
      { k: 'pot', l: 'Pot', n: 1, v: p => p.pot },
      { k: 'cnd', l: 'Cond', n: 1, v: p => p.cond, r: p => p.inj > 0 ? `<span class="err">${p.inj >= 14 ? Math.round(p.inj / 7) + 'w' : p.inj + 'd'}</span>` : cond(p) },
      { k: 'mor', l: 'Morale', v: p => p.morale, r: p => morale(p) },
      { k: 'tag', l: 'Status', v: p => (p.desig || 'z') + (p.hg ? 'H' : ''), r: p => Fmt.tags(p) },
      { k: 'slot', l: 'Slot', v: slot, r: p => `<span class="dim">${slot(p)}</span>` },
      { k: 'sal', l: 'Salary', n: 1, v: p => p.sal, r: p => U.money(p.sal, true) + (p.salSrc === 'R' ? '' : '<span class="dim" title="Estimate">*</span>') },
      { k: 'chg', l: 'Cap hit', n: 1, v: charge, r: p => p.offRoster || !b.ar.senior.includes(p) ? '<span class="dim">—</span>' : U.money(charge(p), true) },
      { k: 'exp', l: 'Thru', n: 1, v: p => p.exp, r: p => (p.resign ? `<span class="ok" title="Extension agreed">${p.resign.exp}</span>` : p.exp <= S.year ? `<span class="wrn">${p.exp}</span>` : p.exp) + (p.opt ? '<span class="dim" title="Club option for one more year">+1</span>' : '') },
      { k: 'gp', l: 'GP', n: 1, v: p => seasonTot(p).gp, r: p => seasonTot(p).gp || '' },
      { k: 'g', l: 'G', n: 1, v: p => seasonTot(p).g, r: p => seasonTot(p).g || '' },
      { k: 'a', l: 'A', n: 1, v: p => seasonTot(p).a, r: p => seasonTot(p).a || '' },
      { k: 'rt', l: 'Rtg', n: 1, v: p => seasonTot(p).avg, r: p => seasonTot(p).gp ? Fmt.rt(seasonTot(p).avg) : '' },
      ...(editable ? [{ k: 'x', l: '', r: p => `<button class="btn sm" data-act="pmenu" data-id="${p.id}">Manage</button>` }] : [])
    ], playersOf(tid), { sort: { k: 'pos', d: 'asc' } });
  }
  function roster() {
    const t = T();
    return `${pageHead('Roster', `${h(t.name)} · ${L().cur.label}`, '<a class="btn" href="#tactics">Lineup</a><a class="btn" href="#cap">Cap &amp; compliance</a>', t.tid)}
      ${rosterTable(t.tid, true)}
      <p class="note">* Salary is an estimate; the rest are MLSPA guaranteed compensation from the April 2026 salary guide. Ratings and ages are estimates.</p>`;
  }

  // ---------------- tactics ----------------
  const COORD = {
    '4-3-3': [[50,92],[14,70],[37,76],[63,76],[86,70],[50,58],[31,44],[69,44],[17,22],[83,22],[50,14]],
    '4-2-3-1': [[50,92],[14,70],[37,76],[63,76],[86,70],[37,58],[63,58],[50,38],[17,28],[83,28],[50,13]],
    '4-4-2': [[50,92],[14,70],[37,76],[63,76],[86,70],[14,42],[38,50],[62,50],[86,42],[38,16],[62,16]],
    '3-5-2': [[50,92],[27,76],[50,79],[73,76],[11,46],[50,60],[34,44],[66,40],[89,46],[38,16],[62,16]],
    '5-3-2': [[50,92],[9,62],[29,76],[50,79],[71,76],[91,62],[50,56],[29,42],[71,42],[38,16],[62,16]],
    '4-1-4-1': [[50,92],[14,70],[37,76],[63,76],[86,70],[50,60],[15,36],[38,42],[62,42],[85,36],[50,14]]
  };
  function tactics() {
    const t = T();
    const lu = Match.lineupFor(t.tid, 'mls');
    if (!t.tactics.lineup) t.tactics.lineup = lu.xi.slice();
    const xi = t.tactics.lineup;
    const st = Match.strength(lu);
    const avail = playersOf(t.tid).filter(p => p.inj <= 0).sort((a, b) => League.POS.indexOf(a.pos) - League.POS.indexOf(b.pos) || b.ovr - a.ovr);
    const slots = Match.FORMS[t.tactics.form];
    const dots = slots.map((s, i) => { const p = L().players[xi[i]]; const c = COORD[t.tactics.form][i]; return `<div class="dot" style="left:${c[0]}%;top:${c[1]}%"><b>${p ? p.ovr : '—'}</b>${p ? h(p.name.split(' ').slice(-1)[0]) : s}</div>`; }).join('');
    return `${pageHead('Lineup &amp; tactics', 'Your starting XI is used in every match. Injured or suspended starters are replaced by the best available fit.')}
    <div class="cols c12">
      <div><div class="filters">
        <label>Formation <select data-act="form">${Object.keys(Match.FORMS).map(f => `<option ${f === t.tactics.form ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label>Mentality <select data-act="ment">${['defensive','balanced','attacking'].map(f => `<option value="${f}" ${f === t.tactics.mentality ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></label>
        <label>Pressing <select data-act="press">${['low','mid','high'].map(f => `<option value="${f}" ${f === (t.tactics.press || 'mid') ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></label>
        <label>Tempo <select data-act="tempo">${['slow','normal','fast'].map(f => `<option value="${f}" ${f === (t.tactics.tempo || 'normal') ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></label>
        <label class="row"><input type="checkbox" data-act="rotate" ${t.tactics.rotate !== false ? 'checked' : ''}> Rest tired players</label>
        <button class="btn" data-act="autoxi">Auto-pick</button></div>
        <div class="pitchV">${dots}</div>
        <p class="note">Attack ${st.att.toFixed(1)} · Midfield ${st.mid.toFixed(1)} · Defence ${st.def.toFixed(1)}. Attacking mentality creates more chances for both sides. A high press wins the ball higher up but tires players faster, especially at altitude in Salt Lake City and Denver.</p></div>
      <div>${table('xi', [
          { k: 's', l: 'Slot', r: r => Fmt.pos(r.s) },
          { k: 'p', l: 'Player', r: r => `<select data-act="xi" data-i="${r.i}" style="width:100%">${avail.map(p => `<option value="${p.id}" ${p.id === xi[r.i] ? 'selected' : ''}>${h(p.name)} · ${p.pos} · ${p.ovr} · ${Math.round(p.cond == null ? 100 : p.cond)}%${p.susp > 0 ? ' (susp.)' : ''}</option>`).join('')}</select>` },
          { k: 'c', l: 'Cond', n: 1, r: r => { const p = L().players[xi[r.i]]; return p ? cond(p) : ''; } },
          { k: 'f', l: 'Fit', n: 1, r: r => { const p = L().players[xi[r.i]]; return p ? Math.round(Match.fam(r.s, p.pos) * 100) + '%' : ''; } }
        ], slots.map((s, i) => ({ s, i })))}</div>
    </div>`;
  }

  // ---------------- cap ----------------
  function cap() {
    const t = T(), r = L().rules;
    const b = Rules.budget(t); const iss = Rules.compliance(t); const it = Rules.intl(t);
    const pct = x => Math.max(0, Math.min(100, x / r.salaryBudget * 100)).toFixed(2);
    const dpSum = U.sum(b.rows.filter(x => x.p.desig === 'DP'), x => x.charge), u22Sum = U.sum(b.rows.filter(x => x.p.desig === 'U22'), x => x.charge);
    const other = b.total - dpSum - u22Sum - b.imputed - b.dead;
    const canSwitch = L().cur.phase === 'pre' || L().godMode;
    return `${pageHead('Cap &amp; compliance', `${h(t.name)} · ${t.model === 'U22' ? 'U22 Initiative model (2 DP + 4 U22)' : 'Three-DP model (3 DP + 3 U22)'}`,
      `<button class="btn" data-act="autoalloc">Auto-allocate TAM/GAM</button><button class="btn" data-act="model" ${canSwitch ? '' : 'disabled title="Roster model can change in the preseason"'}>Switch to ${t.model === 'U22' ? 'three-DP' : 'U22'} model</button>`)}
    ${iss.filter(x => x.level === 'error').map(x => `<div class="alert err">${h(x.text)}</div>`).join('')}
    <div class="box" style="margin-bottom:14px"><div class="in">
      <div class="row" style="margin-bottom:6px"><b>${U.money(b.total)}</b> of ${U.money(r.salaryBudget)} used · <span class="${b.room < 0 ? 'err' : 'ok'}">${U.money(b.room)} room</span><span class="spacer"></span>
      <span class="note">TAM left ${U.money(b.tamLeft, true)} · GAM left ${U.money(b.gamLeft, true)} · Intl ${it.used}/${it.cap}</span></div>
      <div class="bar"><i style="width:${pct(dpSum)}%;background:#7b2cbf"></i><i style="width:${pct(u22Sum)}%;background:#0b7285"></i><i style="width:${pct(other)}%;background:#4caf50"></i><i style="width:${pct(b.imputed + b.dead)}%;background:#d93025"></i></div>
      <div class="legend"><span><i style="background:#7b2cbf"></i>DPs ${U.money(dpSum, true)}</span><span><i style="background:#0b7285"></i>U22 ${U.money(u22Sum, true)}</span><span><i style="background:#4caf50"></i>Other senior ${U.money(other, true)}</span><span><i style="background:#d93025"></i>Imputed &amp; dead ${U.money(b.imputed + b.dead, true)}</span></div>
    </div></div>
    <div class="cols c21">
      <section><h2>Senior Roster charges <small>TAM applies only to non-DPs earning over ${U.money(r.maxCharge, true)}</small></h2>
        ${table('capt', [
          { k: 'n', l: 'Player', v: x => x.p.name, r: x => Fmt.player(x.p) + ' ' + Fmt.tags(x.p) },
          { k: 'sal', l: 'Salary', n: 1, v: x => x.p.sal, r: x => U.money(x.p.sal) },
          { k: 'base', l: 'Base charge', n: 1, v: x => x.base, r: x => U.money(x.base) },
          { k: 'tam', l: 'TAM', n: 1, v: x => x.tam, r: x => x.tamOk ? `<input type="number" step="25000" min="0" value="${x.tam}" data-act="alloc" data-k="tam" data-id="${x.p.id}" aria-label="TAM for ${h(x.p.name)}">` : '<span class="dim">—</span>' },
          { k: 'gam', l: 'GAM', n: 1, v: x => x.gam, r: x => `<input type="number" step="25000" min="0" value="${x.gam}" data-act="alloc" data-k="gam" data-id="${x.p.id}" aria-label="GAM for ${h(x.p.name)}">` },
          { k: 'chg', l: 'Charge', n: 1, v: x => x.charge, r: x => `<b class="${x.over ? 'err' : ''}">${U.money(x.charge)}</b>` }
        ], b.rows, { sort: { k: 'chg', d: 'desc' } })}
        ${b.imputed ? `<p class="note">Imputed charges for empty Senior slots: ${U.money(b.imputed)}</p>` : ''}
        ${t.dead.length ? `<p class="note">Waived players still on the budget: ${t.dead.map(d => `${h(d.name)} ${U.money(d.amount, true)}`).join(', ')}</p>` : ''}
      </section>
      <div>
        <section><h2>Checklist</h2><div class="box"><ul class="plain">${iss.length ? iss.map(x => `<li class="${x.level === 'error' ? 'err' : 'wrn'}">${h(x.text)}</li>`).join('') : '<li class="ok">Roster and budget compliant.</li>'}</ul></div></section>
        <section><h2>Slots</h2><div class="box"><div class="in"><dl class="kv">
          <dt>Senior (1–20)</dt><dd>${b.ar.senior.length}/${r.seniorMax}</dd><dt>Supplemental 21–24</dt><dd>${b.ar.A.length}/4</dd><dt>Supplemental 25–30</dt><dd>${b.ar.B.length}/6</dd>
          <dt>Off-roster HG</dt><dd>${b.ar.off.length}</dd><dt>DPs</dt><dd>${Rules.dpCount(t)}/${Rules.dpMax(t)}</dd><dt>U22 Initiative</dt><dd>${Rules.u22Count(t)}/${Rules.u22Max(t)}</dd>
          <dt>International</dt><dd>${it.used}/${it.cap}${t.canadian ? ` (incl. ${it.cap - it.slots} Canadian exemptions)` : ''}</dd>
          <dt>Buyouts used</dt><dd>${t.buyouts}/${r.buyoutsPerSeason}</dd><dt>Transfer budget</dt><dd>${U.money(t.cash || 0, true)}</dd>
          ${t.canadian ? `<dt>Canadians</dt><dd>${b.ar.all.filter(p => p.nat === 'CAN').length} (min ${r.canadianMinDomestic})</dd>` : ''}
        </dl></div></div></section>
      </div>
    </div>`;
  }

  // ---------------- schedule ----------------
  function schedule() {
    const tid = me();
    const ms = userMatches(tid);
    return `${pageHead('Schedule', `${h(L().teams[tid].name)} · ${h(L().cur.label)} · all competitions`)}
    ${table('sched', [
      { k: 'd', l: 'Date', v: m => m.date, r: m => U.fmtDate(m.date, true) },
      { k: 'c', l: 'Competition', v: m => m.comp, r: m => h(Fmt.compName(m.comp)) },
      { k: 's', l: 'Stage', r: m => `<span class="dim">${h(stage(m))}</span>` },
      { k: 'v', l: '', r: m => m.neutral ? 'N' : m.home === tid ? 'H' : 'A' },
      { k: 'o', l: 'Opponent', r: m => Fmt.team(m.home === tid ? m.away : m.home) },
      { k: 'r', l: 'Result', r: m => Fmt.res(m, tid) },
      { k: 'x', l: 'xG', r: m => m.xg ? `<span class="dim">${m.home === tid ? m.xg[0] : m.xg[1]}–${m.home === tid ? m.xg[1] : m.xg[0]}</span>` : '' }
    ], ms, { sort: { k: 'd', d: 'asc' }, empty: 'No fixtures yet.' })}
    <section style="margin-top:18px"><h2>League calendar</h2>${table('cal', [
      { k: 'd', l: 'Date', r: e => U.fmtDate(e.date, true) }, { k: 'l', l: 'Event', r: e => h(e.label) }, { k: 's', l: '', r: e => e.done ? '<span class="dim">done</span>' : '' }
    ], L().cur.events.filter(e => (e.kind !== 'mls' && e.kind !== 'lcphase') || / 1$/.test(e.label)))}</section>`;
  }

  // ---------------- standings ----------------
  function standings() {
    const S = L().cur;
    const hist = L().history.filter(x => x.table);
    const pick = UI.tab.stSeason || 'cur';
    const opts = [`<option value="cur" ${pick === 'cur' ? 'selected' : ''}>${h(S.label)}</option>`, ...hist.slice().reverse().map(x => `<option value="${x.sid}" ${pick === x.sid ? 'selected' : ''}>${h(x.label)}</option>`), `<option value="2026" ${pick === '2026' ? 'selected' : ''}>2026 Season (final)</option>`];
    let data;
    const cutoff = S.type === 'sprint' ? 8 : 9;
    if (pick === 'cur' && S.type !== 'prologue') data = { E: Season.table(S, 'E'), W: Season.table(S, 'W'), live: true };
    else {
      let src;
      if (pick === '2026' || (pick === 'cur' && S.type === 'prologue')) src = { E: LEAGUE_DATA.table2026.E.map(r => [L().teams.find(t => t.abbr === r[0]).tid, ...r.slice(1), r[1] * 3 + r[2]]), W: LEAGUE_DATA.table2026.W.map(r => [L().teams.find(t => t.abbr === r[0]).tid, ...r.slice(1), r[1] * 3 + r[2]]) };
      else src = hist.find(x => x.sid === pick).table;
      const conv = a => a.map(r => ({ tid: r[0], w: r[1], d: r[2], l: r[3], gf: r[4], ga: r[5], pts: r[6], gp: r[1] + r[2] + r[3], gd: r[4] - r[5], form: [] }));
      data = { E: conv(src.E), W: conv(src.W) };
    }
    const all = data.E.concat(data.W).sort((a, b) => b.pts - a.pts || b.w - a.w || b.gd - a.gd || b.gf - a.gf);
    const cols = [
      { k: 'p', l: '#', r: (r, i) => i + 1 }, { k: 't', l: 'Club', r: r => Fmt.team(r.tid) },
      { k: 'gp', l: 'GP', n: 1, r: r => r.gp }, { k: 'w', l: 'W', n: 1, r: r => r.w }, { k: 'd', l: 'D', n: 1, r: r => r.d }, { k: 'l', l: 'L', n: 1, r: r => r.l },
      { k: 'gf', l: 'GF', n: 1, r: r => r.gf }, { k: 'ga', l: 'GA', n: 1, r: r => r.ga }, { k: 'gd', l: 'GD', n: 1, r: r => (r.gd > 0 ? '+' : '') + r.gd },
      { k: 'pts', l: 'Pts', n: 1, r: r => `<b>${r.pts}</b>` }, ...(data.live ? [{ k: 'f', l: 'Last 5', r: r => Fmt.form(r.form) }] : [])
    ];
    const od = data.live ? odds() : null;
    if (od) cols.push({ k: 'pp', l: 'Proj', n: 1, r: r => Math.round(od[r.tid].pts) }, { k: 'po', l: 'Playoffs', n: 1, r: r => pctTxt(od[r.tid].po) });
    const tab = UI.tab.st || 'conf';
    const confT = (arr, name) => `<section><h2>${name}</h2>${table('st-' + name, cols, arr, { rowCls: (r, i) => (League.isUser(r.tid) ? 'me ' : '') + (i === cutoff - 1 ? 'line' : '') })}</section>`;
    return `${pageHead('Standings', `Line marks the playoff cut (top ${cutoff}). Tiebreakers: points, wins, goal difference, goals, fewer disciplinary points, then away and home records.${S.phase === 'reg' && S.type !== 'prologue' ? ' Projections come from 400 simulations of the remaining schedule.' : ''}`, `<select data-act="stseason" aria-label="Season">${opts.join('')}</select>`)}
    <div class="links"><a href="#" data-act="tab" data-g="st" data-v="conf" class="${tab === 'conf' ? 'on' : ''}">Conferences</a><a href="#" data-act="tab" data-g="st" data-v="all" class="${tab === 'all' ? 'on' : ''}">Supporters' Shield</a><a href="#power">Power rankings</a></div>
    ${tab === 'conf' ? `<div class="cols c2">${confT(data.E, 'Eastern Conference')}${confT(data.W, 'Western Conference')}</div>` : table('st-all', cols, all, { rowCls: r => League.isUser(r.tid) ? 'me' : '' })}`;
  }

  function power() {
    const S = L().cur;
    const rows = L().teams.map(t => {
      const ps = playersOf(t.tid).filter(p => !p.offRoster && p.inj <= 0).sort((a, b) => b.ovr - a.ovr).slice(0, 14);
      const rating = U.sum(ps, p => p.ovr) / Math.max(1, ps.length);
      const tb = S.type === 'prologue' ? null : Season.table(S, t.conf).find(r => r.tid === t.tid);
      const ppg = tb && tb.gp ? tb.pts / tb.gp : t.rec2026.pts / 34;
      const form = tb ? tb.form.reduce((s, r) => s + (r === 'W' ? 3 : r === 'D' ? 1 : 0), 0) / Math.max(1, tb.form.length) : ppg;
      const ss = t.seasonStats && t.seasonStats[sid()];
      const xgd = ss && ss.gp ? (ss.xg - ss.xga) / ss.gp : 0;
      return { t, rating, ppg, form, xgd, tb, score: rating * 0.55 + ppg * 6 + form * 2.5 + xgd * 4 };
    }).sort((a, b) => b.score - a.score);
    return `${pageHead('Power rankings', 'Blends squad strength (healthy top 14), points per game, form over the last five and expected-goal difference.')}
    ${table('power', [
      { k: 'r', l: '#', r: (x, i) => i + 1 }, { k: 't', l: 'Club', r: x => Fmt.team(x.t.tid) },
      { k: 'rec', l: 'Record', r: x => x.tb ? `${x.tb.w}-${x.tb.d}-${x.tb.l}` : '<span class="dim">2026: ' + x.t.rec2026.w + '-' + x.t.rec2026.d + '-' + x.t.rec2026.l + '</span>' },
      { k: 'f', l: 'Last 5', r: x => x.tb ? Fmt.form(x.tb.form) : '' },
      { k: 'rt', l: 'Squad', n: 1, v: x => x.rating, r: x => x.rating.toFixed(1) },
      { k: 'ppg', l: 'PPG', n: 1, v: x => x.ppg, r: x => x.ppg.toFixed(2) },
      { k: 'xgd', l: 'xGD/90', n: 1, v: x => x.xgd, r: x => (x.xgd > 0 ? '+' : '') + x.xgd.toFixed(2) }
    ], rows, { rowCls: x => League.isUser(x.t.tid) ? 'me' : '' })}`;
  }

  // ---------------- brackets ----------------
  function tieBox(tie, kind) {
    const ms = (tie.mids || []).map(id => L().matches[id]).filter(m => m && m.played);
    let sa = '', sb = '';
    if (ms.length) {
      if (kind === 'bo3') { sa = tie.wa || 0; sb = tie.wb || 0; }
      else if (kind === 'two') { let a = 0, b = 0; ms.forEach(m => { if (m.home === tie.a) { a += m.hg; b += m.ag; } else { a += m.ag; b += m.hg; } }); sa = a; sb = b; }
      else { const m = ms[0]; sa = m.home === tie.a ? m.hg : m.ag; sb = m.home === tie.a ? m.ag : m.hg; if (m.pens) { sa += ` (${m.home === tie.a ? m.pens[0] : m.pens[1]})`; sb += ` (${m.home === tie.a ? m.pens[1] : m.pens[0]})`; } }
    }
    const cl = id => tie.winner == null ? '' : tie.winner === id ? 'won' : 'lost';
    return `<div class="tie">${tie.label ? `<div class="note">${h(tie.label)}</div>` : ''}<div class="${cl(tie.a)}">${Fmt.team(tie.a, true)}<span class="sc">${sa}</span></div><div class="${cl(tie.b)}">${Fmt.team(tie.b, true)}<span class="sc">${sb}</span></div>
      ${ms.length ? `<div class="note">${ms.map(m => `<a href="#match-${m.id}">${m.hg}–${m.ag}${m.pens ? ' p' : ''}</a>`).join(' · ')}</div>` : ''}</div>`;
  }
  function koRounds(c) {
    if (!c) return '<div class="empty">Not part of this season.</div>';
    return `<div class="bracket">${c.rounds.map(r => `<div class="col"><h4>${h(r.name)}${r.kind === 'two' ? ' (2 legs)' : r.kind === 'bo3' ? ' (best of 3)' : ''}</h4>${r.ties.length ? r.ties.map(t => tieBox(t, r.kind)).join('') : '<div class="note">Draw pending</div>'}</div>`).join('')}</div>`;
  }
  function playoffs() {
    const S = L().cur, c = S.comps.mlspo;
    const confRounds = conf => ({ rounds: c.rounds.filter(r => r.key !== 'CUP').map(r => ({ name: r.name, kind: r.kind, ties: r.ties.filter(t => t.conf === conf) })) });
    const final = c.rounds.find(r => r.key === 'CUP');
    let proj = '';
    if (!c.field && S.type !== 'prologue') {
      const n = S.type === 'sprint' ? 8 : 9;
      proj = `<section><h2>If the season ended today</h2><div class="cols c2">${['E','W'].map(cf => `<div class="box"><div class="in">${Season.table(S, cf).slice(0, n).map((r, i) => `<div>${i + 1}. ${Fmt.team(r.tid)} <span class="dim">${r.pts} pts</span></div>`).join('')}</div></div>`).join('')}</div></section>`;
    }
    return `${pageHead(h(c.name), S.type === 'sprint' ? 'Sprint Season format: top 8 per conference, single elimination.' : S.type === 'prologue' ? 'MLS Cup 2026, December 18 at BC Place.' : 'Projected format (2026 structure): 9 per conference, Wild Card, best-of-three Round One, then single elimination.')}
      ${proj}
      ${S.type === 'prologue' ? koRounds(c) : `
      <section><h2>Eastern Conference</h2>${koRounds(confRounds('E'))}</section>
      <section><h2>Western Conference</h2>${koRounds(confRounds('W'))}</section>
      <section><h2>${h(final.name)}</h2>${final.ties.length ? `<div style="max-width:260px">${tieBox(final.ties[0], 'single')}</div>` : '<p class="note">Conference champions meet at the higher-ranked club.</p>'}</section>`}`;
  }

  function cups() {
    const S = L().cur;
    const keys = Object.keys(S.comps).filter(k => k !== 'mlspo');
    const tab = keys.includes(UI.tab.cup) ? UI.tab.cup : keys[0];
    const c = S.comps[tab];
    let extra = '';
    if (tab === 'lc') {
      const [m, x] = Season.lcTables(c);
      const tcols = arr => [{ k: 'p', l: '#', r: (r, i) => i + 1 }, { k: 't', l: 'Club', r: r => Fmt.team(r.id) }, { k: 'gp', l: 'GP', n: 1, r: r => r.gp }, { k: 'w', l: 'W', n: 1, r: r => r.w }, { k: 'pw', l: 'PKW', n: 1, r: r => r.pkw }, { k: 'pl', l: 'PKL', n: 1, r: r => r.pkl }, { k: 'l', l: 'L', n: 1, r: r => r.l }, { k: 'gd', l: 'GD', n: 1, r: r => r.gf - r.ga }, { k: 'pts', l: 'Pts', n: 1, r: r => `<b>${r.pts}</b>` }];
      extra = `<div class="cols c2"><section><h2>League phase: MLS</h2>${table('lcm', tcols(m), m, { rowCls: (r, i) => (League.isUser(r.id) ? 'me ' : '') + (i === 3 ? 'line' : '') })}</section><section><h2>League phase: Liga MX</h2>${table('lcx', tcols(x), x, { rowCls: (r, i) => i === 3 ? 'line' : '' })}</section></div>
      <p class="note">Three cross-league matches each. Draws go straight to penalties: 3 points for a win, 2 for a shootout win, 1 for a shootout loss.</p>`;
    }
    const notes = { ccc: 'Five clubs enter in the Round of 16. Rounds one to four are two-legged; the final is one match. The 2027 field is the published one.',
      usoc: '16 U.S.-based MLS clubs not in the Champions Cup join 16 lower-division clubs in the Round of 32.', canc: 'Canada\'s three MLS clubs and the top five Canadian Premier League sides.', camp: 'The MLS Cup champion hosts a Liga MX champion.' };
    return `${pageHead('Cups', h(S.label) + (c && c.projected ? ' · dates for the summer-to-spring calendar are projected' : ''))}
      ${keys.length ? `<div class="links">${keys.map(k => `<a href="#" data-act="tab" data-g="cup" data-v="${k}" class="${k === tab ? 'on' : ''}">${h(S.comps[k].name)}</a>`).join('')}</div>` : '<div class="empty">No cup competitions this season.</div>'}
      ${c ? `${c.champion != null ? `<div class="alert info"><b>Champion:</b> ${Fmt.team(c.champion)}${c.runnerUp != null ? ` · runner-up ${Fmt.team(c.runnerUp)}` : ''}</div>` : ''}
      ${extra}${koRounds(c)}<p class="note">${notes[tab] || ''}</p>` : ''}`;
  }

  // ---------------- stats ----------------
  function playerRows(ss, comp) {
    const rows = [];
    for (const p of Object.values(L().players)) {
      const s = p.stats[ss]; if (!s) continue;
      const parts = comp === 'all' ? Object.values(s) : s[comp] ? [s[comp]] : [];
      if (!parts.length) continue;
      const r = { p, tid: parts[parts.length - 1].tid };
      for (const f of ['gp','gs','min','g','a','cs','yc','rc','rt','sh','sot','kp','pas','pasc','tkl','int','sav','xg','xa','potm','ga']) r[f] = U.sum(parts, x => x[f] || 0);
      if (r.gp) { r.avg = r.rt / r.gp; rows.push(r); }
    }
    return rows;
  }
  function stats() {
    const Lg = L();
    const comp = UI.filter.stComp || 'mls';
    const ss = UI.filter.stSid || sid();
    const pos = UI.filter.stPos || '';
    const mine = UI.filter.stMine;
    const view = UI.tab.stv || 'att';
    let rows = playerRows(ss, comp).filter(r => (!pos || League.posGroup(r.p.pos) === pos) && (!mine || r.tid === me()));
    const base = [
      { k: 'n', l: 'Player', v: r => r.p.name, r: r => Fmt.player(r.p) },
      { k: 't', l: 'Club', v: r => r.tid, r: r => typeof r.tid === 'number' && r.tid >= 0 ? Fmt.team(r.tid, true) : '' },
      { k: 'pos', l: 'Pos', v: r => League.POS.indexOf(r.p.pos), r: r => Fmt.pos(r.p.pos) },
      { k: 'gp', l: 'GP', n: 1, v: r => r.gp }, { k: 'min', l: 'Min', n: 1, v: r => r.min }];
    const per90 = (x, r) => r.min ? (x / r.min * 90).toFixed(2) : '';
    const sets = {
      att: [{ k: 'g', l: 'G', n: 1, v: r => r.g }, { k: 'a', l: 'A', n: 1, v: r => r.a }, { k: 'ga', l: 'G+A', n: 1, v: r => r.g + r.a }, { k: 'xg', l: 'xG', n: 1, v: r => r.xg, r: r => r.xg.toFixed(1) }, { k: 'xa', l: 'xA', n: 1, v: r => r.xa, r: r => r.xa.toFixed(1) },
        { k: 'sh', l: 'Shots', n: 1, v: r => r.sh }, { k: 'sot', l: 'SoT', n: 1, v: r => r.sot }, { k: 'g90', l: 'G/90', n: 1, v: r => r.min ? r.g / r.min : 0, r: r => per90(r.g, r) }, { k: 'avg', l: 'Rating', n: 1, v: r => r.gp >= 3 ? r.avg : 0, r: r => Fmt.rt(r.avg) }],
      pass: [{ k: 'kp', l: 'Key passes', n: 1, v: r => r.kp }, { k: 'pas', l: 'Passes', n: 1, v: r => r.pas }, { k: 'pp', l: 'Pass %', n: 1, v: r => r.pas ? r.pasc / r.pas : 0, r: r => Fmt.pct(r.pasc, r.pas) }, { k: 'a', l: 'A', n: 1, v: r => r.a }, { k: 'xa', l: 'xA', n: 1, v: r => r.xa, r: r => r.xa.toFixed(1) }, { k: 'avg', l: 'Rating', n: 1, v: r => r.gp >= 3 ? r.avg : 0, r: r => Fmt.rt(r.avg) }],
      def: [{ k: 'tkl', l: 'Tackles', n: 1, v: r => r.tkl }, { k: 'int', l: 'Interceptions', n: 1, v: r => r.int }, { k: 'cs', l: 'Clean sheets', n: 1, v: r => r.cs }, { k: 'yc', l: 'YC', n: 1, v: r => r.yc }, { k: 'rc', l: 'RC', n: 1, v: r => r.rc }, { k: 'avg', l: 'Rating', n: 1, v: r => r.gp >= 3 ? r.avg : 0, r: r => Fmt.rt(r.avg) }],
      gk: [{ k: 'cs', l: 'Clean sheets', n: 1, v: r => r.cs }, { k: 'ga', l: 'GA', n: 1, v: r => r.ga }, { k: 'sav', l: 'Saves', n: 1, v: r => r.sav }, { k: 'svp', l: 'Save %', n: 1, v: r => r.sav + r.ga ? r.sav / (r.sav + r.ga) : 0, r: r => Fmt.pct(r.sav, r.sav + r.ga) }, { k: 'avg', l: 'Rating', n: 1, v: r => r.gp >= 3 ? r.avg : 0, r: r => Fmt.rt(r.avg) }]
    };
    if (view === 'gk') rows = rows.filter(r => r.p.pos === 'GK');
    const def = { att: 'g', pass: 'kp', def: 'tkl', gk: 'cs' }[view];
    return `${pageHead('Player stats', 'Every match is simulated in full, so the box-score numbers here are tracked for every player.',
      `<select data-act="stsid" aria-label="Season">${Lg.seasons.map(s => `<option ${s.id === ss ? 'selected' : ''}>${s.id}</option>`).join('')}</select>
       <select data-act="stcomp" aria-label="Competition">${[['mls','MLS regular season'],['po','Playoffs'],['cup','Cups'],['all','All competitions']].map(([k, l]) => `<option value="${k}" ${k === comp ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    <div class="links">${[['att','Attacking'],['pass','Passing'],['def','Defending'],['gk','Goalkeeping']].map(([k, l]) => `<a href="#" data-act="tab" data-g="stv" data-v="${k}" class="${view === k ? 'on' : ''}">${l}</a>`).join('')}<a href="#teamstats">Team stats</a><a href="#awards">Award races</a></div>
    <div class="filters"><label>Position <select data-act="stpos"><option value="">All</option>${['GK','DEF','MID','FWD'].map(g => `<option ${g === pos ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label><input type="checkbox" data-act="stmine" ${mine ? 'checked' : ''}> My club only</label></div>
    ${table('stats-' + view, base.concat(sets[view]), rows, { sort: { k: def, d: 'desc' }, limit: 300 })}`;
  }

  function teamstats() {
    const ss = UI.filter.tsSid || sid();
    const rows = L().teams.map(t => ({ t, s: t.seasonStats && t.seasonStats[ss] })).filter(x => x.s && x.s.gp);
    const pg = (x, f, d = 1) => (x.s[f] / x.s.gp).toFixed(d);
    return `${pageHead('Team stats', 'Per-match averages across all competitions.', `<select data-act="tssid" aria-label="Season">${L().seasons.map(s => `<option ${s.id === ss ? 'selected' : ''}>${s.id}</option>`).join('')}</select>`)}
    ${table('tstats', [
      { k: 't', l: 'Club', v: x => x.t.name, r: x => Fmt.team(x.t.tid) }, { k: 'gp', l: 'GP', n: 1, v: x => x.s.gp, r: x => x.s.gp },
      { k: 'gf', l: 'GF', n: 1, v: x => x.s.gf / x.s.gp, r: x => pg(x, 'gf', 2) }, { k: 'ga', l: 'GA', n: 1, v: x => x.s.ga / x.s.gp, r: x => pg(x, 'ga', 2) },
      { k: 'xg', l: 'xG', n: 1, v: x => x.s.xg / x.s.gp, r: x => pg(x, 'xg', 2) }, { k: 'xga', l: 'xGA', n: 1, v: x => x.s.xga / x.s.gp, r: x => pg(x, 'xga', 2) },
      { k: 'poss', l: 'Poss %', n: 1, v: x => x.s.poss / x.s.gp, r: x => pg(x, 'poss', 1) }, { k: 'sh', l: 'Shots', n: 1, v: x => x.s.sh / x.s.gp, r: x => pg(x, 'sh') },
      { k: 'sot', l: 'SoT', n: 1, v: x => x.s.sot / x.s.gp, r: x => pg(x, 'sot') }, { k: 'pp', l: 'Pass %', n: 1, v: x => x.s.pasc / x.s.pas, r: x => Fmt.pct(x.s.pasc, x.s.pas) },
      { k: 'cor', l: 'Corners', n: 1, v: x => x.s.cor / x.s.gp, r: x => pg(x, 'cor') }, { k: 'fls', l: 'Fouls', n: 1, v: x => x.s.fls / x.s.gp, r: x => pg(x, 'fls') },
      { k: 'yc', l: 'YC', n: 1, v: x => x.s.yc, r: x => x.s.yc }, { k: 'rc', l: 'RC', n: 1, v: x => x.s.rc, r: x => x.s.rc }, { k: 'cs', l: 'CS', n: 1, v: x => x.s.cs, r: x => x.s.cs }
    ], rows, { sort: { k: 'xg', d: 'desc' }, rowCls: x => League.isUser(x.t.tid) ? 'me' : '', empty: 'No matches played yet this season.' })}`;
  }

  function awards() {
    const S = L().cur;
    const rows = playerRows(sid(), 'mls');
    const gpMin = Math.max(1, Math.round((S.events.filter(e => e.kind === 'mls' && e.done).length) * 0.5));
    const q = rows.filter(r => r.gp >= gpMin);
    const list = (title, arr, val) => `<section><h2>${title}</h2>${table('aw-' + title, [{ k: 'r', l: '#', r: (x, i) => i + 1 }, { k: 'n', l: 'Player', r: x => Fmt.player(x.p, true) }, { k: 't', l: 'Club', r: x => x.tid >= 0 ? Fmt.team(x.tid, true) : '' }, { k: 'v', l: '', n: 1, r: val }], arr.slice(0, 6), { empty: 'Not enough matches yet.' })}</section>`;
    const by = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a));
    return `${pageHead('Award races', `${h(S.label)} · MLS regular season. Minimum ${gpMin} appearances for rating-based awards.`)}
    <div class="cols c2">
      ${list('Landon Donovan MVP', by(q, x => x.avg * 2 + x.g * 0.12 + x.a * 0.08), x => `${x.g} G · ${x.a} A · ${Fmt.rt(x.avg)}`)}
      ${list('Golden Boot', by(rows, x => x.g * 100 + x.a - x.min / 10000), x => `${x.g} goals`)}
      ${list('Goalkeeper of the Year', by(q.filter(x => x.p.pos === 'GK'), x => x.avg * 2 + x.cs * 0.1), x => `${x.cs} CS · ${Fmt.rt(x.avg)}`)}
      ${list('Defender of the Year', by(q.filter(x => ['CB','LB','RB'].includes(x.p.pos)), x => x.avg), x => Fmt.rt(x.avg))}
      ${list('Young Player of the Year', by(q.filter(x => x.p.age <= 22), x => x.avg * 2 + x.g * 0.1), x => `${x.g} G · ${x.a} A · ${Fmt.rt(x.avg)}`)}
      ${list('Newcomer of the Year', by(q.filter(x => x.p.yrsMLS <= 1), x => x.avg), x => Fmt.rt(x.avg))}
    </div>`;
  }

  function injuries() {
    const mine = UI.filter.injMine;
    const rows = Object.values(L().players).filter(p => p.tid >= 0 && (p.inj > 0 || p.susp > 0) && (!mine || p.tid === me()));
    return `${pageHead('Injuries &amp; suspensions', 'Injuries count down in days; suspensions in the club\'s league matches.', `<label class="row"><input type="checkbox" data-act="injmine" ${mine ? 'checked' : ''}> My club only</label>`)}
    ${table('inj', [
      { k: 'n', l: 'Player', v: p => p.name, r: p => Fmt.player(p) }, { k: 't', l: 'Club', v: p => p.tid, r: p => Fmt.team(p.tid, true) }, { k: 'pos', l: 'Pos', r: p => Fmt.pos(p.pos) },
      { k: 'o', l: 'Ovr', n: 1, v: p => p.ovr, r: p => Fmt.ovr(p.ovr) },
      { k: 'w', l: 'Status', r: p => p.inj > 0 ? h(p.injName) : '<span class="wrn">Suspended</span>' },
      { k: 'm', l: 'Out', n: 1, v: p => p.inj > 0 ? p.inj : p.susp * 7, r: p => p.inj > 0 ? Fmt0.dur(p.inj) : `${p.susp} match${p.susp > 1 ? 'es' : ''}` },
      { k: 'c', l: 'Fitness', n: 1, v: p => p.cond, r: p => cond(p) }
    ], rows, { sort: { k: 'm', d: 'desc' }, empty: 'Everyone is available.' })}`;
  }

  // ---------------- trade ----------------
  function trade() {
    const Lg = L(), t = T();
    if (!UI.trade || UI.trade.a !== t.tid) UI.trade = { a: t.tid, b: Lg.teams.find(x => x.tid !== t.tid).tid, give: Trade.empty(), get: Trade.empty(), msg: '' };
    const o = UI.trade, B = Lg.teams[o.b];
    const side = (tid, s, key) => {
      const ps = playersOf(tid).sort((a, b) => b.ovr - a.ovr);
      const picks = Lg.picks.map((p, i) => ({ p, i })).filter(x => x.p.tid === tid);
      const bud = Rules.budget(Lg.teams[tid]);
      return `${table('tr-' + key, [
        { k: 'c', l: '', r: p => `<input type="checkbox" data-act="tpick" data-s="${key}" data-id="${p.id}" ${s.pids.includes(p.id) ? 'checked' : ''} ${p.loan ? 'disabled title="On loan"' : ''} aria-label="Include ${h(p.name)}">` },
        { k: 'n', l: 'Player', r: p => Fmt.player(p) + ' ' + Fmt.tags(p) }, { k: 'pos', l: 'Pos', r: p => Fmt.pos(p.pos) }, { k: 'age', l: 'Age', n: 1, r: p => p.age },
        { k: 'o', l: 'Ovr', n: 1, r: p => Fmt.ovr(p.ovr) }, { k: 's', l: 'Salary', n: 1, r: p => U.money(p.sal, true) }, { k: 'e', l: 'Thru', n: 1, r: p => p.exp }
      ], ps)}
      <div class="filters" style="margin-top:8px"><label>GAM <input type="number" step="25000" min="0" value="${s.gam}" data-act="tgam" data-s="${key}"></label><span class="note">of ${U.money(Math.max(0, bud.gamLeft), true)}</span>
        <label>Intl slots <input type="number" min="0" max="${Lg.teams[tid].intlSlots}" value="${s.intl}" data-act="tintl" data-s="${key}" style="width:64px"></label></div>
      <div class="note">${picks.map(x => `<label style="display:inline-flex;gap:4px;margin-right:10px"><input type="checkbox" data-act="tdraft" data-s="${key}" data-i="${x.i}" ${s.picks.includes(x.i) ? 'checked' : ''}>${x.p.yr} R${x.p.rd}${x.p.orig !== tid ? ' (' + Lg.teams[x.p.orig].abbr + ')' : ''}</label>`).join('') || 'No draft picks'}</div>`;
    };
    const errs = Trade.validate(o);
    return `${pageHead('Trade', `Players, General Allocation Money, international slots and SuperDraft picks.${Lg.frozen ? ' <b class="err">Roster Freeze in effect.</b>' : ''}`,
      `<label class="row">Trade with <select data-act="tteam">${Lg.teams.filter(x => x.tid !== t.tid).map(x => `<option value="${x.tid}" ${x.tid === o.b ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label><a class="btn" href="#block">Trading block</a>`)}
    <div class="box" style="margin-bottom:12px"><div class="in row">
      <button class="btn pri" data-act="tpropose" ${errs.length ? 'disabled' : ''}>Propose trade</button>
      <button class="btn" data-act="tbalance">What would make this work?</button><button class="btn" data-act="tclear">Clear</button>
      ${Lg.godMode ? '<button class="btn danger" data-act="tforce">Force trade (God Mode)</button>' : ''}
      <span class="spacer"></span><span>${o.msg ? h(o.msg) : ''}</span></div>
      ${errs.length ? `<div class="in err" style="padding-top:0">${errs.map(h).join('<br>')}</div>` : ''}</div>
    <div class="cols c2"><section><h2>${Fmt.crest(t.tid, 'sm')} ${h(t.name)} send</h2>${side(t.tid, o.give, 'give')}</section>
      <section><h2>${Fmt.crest(B.tid, 'sm')} ${h(B.name)} send</h2>${side(B.tid, o.get, 'get')}</section></div>`;
  }

  function block() {
    const t = T(), bl = UI.block;
    return `${pageHead('Trading block', 'Pick the players you would move and ask the league for offers. Clubs answer with GAM, players or picks they would actually give up.', '<a class="btn" href="#trade">Trade screen</a>')}
    <div class="cols c2">
      <section><h2>Your players</h2>${table('blk', [
        { k: 'c', l: '', r: p => `<input type="checkbox" data-act="blkpick" data-id="${p.id}" ${bl.pids.includes(p.id) ? 'checked' : ''} ${p.loan ? 'disabled' : ''}>` },
        { k: 'n', l: 'Player', r: p => Fmt.player(p) + ' ' + Fmt.tags(p) }, { k: 'pos', l: 'Pos', r: p => Fmt.pos(p.pos) }, { k: 'age', l: 'Age', n: 1, r: p => p.age },
        { k: 'o', l: 'Ovr', n: 1, r: p => Fmt.ovr(p.ovr) }, { k: 's', l: 'Salary', n: 1, r: p => U.money(p.sal, true) }
      ], playersOf(t.tid).sort((a, b) => b.ovr - a.ovr))}
      <div class="row" style="margin-top:8px"><button class="btn pri" data-act="blkask" ${bl.pids.length ? '' : 'disabled'}>Get offers</button></div></section>
      <section><h2>Offers</h2>${bl.offers == null ? '<p class="note">No offers requested yet.</p>' : bl.offers.length ? bl.offers.map((o, i) => `<div class="box" style="margin-bottom:8px"><div class="in">
        <div class="row">${Fmt.team(o.b)}<span class="spacer"></span><button class="btn sm go" data-act="blkaccept" data-i="${i}">Accept</button></div>
        <div style="margin-top:6px">They send: ${[...o.get.pids.map(id => Fmt.player(G.L.players[id]) + ` (${G.L.players[id].pos}, ${G.L.players[id].ovr})`), o.get.gam ? U.money(o.get.gam, true) + ' GAM' : '', ...o.get.picks.map(k => `${G.L.picks[k].yr} R${G.L.picks[k].rd} pick`)].filter(Boolean).join(', ')}</div></div></div>`).join('') : '<p class="note">Nobody made an offer for that package.</p>'}</section>
    </div>`;
  }

  // ---------------- free agency / market / re-sign ----------------
  function faTable(list, id, kind) {
    const f = UI.filter;
    const t = T();
    const rows = list.filter(p => (!f.faPos || p.pos === f.faPos) && (!f.faMin || p.ovr >= +f.faMin) && (!f.faAge || p.age <= +f.faAge));
    return table(id, [
      { k: 'n', l: 'Player', v: p => p.name, r: p => Fmt.player(p, true) + (p.draftRights != null ? ` <span class="note">rights: ${G.L.teams[p.draftRights].abbr}</span>` : '') },
      { k: 'pos', l: 'Pos', v: p => League.POS.indexOf(p.pos), r: p => Fmt.pos(p.pos) }, { k: 'age', l: 'Age', n: 1, v: p => p.age },
      { k: 'nat', l: 'Nat', v: p => p.nat, r: p => h(p.nat) + (Rules.isIntl(p, t) ? ' <span class="tag INT">Intl</span>' : '') },
      { k: 'o', l: 'Ovr', n: 1, v: p => p.ovr, r: p => Fmt.ovr(p.ovr) }, { k: 'p', l: 'Pot', n: 1, v: p => p.pot },
      ...(kind === 'ab' ? [{ k: 'cl', l: 'Plays in', v: p => p.abroad }, { k: 'fee', l: 'Fee', n: 1, v: p => p.fee, r: p => U.money(p.fee, true) }] : [{ k: 'last', l: 'Last club', r: p => p.lastClub != null ? Fmt.team(p.lastClub, true) : '' }]),
      { k: 'ask', l: 'Asking', n: 1, v: p => Contracts.askFor(p, t), r: p => U.money(Contracts.askFor(p, t), true) },
      { k: 'int', l: 'Interest', v: p => Contracts.interest(p, t).score, r: p => { const i = Contracts.interest(p, t); return `<span title="${h(i.why)}" class="${i.score >= 0.6 ? 'ok' : i.score >= 0.4 ? '' : 'err'}">${i.label}</span>`; } },
      { k: 'x', l: '', r: p => `<button class="btn sm pri" data-act="nego" data-id="${p.id}">Negotiate</button>` }
    ], rows, { sort: { k: 'o', d: 'desc' }, limit: 250, empty: kind === 'ab' ? 'The scouting list refreshes when a transfer window opens.' : 'No free agents match.' });
  }
  function faFilters() {
    const f = UI.filter;
    return `<div class="filters"><label>Position <select data-act="fapos"><option value="">All</option>${League.POS.map(p => `<option ${p === f.faPos ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label>Min ovr <input type="number" data-act="famin" value="${f.faMin || ''}" style="width:70px"></label>
      <label>Max age <input type="number" data-act="faage" value="${f.faAge || ''}" style="width:70px"></label>
      <span class="note">Budget room ${U.money(Rules.budget(T()).room, true)} · Intl slots ${Rules.intl(T()).used}/${Rules.intl(T()).cap} · Roster ${playersOf(me()).filter(p => !p.offRoster).length}/${L().rules.rosterMax}</span></div>`;
  }
  function freeagents() {
    const list = Object.values(L().players).filter(p => p.tid === -1);
    return `${pageHead('Free agents', `${list.length} players without a club. MLS free agents can sign at any time outside the Roster Freeze.${L().frozen ? ' <b class="err">Roster Freeze in effect.</b>' : ''}`, '<a class="btn" href="#market">Transfer market</a><a class="btn" href="#resign">Re-sign players</a>')}
      ${faFilters()}${faTable(list, 'fa', 'fa')}
      <p class="note">Interest reflects your club's form, the playing time he would expect behind your current players, and your budget. Low interest raises the asking price.</p>`;
  }
  function market() {
    return `${pageHead('Transfer market', L().window ? '<span class="ok">Transfer window open.</span> Fees come from the club\'s transfer budget, not the Salary Budget.' : '<span class="wrn">Window closed.</span> Players from abroad can only be registered during a transfer window.', '<a class="btn" href="#freeagents">Free agents</a>')}
      ${faFilters()}${faTable(Market.list(), 'mk', 'ab')}
      <p class="note">Overseas targets are generated by the scouting system each window. They are fictional players.</p>`;
  }
  function resign() {
    const t = T(), S = L().cur;
    const rows = playersOf(t.tid).filter(p => p.exp <= S.year && !p.loan);
    const loans = playersOf(t.tid).filter(p => p.exp <= S.year && p.loan);
    const und = Tasks.undecided(t).length;
    return `${pageHead('Re-sign players', `Contracts that end after the ${h(S.label)}. Every player needs a decision before the season ends: re-sign him or let him go.`, rows.length ? `<button class="btn" data-act="resignall">Offer everyone his asking price</button><button class="btn" data-act="taskauto" data-k="autoresign" data-id="${t.tid}">Assistant decides</button>${und ? '<button class="btn" data-act="letrest">Let the rest go</button>' : ''}` : '')}
    ${rows.length ? `<p class="note">${und ? `<b class="wrn">${und} still undecided.</b>` : '<b class="ok">All decided.</b>'}</p>` : ''}
    ${table('resign', [
      { k: 'n', l: 'Player', v: p => p.name, r: p => Fmt.player(p, true) + ' ' + Fmt.tags(p) }, { k: 'pos', l: 'Pos', r: p => Fmt.pos(p.pos) }, { k: 'age', l: 'Age', n: 1, v: p => p.age },
      { k: 'o', l: 'Ovr', n: 1, v: p => p.ovr, r: p => Fmt.ovr(p.ovr) }, { k: 'p', l: 'Pot', n: 1, v: p => p.pot },
      { k: 'cur', l: 'Current', n: 1, v: p => p.sal, r: p => U.money(p.sal, true) },
      { k: 'ask', l: 'Asking', n: 1, v: p => Contracts.askFor(p, t), r: p => U.money(Contracts.askFor(p, t), true) },
      { k: 'mood', l: 'Mood', r: p => { const i = Contracts.interest(p, t); return `<span title="${h(i.why)}" class="${i.score >= 0.6 ? 'ok' : i.score >= 0.4 ? '' : 'err'}">${i.label}</span>`; } },
      { k: 'st', l: 'Decision', r: p => p.resign ? `<span class="ok">Re-signed: ${U.money(p.resign.sal, true)} thru ${p.resign.exp}</span>` : p.letGo === S.id ? '<span class="dim">Letting him go</span>' : '<span class="wrn">Undecided</span>' },
      { k: 'x', l: '', r: p => p.resign || p.letGo === S.id ? `<button class="btn sm" data-act="unresign" data-id="${p.id}">Undo</button>` : `<button class="btn sm pri" data-act="pmenu" data-id="${p.id}">Negotiate</button> <button class="btn sm" data-act="letgo" data-id="${p.id}">Let go</button>` }
    ], rows, { sort: { k: 'o', d: 'desc' }, empty: 'No contracts expire this season.' })}
    ${loans.length ? `<p class="note">Loans ending: ${loans.map(p => Fmt.player(p)).join(', ')}. Loan players return to their parent clubs.</p>` : ''}`;
  }

  // ---------------- draft ----------------
  function draft() {
    const Lg = L(), d = Lg.draft;
    if (!d || d.done) {
      const mine = Lg.picks.filter(p => League.isUser(p.tid)).sort((a, b) => a.yr - b.yr || a.rd - b.rd);
      return `${pageHead('SuperDraft', d && d.done ? `The ${d.yr} SuperDraft is complete.` : 'No draft in progress. The next draft is on the league calendar.')}
        <section><h2>Your picks</h2>${table('mypicks', [{ k: 'y', l: 'Year', r: p => p.yr }, { k: 'r', l: 'Round', r: p => p.rd }, { k: 'o', l: 'Original club', r: p => Fmt.team(p.orig) }], mine)}</section>
        ${d && d.done ? `<section><h2>${d.yr} results</h2>${table('dres', [{ k: 'n', l: 'Pick', r: s => d.order.indexOf(s) + 1 }, { k: 't', l: 'Club', r: s => Fmt.team(s.tid) }, { k: 'p', l: 'Player', r: s => { const p = Lg.players[s.pid]; return p ? Fmt.player(p) : '<span class="dim">left the league</span>'; } }], d.order)}</section>` : ''}`;
    }
    const slot = d.order[d.idx]; const onClock = League.isUser(slot.tid);
    const pool = d.pool.map(id => Lg.players[id]).filter(p => p && p.tid === -4);
    return `${pageHead(`MLS SuperDraft ${d.yr}`, `Pick ${d.idx + 1} of ${d.order.length} · Round ${slot.rd} · on the clock: ${Fmt.team(slot.tid)}`,
      `<button class="btn" data-act="dsim" ${onClock ? 'disabled' : ''}>Sim to my pick</button><button class="btn" data-act="dauto">Auto-draft the rest</button>`)}
    <div class="cols c21"><section><h2>Available <small>College and Generation adidas prospects (generated)</small></h2>${table('dpool', [
      { k: 'n', l: 'Player', v: p => p.name, r: p => Fmt.player(p, true) + (p.ga ? ' <span class="tag GA">GA</span>' : '') },
      { k: 'c', l: 'College', v: p => p.college }, { k: 'pos', l: 'Pos', v: p => League.POS.indexOf(p.pos), r: p => Fmt.pos(p.pos) }, { k: 'age', l: 'Age', n: 1, v: p => p.age },
      { k: 'o', l: 'Ovr', n: 1, v: p => p.ovr, r: p => Fmt.ovr(p.ovr) }, { k: 'p', l: 'Pot', n: 1, v: p => p.pot },
      { k: 'x', l: '', r: p => onClock ? `<button class="btn sm pri" data-act="dpick" data-id="${p.id}">Draft</button>` : '' }
    ], pool, { sort: { k: 'p', d: 'desc' } })}</section>
    <section><h2>Board</h2>${table('dboard', [{ k: 'n', l: '#', r: s => d.order.indexOf(s) + 1 }, { k: 't', l: 'Club', r: s => Fmt.team(s.tid, true) }, { k: 'p', l: 'Selection', r: s => s.pid ? Fmt.player(Lg.players[s.pid]) : '' }], d.order.slice(Math.max(0, d.idx - 8), d.idx + 12), { rowCls: s => s === slot ? 'me' : '' })}</section></div>`;
  }

  // ---------------- player ----------------
  function player(id) {
    const Lg = L(), p = Lg.players[id];
    if (!p) return '<div class="empty">This player is no longer in the database.</div>';
    const t = p.tid >= 0 ? Lg.teams[p.tid] : null;
    const status = p.tid >= 0 ? Fmt.team(p.tid) : p.tid === -1 ? 'Free agent' : p.tid === -2 ? 'Retired' : p.tid === -4 ? 'Draft prospect' : h(p.abroad || 'Abroad');
    const b = t ? Rules.budget(t) : null; const row = b && b.rows.find(x => x.p === p);
    const srows = [];
    if (p.real26) srows.push({ s: '2026', k: 'real', x: { tid: p.real26.club, gp: p.real26.gp, g: p.real26.g, a: p.real26.a } });
    for (const s of Object.keys(p.stats)) for (const k of ['mls','po','cup']) { const x = p.stats[s][k]; if (x) srows.push({ s, k, x }); }
    const att = attributes(p);
    const col = v => v >= 80 ? '#137333' : v >= 70 ? '#4caf50' : v >= 60 ? '#c9a227' : v >= 50 ? '#e67c18' : '#c5221f';
    const log = Object.values(Lg.matches).filter(m => m.sid === sid() && m.ps && m.ps[p.id]).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 10);
    return `<div class="ph">${Face.html(p, 'lg')}<div><h1>${h(p.name)}</h1>
      <div class="sub">${Fmt.pos(p.pos)} · ${p.age} years old · ${h(p.nat)} · ${status} ${p.num ? '· #' + p.num : ''}</div>
      <div style="margin-top:6px">${Fmt.tags(p)}${p.generated ? '<span class="tag">Generated player</span>' : ''}</div>
      <div style="margin-top:8px;font-size:15px">Overall ${Fmt.ovr(p.ovr)} · Potential <b>${p.pot}</b> · Value ~${U.money(League.value(p), true)}</div></div>
      <div class="acts">${t && League.isUser(t.tid) ? `<button class="btn" data-act="pmenu" data-id="${p.id}">Manage</button>` : ''}
      ${t && !League.isUser(t.tid) ? `<button class="btn" data-act="toTrade" data-id="${p.id}">Trade for him</button>` : ''}
      ${p.tid === -1 || (p.tid === -3 && p.market) ? `<button class="btn pri" data-act="nego" data-id="${p.id}">Negotiate</button>` : ''}
      <a class="btn" href="#compare" data-act="cmpadd" data-id="${p.id}">Compare</a>
      <label class="btn" title="Use a photo from your computer. It stays in this browser.">Photo<input type="file" accept="image/*" data-act="photo1" data-id="${p.id}" hidden></label>
      ${Photos.get(p) ? `<button class="btn" data-act="photodel" data-id="${p.id}">Remove photo</button>` : ''}
      ${Lg.godMode ? `<button class="btn danger" data-act="gedit" data-id="${p.id}">Edit (God Mode)</button>` : ''}</div></div>
    <div class="cols c3">
      <section><h2>Contract</h2><div class="box"><div class="in"><dl class="kv">
        <dt>Salary</dt><dd>${p.sal ? U.money(p.sal) : '—'} <span class="note">${p.salSrc === 'R' ? 'MLSPA, Apr 2026' : p.sal ? 'estimate' : ''}</span></dd>
        <dt>Through</dt><dd>${p.exp || '—'}${p.resign ? ` <span class="ok">(extended to ${p.resign.exp})</span>` : ''}</dd>
        <dt>Budget charge</dt><dd>${row ? U.money(row.charge) : '—'}</dd>
        <dt>Status</dt><dd>${p.desig === 'DP' ? 'Designated Player' : p.desig === 'U22' ? 'U22 Initiative' : p.hg ? 'Homegrown' : 'Senior/Supplemental'}</dd>
        <dt>Availability</dt><dd class="${p.inj > 0 || p.susp > 0 ? 'err' : ''}">${p.inj > 0 ? h(p.injName) + ', about ' + Fmt0.dur(p.inj) : p.susp > 0 ? p.susp + ' match ban' : 'Fit'}</dd>
        ${p.opt ? '<dt>Option</dt><dd>Club option for one more year <span class="note">estimate</span></dd>' : ''}
        <dt>Condition</dt><dd>${cond(p)}</dd><dt>Morale</dt><dd>${morale(p)}</dd><dt>Form</dt><dd>${formDots(p)}</dd>
        ${p.totw ? `<dt>Team of the Matchday</dt><dd>${p.totw}×</dd>` : ''}
      </dl></div></div></section>
      <section><h2>Attributes</h2><div class="box"><div class="in attr">${att.map(([k, v]) => `<span>${k}</span><b>${v}</b><span class="b"><i style="width:${v}%;background:${col(v)}"></i></span>`).join('')}</div></div></section>
      <section><h2>Recent matches</h2>${table('plog', [
        { k: 'd', l: 'Date', r: m => U.shortDate(m.date) }, { k: 'o', l: 'Opp', r: m => { const side = m.ps[p.id].s; return Fmt.team(side === 0 ? m.away : m.home, true); } },
        { k: 'r', l: 'Res', r: m => Fmt.score(m) }, { k: 'mi', l: 'Min', n: 1, r: m => m.ps[p.id].min }, { k: 'g', l: 'G', n: 1, r: m => m.ps[p.id].g || '' }, { k: 'a', l: 'A', n: 1, r: m => m.ps[p.id].a || '' },
        { k: 'rt', l: 'Rtg', n: 1, r: m => Fmt.rt(m.ps[p.id].rt) }
      ], log, { empty: 'No matches this season.' })}</section>
    </div>
    <section><h2>Career statistics</h2>${table('pst', [
      { k: 's', l: 'Season', r: r => r.s }, { k: 'k', l: 'Comp', r: r => ({ mls: 'MLS', po: 'Playoffs', cup: 'Cups', real: 'MLS (real)' })[r.k] },
      { k: 't', l: 'Club', r: r => typeof r.x.tid === 'number' && r.x.tid >= 0 ? Fmt.team(r.x.tid, true) : h(r.x.tid || '') },
      { k: 'gp', l: 'GP', n: 1, r: r => r.x.gp }, { k: 'mi', l: 'Min', n: 1, r: r => r.x.min != null ? r.x.min : '' },
      { k: 'g', l: 'G', n: 1, r: r => r.x.g }, { k: 'a', l: 'A', n: 1, r: r => r.x.a }, { k: 'xg', l: 'xG', n: 1, r: r => r.x.xg != null ? r.x.xg.toFixed(1) : '' },
      { k: 'sh', l: 'Shots', n: 1, r: r => r.x.sh != null ? r.x.sh : '' }, { k: 'kp', l: 'KP', n: 1, r: r => r.x.kp != null ? r.x.kp : '' },
      { k: 'tk', l: 'Tkl', n: 1, r: r => r.x.tkl != null ? r.x.tkl : '' }, { k: 'cs', l: 'CS', n: 1, r: r => r.x.cs != null && (p.pos === 'GK' || ['CB','LB','RB'].includes(p.pos)) ? r.x.cs : '' },
      { k: 'r', l: 'Rating', n: 1, r: r => r.x.rt != null ? Fmt.rt(r.x.rt / r.x.gp) : '' }
    ], srows, { empty: 'No appearances recorded.' })}
    ${p.real26 ? '<p class="note">2026 (real) is MLS regular season and playoffs from ESPN club stat pages.</p>' : ''}</section>
    <section><h2>Transactions</h2><div class="box"><ul class="plain">${p.log.slice().reverse().map(x => `<li><span class="d">${U.fmtDate(x.d)}</span> ${h(x.t)}</li>`).join('') || '<li class="empty">Nothing yet.</li>'}</ul></div></section>`;
  }

  // ---------------- team ----------------
  function teamPage(tid) {
    const Lg = L(), t = Lg.teams[tid]; if (!t) return '';
    const b = Rules.budget(t);
    return `${pageHead(h(t.name), `${h(seasonLine(tid).txt)} · ${h(t.coach)} · ${h(t.stadium)}`,
      `${!League.isUser(tid) ? `<button class="btn" data-act="tradeWith" data-id="${tid}">Trade with ${h(t.abbr)}</button>` : ''}${Lg.godMode ? `<button class="btn danger" data-act="tedit" data-id="${tid}">Edit club (God Mode)</button>` : ''}`, tid)}
    <p class="note">Budget ${U.money(b.total, true)} used (${U.money(b.room, true)} room) · GAM ${U.money(Math.max(0, b.gamLeft), true)} · ${Rules.dpCount(t)} DP, ${Rules.u22Count(t)} U22 · Intl ${Rules.intl(t).used}/${Rules.intl(t).cap}</p>
    ${rosterTable(tid, League.isUser(tid))}
    ${t.titles.length ? `<section style="margin-top:14px"><h2>Trophies in this save</h2><p>${t.titles.map(x => `${h(x.comp)} ${h(x.yr)}`).join(' · ')}</p></section>` : ''}`;
  }

  // ---------------- history / transactions ----------------
  function history() {
    const Lg = L(), H = Lg.honours;
    const list = (title, arr) => `<section><h2>${title}</h2><div class="scroll" style="max-height:380px;overflow-y:auto">${table('hon-' + title, [{ k: 'y', l: 'Year', r: r => h(r[0]) }, { k: 'w', l: 'Winner', r: r => h(r[1]) }], arr.slice().reverse())}</div></section>`;
    const seasons = Lg.history.slice().reverse().filter(x => x.type !== 'prologue' || x.comps.mlspo);
    return `${pageHead('History', 'Real honours through 2026, then everything won in this save.')}
      <section><h2>Seasons in this save</h2>${table('hist', [
        { k: 's', l: 'Season', r: x => h(x.label) },
        { k: 'c', l: 'MLS Cup', r: x => x.comps.mlspo && x.comps.mlspo.champion != null ? Fmt.team(x.comps.mlspo.champion, true) : '' },
        { k: 'sh', l: 'Shield', r: x => x.shield != null ? Fmt.team(x.shield, true) : '' },
        { k: 'mvp', l: 'MVP', r: x => x.awards && x.awards.mvp ? `<a href="#player-${x.awards.mvp.pid}">${h(x.awards.mvp.name)}</a>` : '' },
        { k: 'gb', l: 'Golden Boot', r: x => x.awards && x.awards.boot ? `<a href="#player-${x.awards.boot.pid}">${h(x.awards.boot.name)}</a> <span class="dim">${h(x.awards.boot.v)}</span>` : '' },
        { k: 'x', l: '', r: x => x.awards ? `<button class="btn sm" data-act="awards" data-s="${x.sid}">All awards</button>` : '' }
      ], seasons, { empty: 'Finish a season to start the record book.' })}</section>
      <div class="cols c3">${list('MLS Cup', H.mlsCup)}${list("Supporters' Shield", H.shield)}${list('U.S. Open Cup', H.usoc)}${list('Leagues Cup', H.leaguesCup)}${list('Canadian Championship', H.canChamp)}${list('Champions Cup', H.ccc || [])}</div>`;
  }
  function transactions() {
    const mine = UI.filter.trMine;
    const rows = L().trans.filter(x => !mine || x.tids.includes(me())).slice(0, 400);
    return `${pageHead('Transactions', '', `<label class="row"><input type="checkbox" data-act="trmine" ${mine ? 'checked' : ''}> My club only</label>`)}
      ${table('trans', [{ k: 'd', l: 'Date', r: x => U.fmtDate(x.d) }, { k: 't', l: 'Type', r: x => `<span class="dim">${h(x.type)}</span>` }, { k: 'x', l: 'Details', r: x => `<span style="white-space:normal">${h(x.text)}</span>` }], rows)}`;
  }

  // ---------------- rules ----------------
  function rules() {
    const r = L().rules;
    const rowsR = [
      ['Salary Budget', U.money(r.salaryBudget), 'Senior Roster (slots 1–20) budget charges'],
      ['Maximum Salary Budget Charge', U.money(r.maxCharge), 'Highest charge for a non-DP after buy-downs'],
      ['Senior Minimum Salary', U.money(r.seniorMin), 'Supplemental slots 21–24'],
      ['Reserve Minimum Salary', U.money(r.reserveMin), 'Supplemental slots 25–30, age 24 and under'],
      ['Roster size', r.rosterMax + ' (20 Senior + 10 Supplemental)', 'Off-roster Homegrowns (21 and under) do not count'],
      ['Designated Players', 'Up to 3 (three-DP model) or 2 (U22 model)', `Charge ${U.money(r.maxCharge)}; age 21–23 ${U.money(r.dpYoung23)}; 20 and under ${U.money(r.dpYoung20)}`],
      ['U22 Initiative', 'Up to 3 or 4 by model', `Charge ${U.money(r.u22Charge)} (20 and under ${U.money(r.u22Charge20)})`],
      ['TAM per season', U.money(r.tamPerSeason), `Non-DPs earning above ${U.money(r.maxCharge)} and up to ${U.money(r.tamCeiling)}`],
      ['GAM annual allocation', U.money(r.gamAnnual), 'Tradable; buys down to the lesser of 50% of the charge or $150,000'],
      ['International slots', `${r.intlSlotsDefault} per club (241 league-wide)`, 'Tradable; Canadian clubs have extra rules and need 3 Canadians'],
      ['Yellow card accumulation', `Ban every ${r.yellowAccum} yellows (league)`, 'Reds: at least one match'],
      ['Buyouts', `${r.buyoutsPerSeason} per season`, 'Waiving otherwise leaves the charge on the budget'],
      ['Matchday', `${r.benchSize} substitutes, ${r.subsAllowed} changes`, '']
    ];
    return `${pageHead('League rules', `2026 MLS Roster Rules and Regulations (TAM uses the published 2027 figure). ${L().godMode ? 'Edit them in Settings.' : 'Turn on God Mode to edit.'}`)}
    ${table('rules', [{ k: 'a', l: 'Rule', r: x => `<b>${h(x[0])}</b>` }, { k: 'b', l: 'Value', r: x => h(x[1]) }, { k: 'c', l: 'Notes', r: x => `<span style="white-space:normal" class="dim">${h(x[2])}</span>` }], rowsR)}
    <div class="cols c2" style="margin-top:16px">
      <section><h2>Season formats</h2><p><b>2027 Sprint Season.</b> 14 matches against conference opponents, then the top eight per conference in a single-elimination bracket.</p>
        <p><b>2027–28 onward.</b> Summer-to-spring calendar with a winter break. MLS hasn't published the format, so the game uses 34 matches and the 2026 playoff structure, marked as projected.</p></section>
      <section><h2>Where the data comes from</h2>
        <p>Squads: club squad lists (Sept–Oct 2026). Salaries: MLSPA guaranteed compensation from the April 2026 salary guide where a player appears in it; later signings are estimates (marked with *). 2026 player stats: ESPN club stat pages (not available for NYCFC, the Red Bulls and Austin). Standings, honours and the 2027 Champions Cup field are real.</p>
        <p>Ratings, ages, contract end years and attributes are estimates. Faces are illustrations generated by facesjs and don't depict the real players, unless you add your own photos in Settings.</p></section>
    </div>`;
  }

  // ---------------- settings ----------------
  function settings() {
    const Lg = L(), r = Lg.rules;
    const editable = ['salaryBudget','maxCharge','seniorMin','reserveMin','rosterMax','seniorMax','tamPerSeason','tamCeiling','gamAnnual','u22ModelGam','intlSlotsDefault','yellowAccum','subsAllowed','buyoutsPerSeason'];
    const th = (() => { try { return localStorage.getItem('mlsgm.theme') || 'system'; } catch (e) { return 'system'; } })();
    return `${pageHead('Settings', h(Lg.name) + (Lg.godModeEver ? ' · God Mode has been used in this league' : ''))}
    <div class="cols c2">
      <section><h2>League</h2>
        <div class="field"><label for="lgname">League name</label><input type="text" id="lgname" value="${h(Lg.name)}" data-act="lgname"></div>
        <div class="field"><label>Clubs you control (Ctrl/Cmd-click for hot-seat play)</label><select multiple size="8" data-act="userteams" style="height:auto">${Lg.teams.map(t => `<option value="${t.tid}" ${Lg.userTids.includes(t.tid) ? 'selected' : ''}>${h(t.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Theme</label><select data-act="theme">${['system','light','dark'].map(x => `<option ${th === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="field"><label>Default live-match speed</label><select data-act="livespeed">${[1, 2, 4, 8].map(x => `<option value="${x}" ${(Lg.settings.liveSpeed || 2) === x ? 'selected' : ''}>${x}x</option>`).join('')}</select></div></section>
      <section><h2>Save &amp; share</h2>
        <p class="note">Leagues save in this browser after every step. Export a league file to back it up or hand it to friends.</p>
        <div class="row"><button class="btn" data-act="save">Save now</button><button class="btn" data-act="export">Download league file</button><button class="btn" data-act="copyexp">Copy league file</button>
        <label class="btn">Import<input type="file" accept=".json,application/json" data-act="import" hidden></label></div>
        <div class="row" style="margin-top:10px"><button class="btn" data-act="newgame">New league</button><button class="btn danger" data-act="delete">Delete this league</button></div></section>
      <section><h2>Player photos</h2>
        <p class="note">Faces are drawn illustrations by default. You can use your own photos instead: name each file after the player (<span class="kbd">Hany Mukhtar.jpg</span>) and drop them here. They're stored only in this browser and aren't included in league files.</p>
        <div class="drop" data-drop="photos">Drop images here, or <label class="lnk">choose files<input type="file" accept="image/*" multiple data-act="photosmany" hidden></label></div>
        <div class="row" style="margin-top:8px"><span class="note">${Photos.count()} photo${Photos.count() === 1 ? '' : 's'} saved</span>${Photos.count() ? '<button class="btn sm danger" data-act="photosclear">Remove all</button>' : ''}</div></section>
      <section><h2>God Mode</h2>
        <label class="row"><input type="checkbox" data-act="god" ${Lg.godMode ? 'checked' : ''}> God Mode</label>
        <p class="note">Edit any player or club, force trades, sign anyone, ignore compliance, create players and change league rules. Turning it on marks the league permanently.</p>
        ${Lg.godMode ? `<label class="row"><input type="checkbox" data-act="ignorecomp" ${Lg.ignoreCompliance ? 'checked' : ''}> Ignore roster compliance for my clubs</label>
        <div class="row" style="margin-top:8px"><button class="btn" data-act="gcreate">Create player</button><button class="btn" data-act="tedit" data-id="${me()}">Edit my club</button></div>` : ''}</section>
      ${Lg.godMode ? `<section><h2>League rules</h2>${editable.map(k => `<div class="field"><label>${h(k)}</label><input type="number" value="${r[k]}" data-act="rule" data-k="${k}"></div>`).join('')}<button class="btn" data-act="rulesreset">Reset to 2026 rules</button></section>` : ''}
    </div>`;
  }

  // ---------------- offers ----------------
  function offers() {
    const Lg = L(), list = (Lg.offers || []).filter(o => Lg.userTids.includes(o.offer.a));
    const pkg = s => [...s.pids.map(id => { const p = Lg.players[id]; return p ? `${Fmt.player(p)} <span class="dim">${p.pos} · ${p.age} · ${p.ovr} · ${U.money(p.sal, true)}</span>` : ''; }), s.gam ? U.money(s.gam, true) + ' GAM' : '', s.intl ? s.intl + ' international slot' + (s.intl > 1 ? 's' : '') : '', ...s.picks.map(k => `${Lg.picks[k].yr} SuperDraft R${Lg.picks[k].rd} (${Lg.teams[Lg.picks[k].orig].abbr})`)].filter(Boolean).join('<br>');
    return `${pageHead('Trade offers', 'Other clubs come to you when they need a player you have. Offers lapse after ten days.', '<a class="btn" href="#block">Shop a player</a>')}
    ${list.length ? list.map(o => `<div class="box" style="margin-bottom:10px"><div class="in">
      <div class="row">${Fmt.team(o.offer.b)}<span class="dim">· ${Trade.mode(Lg.teams[o.offer.b])} · received ${U.shortDate(o.date)}, expires ${U.shortDate(o.expires)}</span><span class="spacer"></span>
      <button class="btn sm go" data-act="offacc" data-id="${o.id}">Accept</button><button class="btn sm" data-act="offopen" data-id="${o.id}">Counter</button><button class="btn sm" data-act="offdec" data-id="${o.id}">Decline</button></div>
      <div class="cols c2" style="margin-top:8px"><div><div class="note">You send</div>${pkg(o.offer.give)}</div><div><div class="note">You get</div>${pkg(o.offer.get)}</div></div></div></div>`).join('') : '<div class="empty">No offers on the table.</div>'}`;
  }

  // ---------------- team of the matchday ----------------
  function totw() {
    const Lg = L(), S = Lg.cur, all = S.totw || [];
    const i = UI.tab.totw == null || UI.tab.totw >= all.length ? all.length - 1 : +UI.tab.totw;
    if (i < 0) return `${pageHead('Team of the Matchday', 'Picked after every MLS matchday.')}<div class="empty">No matchdays played yet this season.</div>`;
    const w = all[i];
    const rows = { FWD: [], MID: [], DEF: [], GK: [] };
    const grp = sl => sl === 'GK' ? 'GK' : ['CB','LB','RB'].includes(sl) ? 'DEF' : ['DM','CM','AM'].includes(sl) ? 'MID' : 'FWD';
    w.xi.forEach(x => rows[grp(x.sl)].push(x));
    const card = x => { const p = Lg.players[x.pid]; const m = Lg.matches[x.mid]; const s = m && m.ps[x.pid]; return `<a class="tw" href="#player-${p.id}">${Face.html(p, 'md')}<b>${h(p.name)}</b><span>${Lg.teams[x.tid].abbr} · ${Fmt.rt(x.rt)}${s && s.g ? ' · ' + s.g + 'G' : ''}${s && s.a ? ' · ' + s.a + 'A' : ''}</span></a>`; };
    const cnt = {}; all.forEach(x => x.xi.forEach(y => cnt[y.pid] = (cnt[y.pid] || 0) + 1));
    const most = Object.keys(cnt).map(id => Lg.players[id]).filter(Boolean).sort((a, b) => cnt[b.id] - cnt[a.id]).slice(0, 12);
    return `${pageHead('Team of the Matchday', `${h(S.label)} · Matchday ${w.round}, best match rating at each position (4-3-3, 45+ minutes).`,
      `<select data-act="totwpick">${all.map((x, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>Matchday ${x.round}</option>`).join('')}</select>`)}
    <div class="cols c21"><div class="totw">${['FWD','MID','DEF','GK'].map(k => `<div class="twrow">${rows[k].map(card).join('')}</div>`).join('')}</div>
    <section><h2>Most selections this season</h2>${table('totwm', [{ k: 'n', l: 'Player', r: p => Fmt.player(p) }, { k: 't', l: 'Club', r: p => Fmt.team(p.tid, true) }, { k: 'c', l: 'Picks', n: 1, r: p => cnt[p.id] }], most, { empty: '—' })}</section></div>`;
  }

  // ---------------- compare ----------------
  function compare() {
    const Lg = L(); UI.cmp = (UI.cmp || []).filter(id => Lg.players[id]).slice(-3);
    const ps = UI.cmp.map(id => Lg.players[id]);
    const pick = `<input type="text" list="cmplist" placeholder="Add a player…" data-act="cmpfind" style="width:220px"><datalist id="cmplist">${Object.values(Lg.players).filter(p => p.tid >= -1).map(p => `<option value="${h(p.name)}">`).join('')}</datalist>`;
    if (!ps.length) return `${pageHead('Compare players', 'Up to three players side by side.', pick)}<div class="empty">Add players here or with the Compare button on any player page.</div>`;
    const tot = p => seasonTot(p);
    const rows = [
      ['Club', p => p.tid >= 0 ? Fmt.team(p.tid, true) : 'Free agent'], ['Position', p => Fmt.pos(p.pos)], ['Age', p => p.age], ['Nationality', p => h(p.nat)],
      ['Overall', p => Fmt.ovr(p.ovr), p => p.ovr], ['Potential', p => p.pot, p => p.pot], ['Salary', p => U.money(p.sal, true)], ['Contract', p => p.exp], ['Value', p => U.money(League.value(p), true), p => League.value(p)],
      ...[...new Set(ps.flatMap(p => Object.keys(p.attr || {})))].map(k => [ATTR_NAMES[k], p => p.attr && p.attr[k] != null ? p.attr[k] : '—', p => p.attr && p.attr[k] != null ? p.attr[k] : -1]),
      ['Games', p => tot(p).gp, p => tot(p).gp], ['Goals', p => tot(p).g, p => tot(p).g], ['Assists', p => tot(p).a, p => tot(p).a],
      ['xG', p => (tot(p).xg || 0).toFixed(1), p => tot(p).xg || 0], ['Avg rating', p => tot(p).gp ? Fmt.rt(tot(p).avg) : '—', p => tot(p).gp ? tot(p).avg : 0],
      ['2026 (real) G/A', p => p.real26 ? `${p.real26.g} / ${p.real26.a} in ${p.real26.gp}` : '—']
    ];
    return `${pageHead('Compare players', 'This season\'s numbers; best value in each row is bold.', pick + '<button class="btn" data-act="cmpclear">Clear</button>')}
    <div class="scroll"><table class="cmp"><thead><tr><th></th>${ps.map(p => `<th>${Face.html(p, 'md')}<div>${Fmt.player(p)}</div><button class="btn sm" data-act="cmprm" data-id="${p.id}">Remove</button></th>`).join('')}</tr></thead>
    <tbody>${rows.map(([l, f, v]) => { const vals = v ? ps.map(v) : null; const best = vals ? Math.max(...vals) : null; return `<tr><th>${l}</th>${ps.map((p, i) => `<td class="${vals && ps.length > 1 && vals[i] === best ? 'best' : ''}">${f(p)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  }


  // ---------------- markets (play-money prediction market) ----------------
  const cents = c => c + '¢';
  const usd = v => (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2);
  function spark(key, w, hgt) {
    const hs = (L().book && L().book.hist[key]) || [];
    if (hs.length < 2) return '';
    const W = w || 90, H = hgt || 26, n = hs.length, max = Math.max(...hs.map(x => x[1])), min = Math.min(...hs.map(x => x[1]));
    const span = Math.max(4, max - min);
    const pts = hs.map((x, i) => `${(i / (n - 1) * W).toFixed(1)},${(H - 2 - (x[1] - min) / span * (H - 4)).toFixed(1)}`).join(' ');
    const up = hs[n - 1][1] >= hs[0][1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--good)' : 'var(--bad)'}" stroke-width="1.5"/></svg>`;
  }
  const chg = key => { const hs = (L().book && L().book.hist[key]) || []; if (hs.length < 2) return ''; const d = hs[hs.length - 1][1] - hs[Math.max(0, hs.length - 8)][1]; return d ? `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : ''; };
  const yn = (key, q) => `<button class="yes" data-act="bet" data-k="${key}" data-side="yes">Yes ${cents(q.yes)}</button><button class="no" data-act="bet" data-k="${key}" data-side="no">No ${cents(q.no)}</button>`;
  function marketMatch(mm) {
    const m = mm.m, nm = { H: Season.name(m.home), D: 'Draw', A: Season.name(m.away), O: 'Over 2.5 goals', W: Season.name(m.home) + ' (to advance)', X: Season.name(m.away) + ' (to advance)' };
    const crest = { H: Fmt.crest(m.home, 'sm'), A: Fmt.crest(m.away, 'sm'), W: Fmt.crest(m.home, 'sm'), X: Fmt.crest(m.away, 'sm'), D: '<span class="mk-ic">=</span>', O: '<span class="mk-ic">2.5</span>' };
    const live = G.live && G.live.mid === m.id;
    return `<div class="mk"><div class="mk-h"><a href="#match-${m.id}">${h(Season.name(m.home))} vs ${h(Season.name(m.away))}</a><span>${live ? '<b class="livedot">● LIVE</b> ' + h(Match.clock(G.live.S)) + "' · " + G.live.S.score.join('–') : U.shortDate(m.date) + ' · ' + h(Season.COMP[m.comp] || m.comp)}</span></div>
      ${mm.rows.map(r => `<div class="mk-r">${crest[r.o]}<span class="mk-q">${h(nm[r.o])}</span><b class="mk-p">${Math.round(r.q.p * 100)}%</b>${yn(r.key, r.q)}</div>`).join('')}</div>`;
  }
  function marketFuture(f) {
    const Lg = L();
    const who = r => f.k === 'mvp' || f.k === 'boot' ? (() => { const p = Lg.players[r.id]; const s = p.stats[Lg.cur.id] && p.stats[Lg.cur.id].mls; return `${Face.html(p)}<span class="mk-q"><a href="#player-${p.id}">${h(p.name)}</a><small>${Lg.teams[p.tid] ? Lg.teams[p.tid].abbr : ''}${s ? ` · ${s.g} G, ${s.a} A, ${(s.rt / s.gp).toFixed(2)}` : ''}</small></span>`; })() : `${Fmt.crest(r.id, 'sm')}<span class="mk-q"><a href="#team-${r.id}">${h(Season.name(r.id))}</a></span>`;
    return `<div class="mk"><div class="mk-h"><b>${h(f.title)}</b><span>${f.rows.length} outcomes shown</span></div>
      ${f.rows.map(r => `<div class="mk-r">${who(r)}${spark(r.key, 70, 22)}<b class="mk-p">${Math.round(r.q.p * 100)}%</b>${chg(r.key)}${yn(r.key, r.q)}</div>`).join('')}</div>`;
  }
  function book() {
    const b = Book.st(), tab = UI.tab.book || 'games';
    const open = b.pos.map(p => ({ p, v: Book.value(p) }));
    const posVal = U.sum(open, x => x.v != null ? x.v : x.p.cost);
    const total = b.bal + posVal, pnl = total - Book.START;
    const tabs = [['games', 'Games'], ['futures', 'Futures'], ['awards', 'Awards'], ['port', `Portfolio${b.pos.length ? ' (' + b.pos.length + ')' : ''}`], ['done', 'History']];
    let body = '';
    if (tab === 'games') {
      const ms = Book.matchMarkets(10);
      const mine = ms.filter(x => L().userTids.includes(x.m.home) || L().userTids.includes(x.m.away));
      const rest = ms.filter(x => !mine.includes(x));
      body = ms.length ? `${mine.length ? `<h2>Your club</h2><div class="mk-grid">${mine.map(marketMatch).join('')}</div>` : ''}<h2>Next 10 days</h2><div class="mk-grid">${rest.map(marketMatch).join('') || '<div class="empty">No other MLS games in the next 10 days.</div>'}</div>`
        : '<div class="empty">No MLS games in the next 10 days. Markets open about a week before kick-off.</div>';
    } else if (tab === 'futures' || tab === 'awards') {
      const fs = Book.futures().filter(f => (tab === 'awards') === (f.k === 'mvp' || f.k === 'boot'));
      body = fs.length ? `<div class="mk-grid two">${fs.map(marketFuture).join('')}</div>` : `<div class="empty">${tab === 'awards' ? 'Award markets open once the regular season is a couple of matchdays old and close when the regular season ends.' : 'No futures open right now. They reopen with the next season.'}</div>`;
    } else if (tab === 'port') {
      body = table('bkpos', [
        { k: 'q', l: 'Contract', r: x => { const lb = Book.label(x.p.key); return `<b>${h(lb.q)}</b><div class="dim">${h(lb.title)}</div>`; } },
        { k: 's', l: 'Side', r: x => `<span class="bside ${x.p.side}">${x.p.side.toUpperCase()}</span>` },
        { k: 'n', l: 'Qty', n: 1, r: x => x.p.qty },
        { k: 'a', l: 'Avg', n: 1, r: x => cents(Math.round(x.p.cost / x.p.qty * 100)) },
        { k: 'c', l: 'Cost', n: 1, r: x => usd(x.p.cost) },
        { k: 'v', l: 'Value', n: 1, r: x => x.v == null ? '<span class="dim">settling</span>' : usd(x.v) },
        { k: 'pl', l: 'P&L', n: 1, r: x => x.v == null ? '' : `<span class="${x.v >= x.p.cost ? 'ok' : 'err'}">${usd(x.v - x.p.cost)}</span>` },
        { k: 'w', l: 'Pays', n: 1, r: x => usd(x.p.qty) },
        { k: 'x', l: '', r: x => x.v == null ? '' : `<button class="btn sm" data-act="betsell" data-id="${x.p.id}">Sell</button>` }
      ], open, { empty: 'No open positions. Buy a contract from Games, Futures or Awards.' });
    } else {
      body = table('bkdone', [
        { k: 'd', l: 'Date', r: x => U.shortDate(x.date) },
        { k: 'q', l: 'Contract', r: x => h(Book.label(x.key).q) },
        { k: 's', l: 'Side', r: x => `<span class="bside ${x.side}">${x.side.toUpperCase()}</span>` },
        { k: 'n', l: 'Qty', n: 1, r: x => x.qty },
        { k: 'c', l: 'Cost', n: 1, r: x => usd(x.cost) },
        { k: 'p', l: 'Returned', n: 1, r: x => usd(x.paid) },
        { k: 'r', l: 'Result', r: x => `<span class="${x.how === 'won' ? 'ok' : x.how === 'lost' ? 'err' : 'dim'}">${{ won: 'Won', lost: 'Lost', sold: 'Sold', void: 'Voided' }[x.how]}</span> <span class="${x.paid >= x.cost ? 'ok' : 'err'}">${usd(x.paid - x.cost)}</span>` }
      ], b.done, { empty: 'Nothing settled yet.' });
    }
    return `${pageHead('Markets', 'Play-money prediction markets. Each contract pays $1 if it happens and $0 if not; the price is the market\'s chance. Prices come from the sim\'s own projections.',
      `<div class="bk-sum"><div><small>Cash</small><b>${usd(b.bal)}</b></div><div><small>Positions</small><b>${usd(posVal)}</b></div><div><small>All-time</small><b class="${pnl >= 0 ? 'ok' : 'err'}">${pnl >= 0 ? '+' : ''}${usd(pnl)}</b></div></div>`)}
    <div class="links">${tabs.map(([k, l]) => `<a href="#" data-act="tab" data-g="book" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>
    ${body}
    <p class="note">Yes and No prices add up to a little over $1; that 1–2¢ is the spread. You can sell an open position back at the bid before it settles. Match results are after 90 minutes; "to advance" markets include extra time and penalties. ${L().godMode ? '<a href="#" data-act="bookreset">Reset balance to $1,000</a>' : ''}</p>`;
  }
  function ticket(key, side) {
    const q = Book.quote(key); if (!q) return null;
    const lb = Book.label(key), px = side === 'yes' ? q.yes : q.no, b = Book.st();
    const def = Math.max(1, Math.min(Math.floor(b.bal / (px / 100)), Math.round(25 / (px / 100))));
    return { title: h(lb.q), body: `<div class="tk"><div class="dim">${h(lb.title)}</div>
      <div class="tk-side"><button class="yes ${side === 'yes' ? 'on' : ''}" data-act="bet" data-k="${key}" data-side="yes">Yes ${cents(q.yes)}</button><button class="no ${side === 'no' ? 'on' : ''}" data-act="bet" data-k="${key}" data-side="no">No ${cents(q.no)}</button></div>
      <div class="field"><label for="tkq">Contracts</label><input type="number" id="tkq" min="1" step="1" value="${def}" data-act="tkq" data-px="${px}"></div>
      <div class="row">${[10, 25, 50, 100].map(v => `<button class="btn sm" data-act="tkamt" data-v="${v}" data-px="${px}">$${v}</button>`).join('')}<button class="btn sm" data-act="tkamt" data-v="max" data-px="${px}">Max</button></div>
      <dl class="kv" id="tksum"></dl><div class="note">Cash available: ${usd(b.bal)}. Market chance: ${Math.round(q.p * 100)}%.</div></div>`,
      foot: `<button class="btn pri" data-act="betbuy" data-k="${key}" data-side="${side}">Buy ${side.toUpperCase()} at ${cents(px)}</button>` };
  }

  // ---------------- new game ----------------
  function welcome(saves) {
    const pick = UI.newTid != null ? UI.newTid : 8;
    const teams = LEAGUE_DATA.teams;
    const grid = conf => teams.map((t, i) => ({ t, i })).filter(x => x.t.conf === conf).map(({ t, i }) => `<button class="${i === pick ? 'on' : ''}" data-act="newpick" data-id="${i}"><span class="crest" style="background:${t.c1};color:${Fmt.contrast(t.c1)};box-shadow:inset 0 0 0 2px ${t.c2}">${h(t.abbr)}</span><span><b>${h(t.name)}</b><small>2026: ${(() => { const r = LEAGUE_DATA.table2026[t.conf].findIndex(x => x[0] === t.abbr); const x = LEAGUE_DATA.table2026[t.conf][r]; return `${U.ord(r + 1)}, ${x[1] * 3 + x[2]} pts`; })()}</small></span></button>`).join('');
    const tt = teams[pick];
    return `<div class="welcome">
      <h1>MLS General Manager</h1>
      <p class="lead">Take over an MLS club the week of MLS Cup 2026. Real squads and salaries, the 2026 roster rules, the 2027 Sprint Season, every cup, and a live match centre.</p>
      ${saves.length ? `<section><h2>Continue a league</h2>${table('saves', [
        { k: 'n', l: 'League', r: s => `<b>${h(s.name)}</b>` }, { k: 't', l: 'Club', r: s => h(s.team) }, { k: 'd', l: 'In-game date', r: s => U.fmtDate(s.date) },
        { k: 'u', l: 'Last played', r: s => new Date(s.updated).toLocaleString() }, { k: 'x', l: '', r: s => `<button class="btn sm pri" data-act="load" data-id="${s.id}">Load</button> <button class="btn sm danger" data-act="delsave" data-id="${s.id}">Delete</button>` }
      ], saves)}</section>` : ''}
      <section><h2>New league</h2>
        <div class="box" style="margin-bottom:12px"><div class="in row">
          <span class="crest lg" style="background:${tt.c1};color:${Fmt.contrast(tt.c1)};box-shadow:inset 0 0 0 2px ${tt.c2}">${h(tt.abbr)}</span><b style="font-size:16px">${h(tt.name)}</b>
          <span class="spacer"></span><label>League name <input type="text" id="ng-name" value="My MLS League"></label>
          <label class="row"><input type="checkbox" id="ng-god"> God Mode</label>
          <button class="btn go" data-act="newstart">Start</button>
          <label class="btn">Import file<input type="file" accept=".json,application/json" data-act="import" hidden></label></div></div>
        <h3>Eastern Conference</h3><div class="pick">${grid('E')}</div>
        <h3 style="margin-top:14px">Western Conference</h3><div class="pick">${grid('W')}</div>
      </section></div>`;
  }

  return { book, ticket, offers, totw, compare, odds, home, roster, tactics, cap, schedule, standings, power, playoffs, cups, stats, teamstats, awards, injuries, trade, block, freeagents, market, resign, draft, player, team: teamPage, history, transactions, rules, settings, welcome, rosterTable, seasonTot };
})();
