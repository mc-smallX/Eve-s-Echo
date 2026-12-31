/* Fixed-loadout 63-shot content benchmark (relative strength test, not the infinite mode).
   Usage: node tools/content_bench.js --games 200 --bot one
   Baseline is the opening ring with no added cracker/charm. */
const B = require('./bot_lib.js');
const C = require('../js/config.js');
const CR = require('../js/crackers.js');
const CH = require('../js/charms.js');
function arg(name, fallback) { const i = process.argv.indexOf('--' + name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; }
const games = Math.max(1, parseInt(arg('games', '200'), 10));
const bot = arg('bot', 'one');
const outPath = arg('out', '');
const ONE_COPY_CHARMS = ['chongxiang', 'yuanxiang', 'yuanquan', 'yingtui'];
function baseRing() { return C.ringStart.map(id => ({ id, charms: [] })); }
function setupFor(kind, id) {
  return function (state) {
    state.board = new Array(25).fill(0);
    state.next = [];
    state.ring = baseRing(); state.index = 0; state.lastCracker = 'shuai'; state.turn = 0;
    state.score = 0; state.stage = 1; state.stageBase = 0; state.lamps = C.startLamps;
    state.offer = null; state.result = null; state.doubleNext = false;
    const all = []; for (let i = 0; i < 25; i++) all.push(i);
    // deterministic standard opening: five 1-level beasts, same structure as normal
    const s0 = state.seedSpawn;
    let h = 2166136261 >>> 0; for (let i = 0; i < s0.length; i++) { h ^= s0.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    function rnd() { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = all[i]; all[i] = all[j]; all[j] = t; }
    all.slice(0, C.startBeasts).forEach(c => { state.board[c] = 1; });
    state.next = all.filter(c => state.board[c] === 0).slice(0, C.firstNextCount);
    if (kind === 'cracker') {
      state.ring.push({ id: id, charms: [] }); state.ring.push({ id: id, charms: [] });
    } else if (kind === 'charm') {
      state.ring[0].charms = [id];
      if (ONE_COPY_CHARMS.indexOf(id) < 0) state.ring[2].charms = [id];
    }
  };
}
function bench(kind, id) {
  const setup = setupFor(kind, id);
  let pass = 0;
  const t0 = Date.now();
  for (let i = 0; i < games; i++) {
    const r = B.runWithLoadout(bot, i, setup);
    if (r.pass) pass++;
  }
  return { rate: pass / games, pass, seconds: ((Date.now() - t0) / 1000).toFixed(1) };
}
const t0 = Date.now();
const base = bench('baseline', null);
process.stderr.write('baseline ' + (base.rate * 100).toFixed(1) + '%\n');
const results = [];
base.rate = base.rate;
for (const id of CR.order) {
  const r = bench('cracker', id);
  results.push({ kind: 'cracker', id, name: CR.defs[id].name, rate: +(r.rate * 100).toFixed(1), pass: r.pass, oldRate: CR.defs[id].rate, markedHigh: r.rate >= base.rate + 0.4, seconds: r.seconds });
  process.stderr.write('cracker ' + id + ' ' + (r.rate * 100).toFixed(1) + '%\n');
}
for (const id of CH.order) {
  const r = bench('charm', id);
  results.push({ kind: 'charm', id, name: CH.defs[id].name, rate: +(r.rate * 100).toFixed(1), pass: r.pass, oldRate: CH.defs[id].rate, markedHigh: r.rate >= base.rate + 0.4, seconds: r.seconds });
  process.stderr.write('charm ' + id + ' ' + (r.rate * 100).toFixed(1) + '%\n');
}
const output = JSON.stringify({
  mode: 'fixed-loadout 63-shot', bot, games,
  baselineRate: +(base.rate * 100).toFixed(1),
  highThreshold: +((base.rate + 0.4) * 100).toFixed(1),
  seconds: ((Date.now() - t0) / 1000).toFixed(1),
  results
}, null, 2);
if (outPath) require('fs').writeFileSync(outPath, output, 'utf8');
console.log(output);
