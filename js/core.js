/* 《一响守岁》规则核心。step(state, cell) 直接修改传入状态并返回结算事件；
   preview(state, cell) 先复制状态再 step，不触碰原状态与两条随机序列。 */
(function (root) {
  'use strict';
  if (!root.YG) root.YG = {};
  if (!root.YG.config && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.config = require('./config.js');
  if (!root.YG.rng && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.rng = require('./rng.js');
  if (!root.YG.crackers && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.crackers = require('./crackers.js');
  if (!root.YG.charms && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.charms = require('./charms.js');
  var C = root.YG.config, R = root.YG.rng, CR = root.YG.crackers, CH = root.YG.charms;
  var B = C.boardSize, N = C.cellCount, ORTH = CR.ORTH, DIAG = CR.DIAG, SURROUND = CR.SURROUND;
  // 固定八格，顺时针：北、东北、东、东南、南、西南、西、西北。
  var ROT8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  // 5×5 外圈顺时针：上边→右边→下边→左边。
  var OUTER = [0, 1, 2, 3, 4, 9, 14, 19, 24, 23, 22, 21, 20, 15, 10, 5];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function inBoard(x, y) { return x >= 0 && x < B && y >= 0 && y < B; }
  function xOf(c) { return c % B; }
  function yOf(c) { return Math.floor(c / B); }
  function cellOf(x, y) { return y * B + x; }
  function nbh(cell, dx, dy) { var x = xOf(cell) + dx, y = yOf(cell) + dy; return inBoard(x, y) ? cellOf(x, y) : -1; }
  function sign(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
  function levelFortune(level) { return Math.pow(C.fortuneBase, level - 1); }
  function stageGoal(stage) { return Math.min(C.goalCap, C.goalBase + C.goalPerStage * stage); }
  function spawnCount(stage) {
    var s = C.stageSpawn;
    if (stage <= s.earlyUntil) return s.early;
    if (stage <= s.midUntil) return stage % 2 === 1 ? s.midOdd : s.midEven;
    return s.late;
  }
  function yearOf(stage) { return Math.floor((stage - 1) / C.yearsEvery) + 1; }
  function emptyCells(board) { var a = []; for (var i = 0; i < N; i++) if (!board[i]) a.push(i); return a; }
  function chooseEmpty(state, count) {
    var e = emptyCells(state.board);
    if (!e.length || count <= 0) return [];
    return R.shuffle(state.rng, 'spawn', e).slice(0, Math.min(count, e.length));
  }
  function has(charmList, id) { return CH.has(charmList, id); }

  function pickDistinctOffers(state, pool, count, defs) {
    var remaining = pool.slice(), out = [];
    for (var i = 0; i < count && remaining.length; i++) {
      var items = remaining.map(function (id) { return { id: id, weight: C.rarityWeights[defs[id].rarity] }; });
      var pick = R.weightedPick(state.rng, 'offer', items);
      out.push(pick.id);
      remaining.splice(remaining.indexOf(pick.id), 1);
    }
    return out;
  }
  function makeOffer(state, completedStage, bonus) {
    var noLegend = completedStage <= C.offer.noLegendOnStage;
    function allowed(ids, defs) {
      return ids.filter(function (id) { return !(noLegend && defs[id].rarity === 'legend'); });
    }
    var crackers = pickDistinctOffers(state, allowed(CR.order, CR.defs), C.offer.crackers, CR.defs);
    var charms = pickDistinctOffers(state, allowed(CH.order, CH.defs), C.offer.charms, CH.defs);
    var choices = crackers.map(function (id) { return { kind: 'cracker', id: id }; })
      .concat(charms.map(function (id) { return { kind: 'charm', id: id }; }));
    if (state.ring.length > C.ringMin && R.next(state.rng, 'offer') < C.offer.deleteChance) {
      // 约一半奖励会把最后一张附魔换成「拆一门炮」，它也是随机选项之一。
      choices[choices.length - 1] = { kind: 'delete', id: 'delete' };
    }
    return { choices: choices, stage: completedStage, bonus: !!bonus };
  }

  function createState(opts) {
    opts = opts || {};
    var seedSpawn = opts.seedSpawn != null ? String(opts.seedSpawn) : 'seed-spawn';
    var seedOffer = opts.seedOffer != null ? String(opts.seedOffer) : 'seed-offer';
    var state = {
      version: C.version,
      seedSpawn: seedSpawn, seedOffer: seedOffer,
      rng: R.initial(seedSpawn, seedOffer),
      mode: opts.mode || 'endless', date: opts.date || null,
      board: new Array(N).fill(0), next: [],
      turn: 0, score: 0, stage: 1, stageBase: 0, lamps: C.startLamps,
      ring: C.ringStart.map(function (id) { return { id: id, charms: [] }; }),
      index: 0, lastCracker: C.ringStart[0], doubleNext: false, allowBlocked: false,
      offer: null, result: null,
      stats: { maxShot: 0, totalExits: 0 }
    };
    var all = []; for (var i = 0; i < N; i++) all.push(i);
    R.shuffle(state.rng, 'spawn', all).slice(0, C.startBeasts).forEach(function (c) { state.board[c] = 1; });
    state.next = chooseEmpty(state, C.firstNextCount);
    if (opts.bonusReward) {
      // 追赶奖励用一条独立派生序列，不推进正常的 offer 序列：
      // 这样每日模式里所有人的正常奖励顺序仍然一致。
      var savedOfferRng = state.rng.offer;
      state.rng.offer = R.hashString(seedOffer + '|bonus-reward');
      state.offer = makeOffer(state, 1, true);
      state.rng.offer = savedOfferRng;
    }
    return state;
  }

  /* ---------- 状态查询 ---------- */
  function isPlaying(state) { return !state.result && !state.offer; }
  function shotsThisStage(state) { return state.turn % C.shotsPerStage; }
  function remainingShots(state) { return C.shotsPerStage - shotsThisStage(state); }
  function stageGain(state) { return state.score - state.stageBase; }
  function currentRing(state) { return state.ring[state.index] || state.ring[0]; }
  function canInstallCharm(state, id) {
    var out = [];
    for (var i = 0; i < state.ring.length; i++) if (CH.canInstall(state.ring[i], id)) out.push(i);
    return out;
  }
  function offerUsable(state, choice) {
    if (!choice) return false;
    if (choice.kind === 'cracker') return true;
    if (choice.kind === 'delete') return state.ring.length > C.ringMin;
    return canInstallCharm(state, choice.id).length > 0;
  }

  /* ---------- 移动/得分/事件的底层操作 ---------- */
  function mark(ctx) { ctx.seq += 1; return ctx.seq; }
  function addScore(ctx, n) { ctx.state.score += n; ctx.fortuneGain += n; }
  function exitFortune(ctx, level) {
    var amount = levelFortune(level);
    if (has(ctx.charms, 'fuzi')) amount *= 2;
    if (ctx.doubleFlag) amount *= 2;
    if (has(ctx.charms, 'yingtui')) amount = Math.floor(amount / 2);
    return amount;
  }
  function recordExit(ctx, o) {
    var amount = exitFortune(ctx, o.level);
    addScore(ctx, amount);
    ctx.totalExits++;
    if (ctx.effectActive) ctx.effectExits++;
    if (ctx.source === 'main') ctx.mainExits++;
    else if (ctx.source === 'mirror') ctx.mirrorExits++;
    else if (ctx.source === 'sweep') ctx.sweepExits++;
    ctx.events.push({
      type: 'exit', from: o.from, cell: o.from, level: o.level, amount: amount,
      path: o.path || [o.from], method: o.method, source: ctx.source, seq: mark(ctx),
      dx: o.dx != null ? o.dx : null, dy: o.dy != null ? o.dy : null
    });
  }
  function recordMove(ctx, o) {
    ctx.events.push({ type: 'move', from: o.from, to: o.to, level: o.level, path: o.path || [o.from, o.to], method: o.method, source: ctx.source, seq: mark(ctx) });
  }
  function recordMerge(ctx, o) {
    var newLevel = Math.min(C.maxLevel, o.level);
    ctx.events.push({ type: 'merge', from: o.from, cell: o.cell, fromLevel: o.fromLevel, level: newLevel, path: o.path || [o.from, o.cell], method: o.method, source: ctx.source, seq: mark(ctx) });
    ctx.mergeCount++;
    if (has(ctx.charms, 'tanchi') && ctx.effectActive) {
      var bonus = levelFortune(o.fromLevel);
      addScore(ctx, bonus);
      ctx.events.push({ type: 'bonus', id: 'tanchi', amount: bonus, cell: o.cell, source: ctx.source });
    }
  }
  function recordBlocked(ctx, o) {
    ctx.events.push({ type: 'blocked', cell: o.cell, level: o.level, method: o.method, reason: o.reason || 'blocked', source: ctx.source, seq: mark(ctx) });
  }

  // 推：最多 steps 格；同级合到目标，不同级在硬推时把前面一起推。
  function pushBeast(ctx, cell, dx, dy, opts, depth) {
    opts = opts || {}; depth = depth || 0;
    var board = ctx.board, L = board[cell];
    if (!L) return 'none';
    var maxSteps = opts.steps || 1, hard = !!opts.hard;
    var start = cell, cur = cell, path = [start], result = 'blocked';
    for (var s = 0; s < maxSteps; s++) {
      var t = nbh(cur, dx, dy);
      if (t < 0) {
        // 记录移出前的位置（路径已包含）。
        board[cur] = 0;
        recordExit(ctx, { from: start, level: L, method: 'push', path: path, dx: dx, dy: dy });
        return 'exit';
      }
      var obs = board[t];
      if (!obs) {
        board[cur] = 0; board[t] = L; cur = t; path.push(t); result = 'moved';
        continue;
      }
      if (obs === L && L < C.maxLevel) {
        board[cur] = 0; board[t] = L + 1;
        recordMerge(ctx, { from: start, cell: t, fromLevel: L, level: L + 1, method: 'push', path: path.concat([t]) });
        return 'merge';
      }
      // 同级到顶不再变大，或不同级但没有硬推：停住。
      if (obs === L || !hard || depth >= 8) break;
      var r = pushBeast(ctx, t, dx, dy, { steps: maxSteps, hard: true }, depth + 1);
      if (r === 'blocked' || r === 'none' || board[t] !== 0) break;
      board[cur] = 0; board[t] = L; cur = t; path.push(t); result = 'moved';
      // 发生连锁硬推后，本次推动只前进这一格。
      break;
    }
    if (result === 'moved') { recordMove(ctx, { from: start, to: cur, level: L, method: 'push', path: path }); return 'moved'; }
    recordBlocked(ctx, { cell: start, level: L, method: 'push', reason: 'blocked' });
    return 'blocked';
  }

  function pullBeast(ctx, cell, dx, dy) {
    var board = ctx.board, L = board[cell]; if (!L) return;
    var t = nbh(cell, dx, dy);
    if (t < 0) { recordBlocked(ctx, { cell: cell, level: L, method: 'pull', reason: 'edge' }); return; }
    if (!board[t]) { board[cell] = 0; board[t] = L; recordMove(ctx, { from: cell, to: t, level: L, method: 'pull', path: [cell, t] }); return; }
    if (board[t] === L && L < C.maxLevel) {
      board[cell] = 0; board[t] = L + 1;
      recordMerge(ctx, { from: cell, cell: t, fromLevel: L, level: L + 1, method: 'pull', path: [cell, t] });
      return;
    }
    recordBlocked(ctx, { cell: cell, level: L, method: 'pull', reason: board[t] === L ? 'max' : 'different' });
  }

  function slideBeast(ctx, cell, dx, dy) {
    var board = ctx.board, L = board[cell]; if (!L) return;
    var start = cell, cur = cell, path = [start];
    for (;;) {
      var t = nbh(cur, dx, dy);
      if (t < 0) { board[cur] = 0; recordExit(ctx, { from: start, level: L, method: 'slide', path: path, dx: dx, dy: dy }); return; }
      if (board[t]) break;
      board[cur] = 0; board[t] = L; cur = t; path.push(t);
    }
    if (path.length > 1) recordMove(ctx, { from: start, to: cur, level: L, method: 'slide', path: path });
    else recordBlocked(ctx, { cell: start, level: L, method: 'slide', reason: 'blocked' });
  }

  function promoteCell(ctx, cell) {
    if (ctx.board[cell] !== 1) return;
    ctx.board[cell] = 2;
    ctx.events.push({ type: 'promote', cell: cell, fromLevel: 1, toLevel: 2, source: ctx.source, seq: mark(ctx) });
  }

  function removeL1Cell(ctx, cell) {
    var L = ctx.board[cell]; if (!L) return;
    if (L !== 1) { recordBlocked(ctx, { cell: cell, level: L, method: 'remove', reason: 'level' }); return; }
    ctx.board[cell] = 0;
    recordExit(ctx, { from: cell, level: 1, method: 'remove', path: [cell] });
  }

  // 形状作用点：先加扩圈的二倍点，再按远响整体翻倍。拉动类传 far:false。
  function shapeOps(ctx, offsets, mode, opts) {
    opts = opts || {};
    var list = offsets.map(function (o) { return { dx: o[0], dy: o[1] }; });
    if (opts.expand !== false && has(ctx.charms, 'kuoquan')) {
      offsets.forEach(function (o) { list.push({ dx: o[0] * 2, dy: o[1] * 2 }); });
    }
    if (opts.far !== false && has(ctx.charms, 'yuanxiang')) {
      list.forEach(function (o) { o.dx *= 2; o.dy *= 2; });
    }
    var seen = {}, uniq = [];
    list.forEach(function (o) {
      var key = o.dx + ',' + o.dy;
      if (!seen[key]) { seen[key] = 1; uniq.push(o); }
    });
    var maxSteps = has(ctx.charms, 'chongxiang') ? 2 : 1;
    var hard = has(ctx.charms, 'yingtui');
    uniq.forEach(function (o) {
      if (!o.dx && !o.dy) return;
      var tx = xOf(ctx.blast) + o.dx, ty = yOf(ctx.blast) + o.dy;
      if (!inBoard(tx, ty)) return;
      var cell = cellOf(tx, ty);
      if (!ctx.board[cell]) return;
      var dx = sign(o.dx), dy = sign(o.dy);
      if (mode === 'push') pushBeast(ctx, cell, dx, dy, { steps: maxSteps, hard: hard });
      else if (mode === 'pull') pullBeast(ctx, cell, -dx, -dy);
      else if (mode === 'slide') slideBeast(ctx, cell, dx, dy);
      else if (mode === 'promote') promoteCell(ctx, cell);
      else if (mode === 'removeL1') removeL1Cell(ctx, cell);
    });
  }

  function linePush(ctx, kind) {
    var bx = xOf(ctx.blast), by = yOf(ctx.blast), list = [];
    if (kind === 'row') {
      for (var x = 0; x < B; x++) if (x !== bx) list.push({ cell: cellOf(x, by), dx: x < bx ? -1 : 1, dy: 0, dist: Math.abs(x - bx), tie: x > bx ? 1 : 3 });
      list.sort(function (a, c) { return c.dist - a.dist || a.tie - c.tie; });
    } else {
      // 窜天猴：按方向顺序先上后下；同一侧仍从远到近结算。
      var up = [], down = [];
      for (var y = 0; y < B; y++) if (y !== by) {
        var item = { cell: cellOf(bx, y), dx: 0, dy: y < by ? -1 : 1, dist: Math.abs(y - by), tie: y < by ? 0 : 2 };
        (y < by ? up : down).push(item);
      }
      up.sort(function (a, c) { return c.dist - a.dist; });
      down.sort(function (a, c) { return c.dist - a.dist; });
      list = up.concat(down);
    }
    var maxSteps = has(ctx.charms, 'chongxiang') ? 2 : 1, hard = has(ctx.charms, 'yingtui');
    list.forEach(function (o) { if (ctx.board[o.cell]) pushBeast(ctx, o.cell, o.dx, o.dy, { steps: maxSteps, hard: hard }); });
  }

  function nearestPush(ctx) {
    var maxSteps = has(ctx.charms, 'chongxiang') ? 2 : 1, hard = has(ctx.charms, 'yingtui');
    ORTH.forEach(function (d) {
      for (var k = 1; k < B; k++) {
        var x = xOf(ctx.blast) + d[0] * k, y = yOf(ctx.blast) + d[1] * k;
        if (!inBoard(x, y)) break;
        var cell = cellOf(x, y);
        if (ctx.board[cell]) { pushBeast(ctx, cell, d[0], d[1], { steps: maxSteps, hard: hard }); break; }
      }
    });
  }

  function pushTopBottom(ctx) {
    var maxSteps = has(ctx.charms, 'chongxiang') ? 2 : 1, hard = has(ctx.charms, 'yingtui');
    for (var x = 0; x < B; x++) if (ctx.board[cellOf(x, 0)]) pushBeast(ctx, cellOf(x, 0), 0, -1, { steps: maxSteps, hard: hard });
    for (var x2 = 0; x2 < B; x2++) if (ctx.board[cellOf(x2, B - 1)]) pushBeast(ctx, cellOf(x2, B - 1), 0, 1, { steps: maxSteps, hard: hard });
  }

  // 地老鼠：固定八格顺时针转一位；转出棋盘算离场。
  function rotateSurround(ctx) {
    var old = [], i;
    for (i = 0; i < 8; i++) {
      var sc = nbh(ctx.blast, ROT8[i][0], ROT8[i][1]);
      old.push(sc >= 0 ? ctx.board[sc] : 0);
    }
    // 先记事件（源格按顺时针顺序），再一次性落盘。
    for (i = 0; i < 8; i++) {
      if (!old[i]) continue;
      var from = nbh(ctx.blast, ROT8[i][0], ROT8[i][1]);
      var to = nbh(ctx.blast, ROT8[(i + 1) % 8][0], ROT8[(i + 1) % 8][1]);
      if (to < 0) {
        recordExit(ctx, { from: from, level: old[i], method: 'rotate', path: [from], dx: ROT8[i][0], dy: ROT8[i][1] });
      } else {
        ctx.events.push({ type: 'rotate', from: from, to: to, level: old[i], source: ctx.source, seq: mark(ctx) });
      }
    }
    for (i = 0; i < 8; i++) {
      var tc = nbh(ctx.blast, ROT8[i][0], ROT8[i][1]);
      if (tc >= 0) ctx.board[tc] = old[(i + 7) % 8];
    }
  }

  // 走马灯：棋盘外圈顺时针转一位。
  function rotateOuter(ctx) {
    var old = OUTER.map(function (c) { return ctx.board[c]; });
    for (var i = 0; i < OUTER.length; i++) {
      if (!old[i]) continue;
      var to = OUTER[(i + 1) % OUTER.length];
      ctx.events.push({ type: 'rotate', from: OUTER[i], to: to, level: old[i], source: ctx.source, seq: mark(ctx) });
    }
    for (var j = 0; j < OUTER.length; j++) ctx.board[OUTER[(j + 1) % OUTER.length]] = old[j];
  }

  function applyEffect(ctx, effectId, blast, charms, source) {
    ctx.source = source; ctx.charms = charms; ctx.blast = blast;
    ctx.effectExits = 0;
    ctx.events.push({ type: 'blast', cell: blast, effectId: effectId, source: source });
    ctx.effectActive = true;
    var def = CR.defs[effectId] || CR.defs.shuai;
    def.run(ctx);
    ctx.effectActive = false;
  }

  function installOps(ctx) {
    ctx.pushOffsets = function (offsets, opts) { shapeOps(ctx, offsets, 'push', opts || {}); };
    ctx.pullOffsets = function (offsets, opts) { shapeOps(ctx, offsets, 'pull', opts || {}); };
    ctx.slideOffsets = function (offsets, opts) { shapeOps(ctx, offsets, 'slide', opts || {}); };
    ctx.promoteOffsets = function (offsets, opts) { shapeOps(ctx, offsets, 'promote', opts || {}); };
    ctx.removeL1Offsets = function (offsets, opts) { shapeOps(ctx, offsets, 'removeL1', opts || {}); };
    ctx.linePush = function (kind) { linePush(ctx, kind); };
    ctx.nearestPush = function () { nearestPush(ctx); };
    ctx.pushTopBottom = function () { pushTopBottom(ctx); };
    ctx.rotateSurround = function () { rotateSurround(ctx); };
    ctx.rotateOuter = function () { rotateOuter(ctx); };
  }

  function fail(state, events, reason, shotNo) {
    state.result = {
      reason: reason, stage: state.stage, shots: shotNo, fortune: state.score,
      maxShot: state.stats.maxShot, turns: state.turn, bestStage: state.stage
    };
    events.push({ type: 'gameOver', reason: reason, stage: state.stage, shots: shotNo, fortune: state.score, maxShot: state.stats.maxShot });
  }

  /* ---------- 主结算 ---------- */
  function shotHasEffect(events) {
    return (events || []).some(function (e) {
      if (e.type === 'move' || e.type === 'rotate' || e.type === 'merge' || e.type === 'exit' || e.type === 'promote' || e.type === 'borrow') return true;
      if (e.type === 'bonus' && e.amount > 0) return true;
      if (e.type === 'gain' && e.amount > 0) return true;
      return false;
    });
  }
  function shotAllowed(events) {
    return !(events || []).some(function (e) { return e.type === 'blocked'; }) || shotHasEffect(events);
  }
  function crowdPenalty(state, events, shotNo) {
    state.lamps = Math.max(0, (state.lamps || 0) - 1);
    events.push({ type: 'lampLost', reason: 'crowded', lamps: state.lamps });
    /* 全是年兽时不再清全场 1/2 级，只拿走正中间那只，留一个喘息格。 */
    var center = Math.floor(N / 2);
    if (state.board[center]) {
      var level = state.board[center];
      state.board[center] = 0;
      events.push({ type: 'clear', cell: center, level: level, reason: 'crowded' });
      // 刚拿走中间怪后，如果这个新空位也会被完全挡住，沿用同一盏灯放行，避免立刻再扣一盏。
      state.allowBlocked = true;
    }
    if (state.lamps <= 0) { state.lamps = 0; fail(state, events, 'crowded', shotNo); }
    return events;
  }
  function resolveDeadlock(state) {
    var events = [];
    if (!isPlaying(state)) return events;
    var empties = emptyCells(state.board);
    if (!empties.length) return crowdPenalty(state, events, state.turn);
    if (state.allowBlocked) return events;
    var legal = false;
    for (var i = 0; i < empties.length; i++) {
      if (shotAllowed(preview(state, empties[i]).events)) { legal = true; break; }
    }
    if (legal) return events;
    state.allowBlocked = true;
    state.lamps = Math.max(0, (state.lamps || 0) - 1);
    events.push({ type: 'lampLost', reason: 'stuck', lamps: state.lamps });
    if (state.lamps <= 0) { state.lamps = 0; fail(state, events, 'stuck', state.turn); }
    return events;
  }
  function step(state, cell) {
    var events = [];
    if (!isPlaying(state)) { events.push({ type: 'blocked', reason: state.offer ? 'offer' : 'gameover' }); return events; }
    if (typeof cell !== 'number' || cell < 0 || cell >= N || state.board[cell] !== 0) { events.push({ type: 'blocked', reason: 'cell' }); return events; }

    state.allowBlocked = false;
    var shotNo = state.turn + 1;
    state.turn = shotNo;
    var ringItem = state.ring[state.index] || state.ring[0];
    var currentId = ringItem.id;
    var isShadow = currentId === 'yingzi';
    var effectId = isShadow ? state.lastCracker : currentId;
    if (!isShadow) state.lastCracker = currentId;
    var currentCharms = ringItem.charms.slice();
    var doubleThisShot = !!state.doubleNext;
    state.doubleNext = false;

    var ctx = {
      state: state, board: state.board, events: events, blast: cell, source: 'main', charms: currentCharms,
      doubleFlag: doubleThisShot, fortuneGain: 0, totalExits: 0, mainExits: 0, mirrorExits: 0, sweepExits: 0,
      effectExits: 0, effectActive: false, mergeCount: 0, seq: 0, shotNo: shotNo,
      expandCost: has(currentCharms, 'kuoquan')
    };
    installOps(ctx);
    events.push({ type: 'shot', cell: cell, crackerId: currentId, effectId: effectId, index: state.index, turn: shotNo });

    /* 2. 当前炮爆炸：本体（连响则两遍）→ 镜像 → 扫尾 → 压岁/借力判定 */
    var mainCount = 1 + (has(currentCharms, 'lianxiang') ? 1 : 0);
    for (var rep = 0; rep < mainCount; rep++) applyEffect(ctx, effectId, cell, currentCharms, 'main');

    if (has(currentCharms, 'jingxiang') && xOf(cell) !== 2) {
      var mirrorCell = cellOf(4 - xOf(cell), yOf(cell));
      if (state.board[mirrorCell] === 0) {
        var mirrorCharms = CH.without(currentCharms, ['lianxiang', 'jingxiang']);
        applyEffect(ctx, effectId, mirrorCell, mirrorCharms, 'mirror');
      }
    }

    if (has(currentCharms, 'saowei')) {
      ctx.source = 'sweep'; ctx.charms = currentCharms; ctx.effectActive = false;
      var sweepCell = -1;
      for (var si = 0; si < N; si++) if (state.board[si] === 1) { sweepCell = si; break; }
      if (sweepCell >= 0) {
        state.board[sweepCell] = 0;
        recordExit(ctx, { from: sweepCell, level: 1, method: 'sweep', path: [sweepCell] });
      }
    }

    ctx.source = 'main'; ctx.charms = currentCharms; ctx.effectActive = false;
    if (has(currentCharms, 'yasui') && ctx.mainExits >= 2) {
      addScore(ctx, 8); events.push({ type: 'bonus', id: 'yasui', amount: 8 });
    }
    if (has(currentCharms, 'shengcai') && ctx.totalExits > 0) {
      var sc = 2 * ctx.totalExits; addScore(ctx, sc); events.push({ type: 'bonus', id: 'shengcai', amount: sc });
    }
    if (has(currentCharms, 'jieli') && ctx.totalExits === 0) {
      state.doubleNext = true; events.push({ type: 'borrow', next: true });
    }
    events.push({ type: 'gain', amount: ctx.fortuneGain, total: state.score, exits: ctx.totalExits, mainExits: ctx.mainExits, mirrorExits: ctx.mirrorExits });
    state.stats.maxShot = Math.max(state.stats.maxShot || 0, ctx.fortuneGain);
    state.stats.totalExits = (state.stats.totalExits || 0) + ctx.totalExits;

    /* 3. 炮位后移 */
    state.index = (state.index + 1) % state.ring.length;

    /* 4. 在预告格生成下一批 */
    var oldNext = state.next.slice();
    oldNext.forEach(function (target) {
      var spawnAt = -1;
      for (var c = target; c < N; c++) if (state.board[c] === 0) { spawnAt = c; break; }
      if (spawnAt >= 0) {
        state.board[spawnAt] = 1;
        events.push({ type: 'spawn', cell: spawnAt, from: target, level: 1 });
      }
    });

    /* 5. 生成再下一批预告（只选空格）；扩圈代价为 +2 */
    var upcomingStage = (shotNo % C.shotsPerStage === 0) ? state.stage + 1 : state.stage;
    var nextCount = spawnCount(upcomingStage) + (ctx.expandCost ? 2 : 0);
    state.next = chooseEmpty(state, nextCount);

    /* 6. 没有空格：熄灯，拿走正中间的怪 */
    if (emptyCells(state.board).length === 0) {
      crowdPenalty(state, events, shotNo);
      if (state.lamps <= 0) return events;
    }

    /* 7. 每 7 响检查本关目标 */
    if (shotNo % C.shotsPerStage === 0) {
      var gain = state.score - state.stageBase;
      var target = stageGoal(state.stage);
      var met = gain >= target;
      if (!met) {
        state.lamps -= 1;
        events.push({ type: 'lampLost', reason: 'target', lamps: state.lamps, gain: gain, target: target });
        if (state.lamps <= 0) { state.lamps = 0; fail(state, events, 'target', shotNo); return events; }
      }
      var completed = state.stage;
      state.stage = completed + 1;
      state.stageBase = state.score;
      var isYear = completed % C.yearsEvery === 0;
      events.push({ type: 'stageEnd', stage: completed, gain: gain, target: target, met: met, year: isYear, stageNow: state.stage });
      if (isYear) {
        var beforeLamps = state.lamps;
        state.lamps = Math.min(C.maxLamps, state.lamps + 1);
        events.push({ type: 'year', year: yearOf(completed), stage: completed, lamps: state.lamps, restored: state.lamps - beforeLamps });
      }
      state.offer = makeOffer(state, completed, false);
      events.push({ type: 'offer', offer: state.offer });
    }

    return events;
  }

  function preview(state, cell) {
    var copy = clone(state);
    var events = step(copy, cell);
    return { state: copy, events: events };
  }

  /* ---------- 奖励面板 ---------- */
  function applyOffer(state, choiceIndex, targetIndex) {
    if (!state.offer) return { ok: false, error: 'no-offer' };
    var choice = state.offer.choices[choiceIndex];
    if (!choice) return { ok: false, error: 'bad-choice' };
    if (choice.kind === 'cracker') {
      // 炮串不设上限：新炮永远追加，不替换旧炮。
      state.ring.push({ id: choice.id, charms: [] });
    } else if (choice.kind === 'charm') {
      if (targetIndex == null || targetIndex < 0 || targetIndex >= state.ring.length) return { ok: false, error: 'need-target' };
      if (!CH.canInstall(state.ring[targetIndex], choice.id)) return { ok: false, error: 'cannot-install' };
      state.ring[targetIndex].charms.push(choice.id);
    } else if (choice.kind === 'delete') {
      if (state.ring.length <= C.ringMin) return { ok: false, error: 'ring-min' };
      if (targetIndex == null || targetIndex < 0 || targetIndex >= state.ring.length) return { ok: false, error: 'need-target' };
      var oldIndex = state.index;
      state.ring.splice(targetIndex, 1);
      if (targetIndex < oldIndex) state.index = oldIndex - 1;
      else if (targetIndex === oldIndex) { if (state.index >= state.ring.length) state.index = 0; }
      if (state.index >= state.ring.length) state.index = 0;
    } else return { ok: false, error: 'bad-choice' };
    state.offer = null;
    return { ok: true, state: state, choice: choice };
  }

  function dismantle(state, index) {
    if (!state.offer) return { ok: false, error: 'no-offer' };
    if (state.ring.length <= C.ringMin) return { ok: false, error: 'ring-min' };
    if (index == null || index < 0 || index >= state.ring.length) return { ok: false, error: 'bad-target' };
    var oldIndex = state.index;
    state.ring.splice(index, 1);
    if (index < oldIndex) state.index = oldIndex - 1;
    else if (index === oldIndex) { if (state.index >= state.ring.length) state.index = 0; }
    if (state.index >= state.ring.length) state.index = 0;
    state.offer = null;
    return { ok: true, state: state };
  }

  function skipOffer(state) {
    if (!state.offer) return { ok: false, error: 'no-offer' };
    state.offer = null;
    return { ok: true, state: state };
  }

  root.YG.core = {
    createState: createState, step: step, preview: preview, clone: clone,
    applyOffer: applyOffer, dismantle: dismantle, skipOffer: skipOffer,
    shotHasEffect: shotHasEffect, shotAllowed: shotAllowed, resolveDeadlock: resolveDeadlock,
    stageGoal: stageGoal, spawnCount: spawnCount, yearOf: yearOf, levelFortune: levelFortune,
    emptyCells: emptyCells, shotsThisStage: shotsThisStage, remainingShots: remainingShots,
    stageGain: stageGain, isPlaying: isPlaying, currentRing: currentRing,
    canInstallCharm: canInstallCharm, offerUsable: offerUsable,
    applyOfferChoice: applyOffer, makeOffer: makeOffer,
    _internals: { pushBeast: pushBeast, pullBeast: pullBeast, slideBeast: slideBeast, shapeOps: shapeOps, linePush: linePush }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.core;
})(typeof globalThis !== 'undefined' ? globalThis : this);
