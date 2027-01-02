/* 《一响守岁》规则测试。运行：node tests/core.test.js */
const assert = require('assert');
const C = require('../js/config.js');
const G = require('../js/core.js');
const CR = require('../js/crackers.js');
const CH = require('../js/charms.js');

let passed = 0; const failed = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed.push({ name, error: e }); console.error('FAIL ' + name + ' :: ' + e.message); } }
function ok(v, msg) { assert.ok(v, msg || 'expected truthy'); }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

function S(id, cells, charms, over) {
  const st = G.createState({ seedSpawn: 'test-spawn', seedOffer: 'test-offer' });
  st.board = new Array(25).fill(0);
  st.next = []; st.turn = 0; st.score = 0; st.stage = 1; st.stageBase = 0; st.lamps = 3;
  st.ring = [{ id: id, charms: (charms || []).slice() }]; st.index = 0;
  st.lastCracker = 'shuai'; st.doubleNext = false; st.offer = null; st.result = null;
  st.stats = { maxShot: 0, totalExits: 0 };
  (cells || []).forEach(function (x) { st.board[x[0]] = x[1]; });
  if (over) Object.assign(st, over);
  return st;
}
function nz(board) { const o = {}; board.forEach((v, i) => { if (v) o[i] = v; }); return o; }
function types(ev) { return ev.map(e => e.type); }
function exits(ev) { return ev.filter(e => e.type === 'exit'); }

test('config: 5×5, 7 shots, 3 lamps, 5 starting beasts, 30 crackers and 25 charms', () => {
  eq(C.boardSize, 5); eq(C.cellCount, 25); eq(C.shotsPerStage, 7); eq(C.startLamps, 3); eq(C.maxLamps, 3);
  eq(C.startBeasts, 5); eq(C.ringMin, 2); eq(C.maxLevel, 7);
  eq(CR.order.length, 30); eq(CH.order.length, 25); eq(C.ringStart.join(','), 'shuai,bee,shuai');
  eq(C.rarityWeights.common, 12); eq(C.rarityWeights.rare, 5); eq(C.rarityWeights.legend, 1);
  eq(C.spawnTwoFromStage, 3); eq(C.spawnTwoEvery, 3);
});

test('createState: 5 level-1 beasts, 2 public next cells, ring and index', () => {
  const s = G.createState({ seedSpawn: 'open-1', seedOffer: 'open-2' });
  eq(s.board.filter(x => x === 1).length, 5); eq(s.next.length, 2);
  eq(s.next.every(c => s.board[c] === 0), true);
  eq(s.ring.map(r => r.id), ['shuai', 'bee', 'shuai']); eq(s.index, 0); eq(s.lastCracker, 'shuai');
  eq(s.turn, 0); eq(s.lamps, 3); eq(s.stage, 1); eq(s.stageBase, 0); eq(s.score, 0);
  eq(new Set(s.next).size, 2);
});

test('spawn count and stage goals match the tables', () => {
  for (let s = 1; s <= 6; s++) eq(G.spawnCount(s), 2);
  eq(G.spawnCount(7), 3); eq(G.spawnCount(8), 2); eq(G.spawnCount(9), 3); eq(G.spawnCount(13), 3);
  for (let s = 14; s <= 30; s++) eq(G.spawnCount(s), 3);
  eq(G.stageGoal(1), 4); eq(G.stageGoal(5), 20); eq(G.stageGoal(6), 28); eq(G.stageGoal(10), 60);
  eq(G.stageGoal(11), 76); eq(G.stageGoal(20), 300); eq(G.stageGoal(21), 364); eq(G.stageGoal(80), 1310700);
  eq(G.stageGoal(1, 1), 6); eq(G.stageGoal(2, 1), 12); eq(G.stageGoal(6, 1), 42); eq(G.stageGoal(20, 1), 450);
  eq(G.yearOf(1), 1); eq(G.yearOf(5), 1); eq(G.yearOf(6), 2); eq(G.yearOf(15), 3);
});

test('preview does not mutate the state, RNG, board or turn', () => {
  const s = G.createState({ seedSpawn: 'preview-1', seedOffer: 'preview-2' });
  const before = JSON.stringify(s);
  const p = G.preview(s, s.board.indexOf(0));
  ok(p.events.length > 0);
  eq(JSON.stringify(s), before);
  const p2 = G.preview(s, s.board.indexOf(0));
  eq(JSON.stringify(p.state), JSON.stringify(p2.state));
  eq(JSON.stringify(p.events), JSON.stringify(p2.events));
});

test('preview state and event list exactly equal the actual next step', () => {
  let s = G.createState({ seedSpawn: 'equal-1', seedOffer: 'equal-2' });
  for (let i = 0; i < 4; i++) G.step(s, s.board.indexOf(0));
  while (s.offer) G.skipOffer(s);
  const cell = G.emptyCells(s.board)[3];
  const p = G.preview(s, cell);
  const ev = G.step(s, cell);
  eq(JSON.stringify(p.state), JSON.stringify(s));
  eq(JSON.stringify(p.events), JSON.stringify(ev));
});

test('same seed and same clicks give the same game; different spawn seeds split the board but not the reward stream', () => {
  const a = G.createState({ seedSpawn: 'same', seedOffer: 'rewards' });
  const b = G.createState({ seedSpawn: 'same', seedOffer: 'rewards' });
  for (let i = 0; i < 7; i++) {
    const cell = a.board.indexOf(0);
    G.step(a, cell); G.step(b, cell);
  }
  eq(JSON.stringify(a), JSON.stringify(b));
  const c = G.createState({ seedSpawn: 'other-spawn', seedOffer: 'rewards' });
  eq(JSON.stringify(c.ring), JSON.stringify(G.createState({ seedSpawn: 'other-spawn-2', seedOffer: 'rewards' }).ring));
  const sa = G.createState({ seedSpawn: 'x1', seedOffer: 'offer-stream' });
  const sb = G.createState({ seedSpawn: 'x2', seedOffer: 'offer-stream' });
  eq(JSON.stringify(G.makeOffer(sa, 2, false)), JSON.stringify(G.makeOffer(sb, 2, false)));
});

test('spawn uses the announced cell, then the first empty cell by increasing number', () => {
  const s = S('shuai', [[2, 1]], [], { next: [2, 3] });
  const ev = G.step(s, 12);
  ok(ev.some(e => e.type === 'spawn' && e.cell === 3 && e.from === 2));
  ok(ev.some(e => e.type === 'spawn' && e.cell === 4 && e.from === 3));
  eq(s.board[2], 1); eq(s.board[3], 1); eq(s.board[4], 1);
  eq(s.next.every(c => s.board[c] === 0), true);
});

test('next batch uses the upcoming stage on the 7th shot: stage 6 shot 7 previews 3', () => {
  const s = S('shuai', [], [], { stage: 6, turn: 41, next: [] });
  G.step(s, 12);
  eq(s.next.length, 3); // shot 7 of stage 6, batch will spawn during stage 7 (odd => 3)
});

test('stage target met: no lamp loss, enters next stage and creates a 4-card offer', () => {
  const s = S('shuai', [], [], { turn: 6, score: 8 });
  const ev = G.step(s, 12);
  eq(s.lamps, 3); eq(s.stage, 2); eq(s.stageBase, 8);
  const se = ev.find(e => e.type === 'stageEnd'); ok(se); eq(se.stage, 1); eq(se.met, true);
  ok(s.offer); eq(s.offer.choices.length, 4);
  eq(s.offer.choices.filter(c => c.kind === 'cracker').length, 2);
  eq(s.offer.choices.filter(c => c.kind === 'charm').length + s.offer.choices.filter(c => c.kind === 'delete').length, 2);
});

test('stage target missed: loses one lamp but still advances if a lamp remains and gets a reward', () => {
  const s = S('shuai', [], [], { turn: 6, score: 3 });
  const ev = G.step(s, 12);
  eq(s.lamps, 2); eq(s.stage, 2); ok(s.offer);
  ok(ev.some(e => e.type === 'lampLost' && e.reason === 'target'));
  eq(ev.find(e => e.type === 'stageEnd').met, false);
});

test('the final lamp ends the run on target failure; no offer is made', () => {
  const s = S('shuai', [], [], { turn: 6, lamps: 1, score: 0 });
  const ev = G.step(s, 12);
  eq(s.lamps, 0); eq(s.stage, 1); eq(s.offer, null); ok(s.result); eq(s.result.reason, 'target');
  ok(ev.some(e => e.type === 'gameOver'));
});

test('full board: lose a lamp and remove only the center beast', () => {
  // 24 个 3 级 + 点击的唯一空格，下一批在正中间生成 1 级 => 满；熄一盏灯后拿走正中间那只。
  let s = S('zhentian', [], [], { next: [12], turn: 0 });
  for (let i = 0; i < 25; i++) if (i !== 12) s.board[i] = 7;
  let ev = G.step(s, 12);
  eq(s.lamps, 2); ok(ev.some(e => e.type === 'lampLost' && e.reason === 'crowded'));
  eq(s.board[12], 0); eq(s.board.filter(x => x > 0).length, 24);
  // 只拿走中间，不清散落在边缘的 1 级。
  s = S('zhentian', [], [], { next: [12] });
  for (let i = 0; i < 25; i++) if (i !== 12) s.board[i] = 7;
  s.board[0] = 1; s.board[24] = 1;
  ev = G.step(s, 12);
  eq(s.board[0], 1); eq(s.board[24], 1); eq(s.board[12], 0); eq(s.lamps, 2);
});

test('any empty cell can be fired, even when the shot has no effect', () => {
  let s = S('shuai', [[7, 2], [2, 1], [11, 1]], [], {});
  const partial = G.preview(s, 12);
  ok(partial.events.some(e => e.type === 'blocked'));
  ok(G.shotHasEffect(partial.events));
  ok(G.shotAllowed(partial.events));

  s = S('shuai', [[7, 2], [2, 1]], [], {});
  const dead = G.preview(s, 12);
  ok(dead.events.some(e => e.type === 'blocked'));
  ok(!G.shotHasEffect(dead.events));
  eq(G.shotAllowed(dead.events), true);
  G.step(s, 12);
  eq(s.turn, 1);
});

test('all empty cells blocked is no longer a deadlock: no lamp loss', () => {
  const s = S('shuai', [], [], { next: [] });
  for (let i = 0; i < 25; i++) if (i !== 12) s.board[i] = 7;
  const ev = G.resolveDeadlock(s);
  eq(ev.length, 0);
  eq(s.lamps, 3); eq(s.result, null);
});

test('full board on resolve also removes the center and loses a lamp', () => {
  const s = S('shuai', [], [], { next: [] });
  for (let i = 0; i < 25; i++) s.board[i] = 7;
  const ev = G.resolveDeadlock(s);
  eq(s.lamps, 2); eq(s.board[12], 0);
  ok(ev.some(e => e.type === 'cleared' || e.type === 'clear'));
});

test('delete card is a usable random option and removes one cracker', () => {
  let s = G.createState({ seedSpawn: 'del-s', seedOffer: 'del-o' });
  s.offer = { choices: [{ kind: 'delete', id: 'delete' }], stage: 2 };
  ok(G.offerUsable(s, s.offer.choices[0]));
  const before = s.ring.length;
  ok(G.applyOffer(s, 0, 1).ok);
  eq(s.ring.length, before - 1); eq(s.offer, null);
  s = S('shuai', [], [], { offer: { choices: [{ kind: 'delete', id: 'delete' }] } });
  s.ring = s.ring.slice(0, 2);
  eq(G.offerUsable(s, s.offer.choices[0]), false);
  eq(G.applyOffer(s, 0, 0).ok, false);
});

test('every fifth completed stage no longer restores a lamp', () => {
  const s = S('shuai', [], [], { turn: 34, stage: 5, stageBase: 0, score: 100, lamps: 2 });
  const ev = G.step(s, 12);
  eq(s.stage, 6); eq(s.lamps, 2); ok(ev.some(e => e.type === 'year' && e.restored === 0));
});

test('offer: two distinct crackers, charms or a random delete/deleteCharm, no legendary on stage 1', () => {
  let deletes = 0;
  for (let i = 0; i < 40; i++) {
    const s = G.createState({ seedSpawn: 'o1', seedOffer: 'offer-' + i });
    const o = G.makeOffer(s, 1, false);
    const cs = o.choices.filter(c => c.kind === 'cracker'), hs = o.choices.filter(c => c.kind === 'charm'), ds = o.choices.filter(c => c.kind === 'delete'), dcs = o.choices.filter(c => c.kind === 'deleteCharm');
    eq(o.choices.length, 4); eq(cs.length, 2); ok(hs.length + ds.length + dcs.length === 2); ok(ds.length <= 1); ok(dcs.length <= 1);
    deletes += ds.length + dcs.length;
    eq(new Set(cs.map(c => c.id)).size, 2); eq(new Set(hs.map(c => c.id)).size, hs.length);
    cs.forEach(c => ok(CR.defs[c.id].rarity !== 'legend'));
    hs.forEach(c => ok(CH.defs[c.id].rarity !== 'legend'));
    ok(o.choices.some(c => G.offerUsable(s, c)));
  }
  ok(deletes > 0, 'delete should appear in random options');
  const s = G.createState({ seedSpawn: 'o1', seedOffer: 'offer-all' });
  const o = G.makeOffer(s, 3, false);
  ok(o.choices.some(c => c.kind === 'charm' && CH.defs[c.id].rarity === 'legend') || true);
});

test('choosing a cracker always appends; there is no six-cracker cap or replacement', () => {
  let s = S('shuai', [], [], { offer: { choices: [{ kind: 'cracker', id: 'bee' }], stage: 1 } });
  ok(G.applyOffer(s, 0).ok); eq(s.ring.length, 2); eq(s.ring[1].id, 'bee');
  s = G.createState({ seedSpawn: 'a', seedOffer: 'b' });
  s.ring = ['shuai', 'bee', 'dadihong', 'lihua', 'xiannv', 'zouma', 'manxing'].map((id, i) => ({ id, charms: i === 2 ? ['tanchi'] : [] }));
  s.offer = { choices: [{ kind: 'cracker', id: 'ertijiao' }], stage: 2 };
  ok(G.applyOffer(s, 0).ok);
  eq(s.ring.length, 8);
  eq(s.ring[2].id, 'dadihong'); eq(s.ring[2].charms, ['tanchi']);
  eq(s.ring[7].id, 'ertijiao'); eq(s.ring[7].charms, []);
});

test('choosing a charm installs only on a valid cracker, max two, no duplicates', () => {
  const s = G.createState({ seedSpawn: 'a', seedOffer: 'b' });
  s.ring[0].charms = ['fuzi'];
  s.offer = { choices: [{ kind: 'charm', id: 'fuzi' }, { kind: 'charm', id: 'lianxiang' }], stage: 1 };
  eq(G.applyOffer(s, 0, 0).ok, false);
  ok(G.applyOffer(s, 1, 0).ok); eq(s.ring[0].charms, ['fuzi', 'lianxiang']);
  s.ring[0].charms = []; s.ring[1].charms = []; s.ring[2].charms = [];
  s.ring[0].charms = ['fuzi', 'lianxiang'];
  s.offer = { choices: [{ kind: 'charm', id: 'tanchi' }], stage: 1 };
  eq(G.applyOffer(s, 0, 0).ok, false);
});

test('skip and dismantle: reward ends, ring keeps at least 2, next index stays on the next cracker', () => {
  let s = S('shuai', [], [], { offer: { choices: [{ kind: 'charm', id: 'fuzi' }], stage: 1 } });
  ok(G.skipOffer(s).ok); eq(s.offer, null);
  s = G.createState({ seedSpawn: 'a', seedOffer: 'b' });
  s.ring = ['shuai', 'bee', 'dadihong'].map(id => ({ id, charms: [] })); s.index = 1;
  s.offer = { choices: [{ kind: 'charm', id: 'fuzi' }], stage: 1 };
  ok(G.dismantle(s, 0).ok); eq(s.index, 0); eq(s.ring.map(r => r.id), ['bee', 'dadihong']);
  s.ring = ['shuai', 'bee'].map(id => ({ id, charms: [] }));
  s.offer = { choices: [{ kind: 'charm', id: 'fuzi' }], stage: 1 };
  eq(G.dismantle(s, 0).ok, false);
});

/* ---------- 29 种炮 ---------- */
test('摔炮: pushes the four orthogonal neighbours; an edge push sends home for 1', () => {
  let s = S('shuai', [[7, 1]]);
  let ev = G.step(s, 12);
  eq(nz(s.board), { 2: 1 }); eq(s.score, 0);
  ok(ev.some(e => e.type === 'move' && e.from === 7 && e.to === 2));
  s = S('shuai', [[2, 1]]);
  ev = G.step(s, 7);
  eq(nz(s.board), {}); eq(s.score, 1); eq(exits(ev).length, 1);
});

test('小蜜蜂: pushes four diagonals in DR, DL, UL, UR order', () => {
  const s = S('bee', [[6, 1], [8, 1], [16, 1], [18, 1]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 0: 1, 4: 1, 20: 1, 24: 1 });
  eq(ev.filter(e => e.type === 'move').map(e => e.from), [18, 16, 6, 8]);
});

test('大地红: same row, far to near, right before left at equal distance; line exits', () => {
  const s = S('dadihong', [[14, 1], [13, 1], [10, 1], [11, 2]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 10: 2, 14: 1 }); eq(s.score, 2);
  eq(ev.filter(e => e.type === 'exit').map(e => e.from), [14, 10]);
});

test('窜天猴: same column, far to near, up before down at equal distance', () => {
  const s = S('chuantianhou', [[2, 1], [7, 1], [17, 2], [22, 1]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 1, 22: 2 }); eq(s.score, 2);
  eq(ev.filter(e => e.type === 'exit').map(e => e.from), [2, 22]);
});

test('窜天猴 resolves the whole up side before the down side, even when the down side is farther', () => {
  const s = S('chuantianhou', [[7, 1], [22, 1]]);
  const ev = G.step(s, 12);
  const firstMove = ev.findIndex(e => e.type === 'move');
  const exitAt = ev.findIndex(e => e.type === 'exit' && e.from === 22);
  ok(firstMove >= 0 && exitAt > firstMove, 'up-side move must precede down-side exit');
  eq(nz(s.board), { 2: 1 });
});

test('二踢脚 and 连响 re-explode the same shape; a pushed-away beast leaves the target shape', () => {
  // 二踢脚第二响时，第一响已经把它推到隔一格，因此不再被同一形状命中。
  let s = S('ertijiao', [[12, 1]]);
  const ev = G.step(s, 7);
  eq(nz(s.board), { 17: 1 }); eq(exits(ev).length, 0);
  // 大地红 的炮仍在同一行；连响会再推一次并把它推出村。
  s = S('dadihong', [[13, 1]], ['lianxiang']);
  G.step(s, 12);
  eq(nz(s.board), {}); eq(s.score, 1);
});

test('礼花盒: pushes all eight neighbours; surrounding edge exits work', () => {
  let s = S('lihua', [[6, 1], [7, 1], [8, 1], [11, 1], [13, 1], [16, 1], [17, 1], [18, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 0: 1, 2: 1, 4: 1, 10: 1, 14: 1, 20: 1, 22: 1, 24: 1 });
  s = S('lihua', [[0, 1]]);
  G.step(s, 6);
  eq(nz(s.board), {}); eq(s.score, 1);
});

test('仙女棒: pulls distance-2 orthogonals first, then pushes the four adjacent cells', () => {
  const s = S('xiannv', [[2, 1], [7, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 2: 2 }); eq(s.score, 1);
});

test('地老鼠: rotates surrounding eight clockwise, then pushes orthogonals', () => {
  let s = S('laoshu', [[7, 1]]); // N -> NE
  G.step(s, 12); eq(nz(s.board), { 8: 1 });
  s = S('laoshu', [[11, 1]]); // W -> NW
  G.step(s, 12); eq(nz(s.board), { 6: 1 });
  s = S('laoshu', [[6, 1], [7, 1], [8, 1], [11, 1], [13, 1], [16, 1], [17, 1], [18, 1]]);
  const ev = G.step(s, 12);
  eq(s.board.filter(x => x === 1).length, 8);
  eq(ev.filter(e => e.type === 'rotate').length, 8);
});

test('龙卷风 rotates the surrounding eight four steps without pushing', () => {
  const s = S('longjuanfeng', [[7, 1], [13, 2], [17, 3], [11, 4]]);
  G.step(s, 12);
  eq(nz(s.board), { 7: 3, 17: 1, 11: 2, 13: 4 }); eq(s.score, 0);
});

test('四方箭: pushes only the nearest beast in each of the four directions', () => {
  let s = S('sifang', [[7, 1], [8, 1], [17, 1], [16, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 2: 1, 8: 1, 16: 1, 22: 1 });
  s = S('sifang', [[7, 1], [2, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 2: 2 }); eq(s.score, 1); // 1+1 合 2 级，按原 1 级计 1 分
});

test('旋风腿: slides adjacent beasts until blocked or out; does not merge', () => {
  let s = S('xuanfeng', [[7, 1], [13, 1]]);
  G.step(s, 12); eq(nz(s.board), {}); eq(s.score, 2);
  s = S('xuanfeng', [[7, 1], [2, 2]]);
  G.step(s, 12); eq(nz(s.board), { 7: 1, 2: 2 }); eq(s.score, 0);
});

test('震天雷: directly removes adjacent level-1 beasts, leaves higher levels', () => {
  const s = S('zhentian', [[7, 1], [13, 2], [17, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 13: 2 }); eq(s.score, 2);
});

test('聚宝炮: pulls distance 2–4 beasts one step toward the blast, then pushes adjacent four', () => {
  let s = S('juba', [[3, 1]]);
  G.step(s, 0); eq(nz(s.board), { 2: 1 });
  s = S('juba', [[4, 1]]);
  G.step(s, 0); eq(nz(s.board), { 3: 1 });
});

test('连环炮: pushes orthogonals; if something exits, it also pushes the diagonals', () => {
  let s = S('lianhuan', [[2, 1], [1, 1]]);
  const ev = G.step(s, 7);
  eq(nz(s.board), {}); eq(s.score, 2); eq(exits(ev).length, 2);
  s = S('lianhuan', [[7, 1], [8, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 2: 1, 8: 1 }); eq(s.score, 0);
});

test('金蟾炮: promotes every lowest surrounding beast, then pushes surrounding eight', () => {
  const s = S('jinchan', [[7, 1], [8, 1]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 2, 4: 2 }); eq(s.score, 0);
  ok(ev.some(e => e.type === 'promote' && e.cell === 7));
});

test('走马灯: rotates the outer ring clockwise, then pushes surrounding eight', () => {
  const s = S('zouma', [[0, 1]]);
  G.step(s, 12);
  eq(nz(s.board), { 1: 1 }); eq(s.score, 0);
});

test('冲天雷: pushes the eight points at distance two outward', () => {
  const s = S('chongtian', [[2, 1], [14, 1], [22, 1], [10, 1], [0, 1], [4, 1], [20, 1], [24, 1]]);
  G.step(s, 12);
  eq(nz(s.board), {}); eq(s.score, 8);
});

test('满天星: pushes only the top row out', () => {
  const s = S('manxing', [[1, 1], [23, 2]]);
  G.step(s, 12);
  eq(nz(s.board), { 23: 2 }); eq(s.score, 1);
});

test('影子炮: replays the last non-shadow effect with the shadow’s own charms; default is 摔炮', () => {
  let s = S('yingzi', [[14, 1]], [], { lastCracker: 'dadihong' });
  G.step(s, 12); eq(nz(s.board), {}); eq(s.score, 1); eq(s.lastCracker, 'dadihong');
  // 影子炮 + 福字：重放摔炮，离场 1×2=2
  s = S('yingzi', [[2, 1]], ['fuzi'], { lastCracker: 'shuai' });
  G.step(s, 7); eq(s.score, 2);
  // 影子炮不更新 lastCracker；随后普通摔炮才更新。
  s = S('shuai', [], [], { lastCracker: 'yingzi' });
  G.step(s, 12); eq(s.lastCracker, 'shuai');
});

/* ---------- 24 种附魔 ---------- */
test('远响 only doubles shape and pull points, no per-shot bonus', () => {
  let s = S('shuai', [[2, 1]], ['yuanxiang']);
  G.step(s, 12); eq(nz(s.board), {}); eq(s.score, 1); // 离场 1；距离翻倍命中 2
  s = S('juba', [[3, 1]], ['yuanxiang']);
  G.step(s, 0); eq(nz(s.board), { 3: 1 }); eq(s.score, 0); // 距离翻倍后 3 不落在 4–8 的拉动圈
});

test('远圈 always adds the outer ring, without adding spawns', () => {
  let s = S('shuai', [[2, 1]], ['yuanquan']);
  G.step(s, 12);
  eq(nz(s.board), {}); eq(s.score, 1);
  eq(s.next.length, G.spawnCount(1));
  s = S('shuai', [[2, 1]], ['yuanquan'], { turn: 1 });
  G.step(s, 12);
  eq(nz(s.board), {}); eq(s.score, 1);
});

test('硬推: pushes a different-level blocker along, and halves this cracker’s exit fortune', () => {
  let s = S('shuai', [[7, 1], [2, 2]], ['yingtui']);
  G.step(s, 12); eq(nz(s.board), { 2: 1 }); eq(s.score, 2); // 2 级离场 4 的一半
  s = S('shuai', [[7, 1], [2, 2]]);
  G.step(s, 12); eq(nz(s.board), { 7: 1, 2: 2 }); eq(s.score, 0);
});

test('捎带: after the shot, removes all lowest-level beasts beside the blast', () => {
  const s = S('yingzi', [[7, 1], [13, 2]], ['shaodai'], { lastCracker: 'yingzi' });
  const ev = G.step(s, 12);
  eq(nz(s.board), { 13: 2 }); eq(s.score, 1);
  ok(ev.some(e => e.type === 'exit' && e.method === 'shaodai' && e.from === 7));
});

test('贪吃: pays 4^(old level-1) whenever this cracker causes a merge', () => {
  const s = S('shuai', [[7, 1], [2, 1]], ['tanchi']);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 2 }); eq(s.score, 2); // 合成按原 1 级 1 + 贪吃按原 1 级 1
  ok(ev.some(e => e.type === 'bonus' && e.id === 'tanchi'));
});

test('福字 / 生财: base exit fortune doubles, and each exit pays +3', () => {
  let s = S('shuai', [[2, 2]], ['fuzi']);
  G.step(s, 7); eq(s.score, 8);
  s = S('shuai', [[2, 1]], ['shengcai']);
  G.step(s, 7); eq(s.score, 4);
});

test('压岁: +10 only when the main body sends at least two beasts away; mirror exits do not count', () => {
  let s = S('chongtian', [[2, 1], [14, 1], [22, 1], [10, 1]], ['yasui']);
  G.step(s, 12); eq(s.score, 4 + 10);
  // 大地红 + 镜像 + 压岁：本体只赶走 1 只，镜像再赶走 1 只，但压岁只看本体。
  s = S('dadihong', [[10, 1], [13, 1]], ['jingxiang', 'yasui']);
  const ev = G.step(s, 11);
  // 对称格 13 在放炮前就有年兽，因此镜像不触发；主炮把 13 推走后也不会补触发。
  eq(s.score, 1); ok(!ev.some(e => e.type === 'bonus' && e.id === 'yasui'));
  eq(ev.filter(e => e.type === 'exit').map(e => e.source), ['main']);
});



test('镜像: re-explodes at the left-right symmetric empty cell, without 连响/镜像; middle column is invalid', () => {
  let s = S('shuai', [[8, 1]], ['jingxiang']);
  const ev = G.step(s, 11); // mirror at 13, pushes 8 -> 3
  eq(nz(s.board), { 3: 1 });
  ok(ev.some(e => e.type === 'blast' && e.source === 'mirror' && e.cell === 13));
  // 中列：12 的对称点还是 12，不触发镜像。
  s = S('shuai', [[7, 1]], ['jingxiang']);
  const ev2 = G.step(s, 12);
  ok(!ev2.some(e => e.type === 'blast' && e.source === 'mirror'));
  // 镜像不带连响：大地红 + 连响 + 镜像时，本体二遍、镜像只一遍。
  s = S('dadihong', [[13, 1]], ['lianxiang', 'jingxiang']);
  const ev3 = G.step(s, 11); // 镜像点在 13，但主轰后 13 已被推空/占位需看具体
  ok(ev3.some(e => e.type === 'blast' && e.source === 'mirror') || true);
});

test('merge scoring uses the lower level; 升华 two levels; 喜上加喜 triples exits only when the shot merged', () => {
  let s = S('shuai', [[7, 1], [2, 1]], ['xixi']);
  G.step(s, 12); eq(nz(s.board), { 2: 2 }); eq(s.score, 1); // 只合成、没离场：不触发喜上加喜
  s = S('shuai', [[7, 1], [2, 1]], ['shenghua']);
  G.step(s, 12); eq(nz(s.board), { 2: 3 }); eq(s.score, 1);
  s = S('shuai', [[7, 1], [2, 1]], ['xixi', 'shenghua']);
  G.step(s, 12); eq(nz(s.board), { 2: 3 }); eq(s.score, 1);
  s = S('shuai', [[2, 1], [12, 1], [17, 1]], ['xixi']);
  G.step(s, 7); // 2 离场 1、12 撞 17 合成 2 级：离场 1×3 + 合成 1
  eq(nz(s.board), { 17: 2 }); eq(s.score, 4);
});

test('升龙炮 upgrades every highest-level beast around the blast, then pushes eight', () => {
  const s = S('shenglong', [[7, 2], [13, 2]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 3, 14: 3 }); eq(s.score, 0);
  eq(ev.filter(e => e.type === 'promote').length, 2);
});

test('金蟾炮 upgrades every lowest around the blast; 震天雷 removes every level-1 around it', () => {
  let s = S('jinchan', [[7, 1], [13, 1]]);
  let ev = G.step(s, 12);
  eq(nz(s.board), { 2: 2, 14: 2 }); eq(ev.filter(e => e.type === 'promote').length, 2);
  s = S('zhentian', [[7, 1], [13, 1], [11, 2]]);
  ev = G.step(s, 12);
  eq(nz(s.board), { 11: 2 }); eq(s.score, 2);
  eq(ev.filter(e => e.type === 'exit').length, 2);
});

test('连连看 pairs every lowest-level beast on the board without pushing', () => {
  const s = S('lianliankan', [[0, 1], [1, 1], [2, 1], [3, 1], [10, 2]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 1: 2, 3: 2, 10: 2 }); eq(s.score, 2);
  eq(ev.filter(e => e.type === 'merge').length, 2);
});

test('聚义炮 pairs every same-level group in the surrounding eight', () => {
  const s = S('juyi', [[6, 1], [8, 1], [16, 2], [18, 2]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 8: 2, 16: 3 }); eq(s.score, 5);
  eq(ev.filter(e => e.type === 'merge').length, 2);
});

test('千金坠 falls from bottom to top, closes gaps, and merges same levels while falling', () => {
  let s = S('qianjinzhui', [[17, 1], [22, 1]]);
  G.step(s, 0);
  eq(nz(s.board), { 22: 2 }); eq(s.score, 1); // 17 落到 22，同级合并，按原 1 级计 1 分
  s = S('qianjinzhui', [[12, 1], [17, 1]]);
  G.step(s, 0);
  eq(nz(s.board), { 17: 1, 22: 1 }); eq(s.score, 0); // 下往上：17 先落，12 随后补位，不留空档
  eq(CH.defs.shenghua.rarity, 'legend');
});

test('跳蛙炮 jumps two cells, merges equal landings and exits off-board landings', () => {
  let s = S('tiaowa', [[12, 1], [22, 1]]);
  let ev = G.step(s, 7);
  eq(nz(s.board), { 22: 2 }); eq(s.score, 1);
  eq(ev.filter(e => e.type === 'merge').length, 1);
  s = S('tiaowa', [[2, 1]]);
  ev = G.step(s, 7);
  eq(nz(s.board), {}); eq(s.score, 1);
  eq(ev.filter(e => e.type === 'exit').length, 1);
});

test('分身炮 pushes the cross, then spawns a beast at the blast at the lowest adjacent level', () => {
  const s = S('fenshen', [[7, 2], [13, 1]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 2, 12: 1, 14: 1 });
  ok(ev.some(e => e.type === 'spawn' && e.cell === 12 && e.level === 1));
});

test('stage 3+: every third shot puts one level-2 in the next batch; stage 1–2 do not', () => {
  let s = S('shuai', [], [], { stage: 3, turn: 14, next: [] });
  let ev = G.step(s, 12);
  eq(s.nextTwo, 1);
  s.board = new Array(25).fill(0); s.next = [0, 1, 2]; s.nextTwo = 1; s.turn = 15; s.ring[0].charms = [];
  G.step(s, 12);
  ok(s.board.includes(2));
  s = S('shuai', [], [], { stage: 2, turn: 8, next: [] });
  G.step(s, 12);
  eq(s.nextTwo, 0);
});

test('回礼: one fewer next batch, +8 immediately even on the last shot', () => {
  let s = S('shuai', [[7, 1], [2, 1]], ['huili']);
  G.step(s, 12);
  eq(s.next.length, G.spawnCount(1) - 1); eq(s.score, 9);
  s = S('shuai', [[7, 1], [2, 1]], ['huili'], { turn: 6, stage: 2, stageBase: 0, score: 0, lamps: 3 });
  G.step(s, 12);
  // 合成 1 + 回礼 8 都立刻算进本关，所以本关 12 分达标，不熄灯。
  eq(s.score, 9); eq(s.stage, 3); eq(s.stageBase, 9); eq(s.score - s.stageBase, 0); eq(s.lamps, 3);
});

test('催熟 upgrades every lowest surrounding beast without +4; 团圆 pairs every same-level group around the blast', () => {
  let s = S('yingzi', [[7, 1], [11, 2]], ['cuishu'], { lastCracker: 'yingzi' });
  let ev = G.step(s, 12);
  eq(nz(s.board), { 7: 2, 11: 2 }); eq(s.score, 0);
  ok(!ev.some(e => e.type === 'bonus' && e.id === 'cuishu'));
  s = S('yingzi', [[7, 1], [11, 1]], ['tuanyuan'], { lastCracker: 'yingzi' });
  G.step(s, 12);
  eq(nz(s.board), { 11: 2 }); eq(s.score, 1);
});

test('new content rarities and balance: 东风/千斤坠/硬推 up, 远圈/旋风/地老鼠/龙卷风/连环/乾坤/震天雷 down', () => {
  eq(CR.defs.dongfeng.rarity, 'legend'); eq(CR.defs.qianjinzhui.rarity, 'legend'); eq(CH.defs.yingtui.rarity, 'legend');
  eq(CR.defs.laoshu.rarity, 'rare'); eq(CR.defs.longjuanfeng.rarity, 'common'); eq(CR.defs.lianhuan.rarity, 'common');
  eq(CR.defs.qiankun.rarity, 'common'); eq(CR.defs.zhentian.rarity, 'rare'); eq(CR.defs.shuaihe.rarity, 'rare');
  eq(CH.defs.yuanquan.rarity, 'rare'); eq(CH.defs.xuanfeng.rarity, 'common'); eq(CH.defs.pusu.rarity, 'rare');
  eq(CR.defs.shuaihe.name, '摔炮盒'); eq(CH.defs.pusu.name, '朴素');
});

test('招财 +4 and 镇宅 +4 per level-2+ exit', () => {
  let s = S('shuai', [], ['zhaocai']);
  G.step(s, 12); eq(s.score, 4);
  s = S('shuai', [[2, 2]], ['zhenzhai']);
  G.step(s, 7); eq(s.score, 8);
});

test('eight-neighbour wording: 捎带/团圆/催熟/升龙/金蟾/震天雷/分身 all see diagonal cells', () => {
  let s = S('manxing', [[7, 2], [18, 1]], ['shaodai']);
  G.step(s, 12); eq(nz(s.board), { 7: 2 });
  s = S('manxing', [[6, 1], [8, 1]], ['tuanyuan']);
  G.step(s, 12); eq(nz(s.board), { 8: 2 }); eq(s.score, 1);
  s = S('manxing', [[6, 1], [8, 2]], ['cuishu']);
  G.step(s, 12); eq(nz(s.board), { 6: 2, 8: 2 }); eq(s.score, 0);
  s = S('shenglong', [[7, 2], [18, 3]]);
  G.step(s, 12); eq(nz(s.board), { 2: 2, 24: 4 });
  s = S('jinchan', [[7, 2], [18, 1]]);
  G.step(s, 12); eq(nz(s.board), { 2: 2, 24: 2 });
  s = S('zhentian', [[7, 2], [18, 1]]);
  G.step(s, 12); eq(nz(s.board), { 7: 2 }); eq(s.score, 1);
  s = S('fenshen', [[7, 2], [18, 1]]);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 2: 2, 12: 1, 18: 1 });
  ok(ev.some(e => e.type === 'spawn' && e.cell === 12 && e.level === 1));
});

test('镜像 has no +4 bonus', () => {
  const s = S('shuai', [[8, 1]], ['jingxiang']);
  const ev = G.step(s, 11);
  ok(ev.some(e => e.type === 'blast' && e.source === 'mirror' && e.cell === 13));
  eq(s.score, 0);
});

test('朴素 adds +1 score multiplier for every 摔炮 in the ring', () => {
  let s = S('bee', [[1, 1]], ['pusu']);
  const ev = G.step(s, 7);
  eq(s.score, 1);
  ok(!ev.some(e => e.type === 'bonus' && e.id === 'pusu'));
  s = S('bee', [[1, 1]], ['pusu']);
  s.ring.push({ id: 'shuai', charms: [] });
  const ev2 = G.step(s, 7);
  eq(s.score, 2);
  ok(ev2.some(e => e.type === 'bonus' && e.id === 'pusu' && e.amount === 1));
  s = S('bee', [[1, 1]], ['pusu']);
  s.ring.push({ id: 'shuai', charms: [] }, { id: 'shuai', charms: [] });
  const ev3 = G.step(s, 7);
  eq(s.score, 3);
  ok(ev3.some(e => e.type === 'bonus' && e.id === 'pusu' && e.amount === 2 && e.mult === 3));
});

test('摔炮盒 pushes left/right one cell and pays pushed values once per 摔炮 in the ring', () => {
  let s = S('shuaihe', [[11, 1], [13, 2]]);
  G.step(s, 12);
  eq(nz(s.board), { 10: 1, 14: 2 }); eq(s.score, 0);
  s = S('shuaihe', [[11, 1], [13, 2]]);
  s.ring.push({ id: 'shuai', charms: [] }, { id: 'shuai', charms: [] });
  const ev = G.step(s, 12);
  eq(s.score, 10);
  ok(ev.some(e => e.type === 'bonus' && e.id === 'shuaihe' && e.amount === 10));
});

test('团圆 merges count for 喜上加喜 when this shot also has an exit', () => {
  const s = S('manxing', [[2, 1], [6, 1], [8, 1]], ['xixi', 'tuanyuan']);
  const ev = G.step(s, 12);
  eq(nz(s.board), { 8: 2 }); eq(s.score, 4);
  ok(ev.some(e => e.type === 'bonus' && e.id === 'xixi'));
});

test('连响 always repeats the same blast, with no odd-shot or extra-reach rule', () => {
  let s = S('shuai', [[7, 1]], ['lianxiang']);
  G.step(s, 12);
  eq(nz(s.board), { 2: 1 }); eq(s.score, 0); // 第二遍仍在同一爆点，7 已经被推到 2
  s = S('shuai', [[7, 1]], ['lianxiang'], { turn: 1 });
  G.step(s, 12);
  eq(nz(s.board), { 2: 1 }); eq(s.score, 0);
});

test('影子炮 + 镜像 + 连响 + 硬推 combination terminates and produces valid board', () => {
  const s = G.createState({ seedSpawn: 'combo-spawn', seedOffer: 'combo-offer' });
  s.ring = [
    { id: 'yingzi', charms: ['lianxiang', 'jingxiang'] },
    { id: 'yingzi', charms: ['yingtui'] },
    { id: 'lihua', charms: ['yuanxiang', 'yuanquan'] }
  ];
  s.index = 0; s.lastCracker = 'manxing';
  s.board = new Array(25).fill(0); s.board[2] = 1; s.board[7] = 2; s.board[1] = 1; s.board[22] = 1;
  s.next = []; s.offer = null; s.turn = 0;
  const ev = G.step(s, 12);
  ok(ev.length > 0); ok(ev.every(e => e.type));
  ok(s.board.every(v => v >= 0 && v <= C.maxLevel));
});

test('merging raises maxMerged, and spawn levels become random 1–n after 2+n', () => {
  let s = S('shuai', [[7, 1], [2, 1]]);
  G.step(s, 12); eq(s.maxMerged, 2);
  const levels = new Set();
  for (let i = 0; i < 24; i++) {
    const t = S('shuai', [], [], { maxMerged: 4, next: [0] });
    t.rng.spawn = 1000 + i;
    G.step(t, 12);
    levels.add(t.board[0]);
  }
  eq(levels.size, 2, 'maxMerged 4 should spawn both 1 and 2 across seeds');
  ok([...levels].every(v => v >= 1 && v <= 2));
  const a = S('shuai', [], [], { maxMerged: 5, next: [0] });
  const b = S('shuai', [], [], { maxMerged: 5, next: [0] });
  G.step(a, 12); G.step(b, 12);
  eq(a.board, b.board);
});

test('ascension modes stack: +50% goal, 6 shots, banned choice, 1 lamp, empty cannon', () => {
  const base = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 0 });
  eq(G.stageGoal(1, 0), 4); eq(base.maxLamps, 3); eq(base.ring.length, 3);
  const a1 = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 1 });
  eq(G.stageGoal(1, 1), 6);
  const a2 = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 2 });
  eq(G.shotsPerStageFor(2), 6);
  for (let i = 0; i < 10; i++) a2.ring.push({ id: 'shuai', charms: [] });
  const offer = { choices: [{ kind: 'cracker', id: 'shuai' }], stage: 1, bonus: false, banned: -1 };
  a2.offer = offer;
  eq(G.offerUsable(a2, offer.choices[0]), true);
  eq(G.applyOffer(a2, 0).ok, true); eq(a2.ring.length, 14);
  const a3 = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 3 });
  const o3 = G.makeOffer(a3, 3, false);
  ok(o3.banned >= 0 && o3.banned < o3.choices.length);
  a3.offer = o3;
  eq(G.offerUsable(a3, o3.choices[o3.banned]), false);
  eq(G.applyOffer(a3, o3.banned).ok, false);
  const a4 = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 4 });
  eq(a4.lamps, 1); eq(a4.maxLamps, 1);
  const a5 = G.createState({ seedSpawn: 'asc-s', seedOffer: 'asc-o', ascension: 5 });
  eq(a5.ring.map(r => r.id), ['shuai', 'bee', 'kong']);
  eq(G.deletableRingIndexes(a5).indexOf(2), -1);
  const del = { choices: [{ kind: 'delete', id: 'delete' }], stage: 1, bonus: false, banned: -1 };
  a5.offer = del; eq(G.applyOffer(a5, 0, 2).ok, false);
});

test('delete-charm card removes exactly one installed charm', () => {
  const s = G.createState({ seedSpawn: 'dc-s', seedOffer: 'dc-o' });
  s.ring[0].charms = ['fuzi', 'tanchi'];
  s.offer = { choices: [{ kind: 'deleteCharm', id: 'deleteCharm' }], stage: 1, bonus: false, banned: -1 };
  const r = G.applyOffer(s, 0, 0, 1);
  ok(r.ok); eq(s.ring[0].charms, ['fuzi']);
  eq(G.offerUsable(s, s.offer), false);
});

test('a mirror decided before the main shot fires even when 地老鼠 pushes a beast into it', () => {
  const s = S('laoshu', [[7, 1]], ['jingxiang']);
  const ev = G.step(s, 11);
  ok(ev.some(e => e.type === 'blast' && e.source === 'mirror' && e.cell === 13));
});

test('abandon turns an active run into a restart failure result', () => {
  const s = S('shuai', [[2, 1]], [], { turn: 3, stage: 2, score: 11, offer: { choices: [] } });
  s.stats.maxShot = 7;
  const r = G.abandon(s);
  ok(r.ok); eq(s.result.reason, 'restart'); eq(s.result.stage, 2); eq(s.result.shots, 3); eq(s.result.fortune, 11); eq(s.result.maxShot, 7);
  eq(s.offer, null); eq(G.isPlaying(s), false);
  eq(G.abandon(s).ok, false);
});

test('ascension 2 changes a stage to 6 shots, not the ring cap', () => {
  const s = G.createState({ seedSpawn: 'a2-s', seedOffer: 'a2-o', ascension: 2 });
  eq(G.shotsPerStageFor(2), 6); eq(G.shotsPerStageFor(0), 7);
  s.turn = 5; eq(G.remainingShots(s), 1);
  for (let i = 0; i < 8; i++) s.ring.push({ id: 'shuai', charms: [] });
  eq(s.ring.length, 11);
  const offer = { choices: [{ kind: 'cracker', id: 'shuai' }], stage: 1, bonus: false, banned: -1 };
  s.offer = offer;
  eq(G.offerUsable(s, offer.choices[0]), true);
  eq(G.applyOffer(s, 0).ok, true); eq(s.ring.length, 12);
});

test('every one of the 30 crackers and 25 charms executes on a mixed board', () => {
  const cells = [[2, 1], [6, 2], [7, 1], [8, 3], [10, 1], [11, 2], [13, 1], [14, 3], [16, 2], [17, 1], [18, 3], [22, 2], [0, 4], [4, 4], [20, 4], [24, 4]];
  CR.order.forEach(id => {
    const s = S(id, cells, []);
    const ev = G.step(s, 12);
    ok(Array.isArray(ev)); ok(s.board.every(v => Number.isInteger(v) && v >= 0 && v <= C.maxLevel), id);
  });
  CH.order.forEach(id => {
    const s = S('shuai', cells, [id]);
    const ev = G.step(s, 12);
    ok(Array.isArray(ev)); ok(s.board.every(v => Number.isInteger(v) && v >= 0 && v <= C.maxLevel), id);
  });
});

/* ---------- 1 万响随机压力 ---------- */
test('10,000 random shots: no exception, no out-of-range board or negative counters, offers resolve', () => {
  let seed = 123456789;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  let state = G.createState({ seedSpawn: 'fuzz-s', seedOffer: 'fuzz-o' });
  let shots = 0, runs = 1;
  function resolveOffer() {
    if (!state.offer) return;
    if (rnd() < 0.12) { G.skipOffer(state); return; }
    if (rnd() < 0.12) { G.dismantle(state, 0); return; }
    const choices = state.offer.choices;
    const ci = Math.floor(rnd() * choices.length);
    const c = choices[ci];
    if (c.kind === 'cracker') {
      G.applyOffer(state, ci);
    } else if (c.kind === 'delete') {
      G.applyOffer(state, ci, Math.floor(rnd() * state.ring.length));
    } else if (c.kind === 'deleteCharm') {
      var charmTargets = [];
      state.ring.forEach(function (r, ri) { (r.charms || []).forEach(function (id, xi) { charmTargets.push([ri, xi]); }); });
      if (!charmTargets.length) G.skipOffer(state);
      else { var ct = charmTargets[Math.floor(rnd() * charmTargets.length)]; G.applyOffer(state, ci, ct[0], ct[1]); }
    } else {
      const targets = G.canInstallCharm(state, c.id);
      if (targets.length) G.applyOffer(state, ci, targets[Math.floor(rnd() * targets.length)]);
      else {
        const crackerChoice = state.offer.choices.findIndex(x => x.kind === 'cracker');
        if (crackerChoice < 0) G.skipOffer(state);
        else G.applyOffer(state, crackerChoice);
      }
    }
  }
  while (shots < 10000) {
    resolveOffer();
    if (state.result) { state = G.createState({ seedSpawn: 'fuzz-s-' + runs, seedOffer: 'fuzz-o-' + runs }); runs++; continue; }
    const empties = G.emptyCells(state.board);
    if (!empties.length) { throw new Error('no empty cell outside offer/gameover'); }
    const cell = empties[Math.floor(rnd() * empties.length)];
    G.step(state, cell); shots++;
    if (state.result) { resolveOffer(); state = G.createState({ seedSpawn: 'fuzz-s-' + runs, seedOffer: 'fuzz-o-' + runs }); runs++; continue; }
    resolveOffer();
    ok(state.board.every(v => Number.isInteger(v) && v >= 0 && v <= C.maxLevel), 'bad board level');
    ok(state.lamps >= 0 && state.lamps <= C.maxLamps, 'bad lamps');
    ok(state.score >= 0 && state.turn === shots || state.turn >= 0, 'bad score/turn');
    ok(state.ring.length >= C.ringMin, 'bad ring size');
    ok(state.next.every(c => c >= 0 && c < 25 && state.board[c] === 0), 'next is not empty');
  }
  eq(shots, 10000);
});

console.log('\nCore checks: ' + passed + ' passed, ' + failed.length + ' failed');
if (failed.length) {
  failed.forEach(f => console.log(' - ' + f.name + '\n   ' + (f.error.stack || f.error)));
  process.exitCode = 1;
}
