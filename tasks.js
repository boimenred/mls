// Things the GM has to deal with. Required tasks stop the sim and send you
// to the page where you fix them; suggested ones show on the dashboard.
const Tasks = (function () {
  const L = () => G.L;

  function userMatchIn(e) {
    const Lg = L();
    if (!e || !e.mids) return null;
    for (const tid of Lg.userTids) for (const id of e.mids) { const m = Lg.matches[id]; if (m && !m.played && (m.home === tid || m.away === tid)) return tid; }
    // knockout rounds whose fixtures aren't built yet
    if (e.kind === 'ko' && !e.built) return Lg.userTids.find(t => Season.alive && Season.alive(L().cur, e, t)) ?? null;
    return null;
  }
  const pastCompliance = () => L().cur.events.some(x => x.kind === 'milestone' && x.what === 'compliance' && x.done);
  const squad = t => {
    const ps = playersOf(t.tid).filter(p => !p.offRoster);
    return { n: ps.length, gk: ps.filter(p => p.pos === 'GK').length, fit: ps.filter(p => p.inj <= 0 && p.susp <= 0).length };
  };
  const undecided = t => playersOf(t.tid).filter(p => p.exp <= L().cur.year && !p.loan && !p.resign && p.letGo !== L().cur.id);

  // Every required task, whatever the next event is.
  function required(e) {
    const Lg = L(), out = [];
    if (G.live && !G.live.S.done) out.push({ key: 'live', title: 'Finish your live match', text: 'A match is being played live.', href: '#live' });
    if (Lg.draft && !Lg.draft.done && Lg.userTids.some(t => Lg.draft.order.slice(Lg.draft.idx).some(s => s.tid === t)))
    {
      const up = Lg.draft.order.slice(Lg.draft.idx).findIndex(s => Lg.userTids.includes(s.tid));
      out.push({ key: 'draft', title: 'Make your SuperDraft picks', text: up === 0 ? "You're on the clock." : `Your next pick is ${up} pick${up > 1 ? 's' : ''} away. Use "Sim to my pick" or "Auto-draft the rest".`, href: '#draft' });
    }
    for (const tid of Lg.userTids) {
      const t = Lg.teams[tid], nm = Lg.userTids.length > 1 ? t.abbr + ': ' : '';
      // contract decisions at the end of the season
      if (e && e.kind === 'end') {
        const u = undecided(t);
        if (u.length) out.push({ key: 'contracts', tid, title: nm + `Decide on ${u.length} expiring contract${u.length > 1 ? 's' : ''}`, text: `Re-sign or let go: ${u.slice(0, 4).map(p => p.name).join(', ')}${u.length > 4 ? '…' : ''}.`, href: '#resign', auto: 'autoresign' });
      }
      const sq = squad(t);
      const matchSoon = e && userMatchIn(e) === tid;
      const preSeasonCheck = e && e.kind === 'milestone' && e.what === 'compliance';
      if ((matchSoon || preSeasonCheck) && (sq.n < 18 || sq.gk < 2))
        out.push({ key: 'squad', tid, title: nm + 'Fill out your roster', text: `You have ${sq.n} rostered players and ${sq.gk} goalkeeper${sq.gk === 1 ? '' : 's'}. You need at least 18 players and 2 goalkeepers.`, href: '#freeagents', auto: 'autofill' });
      if (!Lg.ignoreCompliance && (preSeasonCheck || (matchSoon && pastCompliance() && e.kind === 'mls'))) {
        const errs = Rules.compliance(t).filter(x => x.level === 'error');
        if (errs.length) out.push({ key: 'comp', tid, title: nm + 'Get roster compliant', text: errs[0].text, href: '#cap', auto: 'autocomp' });
      }
    }
    return out;
  }

  function suggested() {
    const Lg = L(), S = Lg.cur, out = [];
    const offers = (Lg.offers || []).filter(o => Lg.userTids.includes(o.offer.a));
    if (offers.length) out.push({ key: 'offers', title: `${offers.length} trade offer${offers.length > 1 ? 's' : ''} to answer`, href: '#offers' });
    for (const tid of Lg.userTids) {
      const t = Lg.teams[tid], nm = Lg.userTids.length > 1 ? t.abbr + ': ' : '';
      const xi = (t.tactics.lineup || []).map(id => Lg.players[id]).filter(Boolean);
      const out1 = xi.filter(p => p.inj > 0 || p.susp > 0 || p.tid !== tid);
      if (out1.length) out.push({ key: 'xi', tid, title: nm + `${out1.length} starter${out1.length > 1 ? 's' : ''} unavailable`, text: out1.map(p => p.name).join(', '), href: '#tactics' });
      const tired = xi.filter(p => p.inj <= 0 && (p.cond == null ? 100 : p.cond) < 72);
      if (tired.length && t.tactics.rotate === false) out.push({ key: 'tired', tid, title: nm + `${tired.length} tired starter${tired.length > 1 ? 's' : ''}`, text: tired.map(p => `${p.name} (${Math.round(p.cond)}%)`).join(', '), href: '#tactics' });
      if (!pastCompliance() && S.type !== 'prologue') {
        const errs = Rules.compliance(t).filter(x => x.level === 'error');
        if (errs.length) out.push({ key: 'comp', tid, title: nm + 'Not roster compliant yet', text: errs[0].text, href: '#cap' });
      }
      const late = S.phase === 'po' || (S.dates.freeze && Lg.date >= S.dates.freeze);
      const u = undecided(t);
      if (late && u.length) out.push({ key: 'contracts', tid, title: nm + `${u.length} contract${u.length > 1 ? 's' : ''} expiring`, text: 'Decide before the season ends.', href: '#resign' });
      const sad = playersOf(tid).filter(p => (p.morale == null ? 65 : p.morale) < 30);
      if (sad.length) out.push({ key: 'morale', tid, title: nm + `${sad.length} unhappy player${sad.length > 1 ? 's' : ''}`, text: sad.slice(0, 3).map(p => p.name).join(', '), href: '#roster' });
      const sq = squad(t);
      if (sq.n < 20 && S.type !== 'prologue') out.push({ key: 'thin', tid, title: nm + `Only ${sq.n} rostered players`, text: 'Matchday squads take 20.', href: '#freeagents' });
    }
    return out;
  }

  // ---------- assistant GM: one-click fixes ----------
  function autoResign(t) {
    const Lg = L(); let kept = 0, gone = 0;
    const core = playersOf(t.tid).filter(p => !p.offRoster).sort((a, b) => b.ovr - a.ovr);
    for (const p of undecided(t)) {
      const rank = core.indexOf(p);
      const keep = (rank >= 0 && rank < 20) || p.pot >= p.ovr + 6 || p.pos === 'GK' && core.filter(x => x.pos === 'GK').indexOf(p) < 2;
      if (keep) {
        const sal = Contracts.askFor(p, t), yrs = p.age >= 31 ? 1 : p.age <= 25 ? 3 : 2;
        if ((sal <= Lg.rules.tamCeiling || p.desig === 'DP') && Contracts.accepts(p, t, sal, yrs).ok) { p.resign = { sal, exp: Lg.cur.year + yrs }; kept++; continue; }
      }
      p.letGo = Lg.cur.id; gone++;
    }
    Rules.autoAllocate(t, false);
    return `${kept} re-signed, ${gone} let go.`;
  }
  function autoFill(t) {
    const before = playersOf(t.tid).length;
    AI.fillSquad(t, false);
    const sq = squad(t);
    if (sq.gk < 2) {
      const gk = Object.values(L().players).filter(p => p.tid === -1 && p.pos === 'GK').sort((a, b) => b.ovr - a.ovr)[0];
      if (gk) Contracts.sign(t, gk, Math.max(L().rules.seniorMin, Math.min(League.ask(gk), 250000)), 1, '');
    }
    Rules.autoAllocate(t, false);
    return `${playersOf(t.tid).length - before} players signed.`;
  }
  function autoComp(t) {
    AI.makeCompliant(t);
    Rules.autoAllocate(t, false);
    const left = Rules.compliance(t).filter(x => x.level === 'error');
    return left.length ? `Still not compliant: ${left[0].text}` : 'Roster is compliant.';
  }

  return { required, suggested, autoResign, autoFill, autoComp, undecided, userMatchIn };
})();
