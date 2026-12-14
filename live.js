// Match centre: the live match view and the report page for finished matches.
// Layout follows FotMob: score header, Facts / Lineups / Stats tabs, momentum
// chart, live player ratings.
const Live = (function () {
  const L = () => G.L;
  const COORD = {
    '4-3-3': [[50,92],[14,70],[37,76],[63,76],[86,70],[50,58],[31,44],[69,44],[17,22],[83,22],[50,14]],
    '4-2-3-1': [[50,92],[14,70],[37,76],[63,76],[86,70],[37,58],[63,58],[50,38],[17,28],[83,28],[50,13]],
    '4-4-2': [[50,92],[14,70],[37,76],[63,76],[86,70],[14,42],[38,50],[62,50],[86,42],[38,16],[62,16]],
    '3-5-2': [[50,92],[27,76],[50,79],[73,76],[11,46],[50,60],[34,44],[66,40],[89,46],[38,16],[62,16]],
    '5-3-2': [[50,92],[9,62],[29,76],[50,79],[71,76],[91,62],[50,56],[29,42],[71,42],[38,16],[62,16]],
    '4-1-4-1': [[50,92],[14,70],[37,76],[63,76],[86,70],[50,60],[15,36],[38,42],[62,42],[85,36],[50,14]]
  };
  const ICON = {
    goal: '<svg class="ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#fff" stroke="#222" stroke-width="1.2"/><path d="M8 4.2l2.6 1.9-1 3.1H6.4l-1-3.1z" fill="#222"/></svg>',
    og: '<svg class="ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#fff" stroke="#d93025" stroke-width="1.6"/><path d="M8 4.2l2.6 1.9-1 3.1H6.4l-1-3.1z" fill="#d93025"/></svg>',
    yc: '<svg class="ico" viewBox="0 0 16 16"><rect x="4" y="2" width="8" height="12" rx="1.5" fill="#f9c700"/></svg>',
    rc: '<svg class="ico" viewBox="0 0 16 16"><rect x="4" y="2" width="8" height="12" rx="1.5" fill="#d93025"/></svg>',
    sub: '<svg class="ico" viewBox="0 0 16 16"><path d="M3 6h8l-2.5-2.5M13 10H5l2.5 2.5" fill="none" stroke="#1e8e3e" stroke-width="1.8" stroke-linecap="round"/></svg>',
    inj: '<svg class="ico" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="3" fill="#d93025"/><path d="M8 4v8M4 8h8" stroke="#fff" stroke-width="2.2"/></svg>',
    miss: '<svg class="ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="none" stroke="#9aa0a6" stroke-width="1.4"/><path d="M5 5l6 6M11 5l-6 6" stroke="#9aa0a6" stroke-width="1.6"/></svg>'
  };

  // Normalises a live state or a finished match into one shape.
  function data(mid) {
    const lv = G.live && G.live.mid === mid ? G.live : null;
    const m = L().matches[mid];
    if (lv && lv.S.sides) {
      const S = lv.S;
      const tot = S.possTicks[0] + S.possTicks[1] || 1;
      const ts = S.ts.map((t, i) => Object.assign({}, t, { poss: Math.round(S.possTicks[i] / tot * 100) }));
      const players = Object.keys(S.ps).map(pid => { const x = S.ps[pid]; return Object.assign({ pid: +pid, rt: Match.rating(S, +pid) }, x, { offMin: x.off }); });
      const onIdx = S.sides.map(s => { const map = {}; s.on.forEach(o => map[o.idx] = o.pid); return map; });
      return { live: true, S, m, sides: S.sides.map(s => ({ id: s.id, name: s.name, abbr: s.abbr, ext: s.ext, form: s.form, ment: s.ment })), score: S.score, pens: S.pens, done: S.done,
        clock: S.done ? 'FT' : (S.ev.length && S.ev[S.ev.length - 1].type === 'ht' && !S.ev[S.ev.length - 1].clock.startsWith('P') && S.min % 45 === 0 ? 'HT' : Match.clock(S) + "'"),
        ev: S.ev, ts, players, onIdx, mom: S.mom.map(x => x.v), potm: players.length ? players.slice().sort((a, b) => b.rt - a.rt)[0].pid : null };
    }
    if (!m) return null;
    const sides = [m.home, m.away].map((id, i) => typeof id === 'string' ? { id, name: L().ext[id].name, abbr: L().ext[id].abbr, ext: true } : { id, name: L().teams[id].name, abbr: L().teams[id].abbr, form: m.lu && m.lu[i] && m.lu[i].form });
    const players = m.ps ? Object.keys(m.ps).map(pid => { const x = m.ps[pid]; return { pid: +pid, side: x.s, slot: x.sl, start: !!x.st, on: x.on, offMin: x.off, min: x.min, g: x.g, a: x.a, sh: x.sh, sot: x.sot, kp: x.kp, pas: x.pas, pasc: x.pasc, tkl: x.tkl, int: x.int, sav: x.sav, yc: x.yc, rc: x.rc, xg: x.xg, rt: x.rt }; }) : [];
    const onIdx = [0, 1].map(i => { const map = {}; const lu = m.lu && m.lu[i]; if (lu) lu.xi.forEach((pid, k) => { if (pid != null) map[k] = pid; }); return map; });
    const ev = (m.ev || []).map(e => Object.assign({}, e, { clock: e.clock || String(e.min) }));
    return { live: false, m, sides, score: [m.hg, m.ag], pens: m.pens, done: m.played, clock: m.played ? 'FT' : '', ev, ts: m.ts, players, onIdx, mom: m.mom || [], potm: m.potm };
  }

  // Home keeps its primary colour; away switches to its secondary when the two clash.
  function colors(d) {
    const base = d.sides.map((s, i) => typeof s.id === 'number' ? [L().teams[s.id].c1, L().teams[s.id].c2] : [i ? '#5f6368' : '#80868b', '#bdc1c6']);
    const rgb = x => { const c = x.replace('#', ''); return [0, 2, 4].map(k => parseInt(c.substr(k, 2), 16)); };
    const dist = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    let away = base[1][0];
    if (dist(base[0][0], away) < 90) away = dist(base[0][0], base[1][1]) > 90 ? base[1][1] : '#9aa0a6';
    return [base[0][0], away];
  }
  const nm = pid => { const p = L().players[pid]; return p ? p.name : ''; };
  const short = pid => { const p = L().players[pid]; if (!p) return ''; const parts = p.name.split(' '); return parts.length > 1 ? parts.slice(1).join(' ') : p.name; };
  const plink = pid => { const p = L().players[pid]; return p ? `<a href="#player-${pid}">${h(p.name)}</a>` : ''; };

  function header(d) {
    const m = d.m;
    const comp = `${Fmt.compName(m.comp)}${m.comp === 'mls' ? ' · Matchday ' + m.round : m.stage ? ' · ' + m.stage : ''}`;
    const venue = typeof m.home === 'number' && !m.neutral ? L().teams[m.home].stadium : '';
    const scorers = si => d.ev.filter(e => e.type === 'goal' && e.side === si).map(e => `${e.pid ? h(short(e.pid)) : ''} ${e.clock || e.min}'${e.pen ? ' (P)' : ''}`).join('<br>');
    const reds = si => d.ev.filter(e => e.type === 'rc' && e.side === si).map(e => ICON.rc).join('');
    const status = d.done ? `<span class="mc-clock ft">${d.pens ? 'Pens' : m.et ? 'AET' : 'FT'}</span>` : d.live ? `<span class="mc-clock live">${d.clock}</span>` : `<span class="mc-clock ft">${U.shortDate(m.date)}</span>`;
    return `<div class="mc-head">
      <div class="mc-meta"><span>${h(comp)}</span><span>·</span><span>${U.fmtDate(m.date, true)}</span>${venue ? `<span>·</span><span>${h(venue)}</span>` : ''}</div>
      <div class="mc-score">
        <div class="mc-team">${Fmt.crest(m.home, 'xl')}<span>${typeof m.home === 'number' ? `<a href="#team-${m.home}" style="color:inherit">${h(d.sides[0].name)}</a>` : h(d.sides[0].name)} ${reds(0)}</span></div>
        <div class="mc-mid"><div class="big">${d.score[0]} - ${d.score[1]}</div>${status}
          ${d.pens ? `<div class="note" style="margin-top:4px">${d.pens[0]}–${d.pens[1]} on penalties</div>` : ''}${m.agg && d.done ? `<div class="note">Aggregate ${m.agg[0] + d.score[0]}–${m.agg[1] + d.score[1]}</div>` : ''}</div>
        <div class="mc-team away">${Fmt.crest(m.away, 'xl')}<span>${typeof m.away === 'number' ? `<a href="#team-${m.away}" style="color:inherit">${h(d.sides[1].name)}</a>` : h(d.sides[1].name)} ${reds(1)}</span></div>
      </div>
      <div class="mc-scorers"><div class="r">${scorers(0)}</div><div></div><div>${scorers(1)}</div></div>
      ${d.live ? controls(d) : ''}
    </div>`;
  }

  function controls(d) {
    const lv = G.live; const sp = lv.speed || 2;
    if (d.done) return `<div class="mc-ctl"><button class="btn go" data-act="livedone">Continue</button><a class="btn" href="#match-${d.m.id}" data-act="livedone-stay">Match report</a></div>`;
    const mine = d.sides.findIndex(s => !s.ext && League.isUser(s.id));
    return `<div class="mc-ctl">
      <button class="btn ${lv.paused ? 'go' : ''}" data-act="livepause">${lv.paused ? 'Resume' : 'Pause'}</button>
      ${[1, 2, 4, 8].map(x => `<button class="btn sm ${sp === x ? 'on' : ''}" data-act="livespeed" data-v="${x}">${x}x</button>`).join('')}
      <button class="btn" data-act="liveskip" data-v="half">To half-time</button><button class="btn" data-act="liveskip" data-v="end">To full time</button>
      ${mine >= 0 ? `<button class="btn pri" data-act="livechanges">Changes${lv.S.sides[mine].subs ? ` (${L().rules.subsAllowed - lv.S.sides[mine].subs} subs left)` : ''}</button>` : ''}
    </div>`;
  }

  function facts(d) {
    const rows = [];
    const list = d.ev.filter(e => ['goal','yc','rc','sub','inj','penmiss','ht','ft','pengoal','penfail'].includes(e.type));
    for (const e of (d.live ? list.slice().reverse() : list)) {
      if (e.type === 'ht' || e.type === 'ft') { rows.push(`<li class="mark">${h(e.type === 'ft' ? 'Full time' : e.text.replace(/\.$/, ''))}</li>`); continue; }
      let icon = '', main = '', sub = '';
      if (e.type === 'goal') { icon = ICON.goal; main = e.pid ? plink(e.pid) : h(d.sides[e.side].name); sub = e.aid ? `assist by ${h(nm(e.aid))}` : e.pen ? 'Penalty' : ''; if (e.score) main += ` <b>${e.score[0]}–${e.score[1]}</b>`; }
      else if (e.type === 'yc') { icon = ICON.yc; main = e.pid ? plink(e.pid) : h(d.sides[e.side].name); }
      else if (e.type === 'rc') { icon = ICON.rc; main = e.pid ? plink(e.pid) : h(d.sides[e.side].name); sub = e.second ? 'Second yellow' : 'Straight red'; }
      else if (e.type === 'sub') { icon = ICON.sub; main = plink(e.pid); sub = `off: ${h(nm(e.out))}`; }
      else if (e.type === 'inj') { icon = ICON.inj; main = plink(e.pid); sub = e.sev ? h(e.sev[1]) : h(e.text || 'Injury'); }
      else if (e.type === 'penmiss') { icon = ICON.miss; main = e.pid ? plink(e.pid) : ''; sub = 'Penalty missed'; }
      else if (e.type === 'pengoal' || e.type === 'penfail') { icon = e.type === 'pengoal' ? ICON.goal : ICON.miss; main = e.pid ? plink(e.pid) : h(d.sides[e.side].name); sub = 'Shootout'; }
      const cell = `${icon}<span>${main}${sub ? `<div class="sub2">${sub}</div>` : ''}</span>`;
      rows.push(`<li>${e.side === 0 ? `<span class="l"><span style="text-align:right">${main}${sub ? `<div class="sub2">${sub}</div>` : ''}</span>${icon}</span>` : '<span></span>'}<span class="mn">${h(e.clock === 'PEN' ? 'P' : (e.clock || e.min) + "'")}</span>${e.side === 1 ? `<span class="r">${cell}</span>` : '<span></span>'}</li>`);
    }
    return `<ul class="tl">${rows.join('') || '<li class="mark">Nothing yet</li>'}</ul>`;
  }

  function statRows(d, full) {
    const t = d.ts; if (!t) return '<p class="empty">Stats were not recorded for this match.</p>';
    const c = colors(d);
    const ink = c.map(x => Fmt.contrast(x));
    const row = (lab, a, b, fmt, higherBetter = true) => {
      const fa = fmt ? fmt(a, 0) : a, fb = fmt ? fmt(b, 1) : b;
      const hi = a === b ? -1 : (a > b) === higherBetter ? 0 : 1;
      return `<div class="srow"><span class="v"><span class="${hi === 0 ? 'v hi' : ''}" style="${hi === 0 ? `background:${c[0]};color:${ink[0]}` : ''}">${fa}</span></span><span class="lab">${lab}</span><span class="v r"><span class="${hi === 1 ? 'v hi' : ''}" style="${hi === 1 ? `background:${c[1]};color:${ink[1]}` : ''}">${fb}</span></span></div>`;
    };
    const pass = (i) => `${t[i].pasc} (${t[i].pas ? Math.round(t[i].pasc / t[i].pas * 100) : 0}%)`;
    let out = `<div class="possbar"><div style="width:${t[0].poss}%;background:${c[0]};color:${ink[0]}">${t[0].poss}%</div><div style="width:${t[1].poss}%;background:${c[1]};color:${ink[1]}">${t[1].poss}%</div></div>`;
    out += row('Expected goals (xG)', +(+t[0].xg).toFixed(2), +(+t[1].xg).toFixed(2), x => x.toFixed(2));
    out += row('Total shots', t[0].sh, t[1].sh);
    out += row('Shots on target', t[0].sot, t[1].sot);
    out += row('Big chances', t[0].bc, t[1].bc);
    if (full) {
      out += row('Big chances missed', t[0].bcm, t[1].bcm, null, false);
      out += row('Blocked shots', t[0].blk, t[1].blk);
      out += row('Accurate passes', t[0].pasc, t[1].pasc, (v, i) => pass(i));
      out += row('Corners', t[0].cor, t[1].cor);
      out += row('Fouls committed', t[0].fls, t[1].fls, null, false);
      out += row('Offsides', t[0].offs, t[1].offs, null, false);
      out += row('Tackles', t[0].tkl, t[1].tkl);
      out += row('Interceptions', t[0].int, t[1].int);
      out += row('Clearances', t[0].clr, t[1].clr);
      out += row('Keeper saves', t[0].sav, t[1].sav);
      out += row('Yellow cards', t[0].yc, t[1].yc, null, false);
      out += row('Red cards', t[0].rc, t[1].rc, null, false);
    } else out += row('Accurate passes', t[0].pasc, t[1].pasc, (v, i) => pass(i));
    return out;
  }

  // FotMob-style wave: smoothed attacking pressure, home above the line.
  function momentum(d) {
    const v = d.mom; if (!v || v.length < 3) return '<p class="empty" style="padding:24px 14px">Builds as the match goes on.</p>';
    const N = Math.max(95, v.length), K = 5;
    const cv = v.map(x => Math.sign(x) * Math.sqrt(Math.abs(x)));
    const sm = cv.map((_, i) => { let s = 0, w = 0; for (let j = -K; j <= K; j++) { const x = cv[i + j]; if (x == null) continue; const k = Math.exp(-(j * j) / 10); s += x * k; w += k; } return s / w; });
    const max = Math.max(0.12, ...sm.map(Math.abs));
    const c = colors(d), W = 100, H = 60, mid = H / 2, X = i => (i / (N - 1)) * W;
    const Y = x => mid - (x / max) * (mid - 4);
    const area = sign => {
      let p = `M0 ${mid}`;
      sm.forEach((x, i) => { const y = sign > 0 ? Math.min(mid, Y(x)) : Math.max(mid, Y(x)); p += ` L${X(i).toFixed(2)} ${y.toFixed(2)}`; });
      return p + ` L${X(sm.length - 1).toFixed(2)} ${mid} Z`;
    };
    const goals = d.ev.filter(e => e.type === 'goal').map(e => { const x = X(Math.min(e.min, N - 1)), y = e.side === 0 ? 3 : H - 3; return `<g><line x1="${x}" x2="${x}" y1="${e.side === 0 ? 5 : mid}" y2="${e.side === 0 ? mid : H - 5}" stroke="${e.side === 0 ? c[0] : c[1]}" stroke-width=".25" stroke-dasharray=".8 .8"/><circle cx="${x}" cy="${y}" r="1.9" fill="#fff" stroke="${e.side === 0 ? c[0] : c[1]}" stroke-width=".7"/></g>`; }).join('');
    const now = X(sm.length - 1);
    return `<div class="mom"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Attacking momentum by minute">
      <line x1="${X(45)}" y1="0" x2="${X(45)}" y2="${H}" stroke="currentColor" stroke-opacity=".18" stroke-width=".3" stroke-dasharray="1 1"/>
      <path d="${area(1)}" fill="${c[0]}" opacity=".9"/><path d="${area(-1)}" fill="${c[1]}" opacity=".9"/>
      <line x1="0" y1="${mid}" x2="${W}" y2="${mid}" stroke="currentColor" stroke-opacity=".3" stroke-width=".3"/>
      ${d.live ? `<line x1="${now}" x2="${now}" y1="2" y2="${H - 2}" stroke="currentColor" stroke-opacity=".35" stroke-width=".3"/>` : ''}${goals}</svg>
      <div class="momax"><span>0'</span><span>HT</span><span>90'</span></div>
      <div class="legend" style="justify-content:space-between;padding:0 14px 10px"><span>${Fmt.crest(d.m.home, 'sm')} ${h(d.sides[0].abbr)}</span><span>${h(d.sides[1].abbr)} ${Fmt.crest(d.m.away, 'sm')}</span></div></div>`;
  }

  function pitch(d) {
    const pl = {}; d.players.forEach(x => pl[x.pid] = x);
    const dots = [];
    for (let si = 0; si < 2; si++) {
      const s = d.sides[si]; if (s.ext) continue;
      const coords = COORD[s.form] || COORD['4-3-3'];
      const map = d.onIdx[si];
      for (const k in map) {
        const pid = map[k], x = pl[pid], p = L().players[pid]; if (!p || !coords[k]) continue;
        const [cx, cy] = coords[k];
        let X = 3 + (100 - cy) * 0.46, Y = cx;
        if (si === 1) { X = 100 - X; Y = 100 - Y; }
        const ev = d.ev.filter(e => e.pid === pid && ['goal','yc','rc'].includes(e.type)).map(e => ICON[e.type]).join('') + (d.ev.some(e => e.type === 'sub' && e.out === pid) ? ICON.sub : '');
        const t = L().teams[s.id];
        dots.push(`<a class="pl" href="#player-${pid}" style="left:${X}%;top:${Y}%;color:#fff;text-decoration:none"><span class="fc">${Face.svg(p, [t.c1, t.c2, '#fff'])}</span>${x && x.rt != null ? Fmt.rt(x.rt).replace('class="rt', 'class="rt') : ''}<span class="ev">${ev}</span><span class="nm">${p.num ? p.num + ' ' : ''}${h(short(pid))}</span></a>`);
      }
    }
    const ln = `<div class="ln" style="left:50%;top:0;bottom:0;border-width:0 0 0 2px"></div><div class="ln" style="left:50%;top:50%;width:18%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%)"></div>
      <div class="ln" style="left:0;top:22%;width:16%;height:56%;border-left:0"></div><div class="ln" style="right:0;top:22%;width:16%;height:56%;border-right:0"></div>
      <div class="ln" style="left:0;top:37%;width:5.5%;height:26%;border-left:0"></div><div class="ln" style="right:0;top:37%;width:5.5%;height:26%;border-right:0"></div>`;
    const forms = d.sides.map(s => s.form ? `${h(s.abbr)} ${h(s.form)}` : '').filter(Boolean).join(' · ');
    const bench = si => d.players.filter(x => x.side === si && !x.start).map(x => `<div>${Face.html(L().players[x.pid])}<span><a href="#player-${x.pid}">${h(nm(x.pid))}</a><div class="note">${x.on != null ? `on ${x.on}'` : ''}</div></span>${Fmt.rt(x.rt)}</div>`).join('');
    const unused = si => { const s = d.live ? d.S.sides[si] : null; return s && !s.ext && s.bench.length ? `<div class="note" style="border:0;margin-top:6px">Unused</div>` + s.bench.map(pid => `<div class="dim">${h(nm(pid))}</div>`).join('') : ''; };
    return `<div class="note" style="padding:8px 14px 0">${forms}</div><div class="pitchH">${ln}${dots.join('')}</div>
      <div class="benchlist"><div style="border:0;font-weight:700">${h(d.sides[0].name)} substitutes</div><div style="border:0;font-weight:700">${h(d.sides[1].name)} substitutes</div></div>
      <div class="benchlist"><div style="display:block;border:0">${bench(0) || '<span class="note">No changes yet</span>'}${unused(0)}</div><div style="display:block;border:0">${bench(1) || '<span class="note">No changes yet</span>'}${unused(1)}</div></div>`;
  }

  function playerTable(d) {
    if (!d.players.length) return '<p class="empty">No player data.</p>';
    return table('mcps', [
      { k: 'n', l: 'Player', v: x => nm(x.pid), r: x => `${Fmt.crest(d.sides[x.side].id, 'sm')} ${plink(x.pid)}` },
      { k: 'pos', l: 'Pos', r: x => Fmt.pos(x.slot) },
      { k: 'rt', l: 'Rating', n: 1, v: x => x.rt, r: x => Fmt.rt(x.rt) },
      { k: 'min', l: 'Min', n: 1, v: x => x.min }, { k: 'g', l: 'G', n: 1, v: x => x.g }, { k: 'a', l: 'A', n: 1, v: x => x.a },
      { k: 'sh', l: 'Sh', n: 1, v: x => x.sh }, { k: 'sot', l: 'SoT', n: 1, v: x => x.sot }, { k: 'xg', l: 'xG', n: 1, v: x => x.xg || 0, r: x => (x.xg || 0).toFixed(2) },
      { k: 'kp', l: 'KP', n: 1, v: x => x.kp }, { k: 'pas', l: 'Passes', n: 1, v: x => x.pas, r: x => `${x.pasc}/${x.pas}` },
      { k: 'tkl', l: 'Tkl', n: 1, v: x => x.tkl }, { k: 'int', l: 'Int', n: 1, v: x => x.int }, { k: 'sav', l: 'Saves', n: 1, v: x => x.sav }
    ], d.players, { sort: { k: 'rt', d: 'desc' } });
  }

  function commentary(d) {
    if (!d.live) return '<p class="empty">Commentary is kept only while a match is being watched.</p>';
    return `<div class="feed">${d.ev.slice().reverse().filter(e => e.text).map(e => `<p class="${e.type === 'goal' ? 'g' : ''}"><b>${e.clock === 'PEN' ? 'P' : h(e.clock || '') + "'"}</b><span>${h(e.text)}</span></p>`).join('')}</div>`;
  }

  // In-play market for the match you're watching.
  function liveMarket(d) {
    if (!d.live || d.done || !Season.isMLS(d.m.home) || !Season.isMLS(d.m.away)) return '';
    const pr = Book.matchProbs(d.m); if (!pr) return '';
    const ko = d.m.comp !== 'mls', outs = ko ? ['W', 'X'] : ['H', 'D', 'A', 'O'];
    const nm = { H: d.sides[0].abbr, D: 'Draw', A: d.sides[1].abbr, O: 'Over 2.5', W: d.sides[0].abbr + ' advance', X: d.sides[1].abbr + ' advance' };
    const mine = Book.st().pos.filter(p => p.key.startsWith('m:' + d.m.id + ':'));
    return `<div class="mc-card"><h3>Live market <small><a href="#book">Markets</a> · cash $${Book.st().bal.toFixed(2)}</small></h3><div class="lm">
      ${outs.map(o => { const k = `m:${d.m.id}:${o}`, q = Book.quote(k, pr[o]); return `<div class="lm-r"><span>${h(nm[o])}</span><b>${Math.round(pr[o] * 100)}%</b><button class="yes" data-act="bet" data-k="${k}" data-side="yes">Yes ${q.yes}¢</button><button class="no" data-act="bet" data-k="${k}" data-side="no">No ${q.no}¢</button></div>`; }).join('')}
      ${mine.length ? `<div class="note" style="margin-top:6px">You hold: ${mine.map(p => `${p.qty} ${p.side.toUpperCase()} ${h(nm[p.key.split(':')[2]])}`).join(', ')}</div>` : ''}</div></div>`;
  }

  function view(mid) {
    const d = data(mid);
    if (!d) return '<div class="empty">Match not found.</div>';
    const tab = UI.mcTab || 'facts';
    const potm = d.potm != null && L().players[d.potm] ? L().players[d.potm] : null;
    const potmX = potm && d.players.find(x => x.pid === d.potm);
    const others = Object.values(L().matches).filter(x => x.date === d.m.date && x.comp === d.m.comp && x.id !== d.m.id && x.played).slice(0, 14);
    const tabs = [['facts', 'Facts'], ['lineup', 'Lineups'], ['stats', 'Stats'], ['players', 'Player stats'], ['comm', 'Commentary']];
    const body = tab === 'lineup' ? pitch(d) : tab === 'stats' ? statRows(d, true) : tab === 'players' ? playerTable(d) : tab === 'comm' ? commentary(d) : facts(d);
    return `<div class="mc">${header(d)}
      <div class="mc-grid">
        <div class="mc-card"><div class="mc-tabs">${tabs.map(([k, l]) => `<a href="#" data-act="mctab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>${body}</div>
        <div>
          <div class="mc-card"><h3>Momentum</h3>${momentum(d)}</div>
          ${liveMarket(d)}
          <div class="mc-card"><h3>Top stats</h3>${statRows(d, false)}</div>
          ${potm ? `<div class="mc-card"><h3>${d.done ? 'Player of the match' : 'Top rated so far'}</h3><div class="potm">${Face.html(potm)}<div><a href="#player-${potm.id}"><b>${h(potm.name)}</b></a><div class="note">${h(d.sides[potmX.side].name)} · ${potmX.g ? potmX.g + ' G ' : ''}${potmX.a ? potmX.a + ' A ' : ''}${potmX.min}'</div></div><span class="spacer"></span>${Fmt.rt(potmX.rt)}</div></div>` : ''}
          ${others.length && (d.done || !d.live) ? `<div class="mc-card"><h3>Other results</h3><div style="padding:4px 0 8px">${others.map(x => `<div class="row" style="padding:3px 14px;font-size:13px">${Fmt.team(x.home, true)}<span class="spacer"></span><a href="#match-${x.id}"><b>${x.hg}–${x.ag}</b></a><span class="spacer"></span>${Fmt.team(x.away, true)}</div>`).join('')}</div></div>` : ''}
        </div>
      </div></div>`;
  }

  function changesModal() {
    const lv = G.live; if (!lv) return;
    const S = lv.S, si = S.sides.findIndex(s => !s.ext && League.isUser(s.id)); if (si < 0) return;
    const s = S.sides[si];
    const left = L().rules.subsAllowed - s.subs;
    const body = `<p class="note">${left} substitution${left === 1 ? '' : 's'} left. Ratings are live.</p>
      ${table('chg', [
        { k: 'n', l: 'On the pitch', r: o => `${Fmt.pos(o.slot)} ${h(nm(o.pid))}` },
        { k: 'r', l: 'Rating', n: 1, r: o => Fmt.rt(Match.rating(S, o.pid)) },
        { k: 'f', l: 'Energy', n: 1, r: o => Math.round((S.fat[o.pid] || 1) * 100) + '%' },
        { k: 's', l: 'Replace with', r: o => left > 0 ? `<select data-subfor="${o.pid}"><option value="">—</option>${s.bench.map(pid => { const p = L().players[pid]; return `<option value="${pid}">${h(p.name)} (${p.pos} ${p.ovr})</option>`; }).join('')}</select>` : '' }
      ], s.on)}
      <div class="filters" style="margin-top:10px"><label>Mentality <select id="lv-ment">${['defensive','balanced','attacking'].map(x => `<option value="${x}" ${s.ment === x ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
      <label><input type="checkbox" id="lv-auto" ${s.manual ? '' : 'checked'}> Assistant handles substitutions</label></div>`;
    App.modal('Match changes', body, '<button class="btn" data-act="close">Cancel</button><button class="btn pri" data-act="liveapply">Apply</button>', true);
  }
  function applyChanges() {
    const lv = G.live; const S = lv.S, si = S.sides.findIndex(s => !s.ext && League.isUser(s.id)); const s = S.sides[si];
    document.querySelectorAll('#modal [data-subfor]').forEach(sel => { if (sel.value) Match.doSub(S, si, +sel.dataset.subfor, +sel.value); });
    s.ment = document.getElementById('lv-ment').value;
    s.manual = !document.getElementById('lv-auto').checked;
    Match.recalc(S);
  }

  return { view, changesModal, applyChanges, data };
})();
