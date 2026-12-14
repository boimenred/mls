// App shell: storage, routing, the Play menu, live-match clock, dialogs and events.
const Store = (function () {
  const DB = 'mlsgm', ST = 'saves';
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction(ST, mode); const s = t.objectStore(ST); const out = fn(s); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }));
  const serialize = L => JSON.stringify(L, (k, v) => k === 'rosterIdx' ? undefined : v);
  async function save(L) {
    if (!L.saveId) L.saveId = 'lg' + Date.now();
    const rec = { id: L.saveId, name: L.name, team: L.userTids.map(t => L.teams[t].name).join(', '), date: L.date, updated: Date.now(), data: serialize(L) };
    try { await tx('readwrite', s => s.put(rec)); return true; } catch (e) { return false; }
  }
  async function list() { try { const all = await tx('readonly', s => s.getAll()); return (all || []).map(r => ({ id: r.id, name: r.name, team: r.team, date: r.date, updated: r.updated })).sort((a, b) => b.updated - a.updated); } catch (e) { return []; } }
  async function load(id) { const r = await tx('readonly', s => s.get(id)); return r ? JSON.parse(r.data) : null; }
  async function del(id) { try { await tx('readwrite', s => s.delete(id)); } catch (e) { } }
  return { save, list, load, del, serialize };
})();

const App = (function () {
  const $ = s => document.querySelector(s);
  let route = 'home', busy = false, liveTimer = null;

  function toast(msg, bad) {
    const el = document.createElement('div'); el.className = 'toast' + (bad ? ' bad' : ''); el.textContent = msg; el.setAttribute('role', 'status');
    document.body.appendChild(el); setTimeout(() => el.remove(), bad ? 5200 : 3000);
  }
  function modal(title, body, foot, wide) {
    closeModal();
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal';
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${h(title)}" style="${wide ? 'width:min(960px,100%)' : ''}"><header><h2>${title}</h2><button class="btn sm" data-act="close">Close</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`;
    document.body.appendChild(bg);
    bg.addEventListener('click', e => { if (e.target === bg) closeModal(); });
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }
  function applyTheme() {
    let th = null; try { th = localStorage.getItem('mlsgm.theme'); } catch (e) { }
    if (th && th !== 'system') document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
  }

  // ---------- shell ----------
  const NAV = [
    ['Team', [['home', 'Dashboard'], ['roster', 'Roster'], ['tactics', 'Lineup & tactics'], ['schedule', 'Schedule'], ['cap', 'Cap & compliance'], ['resign', 'Re-sign players']]],
    ['League', [['standings', 'Standings'], ['power', 'Power rankings'], ['playoffs', 'Playoffs'], ['cups', 'Cups'], ['stats', 'Player stats'], ['teamstats', 'Team stats'], ['awards', 'Award races'], ['totw', 'Team of the Matchday'], ['injuries', 'Injuries'], ['history', 'History'], ['transactions', 'Transactions']]],
    ['Players', [['freeagents', 'Free agents'], ['market', 'Transfer market'], ['trade', 'Trade'], ['offers', 'Trade offers'], ['block', 'Trading block'], ['compare', 'Compare players'], ['draft', 'SuperDraft']]],
    ['Markets', [['book', 'Markets']]],
    ['Tools', [['rules', 'League rules'], ['settings', 'Settings']]]
  ];
  const PLAY = [
    ['live', 'Watch next match live', ''], ['tomatch', 'Sim to next match', ''], ['next', 'Sim next day', ''], ['week', 'Sim one week', ''], ['month', 'Sim one month', ''], null,
    ['reg', 'Until end of regular season', ''], ['po', 'Until end of season', ''], ['window', 'Until next transfer window', ''], ['compliance', 'Until Roster Compliance Date', '']
  ];
  function render() {
    const L = G.L; if (!L) return;
    const t = L.teams[League.userTid()];
    document.documentElement.style.setProperty('--team', t.c1);
    document.documentElement.style.setProperty('--team2', Fmt.contrast(t.c1));
    const S = L.cur, nx = Game.nextEvent();
    const errs = Rules.compliance(t).filter(x => x.level === 'error').length;
    const draftLive = L.draft && !L.draft.done;
    const expiring = playersOf(t.tid).filter(p => p.exp <= S.year && !p.resign && !p.loan).length;
    const req = G.live && !G.live.S.done ? [] : Tasks.required(nx);
    let view;
    try {
      if (route.startsWith('player-')) view = Views.player(+route.slice(7));
      else if (route.startsWith('team-')) view = Views.team(+route.slice(5));
      else if (route.startsWith('match-')) view = Live.view(+route.slice(6));
      else if (route === 'live') view = G.live ? Live.view(G.live.mid) : '<div class="empty">No match is being played. Use Play → Watch next match live.</div>';
      else view = (Views[route] || Views.home)();
    } catch (e) { console.error(e); view = `<div class="alert err">This page hit an error: ${h(e.message)}</div>`; }
    // required tasks: banner on every page except the live match
    if (req.length && route !== 'live' && !route.startsWith('match-')) view = `<div class="taskbar">${req.map(k => `<div class="task req"><b>${h(k.title)}</b><span>${h(k.text || '')}</span>
      ${('#' + route) !== k.href ? `<a class="btn sm" href="${k.href}">Go</a>` : ''}${k.auto ? `<button class="btn sm" data-act="taskauto" data-k="${k.auto}" data-id="${k.tid}" title="Let your assistant GM handle it">Let assistant do it</button>` : ''}</div>`).join('')}
      <div class="note">The sim won't move on until ${req.length > 1 ? 'these are' : 'this is'} done.</div></div>` + view;
    const lateSeason = S.phase === 'po' || (S.dates.freeze && L.date >= S.dates.freeze);
    const badge = { offers: (L.offers || []).filter(o => L.userTids.includes(o.offer.a)).length, cap: errs, resign: S.type !== 'prologue' && lateSeason ? expiring : 0 };
    $('#root').innerHTML = `<header class="topbar">
        <button class="menu-btn" data-act="menu" aria-label="Menu">☰</button>
        <span class="brand">MLS GM<small>${h(L.name)}${L.godMode ? ' · God Mode' : ''}</small></span>
        <div class="play" id="play"><button class="playbtn" data-act="playmenu" aria-haspopup="true">Play ▾</button>
          <div class="playmenu">${PLAY.map(x => x ? `<button data-act="play" data-m="${x[0]}">${x[1]}</button>` : '<hr>').join('')}</div></div>
        ${G.live && !G.live.S.done ? '<a class="livebtn on" href="#live">● Live</a>' : `<button class="livebtn" data-act="play" data-m="live" title="Sim to your next match and watch it live">▶ Next match live</button>`}
        <a class="cash" href="#book" title="Play-money balance">$${Math.round(Book.st().bal).toLocaleString()}</a>
        ${req.length ? `<a class="todo" href="${req[0].href}" title="${h(req[0].title)}">${req.length} to do</a>` : ''}
        <span class="status"><b>${U.fmtDate(L.date, true)}</b> · ${h(S.label)}${S.phase === 'po' ? ' · Playoffs' : ''}${G.live ? ' · <a href="#live" style="color:#81c995">Live match in progress</a>' : nx ? ' · Next: ' + h(nx.label) : ''}</span>
        <div class="search"><input type="search" id="q" placeholder="Search players or clubs" autocomplete="off" aria-label="Search players or clubs"><div id="sres"></div></div>
      </header>
      <div class="layout"><nav class="side" id="side">
        <div class="who">${Fmt.crest(t.tid)}<span>${h(t.name)}</span></div>
        ${L.userTids.length > 1 ? `<select data-act="viewteam" aria-label="Active club">${L.userTids.map(x => `<option value="${x}" ${x === League.userTid() ? 'selected' : ''}>${h(L.teams[x].name)}</option>`).join('')}</select>` : ''}
        ${NAV.map(([g, items]) => `<div class="grp">${g}</div>${items.map(([k, l]) => `<a href="#${k}" class="${route === k ? 'on' : ''}">${l}${badge[k] ? `<span class="badge">${badge[k]}</span>` : ''}${k === 'draft' && draftLive ? '<span class="badge">Live</span>' : ''}</a>`).join('')}`).join('')}
        ${G.live ? '<div class="grp">Now</div><a href="#live" class="' + (route === 'live' ? 'on' : '') + '">Live match</a>' : ''}
      </nav><main id="main">${view}</main></div>`;
  }
  function renderMain() {
    const el = $('#main'); if (!el) return render();
    const y = window.scrollY;
    if (route === 'live' && G.live) el.innerHTML = Live.view(G.live.mid);
    window.scrollTo(0, y);
  }
  function renderWelcome() {
    stopLive();
    Store.list().then(saves => {
      $('#root').innerHTML = Views.welcome(saves);
      const t = LEAGUE_DATA.teams[UI.newTid != null ? UI.newTid : 8];
      document.documentElement.style.setProperty('--team', t.c1); document.documentElement.style.setProperty('--team2', Fmt.contrast(t.c1));
    });
  }
  function go() {
    route = location.hash.slice(1) || 'home';
    if (!G.L) return renderWelcome();
    if (!route.startsWith('match-') && route !== 'live') UI.mcTab = UI.mcTab || 'facts';
    render(); window.scrollTo(0, 0);
  }

  // ---------- play ----------
  async function play(mode) {
    if (busy) return;
    $('#play') && $('#play').classList.remove('open');
    if (G.live && !G.live.S.done) { location.hash = '#live'; return toast('Finish the live match first.', true); }
    if (G.live && G.live.S.done) finishLive(false);
    const L = G.L, start = L.date;
    if (mode === 'live') {
      const r = Game.startLive();
      if (r.live) { G.live.speed = L.settings.liveSpeed || 2; G.live.paused = false; UI.mcTab = 'facts'; location.hash = '#live'; if (route === 'live') render(); startLive(); Store.save(L); return; }
      if (r.msg) toast(r.msg, r.blocked);
      afterPlay(r); return;
    }
    const tid = League.userTid();
    const userMatchNext = e => e.mids && e.mids.some(id => { const m = L.matches[id]; return m && !m.played && (L.userTids.includes(m.home) || L.userTids.includes(m.away)); });
    let stop;
    if (mode === 'next') stop = null;
    else if (mode === 'week') stop = e => e.date > U.addDays(start, 7);
    else if (mode === 'month') stop = e => e.date > U.addDays(start, 30);
    else if (mode === 'reg') stop = (e, last) => last.kind === 'milestone' && last.what === 'poStart';
    else if (mode === 'po') stop = (e, last) => last.kind === 'end';
    else if (mode === 'window') stop = e => e.kind === 'milestone' && /winOpen/.test(e.what) && e.date > start;
    else if (mode === 'compliance') stop = e => e.kind === 'milestone' && e.what === 'compliance';
    else if (mode === 'tomatch') stop = (e, last) => last && last.mids && last.mids.some(id => { const m = L.matches[id]; return m && (m.home === tid || m.away === tid); });
    busy = true;
    const ov = document.createElement('div'); ov.className = 'busy'; ov.textContent = 'Simulating…'; document.body.appendChild(ov);
    let res = {};
    try {
      if (!stop) res = Game.advance(null);
      else {
        let lastMsg = null;
        outer: for (let i = 0; i < 800; i++) {
          for (let k = 0; k < 4; k++) {
            if (!Game.nextEvent()) break outer;
            res = Game.advance(() => true);
            if (res.blocked) break outer;
            if (res.msg) lastMsg = res.msg;
            const peek = Game.nextEvent();
            if (!peek || (res.ev && stop(peek, res.ev))) break outer;
            if (G.L.draft && !G.L.draft.done) break outer;
          }
          ov.textContent = `Simulating… ${U.fmtDate(G.L.date)}`;
          await new Promise(r => setTimeout(r, 0));
        }
        if (!res.msg && lastMsg) res.msg = lastMsg;
      }
    } catch (e) { console.error(e); toast('Simulation error: ' + e.message, true); }
    ov.remove(); busy = false;
    afterPlay(res);
  }
  function afterPlay(res) {
    if (res && res.msg) toast(res.msg, res.blocked);
    const L = G.L;
    if (L.draft && !L.draft.done && L.userTids.some(t => L.draft.order.slice(L.draft.idx).some(s => s.tid === t))) location.hash = '#draft';
    else if (res && res.blocked && res.href && location.hash !== res.href) location.hash = res.href;
    render(); Store.save(L);
  }

  // ---------- live clock ----------
  const SPEED_MS = { 1: 900, 2: 420, 4: 180, 8: 60 };
  function startLive() {
    stopLive();
    const tick = () => {
      const lv = G.live; if (!lv) return stopLive();
      if (!lv.paused && !lv.S.done) {
        Match.step(lv.S);
        if (route === 'live') renderMain();
        if (lv.S.done) { if (route === 'live') render(); toast('Full time.'); }
      }
      liveTimer = setTimeout(tick, SPEED_MS[lv.speed || 2]);
    };
    liveTimer = setTimeout(tick, 400);
  }
  function stopLive() { if (liveTimer) clearTimeout(liveTimer); liveTimer = null; }
  function skipLive(to) {
    const lv = G.live; if (!lv) return;
    const S = lv.S;
    let guard = 0;
    while (!S.done && guard++ < 400) { if (to === 'half' && S.period >= 2) break; Match.step(S); }
    render();
  }
  function finishLive(stay) {
    const mid = G.live && G.live.mid;
    stopLive();
    Game.completeLive();
    Store.save(G.L);
    if (stay && mid) location.hash = '#match-' + mid; else location.hash = '#home';
    render();
  }

  // ---------- dialogs ----------
  function pmenu(id) {
    const L = G.L, p = L.players[id], t = L.teams[p.tid]; if (!p || !t) return;
    const b = Rules.budget(t); const row = b.rows.find(x => x.p === p);
    const canOff = p.hg && p.age <= 21 && !Rules.isPrime(p);
    const ask = Contracts.askFor(p, t), mood = Contracts.interest(p, t);
    const expiring = p.exp <= L.cur.year && !p.loan;
    const body = `<div class="row" style="margin-bottom:10px">${Face.html(p, 'md')}<div><b style="font-size:16px">${h(p.name)}</b> ${Fmt.pos(p.pos)} ${Fmt.ovr(p.ovr)}<div class="note">${U.money(p.sal)} through ${p.exp}${row ? ' · charge ' + U.money(row.charge) : ''} · ${h(mood.label)} (${h(mood.why)})</div><div>${Fmt.tags(p)}</div></div></div>
      <div class="cols c2">
        <section><h3>Contract</h3>${p.loan ? '<p class="note">On loan; he returns to his parent club when the loan ends.</p>' : `
          <p>${expiring ? '<b class="wrn">Expires after this season.</b> ' : ''}${p.resign ? `<span class="ok">Extension agreed: ${U.money(p.resign.sal)} through ${p.resign.exp}.</span>` : `Asking about <b>${U.money(ask)}</b> a year.`}</p>
          <div class="row"><input type="number" step="1000" value="${p.resign ? p.resign.sal : Math.max(ask, p.sal)}" id="rs-sal" aria-label="Salary"><select id="rs-yrs" aria-label="Years">${[1,2,3,4,5].map(y => `<option value="${y}" ${y === (p.age >= 31 ? 1 : 2) ? 'selected' : ''}>${y} yr</option>`).join('')}</select><button class="btn sm pri" data-act="extend" data-id="${p.id}">Offer</button></div>`}</section>
        <section><h3>Designation</h3><div class="row">
          <button class="btn sm" data-act="desig" data-id="${p.id}" data-v="DP" ${p.desig === 'DP' ? 'disabled' : ''}>Make DP</button>
          <button class="btn sm" data-act="desig" data-id="${p.id}" data-v="U22" ${p.desig === 'U22' || !(p.age <= 25 && (p.u22Since != null || p.age <= 22)) ? 'disabled' : ''}>Make U22</button>
          <button class="btn sm" data-act="desig" data-id="${p.id}" data-v="" ${!p.desig ? 'disabled' : ''}>Remove</button></div>
          <p class="note">Only players paid above the max charge need a DP slot.</p></section>
        <section><h3>Roster</h3>${canOff ? `<button class="btn sm" data-act="offroster" data-id="${p.id}">${p.offRoster ? 'Move onto the roster' : 'Move off-roster'}</button><p class="note">Homegrowns 21 and under can sit off-roster; they can't play MLS matches there.</p>` : '<p class="note">Only Homegrowns 21 and under can be held off-roster.</p>'}
          <button class="btn sm" data-act="blockadd" data-id="${p.id}">Put on trading block</button></section>
        <section><h3>Release</h3><div class="row"><button class="btn sm danger" data-act="release" data-id="${p.id}" data-b="0">Waive</button><button class="btn sm danger" data-act="release" data-id="${p.id}" data-b="1" ${t.buyouts >= L.rules.buyoutsPerSeason ? 'disabled' : ''}>Buy out (${L.rules.buyoutsPerSeason - t.buyouts} left)</button></div>
          <p class="note">Waived players keep their charge on your budget for the rest of the season. A buyout removes it.</p></section>
      </div>`;
    modal('Manage player', body, `<a class="btn" href="#player-${p.id}">Player page</a>${L.godMode ? `<button class="btn danger" data-act="gedit" data-id="${p.id}">Edit (God Mode)</button>` : ''}`, true);
  }
  function nego(id) {
    const L = G.L, p = L.players[id], t = L.teams[League.userTid()];
    const ask = Contracts.askFor(p, t), mood = Contracts.interest(p, t);
    const defDesig = ask > L.rules.tamCeiling ? 'DP' : '';
    const body = `<div class="row" style="margin-bottom:12px">${Face.html(p, 'md')}<div><b style="font-size:16px">${h(p.name)}</b> ${Fmt.pos(p.pos)} ${Fmt.ovr(p.ovr)} <span class="dim">${p.age} · ${h(p.nat)} · pot ${p.pot}</span>
      <div class="note">${h(mood.label)}: ${h(mood.why)}${p.fee ? ` · transfer fee <b>${U.money(p.fee)}</b>` : ''}</div></div></div>
      <div class="cols c3">
        <div class="field"><label for="ng-sal">Salary per year</label><input type="number" id="ng-sal" step="1000" value="${ask}"></div>
        <div class="field"><label for="ng-yrs">Years</label><select id="ng-yrs">${[1,2,3,4,5].map(y => `<option ${y === (p.age < 25 ? 3 : p.age >= 31 ? 1 : 2) ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
        <div class="field"><label for="ng-des">Designation</label><select id="ng-des"><option value="" ${!defDesig ? 'selected' : ''}>None</option><option value="DP" ${defDesig ? 'selected' : ''}>Designated Player</option><option value="U22" ${p.age > 22 ? 'disabled' : ''}>U22 Initiative</option></select></div>
      </div>
      <p class="note">He's asking about ${U.money(ask)}. Budget room ${U.money(Rules.budget(t).room)}. TAM and GAM are applied automatically after signing.</p><div id="ng-msg"></div>`;
    modal('Contract offer', body, `<button class="btn" data-act="close">Cancel</button><button class="btn pri" data-act="offer" data-id="${p.id}">Make offer</button>`);
  }
  function gedit(id) {
    const L = G.L, p = L.players[id];
    const f = (k, l, type, extra) => `<div class="field"><label>${l}</label>${type === 'sel' ? `<select data-g="${k}">${extra.map(o => `<option value="${h(o[0])}" ${String(p[k]) === String(o[0]) ? 'selected' : ''}>${h(o[1])}</option>`).join('')}</select>` : `<input type="${type}" data-g="${k}" value="${h(p[k])}">`}</div>`;
    const body = `<div class="cols c3">
      ${f('name','Name','text')}${f('pos','Position','sel',League.POS.map(x => [x, x]))}${f('nat','Nationality (FIFA code)','text')}
      ${f('age','Age','number')}${f('ovr','Overall','number')}${f('pot','Potential','number')}
      ${f('sal','Salary','number')}${f('exp','Contract through','number')}${f('num','Shirt number','number')}
      ${f('tid','Club','sel',[[-1,'Free agent'],[-2,'Retired'],...L.teams.map(t => [t.tid, t.name])])}
      ${f('desig','Designation','sel',[['','None'],['DP','Designated Player'],['U22','U22 Initiative']])}
      ${f('inj','Injury (matches)','number')}
      <label class="row"><input type="checkbox" data-gb="hg" ${p.hg ? 'checked' : ''}> Homegrown</label>
      <label class="row"><input type="checkbox" data-gb="ga" ${p.ga ? 'checked' : ''}> Generation adidas</label>
      <label class="row"><input type="checkbox" data-gb="gc" ${p.gc ? 'checked' : ''}> Green card (domestic)</label>
      <label class="row"><input type="checkbox" data-gb="loan" ${p.loan ? 'checked' : ''}> On loan</label>
      <label class="row"><input type="checkbox" data-gb="offRoster" ${p.offRoster ? 'checked' : ''}> Off-roster</label></div>`;
    modal('Edit player (God Mode)', body, `<button class="btn danger" data-act="gdel" data-id="${p.id}">Delete player</button><span class="spacer"></span><button class="btn" data-act="close">Cancel</button><button class="btn pri" data-act="gsave" data-id="${p.id}">Save</button>`, true);
  }
  function tedit(tid) {
    const t = G.L.teams[tid];
    const fld = (k, l, ty) => `<div class="field"><label>${l}</label><input type="${ty || 'text'}" data-t="${k}" value="${h(t[k] || (ty ? 0 : ''))}"></div>`;
    modal('Edit club (God Mode)', `<div class="cols c2">${fld('name','Name')}${fld('abbr','Abbreviation')}${fld('coach','Head coach')}${fld('stadium','Stadium')}${fld('gam','GAM balance','number')}${fld('cash','Transfer budget','number')}${fld('intlSlots','International slots','number')}
      <div class="field"><label>Roster model</label><select data-t="model"><option value="DP3" ${t.model === 'DP3' ? 'selected' : ''}>Three-DP</option><option value="U22" ${t.model === 'U22' ? 'selected' : ''}>U22 Initiative</option></select></div>
      ${fld('c1','Primary colour')}${fld('c2','Secondary colour')}${fld('buyouts','Buyouts used','number')}</div>`,
      `<button class="btn" data-act="close">Cancel</button><button class="btn pri" data-act="tsave" data-id="${tid}">Save</button>`);
  }
  function awardsModal(sidv) {
    const hst = G.L.history.find(x => x.sid === sidv); if (!hst || !hst.awards) return;
    const a = hst.awards;
    const row = k => a[k] ? `<tr><td>${Awards.AWARD_NAMES[k]}</td><td><a href="#player-${a[k].pid}">${h(a[k].name)}</a></td><td class="dim">${h(a[k].v)}</td></tr>` : '';
    modal(`${hst.label} awards`, `<table><tbody>${['mvp','boot','gk','def','young','newcomer'].map(row).join('')}</tbody></table>
      <h3 style="margin:14px 0 6px">Best XI</h3><div>${(a.best11 || []).map(x => `${Fmt.pos(x.pos)} <a href="#player-${x.pid}">${h(x.name)}</a>`).join(' · ')}</div>`);
  }

  // ---------- search ----------
  function search(q) {
    const box = $('#sres'); if (!box) return;
    q = q.trim().toLowerCase();
    if (q.length < 2) { box.innerHTML = ''; return; }
    const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const qq = strip(q);
    const teams = G.L.teams.filter(t => strip(t.name).includes(qq) || t.abbr.toLowerCase() === qq).slice(0, 4);
    const ps = Object.values(G.L.players).filter(p => p.tid >= -1 && strip(p.name).includes(qq)).sort((a, b) => b.ovr - a.ovr).slice(0, 10);
    box.innerHTML = `<div class="sres">${teams.map(t => `<a href="#team-${t.tid}">${Fmt.crest(t.tid, 'sm')} ${h(t.name)}</a>`).join('')}${ps.map(p => `<a href="#player-${p.id}">${Fmt.pos(p.pos)} ${h(p.name)} <span class="dim" style="margin-left:auto">${p.tid >= 0 ? G.L.teams[p.tid].abbr : 'FA'} · ${p.ovr}</span></a>`).join('') || '<div class="empty">No matches</div>'}</div>`;
  }

  // ---------- events ----------
  function onClick(e) {
    if (!e.target.closest('#play')) { const pm = $('#play'); if (pm) pm.classList.remove('open'); }
    if (!e.target.closest('.search')) { const sr = $('#sres'); if (sr) sr.innerHTML = ''; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, id = el.dataset.id != null ? +el.dataset.id : null;
    const L = G.L;
    if (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'button' && el.type !== 'checkbox')) return;
    if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
    const t = L ? L.teams[League.userTid()] : null;
    switch (act) {
      case 'close': closeModal(); if (G.live && G.live.autoPaused) { G.live.paused = false; G.live.autoPaused = false; } break;
      case 'menu': $('#side').classList.toggle('open'); break;
      case 'playmenu': $('#play').classList.toggle('open'); break;
      case 'sort': { const k = el.dataset.k, tb = el.dataset.t; const cur = UI.sort[tb]; UI.sort[tb] = { k, d: cur && cur.k === k && cur.d === 'desc' ? 'asc' : 'desc' }; route === 'live' ? renderMain() : render(); break; }
      case 'tab': UI.tab[el.dataset.g] = el.dataset.v; render(); break;
      case 'mctab': UI.mcTab = el.dataset.v; route === 'live' ? renderMain() : render(); break;
      case 'play': play(el.dataset.m); break;
      case 'livepause': G.live.paused = !G.live.paused; renderMain(); break;
      case 'livespeed': G.live.speed = +el.dataset.v; renderMain(); break;
      case 'liveskip': skipLive(el.dataset.v); break;
      case 'livechanges': G.live.paused = true; renderMain(); Live.changesModal(); break;
      case 'liveapply': Live.applyChanges(); closeModal(); G.live.paused = false; renderMain(); break;
      case 'livedone': finishLive(false); break;
      case 'livedone-stay': e.preventDefault(); finishLive(true); break;
      case 'pmenu': pmenu(id); break;
      case 'nego': nego(id); break;
      case 'gedit': gedit(id); break;
      case 'tedit': tedit(id); break;
      case 'awards': awardsModal(el.dataset.s); break;
      case 'newpick': UI.newTid = id; renderWelcome(); break;
      case 'newstart': {
        U.setSeed((Date.now() ^ (Math.random() * 1e9)) >>> 0);
        League.create({ userTids: [UI.newTid != null ? UI.newTid : 8], godMode: $('#ng-god').checked, name: $('#ng-name').value.trim() || 'My MLS League' });
        Store.save(G.L); location.hash = '#home'; go(); toast('League created. MLS Cup 2026 is first: Play → Watch next match live.'); break;
      }
      case 'load': Store.load(el.dataset.id).then(d => { if (!d) return toast('Could not load that league.', true); G.L = d; G.live = null; League.reindex(); Game.recoverLive(); location.hash = '#home'; go(); }); break;
      case 'delsave': if (el.dataset.confirm) Store.del(el.dataset.id).then(renderWelcome); else { el.dataset.confirm = 1; el.textContent = 'Confirm'; } break;
      case 'autoxi': t.tactics.lineup = Match.autoXI(t.tid, t.tactics.form, 'mls'); render(); break;
      case 'autoalloc': Rules.autoAllocate(t, false); render(); toast('TAM and GAM re-allocated.'); break;
      case 'model': {
        const to = t.model === 'U22' ? 'DP3' : 'U22';
        if (to === 'DP3' && Rules.u22Count(t) > 3) return toast('Release or re-designate a U22 player first.', true);
        if (to === 'U22' && Rules.dpCount(t) > 2) return toast('The U22 model allows two DPs. Remove a DP designation first.', true);
        t.model = to; t.gam += (to === 'U22' ? 1 : -1) * L.rules.u22ModelGam; Rules.autoAllocate(t, false); render(); break;
      }
      case 'desig': {
        const p = L.players[id], v = el.dataset.v;
        if (!L.godMode) {
          if (v === 'DP' && Rules.dpCount(t) >= Rules.dpMax(t)) return toast('No Designated Player slot available.', true);
          if (v === 'DP' && p.sal <= L.rules.maxCharge) return toast(`Only players earning more than ${U.money(L.rules.maxCharge)} need a DP slot.`, true);
          if (v === 'U22' && Rules.u22Count(t) >= Rules.u22Max(t)) return toast('No U22 Initiative slot available.', true);
          if (v === 'U22' && p.sal > L.rules.maxCharge) return toast('U22 Initiative salaries are capped at the max budget charge.', true);
          if (v === '' && p.desig === 'DP' && p.sal > L.rules.tamCeiling) return toast(`His salary is above ${U.money(L.rules.tamCeiling)}; he has to stay a DP.`, true);
        }
        p.desig = v; if (v === 'U22') p.u22Since = L.cur.year;
        Rules.autoAllocate(t, false); closeModal(); render(); toast(`${p.name}: ${v || 'no designation'}.`); break;
      }
      case 'offroster': { const p = L.players[id]; if (p.offRoster && playersOf(t.tid).filter(x => !x.offRoster).length >= L.rules.rosterMax) return toast('Roster is full.', true); p.offRoster = !p.offRoster; Rules.autoAllocate(t, false); closeModal(); render(); break; }
      case 'extend': {
        const p = L.players[id]; const sal = +$('#rs-sal').value, yrs = +$('#rs-yrs').value;
        const a = L.godMode ? { ok: true } : Contracts.accepts(p, t, sal, yrs);
        if (!a.ok) return toast(a.why, true);
        if (sal > L.rules.tamCeiling && p.desig !== 'DP' && !L.godMode) return toast(`Above ${U.money(L.rules.tamCeiling)} the deal needs a DP slot. Make him a DP first.`, true);
        const base = p.exp <= L.cur.year ? L.cur.year : p.exp;
        if (p.exp > L.cur.year) { p.sal = sal; p.exp = base + yrs; } else p.resign = { sal, exp: base + yrs };
        League.trans('contract', `${t.name} extend ${p.name} through ${base + yrs} (${U.money(sal)}).`, [t.tid]);
        Rules.autoAllocate(t, false); closeModal(); render(); toast(`${p.name} agrees to terms through ${base + yrs}.`); break;
      }
      case 'unresign': { const p = L.players[id]; delete p.resign; delete p.letGo; render(); break; }
      case 'letgo': { const p = L.players[id]; delete p.resign; p.letGo = L.cur.id; render(); break; }
      case 'letrest': { for (const p of Tasks.undecided(t)) p.letGo = L.cur.id; render(); toast('Everyone left unsigned will leave when the season ends.'); break; }
      case 'taskauto': {
        const tm = L.teams[id != null && !isNaN(id) ? id : t.tid], k = el.dataset.k;
        const msg = k === 'autoresign' ? Tasks.autoResign(tm) : k === 'autofill' ? Tasks.autoFill(tm) : Tasks.autoComp(tm);
        League.reindex(); render(); toast(msg); Store.save(L); break;
      }
      case 'resignall': {
        let n = 0, no = 0;
        for (const p of playersOf(t.tid).filter(p => p.exp <= L.cur.year && !p.loan && !p.resign)) {
          const sal = Contracts.askFor(p, t), yrs = p.age >= 31 ? 1 : 2;
          if (Contracts.accepts(p, t, sal, yrs).ok && (sal <= L.rules.tamCeiling || p.desig === 'DP')) { p.resign = { sal, exp: L.cur.year + yrs }; n++; } else no++;
        }
        render(); toast(`${n} agreed${no ? `, ${no} turned you down` : ''}.`); break;
      }
      case 'release': {
        const p = L.players[id];
        if (!el.dataset.confirm) { el.dataset.confirm = 1; el.textContent = 'Click again to confirm'; return; }
        Contracts.release(t, p, el.dataset.b === '1'); closeModal(); render(); toast(`${p.name} released.`); break;
      }
      case 'offer': {
        const p = L.players[id]; const sal = +$('#ng-sal').value, yrs = +$('#ng-yrs').value, des = $('#ng-des').value;
        const errs = L.godMode ? [] : Contracts.check(t, p, sal, des);
        if (errs.length) { $('#ng-msg').innerHTML = `<p class="err">${errs.map(h).join('<br>')}</p>`; return; }
        const a = L.godMode ? { ok: true } : Contracts.accepts(p, t, sal, yrs);
        if (!a.ok) { $('#ng-msg').innerHTML = `<p class="err">${h(a.why)}</p>`; return; }
        if (p.draftRights != null && p.draftRights !== t.tid && !L.godMode) { $('#ng-msg').innerHTML = `<p class="err">${h(L.teams[p.draftRights].name)} hold his SuperDraft rights.</p>`; return; }
        Contracts.sign(t, p, sal, yrs, des); closeModal(); render(); toast(`${p.name} signs with ${t.name}.`); Store.save(L); break;
      }
      case 'toTrade': { const p = L.players[id]; UI.trade = { a: t.tid, b: p.tid, give: Trade.empty(), get: Object.assign(Trade.empty(), { pids: [p.id] }), msg: '' }; location.hash = '#trade'; break; }
      case 'tradeWith': UI.trade = { a: t.tid, b: id, give: Trade.empty(), get: Trade.empty(), msg: '' }; location.hash = '#trade'; break;
      case 'tpick': case 'tdraft': {
        const s = UI.trade[el.dataset.s]; const list = act === 'tpick' ? s.pids : s.picks; const v = act === 'tpick' ? id : +el.dataset.i;
        const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); UI.trade.msg = ''; render(); break;
      }
      case 'tclear': UI.trade.give = Trade.empty(); UI.trade.get = Trade.empty(); UI.trade.msg = ''; render(); break;
      case 'tbalance': UI.trade.msg = Trade.balance(UI.trade).text; render(); break;
      case 'tpropose': {
        const errs = Trade.validate(UI.trade); if (errs.length) return toast(errs[0], true);
        if (!Trade.evaluate(UI.trade).ok) { UI.trade.msg = `${L.teams[UI.trade.b].name} turn it down. Try "What would make this work?"`; render(); return; }
        Trade.execute(UI.trade); UI.trade = null; render(); toast('Trade completed.'); Store.save(L); break;
      }
      case 'tforce': { if (Trade.validate(UI.trade).filter(x => !/freeze/i.test(x)).length && !el.dataset.confirm) { el.dataset.confirm = 1; el.textContent = 'Breaks roster rules: click again'; return; } Trade.execute(UI.trade, true); UI.trade = null; render(); toast('Trade forced.'); break; }
      case 'blockadd': if (!UI.block.pids.includes(id)) UI.block.pids.push(id); UI.block.offers = null; closeModal(); location.hash = '#block'; break;
      case 'blkpick': { const i = UI.block.pids.indexOf(id); if (i >= 0) UI.block.pids.splice(i, 1); else UI.block.pids.push(id); UI.block.offers = null; render(); break; }
      case 'blkask': UI.block.offers = Trade.blockOffers(t.tid, UI.block.pids); render(); break;
      case 'blkaccept': { const o = UI.block.offers[+el.dataset.i]; const errs = Trade.validate(o); if (errs.length) return toast(errs[0], true); Trade.execute(o); UI.block = { pids: [], offers: null }; render(); toast('Trade completed.'); Store.save(L); break; }
      case 'dpick': Draft.pick(id); Draft.untilUser(); render(); Store.save(L); break;
      case 'dsim': Draft.untilUser(); render(); break;
      case 'dauto': Draft.autoAll(); render(); Store.save(L); break;
      case 'save': Store.save(L).then(ok => toast(ok ? 'Saved.' : 'This browser blocked storage. Export the league file instead.', !ok)); break;
      case 'export': {
        const blob = new Blob([Store.serialize(L)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (L.name.replace(/[^\w -]/g, '') || 'league') + ' ' + L.date + '.json';
        document.body.appendChild(a); a.click(); a.remove(); toast('If nothing downloaded, use "Copy league file".'); break;
      }
      case 'copyexp': navigator.clipboard.writeText(Store.serialize(L)).then(() => toast('League file copied.'), () => toast('Clipboard blocked by the browser.', true)); break;
      case 'newgame': G.L = null; G.live = null; location.hash = ''; renderWelcome(); break;
      case 'delete': if (!el.dataset.confirm) { el.dataset.confirm = 1; el.textContent = 'Click again to delete'; return; } Store.del(L.saveId).then(() => { G.L = null; G.live = null; location.hash = ''; renderWelcome(); }); break;
      case 'gcreate': { const p = League.genPlayer({ age: 24, ovr: 65, tid: -1, sal: L.rules.seniorMin, exp: L.cur.year + 1 }); p.generated = false; gedit(p.id); break; }
      case 'gsave': {
        const p = L.players[id]; const oldTid = p.tid, oldOvr = p.ovr;
        document.querySelectorAll('#modal [data-g]').forEach(i => { const k = i.dataset.g; let v = i.value; if (['age','ovr','pot','sal','exp','num','tid','inj'].includes(k)) v = +v; p[k] = v; });
        document.querySelectorAll('#modal [data-gb]').forEach(i => p[i.dataset.gb] = i.checked);
        p.pot = Math.max(p.pot, p.ovr);
        if (p.ovr !== oldOvr) League.syncAttrs(p, p.ovr - oldOvr, false);
        if (p.tid !== oldTid) { const nt = p.tid; p.tid = oldTid; League.moveTo(p, nt, 'Moved in God Mode'); }
        League.reindex(); closeModal(); render(); toast('Player saved.'); break;
      }
      case 'gdel': if (!el.dataset.confirm) { el.dataset.confirm = 1; el.textContent = 'Click again'; return; } delete L.players[id]; League.reindex(); closeModal(); location.hash = '#roster'; break;
      case 'tsave': { const tm = L.teams[id]; document.querySelectorAll('#modal [data-t]').forEach(i => { const k = i.dataset.t; tm[k] = ['gam','cash','intlSlots','buyouts'].includes(k) ? +i.value : i.value; }); closeModal(); render(); toast('Club saved.'); break; }
      case 'offacc': case 'offdec': case 'offopen': {
        const o = (L.offers || []).find(x => x.id === id); if (!o) return;
        if (act === 'offacc') { const errs = Trade.validate(o.offer); if (errs.length) return toast(errs[0], true); Trade.execute(o.offer); toast('Trade completed.'); }
        if (act === 'offopen') { UI.trade = JSON.parse(JSON.stringify(o.offer)); UI.trade.msg = ''; }
        L.offers = L.offers.filter(x => x !== o && !(act === 'offacc' && x.offer.give.pids.some(pid => o.offer.give.pids.includes(pid))));
        if (act === 'offopen') location.hash = '#trade'; else render();
        Store.save(L); break;
      }
      case 'cmpadd': UI.cmp = (UI.cmp || []).filter(x => x !== id).concat(id); break;
      case 'cmprm': UI.cmp = (UI.cmp || []).filter(x => x !== id); render(); break;
      case 'cmpclear': UI.cmp = []; render(); break;
      case 'photodel': Photos.del(L.players[id].name).then(render); break;
      case 'photosclear': if (!el.dataset.confirm) { el.dataset.confirm = 1; el.textContent = 'Click again'; return; } Photos.clear().then(() => { Face.reset && Face.reset(); render(); }); break;
      case 'bet': {
        const tk = Views.ticket(el.dataset.k, el.dataset.side); if (!tk) return toast('This market is closed.', true);
        if (G.live && !G.live.paused && route === 'live') { G.live.paused = true; G.live.autoPaused = true; }
        modal(tk.title, tk.body, tk.foot); tkUpdate(); const i = $('#tkq'); if (i) i.focus(); break;
      }
      case 'tkamt': { const px = +el.dataset.px, i = $('#tkq'); const bal = Book.st().bal; i.value = Math.max(1, Math.floor((el.dataset.v === 'max' ? bal : Math.min(bal, +el.dataset.v)) / (px / 100))); tkUpdate(); break; }
      case 'betbuy': {
        const qty = Math.floor(+$('#tkq').value || 0), r = Book.buy(el.dataset.k, el.dataset.side, qty);
        if (r.err) return toast(r.err, true);
        closeModal(); if (G.live && G.live.autoPaused) { G.live.paused = false; G.live.autoPaused = false; }
        toast(`Bought ${qty} ${el.dataset.side.toUpperCase()} at ${r.px}¢ for $${r.cost.toFixed(2)}.`);
        route === 'live' ? renderMain() : render(); Store.save(L); break;
      }
      case 'betsell': { const r = Book.sell(id); if (r.err) return toast(r.err, true); toast(`Sold at ${r.px}¢ for $${r.got.toFixed(2)}.`); render(); Store.save(L); break; }
      case 'bookreset': Book.reset(); render(); toast('Balance reset to $1,000.'); break;
      case 'rulesreset': L.rules = Object.assign({}, RULES_DEFAULT); render(); toast('Rules reset.'); break;
    }
  }

  function onChange(e) {
    const el = e.target; const act = el.dataset.act; if (!act) return;
    const L = G.L; const t = L ? L.teams[League.userTid()] : null;
    const f = UI.filter;
    switch (act) {
      case 'form': t.tactics.form = el.value; t.tactics.lineup = Match.autoXI(t.tid, el.value, 'mls'); render(); break;
      case 'ment': t.tactics.mentality = el.value; render(); break;
      case 'press': t.tactics.press = el.value; render(); break;
      case 'tkq': tkUpdate(); break;
      case 'tempo': t.tactics.tempo = el.value; render(); break;
      case 'rotate': t.tactics.rotate = el.checked; render(); break;
      case 'totwpick': UI.tab.totw = +el.value; render(); break;
      case 'cmpfind': { const p = Object.values(L.players).find(x => x.name === el.value && x.tid >= -1); if (p) { UI.cmp = (UI.cmp || []).filter(x => x !== p.id).concat(p.id); render(); } break; }
      case 'photo1': { const file = el.files[0], p = L.players[+el.dataset.id]; if (!file) return; Photos.shrink(file).then(u => Photos.put(p.name, u)).then(() => { render(); toast('Photo saved in this browser.'); }).catch(() => toast('That file is not an image.', true)); break; }
      case 'photosmany': photoBatch([...el.files]); break;
      case 'xi': { const i = +el.dataset.i, v = +el.value; const xi = t.tactics.lineup; const j = xi.indexOf(v); if (j >= 0) xi[j] = xi[i]; xi[i] = v; render(); break; }
      case 'alloc': { const pid = +el.dataset.id; const a = t.alloc[pid] || (t.alloc[pid] = { tam: 0, gam: 0 }); a[el.dataset.k] = Math.max(0, +el.value || 0); render(); break; }
      case 'stseason': UI.tab.stSeason = el.value; render(); break;
      case 'stsid': f.stSid = el.value; render(); break;
      case 'stcomp': f.stComp = el.value; render(); break;
      case 'stpos': f.stPos = el.value; render(); break;
      case 'stmine': f.stMine = el.checked; render(); break;
      case 'tssid': f.tsSid = el.value; render(); break;
      case 'injmine': f.injMine = el.checked; render(); break;
      case 'fapos': f.faPos = el.value; render(); break;
      case 'famin': f.faMin = el.value; render(); break;
      case 'faage': f.faAge = el.value; render(); break;
      case 'trmine': f.trMine = el.checked; render(); break;
      case 'tteam': UI.trade = { a: t.tid, b: +el.value, give: Trade.empty(), get: Trade.empty(), msg: '' }; render(); break;
      case 'tgam': case 'tintl': UI.trade[el.dataset.s][act === 'tgam' ? 'gam' : 'intl'] = Math.max(0, +el.value || 0); UI.trade.msg = ''; render(); break;
      case 'lgname': L.name = el.value.trim() || L.name; Store.save(L); break;
      case 'userteams': { const v = [...el.selectedOptions].map(o => +o.value); if (v.length) { L.userTids = v; L.viewTid = v[0]; render(); } break; }
      case 'viewteam': L.viewTid = +el.value; render(); break;
      case 'theme': try { localStorage.setItem('mlsgm.theme', el.value); } catch (x) { } applyTheme(); break;
      case 'livespeed': L.settings.liveSpeed = +el.value; break;
      case 'god': L.godMode = el.checked; if (el.checked) L.godModeEver = true; render(); break;
      case 'ignorecomp': L.ignoreCompliance = el.checked; break;
      case 'rule': L.rules[el.dataset.k] = +el.value; break;
      case 'import': {
        const file = el.files[0]; if (!file) return;
        file.text().then(txt => { const d = JSON.parse(txt); if (!d.teams || !d.players) throw new Error('Not a league file'); d.saveId = 'lg' + Date.now(); G.L = d; G.live = null; League.reindex(); Game.recoverLive(); Store.save(d); location.hash = '#home'; go(); toast('League imported.'); }).catch(err => toast('Import failed: ' + err.message, true));
        break;
      }
    }
  }

  function tkUpdate() {
    const i = $('#tkq'), out = $('#tksum'); if (!i || !out) return;
    const n = Math.max(0, Math.floor(+i.value || 0)), px = +i.dataset.px, cost = n * px / 100;
    out.innerHTML = `<dt>Cost</dt><dd>$${cost.toFixed(2)}</dd><dt>Pays if right</dt><dd>$${n.toFixed(2)}</dd><dt>Profit if right</dt><dd class="ok">+$${(n - cost).toFixed(2)}</dd>${cost > Book.st().bal ? '<dt></dt><dd class="err">Not enough cash</dd>' : ''}`;
  }
  function photoBatch(files) {
    files = files.filter(f => /^image\//.test(f.type));
    if (!files.length) return toast('No images in that drop.', true);
    Photos.importFiles(files).then(r => { render(); toast(`${r.ok} photo${r.ok === 1 ? '' : 's'} matched${r.miss.length ? `, ${r.miss.length} not matched to a player (${r.miss.slice(0, 3).join(', ')}${r.miss.length > 3 ? '…' : ''})` : ''}.`, !r.ok); });
  }

  function boot() {
    applyTheme();
    document.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (d) { e.preventDefault(); d.classList.add('on'); } });
    document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (d) d.classList.remove('on'); });
    document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (!d) return; e.preventDefault(); d.classList.remove('on'); photoBatch([...e.dataTransfer.files]); });
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', e => { if (e.target.id === 'q') search(e.target.value); if (e.target.id === 'tkq') tkUpdate(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeModal(); const pm = $('#play'); if (pm) pm.classList.remove('open'); }
      if (e.key === ' ' && route === 'live' && G.live && !G.live.S.done && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); G.live.paused = !G.live.paused; renderMain(); }
    });
    window.addEventListener('hashchange', () => { closeModal(); go(); });
    Photos.load().then(() => Store.list()).then(saves => {
      if (saves.length && location.hash && location.hash !== '#') Store.load(saves[0].id).then(d => { if (d) { G.L = d; League.reindex(); Game.recoverLive(); } go(); });
      else go();
    });
  }
  return { boot, render, toast, modal };
})();

App.boot();
