/* 种子与存档码。运行：node tests/share.test.js */
const assert = require('assert');
const C = require('../js/config.js');
const R = require('../js/rng.js');
const G = require('../js/core.js');
const CR = require('../js/crackers.js');
const CH = require('../js/charms.js');
const CDX = require('../js/codex.js');
const SH = require('../js/share.js');
let passed = 0; const failed = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed.push({ name, error: e }); console.error('FAIL ' + name + ' :: ' + e.message); } }
function ok(v, m) { assert.ok(v, m || 'expected truthy'); }
function eq(a, b, m) { assert.deepStrictEqual(a, b, m); }

test('seed input keeps old casing/punctuation and derives two streams', () => {
  const p = SH.parseSeed('  test  ');
  ok(p && p.kind === 'seeded');
  eq(p.code, 'test');
  eq(p.seedSpawn, 'yxss-seed-test-spawn');
  eq(p.seedOffer, 'yxss-seed-test-offer');
  const old = SH.parseSeed('m1abc-xy9z');
  eq(old.code, 'm1abc-xy9z');
});

test('seed codes accept Chinese and daily dates', () => {
  eq(SH.parseSeed('小周').seedSpawn, 'yxss-seed-小周-spawn');
  const d = SH.parseSeed('DAILY-20270205');
  eq(d.kind, 'daily'); eq(d.date, '2027-02-05');
  eq(SH.parseSeed('DAILY-20270230'), null);
  eq(SH.parseSeed(''), null);
  eq(SH.parseSeed('A'), null);
});

test('new seed code is six safe characters and replayable', () => {
  const code = SH.newSeedCode();
  ok(/^[A-HJ-NP-Z2-9]{6}$/.test(code), code);
  const p = SH.parseSeed(code);
  ok(p && p.code === code);
  eq(p.seedSpawn, 'yxss-seed-' + code + '-spawn');
});

test('new, daily and legacy runs get readable seed labels', () => {
  const seeded = G.createState({ seedSpawn: 'yxss-seed-ABC123-spawn', seedOffer: 'yxss-seed-ABC123-offer', mode: 'endless' });
  eq(SH.seedDisplay(seeded), { kind: 'seeded', code: 'ABC123', label: '种子' });
  const daily = G.createState({ seedSpawn: 'daily-spawn-2027-02-05', seedOffer: 'daily-offer-2027-02-05', mode: 'daily', date: '2027-02-05' });
  eq(SH.seedDisplay(daily), { kind: 'daily', code: 'DAILY-20270205', label: '每日守岁' });
  const old = G.createState({ seedSpawn: 'yxss-spawn-ue5is4rp', seedOffer: 'yxss-offer-k5t64pgd' });
  const d = SH.seedDisplay(old);
  eq(d.kind, 'legacy');
  eq(d.code, 'L-ue5is4rp-k5t64pgd');
  eq(d.code.length, 19);
  const parsed = SH.parseSeed(d.code);
  eq(parsed.seedSpawn, 'yxss-spawn-ue5is4rp'); eq(parsed.seedOffer, 'yxss-offer-k5t64pgd');
  const odd = SH.seedDisplay(G.createState({ seedSpawn: 'old-spawn', seedOffer: 'old-offer' }));
  ok(SH.parseSeed(odd.code).seedSpawn === 'old-spawn');
});

test('save code round-trips board, ring, seed and summary', () => {
  const st = G.createState({ seedSpawn: 'save-s', seedOffer: 'save-o' });
  st.turn = 3; st.score = 8; st.stageBase = 0;
  const m = CDX.createMeta(); m.bestStage = 5; m.bestScore = 61; m.bestShot = 44; m.totalShots = 28; m.bestRing = [{ id: 'shuai', charms: ['fu'] }];
  const code = SH.encodeSave(st, m);
  ok(/^YXSS-SAVE-[A-Za-z0-9_-]+$/.test(code));
  const d = SH.decodeSave(code);
  ok(d.ok, d.error);
  eq(d.run.turn, 3); eq(d.run.score, 8); eq(d.run.seedSpawn, 'save-s');
  eq(d.run.board, st.board); eq(d.run.ring, st.ring);
  eq(d.summary.bestStage, 5); eq(d.summary.bestScore, 61); eq(d.summary.bestShot, 44);
  eq(d.summary.progress.crackers, '0/30');
});

test('save codes preserve an offer and a result', () => {
  const s1 = G.createState({ seedSpawn: 'bonus-s', seedOffer: 'bonus-o', bonusReward: true });
  const d1 = SH.decodeSave(SH.encodeSave(s1, CDX.createMeta()));
  ok(d1.ok); ok(d1.run.offer && d1.run.offer.bonus);
  const s2 = G.createState({ seedSpawn: 'end-s', seedOffer: 'end-o' });
  s2.result = { reason: 'target', stage: 4, shots: 28, fortune: 61, maxShot: 16, turns: 28, bestStage: 4 };
  const d2 = SH.decodeSave(SH.encodeSave(s2, CDX.createMeta()));
  ok(d2.ok); eq(d2.run.result.stage, 4); eq(d2.run.result.shots, 28);
});

test('corrupt or incompatible save codes are rejected', () => {
  eq(SH.decodeSave('not-a-code').ok, false);
  eq(SH.decodeSave('YXSS-SAVE-zzzz').ok, false);
  const st = G.createState({ seedSpawn: 'x', seedOffer: 'y' });
  const m = CDX.createMeta();
  const code = SH.encodeSave(st, m);
  const payload = JSON.parse(Buffer.from(code.slice('YXSS-SAVE-'.length).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  payload.r.version = '0.0.0';
  const bad = 'YXSS-SAVE-' + Buffer.from(JSON.stringify(payload), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  eq(SH.decodeSave(bad).ok, false);
});

test('cleanRun rejects impossible board, ring and offer contents', () => {
  const base = G.createState({ seedSpawn: 'clean-s', seedOffer: 'clean-o' });
  const badBoard = JSON.parse(JSON.stringify(base)); badBoard.board[0] = 99; eq(SH.cleanRun(badBoard), null);
  const badRing = JSON.parse(JSON.stringify(base)); badRing.ring[0].id = 'nope'; eq(SH.cleanRun(badRing), null);
  const badCharm = JSON.parse(JSON.stringify(base)); badCharm.ring[0].charms = ['fu', 'fu']; eq(SH.cleanRun(badCharm), null);
  const badOffer = JSON.parse(JSON.stringify(base)); badOffer.offer = { choices: [], stage: 1, bonus: false }; eq(SH.cleanRun(badOffer), null);
  ok(SH.cleanRun(JSON.parse(JSON.stringify(base))));
  const longRing = JSON.parse(JSON.stringify(base));
  while (longRing.ring.length < 9) longRing.ring.push({ id: 'shuai', charms: [] });
  ok(SH.cleanRun(longRing), 'rings longer than 6 must be valid now');
});

console.log('\nShare checks: ' + passed + ' passed, ' + failed.length + ' failed');
if (failed.length) {
  for (const f of failed) console.error(f.error && f.error.stack || f.error);
  process.exitCode = 1;
}
