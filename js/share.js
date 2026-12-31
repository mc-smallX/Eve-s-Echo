/* 种子与存档码：只负责编解码、校验和人类可读标签；不直接碰界面和本地存储。 */
(function (root) {
  'use strict';
  var YG = root.YG = root.YG || {};
  var C = YG.config, CR = YG.crackers, CH = YG.charms;
  var SAVE_PREFIX = 'YXSS-SAVE-';
  var SEED_PREFIX = 'yxss-seed-';
  var LEGACY_PREFIX = 'LEGACY-';
  var DAILY_CODE = /^DAILY[-\s]*(\d{4})(\d{2})(\d{2})$/i;
  var SEED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function utf8ToB64(text) {
    var bytes = new TextEncoder().encode(String(text));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToUtf8(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function b64uEncode(text) { return utf8ToB64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64uDecode(text) {
    text = String(text || '').replace(/-/g, '+').replace(/_/g, '/');
    while (text.length % 4) text += '=';
    return b64ToUtf8(text);
  }
  function isValidDate(year, month, day) {
    var d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function normalizeSeed(raw) {
    // 旧版种子是单串（含小写、连字符），这里不再改写大小写或删标点，只去掉控制字符并限制长度。
    var s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return Array.from(s).slice(0, 64).join('');
  }
  function newSeedCode() {
    var out = '', arr = null;
    try { if (typeof crypto !== 'undefined' && crypto.getRandomValues) { arr = new Uint32Array(8); crypto.getRandomValues(arr); } } catch (e) {}
    for (var i = 0; i < 6; i++) {
      var n = arr ? arr[i] : Math.floor(Math.random() * 4294967296);
      out += SEED_ALPHABET.charAt(n % SEED_ALPHABET.length);
    }
    return out;
  }
  function makeSeedPair(code) {
    code = normalizeSeed(code);
    if (!code || Array.from(code).length < 2) return null;
    return { code: code, seedSpawn: SEED_PREFIX + code + '-spawn', seedOffer: SEED_PREFIX + code + '-offer' };
  }
  function parseSeed(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return null;
    var shortLegacy = /^L-([A-Za-z0-9]+)-([A-Za-z0-9]+)$/.exec(text);
    if (shortLegacy) {
      return { kind: 'legacy', code: text, seedSpawn: 'yxss-spawn-' + shortLegacy[1], seedOffer: 'yxss-offer-' + shortLegacy[2], label: '旧局种子' };
    }
    var daily = DAILY_CODE.exec(text);
    if (daily) {
      var y = +daily[1], m = +daily[2], d = +daily[3];
      if (!isValidDate(y, m, d)) return null;
      var date = y + '-' + pad2(m) + '-' + pad2(d);
      return { kind: 'daily', date: date, code: 'DAILY-' + y + pad2(m) + pad2(d), label: '每日守岁' };
    }
    if (text.indexOf(LEGACY_PREFIX) === 0 || text.indexOf(LEGACY_PREFIX.toLowerCase()) === 0) {
      try {
        var payload = JSON.parse(b64uDecode(text.slice(LEGACY_PREFIX.length)));
        if (!payload || typeof payload.s !== 'string' || typeof payload.o !== 'string') return null;
        if (!payload.s || !payload.o) return null;
        return { kind: 'legacy', code: text, seedSpawn: payload.s, seedOffer: payload.o, label: '旧局种子' };
      } catch (e) { return null; }
    }
    var pair = makeSeedPair(text);
    if (!pair) return null;
    return { kind: 'seeded', code: pair.code, seedSpawn: pair.seedSpawn, seedOffer: pair.seedOffer, label: '种子' };
  }
  function seedDisplay(run) {
    if (!run) return null;
    if (run.mode === 'daily' && run.date) {
      return { kind: 'daily', code: 'DAILY-' + String(run.date).replace(/-/g, ''), label: '每日守岁' };
    }
    var m = /^yxss-seed-(.+)-spawn$/.exec(run.seedSpawn || '');
    var n = /^yxss-seed-(.+)-offer$/.exec(run.seedOffer || '');
    if (m && n && m[1] === n[1]) return { kind: 'seeded', code: m[1], label: '种子' };
    var lm = /^yxss-spawn-([A-Za-z0-9]+)$/.exec(run.seedSpawn || '');
    var ln = /^yxss-offer-([A-Za-z0-9]+)$/.exec(run.seedOffer || '');
    if (lm && ln) return { kind: 'legacy', code: 'L-' + lm[1] + '-' + ln[1], label: '旧局种子' };
    try {
      var code = LEGACY_PREFIX + b64uEncode(JSON.stringify({ s: String(run.seedSpawn || ''), o: String(run.seedOffer || '') }));
      return { kind: 'legacy', code: code, label: '旧局种子' };
    } catch (e) { return null; }
  }
  function knownCracker(id) { return !!(CR && CR.defs && CR.defs[id]); }
  function knownCharm(id) { return !!(CH && CH.defs && CH.defs[id]); }
  function integer(n, min, max) {
    if (typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n) return false;
    return n >= min && n <= max;
  }
  function cleanRing(ring) {
    if (!Array.isArray(ring) || ring.length < C.ringMin) return null;
    var out = [];
    for (var i = 0; i < ring.length; i++) {
      var item = ring[i];
      if (!item || !knownCracker(item.id) || !Array.isArray(item.charms) || item.charms.length > C.charmsPerCracker) return null;
      var charms = [], seen = {};
      for (var j = 0; j < item.charms.length; j++) {
        var id = item.charms[j];
        if (!knownCharm(id) || seen[id]) return null;
        seen[id] = true; charms.push(id);
      }
      out.push({ id: item.id, charms: charms });
    }
    return out;
  }
  function cleanOffer(offer) {
    if (!offer) return null;
    if (!offer.choices || !Array.isArray(offer.choices) || offer.choices.length !== (C.offer.crackers + C.offer.charms)) return null;
    var choices = [];
    for (var i = 0; i < offer.choices.length; i++) {
      var c = offer.choices[i];
      if (!c || (c.kind !== 'cracker' && c.kind !== 'charm' && c.kind !== 'delete' && c.kind !== 'deleteCharm')) return null;
      if (c.kind === 'delete') { if (c.id !== 'delete') return null; choices.push({ kind: 'delete', id: 'delete' }); }
      else if (c.kind === 'deleteCharm') { if (c.id !== 'deleteCharm') return null; choices.push({ kind: 'deleteCharm', id: 'deleteCharm' }); }
      else if (c.kind === 'cracker' ? !knownCracker(c.id) : !knownCharm(c.id)) return null;
      else choices.push({ kind: c.kind, id: c.id });
    }
    if (!integer(offer.stage, 1, 1000000)) return null;
    var banned = offer.banned == null ? -1 : offer.banned;
    if (banned !== -1 && !integer(banned, 0, choices.length - 1)) return null;
    var out = { choices: choices, stage: offer.stage, bonus: !!offer.bonus, banned: banned };
    if (integer(offer.gain, 0, 100000000)) out.gain = offer.gain;
    if (integer(offer.target, 0, 100000000)) out.target = offer.target;
    return out;
  }
  function cleanResult(result) {
    if (!result) return null;
    if (typeof result.reason !== 'string') return null;
    if (!integer(result.stage, 1, 1000000) || !integer(result.shots, 0, 100000000) || !integer(result.fortune, 0, 100000000) || !integer(result.maxShot, 0, 100000000) || !integer(result.turns, 0, 100000000)) return null;
    return { reason: result.reason, stage: result.stage, shots: result.shots, fortune: result.fortune, maxShot: result.maxShot, turns: result.turns, bestStage: result.stage };
  }
  function cleanRun(run) {
    if (!run || typeof run !== 'object') return null;
    if (run.version !== C.version) return null;
    if (run.ascension != null && !integer(run.ascension, 0, C.ascensionMax)) return null;
    var ascension = run.ascension || 0;
    if (run.maxMerged != null && !integer(run.maxMerged, 0, C.maxLevel)) return null;
    var maxLamps = ascension >= 4 ? C.ascensionLamps : C.maxLamps;
    if (!Array.isArray(run.board) || run.board.length !== C.cellCount) return null;
    for (var b = 0; b < run.board.length; b++) if (!integer(run.board[b], 0, C.maxLevel)) return null;
    if (!Array.isArray(run.next) || run.next.length > C.cellCount) return null;
    for (var n = 0; n < run.next.length; n++) if (!integer(run.next[n], 0, C.cellCount - 1)) return null;
    if (run.nextTwo != null && !integer(run.nextTwo, 0, 1)) return null;
    var ring = cleanRing(run.ring); if (!ring) return null;
    if (!integer(run.index, 0, ring.length - 1)) return null;
    if (!integer(run.turn, 0, 100000000) || !integer(run.stage, 1, 1000000) || !integer(run.stageBase, 0, 100000000) || !integer(run.score, 0, 100000000) || !integer(run.lamps, 0, maxLamps)) return null;
    if (typeof run.seedSpawn !== 'string' || !run.seedSpawn || typeof run.seedOffer !== 'string' || !run.seedOffer) return null;
    if (!run.rng || typeof run.rng.spawn !== 'number' || !isFinite(run.rng.spawn) || typeof run.rng.offer !== 'number' || !isFinite(run.rng.offer)) return null;
    if (run.mode !== 'endless' && run.mode !== 'daily') return null;
    if (run.mode === 'daily' && (typeof run.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(run.date))) return null;
    var offer = cleanOffer(run.offer); if (run.offer && !offer) return null;
    var result = cleanResult(run.result); if (run.result && !result) return null;
    if (run.lastCracker != null && !knownCracker(run.lastCracker)) return null;
    return {
      version: run.version,
      seedSpawn: run.seedSpawn, seedOffer: run.seedOffer,
      rng: { spawn: run.rng.spawn, offer: run.rng.offer },
      mode: run.mode, date: run.date || null, ascension: ascension,
      maxLamps: maxLamps, maxMerged: run.maxMerged || 0,
      board: run.board.slice(), next: run.next.slice(), nextTwo: run.nextTwo ? 1 : 0,
      turn: run.turn, score: run.score, stage: run.stage, stageBase: run.stageBase, lamps: run.lamps,
      ring: ring, index: run.index, lastCracker: run.lastCracker || null, doubleNext: !!run.doubleNext, allowBlocked: !!run.allowBlocked,
      offer: offer, result: result,
      stats: { maxShot: run.stats && integer(run.stats.maxShot, 0, 100000000) ? run.stats.maxShot : 0, totalExits: run.stats && integer(run.stats.totalExits, 0, 100000000) ? run.stats.totalExits : 0 }
    };
  }
  function cleanBestRing(list) {
    var bestRing = [];
    if (Array.isArray(list)) {
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!r || !knownCracker(r.id) || !Array.isArray(r.charms) || r.charms.length > C.charmsPerCracker) continue;
        var clean = [];
        for (var j = 0; j < r.charms.length; j++) if (knownCharm(r.charms[j])) clean.push(r.charms[j]);
        bestRing.push({ id: r.id, charms: clean });
      }
    }
    return bestRing;
  }
  function cleanProgress(p) {
    if (!p || typeof p !== 'object') return null;
    return {
      crackers: typeof p.crackers === 'string' ? p.crackers : '',
      charms: typeof p.charms === 'string' ? p.charms : '',
      levels: typeof p.levels === 'string' ? p.levels : '',
      achievements: typeof p.achievements === 'string' ? p.achievements : '',
      eggs: typeof p.eggs === 'string' ? p.eggs : ''
    };
  }
  function summaryOf(meta) {
    meta = meta || {};
    return {
      bestStage: integer(meta.bestStage, 0, 1000000) ? meta.bestStage : 0,
      bestScore: integer(meta.bestScore, 0, 100000000) ? meta.bestScore : 0,
      bestShot: integer(meta.bestShot, 0, 100000000) ? meta.bestShot : 0,
      totalShots: integer(meta.totalShots, 0, 100000000) ? meta.totalShots : 0,
      bestRing: cleanBestRing(meta.bestRing),
      progress: YG.codex && YG.codex.progress ? YG.codex.progress(meta) : null
    };
  }
  function readSummary(m) {
    m = m || {};
    return {
      bestStage: integer(m.bestStage, 0, 1000000) ? m.bestStage : 0,
      bestScore: integer(m.bestScore, 0, 100000000) ? m.bestScore : 0,
      bestShot: integer(m.bestShot, 0, 100000000) ? m.bestShot : 0,
      totalShots: integer(m.totalShots, 0, 100000000) ? m.totalShots : 0,
      bestRing: cleanBestRing(m.bestRing),
      progress: cleanProgress(m.progress)
    };
  }
  function encodeSave(run, meta) {
    if (!run) return null;
    var clean = cleanRun(run);
    if (!clean) return null;
    try { return SAVE_PREFIX + b64uEncode(JSON.stringify({ v: 1, r: clean, m: summaryOf(meta) })); }
    catch (e) { return null; }
  }
  function decodeSave(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (text.indexOf(SAVE_PREFIX) !== 0) return { ok: false, error: '不是《一响守岁》的存档码' };
    try {
      var payload = JSON.parse(b64uDecode(text.slice(SAVE_PREFIX.length)));
      if (!payload || payload.v !== 1) return { ok: false, error: '存档码版本对不上' };
      var run = cleanRun(payload.r);
      if (!run) return { ok: false, error: '存档内容损坏或来自不兼容版本' };
      return { ok: true, run: run, summary: readSummary(payload.m) };
    } catch (e) { return { ok: false, error: '存档码读不出来' }; }
  }
  YG.share = {
    SAVE_PREFIX: SAVE_PREFIX,
    normalizeSeed: normalizeSeed, newSeedCode: newSeedCode, parseSeed: parseSeed,
    seedDisplay: seedDisplay, makeSeedPair: makeSeedPair,
    cleanRun: cleanRun, summaryOf: summaryOf, readSummary: readSummary, encodeSave: encodeSave, decodeSave: decodeSave
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = YG.share;
})(typeof globalThis !== 'undefined' ? globalThis : this);
