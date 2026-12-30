/* Infinite-mode auto players. Usage:
   node tools/auto_play.js --bot builder --games 200
   bot: random | one | builder */
const B = require('./bot_lib.js');
const C = require('../js/config.js');
function arg(name, fallback) { const i = process.argv.indexOf('--' + name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; }
const bot = arg('bot', 'builder'), games = Math.max(1, parseInt(arg('games', '200'), 10));
const runs = [];
const t0 = Date.now();
for (let i = 0; i < games; i++) {
  runs.push(B.runGame(bot, i));
  if ((i + 1) % 50 === 0) process.stderr.write('  ' + (i + 1) + '/' + games + '\r');
}
const s = B.summarize(runs);
const stages = runs.map(r => r.stage);
const reach15 = stages.filter(s => s >= 15).length / games;
console.log(JSON.stringify({
  bot, games,
  medianStage: s.medianStage, p25: s.p25, p75: s.p75,
  medianShots: s.medianShots,
  reachStage15: reach15,
  runsHitting1500ShotTestCap: runs.filter(r => r.capHit).length,
  bestStage: Math.max.apply(null, stages),
  worstStage: Math.min.apply(null, stages),
  seconds: ((Date.now() - t0) / 1000).toFixed(1),
  targetMedian10to15: s.medianStage >= 10 && s.medianStage <= 15
}, null, 2));
