/* 30 种鞭炮的数据表与效果函数。新增鞭炮只改这里。 */
(function (root) {
  'use strict';
  var ORTH = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  var DIAG = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  var SURROUND = ORTH.concat(DIAG);
  var DIST2 = [[0, -2], [2, 0], [0, 2], [-2, 0], [2, 2], [-2, 2], [-2, -2], [2, -2]];
  var DIST2O = [[0, -2], [2, 0], [0, 2], [-2, 0]];

  function push(ctx, offsets, opts) { ctx.pushOffsets(offsets, opts || {}); }

  var DEFS = {
    /* ---------- 传说 7 ---------- */
    tiaowa: {
      id: 'tiaowa', name: '跳蛙炮', rarity: 'rare', rate: 6.1, short: '蛙', glyph: '蛙', color: '#ffd978',
      desc: '上下左右四只沿原方向跳两格；跳出边界离场，同级落点合成',
      run: function (ctx) { ctx.jumpOffsets(ORTH, 2); }
    },
    ertijiao: {
      id: 'ertijiao', name: '二踢脚', rarity: 'rare', rate: 5.4, short: '二', glyph: '二', color: '#ffb361',
      desc: '先推隔一格的四只，再推上下左右四只',
      run: function (ctx) { push(ctx, DIST2O, { far: true }); push(ctx, ORTH, { far: true }); }
    },
    lihua: {
      id: 'lihua', name: '礼花盒', rarity: 'rare', rate: 5.2, short: '盒', glyph: '盒', color: '#f6c65b',
      desc: '推周围八格',
      run: function (ctx) { push(ctx, SURROUND, { far: true }); }
    },
    shenglong: {
      id: 'shenglong', name: '升龙炮', rarity: 'legend', rate: 5, short: '升', glyph: '升', color: '#ffe39a',
      desc: '周围八格所有最高级升一级，再推八格',
      run: function (ctx) { ctx.upgradeHighestOffsets(SURROUND); push(ctx, SURROUND, { far: true }); }
    },
    jinchan: {
      id: 'jinchan', name: '金蟾炮', rarity: 'legend', rate: 4.4, short: '蟾', glyph: '蟾', color: '#f5d268',
      desc: '周围八格所有最低级升一级，再推八格',
      run: function (ctx) { ctx.upgradeLowestOffsets(SURROUND); push(ctx, SURROUND, { far: true }); }
    },
    lianliankan: {
      id: 'lianliankan', name: '连连看', rarity: 'legend', rate: 3.6, short: '连', glyph: '连', color: '#ffcf8a',
      desc: '全场最低的同级全部两两合成，不推',
      run: function (ctx) { ctx.pairGlobalLowest(); }
    },
    zouma: {
      id: 'zouma', name: '走马灯', rarity: 'legend', rate: 5, short: '灯', glyph: '灯', color: '#ffd889',
      desc: '外圈顺时针转一位，再推十字',
      run: function (ctx) { ctx.rotateOuter(); push(ctx, ORTH, { far: true }); }
    },
    laoshu: {
      id: 'laoshu', name: '地老鼠', rarity: 'rare', rate: 4.5, short: '鼠', glyph: '鼠', color: '#ffcf7a',
      desc: '周围八格顺时针转一位，再推十字',
      run: function (ctx) { ctx.rotateSurround(); push(ctx, ORTH, { far: true }); }
    },

    /* ---------- 稀有 12 ---------- */
    juyi: {
      id: 'juyi', name: '聚义炮', rarity: 'legend', rate: 3.1, short: '义', glyph: '义', color: '#ffd27a',
      desc: '周围八格同级全部两两合成',
      run: function (ctx) { ctx.pairOffsets(SURROUND, 'juyi'); }
    },
    duiduipeng: {
      id: 'duiduipeng', name: '对对碰', rarity: 'rare', rate: 3.1, short: '碰', glyph: '碰', color: '#ffbb7d',
      desc: '上下左右四只往爆点挤，再推四斜角',
      run: function (ctx) { ctx.orthTowardBlast(); push(ctx, DIAG, { far: true }); }
    },
    shuaihe: {
      id: 'shuaihe', name: '摔炮盒', rarity: 'rare', rate: 3.2, short: '盒', glyph: '盒', color: '#f0a05a',
      desc: '左右相邻各向外推一格；炮串里每有一门摔炮，按被推动年兽的等级额外获得一次离场福气',
      run: function (ctx) { ctx.shuaihe(); }
    },
    dongfeng: {
      id: 'dongfeng', name: '东风', rarity: 'legend', rate: 2.9, short: '东', glyph: '东', color: '#bde7df',
      desc: '全盘右移一格，最右列赶出边界',
      run: function (ctx) { ctx.boardShiftRight(); }
    },
    longjuanfeng: {
      id: 'longjuanfeng', name: '龙卷风', rarity: 'common', rate: 2.9, short: '卷', glyph: '卷', color: '#a9d8e8',
      desc: '周围八格转四位',
      run: function (ctx) { ctx.rotateSurroundTimes(4); }
    },
    lianhuan: {
      id: 'lianhuan', name: '连环炮', rarity: 'common', rate: 2.4, short: '链', glyph: '链', color: '#ef9b57',
      desc: '推十字；本响有离场再推四斜角',
      run: function (ctx) {
        push(ctx, ORTH, { far: true });
        if (ctx.effectExits > 0) push(ctx, DIAG, { far: true });
      }
    },
    qiankun: {
      id: 'qiankun', name: '乾坤挪', rarity: 'common', rate: 2.1, short: '挪', glyph: '挪', color: '#c7b5ff',
      desc: '上下互换、左右互换，再推十字',
      run: function (ctx) { ctx.swapOrth(); push(ctx, ORTH, { far: true }); }
    },
    qianjinzhui: {
      id: 'qianjinzhui', name: '千斤坠', rarity: 'legend', rate: 1.9, short: '坠', glyph: '坠', color: '#c7a9ff',
      desc: '全盘下落一格，最下排不动；从下往上判定，下落中同级合并',
      run: function (ctx) { ctx.boardFall(); }
    },
    zhentian: {
      id: 'zhentian', name: '震天雷', rarity: 'rare', rate: 1.6, short: '雷', glyph: '雷', color: '#c5a6ff',
      desc: '周围八格所有 1 级离场，再推四斜角',
      run: function (ctx) { ctx.removeLevelOffsets(SURROUND, 1, 'remove'); push(ctx, DIAG, { far: true }); }
    },
    xuanfeng: {
      id: 'xuanfeng', name: '旋风腿', rarity: 'rare', rate: 1.5, short: '旋', glyph: '旋', color: '#9ac6d8',
      desc: '上下左右四只一路滑到被挡住或赶出边界',
      run: function (ctx) { ctx.slideOffsets(ORTH, { far: true }); }
    },
    chongtian: {
      id: 'chongtian', name: '冲天雷', rarity: 'rare', rate: 1.4, short: '冲', glyph: '冲', color: '#ffa960',
      desc: '推距离两格的八个点',
      run: function (ctx) { push(ctx, DIST2, { far: true }); }
    },
    manxing: {
      id: 'manxing', name: '满天星', rarity: 'rare', rate: 1.2, short: '星', glyph: '星', color: '#ffe7a3',
      desc: '只把最上排往上赶出边界',
      run: function (ctx) { ctx.pushTop(); }
    },

    /* ---------- 常见 11 ---------- */
    shuai: {
      id: 'shuai', name: '摔炮', rarity: 'common', rate: 0.2, short: '摔', glyph: '摔', color: '#f0a05a',
      desc: '推十字',
      run: function (ctx) { push(ctx, ORTH, { far: true }); }
    },
    bee: {
      id: 'bee', name: '小蜜蜂', rarity: 'common', rate: 0.3, short: '蜂', glyph: '蜂', color: '#f1c84b',
      desc: '推四个斜角',
      run: function (ctx) { push(ctx, DIAG, { far: true }); }
    },
    dadihong: {
      id: 'dadihong', name: '大地红', rarity: 'common', rate: 0.5, short: '红', glyph: '红', color: '#e75a4d',
      desc: '整行向两边推，从远到近结算',
      run: function (ctx) { ctx.linePush('row'); }
    },
    chuantianhou: {
      id: 'chuantianhou', name: '窜天猴', rarity: 'common', rate: 0.6, short: '猴', glyph: '猴', color: '#ff8b4d',
      desc: '整列向上下推，从远到近结算',
      run: function (ctx) { ctx.linePush('col'); }
    },
    xiannv: {
      id: 'xiannv', name: '仙女棒', rarity: 'common', rate: 0.4, short: '棒', glyph: '棒', color: '#ffd37a',
      desc: '拉近隔一格的四只，再推十字',
      run: function (ctx) {
        var pulls = [[0, -2], [2, 0], [0, 2], [-2, 0]];
        ctx.pullOffsets(pulls, { expand: true });
        ctx.pushOffsets(ORTH, { expand: true });
      }
    },
    juba: {
      id: 'juba', name: '聚宝炮', rarity: 'common', rate: 0.1, short: '宝', glyph: '宝', color: '#e8b84f',
      desc: '距离 2–4 的年兽向爆点拉一步，再推十字',
      run: function (ctx) {
        var pulls = [];
        for (var d = 0; d < 4; d++) for (var k = 2; k <= 4; k++) pulls.push([ORTH[d][0] * k, ORTH[d][1] * k]);
        ctx.pullOffsets(pulls, { expand: true });
        ctx.pushOffsets(ORTH, { expand: true });
      }
    },
    sifang: {
      id: 'sifang', name: '四方箭', rarity: 'common', rate: 0.2, short: '箭', glyph: '箭', color: '#a8c7e8',
      desc: '四向各推最近一只',
      run: function (ctx) { ctx.nearestPush(); }
    },
    hezhang: {
      id: 'hezhang', name: '合掌炮', rarity: 'common', rate: 0.3, short: '掌', glyph: '掌', color: '#ffc79a',
      desc: '爆点这行向爆点滑拢，再推斜角',
      run: function (ctx) { ctx.rowTowardBlast(); push(ctx, DIAG, { far: true }); }
    },
    yingzi: {
      id: 'yingzi', name: '影子炮', rarity: 'rare', rate: 0.5, short: '影', glyph: '影', color: '#b5a6ff',
      desc: '复制上一个炮的效果，用本炮的附魔；开局默认摔炮',
      run: function () { /* core substitutes last non-shadow effect */ }
    },
    fenshen: {
      id: 'fenshen', name: '分身炮', rarity: 'rare', rate: -2, short: '分', glyph: '分', color: '#c9b8ff',
      desc: '推十字，爆点生出一只年兽，等级同周围八格最低级',
      run: function (ctx) {
        var lv = ctx.lowestOffsets(SURROUND);
        ctx.pushOffsets(ORTH, { far: true });
        if (lv) ctx.spawnAtBlast(lv);
      }
    },
    /* 进阶 5 专用的空炮：不进奖励池，也不进 30 门图鉴。 */
    kong: {
      id: 'kong', name: '空炮', rarity: 'common', rate: 0, short: '空', glyph: '空', color: '#8b96a3',
      desc: '空炮：放不出火，也不能删除',
      run: function () { /* no effect */ }
    }
  };

  var ORDER = ['tiaowa', 'ertijiao', 'lihua', 'shenglong', 'jinchan', 'lianliankan', 'zouma', 'laoshu',
    'juyi', 'duiduipeng', 'shuaihe', 'dongfeng', 'longjuanfeng', 'lianhuan', 'qiankun', 'qianjinzhui', 'zhentian', 'xuanfeng', 'chongtian', 'manxing',
    'shuai', 'bee', 'dadihong', 'chuantianhou', 'xiannv', 'juba', 'sifang', 'hezhang', 'yingzi', 'fenshen'];

  function shapeOffsetsFor(id) {
    switch (id) {
      case 'shuai': case 'ertijiao': case 'tiaowa': case 'jinchan': case 'shenglong': case 'zouma': case 'laoshu':
      case 'longjuanfeng': case 'qiankun': case 'zhentian': case 'xuanfeng': case 'hezhang': case 'fenshen': return ORTH.slice();
      case 'bee': return DIAG.slice();
      case 'lihua': case 'juyi': return SURROUND.slice();
      case 'xiannv': return [[0, -2], [2, 0], [0, 2], [-2, 0]];
      case 'juba': { var a = []; for (var d = 0; d < 4; d++) for (var k = 2; k <= 4; k++) a.push([ORTH[d][0] * k, ORTH[d][1] * k]); return a; }
      case 'chongtian': case 'qianjinzhui': return DIST2.slice();
      default: return [];
    }
  }

  root.YG = root.YG || {};
  root.YG.crackers = { defs: DEFS, order: ORDER, rarityLabel: { common: '常见', rare: '稀有', legend: '传说' }, get: function (id) { return DEFS[id] || null; }, ORTH: ORTH, DIAG: DIAG, SURROUND: SURROUND, DIST2: DIST2, shapeOffsetsFor: shapeOffsetsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.crackers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
