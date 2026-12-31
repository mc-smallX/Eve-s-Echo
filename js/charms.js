/* 25 种附魔数据表。效果结算由 core.js 调用这里的判定辅助函数。 */
(function (root) {
  'use strict';
  var DEFS = {
    /* ---------- 传说 5 ---------- */
    shaodai: { id: 'shaodai', name: '捎带', rarity: 'legend', rate: 5.3, short: '捎', color: '#ffd38a', desc: '响完赶走身边所有最低级的' },
    yingtui: { id: 'yingtui', name: '硬推', rarity: 'rare', rate: 4.3, short: '硬', color: '#ffb36b', desc: '连挡着的一起推；离场福气减半' },
    tuanyuan: { id: 'tuanyuan', name: '团圆', rarity: 'legend', rate: 4.4, short: '团', color: '#ffe0a3', desc: '响后身边同级的全部两两合成' },
    lianxiang: { id: 'lianxiang', name: '连响', rarity: 'legend', rate: 4, short: '连', color: '#f2c36b', desc: '本炮再响一次' },
    yuanquan: { id: 'yuanquan', name: '远圈', rarity: 'legend', rate: 4, short: '圈', color: '#ffcf7a', desc: '额外作用到外一圈' },

    /* ---------- 稀有 7 ---------- */
    kaihua: { id: 'kaihua', name: '开花', rarity: 'rare', rate: 2.9, short: '开', color: '#ffc27d', desc: '有离场就再推斜角' },
    renqi: { id: 'renqi', name: '人气', rarity: 'rare', rate: 2.6, short: '人', color: '#ffd7a0', desc: '场上每 4 只 +1 福气' },
    xixi: { id: 'xixi', name: '喜上加喜', rarity: 'rare', rate: 2.6, short: '喜', color: '#ffad87', desc: '若本炮合成，推出村获得的分数 ×3' },
    xuanfeng: { id: 'xuanfeng', name: '旋风', rarity: 'rare', rate: 2.4, short: '旋', color: '#9ac6d8', desc: '响后周围八格转一位' },
    chongxiang: { id: 'chongxiang', name: '重响', rarity: 'common', rate: 2.1, short: '重', color: '#e8a25c', desc: '每次推动最多走两格' },
    shengcai: { id: 'shengcai', name: '生财', rarity: 'rare', rate: 2.1, short: '财', color: '#f6d57a', desc: '每赶走一只 +3' },
    qubian: { id: 'qubian', name: '驱边', rarity: 'legend', rate: 2.3, short: '驱', color: '#b7d6ff', desc: '响后赶走外圈所有最低级的' },

    /* ---------- 常见 14 ---------- */
    fuzi: { id: 'fuzi', name: '福字', rarity: 'legend', rate: 1.8, short: '福', color: '#ff8f73', desc: '离场福气翻倍' },
    cuishu: { id: 'cuishu', name: '催熟', rarity: 'legend', rate: 1.8, short: '熟', color: '#ffcf8a', desc: '响后身边所有最低级升一级，并 +4' },
    zhaocai: { id: 'zhaocai', name: '招财', rarity: 'common', rate: 1.4, short: '招', color: '#ffd978', desc: '每响 +2' },
    zhenzhai: { id: 'zhenzhai', name: '镇宅', rarity: 'common', rate: 1.3, short: '镇', color: '#ffbe91', desc: '赶走 2 级以上 +5' },
    huili: { id: 'huili', name: '回礼', rarity: 'common', rate: 1.2, short: '礼', color: '#ffc9a4', desc: '本炮合成过，下批少来 1 只，并 +8 福气（本关最后一响则算下关）' },
    yasui: { id: 'yasui', name: '压岁', rarity: 'common', rate: 1.1, short: '岁', color: '#ff9f8a', desc: '一次赶走 2 只 +10' },
    yuanxiang: { id: 'yuanxiang', name: '远响', rarity: 'common', rate: 1, short: '远', color: '#9dd8d0', desc: '作用距离翻倍' },
    tanchi: { id: 'tanchi', name: '贪吃', rarity: 'legend', rate: 1, short: '贪', color: '#f0c28a', desc: '合成时按原等级的离场福气加分' },
    shenghua: { id: 'shenghua', name: '升华', rarity: 'common', rate: 0.8, short: '华', color: '#ffd89b', desc: '本炮合成时升两级' },
    yazhou: { id: 'yazhou', name: '压轴', rarity: 'common', rate: 0.7, short: '轴', color: '#ffb38a', desc: '若此炮为本关最后一响，则 +12' },
    menkan: { id: 'menkan', name: '门槛', rarity: 'common', rate: 0.7, short: '槛', color: '#d9b7ff', desc: '推到边上的 1 级直接离场' },
    kaimenhong: { id: 'kaimenhong', name: '开门红', rarity: 'common', rate: 0.6, short: '红', color: '#ff8d7a', desc: '若此炮为本关第一响，则 +12' },
    jingxiang: { id: 'jingxiang', name: '镜像', rarity: 'common', rate: 0.4, short: '镜', color: '#c9b8ff', desc: '左右对称空格再响，+4' }
  };

  var ORDER = ['shaodai', 'yingtui', 'tuanyuan', 'lianxiang', 'yuanquan',
    'kaihua', 'renqi', 'xixi', 'xuanfeng', 'chongxiang', 'shengcai', 'qubian',
    'fuzi', 'cuishu', 'zhaocai', 'zhenzhai', 'huili', 'yasui', 'yuanxiang', 'tanchi', 'shenghua', 'yazhou', 'menkan', 'kaimenhong', 'jingxiang'];

  function get(id) { return DEFS[id] || null; }
  function has(list, id) { return !!(list && list.indexOf(id) >= 0); }
  function canInstall(ringItem, id) {
    if (!ringItem || !DEFS[id]) return false;
    return ringItem.charms.length < 2 && ringItem.charms.indexOf(id) < 0;
  }
  function installableAt(ring, index, id) { return canInstall(ring[index], id); }
  function without(charms, ids) { return (charms || []).filter(function (x) { return ids.indexOf(x) < 0; }); }

  root.YG = root.YG || {};
  root.YG.charms = {
    defs: DEFS, order: ORDER, rarityLabel: { common: '常见', rare: '稀有', legend: '传说' },
    get: get, has: has, canInstall: canInstall, installableAt: installableAt, without: without
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.charms;
})(typeof globalThis !== 'undefined' ? globalThis : this);
