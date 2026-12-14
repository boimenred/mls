// Illustrated player faces generated with facesjs (the library Football GM uses).
// Each face is built from a seed tied to the player, so it never changes, and
// is not meant to resemble the real person.
const Face = (function () {
  const cache = new Map();
  const RACE = {
    eu: { white: .86, brown: .1, black: .04 }, mix: { white: .5, black: .3, brown: .2 }, wb: { white: .55, black: .38, brown: .07 },
    sa: { white: .6, brown: .38, black: .02 }, la: { brown: .62, white: .22, black: .16 }, br: { brown: .45, white: .3, black: .25 },
    af: { black: .96, brown: .04 }, car: { black: .9, brown: .1 }, as: { asian: 1 }, me: { brown: .7, white: .3 }
  };
  const NAT = {
    USA: 'mix', CAN: 'mix', ENG: 'wb', FRA: 'wb', NED: 'wb', BEL: 'wb', POR: 'eu', ESP: 'eu', GER: 'eu', SUI: 'eu', SWE: 'eu', NOR: 'eu', DEN: 'eu', FIN: 'eu', SCO: 'eu', IRL: 'eu', AUT: 'eu',
    SRB: 'eu', CRO: 'eu', SVN: 'eu', POL: 'eu', CZE: 'eu', SVK: 'eu', ROU: 'eu', UKR: 'eu', RUS: 'eu', HUN: 'eu', GRE: 'eu', ALB: 'eu', BIH: 'eu', MKD: 'eu', GEO: 'eu', ISL: 'eu', BLR: 'eu', MDA: 'eu', ITA: 'eu', AUS: 'eu', NZL: 'eu',
    ARG: 'sa', URU: 'sa', CHI: 'sa', PAR: 'la', COL: 'la', VEN: 'la', ECU: 'la', PER: 'la', MEX: 'la', HON: 'la', PAN: 'la', CRC: 'la', SLV: 'la', ESA: 'la', GUA: 'la', BOL: 'la', DOM: 'la', PUR: 'la', CUW: 'car',
    BRA: 'br', CPV: 'af', GHA: 'af', NGA: 'af', NGR: 'af', SEN: 'af', CIV: 'af', CMR: 'af', MLI: 'af', GUI: 'af', TOG: 'af', BFA: 'af', GAB: 'af', ZIM: 'af', RSA: 'af', COD: 'af', CGO: 'af', ANG: 'af', TAN: 'af', BEN: 'af', UGA: 'af', SLE: 'af', GBS: 'af',
    JAM: 'car', HAI: 'car', TRI: 'car', TTO: 'car', VIN: 'car', LCA: 'car', GRN: 'car', ANT: 'car', GUY: 'car',
    JPN: 'as', KOR: 'as', IDN: 'as', PHI: 'as', CHN: 'as',
    ISR: 'me', IRQ: 'me', TUN: 'me', MAR: 'me', ALG: 'me', LBY: 'me', PLE: 'me', SYR: 'me', QAT: 'me', JOR: 'me', AZE: 'me'
  };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function svg(p, colors) {
    if (!p) return '';
    const ph = Photos.get(p);
    if (ph) return `<img src="${ph}" alt="" style="width:100%;height:100%;object-fit:cover">`;
    if (!window.Faces) return '';
    const key = p.id + '|' + (colors || []).join();
    if (cache.has(key)) return cache.get(key);
    const rnd = mulberry(hash(p.name + '#' + (p.generated ? p.id : '')));
    const real = Math.random;
    let out = '';
    try {
      Math.random = rnd;
      const w = RACE[NAT[p.nat] || 'mix'];
      let r = rnd(), race = 'white';
      for (const k in w) { r -= w[k]; if (r <= 0) { race = k; break; } }
      const face = Faces.generate(undefined, { gender: 'male', race });
      face.accessories = { id: 'none' };
      if (p.age >= 34 && face.hair) face.hair.color = rnd() < 0.5 ? '#9a9a9a' : face.hair.color;
      if (colors) face.teamColors = colors;
      face.jersey = { id: 'jersey' };
      out = Faces.toSvg(face);
    } catch (e) { out = ''; }
    finally { Math.random = real; }
    cache.set(key, out);
    return out;
  }
  function html(p, size) {
    if (!p) return '';
    const ph = Photos.get(p);
    if (ph) return `<span class="face photo ${size || ''}" aria-hidden="true"><img src="${ph}" alt=""></span>`;
    const t = p.tid >= 0 ? G.L.teams[p.tid] : null;
    const col = t ? [t.c1, t.c2, '#ffffff'] : ['#5f6368', '#9aa0a6', '#ffffff'];
    return `<span class="face ${size || ''}" aria-hidden="true">${svg(p, col)}</span>`;
  }
  return { svg, html };
})();

// Photos the user adds themselves. They stay in this browser (IndexedDB),
// keyed by player name, and are never part of the league file.
const Photos = (function () {
  const map = new Map();
  let dbp = null;
  const key = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => { try { const r = indexedDB.open('mlsgm-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
    return dbp;
  }
  async function load() {
    try {
      const d = await db();
      await new Promise(res => { const t = d.transaction('p', 'readonly'); const s = t.objectStore('p'); const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { map.set(cur.key, cur.value); cur.continue(); } else res(); }; c.onerror = () => res(); });
    } catch (e) { }
  }
  async function put(name, url) { map.set(key(name), url); try { const d = await db(); d.transaction('p', 'readwrite').objectStore('p').put(url, key(name)); } catch (e) { } }
  async function del(name) { map.delete(key(name)); try { const d = await db(); d.transaction('p', 'readwrite').objectStore('p').delete(key(name)); } catch (e) { } }
  async function clear() { map.clear(); try { const d = await db(); d.transaction('p', 'readwrite').objectStore('p').clear(); } catch (e) { } }
  const get = p => map.get(key(p.name)) || null;
  // Crops to a 2:3 portrait and shrinks to keep storage small.
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(); const u = URL.createObjectURL(file);
      img.onload = () => {
        const W = 160, H = 240, c = document.createElement('canvas'); c.width = W; c.height = H;
        const r = Math.max(W / img.width, H / img.height), w = img.width * r, h = img.height * r;
        const g = c.getContext('2d'); g.fillStyle = '#e8eaed'; g.fillRect(0, 0, W, H); g.drawImage(img, (W - w) / 2, (H - h) * 0.2, w, h);
        URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Not an image')); };
      img.src = u;
    });
  }
  // Bulk import: files named after players ("Lionel Messi.jpg").
  async function importFiles(files) {
    const byName = new Map();
    for (const p of Object.values(G.L.players)) if (p.tid >= -1) byName.set(key(p.name), p);
    let ok = 0; const miss = [];
    for (const f of files) {
      const k = key(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b(soccer|headshot|photo)\b/gi, ''));
      const p = byName.get(k);
      if (!p) { miss.push(f.name); continue; }
      try { await put(p.name, await shrink(f)); ok++; } catch (e) { miss.push(f.name); }
    }
    return { ok, miss };
  }
  return { load, put, del, clear, get, shrink, importFiles, count: () => map.size };
})();
