/* 图鉴、成就、每日与存档。运行：node tests/meta.test.js */
const assert = require('assert');
const C = require('../js/config.js');
const G = require('../js/core.js');
const CR = require('../js/crackers.js');
const CH = require('../js/charms.js');
const CDX = require('../js/codex.js');
const SV = require('../js/save.js');
let passed = 0; const failed = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed.push({ name, error: e }); console.error('FAIL ' + name + ' :: ' + e.message); } }
function ok(v, m) { assert.ok(v, m || 'expected truthy'); }
function eq(a, b, m) { assert.deepStrictEqual(a, b, m); }
function mem() { const o = {}; return { getItem: k => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null, setItem: (k, v) => { o[k] = String(v); }, removeItem: k => { delete o[k]; } }; }
function S(id, cells, charms, over) {
  const st = G.createState({ seedSpawn: 'meta-s', seedOffer: 'meta-o' });
  st.board = new Array(25).fill(0); st.next = []; st.ring = [{ id: id, charms: (charms || []).slice() }]; st.index = 0;
  st.lastCracker = 'shuai'; st.turn = 0; st.score = 0; st.stage = 1; st.stageBase = 0; st.lamps = 3; st.offer = null; st.result = null;
  (cells || []).forEach(x => { st.board[x[0]] = x[1]; });
  if (over) Object.assign(st, over);
  return st;
}
function type(ev, t) { return ev.find(e => e.type === t); }

test('new meta starts empty, tutorial at zero, level 1 known', () => {
  const m = CDX.createMeta();
  eq(m.tutorialStep, 0); eq(m.tutorialSeen, false); eq(m.rewardHintSeen, false); eq(m.seenLevels[1], true); eq(m.totalShots, 0); eq(m.earlyFailStreak, 0);
  eq(m.dailyPlayed, []); eq(m.bestStage, 0); eq(m.bestScore, 0);
});

test('new achievement set covers nuclear exits, 1000 single shot, 20-cracker stage, level 7 and 30/50 stages', () => {
  const m = CDX.createMeta(); const s = S('shuai', []);
  CDX.onEvents(m, s, Array.from({ length: 12 }, () => ({ type: 'exit' }))); ok(m.achievements.hebao);
  CDX.onEvents(m, s, [{ type: 'gain', amount: 1000 }]); ok(m.achievements.qianfu);
  CDX.onEvents(m, s, [{ type: 'merge', level: 7 }]); ok(m.achievements.hundun);
  s.ring = Array.from({ length: 20 }, () => ({ id: 'shuai', charms: [] }));
  CDX.onEvents(m, s, [{ type: 'stageEnd', stage: 1, stageNow: 2 }]); ok(m.achievements.pao20);
  CDX.onEvents(m, s, [{ type: 'stageEnd', stage: 30, stageNow: 31 }]); ok(m.achievements.shoudao30);
  CDX.onEvents(m, s, [{ type: 'stageEnd', stage: 50, stageNow: 51 }]); ok(m.achievements.shoudao50);
  eq(C.achievements.length, 19);
});

test('old meta without the reward-hint flag does not replay the first-reward tutorial hint', () => {
  ok(CDX.migrateMeta({ tutorialSeen: true, tutorialStep: 5 }).rewardHintSeen);
});

test('new run unlocks starting ring and marks an offered card as seen', () => {
  const m = CDX.createMeta();
  const s = G.createState({ seedSpawn: 'new-1', seedOffer: 'new-2', bonusReward: true });
  const out = CDX.onNewRun(m, s);
  ok(m.seenCrackers.shuai); ok(m.seenCrackers.bee); ok(s.offer);
  ok(m.seenCrackers[s.offer.choices.filter(c => c.kind === 'cracker')[0].id]);
  ok(out.notifications.length > 0);
});

test('cumulative shot achievements are progressive 100/1000/10000/100000', () => {
  const m = CDX.createMeta(); const s = S('shuai', []);
  const tiers = [[100, 'pao100'], [1000, 'baipao'], [10000, 'pao10000'], [100000, 'pao100000']];
  let prev = 0;
  tiers.forEach(function (t) {
    m.totalShots = t[0] - 1;
    const out = CDX.onEvents(m, s, [{ type: 'shot', crackerId: 'shuai' }]);
    eq(m.totalShots, t[0]);
    ok(m.achievements[t[1]]);
    ok(out.achievements.indexOf(t[1]) >= 0);
    prev = t[0];
  });
  eq(prev, 100000);
  eq(C.achievements.length, 19);
});

test('offer events unlock cards; all 30 unlocks 博览群炮 achievement', () => {
  const m = CDX.createMeta();
  const s = S('shuai', [], []);
  const offer = { stage: 3, bonus: false, choices: CR.order.map(id => ({ kind: 'cracker', id: id })).concat(CH.order.map(id => ({ kind: 'charm', id: id }))) };
  const ev = [{ type: 'offer', offer: offer }];
  const out = CDX.onEvents(m, s, ev);
  eq(Object.keys(m.seenCrackers).length, 30); eq(Object.keys(m.seenCharms).length, 25);
  ok(m.achievements.bolan); ok(out.achievements.indexOf('bolan') >= 0);
  ok(out.notifications.length > 0);
});

test('fixed-seed / specific openings mark every beast already on the board as seen', () => {
  const m = CDX.createMeta(); const s = S('shuai', []);
  s.board[5] = 4;
  CDX.onNewRun(m, s);
  ok(m.seenLevels[1]); ok(m.seenLevels[4]);
});

test('adopting a specific opening also fills beast codex and best records', () => {
  const m = CDX.createMeta(); const s = S('shuai', []);
  s.stage = 5; s.score = 61; s.stats.maxShot = 44; s.board[3] = 3;
  s.ring = [{ id: 'lihua', charms: ['xixi'] }, { id: 'bee', charms: [] }];
  CDX.adoptRun(m, s);
  ok(m.seenLevels[3]); ok(m.seenCrackers.lihua); ok(m.seenCharms.xixi);
  eq(m.bestStage, 5); eq(m.bestScore, 61); eq(m.bestShot, 44); eq(m.bestRing[0].id, 'lihua'); eq(m.totalShots, 0);
});

test('meta records the best single-shot score across runs', () => {
  const m = CDX.createMeta();
  const s = S('shuai', []);
  CDX.onEvents(m, s, [{ type: 'gain', amount: 37 }]);
  eq(m.bestShot, 37);
  CDX.onEvents(m, s, [{ type: 'gain', amount: 20 }]);
  eq(m.bestShot, 37);
  CDX.onEvents(m, s, [{ type: 'gain', amount: 88 }]);
  eq(m.bestShot, 88);
});

test('a restart failure updates best records but does not count as an early-fail streak', () => {
  const m = CDX.createMeta(); m.earlyFailStreak = 0;
  const s = S('shuai', []); s.stage = 3; s.score = 35; s.ring = [{ id: 'lihua', charms: [] }, { id: 'bee', charms: [] }];
  CDX.onEvents(m, s, [{ type: 'gameOver', reason: 'restart' }]);
  eq(m.earlyFailStreak, 0); eq(m.bestScore, 35); eq(m.bestStage, 3); eq(m.bestRing[0].id, 'lihua');
});

test('merge, exit and clear achievements fire from events', () => {
  const m = CDX.createMeta(); const s = S('shuai', []);
  let out = CDX.onEvents(m, s, [{ type: 'merge', level: 4 }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }]);
  ok(m.achievements.yanghu); ok(m.achievements.kaimen); ok(m.achievements.yijiansandiao);
  out = CDX.onEvents(m, s, [{ type: 'merge', level: 6 }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }]);
  ok(m.achievements.suimo); ok(m.achievements.mantanghong);
  const empty = S('shuai', []); CDX.onEvents(m, empty, []);
  ok(m.achievements.qingqingbaibai);
});

test('stage 15 unlocks 守到天亮 / 轻装上阵, and 五福临门 with five distinct crackers', () => {
  let m = CDX.createMeta();
  let s = S('shuai', []); s.ring = ['shuai', 'bee'].map(id => ({ id: id, charms: [] }));
  let out = CDX.onEvents(m, s, [{ type: 'stageEnd', stage: 15, stageNow: 16, met: true, year: true, gain: 40, target: 36 }]);
  ok(m.achievements.shoudaotianliang); ok(m.achievements.qingzhuang); ok(!m.eggs.wufu);
  ok(m.letterUnlocks.indexOf(3) >= 0);
  m = CDX.createMeta();
  s = S('shuai', []); s.ring = ['shuai', 'bee', 'dadihong', 'lihua', 'xiannv'].map(id => ({ id: id, charms: [] }));
  out = CDX.onEvents(m, s, [{ type: 'stageEnd', stage: 15, stageNow: 16, met: true, year: true, gain: 40, target: 36 }]);
  ok(m.eggs.wufu); ok(out.eggs.indexOf('wufu') >= 0);
});

test('center+4 exits unlocks 福到; score 88 unlocks 压岁钱', () => {
  const m = CDX.createMeta();
  const s = S('shuai', [], []);
  let out = CDX.onEvents(m, s, [{ type: 'shot', crackerId: 'shuai' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'gain', amount: 4 }]);
  // shot event cell missing in this synthetic case, so use a proper shot cell.
  OK: {
    const m2 = CDX.createMeta(); const s2 = S('shuai', []);
    const out2 = CDX.onEvents(m2, s2, [{ type: 'shot', cell: 12, crackerId: 'shuai' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }, { type: 'exit' }]);
    ok(m2.eggs.fudao); ok(out2.eggs.indexOf('fudao') >= 0);
    s2.score = 88; CDX.onEvents(m2, s2, [{ type: 'shot', cell: 0, crackerId: 'shuai' }]);
    ok(m2.eggs.yasuiqian);
  }
});

test('early failures streak increments and a long run resets it; best records are stored', () => {
  const m = CDX.createMeta();
  let s = S('shuai', []); s.stage = 2; s.score = 13; s.ring = [{ id: 'shuai', charms: [] }, { id: 'bee', charms: [] }];
  CDX.onEvents(m, s, [{ type: 'gameOver', reason: 'target' }]);
  eq(m.earlyFailStreak, 1); eq(m.bestRing.length, 2); eq(m.bestScore, 13);
  s = S('shuai', []); s.stage = 3; s.score = 20; s.ring = [{ id: 'lihua', charms: [] }, { id: 'bee', charms: [] }];
  CDX.onEvents(m, s, [{ type: 'gameOver', reason: 'crowded' }]);
  eq(m.earlyFailStreak, 2); eq(m.bestStage, 3); eq(m.bestRing[0].id, 'lihua');
  s = S('shuai', []); s.stage = 7; s.score = 200; s.ring = [{ id: 'dadihong', charms: [] }, { id: 'bee', charms: [] }];
  CDX.onEvents(m, s, [{ type: 'gameOver', reason: 'target' }]);
  eq(m.earlyFailStreak, 0); eq(m.bestStage, 7); eq(m.bestRing[0].id, 'dadihong');
});

test('每日守岁: same date counts once; three consecutive Beijing dates unlock 守岁灯', () => {
  const m = CDX.createMeta();
  let o = CDX.noteDaily(m, '2027-02-03'); eq(o.eggs.length, 0);
  CDX.noteDaily(m, '2027-02-03'); eq(m.dailyPlayed.length, 1);
  CDX.noteDaily(m, '2027-02-04'); ok(!m.eggs.shousuideng);
  o = CDX.noteDaily(m, '2027-02-05'); ok(m.eggs.shousuideng); ok(o.eggs.indexOf('shousuideng') >= 0);
  // gap breaks the streak
  const m2 = CDX.createMeta(); CDX.noteDaily(m2, '2027-02-03'); CDX.noteDaily(m2, '2027-02-04'); CDX.noteDaily(m2, '2027-02-06'); ok(!m2.eggs.shousuideng);
});

test('title taps unlock 一串鞭 on the eighth click and reset the counter', () => {
  const m = CDX.createMeta();
  for (let i = 0; i < 7; i++) CDX.clickTitle(m);
  ok(!m.eggs.yichuanbian); eq(m.titleClicks, 7);
  const o = CDX.clickTitle(m); ok(m.eggs.yichuanbian); ok(o.eggs.indexOf('yichuanbian') >= 0); eq(m.titleClicks, 0);
});

test('bonus reward uses a derived stream: normal offer sequence is unchanged', () => {
  const a = G.createState({ seedSpawn: 'same', seedOffer: 'same-offer' });
  const b = G.createState({ seedSpawn: 'same', seedOffer: 'same-offer', bonusReward: true });
  ok(b.offer);
  eq(JSON.stringify(G.makeOffer(a, 1, false)), JSON.stringify((() => { G.skipOffer(b); return G.makeOffer(b, 1, false); })()));
});

test('save/load round-trips the run, meta, settings and current screen', () => {
  const storage = mem();
  const s = G.createState({ seedSpawn: 'save-1', seedOffer: 'save-2' });
  s.turn = 3; s.score = 17;
  const m = CDX.createMeta(); m.seenCrackers.shuai = true; m.bestStage = 2; m.tutorialStep = 1;
  const r = SV.saveGame({ run: s, meta: m, settings: { sound: false, lang: 'zh' }, screen: 'game' }, storage);
  ok(r.ok);
  const loaded = SV.loadGame(storage);
  ok(loaded.ok); eq(loaded.screen, 'game'); eq(loaded.run.turn, 3); eq(loaded.run.score, 17);
  eq(JSON.stringify(loaded.run), JSON.stringify(s)); eq(loaded.meta.tutorialStep, 1); eq(loaded.settings.sound, false);
});

test('after load, the same continuation clicks reproduce identical states', () => {
  const storage = mem();
  const s = G.createState({ seedSpawn: 'cont-1', seedOffer: 'cont-2' });
  SV.saveGame({ run: s, meta: CDX.createMeta(), settings: { sound: true }, screen: 'game' }, storage);
  const loaded = SV.loadGame(storage);
  let a = s, b = loaded.run;
  for (let i = 0; i < 12; i++) {
    while (a.offer && b.offer) { G.skipOffer(a); G.skipOffer(b); }
    const cell = G.emptyCells(a.board)[0];
    G.step(a, cell); G.step(b, cell);
    eq(JSON.stringify(a), JSON.stringify(b));
  }
});

test('1.1 local save drops removed charms and upgrades the run version', () => {
  const storage = mem();
  const s = G.createState({ seedSpawn: 'upgrade-1', seedOffer: 'upgrade-2' });
  s.version = '1.0.0'; s.ring[0].charms = ['jieli', 'fuzi'];
  SV.saveGame({ run: s, meta: CDX.createMeta(), settings: { sound: true }, screen: 'game' }, storage);
  const r = SV.loadGame(storage);
  ok(r.ok); eq(r.run.version, C.version); eq(r.run.ring[0].charms, ['fuzi']);
});

test('an unversioned legacy save with a valid run can still be read', () => {
  const storage = mem();
  const s = G.createState({ seedSpawn: 'legacy-1', seedOffer: 'legacy-2' }); s.turn = 2;
  storage.setItem(SV.STORAGE_KEY, JSON.stringify({ run: s, meta: { totalShots: 2 }, settings: { sound: false } }));
  const r = SV.loadGame(storage);
  ok(r.ok); eq(r.version, 1); eq(r.run.turn, 2); eq(r.settings.sound, false); eq(r.screen, 'home');
});

test('save/load refuses corrupt, missing, incompatible and impossible-run data', () => {
  let storage = mem(); let r = SV.loadGame(storage); ok(r.ok); eq(r.empty, true);
  storage.setItem(SV.STORAGE_KEY, '{bad json'); r = SV.loadGame(storage); eq(r.ok, false); eq(r.error, 'corrupt');
  storage.setItem(SV.STORAGE_KEY, JSON.stringify({ v: 99, run: null })); r = SV.loadGame(storage); eq(r.ok, false); eq(r.error, 'incompatible-version');
  storage.setItem(SV.STORAGE_KEY, JSON.stringify({ v: 1, run: { board: [], ring: [] }, meta: null, settings: {} })); r = SV.loadGame(storage); eq(r.ok, false); eq(r.error, 'corrupt-run');
});

test('20 offers on stage 1 never contain a legendary card', () => {
  const s = G.createState({ seedSpawn: 'x', seedOffer: 'rarity' });
  for (let i = 0; i < 20; i++) {
    const o = G.makeOffer(s, 1, false);
    o.choices.forEach(c => { if (c.kind === 'delete') return; const d = c.kind === 'cracker' ? CR.defs[c.id] : CH.defs[c.id]; ok(d.rarity !== 'legend', 'legend on stage 1'); });
  }
});

console.log('\nMeta checks: ' + passed + ' passed, ' + failed.length + ' failed');
if (failed.length) { failed.forEach(f => console.log(' - ' + f.name + '\n   ' + (f.error.stack || f.error))); process.exitCode = 1; }
