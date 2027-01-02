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
  // 预览/试算只需要复制会被 step 修改的字段；炮串在 step 里是只读的，避免后期炮串变长后每次预览都深拷贝。
  function cloneForStep(o) {
    var c = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) c[k] = o[k];
    c.board = o.board.slice();
    c.next = (o.next || []).slice();
    c.rng = { spawn: o.rng.spawn, offer: o.rng.offer };
    c.stats = o.stats ? { maxShot: o.stats.maxShot || 0, totalExits: o.stats.totalExits || 0 } : {};
    return c;
  }
  function inBoard(x, y) { return x >= 0 && x < B && y >= 0 && y < B; }
  function xOf(c) { return c % B; }
  function yOf(c) { return Math.floor(c / B); }
  function cellOf(x, y) { return y * B + x; }
  function isEdge(cell) { var x = xOf(cell), y = yOf(cell); return x === 0 || x === B - 1 || y === 0 || y === B - 1; }
  function nbh(cell, dx, dy) { var x = xOf(cell) + dx, y = yOf(cell) + dy; return inBoard(x, y) ? cellOf(x, y) : -1; }
  function sign(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
  function levelFortune(level) { return Math.pow(C.fortuneBase, level - 1); }
  // 合并加分：按参与合成的较低等级算（同级相撞即原等级）；升华多升的等级不额外加分。
  function mergeFortune(level) { return levelFortune(level); }
  function mergeNextLevel(ctx, fromLevel) {
    return Math.min(C.maxLevel, fromLevel + (has(ctx.charms, 'shenghua') ? 2 : 1));
  }
  function stageGoal(stage, ascension) {
    var n = Math.max(1, stage || 1);
    var block = C.goalBlock || 5, mult = C.goalBlockMult || 2;
    var k = Math.floor((n - 1) / block), r = (n - 1) % block;
    var base = (C.goalBase || 0) + C.goalPerStage * (Math.pow(mult, k) * (r + block + 1) - block);
    return Math.round(base * ((ascension || 0) >= 1 ? C.ascensionGoalMult : 1));
  }
  function ringMaxFor(ascension) { return Infinity; }
  function shotsPerStageFor(ascension) { return (ascension || 0) >= 2 ? C.ascensionShotsPerStage : C.shotsPerStage; }
  function maxLampsFor(ascension) { return (ascension || 0) >= 4 ? C.ascensionLamps : C.maxLamps; }
  function startRing(ascension) {
    var ids = C.ringStart.slice();
    if ((ascension || 0) >= 5) ids[ids.length - 1] = 'kong';
    return ids.map(function (id) { return { id: id, charms: [] }; });
  }
  function canDeleteRingItem(item) { return !!item && item.id !== 'kong'; }
  function deletableRingIndexes(state) {
    var out = [];
    for (var i = 0; i < state.ring.length; i++) if (canDeleteRingItem(state.ring[i])) out.push(i);
    return out;
  }
  function installedCharmCount(state) {
    var n = 0;
    for (var i = 0; i < state.ring.length; i++) n += (state.ring[i].charms || []).length;
    return n;
  }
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
    var canDelCracker = state.ring.length > C.ringMin && deletableRingIndexes(state).length > 0;
    var canDelCharm = installedCharmCount(state) > 0;
    if ((canDelCracker || canDelCharm) && R.next(state.rng, 'offer') < C.offer.deleteChance) {
      // 约一半奖励会把最后一张附魔换成随机的拆炮 / 拆附魔卡，它们都是四选一里的随机选项。
      var pickCrackerDelete = R.next(state.rng, 'offer') < 0.5;
      if (pickCrackerDelete && !canDelCracker) pickCrackerDelete = false;
      if (!pickCrackerDelete && !canDelCharm) pickCrackerDelete = true;
      if (pickCrackerDelete && canDelCracker) choices[choices.length - 1] = { kind: 'delete', id: 'delete' };
      else if (canDelCharm) choices[choices.length - 1] = { kind: 'deleteCharm', id: 'deleteCharm' };
    }
    var banned = (state.ascension || 0) >= 3 ? Math.floor(R.next(state.rng, 'offer') * choices.length) : -1;
    return { choices: choices, stage: completedStage, bonus: !!bonus, banned: banned };
  }

  function createState(opts) {
    opts = opts || {};
    var seedSpawn = opts.seedSpawn != null ? String(opts.seedSpawn) : 'seed-spawn';
    var seedOffer = opts.seedOffer != null ? String(opts.seedOffer) : 'seed-offer';
    var ascension = Math.max(0, Math.min(C.ascensionMax, parseInt(opts.ascension, 10) || 0));
    var maxLamps = maxLampsFor(ascension);
    var ring = startRing(ascension);
    var state = {
      version: C.version,
      seedSpawn: seedSpawn, seedOffer: seedOffer,
      rng: R.initial(seedSpawn, seedOffer),
      mode: opts.mode || 'endless', date: opts.date || null, ascension: ascension,
      board: new Array(N).fill(0), next: [], nextTwo: 0,
      turn: 0, score: 0, stage: 1, stageBase: 0, lamps: maxLamps, maxLamps: maxLamps, maxMerged: 0,
      ring: ring,
      index: 0, lastCracker: ring[0].id, doubleNext: false, allowBlocked: false,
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
  function shotsThisStage(state) { return state.turn % shotsPerStageFor(state.ascension); }
  function remainingShots(state) { return shotsPerStageFor(state.ascension) - shotsThisStage(state); }
  function stageGain(state) { return state.score - state.stageBase; }
  function currentRing(state) { return state.ring[state.index] || state.ring[0]; }
  function canInstallCharm(state, id) {
    var out = [];
    for (var i = 0; i < state.ring.length; i++) if (CH.canInstall(state.ring[i], id)) out.push(i);
    return out;
  }
  function offerUsable(state, choice) {
    if (!choice) return false;
    if (state.offer && state.offer.banned === state.offer.choices.indexOf(choice)) return false;
    if (choice.kind === 'cracker') return true;
    if (choice.kind === 'delete') return state.ring.length > C.ringMin && deletableRingIndexes(state).length > 0;
    if (choice.kind === 'deleteCharm') return installedCharmCount(state) > 0;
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
    if (has(ctx.charms, 'zhenzhai') && o.level >= 2) amount += 4;
    addScore(ctx, amount);
    ctx.exitAmountTotal = (ctx.exitAmountTotal || 0) + amount;
    ctx.totalExits++;
    if (ctx.effectActive) ctx.effectExits++;
    if (ctx.source === 'main') ctx.mainExits++;
    else if (ctx.source === 'mirror') ctx.mirrorExits++;
    else if (ctx.source === 'charm') ctx.charmExits++;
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
    if (newLevel > (ctx.state.maxMerged || 0)) ctx.state.maxMerged = newLevel;
    var base = mergeFortune(o.fromLevel);
    if (base > 0) addScore(ctx, base);
    ctx.events.push({ type: 'merge', from: o.from, cell: o.cell, fromLevel: o.fromLevel, level: newLevel, amount: base, path: o.path || [o.from, o.cell], method: o.method, source: ctx.source, seq: mark(ctx) });
    ctx.mergeCount++;
    if (has(ctx.charms, 'tanchi')) {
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
        var ml = mergeNextLevel(ctx, L);
        board[cur] = 0; board[t] = ml;
        recordMerge(ctx, { from: start, cell: t, fromLevel: L, level: ml, method: 'push', path: path.concat([t]) });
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
    if (result === 'moved') {
      if (has(ctx.charms, 'menkan') && L === 1 && isEdge(cur)) {
        board[cur] = 0;
        recordExit(ctx, { from: start, level: L, method: 'menkan', path: path });
        return 'exit';
      }
      recordMove(ctx, { from: start, to: cur, level: L, method: 'push', path: path });
      return 'moved';
    }
    recordBlocked(ctx, { cell: start, level: L, method: 'push', reason: 'blocked' });
    return 'blocked';
  }

  function pullBeast(ctx, cell, dx, dy) {
    var board = ctx.board, L = board[cell]; if (!L) return;
    var t = nbh(cell, dx, dy);
    if (t < 0) { recordBlocked(ctx, { cell: cell, level: L, method: 'pull', reason: 'edge' }); return; }
    if (!board[t]) { board[cell] = 0; board[t] = L; recordMove(ctx, { from: cell, to: t, level: L, method: 'pull', path: [cell, t] }); return; }
    if (board[t] === L && L < C.maxLevel) {
      var ml = mergeNextLevel(ctx, L);
      board[cell] = 0; board[t] = ml;
      recordMerge(ctx, { from: cell, cell: t, fromLevel: L, level: ml, method: 'pull', path: [cell, t] });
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
    if (has(ctx.charms, 'yuanquan')) {
      offsets.forEach(function (o) { list.push({ dx: o[0] * 2, dy: o[1] * 2 }); });
    }
    if (opts.far !== false && has(ctx.charms, 'yuanxiang')) {
      list.forEach(function (o) { o.dx *= 2; o.dy *= 2; });
    }
    if (ctx.reachBonus) {
      list.forEach(function (o) { if (o.dx) o.dx += sign(o.dx); if (o.dy) o.dy += sign(o.dy); });
    }
    var seen = {}, uniq = [];
    list.forEach(function (o) {
      var key = o.dx + ',' + o.dy;
      if (!seen[key]) { seen[key] = 1; uniq.push(o); }
    });
    var maxSteps = 1;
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
    var maxSteps = 1 + (ctx.reachBonus || 0), hard = has(ctx.charms, 'yingtui');
    list.forEach(function (o) { if (ctx.board[o.cell]) pushBeast(ctx, o.cell, o.dx, o.dy, { steps: maxSteps, hard: hard }); });
  }

  function nearestPush(ctx) {
    var maxSteps = 1, hard = has(ctx.charms, 'yingtui');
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

  function cellsFromOffsets(ctx, offsets) {
    var seen = {}, out = [];
    offsets.forEach(function (o) {
      var x = xOf(ctx.blast) + o[0], y = yOf(ctx.blast) + o[1];
      if (!inBoard(x, y)) return;
      var c = cellOf(x, y); if (!seen[c]) { seen[c] = 1; out.push(c); }
    });
    return out;
  }
  function rowCells(ctx) { var y = yOf(ctx.blast), a = []; for (var x = 0; x < B; x++) a.push(cellOf(x, y)); return a; }
  function colCells(ctx) { var x = xOf(ctx.blast), a = []; for (var y = 0; y < B; y++) a.push(cellOf(x, y)); return a; }
  function rowColCells(ctx) {
    var seen = {}, out = [];
    rowCells(ctx).concat(colCells(ctx)).forEach(function (c) { if (c !== ctx.blast && !seen[c]) { seen[c] = 1; out.push(c); } });
    return out;
  }
  function lowestLevelIn(ctx, cells) {
    var min = Infinity;
    cells.forEach(function (c) { var L = ctx.board[c]; if (L > 0 && L < min) min = L; });
    return min === Infinity ? 0 : min;
  }
  function highestLevelIn(ctx, cells) {
    var max = 0;
    cells.forEach(function (c) { var L = ctx.board[c]; if (L > max) max = L; });
    return max;
  }
  function recordRotate(ctx, o) {
    ctx.events.push({ type: 'rotate', from: o.from, to: o.to, level: o.level, source: ctx.source, seq: mark(ctx) });
  }
  function pairCells(ctx, cells, method) {
    var groups = {};
    cells.forEach(function (c) { var L = ctx.board[c]; if (L > 0 && L < C.maxLevel) (groups[L] = groups[L] || []).push(c); });
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (L) {
      var list = groups[L];
      for (var i = 0; i + 1 < list.length; i += 2) {
        var from = list[i], to = list[i + 1];
        if (ctx.board[from] !== L || ctx.board[to] !== L) continue;
        var ml = mergeNextLevel(ctx, L);
        ctx.board[from] = 0; ctx.board[to] = ml;
        recordMerge(ctx, { from: from, cell: to, fromLevel: L, level: ml, method: method || 'pair', path: [from, to] });
      }
    });
  }
  function pairGlobalLowest(ctx) {
    var min = Infinity;
    for (var c = 0; c < N; c++) if (ctx.board[c] > 0 && ctx.board[c] < min) min = ctx.board[c];
    if (min === Infinity || min >= C.maxLevel) return;
    var list = [];
    for (var i = 0; i < N; i++) if (ctx.board[i] === min) list.push(i);
    pairCells(ctx, list, 'pair');
  }
  function upgradeCellTo(ctx, cell, toLevel) {
    var from = ctx.board[cell]; if (!from) return;
    var to = Math.min(C.maxLevel, toLevel); if (to <= from) return;
    ctx.board[cell] = to;
    ctx.events.push({ type: 'promote', cell: cell, fromLevel: from, toLevel: to, source: ctx.source, seq: mark(ctx) });
  }
  function upgradeLevelCells(ctx, cells, level) {
    if (!level || level >= C.maxLevel) return;
    cells.forEach(function (c) { if (ctx.board[c] === level) upgradeCellTo(ctx, c, level + 1); });
  }
  function removeLevelCells(ctx, cells, level, method) {
    if (!level) return;
    cells.forEach(function (c) {
      if (ctx.board[c] !== level) return;
      ctx.board[c] = 0;
      recordExit(ctx, { from: c, level: level, method: method || 'remove', path: [c] });
    });
  }
  function removeLowestCells(ctx, cells, method) {
    var min = lowestLevelIn(ctx, cells);
    if (min) removeLevelCells(ctx, cells, min, method);
  }
  function spawnCell(ctx, cell, level) {
    if (cell < 0 || cell >= N || ctx.board[cell]) return false;
    ctx.board[cell] = level;
    ctx.events.push({ type: 'spawn', cell: cell, from: cell, level: level, source: ctx.source, seq: mark(ctx) });
    return true;
  }
  function jumpBeast(ctx, cell, dx, dy, steps) {
    var L = ctx.board[cell]; if (!L) return;
    var x = xOf(cell) + dx * steps, y = yOf(cell) + dy * steps;
    if (!inBoard(x, y)) {
      ctx.board[cell] = 0;
      recordExit(ctx, { from: cell, level: L, method: 'jump', path: [cell], dx: dx, dy: dy });
      return;
    }
    var t = cellOf(x, y);
    if (!ctx.board[t]) {
      ctx.board[cell] = 0; ctx.board[t] = L;
      recordMove(ctx, { from: cell, to: t, level: L, method: 'jump', path: [cell, t] });
      return;
    }
    if (ctx.board[t] === L && L < C.maxLevel) {
      var ml = mergeNextLevel(ctx, L);
      ctx.board[cell] = 0; ctx.board[t] = ml;
      recordMerge(ctx, { from: cell, cell: t, fromLevel: L, level: ml, method: 'jump', path: [cell, t] });
      return;
    }
    recordBlocked(ctx, { cell: cell, level: L, method: 'jump', reason: 'blocked' });
  }
  function rotateSurroundTimes(ctx, times) {
    for (var i = 0; i < (times || 1); i++) rotateSurround(ctx);
  }
  function moveTowardBlast(ctx, cells) {
    var bx = xOf(ctx.blast), by = yOf(ctx.blast);
    var list = cells.filter(function (c) { return c !== ctx.blast && ctx.board[c]; })
      .sort(function (a, b) { return (Math.abs(xOf(a) - bx) + Math.abs(yOf(a) - by)) - (Math.abs(xOf(b) - bx) + Math.abs(yOf(b) - by)); });
    list.forEach(function (c) {
      if (!ctx.board[c]) return;
      var L = ctx.board[c], x = xOf(c), y = yOf(c);
      var nx = x + sign(bx - x), ny = y + sign(by - y);
      if (!inBoard(nx, ny)) return;
      var t = cellOf(nx, ny);
      if (ctx.board[t]) return;
      ctx.board[c] = 0; ctx.board[t] = L;
      recordMove(ctx, { from: c, to: t, level: L, method: 'pull', path: [c, t] });
    });
  }
  function swapOrth(ctx) {
    var pairs = [[[0, -1], [0, 1]], [[-1, 0], [1, 0]]];
    pairs.forEach(function (pair) {
      var a = nbh(ctx.blast, pair[0][0], pair[0][1]), b = nbh(ctx.blast, pair[1][0], pair[1][1]);
      if (a < 0 || b < 0) return;
      var la = ctx.board[a], lb = ctx.board[b];
      if (!la && !lb) return;
      ctx.board[a] = lb; ctx.board[b] = la;
      if (la) recordRotate(ctx, { from: a, to: b, level: la });
      if (lb) recordRotate(ctx, { from: b, to: a, level: lb });
    });
  }
  function reverseRow(ctx) {
    var y = yOf(ctx.blast), old = [];
    for (var x = 0; x < B; x++) old.push(ctx.board[cellOf(x, y)]);
    for (var i = 0; i < B; i++) {
      if (!old[i]) continue;
      var to = cellOf(B - 1 - i, y);
      if (to !== cellOf(i, y)) recordRotate(ctx, { from: cellOf(i, y), to: to, level: old[i] });
    }
    for (var j = 0; j < B; j++) ctx.board[cellOf(j, y)] = old[B - 1 - j];
  }
  function shiftRowLeft(ctx) {
    var y = yOf(ctx.blast), old = [];
    for (var x = 0; x < B; x++) old.push(ctx.board[cellOf(x, y)]);
    for (var i = 0; i < B; i++) {
      if (!old[i]) continue;
      if (i === 0) recordExit(ctx, { from: cellOf(0, y), level: old[i], method: 'shift', path: [cellOf(0, y)] });
      else recordRotate(ctx, { from: cellOf(i, y), to: cellOf(i - 1, y), level: old[i] });
    }
    for (var j = 0; j < B; j++) ctx.board[cellOf(j, y)] = j < B - 1 ? old[j + 1] : 0;
  }
  function shiftBoardRight(ctx) {
    var old = ctx.board.slice();
    for (var y = 0; y < B; y++) for (var x = 0; x < B; x++) {
      var L = old[cellOf(x, y)]; if (!L) continue;
      if (x === B - 1) recordExit(ctx, { from: cellOf(x, y), level: L, method: 'shift', path: [cellOf(x, y)] });
      else recordRotate(ctx, { from: cellOf(x, y), to: cellOf(x + 1, y), level: L });
    }
    ctx.board.fill(0);
    for (var yy = 0; yy < B; yy++) for (var xx = 0; xx < B - 1; xx++) ctx.board[cellOf(xx + 1, yy)] = old[cellOf(xx, yy)];
  }
  function boardFall(ctx) {
    // 千金坠从下往上判定；下落中同级会合并，升华为传说后也在这里生效。
    for (var y = B - 2; y >= 0; y--) {
      for (var x = 0; x < B; x++) {
        var from = cellOf(x, y), L = ctx.board[from]; if (!L) continue;
        var to = cellOf(x, y + 1), target = ctx.board[to];
        if (!target) {
          ctx.board[from] = 0; ctx.board[to] = L;
          recordRotate(ctx, { from: from, to: to, level: L });
        } else if (target === L && L < C.maxLevel) {
          var ml = mergeNextLevel(ctx, L);
          ctx.board[from] = 0; ctx.board[to] = ml;
          recordMerge(ctx, { from: from, cell: to, fromLevel: L, level: ml, method: 'fall', path: [from, to] });
        }
      }
    }
  }
  function pushTop(ctx) {
    for (var x = 0; x < B; x++) {
      var c = cellOf(x, 0);
      if (ctx.board[c]) pushBeast(ctx, c, 0, -1, { steps: 1 });
    }
  }
  function cornersInward(ctx) {
    [[0, 0, 1, 1], [B - 1, 0, -1, 1], [0, B - 1, 1, -1], [B - 1, B - 1, -1, -1]].forEach(function (o) {
      var L = ctx.board[cellOf(o[0], o[1])]; if (!L) return;
      var nx = o[0] + o[2], ny = o[1] + o[3];
      if (nx < 0 || nx >= B || ny < 0 || ny >= B) return;
      var t = cellOf(nx, ny); if (ctx.board[t]) return;
      ctx.board[cellOf(o[0], o[1])] = 0; ctx.board[t] = L;
      recordMove(ctx, { from: cellOf(o[0], o[1]), to: t, level: L, method: 'corner', path: [cellOf(o[0], o[1]), t] });
    });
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
    ctx.jumpOffsets = function (offsets, steps) {
      cellsFromOffsets(ctx, offsets).forEach(function (c) {
        if (!ctx.board[c]) return;
        var x = xOf(c) - xOf(ctx.blast), y = yOf(c) - yOf(ctx.blast);
        jumpBeast(ctx, c, sign(x), sign(y), steps || 2);
      });
    };
    ctx.linePush = function (kind) { linePush(ctx, kind); };
    ctx.nearestPush = function () { nearestPush(ctx); };
    ctx.pushTopBottom = function () { pushTopBottom(ctx); };
    ctx.pushTop = function () { pushTop(ctx); };
    ctx.rotateSurround = function () { rotateSurround(ctx); };
    ctx.rotateOuter = function () { rotateOuter(ctx); };
    ctx.rotateSurroundTimes = function (n) { rotateSurroundTimes(ctx, n); };
    ctx.pairOffsets = function (offsets, method) { pairCells(ctx, cellsFromOffsets(ctx, offsets), method || 'pair'); };
    ctx.pairGlobalLowest = function () { pairGlobalLowest(ctx); };
    ctx.upgradeHighestOffsets = function (offsets) {
      var cells = cellsFromOffsets(ctx, offsets), hi = highestLevelIn(ctx, cells);
      if (hi) upgradeLevelCells(ctx, cells, hi);
    };
    ctx.upgradeLevelOffsets = function (offsets, level) { upgradeLevelCells(ctx, cellsFromOffsets(ctx, offsets), level); };
    ctx.removeLevelOffsets = function (offsets, level, method) { removeLevelCells(ctx, cellsFromOffsets(ctx, offsets), level, method); };
    ctx.removeLowestOffsets = function (offsets, method) { removeLowestCells(ctx, cellsFromOffsets(ctx, offsets), method); };
    ctx.removeLowestOuter = function (method) { removeLowestCells(ctx, OUTER, method || 'remove'); };
    ctx.upgradeLowestOffsets = function (offsets) {
      var cells = cellsFromOffsets(ctx, offsets), lo = lowestLevelIn(ctx, cells);
      if (lo) upgradeLevelCells(ctx, cells, lo);
    };
    ctx.lowestOffsets = function (offsets) { return lowestLevelIn(ctx, cellsFromOffsets(ctx, offsets)); };
    ctx.lowestOrthLevel = function () { return lowestLevelIn(ctx, cellsFromOffsets(ctx, ORTH)); };
    ctx.spawnAtBlast = function (level) { return spawnCell(ctx, ctx.blast, level); };
    ctx.outerCells = OUTER.slice();
    ctx.rowTowardBlast = function () { moveTowardBlast(ctx, rowCells(ctx)); };
    ctx.rowColTowardBlast = function () { moveTowardBlast(ctx, rowColCells(ctx)); };
    ctx.orthTowardBlast = function () { moveTowardBlast(ctx, cellsFromOffsets(ctx, ORTH)); };
    ctx.swapOrth = function () { swapOrth(ctx); };
    ctx.shuaihe = function () {
      var start = ctx.events.length;
      ctx.pushOffsets([[-1, 0], [1, 0]], { far: true });
      var count = 0;
      (ctx.state.ring || []).forEach(function (r) { if (r.id === 'shuai') count++; });
      if (!count) return;
      var value = 0;
      for (var i = start; i < ctx.events.length; i++) {
        var e = ctx.events[i];
        if ((e.type === 'move' || e.type === 'merge' || e.type === 'exit') && e.method === 'push') {
          var lv = e.type === 'merge' ? e.fromLevel : e.level;
          if (lv) value += levelFortune(lv);
        }
      }
      if (value > 0) {
        var extra = value * count;
        addScore(ctx, extra);
        ctx.events.push({ type: 'bonus', id: 'shuaihe', amount: extra });
      }
    };
    ctx.rowReverse = function () { reverseRow(ctx); };
    ctx.rowShiftLeft = function () { shiftRowLeft(ctx); };
    ctx.boardShiftRight = function () { shiftBoardRight(ctx); };
    ctx.boardFall = function () { boardFall(ctx); };
    ctx.cornersInward = function () { cornersInward(ctx); };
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
  // 只要格子是空的就能放炮；这一响有没有效果不影响能不能放。
  function shotAllowed() { return true; }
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
    // 有空格就能放；只有棋盘真正全满时才触发熄灯与拿掉中间年兽。
    if (!emptyCells(state.board).length) return crowdPenalty(state, events, state.turn);
    return events;
  }
  function step(state, cell) {
    var events = [];
    if (!isPlaying(state)) { events.push({ type: 'blocked', reason: state.offer ? 'offer' : 'gameover' }); return events; }
    if (typeof cell !== 'number' || cell < 0 || cell >= N || state.board[cell] !== 0) { events.push({ type: 'blocked', reason: 'cell' }); return events; }

    state.allowBlocked = false;
    var shotNo = state.turn + 1;
    var shotsPerStage = shotsPerStageFor(state.ascension);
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
      doubleFlag: doubleThisShot, fortuneGain: 0, totalExits: 0, mainExits: 0, mirrorExits: 0, sweepExits: 0, charmExits: 0,
      effectExits: 0, effectActive: false, mergeCount: 0, seq: 0, shotNo: shotNo, reachBonus: 0, exitAmountTotal: 0
    };
    installOps(ctx);
    events.push({ type: 'shot', cell: cell, crackerId: currentId, effectId: effectId, index: state.index, turn: shotNo });

    /* 2. 当前炮爆炸：本体（连响在单数响再来一次，第二次远一格）→ 镜像 → 响后附魔 → 加分。
       镜像格是否为空按“放炮前”的棋盘判定：地老鼠/十字推等把年兽推进对称格时不会再吞掉镜像。 */
    var mirrorUsed = false;
    var mirrorCell = -1;
    var mirrorOk = false;
    if (has(currentCharms, 'jingxiang') && xOf(cell) !== 2) {
      mirrorCell = cellOf(4 - xOf(cell), yOf(cell));
      mirrorOk = state.board[mirrorCell] === 0;
    }
    var mainCount = 1 + (has(currentCharms, 'lianxiang') ? 1 : 0);
    for (var rep = 0; rep < mainCount; rep++) {
      applyEffect(ctx, effectId, cell, currentCharms, 'main');
    }

    if (mirrorOk) {
      var mirrorCharms = CH.without(currentCharms, ['lianxiang', 'jingxiang']);
      applyEffect(ctx, effectId, mirrorCell, mirrorCharms, 'mirror');
      mirrorUsed = true;
    }

    ctx.source = 'charm'; ctx.charms = currentCharms; ctx.effectActive = false; ctx.reachBonus = 0; ctx.blast = cell;
    if (has(currentCharms, 'shaodai')) ctx.removeLowestOffsets(SURROUND, 'shaodai');
    if (has(currentCharms, 'qubian')) ctx.removeLowestOuter('qubian');
    if (has(currentCharms, 'tuanyuan')) ctx.pairOffsets(SURROUND, 'tuanyuan');
    if (has(currentCharms, 'xuanfeng')) ctx.rotateSurroundTimes(1);
    if (has(currentCharms, 'cuishu')) ctx.upgradeLowestOffsets(SURROUND);
    if (has(currentCharms, 'kaihua') && ctx.totalExits > 0) ctx.pushOffsets(DIAG, { far: true });

    ctx.source = 'main'; ctx.charms = currentCharms; ctx.effectActive = false;
    if (has(currentCharms, 'yasui') && ctx.mainExits >= 2) {
      addScore(ctx, 10); events.push({ type: 'bonus', id: 'yasui', amount: 10 });
    }
    if (has(currentCharms, 'shengcai') && ctx.totalExits > 0) {
      var sc = 3 * ctx.totalExits; addScore(ctx, sc); events.push({ type: 'bonus', id: 'shengcai', amount: sc });
    }
    if (has(currentCharms, 'zhaocai')) { addScore(ctx, 4); events.push({ type: 'bonus', id: 'zhaocai', amount: 4 }); }
    if (has(currentCharms, 'kaimenhong') && shotNo % shotsPerStage === 1) { addScore(ctx, 12); events.push({ type: 'bonus', id: 'kaimenhong', amount: 12 }); }
    if (has(currentCharms, 'yazhou') && shotNo % shotsPerStage === 0) { addScore(ctx, 12); events.push({ type: 'bonus', id: 'yazhou', amount: 12 }); }
    if (has(currentCharms, 'huili') && ctx.mergeCount > 0) {
      // 回礼的 +8 立即结算，即使是本关最后一响也不推迟到下一关。
      addScore(ctx, 8); events.push({ type: 'bonus', id: 'huili', amount: 8 });
    }
    if (has(currentCharms, 'xixi') && ctx.mergeCount > 0 && ctx.exitAmountTotal > 0) {
      var xixiExtra = ctx.exitAmountTotal * 2;
      addScore(ctx, xixiExtra); events.push({ type: 'bonus', id: 'xixi', amount: xixiExtra });
    }
    if (has(currentCharms, 'renqi')) {
      var beasts = 0; for (var bi = 0; bi < N; bi++) if (state.board[bi]) beasts++;
      var rq = Math.floor(beasts / 4);
      if (rq > 0) { addScore(ctx, rq); events.push({ type: 'bonus', id: 'renqi', amount: rq }); }
    }
    if (has(currentCharms, 'pusu')) {
      var shuaiCount = 0;
      (state.ring || []).forEach(function (r) { if (r.id === 'shuai') shuaiCount++; });
      var pusuExtra = ctx.fortuneGain * shuaiCount;
      if (pusuExtra > 0) {
        addScore(ctx, pusuExtra);
        events.push({ type: 'bonus', id: 'pusu', amount: pusuExtra, mult: shuaiCount + 1 });
      }
    }
    events.push({ type: 'gain', amount: ctx.fortuneGain, total: state.score, exits: ctx.totalExits, mainExits: ctx.mainExits, mirrorExits: ctx.mirrorExits });
    state.stats.maxShot = Math.max(state.stats.maxShot || 0, ctx.fortuneGain);
    state.stats.totalExits = (state.stats.totalExits || 0) + ctx.totalExits;

    /* 3. 炮位后移 */
    state.index = (state.index + 1) % state.ring.length;

    /* 4. 在预告格生成下一批；旧预告里可能混有一只 2 级 */
    var oldNext = state.next.slice();
    var oldNextTwo = state.nextTwo || 0;
    var maxSpawn = Math.max(1, Math.min(C.maxLevel, (state.maxMerged || 0) - 2));
    oldNext.forEach(function (target) {
      var spawnAt = -1;
      for (var c = target; c < N; c++) if (state.board[c] === 0) { spawnAt = c; break; }
      if (spawnAt >= 0) {
        var lv = 1 + Math.floor(R.next(state.rng, 'spawn') * maxSpawn);
        if (oldNextTwo > 0) { lv = Math.max(2, lv); oldNextTwo--; }
        state.board[spawnAt] = lv;
        events.push({ type: 'spawn', cell: spawnAt, from: target, level: lv });
      }
    });
    state.nextTwo = 0;

    /* 5. 生成再下一批预告；回礼让本批少来 1 只；第 3 关起每逢 3 的倍数响混入一只 2 级 */
    var upcomingStage = (shotNo % shotsPerStage === 0) ? state.stage + 1 : state.stage;
    var nextCount = Math.max(0, spawnCount(upcomingStage) - (has(currentCharms, 'huili') && ctx.mergeCount > 0 ? 1 : 0));
    state.next = chooseEmpty(state, nextCount);
    if (state.stage >= C.spawnTwoFromStage && shotNo % C.spawnTwoEvery === 0 && state.next.length) state.nextTwo = 1;

    /* 6. 没有空格：熄灯，拿走正中间的怪 */
    if (emptyCells(state.board).length === 0) {
      crowdPenalty(state, events, shotNo);
      if (state.lamps <= 0) return events;
    }

    /* 7. 每 7 响检查本关目标 */
    if (shotNo % shotsPerStage === 0) {
      var gain = state.score - state.stageBase;
      var target = stageGoal(state.stage, state.ascension);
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
        // 灯不再每 5 关恢复（所有进阶 / 普通模式一致）。
        events.push({ type: 'year', year: yearOf(completed), stage: completed, lamps: state.lamps, restored: 0 });
      }
      state.offer = makeOffer(state, completed, false);
      // 奖励阶段 HUD 仍展示刚守住的那一关，而不是跳到下一关。
      state.offer.gain = gain;
      state.offer.target = target;
      events.push({ type: 'offer', offer: state.offer });
    }

    return events;
  }

  function abandon(state) {
    if (!state || state.result) return { ok: false, error: 'already-over' };
    state.offer = null;
    state.allowBlocked = false;
    state.result = {
      reason: 'restart', stage: state.stage, shots: state.turn, fortune: state.score,
      maxShot: (state.stats && state.stats.maxShot) || 0, turns: state.turn, bestStage: state.stage
    };
    return { ok: true, state: state };
  }

  function preview(state, cell) {
    var copy = cloneForStep(state);
    var events = step(copy, cell);
    return { state: copy, events: events };
  }

  /* ---------- 奖励面板 ---------- */
  function applyOffer(state, choiceIndex, targetIndex, charmIndex) {
    if (!state.offer) return { ok: false, error: 'no-offer' };
    var choice = state.offer.choices[choiceIndex];
    if (!choice) return { ok: false, error: 'bad-choice' };
    if (state.offer.banned === choiceIndex) return { ok: false, error: 'banned' };
    if (choice.kind === 'cracker') {
      // 炮串不设上限，新炮永远追加；进阶 2 改的是每关 6 响，不是炮串上限。
      state.ring.push({ id: choice.id, charms: [] });
    } else if (choice.kind === 'charm') {
      if (targetIndex == null || targetIndex < 0 || targetIndex >= state.ring.length) return { ok: false, error: 'need-target' };
      if (!CH.canInstall(state.ring[targetIndex], choice.id)) return { ok: false, error: 'cannot-install' };
      state.ring[targetIndex].charms.push(choice.id);
    } else if (choice.kind === 'delete') {
      if (state.ring.length <= C.ringMin) return { ok: false, error: 'ring-min' };
      if (targetIndex == null || targetIndex < 0 || targetIndex >= state.ring.length) return { ok: false, error: 'need-target' };
      if (!canDeleteRingItem(state.ring[targetIndex])) return { ok: false, error: 'locked' };
      var oldIndex = state.index;
      state.ring.splice(targetIndex, 1);
      if (targetIndex < oldIndex) state.index = oldIndex - 1;
      else if (targetIndex === oldIndex) { if (state.index >= state.ring.length) state.index = 0; }
      if (state.index >= state.ring.length) state.index = 0;
    } else if (choice.kind === 'deleteCharm') {
      if (targetIndex == null || targetIndex < 0 || targetIndex >= state.ring.length) return { ok: false, error: 'need-target' };
      var item = state.ring[targetIndex];
      if (charmIndex == null || charmIndex < 0 || charmIndex >= (item.charms || []).length) return { ok: false, error: 'need-target' };
      item.charms.splice(charmIndex, 1);
    } else return { ok: false, error: 'bad-choice' };
    state.offer = null;
    return { ok: true, state: state, choice: choice };
  }

  function dismantle(state, index) {
    if (!state.offer) return { ok: false, error: 'no-offer' };
    if (state.ring.length <= C.ringMin) return { ok: false, error: 'ring-min' };
    if (index == null || index < 0 || index >= state.ring.length) return { ok: false, error: 'bad-target' };
    if (!canDeleteRingItem(state.ring[index])) return { ok: false, error: 'locked' };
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
    createState: createState, step: step, preview: preview, clone: clone, cloneForStep: cloneForStep, abandon: abandon,
    applyOffer: applyOffer, dismantle: dismantle, skipOffer: skipOffer,
    shotHasEffect: shotHasEffect, shotAllowed: shotAllowed, resolveDeadlock: resolveDeadlock,
    stageGoal: stageGoal, spawnCount: spawnCount, yearOf: yearOf, levelFortune: levelFortune,
    ringMaxFor: ringMaxFor, shotsPerStageFor: shotsPerStageFor, maxLampsFor: maxLampsFor, installedCharmCount: installedCharmCount, deletableRingIndexes: deletableRingIndexes,
    emptyCells: emptyCells, shotsThisStage: shotsThisStage, remainingShots: remainingShots,
    stageGain: stageGain, isPlaying: isPlaying, currentRing: currentRing,
    canInstallCharm: canInstallCharm, offerUsable: offerUsable,
    applyOfferChoice: applyOffer, makeOffer: makeOffer,
    _internals: { pushBeast: pushBeast, pullBeast: pullBeast, slideBeast: slideBeast, shapeOps: shapeOps, linePush: linePush }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.core;
})(typeof globalThis !== 'undefined' ? globalThis : this);
