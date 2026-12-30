/* 两条可存档的随机序列：spawn（年兽落点）与 offer（奖励选项）。 */
(function (root) {
  'use strict';
  function hashString(str) {
    str = String(str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 16; h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }
  function initial(seedSpawn, seedOffer) {
    return { spawn: hashString(seedSpawn + '|spawn'), offer: hashString(seedOffer + '|offer') };
  }
  function next(rng, which) {
    which = which || 'spawn';
    var s = ((rng[which] || 0) + 0x6D2B79F5) >>> 0;
    rng[which] = s;
    var t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function int(rng, which, n) {
    if (!n || n <= 1) return 0;
    return Math.floor(next(rng, which) * n);
  }
  function shuffle(rng, which, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = int(rng, which, i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function weightedPick(rng, which, items) {
    var total = 0, i;
    for (i = 0; i < items.length; i++) total += items[i].weight;
    var roll = next(rng, which) * total;
    for (i = 0; i < items.length; i++) {
      roll -= items[i].weight;
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  }
  function newSeeds(prefix) {
    prefix = prefix || 'yxss';
    return { spawn: prefix + '-spawn-' + Math.random().toString(36).slice(2, 10), offer: prefix + '-offer-' + Math.random().toString(36).slice(2, 10) };
  }
  root.YG = root.YG || {};
  root.YG.rng = { hashString: hashString, initial: initial, next: next, int: int, shuffle: shuffle, weightedPick: weightedPick, newSeeds: newSeeds };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.rng;
})(typeof globalThis !== 'undefined' ? globalThis : this);
