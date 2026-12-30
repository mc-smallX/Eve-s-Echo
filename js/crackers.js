/* 18 种鞭炮的数据表与效果函数。新增鞭炮只改这里。 */
(function (root) {
  'use strict';
  var ORTH = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  var DIAG = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  var SURROUND = ORTH.concat(DIAG);
  var DIST2 = [[0, -2], [2, 0], [0, 2], [-2, 0], [2, 2], [-2, 2], [-2, -2], [2, -2]];

  function push(ctx, offsets, opts) { ctx.pushOffsets(offsets, opts || {}); }

  var DEFS = {
    shuai: {
      id: 'shuai', name: '摔炮', rarity: 'common', rate: 17, short: '摔', glyph: '摔', color: '#f0a05a',
      desc: '推上下左右',
      run: function (ctx) { push(ctx, ORTH, { far: true }); }
    },
    bee: {
      id: 'bee', name: '小蜜蜂', rarity: 'common', rate: 30, short: '蜂', glyph: '蜂', color: '#f1c84b',
      desc: '推四个斜角',
      run: function (ctx) { push(ctx, DIAG, { far: true }); }
    },
    dadihong: {
      id: 'dadihong', name: '大地红', rarity: 'rare', rate: 43, short: '红', glyph: '红', color: '#e75a4d',
      desc: '爆点所在行，向两边推，从远到近结算',
      run: function (ctx) { ctx.linePush('row'); }
    },
    chuantianhou: {
      id: 'chuantianhou', name: '窜天猴', rarity: 'rare', rate: 47, short: '猴', glyph: '猴', color: '#ff8b4d',
      desc: '爆点所在列，向上下推',
      run: function (ctx) { ctx.linePush('col'); }
    },
    ertijiao: {
      id: 'ertijiao', name: '二踢脚', rarity: 'common', rate: 17, short: '二', glyph: '二', color: '#ffb361',
      desc: '摔炮连响两次',
      run: function (ctx) { push(ctx, ORTH, { far: true }); push(ctx, ORTH, { far: true }); }
    },
    lihua: {
      id: 'lihua', name: '礼花盒', rarity: 'rare', rate: 58, short: '盒', glyph: '盒', color: '#f6c65b',
      desc: '推周围八格',
      run: function (ctx) { push(ctx, SURROUND, { far: true }); }
    },
    xiannv: {
      id: 'xiannv', name: '仙女棒', rarity: 'common', rate: 17, short: '棒', glyph: '棒', color: '#ffd37a',
      desc: '先把隔一格的上下左右拉近，再推相邻四格',
      run: function (ctx) {
        var pulls = [[0, -2], [2, 0], [0, 2], [-2, 0]];
        ctx.pullOffsets(pulls, { far: false, expand: true });
        ctx.pushOffsets(ORTH, { far: false, expand: true });
      }
    },
    laoshu: {
      id: 'laoshu', name: '地老鼠', rarity: 'common', rate: 23, short: '鼠', glyph: '鼠', color: '#d8a15c',
      desc: '周围八格顺时针转一位，再推上下左右',
      run: function (ctx) { ctx.rotateSurround(); push(ctx, ORTH, { far: true }); }
    },
    sifang: {
      id: 'sifang', name: '四方箭', rarity: 'common', rate: 13, short: '箭', glyph: '箭', color: '#a8c7e8',
      desc: '四个方向各推最近的一只',
      run: function (ctx) { ctx.nearestPush(); }
    },
    xuanfeng: {
      id: 'xuanfeng', name: '旋风腿', rarity: 'rare', rate: 47, short: '旋', glyph: '旋', color: '#9ac6d8',
      desc: '相邻四只一路滑到被挡住或出村',
      run: function (ctx) { ctx.slideOffsets(ORTH, { far: true }); }
    },
    zhentian: {
      id: 'zhentian', name: '震天雷', rarity: 'rare', rate: 27, short: '雷', glyph: '雷', color: '#c5a6ff',
      desc: '相邻四格的 1 级年兽直接离场',
      run: function (ctx) { ctx.removeL1Offsets(ORTH, { far: true }); }
    },
    juba: {
      id: 'juba', name: '聚宝炮', rarity: 'common', rate: 7, short: '宝', glyph: '宝', color: '#e8b84f',
      desc: '每个方向距离 2–4 的年兽向爆点拉一步，再推相邻四格',
      run: function (ctx) {
        var pulls = [];
        for (var d = 0; d < 4; d++) for (var k = 2; k <= 4; k++) pulls.push([ORTH[d][0] * k, ORTH[d][1] * k]);
        ctx.pullOffsets(pulls, { far: false, expand: true });
        ctx.pushOffsets(ORTH, { far: false, expand: true });
      }
    },
    lianhuan: {
      id: 'lianhuan', name: '连环炮', rarity: 'rare', rate: 43, short: '链', glyph: '链', color: '#ef9b57',
      desc: '推上下左右；若有年兽离场，再推四斜角',
      run: function (ctx) {
        ctx.pushOffsets(ORTH, { far: true });
        if (ctx.effectExits > 0) ctx.pushOffsets(DIAG, { far: true });
      }
    },
    jinchan: {
      id: 'jinchan', name: '金蟾炮', rarity: 'rare', rate: 18, short: '蟾', glyph: '蟾', color: '#f5d268',
      desc: '相邻四格的 1 级升为 2 级，再推周围八格',
      run: function (ctx) {
        ctx.promoteOffsets(ORTH, { far: true });
        ctx.pushOffsets(SURROUND, { far: true });
      }
    },
    zouma: {
      id: 'zouma', name: '走马灯', rarity: 'legend', rate: 60, short: '灯', glyph: '灯', color: '#ffd889',
      desc: '棋盘外圈顺时针转一位，再推周围八格',
      run: function (ctx) { ctx.rotateOuter(); ctx.pushOffsets(SURROUND, { far: true }); }
    },
    chongtian: {
      id: 'chongtian', name: '冲天雷', rarity: 'rare', rate: 43, short: '冲', glyph: '冲', color: '#ffa960',
      desc: '距离两格的八个点向外推',
      run: function (ctx) { ctx.pushOffsets(DIST2, { far: true }); }
    },
    manxing: {
      id: 'manxing', name: '满天星', rarity: 'legend', rate: 53, short: '星', glyph: '星', color: '#ffe7a3',
      desc: '最上排向上推、最下排向下推',
      run: function (ctx) { ctx.pushTopBottom(); }
    },
    yingzi: {
      id: 'yingzi', name: '影子炮', rarity: 'legend', rate: 17, short: '影', glyph: '影', color: '#b5a6ff',
      desc: '重放上一个非影子炮的效果，用本炮的附魔；开局默认摔炮',
      run: function () { /* core substitutes last non-shadow effect */ }
    }
  };
  var ORDER = ['shuai', 'bee', 'dadihong', 'chuantianhou', 'ertijiao', 'lihua', 'xiannv', 'laoshu', 'sifang', 'xuanfeng', 'zhentian', 'juba', 'lianhuan', 'jinchan', 'zouma', 'chongtian', 'manxing', 'yingzi'];
  var RARITY_LABEL = { common: '常见', rare: '稀有', legend: '传说' };
  function get(id) { return DEFS[id] || null; }
  function shapeOffsetsFor(id) {
    switch (id) {
      case 'shuai': case 'ertijiao': return ORTH.slice();
      case 'bee': return DIAG.slice();
      case 'lihua': return SURROUND.slice();
      case 'xiannv': return [[0, -2], [2, 0], [0, 2], [-2, 0]];
      case 'juba': { var a = []; for (var d = 0; d < 4; d++) for (var k = 2; k <= 4; k++) a.push([ORTH[d][0] * k, ORTH[d][1] * k]); return a; }
      case 'xuanfeng': case 'zhentian': case 'jinchan': return ORTH.slice();
      case 'chongtian': return DIST2.slice();
      default: return [];
    }
  }
  root.YG = root.YG || {};
  root.YG.crackers = { defs: DEFS, order: ORDER, rarityLabel: RARITY_LABEL, get: get, ORTH: ORTH, DIAG: DIAG, SURROUND: SURROUND, DIST2: DIST2, shapeOffsetsFor: shapeOffsetsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.crackers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
