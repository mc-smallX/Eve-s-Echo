/* 本地存档：带版本号；读写失败不阻断游戏；版本不兼容时返回明确错误。 */
(function (root) {
  'use strict';
  if (!root.YG) root.YG = {};
  if (!root.YG.core && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.core = require('./core.js');
  if (!root.YG.codex && typeof module !== 'undefined' && module.exports && typeof require === 'function') root.YG.codex = require('./codex.js');
  var STORAGE_KEY = 'yixiang_shousui_save';
  var SAVE_VERSION = 1;

  function defaultSettings() { return { lang: 'zh', sound: true, reducedMotion: false, animSpeed: 'fast' }; }
  function emptyRun() { return null; }
  function migrate(data) {
    if (!data || typeof data !== 'object') return null;
    // 早期未写版本号的存档按第一版结构读；以后新增版本时在这里逐级补齐。
    if (data.v == null || data.v === 0) data.v = 1;
    if (data.v === SAVE_VERSION) {
      if (!data.settings || typeof data.settings !== 'object') data.settings = defaultSettings();
      return data;
    }
    return null;
  }
  function saveGame(app, storage) {
    try {
      storage = storage || root.localStorage;
      if (!storage) return { ok: false, error: 'no-storage' };
      var payload = {
        v: SAVE_VERSION,
        run: app && app.run ? app.run : emptyRun(),
        meta: app && app.meta ? app.meta : null,
        settings: app && app.settings ? app.settings : defaultSettings(),
        screen: app && app.screen ? app.screen : 'home'
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return { ok: true };
    } catch (e) { return { ok: false, error: 'write-failed' }; }
  }
  function loadGame(storage) {
    try {
      storage = storage || root.localStorage;
      if (!storage) return { ok: false, error: 'no-storage' };
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return { ok: true, run: null, meta: null, settings: defaultSettings(), screen: 'home', empty: true };
      var data;
      try { data = JSON.parse(raw); } catch (e) { return { ok: false, error: 'corrupt' }; }
      if (!data || typeof data !== 'object') return { ok: false, error: 'corrupt' };
      var migrated = migrate(data);
      if (!migrated) return { ok: false, error: 'incompatible-version', version: data.v };
      if (migrated.run) {
        var r = migrated.run;
        if (!Array.isArray(r.board) || r.board.length !== 25 || !Array.isArray(r.ring) || r.ring.length < 2) return { ok: false, error: 'corrupt-run' };
        // 旧本地存档里已删除的炮/附魔先摘掉，避免界面读到不存在的定义。
        if (root.YG.crackers && root.YG.crackers.defs) {
          r.ring = r.ring.filter(function (item) { return !!(item && root.YG.crackers.defs[item.id]); });
          while (r.ring.length < root.YG.config.ringMin) r.ring.push({ id: 'shuai', charms: [] });
          if (!(r.index >= 0 && r.index < r.ring.length)) r.index = 0;
          if (r.lastCracker && !root.YG.crackers.defs[r.lastCracker]) r.lastCracker = 'shuai';
        }
        if (root.YG.charms && root.YG.charms.defs) {
          r.ring.forEach(function (item) {
            if (item && Array.isArray(item.charms)) {
              item.charms = item.charms.filter(function (id) { return !!(id && root.YG.charms.defs[id]); }).slice(0, 2);
            }
          });
          // 正在等待领取的旧奖励若包含已删除内容，就放掉这次奖励，避免卡在空白的四选一。
          if (r.offer && Array.isArray(r.offer.choices)) {
            var pendingOk = r.offer.choices.every(function (c) {
              if (!c) return false;
              if (c.kind === 'cracker') return !!(root.YG.crackers && root.YG.crackers.defs[c.id]);
              if (c.kind === 'charm') return !!(root.YG.charms && root.YG.charms.defs[c.id]);
              return true;
            });
            if (!pendingOk) r.offer = null;
          }
        }
        // 新规则已应用到旧本地局；补齐字段并在内存中升级 run 的版本，保证之后导出的存档码仍能被接收。
        if (root.YG.config) {
          if (r.ascension == null) r.ascension = 0;
          if (r.maxMerged == null) r.maxMerged = 0;
          r.maxLamps = (r.ascension >= 4) ? root.YG.config.ascensionLamps : root.YG.config.maxLamps;
          if (r.nextTwo == null) r.nextTwo = 0;
          if (r.version !== root.YG.config.version) r.version = root.YG.config.version;
        }
      }
      return { ok: true, run: migrated.run || null, meta: migrated.meta || null, settings: migrated.settings || defaultSettings(), screen: migrated.screen || 'home', version: migrated.v };
    } catch (e) { return { ok: false, error: 'read-failed' }; }
  }
  function clearGame(storage) {
    try { (storage || root.localStorage).removeItem(STORAGE_KEY); return { ok: true }; } catch (e) { return { ok: false, error: 'clear-failed' }; }
  }
  root.YG = root.YG || {};
  root.YG.save = { STORAGE_KEY: STORAGE_KEY, SAVE_VERSION: SAVE_VERSION, defaultSettings: defaultSettings, saveGame: saveGame, loadGame: loadGame, clearGame: clearGame, migrate: migrate };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YG.save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
