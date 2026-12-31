/* Shared auto-player helpers (Node only). One-step lookahead via core.preview. */
const C = require('../js/config.js');
const G = require('../js/core.js');
const CR = require('../js/crackers.js');
const CH = require('../js/charms.js');

function previewValue(state, cell) {
  const p = G.preview(state, cell);
  let gain = 0, exits = 0, merges = 0, lamps = 0, over = false, targetMiss = false;
  for (const e of p.events) {
    if (e.type === 'gain') gain = e.amount;
    else if (e.type === 'exit') exits++;
    else if (e.type === 'merge') merges++;
    else if (e.type === 'lampLost') lamps++;
    else if (e.type === 'gameOver') over = true;
    else if (e.type === 'stageEnd' && !e.met) targetMiss = true;
  }
  let value = gain * 100 + exits * 8 + merges * 3;
  // avoid finishing a stage short if there was a choice; never throw the run away.
  if (targetMiss) value -= 3000;
  value -= lamps * 5000;
  if (over) value -= 1e9;
  return value;
}
function chooseCell(state, rng) {
  const empties = G.emptyCells(state.board);
  if (!empties.length) return -1;
  let best = -1, bestVal = -Infinity;
  for (const cell of empties) {
    const v = previewValue(state, cell) + (rng ? rng() * 0.001 : 0);
    if (v > bestVal) { bestVal = v; best = cell; }
  }
  return best;
}
function chooseRandom(state, rng) {
  const e = G.emptyCells(state.board);
  if (!e.length) return -1;
  return e[Math.floor(rng() * e.length)];
}

function crackerValue(id) { return CR.defs[id].rate; }
function weakestRing(state) {
  let wi = 0, wv = Infinity;
  state.ring.forEach((r, i) => { const v = crackerValue(r.id); if (v < wv) { wv = v; wi = i; } });
  return { index: wi, value: wv };
}
function charmTargetScore(state, idx, charmId) {
  const d = CR.defs[state.ring[idx].id];
  let score = d.rate;
  const id = state.ring[idx].id;
  if (charmId === 'lianxiang' && ['dadihong', 'zouma', 'manxing', 'lianhuan', 'ertijiao', 'chuantianhou'].includes(id)) score += 6;
  if (charmId === 'yuanxiang' && ['lihua', 'chongtian', 'shuai', 'bee', 'xuanfeng', 'zhentian', 'jinchan', 'longjuanfeng', 'tiaowa'].includes(id)) score += 4;
  if (charmId === 'yuanquan' && ['shuai', 'bee', 'lihua', 'xiannv', 'juba', 'jinchan', 'longjuanfeng'].includes(id)) score += 4;
  if (charmId === 'tanchi' && ['xiannv', 'juba', 'jinchan', 'shuai', 'lianliankan', 'juyi', 'tuanyuan'].includes(id)) score += 5;
  if ((charmId === 'fuzi' || charmId === 'shengcai' || charmId === 'yasui') && ['manxing', 'chongtian', 'dadihong', 'lihua', 'lianhuan', 'zouma', 'dongfeng'].includes(id)) score += 4;
  if (charmId === 'shaodai' || charmId === 'qubian') score += 3;
  if (charmId === 'jingxiang') score += 2;
  return score - state.ring[idx].charms.length * 4;
}

function chooseOffer(state, bot) {
  if (!state.offer) return;
  if (bot === 'random' || bot === 'one') { G.skipOffer(state); return; }
  const offer = state.offer;
  let best = null;
  offer.choices.forEach((c, i) => {
    if (c.kind === 'cracker') {
      const def = CR.defs[c.id];
      // 炮串没有上限、也不能替换：新炮永远追加，所以每门炮都是新增选项。
      const val = def.rate + 24;
      if (val > 0 && (!best || val > best.val)) best = { kind: 'cracker', i, val, target: null };
    } else if (c.kind === 'charm') {
      const valid = G.canInstallCharm(state, c.id);
      if (!valid.length) return;
      let target = valid[0], ts = -Infinity;
      valid.forEach(t => { const s = charmTargetScore(state, t, c.id); if (s > ts) { ts = s; target = t; } });
      const val = CH.defs[c.id].rate + 10 + ts * 0.05;
      if (val > 0 && (!best || val > best.val)) best = { kind: 'charm', i, val, target };
    }
  });
  if (!best) { G.skipOffer(state); return; }
  if (best.kind === 'cracker') G.applyOffer(state, best.i);
  else G.applyOffer(state, best.i, best.target);
}

function runGame(bot, idx) {
  const state = G.createState({
    seedSpawn: 'auto-spawn-' + idx, seedOffer: 'auto-offer-' + idx,
    bonusReward: false
  });
  // The CLI version above can optionally pass bonus; keep deterministic for bot runs.
  let rngState = 123456789 + idx * 7919;
  function rnd() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }
  let shots = 0, capHit = false;
  while (!state.result) {
    chooseOffer(state, bot === 'builder' ? 'builder' : bot);
    if (state.result) break;
    if (state.offer) { G.skipOffer(state); continue; }
    const cell = bot === 'random' ? chooseRandom(state, rnd) : chooseCell(state, rnd);
    if (cell < 0) break;
    G.step(state, cell);
    shots++;
    if (shots > 1500) { capHit = true; break; }
  }
  return { stage: state.result ? state.result.stage : state.stage, shots, score: state.score, result: state.result, capHit, state };
}
function runWithLoadout(bot, idx, setup) {
  const state = G.createState({ seedSpawn: 'bench-spawn-' + idx, seedOffer: 'bench-offer-' + idx, bonusReward: false });
  if (setup) setup(state);
  let rngState = 987654321 + idx * 104729;
  function rnd() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }
  let shots = 0;
  while (!state.result && shots < 63) {
    if (state.offer) { G.skipOffer(state); continue; }
    const cell = bot === 'random' ? chooseRandom(state, rnd) : chooseCell(state, rnd);
    if (cell < 0) break;
    G.step(state, cell);
    shots++;
  }
  return { pass: shots >= 63 && !state.result, stage: state.result ? state.result.stage : state.stage, shots, score: state.score, state };
}
function median(arr) { const a = arr.slice().sort((x, y) => x - y); const n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
function quantile(arr, q) { const a = arr.slice().sort((x, y) => x - y); const p = (a.length - 1) * q; const lo = Math.floor(p), hi = Math.ceil(p); return a[lo] + (a[hi] - a[lo]) * (p - lo); }
function summarize(runs) {
  const stages = runs.map(r => r.stage), ss = runs.map(r => r.shots);
  return {
    games: runs.length,
    medianStage: median(stages),
    p25: quantile(stages, .25), p75: quantile(stages, .75),
    medianShots: median(ss),
    reach15: runs.filter(r => r.stage >= 15).length / runs.length,
    capHits: runs.filter(r => r.capHit).length
  };
}
module.exports = { previewValue, chooseCell, chooseRandom, chooseOffer, runGame, runWithLoadout, median, quantile, summarize, crackerValue, weakestRing, charmTargetScore };
