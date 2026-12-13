// MLS roster rules: salary budget, supplemental roster, DP/U22 slots,
// allocation money buy-downs, international slots and compliance checks.
// Defaults follow the published 2026 Roster Rules and Regulations (TAM uses the
// published 2027 figure). Every number is editable in God Mode > League rules.
const RULES_DEFAULT = {
  salaryBudget: 6425000,
  maxCharge: 803125,
  seniorMin: 113400,
  reserveMin: 88025,
  rosterMax: 30,
  seniorMax: 20,
  imputeBelow: 18,
  hgExcess: 125000,
  tamPerSeason: 2025000,
  tamCeiling: 1803125,
  gamAnnual: 3280000,
  u22ModelGam: 2000000,
  dpYoung20: 150000,
  dpYoung23: 200000,
  dpLateWindow: 401562,
  u22Charge20: 150000,
  u22Charge: 200000,
  buyDownFloor: 150000,
  intlSlotsDefault: 8,
  canadianMinDomestic: 3,
  canadianExtraIntl: 3,
  yellowAccum: 5,
  benchSize: 9,
  subsAllowed: 5,
  buyoutsPerSeason: 1,
  cashTradeMin: 50000
};

const Rules = (function () {
  const R = () => G.L.rules;
  const isPrime = p => p.desig === 'DP' || p.desig === 'U22';
  const onRoster = t => G.L.teamPlayers[t.tid] ? G.L.teamPlayers[t.tid] : [];

  // Supplemental slot groups: A = slots 21-24, B = slots 25-30.
  function eligA(p) {
    const r = R();
    if (isPrime(p)) return false;
    return p.sal <= r.seniorMin || p.ga || (p.hg && p.sal <= r.seniorMin + r.hgExcess);
  }
  function eligB(p) {
    const r = R();
    if (isPrime(p) || p.age > 24) return false;
    return p.sal <= r.reserveMin + 2500 || p.ga || (p.hg && p.sal <= r.reserveMin + r.hgExcess);
  }

  // Puts each rostered player into a slot to keep the budget as low as possible.
  function arrange(team) {
    const all = playersOf(team.tid).filter(p => !p.offRoster);
    const cands = all.filter(p => eligA(p) || eligB(p)).sort((a, b) => b.sal - a.sal);
    const A = [], B = [];
    for (const p of cands) {
      if (eligB(p) && B.length < 6) B.push(p);
      else if (eligA(p) && A.length < 4) A.push(p);
    }
    const supp = new Set([...A, ...B]);
    const senior = all.filter(p => !supp.has(p));
    return { senior, A, B, all, off: playersOf(team.tid).filter(p => p.offRoster) };
  }

  function baseCharge(p) {
    const r = R();
    if (p.desig === 'DP') {
      if (p.age <= 20) return Math.min(p.sal, r.dpYoung20);
      if (p.age <= 23) return Math.min(p.sal, r.dpYoung23);
      return Math.min(p.sal, p.lateDP ? r.dpLateWindow : r.maxCharge);
    }
    if (p.desig === 'U22') return Math.min(p.sal, p.age <= 20 ? r.u22Charge20 : r.u22Charge);
    return p.sal;
  }
  const gamFloor = (p, c) => p.desig === 'DP' ? R().buyDownFloor : Math.min(c * 0.5, R().buyDownFloor);

  function alloc(team, pid) { return (team.alloc && team.alloc[pid]) || { tam: 0, gam: 0 }; }

  // Full cap sheet for one club.
  function budget(team) {
    const r = R();
    const ar = arrange(team);
    const rows = ar.senior.map(p => {
      const base = baseCharge(p);
      const a = alloc(team, p.id);
      const tamOk = p.desig === '' && p.sal > r.maxCharge && p.sal <= r.tamCeiling;
      const tam = tamOk ? Math.min(a.tam, base - r.buyDownFloor) : 0;
      const afterTam = base - tam;
      const gam = Math.max(0, Math.min(a.gam, afterTam - gamFloor(p, afterTam)));
      const charge = afterTam - gam;
      return { p, base, tam, gam, charge, tamOk, over: p.desig !== 'DP' && charge > r.maxCharge };
    });
    const imputed = Math.max(0, r.imputeBelow - ar.senior.length) * r.seniorMin;
    const dead = U.sum(team.dead || [], d => d.amount);
    const total = U.sum(rows, x => x.charge) + imputed + dead;
    const tamUsed = U.sum(rows, x => x.tam), gamUsed = U.sum(rows, x => x.gam);
    return { ar, rows, imputed, dead, total, room: r.salaryBudget - total, tamUsed, gamUsed,
             tamLeft: r.tamPerSeason - tamUsed, gamLeft: team.gam - gamUsed };
  }

  // Clears and re-applies TAM then GAM so the club is under the budget if it can be.
  function autoAllocate(team, makeDP) {
    const r = R();
    team.alloc = {};
    let b = budget(team);
    if (makeDP) {
      // AI clubs promote any non-DP earning over the TAM ceiling into a free DP slot.
      for (const row of b.rows.filter(x => x.p.desig === '' && x.p.sal > r.tamCeiling).sort((a, c) => c.p.sal - a.p.sal)) {
        if (dpCount(team) < dpMax(team)) row.p.desig = 'DP';
      }
      b = budget(team);
    }
    let tamLeft = r.tamPerSeason;
    for (const row of b.rows.filter(x => x.tamOk).sort((a, c) => c.base - a.base)) {
      const t = Math.min(row.base - r.maxCharge, tamLeft);
      if (t > 0) { team.alloc[row.p.id] = { tam: t, gam: 0 }; tamLeft -= t; }
    }
    b = budget(team);
    let gamLeft = team.gam;
    // Anything still above the max charge needs GAM first.
    for (const row of b.rows.filter(x => x.over)) {
      const need = Math.min(row.charge - r.maxCharge, gamLeft);
      if (need > 0) { const a = team.alloc[row.p.id] || (team.alloc[row.p.id] = { tam: 0, gam: 0 }); a.gam += need; gamLeft -= need; }
    }
    b = budget(team);
    let over = b.total - r.salaryBudget;
    if (over > 0) {
      for (const row of b.rows.slice().sort((a, c) => c.charge - a.charge)) {
        if (over <= 0 || gamLeft <= 0) break;
        const room = row.charge - gamFloor(row.p, row.charge + row.gam);
        const g = Math.min(room, gamLeft, over);
        if (g > 0) { const a = team.alloc[row.p.id] || (team.alloc[row.p.id] = { tam: 0, gam: 0 }); a.gam += g; gamLeft -= g; over -= g; }
      }
    }
    return budget(team);
  }

  const dpCount = team => playersOf(team.tid).filter(p => p.desig === 'DP').length;
  const u22Count = team => playersOf(team.tid).filter(p => p.desig === 'U22').length;
  const dpMax = team => team.model === 'U22' ? 2 : 3;
  const u22Max = team => team.model === 'U22' ? 4 : 3;

  function isIntl(p, team) {
    if (p.gc || p.hg) return false;
    if (team.canadian) return !(p.nat === 'CAN' || p.nat === 'USA');
    return p.nat !== 'USA';
  }
  function intl(team) {
    const list = playersOf(team.tid).filter(p => !p.offRoster && isIntl(p, team));
    let cap = team.intlSlots;
    if (team.canadian) cap += Math.min(R().canadianExtraIntl, list.filter(p => p.yrsClub >= 1).length);
    return { used: list.length, slots: team.intlSlots, cap, list };
  }

  function u22Eligible(p) { return p.age <= 25 && (p.u22Since != null ? true : p.age <= 22); }

  // Returns a list of {level, text}. Errors block the Roster Compliance date.
  function compliance(team) {
    const r = R(), out = [];
    const b = budget(team);
    const n = b.ar.all.length;
    if (n > r.rosterMax) out.push({ level: 'error', text: `Roster has ${n} players; the limit is ${r.rosterMax}.` });
    if (b.ar.senior.length > r.seniorMax) out.push({ level: 'error', text: `${b.ar.senior.length} Senior Roster players; only ${r.seniorMax} Senior slots. Move eligible players to the Supplemental Roster or release someone.` });
    if (b.total > r.salaryBudget) out.push({ level: 'error', text: `Salary Budget charges are ${U.money(b.total)}, ${U.money(b.total - r.salaryBudget)} over the ${U.money(r.salaryBudget)} budget.` });
    for (const row of b.rows.filter(x => x.over)) out.push({ level: 'error', text: `${row.p.name} has a ${U.money(row.charge)} charge. Non-DPs must be bought down to ${U.money(r.maxCharge)} or designated a DP.` });
    if (dpCount(team) > dpMax(team)) out.push({ level: 'error', text: `${dpCount(team)} Designated Players; the ${team.model === 'U22' ? 'U22 Initiative' : 'three-DP'} model allows ${dpMax(team)}.` });
    if (u22Count(team) > u22Max(team)) out.push({ level: 'error', text: `${u22Count(team)} U22 Initiative players; this model allows ${u22Max(team)}.` });
    const it = intl(team);
    if (it.used > it.cap) out.push({ level: 'error', text: `${it.used} internationals for ${it.cap} slots. Trade for a slot, release a player, or move one off the roster.` });
    if (team.canadian) {
      const can = b.ar.all.filter(p => p.nat === 'CAN').length;
      if (can < r.canadianMinDomestic) out.push({ level: 'error', text: `Canadian clubs need at least ${r.canadianMinDomestic} Canadian domestic players (${can} rostered).` });
    }
    if (b.gamLeft < 0) out.push({ level: 'error', text: `GAM committed exceeds the club's GAM balance by ${U.money(-b.gamLeft)}.` });
    const gks = b.ar.all.filter(p => p.pos === 'GK').length;
    if (gks < 2) out.push({ level: 'warn', text: `Only ${gks} goalkeeper${gks === 1 ? '' : 's'} on the roster.` });
    if (n < 18) out.push({ level: 'warn', text: `Only ${n} rostered players; matchday squads need 20.` });
    if (b.ar.senior.length < r.imputeBelow) out.push({ level: 'warn', text: `${r.imputeBelow - b.ar.senior.length} empty Senior slot(s) below ${r.imputeBelow} are charged at the Senior Minimum.` });
    return out;
  }
  const isCompliant = team => !compliance(team).some(x => x.level === 'error');

  // Max a new signing could earn without breaking the budget (non-DP).
  function capRoomFor(team) { return Math.max(0, budget(team).room); }

  return { arrange, budget, autoAllocate, baseCharge, compliance, isCompliant, intl, isIntl, dpCount, u22Count, dpMax, u22Max,
           eligA, eligB, capRoomFor, u22Eligible, isPrime };
})();

function playersOf(tid) {
  const L = G.L;
  return L.rosterIdx[tid] ? L.rosterIdx[tid].map(id => L.players[id]) : [];
}
