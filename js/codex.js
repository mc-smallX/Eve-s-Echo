/* 图鉴、成就、彩蛋与本地记录。只读事件列表并推进 meta，不参与规则结算。 */
(function (root) {
  'use strict';
  if (!root.YG) root.YG = {};
  if (!root.YG.config && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.config = require('./config.js');
  if (!root.YG.crackers && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.crackers = require('./crackers.js');
  if (!root.YG.charms && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.charms = require('./charms.js');
  var C = root.YG.config, CR = root.YG.crackers, CH = root.YG.charms;

  var ACH = {
    kaimen: { id: 'kaimen', name: '开门大吉', hint: '第一次让年兽离场。' },
    yijiansandiao: { id: 'yijiansandiao', name: '一箭三雕', hint: '一响让 3 只年兽离场。' },
    mantanghong: { id: 'mantanghong', name: '满堂红', hint: '一响让 6 只年兽离场。' },
    hebao: { id: 'hebao', name: '核爆', hint: '一响让 12 只年兽离场。' },
    yanghu: { id: 'yanghu', name: '养虎为患', hint: '合成出 4 级年兽。' },
    suimo: { id: 'suimo', name: '岁魔现世', hint: '合成出 6 级年兽。' },
    hundun: { id: 'hundun', name: '混沌年', hint: '合成出 7 级年兽。' },
    qingqingbaibai: { id: 'qingqingbaibai', name: '清清白白', hint: '一响后棋盘没有年兽。' },
    qingzhuang: { id: 'qingzhuang', name: '轻装上阵', hint: '只带 2 个炮过第 15 关。' },
    pao20: { id: 'pao20', name: '二十连炮', hint: '炮串达到 20 门并通过一关。' },
    pao100: { id: 'pao100', name: '初试炮火', hint: '累计放 100 响。' },
    baipao: { id: 'baipao', name: '百炮齐鸣', hint: '累计放 1000 响。' },
    pao10000: { id: 'pao10000', name: '万炮齐鸣', hint: '累计放 10000 响。' },
    pao100000: { id: 'pao100000', name: '十万炮齐鸣', hint: '累计放 100000 响。' },
    qianfu: { id: 'qianfu', name: '一响千金', hint: '单次最高福气达到 1000。' },
    shoudaotianliang: { id: 'shoudaotianliang', name: '守到天亮', hint: '过第 15 关。' },
    shoudao30: { id: 'shoudao30', name: '守到岁末', hint: '过第 30 关。' },
    shoudao50: { id: 'shoudao50', name: '守到新岁', hint: '过第 50 关。' },
    bolan: { id: 'bolan', name: '博览群炮', hint: '鞭炮页全部解锁。' }
  };
  var EGGS = {
    yichuanbian: { id: 'yichuanbian', name: '一串鞭', hint: '连点标题 8 次。', msg: '一串鞭从屏幕上垂了下来。' },
    fudao: { id: 'fudao', name: '福到', hint: '在中心格放炮并一次让 4 只年兽离场。', msg: '福到了。' },
    yasuiqian: { id: 'yasuiqian', name: '压岁钱', hint: '福气恰好 88。', msg: '压岁钱落进了袖口。' },
    wufu: { id: 'wufu', name: '五福临门', hint: '炮串里 5 个炮各不相同且过第 15 关。', msg: '五福临门，隐藏祝福已揭开。' },
    shousuideng: { id: 'shousuideng', name: '守岁灯', hint: '今日守岁连续 3 天。', msg: '那盏守岁灯，连续亮了三天。' }
  };

  function createMeta() {
    return {
      seenCrackers: {}, seenCharms: {}, seenLevels: { 1: true },
      achievements: {}, eggs: {},
      crackerUses: {}, charmInstalls: {},
      totalShots: 0, bestStage: 0, bestScore: 0, bestShot: 0, bestRing: [],
      earlyFailStreak: 0, dailyPlayed: [], letterUnlocks: [],
      titleClicks: 0, tutorialStep: 0, tutorialSeen: false, rewardHintSeen: false
    };
  }
  function migrateMeta(m) {
    var out = createMeta();
    var hadRewardHint = !!(m && m.rewardHintSeen !== undefined && m.rewardHintSeen !== null);
    if (m && typeof m === 'object') {
      Object.keys(out).forEach(function (k) { if (m[k] !== undefined && m[k] !== null) out[k] = m[k]; });
      if (!out.seenCrackers) out.seenCrackers = {};
      if (!out.seenCharms) out.seenCharms = {};
      if (!out.seenLevels) out.seenLevels = { 1: true };
      if (!out.achievements) out.achievements = {};
      if (!out.eggs) out.eggs = {};
      if (!out.crackerUses) out.crackerUses = {};
      if (!out.charmInstalls) out.charmInstalls = {};
      if (!Array.isArray(out.dailyPlayed)) out.dailyPlayed = [];
    }
    if (!out.seenLevels[1]) out.seenLevels[1] = true;
    // 旧记录没有这个字段，说明已经玩过，不再补弹第一次四选一的提示。
    if (!hadRewardHint) out.rewardHintSeen = true;
    // 旧记录已有 totalShots 时，把新的累计放炮里程碑补成已达成。
    if (C.shotMilestones) C.shotMilestones.forEach(function (m) {
      if ((out.totalShots || 0) >= m.at) out.achievements[m.id] = true;
    });
    return out;
  }

  function markCracker(meta, id, out) {
    if (!CR.defs[id] || meta.seenCrackers[id]) return;
    meta.seenCrackers[id] = true;
    if (out) out.codex.push({ kind: 'cracker', id: id });
  }
  function markCharm(meta, id, out) {
    if (!CH.defs[id] || meta.seenCharms[id]) return;
    meta.seenCharms[id] = true;
    if (out) out.codex.push({ kind: 'charm', id: id });
  }
  function markLevel(meta, level, out) {
    if (level < 1 || level > C.maxLevel || meta.seenLevels[level]) return;
    meta.seenLevels[level] = true;
    if (out) out.codex.push({ kind: 'beast', id: 'level' + level });
  }
  function markOffer(meta, offer, out) {
    if (!offer || !offer.choices) return;
    offer.choices.forEach(function (c) {
      if (c.kind === 'cracker') markCracker(meta, c.id, out);
      else if (c.kind === 'charm') markCharm(meta, c.id, out);
    });
  }
  function unlockAchievement(meta, id, out) {
    if (!ACH[id] || meta.achievements[id]) return;
    meta.achievements[id] = true;
    if (out) out.achievements.push(id);
  }
  function unlockEgg(meta, id, out) {
    if (!EGGS[id] || meta.eggs[id]) return false;
    meta.eggs[id] = true;
    if (out) out.eggs.push(id);
    return true;
  }
  function blankOut() { return { codex: [], achievements: [], eggs: [], notifications: [] }; }
  function finalize(meta, out) {
    out.codex.forEach(function (x) {
      var name = x.kind === 'cracker' ? CR.defs[x.id].name : (x.kind === 'charm' ? CH.defs[x.id].name : (C.levelNames[parseInt(x.id.replace('level', ''), 10)] || '年兽'));
      out.notifications.push({ kind: 'codex', icon: '图鉴', text: '图鉴解锁：' + name });
    });
    out.achievements.forEach(function (id) { out.notifications.push({ kind: 'achievement', icon: '成就', text: '成就达成：' + ACH[id].name }); });
    out.eggs.forEach(function (id) { out.notifications.push({ kind: 'egg', icon: '彩蛋', text: '彩蛋：' + EGGS[id].name }); });
    return out;
  }

  function markRunState(meta, state, out) {
    // 固定种子、指定进阶或接过来的存档，棋盘上已有的等级也算“见过”。
    (state.board || []).forEach(function (lv) { if (lv) markLevel(meta, lv, out); });
    (state.ring || []).forEach(function (r) {
      markCracker(meta, r.id, out);
      (r.charms || []).forEach(function (id) { markCharm(meta, id, out); });
    });
    if (state.offer) markOffer(meta, state.offer, out);
  }
  function onNewRun(meta, state) {
    var out = blankOut();
    markLevel(meta, 1, out);
    markRunState(meta, state, out);
    if (state.stage > (meta.bestStage || 0)) meta.bestStage = state.stage;
    return finalize(meta, out);
  }
  function adoptRun(meta, state) {
    var out = blankOut();
    markRunState(meta, state, out);
    var prevStage = meta.bestStage || 0, prevScore = meta.bestScore || 0;
    var isBest = state.score > prevScore || state.stage > prevStage;
    if (state.stage > prevStage) meta.bestStage = state.stage;
    if (state.score > prevScore) meta.bestScore = state.score;
    var maxShot = (state.stats && state.stats.maxShot) || 0;
    if (maxShot > (meta.bestShot || 0)) meta.bestShot = maxShot;
    if (isBest) meta.bestRing = (state.ring || []).map(function (r) { return { id: r.id, charms: (r.charms || []).slice() }; });
    return finalize(meta, out);
  }

  function onEvents(meta, state, events) {
    var out = blankOut();
    var shot = events.find(function (e) { return e.type === 'shot'; });
    var exitCount = events.filter(function (e) { return e.type === 'exit'; }).length;
    var gameOver = events.find(function (e) { return e.type === 'gameOver'; });
    events.forEach(function (e) {
      if (e.type === 'shot') {
        meta.totalShots = (meta.totalShots || 0) + 1;
        meta.crackerUses[e.crackerId] = (meta.crackerUses[e.crackerId] || 0) + 1;
      } else if (e.type === 'offer') {
        markOffer(meta, e.offer, out);
      } else if (e.type === 'merge') {
        markLevel(meta, e.level, out);
        if (e.level >= 4) unlockAchievement(meta, 'yanghu', out);
        if (e.level >= 6) unlockAchievement(meta, 'suimo', out);
        if (e.level >= 7) unlockAchievement(meta, 'hundun', out);
      } else if (e.type === 'gain') {
        if (e.amount > (meta.bestShot || 0)) meta.bestShot = e.amount;
      } else if (e.type === 'stageEnd') {
        if (e.stageNow > (meta.bestStage || 0)) meta.bestStage = e.stageNow;
        if (e.stage % C.yearsEvery === 0) {
          var y = e.stage / C.yearsEvery;
          if (meta.letterUnlocks.indexOf(y) < 0) meta.letterUnlocks.push(y);
        }
        if (state.ring && state.ring.length >= 20) unlockAchievement(meta, 'pao20', out);
        if (e.stage >= 30) unlockAchievement(meta, 'shoudao30', out);
        if (e.stage >= 50) unlockAchievement(meta, 'shoudao50', out);
        if (e.stage >= C.stage15) {
          unlockAchievement(meta, 'shoudaotianliang', out);
          if (state.ring && state.ring.length === C.ringMin) unlockAchievement(meta, 'qingzhuang', out);
          if (state.ring) {
            var distinct = {}; state.ring.forEach(function (r) { distinct[r.id] = true; });
            if (Object.keys(distinct).length >= 5) unlockEgg(meta, 'wufu', out);
          }
        }
      } else if (e.type === 'gameOver') {
        // 主动重开只做失败结算和记录，不算“连续两局早败”的追赶奖励。
        if (e.reason !== 'restart') {
          if (state.stage < C.earlyFailBeforeStage) meta.earlyFailStreak = (meta.earlyFailStreak || 0) + 1;
          else meta.earlyFailStreak = 0;
        }
        var isBest = state.score > (meta.bestScore || 0) || state.stage > (meta.bestStage || 0);
        if (state.score > (meta.bestScore || 0)) meta.bestScore = state.score;
        if (state.stage > (meta.bestStage || 0)) meta.bestStage = state.stage;
        if (isBest) meta.bestRing = (state.ring || []).map(function (r) { return { id: r.id, charms: r.charms.slice() }; });
      }
    });
    if (exitCount >= 1) unlockAchievement(meta, 'kaimen', out);
    if (exitCount >= 3) unlockAchievement(meta, 'yijiansandiao', out);
    if (exitCount >= 6) unlockAchievement(meta, 'mantanghong', out);
    if (exitCount >= 12) unlockAchievement(meta, 'hebao', out);
    if ((meta.bestShot || 0) >= 1000) unlockAchievement(meta, 'qianfu', out);
    if (state.board && state.board.every(function (v) { return v === 0; })) unlockAchievement(meta, 'qingqingbaibai', out);
    if (shot && shot.cell === 12 && exitCount >= 4) unlockEgg(meta, 'fudao', out);
    if (state.score === 88) unlockEgg(meta, 'yasuiqian', out);
    if (CR.order.every(function (id) { return meta.seenCrackers[id]; })) unlockAchievement(meta, 'bolan', out);
    if (C.shotMilestones) C.shotMilestones.forEach(function (m) {
      if ((meta.totalShots || 0) >= m.at) unlockAchievement(meta, m.id, out);
    });
    markRunState(meta, state, out);
    return finalize(meta, out);
  }

  function onCharmInstall(meta, id) {
    if (!CH.defs[id]) return;
    meta.charmInstalls[id] = (meta.charmInstalls[id] || 0) + 1;
    if (!meta.seenCharms[id]) meta.seenCharms[id] = true;
  }
  function noteDaily(meta, date) {
    if (!meta.dailyPlayed) meta.dailyPlayed = [];
    if (meta.dailyPlayed.indexOf(date) < 0) meta.dailyPlayed.push(date);
    meta.dailyPlayed.sort();
    if (meta.dailyPlayed.length > 10) meta.dailyPlayed = meta.dailyPlayed.slice(-10);
    var out = blankOut();
    if (meta.dailyPlayed.length >= 3) {
      var a = meta.dailyPlayed.slice(-3);
      var t0 = Date.parse(a[0] + 'T00:00:00Z'), t1 = Date.parse(a[1] + 'T00:00:00Z'), t2 = Date.parse(a[2] + 'T00:00:00Z');
      if (t1 - t0 === 86400000 && t2 - t1 === 86400000 && a[2] === date) unlockEgg(meta, 'shousuideng', out);
    }
    return finalize(meta, out);
  }
  function clickTitle(meta) {
    meta.titleClicks = (meta.titleClicks || 0) + 1;
    var out = blankOut();
    if (meta.titleClicks >= 8) {
      meta.titleClicks = 0;
      unlockEgg(meta, 'yichuanbian', out);
    }
    return finalize(meta, out);
  }
  function progress(meta) {
    return {
      crackers: CR.order.filter(function (id) { return meta.seenCrackers[id]; }).length + '/' + CR.order.length,
      charms: CH.order.filter(function (id) { return meta.seenCharms[id]; }).length + '/' + CH.order.length,
      levels: Object.keys(meta.seenLevels).filter(function (k) { return meta.seenLevels[k]; }).length + '/7',
      achievements: Object.keys(meta.achievements).filter(function (k) { return meta.achievements[k]; }).length + '/' + C.achievements.length,
      eggs: Object.keys(meta.eggs).filter(function (k) { return meta.eggs[k]; }).length + '/5'
    };
  }
  function allSeenCrackers(meta) { return CR.order.every(function (id) { return meta.seenCrackers[id]; }); }

  root.YG = root.YG || {};
  root.YG.codex = {
    ACH: ACH, EGGS: EGGS, createMeta: createMeta, migrateMeta: migrateMeta,
    onNewRun: onNewRun, onEvents: onEvents, adoptRun: adoptRun, onCharmInstall: onCharmInstall,
    noteDaily: noteDaily, clickTitle: clickTitle, unlockEgg: function (meta, id) { var o = blankOut(); unlockEgg(meta, id, o); return finalize(meta, o); },
    markOffer: function (meta, offer) { var o = blankOut(); markOffer(meta, offer, o); return finalize(meta, o); },
    progress: progress, allSeenCrackers: allSeenCrackers,
    levelName: function (level) { return C.levelNames[level] || ('第' + level + '级'); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.codex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
