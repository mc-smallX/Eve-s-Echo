/* 附魔数据表。效果结算由 core.js 调用这里的判定辅助函数。 */
(function (root) {
  'use strict';
  var DEFS = {
    chongxiang: { id: 'chongxiang', name: '重响', rarity: 'rare', rate: 45, short: '重', color: '#e8a25c', desc: '每次推动最多走两格', note: '实测时装 1 个' },
    lianxiang: { id: 'lianxiang', name: '连响', rarity: 'common', rate: 28, short: '连', color: '#f2c36b', desc: '本炮再响一次' },
    yuanxiang: { id: 'yuanxiang', name: '远响', rarity: 'common', rate: 12, short: '远', color: '#9dd8d0', desc: '形状类炮的作用点距离翻倍，拉动类不受影响', note: '实测时装 1 个' },
    kuoquan: { id: 'kuoquan', name: '扩圈', rarity: 'legend', rate: 18, short: '扩', color: '#ffcf7a', desc: '原作用点之外再加两倍距离的点；代价：下一批多来 2 只', note: '实测时装 1 个' },
    yingtui: { id: 'yingtui', name: '硬推', rarity: 'legend', rate: 63, short: '硬', color: '#ffb36b', desc: '被不同级挡住时连前面一起推；代价：本炮离场福气减半', note: '实测时装 1 个' },
    saowei: { id: 'saowei', name: '扫尾', rarity: 'rare', rate: 55, short: '扫', color: '#b7d6ff', desc: '响完后格号最小的 1 级年兽离场' },
    tanchi: { id: 'tanchi', name: '贪吃', rarity: 'common', rate: 43, short: '贪', color: '#f0c28a', desc: '本炮促成合成时，立得被合成年兽的原等级离场福气' },
    fuzi: { id: 'fuzi', name: '福字', rarity: 'common', rate: 17, short: '福', color: '#ff8f73', desc: '本炮离场福气翻倍' },
    shengcai: { id: 'shengcai', name: '生财', rarity: 'common', rate: 25, short: '财', color: '#f6d57a', desc: '本炮每赶走一只额外 +2' },
    yasui: { id: 'yasui', name: '压岁', rarity: 'common', rate: 28, short: '岁', color: '#ff9f8a', desc: '本炮一次赶走至少 2 只，额外 +8' },
    jieli: { id: 'jieli', name: '借力', rarity: 'common', rate: 25, short: '借', color: '#a9c9ff', desc: '本响没赶走任何年兽，下一响离场福气翻倍' },
    jingxiang: { id: 'jingxiang', name: '镜像', rarity: 'rare', rate: 22, short: '镜', color: '#c9b8ff', desc: '左右对称的空格再响一次（不带连响和镜像）；中列无效' }
  };
  var ORDER = ['chongxiang', 'lianxiang', 'yuanxiang', 'kuoquan', 'yingtui', 'saowei', 'tanchi', 'fuzi', 'shengcai', 'yasui', 'jieli', 'jingxiang'];
  var RARITY_LABEL = { common: '常见', rare: '稀有', legend: '传说' };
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
    defs: DEFS, order: ORDER, rarityLabel: RARITY_LABEL,
    get: get, has: has, canInstall: canInstall, installableAt: installableAt, without: without
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.charms;
})(typeof globalThis !== 'undefined' ? globalThis : this);
