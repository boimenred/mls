// Small shared helpers: seeded RNG, dates, formatting, name generation.
const U = (function () {
  // Mulberry32, seeded so a league file replays the same way from the same state.
  let seed = Date.now() >>> 0;
  function rand() {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const setSeed = s => { seed = s >>> 0; };
  const getSeed = () => seed;
  const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  const chance = p => rand() < p;
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function poisson(l) {
    const L = Math.exp(-l); let k = 0, p = 1;
    do { k++; p *= rand(); } while (p > L);
    return k - 1;
  }
  function gauss(m = 0, s = 1) {
    const u = 1 - rand(), v = rand();
    return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function weighted(items, w) {
    let tot = 0; for (const x of items) tot += w(x);
    let r = rand() * tot;
    for (const x of items) { r -= w(x); if (r <= 0) return x; }
    return items[items.length - 1];
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);

  // Dates are plain 'YYYY-MM-DD' strings, handled in UTC to avoid DST drift.
  const toD = s => new Date(s + 'T12:00:00Z');
  const fromD = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return fromD(d); };
  const dow = s => toD(s).getUTCDay();
  const nextDow = (s, w) => { let d = s; while (dow(d) !== w) d = addDays(d, 1); return d; };
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  function fmtDate(s, withDay) {
    const d = toD(s);
    return (withDay ? DAYS[d.getUTCDay()] + ' ' : '') + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
  }
  const shortDate = s => { const d = toD(s); return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate(); };

  function money(n, compact) {
    if (n == null || isNaN(n)) return '—';
    const neg = n < 0; n = Math.abs(n);
    let s;
    if (compact && n >= 1e6) s = '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M';
    else if (compact && n >= 1e3) s = '$' + Math.round(n / 1e3) + 'K';
    else s = '$' + Math.round(n).toLocaleString('en-US');
    return neg ? '−' + s : s;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ord = n => n + (['th','st','nd','rd'][(n % 100 - 20) % 10] || ['th','st','nd','rd'][n % 100] || 'th');

  // Name pools for generated players (draft, academy, overseas scouting). Real
  // MLS players come from the roster file; these are only for future intake.
  const NAMES = {
    us: { f: ['Jack','Owen','Caleb','Mason','Ethan','Liam','Noah','Diego','Marcus','Tyler','Jalen','Brandon','Kai','Logan','Isaiah','Gavin','Cole','Aidan','Nathan','Elijah','Josh','Ryan','Luca','Mateo','Bryce','Jordan','Dante','Miles','Cameron','Tanner'],
          l: ['Miller','Johnson','Carter','Brooks','Reyes','Hughes','Bennett','Walsh','Torres','Dawson','Price','Coleman','Ward','Fisher','Hayes','Nolan','Ramirez','Burke','Ellis','Grant','Sullivan','Kerr','Pope','Mercer','Hale','Ortega','Vance','Reid','Lyons','Banks'] },
    es: { f: ['Santiago','Matías','Joaquín','Facundo','Tomás','Agustín','Nicolás','Lautaro','Franco','Thiago','Bruno','Emiliano','Gonzalo','Valentín','Andrés','Felipe','Juan Pablo','Sebastián','Kevin','Brayan','Jhon','Cristian','Alexis','Ángel'],
          l: ['González','Rodríguez','Fernández','López','Martínez','Sosa','Romero','Acosta','Medina','Herrera','Vargas','Castro','Rojas','Molina','Ortiz','Silva','Ruiz','Peralta','Benítez','Aguirre','Cardona','Mosquera','Palacios','Valencia'] },
    pt: { f: ['Gabriel','Lucas','Matheus','Pedro','Vitor','Rafael','Guilherme','Igor','Caio','Felipe','Kauã','Wesley','Danilo','Rodrigo','Thiago'],
          l: ['Silva','Santos','Oliveira','Souza','Costa','Pereira','Almeida','Ribeiro','Carvalho','Gomes','Martins','Rocha','Araújo','Barbosa','Moreira'] },
    eu: { f: ['Lukas','Jonas','Mikkel','Emil','Oskar','Niklas','Matteo','Viktor','Filip','Luka','Marko','Jan','Tobias','Anders','Kasper','Milan','Ivan','Nikola'],
          l: ['Jensen','Larsen','Novak','Horvat','Kovač','Berg','Lindqvist','Schmidt','Weber','Keller','Rossi','Petrović','Nilsen','Jovanović','Hansen','Kowalski','Dvořák','Bauer'] },
    af: { f: ['Kwame','Ibrahim','Moussa','Samuel','Daniel','Emmanuel','Yaw','Ousmane','Kelvin','Abdul','Seydou','Prince','Victor','Chidi'],
          l: ['Mensah','Diallo','Traoré','Owusu','Boateng','Koné','Okafor','Sarr','Adjei','Camara','Ndiaye','Asante','Eze','Bamba'] }
  };
  const NAT_POOL = [['USA','us',46],['CAN','us',6],['MEX','es',5],['ARG','es',8],['COL','es',6],['URU','es',3],['VEN','es',3],['ECU','es',2],
    ['BRA','pt',6],['POR','pt',1],['DEN','eu',2],['NOR','eu',2],['SRB','eu',2],['GER','eu',2],['CRO','eu',1],['GHA','af',3],['NGA','af',2],['SEN','af',2],['CIV','af',2]];
  function genName(nat) {
    const alias = { ENG: 'us', SCO: 'us', IRL: 'us', AUS: 'us', JAM: 'us', BEL: 'eu', NED: 'eu', POL: 'eu', SWE: 'eu', CHI: 'es', PAR: 'es', PER: 'es', CRC: 'es', HON: 'es', PAN: 'es', CMR: 'af', MLI: 'af' };
    if (alias[nat]) { const n = NAMES[alias[nat]]; return { name: pick(n.f) + ' ' + pick(n.l), nat }; }
    let pool = NAT_POOL.find(x => x[0] === nat);
    if (!pool) pool = weighted(NAT_POOL, x => x[2]);
    const n = NAMES[pool[1]];
    return { name: pick(n.f) + ' ' + pick(n.l), nat: pool[0] };
  }
  const randomNat = (domesticBias) => domesticBias ? (chance(0.85) ? 'USA' : weighted(NAT_POOL, x => x[2])[0]) : weighted(NAT_POOL.slice(1), x => x[2])[0];

  return { rand, setSeed, getSeed, ri, pick, chance, shuffle, poisson, gauss, weighted, clamp, sum,
           addDays, dow, nextDow, fmtDate, shortDate, toD, money, esc, ord, genName, randomNat };
})();
