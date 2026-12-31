/* 《一响守岁》界面层。只调用 core / codex / save / fx / sound；不在这里写规则。 */
(function () {
  'use strict';
  var YG = window.YG;
  var C = YG.config, G = YG.core, CR = YG.crackers, CH = YG.charms, CDX = YG.codex, SV = YG.save, SH = YG.share, LET = YG.letter, FX = YG.fx, SND = YG.sound;
  var $ = function (s) { return document.querySelector(s); };
  var S = {
    screen: 'home', run: null, meta: CDX.createMeta(), settings: SV.defaultSettings(),
    mode: 'idle', preview: null, pendingChoice: null, animBase: null, animCtl: null,
    phaseSkip: null, pendingOut: null, queuedCell: null, rewardGuardUntil: 0, ringDrag: null, ringDragUntil: 0, startChoice: null,
    codexTab: 'crackers', saveTab: 'seed', backFrom: 'home', letterFrom: 'home', codexFrom: 'home',
    recipient: '', loadError: null, animFinishing: false, fastForward: false,
    inputLockUntil: 0, suppressRingUntil: 0, confirmCallback: null, userGestured: false, tutorialAskOpen: false, rewardPick: null, guestSave: null, levelUpCells: null,
    ascension: 0, seedAscension: null,
    recommendKey: '', recommendCell: -1, phaseTimer: null, phaseRemaining: null, phaseStarted: 0,
    phaseResume: null, fireworksCtl: null
  };
  var noticeQueue = [], noticeBusy = false;
  var reduceSystem = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function todayBeijing() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(Date.now() + 8 * 3600000); return d.toISOString().slice(0, 10); }
  }
  function dateCN(date) { if (!date) return ''; var p = String(date).split('-'); return p[0] + '年' + Number(p[1]) + '月' + Number(p[2]) + '日'; }
  function recipientFromURL() {
    try { var s = new URLSearchParams(location.search).get('to') || ''; return Array.from(String(s).trim()).slice(0, 12).join(''); }
    catch (e) { return ''; }
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  var CRACKER_ART = {
    shuai: 'fc-shuai.svg', bee: 'fc-bee.svg', dadihong: 'fc-string.svg', chuantianhou: 'fc-rocket.svg',
    ertijiao: 'fc-double.svg', lihua: 'fc-gift.svg', xiannv: 'fc-sparkler.svg', laoshu: 'fc-laoshu.svg',
    sifang: 'fc-sifang.svg', xuanfeng: 'fc-xuanfeng.svg', zhentian: 'fc-zhentian.svg', juba: 'fc-juba.svg',
    lianhuan: 'fc-lianhuan.svg', jinchan: 'fc-jinchan.svg', zouma: 'fc-zouma.svg', chongtian: 'fc-chongtian.svg',
    manxing: 'fc-manxing.svg', yingzi: 'fc-yingzi.svg',
    tiaowa: 'fc-rocket.svg', shenglong: 'fc-chongtian.svg', lianliankan: 'fc-string.svg',
    juyi: 'fc-lianhuan.svg', duiduipeng: 'fc-double.svg', dongfeng: 'fc-sparkler.svg', longjuanfeng: 'fc-xuanfeng.svg',
    qiankun: 'fc-sifang.svg', qianjinzhui: 'fc-zhentian.svg', hezhang: 'fc-double.svg', fenshen: 'fc-yingzi.svg'
  };
  function crackerIcon(id) {
    var d = CR.defs[id]; if (!d) return '';
    var file = CRACKER_ART[id] || 'fc-shuai.svg';
    return '<span class="cracker-icon" style="--cc:' + d.color + '" aria-hidden="true"><img src="assets/art/' + file + '" alt="" draggable="false"></span>';
  }
  function charmIcon(id) {
    var d = CH.defs[id]; if (!d) return '';
    return '<span class="charm-icon" style="--cc:' + d.color + '" aria-hidden="true">' + esc(d.short) + '</span>';
  }
  function beastHTML(level, cls) {
    return '<span class="beast lv' + level + ' ' + (cls || '') + '" aria-label="' + esc(CDX.levelName(level)) + '，' + level + '级">' +
      '<span class="beast-bg"></span><img src="assets/art/nian.svg" alt="" draggable="false">' +
      '<b class="beast-num">' + level + '</b></span>';
  }
  function pawHTML() {
    return '<span class="paw" aria-hidden="true"><svg viewBox="0 0 40 40"><ellipse cx="20" cy="27" rx="8" ry="7"/><ellipse cx="9" cy="15" rx="4" ry="5"/><ellipse cx="19" cy="10" rx="4" ry="5"/><ellipse cx="29" cy="14" rx="4" ry="5"/><ellipse cx="34" cy="24" rx="3" ry="4"/></svg></span>';
  }
  function lampsHTML(n, max) {
    var s = '';
    max = max || C.maxLamps;
    for (var i = 0; i < max; i++) s += '<span class="lamp ' + (i < n ? 'lit' : 'off') + '"><img src="assets/art/lantern.svg" alt=""></span>';
    return s;
  }
  var ASCENSION_NAMES = ['普通', '进阶 1', '进阶 2', '进阶 3', '进阶 4', '进阶 5'];
  var ASCENSION_DESC = [
    '分数 4n，每关 7 响、3 盏灯；炮串无上限。',
    '目标分数 +50%（6n），每关 7 响、3 盏灯。',
    '高进阶含低进阶；每关改成 6 响。',
    '高进阶含低进阶；每次四选一随机封禁 1 张。',
    '高进阶含低进阶；灯只有 1 盏。',
    '高进阶含低进阶；初始最后一门摔炮变为空炮，且空炮不能删除。'
  ];
  function ascensionLabel(a) { return ASCENSION_NAMES[a || 0] || '普通'; }
  function rarityLabel(kind, id) { var d = kind === 'cracker' ? CR.defs[id] : CH.defs[id]; return CR.rarityLabel[d.rarity] || d.rarity; }
  function rarityClass(kind, id) { var d = kind === 'cracker' ? CR.defs[id] : CH.defs[id]; return d.rarity; }

  /* ---------- 作用范围示意 ---------- */
  function rangeMatrix(id) {
    id = id === 'yingzi' ? 'shuai' : id;
    var m = new Array(25).fill(''); m[12] = 'center';
    function at(x, y, cls) { if (x >= 0 && x < 5 && y >= 0 && y < 5) m[y * 5 + x] = cls; }
    function offsets(list, cls) { list.forEach(function (o) { at(2 + o[0], 2 + o[1], cls); }); }
    if (id === 'dadihong') { for (var x = 0; x < 5; x++) if (x !== 2) at(x, 2, 'a'); }
    else if (id === 'chuantianhou') { for (var y = 0; y < 5; y++) if (y !== 2) at(2, y, 'a'); }
    else if (id === 'sifang') { offsets([[0, -1], [1, 0], [0, 1], [-1, 0]], 'b'); }
    else if (id === 'manxing') { for (var i = 0; i < 5; i++) at(i, 0, 'a'); }
    else if (id === 'zouma') {
      [0, 1, 2, 3, 4, 9, 14, 19, 24, 23, 22, 21, 20, 15, 10, 5].forEach(function (c) { m[c] = 'c'; }); m[12] = 'center';
      offsets(CR.ORTH, 'a');
    } else if (id === 'duiduipeng' || id === 'zhentian') {
      offsets(CR.ORTH, 'b'); offsets(CR.DIAG, 'a');
    } else if (id === 'longjuanfeng') {
      offsets(CR.SURROUND, 'c');
    } else if (id === 'hezhang') {
      for (var hx = 0; hx < 5; hx++) if (hx !== 2) at(hx, 2, 'b');
      offsets(CR.DIAG, 'a');
    } else if (id === 'ertijiao') {
      offsets([[0, -2], [2, 0], [0, 2], [-2, 0]], 'b'); offsets(CR.ORTH, 'a');
    } else if (id === 'shenglong') {
      offsets(CR.ORTH, 'b'); offsets(CR.SURROUND, 'a');
    } else if (id === 'juyi') {
      offsets(CR.SURROUND, 'a');
    } else if (id === 'laoshu') {
      offsets([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]], 'c');
      offsets(CR.ORTH, 'a');
    } else if (id === 'xiannv') {
      offsets([[0, -2], [2, 0], [0, 2], [-2, 0]], 'b');
      offsets(CR.ORTH, 'a');
    } else if (id === 'juba') {
      var pulls = []; for (var d = 0; d < 4; d++) for (var k = 2; k <= 4; k++) pulls.push([CR.ORTH[d][0] * k, CR.ORTH[d][1] * k]);
      offsets(pulls, 'b'); offsets(CR.ORTH, 'a');
    } else if (id === 'jinchan') {
      offsets(CR.SURROUND, 'a'); offsets(CR.ORTH, 'b');
    } else if (id === 'lianhuan') { offsets(CR.ORTH, 'a'); offsets(CR.DIAG, 'b'); }
    else if (id === 'chongtian') offsets(CR.DIST2, 'a');
    else {
      var list = CR.shapeOffsetsFor(id);
      if (list.length) offsets(list, 'a');
    }
    return m;
  }
  function miniRange(id) {
    var m = rangeMatrix(id), s = '<span class="mini-range" aria-hidden="true">';
    m.forEach(function (c) { s += '<i class="' + c + '"></i>'; });
    return s + '</span>';
  }
  function rangeGrid(id) {
    var m = rangeMatrix(id), s = '<div class="range-grid range-anim" aria-label="作用范围示意">';
    m.forEach(function (c, i) { s += '<i class="' + c + '"' + (i === 12 ? ' title="放炮点"' : '') + '>' + (i === 12 ? '炮' : '') + '</i>'; });
    return s + '</div>';
  }

  /* ---------- 存档/读取 ---------- */
  function saveApp() {
    SV.saveGame({ run: S.run, meta: S.meta, settings: S.settings, screen: S.screen });
  }
  function animSpeedDef(id) {
    var list = C.animSpeeds || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list.length ? list[list.length - 1] : { id: 'fast', name: '快', mult: 1 };
  }
  function animSpeedMult() { return animSpeedDef(S.settings.animSpeed).mult || 1; }
  function applyAnimSpeed() {
    var def = animSpeedDef(S.settings.animSpeed);
    S.settings.animSpeed = def.id;
    FX.setSpeed(def.mult || 1);
    document.documentElement.style.setProperty('--anim-speed', String(def.mult || 1));
    document.body.dataset.animSpeed = def.id;
    document.querySelectorAll('[data-action="openAnimSettings"]').forEach(function (el) {
      el.setAttribute('aria-label', '动画速度：' + def.name);
      if (el.id === 'speedBtn') el.title = '动画速度：' + def.name;
    });
  }
  function openAnimSettings() {
    var cur = animSpeedDef(S.settings.animSpeed);
    openModal('<h2>动画速度</h2>' +
      '<p>当前是「' + esc(cur.name) + '」。快是原速（最快）；调慢会同时放慢每响动画、过关提示和过年烟花，不影响出牌和结算。</p>' +
      '<div class="anim-options">' + (C.animSpeeds || []).map(function (a) {
        return '<button type="button" class="asc-btn' + (a.id === cur.id ? ' active' : '') + '" data-action="setAnimSpeed" data-anim-speed="' + a.id + '">' + esc(a.name) + '</button>';
      }).join('') + '</div>' +
      '<div class="modal-actions"><button type="button" class="btn primary" data-action="closeModal">知道了</button></div>');
  }
  function applyReduceMotion() {
    reduceSystem = false;
    try { reduceSystem = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    document.body.classList.toggle('reduce-motion', reduceSystem || !!S.settings.reducedMotion);
  }
  function normalizeScreen() {
    if (S.screen === 'home' || S.screen === 'letter' || S.screen === 'codex') return;
    if (!S.run) { S.screen = 'home'; return; }
    if (S.run.result) { S.screen = 'end'; return; }
    if (S.screen === 'end') { S.screen = 'game'; }
    if (S.screen !== 'game') S.screen = 'game';
  }
  function modeForGame() {
    if (!S.run) return 'idle';
    if (S.run.result) return 'gameover';
    if (S.run.offer) return 'reward';
    return 'idle';
  }
  function boot() {
    S.recipient = recipientFromURL();
    var loaded = SV.loadGame();
    if (loaded.ok) {
      if (loaded.meta) S.meta = CDX.migrateMeta(loaded.meta);
      if (loaded.settings) S.settings = Object.assign(SV.defaultSettings(), loaded.settings);
      S.run = loaded.run || null;
      S.ascension = (S.run && S.run.ascension) || 0;
      S.screen = loaded.screen || 'home';
    } else {
      S.loadError = loaded.error;
      S.screen = 'home';
    }
    normalizeScreen();
    var bootDead = [];
    if (S.screen === 'game') {
      S.mode = modeForGame();
      S.rewardGuardUntil = (S.run && S.run.offer) ? Date.now() + C.durations.rewardGuardMs : 0;
      bootDead = settleDeadlock();
    }
    SND.setMuted(!S.settings.sound);
    applyReduceMotion(); applyAnimSpeed();
    bindEvents();
    render();
    announceDeadlock(bootDead);
    if (S.loadError && (S.loadError === 'corrupt' || S.loadError === 'incompatible-version' || S.loadError === 'corrupt-run')) {
      toast('存档读不了，已为你开一局新的');
      startRun('endless', null);
    } else if (S.loadError) {
      toast('无法读取本地记录，本次仍可游玩');
    }
    setTimeout(takeSeedFromURL, 0);
  }

  /* ---------- 随机/推荐 ---------- */
  function recommendCell(state) {
    if (!state || state.offer || state.result) return -1;
    var key = [state.turn, state.stage, state.score, state.board.join(''), state.ring.map(function (r) { return r.id + ':' + r.charms.join('+'); }).join(',')].join('|');
    if (S.recommendKey === key) return S.recommendCell;
    var empties = G.emptyCells(state.board), best = -1, bestScore = -Infinity;
    for (var i = 0; i < empties.length; i++) {
      var p = G.preview(state, empties[i]);
      var gain = 0, exits = 0, merges = 0, lamps = 0, over = 0;
      p.events.forEach(function (e) {
        if (e.type === 'gain') gain = e.amount;
        else if (e.type === 'exit') exits++;
        else if (e.type === 'merge') merges++;
        else if (e.type === 'lampLost') lamps++;
        else if (e.type === 'gameOver') over++;
      });
      var val = gain * 100 + exits * 8 + merges * 3 - lamps * 500 - over * 5000;
      if (val > bestScore) { bestScore = val; best = empties[i]; }
    }
    S.recommendKey = key; S.recommendCell = best;
    return best;
  }

  /* ---------- 全局消息 ---------- */
  function mergeOut(a, b) {
    var o = { codex: [], achievements: [], eggs: [], notifications: [] };
    [a, b].forEach(function (x) { if (!x) return; o.codex = o.codex.concat(x.codex || []); o.achievements = o.achievements.concat(x.achievements || []); o.eggs = o.eggs.concat(x.eggs || []); o.notifications = o.notifications.concat(x.notifications || []); });
    return o;
  }
  function toast(text, ms) {
    var host = document.getElementById('toastRoot'); if (!host) return;
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
    host.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 1800);
  }
  function queueNotice(n) { if (!n) return; noticeQueue.push(n); pumpNotice(); }
  function pumpNotice() {
    if (noticeBusy || !noticeQueue.length) return;
    noticeBusy = true;
    var n = noticeQueue.shift();
    var el = document.createElement('div'); el.className = 'notice';
    var b = document.createElement('b'); b.textContent = n.icon || '守'; el.appendChild(b);
    el.appendChild(document.createTextNode(n.text || ''));
    document.getElementById('noticeRoot').appendChild(el);
    SND.play('unlock');
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      noticeBusy = false; pumpNotice();
    }, C.durations.toastMs);
  }
  function handleOut(out) {
    if (!out) return;
    (out.notifications || []).forEach(queueNotice);
    var eggs = out.eggs || [];
    if (eggs.indexOf('fudao') >= 0) FX.dropFu();
    if (eggs.indexOf('yasuiqian') >= 0) FX.redPackets();
    if (eggs.indexOf('wufu') >= 0) FX.hiddenBlessing(LET.hiddenBlessing);
    if (eggs.indexOf('yichuanbian') >= 0) FX.hangFirecrackers();
    if (eggs.indexOf('shousuideng') >= 0) toast('守岁灯记住了你。信末多了一段附言。', 2300);
  }

  /* ---------- 模态框 ---------- */
  function openModal(html) {
    var root = document.getElementById('modalRoot');
    root.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    root.classList.add('open');
  }
  function closeModal() {
    var root = document.getElementById('modalRoot');
    root.classList.remove('open'); root.innerHTML = '';
    S.confirmCallback = null; S.tutorialAskOpen = false; S.rewardPick = null;
  }
  function openConfirm(title, text, cb, extraHtml) {
    S.confirmCallback = cb;
    openModal('<h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' + (extraHtml || '') + '<div class="modal-actions"><button type="button" class="btn ghost" data-action="closeModal">再想想</button><button type="button" class="btn primary" data-action="confirmYes">确定</button></div>');
  }
  function ascensionSelectHTML(id, selected) {
    selected = clamp(parseInt(selected, 10) || 0, 0, C.ascensionMax);
    return '<label class="save-field seed-asc-field"><span>这次开局的进阶</span><select id="' + id + '" class="save-input save-select">' +
      ASCENSION_NAMES.map(function (name, i) { return '<option value="' + i + '"' + (i === selected ? ' selected' : '') + '>' + esc(name) + ' · ' + esc(ASCENSION_DESC[i]) + '</option>'; }).join('') +
      '</select></label>';
  }
  function openHelp() {
    var replay = (S.run && !S.run.result)
      ? '<button type="button" class="btn ghost" data-action="replayTutorial">回对局，带我上手</button>'
      : '<button type="button" class="btn ghost" data-action="startTutorial">开一局新手引导</button>';
    openModal('<h2>怎么守岁</h2>' +
      '<p>点一个空格放炮，推开、撞开或合成年兽。再点同一个空格，或点底部“确认放炮”，才会真正放出去。</p>' +
      '<h3>五格棋盘</h3><p>普通每关 7 响，进阶 2 起每关改成 6 响。每过一关从四张牌里选一样：炮、附魔，也可能出现随机的拆炮或拆附魔；也可以直接跳过。炮串不设上限、新炮总是追加；拆到最少两门。</p>' +
      '<h3>过关与灯</h3><p>每一关结束时，本关新增福气要达到 <b>4×关数</b>（进阶 1 起再 +50%），没有上限。没达到熄一盏灯。普通模式 3 盏灯，进阶 4 起只有 1 盏。灯全灭，就结束这一夜。</p>' +
      '<h3>合成与福气</h3><p>同级年兽相撞会合到下一级；<b>合成加的福气等于升级后那只年兽的推出分数</b>（如 1+1 合 2 级 +4，2+2 合 3 级 +16）。本局合成过 <b>2+n 级</b>年兽后，新来的年兽会在 <b>1–n 级</b>里随机（种子决定）；最高七级“混沌年”。离场福气按等级依次是 1、4、16、64、256、1024、4096。</p>' +
      '<h3>进阶</h3><p>开局可选普通或进阶 1–5，高进阶包含低进阶：进阶 1 目标分数 +50%；进阶 2 每关 6 响；进阶 3 每次四选一随机封禁 1 张；进阶 4 只有 1 盏灯；进阶 5 初始最后一门摔炮变成空炮，且空炮不能删除。</p>' +
      '<h3>附魔</h3><p>每门炮最多两个附魔，同名不叠。顶部与炮串旁的彩色小珠就是已装附魔。<b>点按</b>炮串上的炮查看效果；奖励卡也先点开看效果，再按确认按钮。选目标时，再点一次已选中的目标也会确认。</p>' +
      '<h3>空格被挡</h3><p>如果这一响只是部分方向被挡，仍然可以放，预览会标出 ×；如果整响会被完全挡住、什么都不会发生，那个空格点下去会提示原因并禁止放炮。所有空格都被挡住时，会熄一盏灯，然后放行这些被挡的格子；棋盘全是年兽时，会熄一盏灯并拿走正中间的怪。</p>' +
      '<div class="modal-actions">' + replay + '<button type="button" class="btn primary" data-action="closeModal">知道了</button></div>');
  }
  function tutorialAskHTML() {
    return '<div class="tutorial-modal tutorial-ask">' +
      '<div class="tutorial-kicker">第一次守岁</div>' +
      '<div class="tutorial-head"><div><h2>先问一句</h2><p>你是第一次玩，还是老手？</p></div>' +
      '<div class="tutorial-monsters" aria-hidden="true"><img src="assets/art/nian.svg" alt=""><img src="assets/art/xi.svg" alt=""></div></div>' +
      '<p class="ask-lead">新手不用先背规则：我带你放第一响、看炮串，再把推、攒福气、过关和三盏灯、附魔都走一遍。老手直接开局，之后不再自动弹引导。</p>' +
      '<div class="modal-actions"><button type="button" class="btn ghost" data-action="tutorialVeteran">我是老手，直接开始</button>' +
      '<button type="button" class="btn primary" data-action="tutorialNew">我是新手，带我上手</button></div>' +
      '</div>';
  }
  function showTutorialAsk() {
    if (S.tutorialAskOpen) return;
    S.tutorialAskOpen = true;
    SND.play('click');
    openModal(tutorialAskHTML());
  }
  function chooseTutorialNew() {
    S.tutorialAskOpen = false;
    S.meta.tutorialSeen = true;
    S.meta.tutorialStep = 0;
    S.meta.rewardHintSeen = false;
    SND.play('click');
    saveApp();
    closeModal();
    render();
  }
  function chooseTutorialVeteran() {
    S.meta.tutorialSeen = true;
    S.meta.tutorialStep = 5;
    S.meta.rewardHintSeen = true;
    S.tutorialAskOpen = false;
    saveApp();
    closeModal();
    render();
    toast('老手，直接开始。想再看，点「规则」→「回对局，带我上手」。', 1800);
  }
  function startTutorial() {
    if (!S.run || S.run.result) {
      openStartPicker('endless', { tutorial: true, title: '新手引导', confirm: '开始新手引导' });
      return;
    }
    closeModal();
    S.meta.tutorialSeen = true;
    S.meta.tutorialStep = 0;
    S.meta.rewardHintSeen = false;
    S.preview = null; S.pendingChoice = null;
    S.screen = 'game'; S.mode = modeForGame();
    saveApp(); render();
  }
  function replayTutorial() {
    if (!S.run || S.run.result) { closeModal(); toast('先开一局，才能跟着上手。', 1400); return; }
    S.meta.tutorialSeen = true;
    S.meta.tutorialStep = 0;
    S.meta.rewardHintSeen = false;
    S.preview = null; S.pendingChoice = null;
    S.screen = 'game';
    S.mode = modeForGame();
    S.rewardGuardUntil = S.run.offer ? Date.now() + C.durations.rewardGuardMs : 0;
    closeModal();
    saveApp();
    render();
    toast('跟着发光的地方走一遍。', 1500);
  }
  function skipTutorial() {
    S.meta.tutorialSeen = true;
    S.meta.tutorialStep = 5;
    S.meta.rewardHintSeen = true;
    saveApp();
    render();
    toast('直接来。规则随时在右上角「规则」。', 1600);
  }
  function tutorialNext() {
    var step = S.meta.tutorialStep || 0;
    if (!S.meta.tutorialSeen || step < 2 || step >= 5) return;
    // 强制引导只教到“过关与灯”；附魔留到第一次奖励时再出现，避免一次讲完。
    S.meta.tutorialStep = step === 3 ? 5 : step + 1;
    saveApp();
    render();
    if (S.meta.tutorialStep >= 5) toast('上手完成。想过关，先攒够本关福气。', 1800);
  }
  function coachHTML(tut, hasPreview) {
    if (tut >= 5) return '';
    var title, text, actions;
    if (tut === 0) {
      title = '上手 · 守第一响';
      text = hasPreview ? '预览出来了。再点同一格，或按底部「确认放炮」，才会真的放出去。' : '本关先攒够目标福气。点发光的空格，先看预览；还不会立刻放炮。';
      actions = '<button type="button" class="coach-skip" data-action="skipTutorial">跳过</button>';
    } else if (tut === 1) {
      title = '上手 · 看炮串';
      text = '点发光的炮串，看看这门炮的作用范围和附魔。';
      actions = '<button type="button" class="coach-skip" data-action="skipTutorial">跳过</button>';
    } else if (tut === 2) {
      title = '上手 · 怎么推与攒福气';
      text = '炮按自己的形状推或拉年兽；同级相撞会合到下一级，不同级会挡住。合成加的福气等于升级后那只年兽的推出分数；把年兽推出村子、合成更大或升阶，也都能攒福气。';
      actions = '<button type="button" class="coach-skip" data-action="skipTutorial">跳过</button><button type="button" class="coach-skip coach-next" data-action="tutorialNext">下一步</button>';
    } else if (tut === 3) {
      title = '上手 · 过关与三盏灯';
      text = '普通每关 7 响，进阶 2 起每关 6 响；本关新增福气要达到 4×关数。没达到熄一盏灯，灯全灭才结束。看顶部“本关福气”和目标，随时知道离过关还差多少。';
      actions = '<button type="button" class="coach-skip" data-action="skipTutorial">跳过</button><button type="button" class="coach-skip coach-next" data-action="tutorialNext">知道了</button>';
    } else {
      title = '上手 · 附魔';
      text = '过关奖励里会出现附魔：选附魔，再选一门炮装上；点炮串能看效果。拆炮会连炮上的附魔一起拆掉，奖励里也可能出现只拆一个附魔的牌。';
      actions = '<button type="button" class="coach-skip" data-action="skipTutorial">跳过</button><button type="button" class="coach-skip coach-next" data-action="tutorialNext">知道了</button>';
    }
    return '<div class="tutorial-hint coach"><div><b>' + title + '</b><span>' + text + '</span></div>' +
      '<div class="coach-actions">' + actions + '</div></div>';
  }
  function maybeShowTutorial() {
    if (S.meta.tutorialSeen) return;
    if (S.screen !== 'game' || !S.run || S.run.result) return;
    if (S.run.turn !== 0 || S.run.offer || S.mode !== 'idle') return;
    var root = document.getElementById('modalRoot');
    if (root && root.classList.contains('open')) return;
    showTutorialAsk();
  }
  /* ---------- 种子与存档 ---------- */
  function seedLabelOf(parsed) {
    if (!parsed) return '';
    if (parsed.kind === 'daily') return '每日守岁 · ' + parsed.date;
    if (parsed.kind === 'legacy') return '旧局种子';
    return '种子 ' + parsed.code;
  }
  function seedLink(code, ascension) {
    try {
      var u = new URL(location.href);
      u.searchParams.set('seed', code);
      if (ascension) u.searchParams.set('asc', String(ascension));
      else u.searchParams.delete('asc');
      u.hash = '';
      return u.toString();
    } catch (e) { return location.href; }
  }
  function copyText(text, okMessage) {
    function done(ok) { toast(ok ? (okMessage || '已复制。') : '复制不了，请手动选中文字。', 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function startSeedParsed(parsed, ascension) {
    closeModal();
    if (parsed.kind === 'daily') startRun('daily', parsed.date, null, ascension);
    else startRun('endless', null, parsed, ascension);
  }
  function requestSeedRun(raw, alreadyParsed, ascension) {
    var parsed = alreadyParsed || SH.parseSeed(raw);
    if (!parsed) { toast('种子至少 2 个字符，最多 64 个；旧种子码可以更长。', 1800); return; }
    var asc = ascension == null ? (S.seedAscension == null ? S.ascension : S.seedAscension) : ascension;
    asc = clamp(parseInt(asc, 10) || 0, 0, C.ascensionMax);
    S.seedAscension = asc;
    var label = seedLabelOf(parsed);
    if (S.run && !S.run.result) {
      openConfirm('用这个种子开一局？', '将用「' + label + '」以「' + ascensionLabel(asc) + '」重新开局。当前这一局会被放下，本地记录图鉴会保留。', function () { startSeedParsed(parsed, asc); });
    } else startSeedParsed(parsed, asc);
  }
  function takeSeedFromURL() {
    var raw = null, url = null;
    try {
      url = new URL(location.href);
      raw = url.searchParams.get('seed');
      if (!raw) return;
      url.searchParams.delete('seed');
      // 种子链接里的 asc 是分享者的进阶；旧链接没有 asc 时默认普通。
      var ascParam = url.searchParams.get('asc');
      url.searchParams.delete('asc');
      try { history.replaceState(null, '', url.toString()); } catch (e) {}
    } catch (e) { return; }
    var parsed = SH.parseSeed(raw);
    if (!parsed) { toast('这个种子读不出来。', 1800); return; }
    var asc = clamp(parseInt(ascParam, 10) || 0, 0, C.ascensionMax);
    S.seedAscension = asc;
    var label = seedLabelOf(parsed);
    openConfirm('收到一个种子', '要用「' + label + '」开一局吗？可以在下面换进阶。' + (S.run && !S.run.result ? '当前这一局会被放下，本地记录图鉴会保留。' : ''), function () { startSeedParsed(parsed, S.seedAscension); }, ascensionSelectHTML('seedAscension', asc));
  }
  function openSaveModal(tab) {
    if (tab) S.saveTab = tab;
    else if (!S.saveTab) S.saveTab = 'seed';
    SND.play('click');
    openModal(saveModalHTML());
  }
  function saveModalHTML() {
    var tab = S.saveTab || 'seed';
    var tabs = [['seed', '本局种子'], ['view', '看别人'], ['mine', '我的存档码']];
    var tabsHtml = '<div class="save-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="save-tab ' + (tab === t[0] ? 'active' : '') + '" data-action="saveTab" data-save-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    var body = '';
    if (tab === 'seed') {
      var display = SH.seedDisplay(S.run);
      var current = display
        ? '<div class="save-current"><span class="save-label">' + esc(display.label) + '</span><code class="save-seed-code">' + esc(display.code) + '</code></div>' +
          '<div class="save-buttons"><button type="button" class="btn small" data-action="copySeed">复制种子</button><button type="button" class="btn small" data-action="copySeedLink">复制种子链接</button></div>'
        : '<div class="save-empty">还没有正在进行的局。输一个种子，或开始守岁后再来分享。</div>';
      var seedAsc = (S.seedAscension != null ? S.seedAscension : (S.ascension || 0));
      body = '<h3>本局种子</h3>' + current +
        '<h3>用种子开局</h3>' +
        '<label class="save-field"><span>输入种子（普通最多 64 字符；旧种子和旧长码直接粘贴）</span><input id="seedInput" class="save-input" maxlength="128" autocomplete="off" spellcheck="false" placeholder="例如 XINGFU、旧种子或 L- 开头的旧码"></label>' +
        ascensionSelectHTML('seedAscension', seedAsc) +
        '<button type="button" class="btn primary wide" data-action="seedSubmit">用这个种子开一局</button>' +
        '<div class="save-note">一个种子同时决定年兽落点和随机出现的选项；种子本身不带进阶，在这里选这次开局的进阶。复制出的种子链接会带上当前进阶。每日守岁也可以输 <code>DAILY-20270205</code> 这样的一天。</div>';
    } else if (tab === 'view') {
      body = '<h3>查看别人的存档</h3>' +
        '<p class="save-lead">把朋友复制的存档码粘在这里，先看他的这一局。查看不会动你的本地记录。</p>' +
        '<textarea id="importSaveCode" class="save-code-area" rows="5" spellcheck="false" placeholder="YXSS-SAVE-..."></textarea>' +
        '<button type="button" class="btn primary wide" data-action="viewSave">查看这一局</button>' +
        '<div class="save-note">看完可以只关掉；也可以把这一局接到自己的本地继续守。</div>';
    } else {
      var code = S.run ? SH.encodeSave(S.run, S.meta) : null;
      body = '<h3>我的存档码</h3>' +
        (code
          ? '<p class="save-lead">这一枚存档码包含当前 / 上一局的棋盘、炮串、福气、灯和战绩摘要。不含密码。</p>' +
            '<textarea id="saveCode" class="save-code-area" rows="5" readonly spellcheck="false">' + esc(code) + '</textarea>' +
            '<div class="save-buttons"><button type="button" class="btn small" data-action="copySaveCode">复制存档码</button></div>'
          : '<div class="save-empty">还没有一盘可以分享的存档。先开始守岁吧。</div>') +
        '<div class="save-note">存档码只用来查看 / 接入这一局，不会覆盖装备图鉴或最高记录。</div>';
    }
    return '<h2>种子与存档</h2>' + tabsHtml + body +
      '<div class="save-foot"><button type="button" class="btn ghost" data-action="closeModal">收起</button></div>';
  }
  function seedSubmitFromInput() {
    var input = document.getElementById('seedInput');
    var raw = input ? input.value : '';
    var ascEl = document.getElementById('seedAscension');
    var asc = ascEl ? parseInt(ascEl.value, 10) : (S.seedAscension == null ? S.ascension : S.seedAscension);
    asc = clamp(asc || 0, 0, C.ascensionMax);
    S.seedAscension = asc;
    requestSeedRun(raw, null, asc);
  }
  function viewSaveFromInput() {
    var input = document.getElementById('importSaveCode');
    var raw = input ? input.value : '';
    if (!raw.trim()) { toast('先把存档码粘进来。'); return; }
    var decoded = SH.decodeSave(raw);
    if (!decoded.ok) { toast(decoded.error || '这个存档码读不出来。', 2000); return; }
    S.guestSave = decoded;
    openSaveViewer(decoded);
  }
  function snapshotBoardHTML(run) {
    var s = '<div class="snapshot-board" aria-label="这一局的棋盘">';
    for (var cell = 0; cell < C.cellCount; cell++) {
      var lv = run.board[cell];
      s += '<span class="snapshot-cell' + (lv ? ' has-beast' : '') + '">' + (lv ? beastHTML(lv) : '') + '</span>';
    }
    return s + '</div>';
  }
  function snapshotRingHTML(run) {
    return '<div class="snapshot-ring">' + run.ring.map(function (r) {
      var charms = (r.charms || []).map(function (id) { var c = CH.defs[id]; return '<span class="ring-charm" style="--charm-c:' + (c ? c.color : '#e6bd77') + '">' + esc(c ? c.short : '?') + '</span>'; }).join('');
      return '<span class="snapshot-item">' + crackerIcon(r.id) + '<span class="snapshot-item-name">' + esc(CR.defs[r.id] ? CR.defs[r.id].name : '?') + '</span><span class="ring-charms">' + charms + '</span></span>';
    }).join('') + '</div>';
  }
  function openSaveViewer(decoded) {
    var run = decoded.run, summary = decoded.summary || SH.summaryOf(null);
    var display = SH.seedDisplay(run);
    var status = run.result
      ? (run.ascension ? ascensionLabel(run.ascension) + ' · ' : '') + '已收灯 · 第 ' + run.result.stage + ' 关'
      : ('第 ' + (run.ascension ? ascensionLabel(run.ascension) + ' · ' : '') + run.stage + ' 关 · 福气 ' + run.score + ' · 灯 ' + run.lamps + '/' + (run.maxLamps || C.maxLamps));
    var text = '<div class="save-view-head"><div class="save-view-kicker">别人的一夜 · 只读预览</div><h2>' + esc(status) + '</h2>' +
      '<div class="save-view-sub">' + (display ? esc(display.label) + ' ' + esc(display.code) : '') + ' · 守了 ' + run.turn + ' 响</div></div>' +
      snapshotBoardHTML(run) +
      '<div class="save-view-label">这一局的炮串</div>' + snapshotRingHTML(run) +
      '<div class="save-view-stats">' +
      '<span><b>' + (summary.bestStage || 0) + '</b>最高关数</span><span><b>' + (summary.bestScore || 0) + '</b>最高福气</span><span><b>' + (summary.bestShot || 0) + '</b>单次最多</span><span><b>' + (summary.totalShots || 0) + '</b>总响数</span></div>' +
      (summary.progress ? '<div class="save-view-progress">图鉴 ' + summary.progress.crackers + ' 炮 · ' + summary.progress.charms + ' 魔 · ' + summary.progress.levels + ' 兽</div>' : '') +
      (run.result ? '<div class="save-note">这一局已经收灯，接过来只能看收灯页，不能接着打。</div>' : '') +
      '<div class="modal-actions"><button type="button" class="btn ghost" data-action="closeModal">只看一眼</button>' +
      '<button type="button" class="btn primary" data-action="importSave">' + (run.result ? '看他的收灯页' : '接着这一局') + '</button></div>';
    openModal(text);
  }
  function markRunSeen(run) {
    if (run.ring) run.ring.forEach(function (r) { if (S.meta.seenCrackers) S.meta.seenCrackers[r.id] = true; if (r.charms && S.meta.seenCharms) r.charms.forEach(function (id) { S.meta.seenCharms[id] = true; }); });
    if (run.board) run.board.forEach(function (lv) { if (lv && S.meta.seenLevels) S.meta.seenLevels[lv] = true; });
  }
  function doImportGuestSave() {
    if (!S.guestSave) return;
    var run = SH.cleanRun(S.guestSave.run);
    if (!run) { toast('这份存档接不上。', 1800); return; }
    S.run = run;
    S.ascension = run.ascension || 0;
    S.seedAscension = S.ascension;
    S.screen = run.result ? 'end' : 'game';
    S.mode = modeForGame();
    S.preview = null; S.pendingChoice = null; S.animBase = null; S.animCtl = null;
    S.phaseSkip = null; S.pendingOut = null; S.queuedCell = null; S.animFinishing = false; S.fastForward = false;
    S.rewardGuardUntil = run.offer ? Date.now() + C.durations.rewardGuardMs : 0;
    S.guestSave = null; S.saveTab = 'seed';
    markRunSeen(run);
    var dead = settleDeadlock();
    closeModal();
    saveApp(); render();
    announceDeadlock(dead);
    toast(run.result ? '接过来看他的收灯页。' : '接过来继续守。', 1400);
  }
  function importGuestSave() {
    if (!S.guestSave) return;
    if (S.run && !S.run.result) {
      openConfirm('接过来继续这一局？', '你本地正在守的这一局会被放下，图鉴和最高记录保留。', function () { doImportGuestSave(); });
    } else doImportGuestSave();
  }

  function showBeastInfo(cell) {
    if (!S.run) return;
    var lv = S.run.board[cell]; if (!lv) return;
    var name = CDX.levelName(lv), fortune = G.levelFortune(lv);
    var extra = S.run.next && S.run.next.indexOf(cell) >= 0 ? '（这里还是下一批的爪印落点）' : '';
    openModal('<div class="detail-head"><span class="beast-icon" style="width:64px;height:64px">' + beastHTML(lv) + '</span><div><h2>' + esc(name) + '</h2><div class="detail-sub">' + lv + ' 级年兽' + extra + '</div></div></div>' +
      '<div class="detail-desc">离场福气：<b>' + fortune + '</b><br>同级相撞会变成 ' + (lv < C.maxLevel ? (lv + 1) + ' 级' : '同级（已到最高级）') + '。</div>' +
      '<div class="modal-actions"><button type="button" class="btn primary" data-action="closeModal">知道了</button></div>');
  }
  function showRingDetail(index) {
    if (!S.run || !S.run.ring[index]) return;
    var guideDone = false;
    if (S.meta.tutorialSeen && (S.meta.tutorialStep || 0) === 1) { S.meta.tutorialStep = 2; saveApp(); guideDone = true; }
    var item = S.run.ring[index], d = CR.defs[item.id];
    var charms = item.charms.map(function (id) { var c = CH.defs[id]; return '<li><b style="color:' + c.color + '">' + esc(c.name) + '</b>：' + esc(c.desc) + '</li>'; }).join('') || '<li>还没有附魔。</li>';
    openModal('<div class="detail-head">' + crackerIcon(item.id) + '<div><h2>' + esc(d.name) + '</h2><div class="detail-sub">' + (index === S.run.index ? '正在这一响' : '炮串第 ' + (index + 1) + ' 位') + ' · ' + CR.rarityLabel[d.rarity] + '</div></div></div>' +
      '<div class="detail-desc">' + esc(d.desc) + '</div>' + rangeGrid(item.id) +
      '<h3>附魔</h3><ul>' + charms + '</ul>' +
      '<div class="modal-actions"><button type="button" class="btn primary" data-action="closeModal">知道了</button></div>');
    if (guideDone) render();
  }

  /* ---------- 首页 ---------- */
  function renderTopbar() {
    var btn = document.getElementById('soundBtn');
    if (btn) { btn.textContent = S.settings.sound ? '♪' : '×'; btn.setAttribute('aria-label', S.settings.sound ? '关闭声音' : '打开声音'); }
    document.querySelectorAll('#mainnav .nav-btn').forEach(function (el) {
      el.classList.toggle('active', el.dataset.nav === S.screen);
    });
  }
  function renderHome() {
    var hasRun = !!(S.run && !S.run.result);
    var p = CDX.progress(S.meta);
    var allBest = S.meta.bestRing || [];
    var bestRing = allBest.slice(0, 6).map(function (r) { return crackerIcon(r.id); }).join('') || '<span>还在等第一局</span>';
    if (allBest.length > 6) bestRing += '<span class="bestring-more">+' + (allBest.length - 6) + '</span>';
    var dailyDone = (S.meta.dailyPlayed || []).indexOf(todayBeijing()) >= 0;
    var actions = '';
    if (hasRun) {
      actions += '<button type="button" class="btn primary big wide" data-action="continueRun">继续守岁</button>' +
        '<button type="button" class="btn half" data-action="startEndless">开始守岁</button>' +
        '<button type="button" class="btn gold half" data-action="startDaily">今日守岁</button>';
    } else {
      actions += '<button type="button" class="btn primary big half" data-action="startEndless">开始守岁</button>' +
        '<button type="button" class="btn gold big half" data-action="startDaily">今日守岁</button>';
    }
    actions += '<button type="button" class="btn half" data-action="openLetter">读信</button>' +
      '<button type="button" class="btn half" data-action="openCodex">图鉴</button>' +
      '<button type="button" class="btn ghost wide" data-action="startTutorial">新手引导</button>';
    document.getElementById('screen-home').innerHTML =
      '<div class="home-wrap">' +
      '<div class="home-hero">' +
      '<div class="home-kicker">丁未 · 羊年 · 2027 新春</div>' +
      '<h1 data-action="titleClick" aria-label="一响守岁 Eve\'s Echo，点击标题"><span class="title-pre">一响</span><span class="title-main">守岁</span><small>一响 · 两响 · 守到天亮</small></h1>' +
      '<div class="home-en">Eve\'s Echo</div>' +
      '<p class="home-gift">给 <b>' + esc(S.recipient || '你') + '</b> 的新春礼物</p>' +
      '<p class="home-pitch">点空格放鞭炮推开年兽，<br>同级相撞会变大，推出村子得福气。</p>' +
      '</div>' +
      '<div class="home-actions">' + actions + '</div>' +
      '<div class="home-cover-card">' +
      '<div class="home-seal">守</div>' +
      '<div class="home-cover-photo"><img src="assets/web/lantern-wishes.jpg" alt="灯火"></div>' +
      '<div class="home-cover-caption"><span class="home-year">2027</span><span>灯火可亲 · 岁岁平安</span></div>' +
      '<div class="home-monsters" aria-hidden="true"><img src="assets/art/nian.svg" alt=""><img src="assets/art/xi.svg" alt=""></div>' +
      '</div>' +
      '<div class="home-record">' +
      '<div class="record-item"><b>' + (S.meta.bestScore || 0) + '</b><span>最高福气</span></div>' +
      '<div class="record-item"><b>' + (S.meta.bestStage || '—') + '</b><span>最远关数</span></div>' +
      '<div class="record-item"><b>' + (S.meta.bestShot || 0) + '</b><span>单次最多</span></div>' +
      '<div class="record-item"><b>' + (S.meta.totalShots || 0) + '</b><span>总响数</span></div>' +
      '<div class="record-bestring"><span>最强炮串</span>' + bestRing + '</div></div>' +
      '<div class="home-daily-note">' + (dailyDone ? '今日守岁已点过灯。' : '今日守岁：所有人同一开局与奖励顺序。') + ' · 图鉴 ' + p.crackers + '炮 / ' + p.charms + '魔</div>' +
      '<p class="home-foot">一响，两响，守到天亮。<br>2027 春节礼物 · 纯静态离线可玩</p></div>';
  }

  /* ---------- 游戏 ---------- */
  function previewForRender() { return (S.mode === 'preview' && S.preview) ? S.preview : null; }
  function renderBoardCells(st, preview, recommended) {
    var pv = preview;
    var touched = {}, blocked = {}, exited = {}, merged = {}, promoted = {}, spawned = {}, cleared = {};
    if (pv) {
      pv.events.forEach(function (e) {
        if (e.type === 'move' || e.type === 'rotate') { touched[e.from] = 1; touched[e.to] = 1; }
        else if (e.type === 'merge') { touched[e.from] = 1; touched[e.cell] = 1; merged[e.cell] = 1; }
        else if (e.type === 'exit') { touched[e.from] = 1; exited[e.from] = 1; }
        else if (e.type === 'spawn') { touched[e.cell] = 1; spawned[e.cell] = 1; }
        else if (e.type === 'clear') { touched[e.cell] = 1; cleared[e.cell] = 1; }
        else if (e.type === 'promote') { touched[e.cell] = 1; promoted[e.cell] = 1; }
        else if (e.type === 'blocked') { blocked[e.cell] = 1; }
      });
    }
    var nextSet = {}; (st.next || []).forEach(function (c) { nextSet[c] = 1; });
    var rows = '';
    for (var cell = 0; cell < 25; cell++) {
      var level = st.board[cell];
      var cls = 'cell';
      var content = '';
      var finalLevel = pv ? pv.state.board[cell] : level;
      if (pv && touched[cell]) {
        if (finalLevel > 0) content += beastHTML(finalLevel, 'ghost');
        if (exited[cell]) content += '<span class="preview-mark">出</span>';
        if (cleared[cell]) content += '<span class="preview-mark block">清</span>';
        if (merged[cell]) content += '<span class="preview-mark merge">合</span>';
        if (promoted[cell]) content += '<span class="preview-mark promote">升</span>';
        if (spawned[cell]) content += '<span class="preview-mark spawn">生</span>';
      } else if (level > 0) {
        content += beastHTML(level, '');
      }
      if (pv && blocked[cell]) content += '<span class="preview-mark block">×</span>';
      if (!level || pv) {
        if (nextSet[cell] && st.board[cell] === 0) content += pawHTML();
      }
      if (cell === recommended) cls += ' tutorial-cell';
      if (!pv && S.levelUpCells && S.levelUpCells[cell]) cls += ' level-up';
      if (pv && pv.cell === cell) cls += ' preview-blast';
      if (pv && touched[cell]) cls += ' preview-touched';
      if (!pv && level > 0) cls += ' is-beast';
      if (!pv && level === 0) cls += ' is-empty';
      rows += '<button type="button" class="' + cls + '" data-cell="' + cell + '" aria-label="' + (level ? CDX.levelName(level) + level + '级' : '空') + '">' + content + '</button>';
    }
    if (pv) rows += '<svg class="preview-svg" id="previewSvg" aria-hidden="true"></svg>';
    return rows;
  }
  function renderRing(st) {
    return st.ring.map(function (r, i) {
      var cls = 'ring-item';
      if (i === st.index) cls += ' current';
      if (i === ((st.index + 1) % st.ring.length)) cls += ' next';
      if (S.meta.tutorialSeen && (S.meta.tutorialStep || 0) === 1 && S.screen === 'game' && !S.run.offer && (S.mode === 'idle' || S.mode === 'preview') && i === st.index) cls += ' tutorial-ring';
      var charms = (r.charms || []).map(function (id) { var c = CH.defs[id]; return '<span class="ring-charm" style="--charm-c:' + (c ? c.color : '#e6bd77') + '">' + esc(c ? c.short : '?') + '</span>'; }).join('');
      return '<button type="button" class="' + cls + '" data-ring-index="' + i + '" title="点按看效果和附魔" aria-label="' + esc((CR.defs[r.id] ? CR.defs[r.id].name : '炮') + '，点按查看效果和附魔') + '">' + crackerIcon(r.id) +
        '<span class="ring-name">' + esc(CR.defs[r.id] ? CR.defs[r.id].name : '?') + '</span><span class="ring-charms">' + charms + '</span></button>';
    }).join('');
  }
  function rewardCard(choice, i) {
    var offer = S.run && S.run.offer;
    var banned = !!(offer && offer.banned === i);
    var usable = S.run ? G.offerUsable(S.run, choice) : true;
    var name, kindLabel, rarityLabel, rarityClass, icon, extra = '';
    if (choice.kind === 'cracker') {
      var cd = CR.defs[choice.id];
      name = cd.name; kindLabel = '鞭炮'; rarityLabel = CR.rarityLabel[cd.rarity]; rarityClass = cd.rarity;
      icon = crackerIcon(choice.id); extra = miniRange(choice.id);
    } else if (choice.kind === 'charm') {
      var hd = CH.defs[choice.id];
      name = hd.name; kindLabel = '附魔'; rarityLabel = CR.rarityLabel[hd.rarity]; rarityClass = hd.rarity;
      icon = charmIcon(choice.id);
    } else if (choice.kind === 'deleteCharm') {
      name = '拆一个附魔'; kindLabel = '操作'; rarityLabel = '拆魔'; rarityClass = 'rare';
      icon = '<span class="charm-icon delete-icon" style="--cc:#9fb7d8" aria-hidden="true">附</span>';
    } else {
      name = '拆一门炮'; kindLabel = '操作'; rarityLabel = '拆炮'; rarityClass = 'rare';
      icon = '<span class="charm-icon delete-icon" style="--cc:#e07962" aria-hidden="true">拆</span>';
    }
    return '<button type="button" class="reward-card ' + (usable ? '' : 'disabled') + (banned ? ' banned' : '') + '" data-offer-choice="' + i + '"' + (usable ? '' : ' disabled') + ' aria-label="' + esc(name + '，' + rarityLabel + (banned ? '，本轮封禁' : '') + '，点按查看效果并确认') + '">' +
      icon +
      '<span class="card-name">' + esc(name) + '</span>' +
      '<span class="card-kind">' + kindLabel + '</span>' +
      '<span class="card-rarity ' + rarityClass + '">' + rarityLabel + '</span>' + extra +
      (banned ? '<span class="card-ban">封</span>' : '') + '</button>';
  }
  function renderReward() {
    if (!S.run || !S.run.offer) return '';
    var offer = S.run.offer;
    var head = offer.bonus ? '两局惜败，送你一次开局奖励' : ('第 ' + offer.stage + ' 关守住，选一样');
    var cards = offer.choices.map(rewardCard).join('');
    var prompt = (S.meta.tutorialSeen && !S.meta.rewardHintSeen)
      ? '第一次四选一：点卡看效果，再选炮位或目标，最后确认；附魔装在炮上，每门最多 2 个。'
      : '点卡牌先看效果，再确认；也可以跳过。';
    if (offer.banned >= 0) prompt += ' 本轮有 1 张被进阶封禁。';
    var actions = '<div class="reward-prompt">' + prompt + '</div><button type="button" class="btn small" data-action="skipOffer">跳过</button>';
    return '<div class="reward-sheet" id="rewardSheet" role="dialog" aria-label="奖励选择">' +
      '<div class="reward-head"><b>' + esc(head) + '</b><span>选一样 · ' + (offer.bonus ? '开局追赶奖励' : '四选一') + '</span></div>' +
      '<div class="reward-cards">' + cards + '</div><div class="reward-actions">' + actions + '</div></div>';
  }
  function renderGame() {
    if (!S.run) { S.screen = 'home'; render(); return; }
    var st = (S.mode === 'anim' && S.animBase) ? S.animBase : S.run;
    var showSheet = S.mode === 'reward' && !!S.run.offer;
    // 四选一期间，顶部/侧栏继续展示刚守住的那一关，不跳到下一关。
    var rewardHud = (showSheet && !S.run.offer.bonus) ? S.run.offer : null;
    var hudStage = rewardHud ? rewardHud.stage : st.stage;
    var hudTarget = (rewardHud && typeof rewardHud.target === 'number') ? rewardHud.target : G.stageGoal(st.stage, st.ascension);
    var hudGain = (rewardHud && typeof rewardHud.gain === 'number') ? rewardHud.gain : (st.score - st.stageBase);
    var pv = previewForRender();
    var tut = S.meta.tutorialStep || 0;
    var canTut = S.meta.tutorialSeen && (S.mode === 'idle' || S.mode === 'preview') && !S.run.offer && tut < 5;
    var rec = (canTut && tut === 0 && S.mode === 'idle') ? recommendCell(S.run) : -1;
    var prevInfo = '';
    if (pv) {
      var gain = 0, lost = 0, over = false;
      pv.events.forEach(function (e) {
        if (e.type === 'gain') gain = e.amount;
        if (e.type === 'lampLost') lost++;
        if (e.type === 'gameOver') over = true;
      });
      var target = G.stageGoal(S.run.stage, S.run.ascension);
      var newGain = pv.state.score - S.run.stageBase;
      var remain = Math.max(0, target - newGain);
      var info = '再点此格或按“确认放炮”。本响 <b>+' + gain + '</b> · 本关 <b>' + newGain + '/' + target + '</b>';
      if (remain > 0) info += ' · 还差 <b>' + remain + '</b>';
      else info += ' · 已达标';
      var blockedCount = pv.events.filter(function (e) { return e.type === 'blocked'; }).length;
      var anyEffect = G.shotHasEffect(pv.events);
      if (blockedCount) info += '<br><span class="warn">' + (anyEffect ? '有 ' + blockedCount + ' 只年兽被挡住；其余仍会结算。' : '这一响会被完全挡住，什么都不会发生。') + '</span>';
      if (S.run.allowBlocked) info += '<br><span class="warn">这一响是熄灯放行的被挡格。</span>';
      if (lost) info += '<br><span class="warn">这一响会熄 ' + lost + ' 盏灯</span>';
      if (over) info += ' <span class="warn">— 灯会全灭</span>';
      prevInfo = '<div class="preview-info" id="previewInfo">' + info + '</div>';
    }
    var tutHtml = canTut ? coachHTML(tut, !!pv) : '';
    var sideNote = '';
    if (!pv) {
      var sideSeed = SH.seedDisplay(S.run);
      sideNote = '<div class="side-note">' +
        '<div class="side-note-kicker">这一夜</div>' +
        (sideSeed ? '<div class="side-note-seed">种子 <b>' + esc(sideSeed.code) + '</b></div>' : '') +
        '<div class="side-note-target">' + (rewardHud
          ? '刚守住 <b>第 ' + hudStage + ' 关</b> · 选奖励'
          : ('本关目标 <b>' + hudTarget + '</b> 福气 · 还剩 <b>' + G.remainingShots(S.run) + '</b> 响')) + '</div>' +
        (S.run.ascension ? '<div class="side-note-asc">' + esc(ascensionLabel(S.run.ascension)) + ' · ' + esc(ASCENSION_DESC[S.run.ascension]) + '</div>' : '') +
        '<ul><li>点空格先预览，再点一次或按「确认放炮」。</li><li>点炮串上的任意一门炮，看效果和附魔。</li><li>奖励卡先看效果，再按确认。</li>' + (st.ring.length > 6 ? '<li>炮串变长后，左右拖动炮串框查看后面。</li>' : '') + '<li>完全被挡的格不能放；点它会说明原因。</li></ul></div>';
    }
    var stageMode = (S.mode === 'stage' || S.mode === 'year');
    var gameCls = 'screen game-screen active' + (showSheet ? ' reward-open' : '') + (stageMode ? ' stage-mode' : '');
    var canConfirm = S.mode === 'preview' && !!pv;
    var stage = hudStage, year = G.yearOf(stage);
    document.getElementById('screen-game').className = gameCls;
    document.getElementById('screen-game').innerHTML =
      '<div class="game-decor" aria-hidden="true"><img src="assets/art/house.svg" alt=""></div>' +
      '<div class="gtop"><div class="grow grow1">' +
      '<button type="button" class="icon-btn ghome-seal" data-action="goHome" aria-label="回首页">响</button>' +
      '<div class="gtitle"><span class="gyear">第 ' + year + ' 年</span><span class="gstage">第 ' + stage + ' 关</span><small>一响守岁 · 每 5 关为一年' + (S.run.ascension ? ' · ' + esc(ascensionLabel(S.run.ascension)) : '') + '</small></div>' +
      '<div class="gnav"><button type="button" class="icon-btn" data-action="openSave" aria-label="种子与存档">存</button><button type="button" class="icon-btn" data-action="openAnimSettings" aria-label="动画速度">速</button><button type="button" class="icon-btn" data-action="toggleSound" aria-label="声音">' + (S.settings.sound ? '♪' : '×') + '</button><button type="button" class="icon-btn" data-action="restart" aria-label="重开">↻</button></div></div>' +
      '<div class="gstats"><span class="gstat lamps" aria-label="' + (st.maxLamps || G.maxLampsFor(st.ascension)) + ' 盏灯">' + lampsHTML(st.lamps, st.maxLamps || G.maxLampsFor(st.ascension)) + '</span>' +
      '<span class="gstat stage-target"><small>本关福气</small><b>' + hudGain + '</b><i>/' + hudTarget + '</i></span>' +
      (rewardHud
        ? '<span class="gstat shots-left"><small>选</small><b>奖励</b></span>'
        : '<span class="gstat shots-left"><small>剩</small><b>' + G.remainingShots(st) + '</b><small>响</small></span>') +
      '<span class="gstat best-stage"><small>最远</small><b>' + (S.meta.bestStage || '—') + '</b><small>关</small></span></div></div>' +
      '<div class="ring-frame" aria-label="炮串，左右拖动查看全部"><div class="ring-row">' + renderRing(st) + '</div></div>' +
      '<div class="board-shell"><div class="board" id="board">' + renderBoardCells(st, pv, rec) + '</div></div>' +
      tutHtml + prevInfo + sideNote +
      '<div class="bottom-bar"><button type="button" class="btn ghost desk-restart" data-action="restart">重开本局</button><button type="button" class="btn ghost" data-action="cancelShot"' + (canConfirm ? '' : ' disabled') + '>取消</button>' +
      '<button type="button" class="btn primary" data-action="confirmShot"' + (canConfirm ? '' : ' disabled') + '>确认放炮</button></div>' +
      (showSheet ? renderReward() : '');
    if (pv) setTimeout(function () { drawPreviewArrows(pv); }, 0);
  }
  function drawPreviewArrows(pv) {
    var svg = document.getElementById('previewSvg'); if (!svg) return;
    var board = document.getElementById('board'); if (!board) return;
    var w = board.clientWidth, h = board.clientHeight; if (!w) return;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    var centers = {};
    function center(cell) {
      if (centers[cell]) return centers[cell];
      var el = board.querySelector('.cell[data-cell="' + cell + '"]'); if (!el) return null;
      var br = board.getBoundingClientRect(), r = el.getBoundingClientRect();
      centers[cell] = { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2 };
      return centers[cell];
    }
    var defs = '<defs>';
    ['push', 'pull', 'slide', 'rotate', 'merge'].forEach(function (t) {
      defs += '<marker id="ar-' + t + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="' + ({ push: '#ffd07a', pull: '#a8d8ff', slide: '#b4e4c1', rotate: '#d3b8ff', merge: '#ffab8a' })[t] + '"/></marker>';
    });
    defs += '</defs>';
    var body = '', arrows = [];
    pv.events.forEach(function (e) {
      if (e.type === 'move') arrows.push({ from: e.from, to: e.to, seq: e.seq, cls: e.method || 'push' });
      else if (e.type === 'merge') arrows.push({ from: e.from, to: e.cell, seq: e.seq, cls: 'merge' });
      else if (e.type === 'rotate') arrows.push({ from: e.from, to: e.to, seq: e.seq, cls: 'rotate' });
      else if (e.type === 'exit' && e.dx != null) arrows.push({ from: e.from, to: null, seq: e.seq, cls: e.method === 'rotate' ? 'rotate' : (e.method === 'slide' ? 'slide' : 'push'), exit: true, dx: e.dx, dy: e.dy });
    });
    arrows.forEach(function (a, i) {
      var p1 = center(a.from), p2;
      if (a.exit) { var unit = w / 5; p2 = { x: p1.x + a.dx * unit * .82, y: p1.y + a.dy * unit * .82 }; }
      else p2 = center(a.to);
      if (!p1 || !p2) return;
      var dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      var bend = ((i % 3) - 1) * Math.min(16, len * .14);
      var mx = (p1.x + p2.x) / 2 + nx * bend, my = (p1.y + p2.y) / 2 + ny * bend;
      body += '<path class="preview-arrow ' + a.cls + '" d="M' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1) + '" marker-end="url(#ar-' + a.cls + ')"/>';
      var lx = 0.25 * p1.x + 0.5 * mx + 0.25 * p2.x, ly = 0.25 * p1.y + 0.5 * my + 0.25 * p2.y;
      body += '<text class="preview-label" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '">' + eSeq(a.seq) + '</text>';
    });
    svg.innerHTML = defs + body;
  }
  function eSeq(n) { return String(n); }

  /* ---------- 预览/确认 ---------- */
  function clearPreview(renderNow) {
    S.preview = null; S.pendingChoice = null;
    if (S.mode === 'preview') S.mode = 'idle';
    if (renderNow !== false) render();
  }
  function blockedReasonText(events) {
    var parts = [], seen = {};
    (events || []).forEach(function (e) {
      if (e.type !== 'blocked') return;
      var t = e.method === 'pull' ? '拉不动' : (e.method === 'slide' ? '滑不动' : (e.method === 'remove' ? '清不掉' : '推不动'));
      if (e.method === 'pull' && e.reason === 'edge') t = '拉到边上';
      if (!seen[t]) { seen[t] = 1; parts.push(t); }
    });
    return '这一格放不了：' + (parts.length ? '有年兽' + parts.join('、') : '会被挡住') + '，整响什么都不会发生。';
  }
  function settleDeadlock() {
    if (!S.run || S.screen !== 'game' || S.mode !== 'idle' || S.run.result || S.run.offer) return [];
    var events = G.resolveDeadlock(S.run);
    if (S.run.result) { S.screen = 'end'; S.mode = 'gameover'; }
    return events || [];
  }
  function announceDeadlock(events) {
    if (!events || !events.length || !S.run || S.run.result) return;
    if (events.some(function (e) { return e.type === 'clear' && e.reason === 'crowded'; })) queueNotice({ icon: '挤', text: '棋盘全是年兽：熄一盏灯，拿走中间的怪。' });
    else if (events.some(function (e) { return e.type === 'lampLost' && e.reason === 'stuck'; })) queueNotice({ icon: '挡', text: '所有空格都被挡住：熄一盏灯，接下来可以放被挡的格子。' });
  }
  function selectPreview(cell) {
    if (!S.run || S.run.offer || S.run.result || S.mode === 'anim' || S.mode === 'stage' || S.mode === 'year') return;
    if (cell < 0 || cell >= 25 || S.run.board[cell] !== 0) return;
    if (S.preview && S.preview.cell === cell) { confirmShot(); return; }
    var p = G.preview(S.run, cell);
    if (!p || !p.events) return;
    if (!G.shotAllowed(p.events) && !S.run.allowBlocked) {
      toast(blockedReasonText(p.events), 2400);
      return;
    }
    S.preview = { cell: cell, state: p.state, events: p.events };
    S.mode = 'preview';
    SND.play('click');
    render();
  }
  function confirmShot() {
    if (!S.run || S.mode !== 'preview' || !S.preview) return;
    performShot(S.preview.cell);
  }
  function performShot(cell) {
    if (!S.run || S.run.offer || S.run.result || S.run.board[cell] !== 0) return;
    var before = G.cloneForStep(S.run), wasAllowed = !!S.run.allowBlocked;
    var events = G.step(S.run, cell);
    if (!events || (events.some(function (e) { return e.type === 'blocked'; }) && !G.shotHasEffect(events) && !wasAllowed)) {
      S.run = before; toast(blockedReasonText(events || []), 2400); render(); return;
    }
    try { if (S.userGestured && navigator.vibrate) navigator.vibrate(10); } catch (e) {}
    S.preview = null; S.pendingChoice = null; S.mode = 'anim'; S.animBase = before;
    S.animFinishing = false; S.animCtl = null; S.phaseSkip = null; S.queuedCell = null; S.fastForward = false;
    S.levelUpCells = {};
    events.forEach(function (e) { if (e.type === 'merge' || e.type === 'promote') S.levelUpCells[e.cell] = 1; });
    S.pendingOut = CDX.onEvents(S.meta, S.run, events);
    if (S.meta.tutorialSeen && (S.meta.tutorialStep === 0)) S.meta.tutorialStep = 1;
    saveApp();
    render();
    var boardEl = document.getElementById('board');
    S.animCtl = FX.playEvents(events, { boardEl: boardEl, onDone: function () { handleAnimDone(events); } });
  }
  function handleAnimDone(events) {
    if (S.animFinishing || S.mode !== 'anim') return;
    S.animFinishing = true;
    S.animCtl = null; S.animBase = null; S.queuedCell = S.queuedCell;
    var gameOver = events.some(function (e) { return e.type === 'gameOver'; });
    if (gameOver) {
      S.animFinishing = false; S.screen = 'end'; S.mode = 'gameover'; S.animBase = null; S.queuedCell = null;
      saveApp(); render(); handleOut(S.pendingOut); S.pendingOut = null; return;
    }
    var fast = S.fastForward; S.fastForward = false;
    var stageEnd = events.find(function (e) { return e.type === 'stageEnd'; });
    var yearEvent = events.find(function (e) { return e.type === 'year'; });
    function finish() {
      S.animFinishing = false; S.animBase = null; S.animCtl = null;
      S.phaseTimer = null; S.phaseRemaining = null; S.phaseResume = null; S.fireworksCtl = null;
      S.mode = (S.run.offer ? 'reward' : 'idle'); S.pendingChoice = null;
      S.rewardGuardUntil = S.run.offer ? Date.now() + C.durations.rewardGuardMs : 0;
      var dead = settleDeadlock();
      saveApp(); render();
      if (S.levelUpCells) setTimeout(function () { S.levelUpCells = null; }, 820);
      handleOut(S.pendingOut); S.pendingOut = null;
      if (yearEvent) queueNotice({ icon: '年', text: yearChangeText(yearEvent.stage) });
      if (events.some(function (e) { return e.type === 'lampLost' && e.reason === 'crowded'; })) queueNotice({ icon: '挤', text: '棋盘全是年兽：熄一盏灯，拿走中间的怪。' });
      announceDeadlock(dead);
      var q = S.queuedCell; S.queuedCell = null;
      if (q != null && S.mode === 'idle' && S.run && !S.run.offer && !S.run.result && S.run.board[q] === 0) selectPreview(q);
    }
    if (FX.reduced() || fast || !stageEnd) { finish(); return; }
    S.mode = 'stage'; render();
    var overlay = document.createElement('div'); overlay.className = 'stage-rise';
    overlay.innerHTML = '<div class="stage-lantern"></div><b>' + (stageEnd.met ? '第 ' + stageEnd.stage + ' 关 · 守住' : '第 ' + stageEnd.stage + ' 关 · 灯还亮着') + '</b>';
    document.body.appendChild(overlay);
    SND.play(stageEnd.met ? 'stage' : 'fail');
    var done = false;
    function nextPhase() {
      if (done) return; done = true;
      clearTimeout(S.phaseTimer); S.phaseTimer = null; S.phaseRemaining = null; S.phaseResume = null; S.phaseSkip = null;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (yearEvent) {
        S.mode = 'year'; render();
        var fw = FX.fireworks(function () { S.fireworksCtl = null; S.phaseSkip = null; finish(); });
        S.fireworksCtl = fw;
        S.phaseSkip = function () { fw.skip(); };
      } else finish();
    }
    S.phaseSkip = nextPhase; S.phaseResume = nextPhase; S.phaseRemaining = C.durations.stage * 1000 * animSpeedMult(); S.phaseStarted = Date.now();
    if (!FX.reduced()) S.phaseTimer = setTimeout(nextPhase, S.phaseRemaining);
    else nextPhase();
  }
  function yearChangeText(completed) {
    if (completed < 7) return '下一年：第 7 关起奇数关会多来一只年兽；每关目标 4×关数，没有上限。';
    if (completed < 14) return '下一年：第 14 关起每响会来 3 只年兽；每关目标 4×关数，没有上限。';
    return '下一年：每响 3 只年兽已就位；目标继续 4×关数。';
  }

  /* ---------- 奖励 ---------- */
  function rewardTargetMark(kind) { return kind === 'charm' ? '装上' : '拆掉'; }
  function rewardPickHTML() {
    var p = S.rewardPick; if (!p) return '';
    var choice = null, name = '', sub = '', desc = '', range = '', icon = '', kicker = '奖励 · 先看效果', confirmText = '确认选择', need = !!p.needTarget;
    var noSel = need && (p.target == null || (p.kind === 'deleteCharm' && p.charmIndex == null));
    if (p.kind === 'delete') {
      name = '拆掉一门炮'; sub = '随机奖励里的拆炮选项'; desc = '从炮串里拆掉一门炮，附魔会一起消失。炮串最少保留两门；空炮不能拆。'; kicker = '拆炮 · 先看清再确认';
      confirmText = '确认拆掉'; icon = '<span class="reward-pick-seal">拆</span>';
    } else if (p.kind === 'deleteCharm') {
      name = '拆掉一个附魔'; sub = '随机奖励里的拆附魔选项'; desc = '从任意一门炮上拆掉一个附魔，不会拆炮。'; kicker = '拆附魔 · 先看清再确认';
      confirmText = '确认拆掉'; icon = '<span class="reward-pick-seal">附</span>';
    } else {
      choice = S.run.offer && S.run.offer.choices[p.choiceIndex];
      if (!choice) return '';
      var d = p.kind === 'cracker' ? CR.defs[choice.id] : CH.defs[choice.id];
      name = d.name; sub = (p.kind === 'cracker' ? '鞭炮' : '附魔') + ' · ' + CR.rarityLabel[d.rarity];
      desc = d.desc; icon = p.kind === 'cracker' ? crackerIcon(choice.id) : charmIcon(choice.id);
      if (p.kind === 'cracker') {
        range = rangeGrid(choice.id);
        kicker = '奖励 · 鞭炮'; confirmText = '确认装进炮串';
      } else {
        kicker = '奖励 · 附魔'; confirmText = '确认装上';
      }
    }
    var targets = '';
    if (need) {
      if (p.kind === 'deleteCharm') {
        var charmTargets = [];
        S.run.ring.forEach(function (item, ri) {
          (item.charms || []).forEach(function (id, ci) {
            var c = CH.defs[id];
            var cd = CR.defs[item.id];
            var sel = p.target === ri && p.charmIndex === ci;
            charmTargets.push('<button type="button" class="reward-target-option' + (sel ? ' selected' : '') + '" data-action="pickRewardTarget" data-target="' + ri + '" data-charm="' + ci + '">' +
              crackerIcon(item.id) + '<span class="rt-text"><b>' + esc(c ? c.name : id) + '</b><small>第 ' + (ri + 1) + ' 位 · ' + esc(cd ? cd.name : '炮') + '</small></span>' +
              '<span class="rt-mark">' + (sel ? '再点确认' : '拆掉') + '</span></button>');
          });
        });
        targets = '<h3>选择要拆的附魔' + (p.target == null ? ' · 还没选' : '') + '</h3><div class="reward-targets">' + charmTargets.join('') + '</div>';
      } else {
        var ids = [];
        if (p.kind === 'charm') ids = G.canInstallCharm(S.run, p.id);
        else ids = G.deletableRingIndexes(S.run);
        targets = '<h3>选择目标' + (p.target != null ? '' : ' · 还没选') + '</h3><div class="reward-targets">' + ids.map(function (idx) {
          var item = S.run.ring[idx], cd = CR.defs[item.id];
          var marks = (item.charms || []).map(function (id) { var c = CH.defs[id]; return '<span class="ring-charm" style="--charm-c:' + (c ? c.color : '#e6bd77') + '">' + esc(c ? c.short : '?') + '</span>'; }).join('');
          return '<button type="button" class="reward-target-option' + (p.target === idx ? ' selected' : '') + '" data-action="pickRewardTarget" data-target="' + idx + '">' +
            crackerIcon(item.id) + '<span class="rt-text"><b>' + esc(cd ? cd.name : '炮') + '</b><small>第 ' + (idx + 1) + ' 位' + (marks ? ' · ' + marks : '') + '</small></span>' +
            '<span class="rt-mark">' + (p.target === idx ? '再点确认' : rewardTargetMark(p.kind)) + '</span></button>';
        }).join('') + '</div>';
      }
    }
    var hint = need ? (p.kind === 'deleteCharm' ? (noSel ? '先点选一个附魔；再点一次选中的附魔，或按“确认”，才会生效。' : '已选好附魔。再点它一次，或按“' + confirmText + '”，才会生效。') : (p.target == null ? '先在上面点选一个目标；再点一次选中的目标，或按“确认”，才会生效。' : '已选好目标。再点它一次，或按“' + confirmText + '”，才会生效。')) : '看完效果后按“' + confirmText + '”才会生效，点“返回”不会选它。';
    return '<div class="reward-pick">' +
      '<div class="reward-pick-kicker">' + esc(kicker) + '</div>' +
      '<div class="detail-head">' + icon + '<div><h2>' + esc(name) + '</h2><div class="detail-sub">' + esc(sub) + '</div></div></div>' +
      '<div class="detail-desc">' + esc(desc) + '</div>' + range + targets +
      '<div class="reward-pick-hint">' + esc(hint) + '</div>' +
      '<div class="modal-actions"><button type="button" class="btn ghost" data-action="closeModal">返回</button>' +
      '<button type="button" class="btn primary" data-action="confirmReward"' + (noSel ? ' disabled' : '') + '>' + confirmText + '</button></div></div>';
  }
  function openRewardChoice(index) {
    if (!S.run || !S.run.offer || S.mode !== 'reward') return;
    if (Date.now() < S.rewardGuardUntil) return;
    if (S.rewardPick) return;
    var choice = S.run.offer.choices[index]; if (!choice) return;
    if (!G.offerUsable(S.run, choice)) {
      if (S.run.offer.banned === index) toast('这张被进阶 3 随机封禁了。');
      else if (choice.kind === 'cracker') toast('炮串已经到进阶 2 的 6 门上限，装不进新炮了。');
      else if (choice.kind === 'delete') toast('炮串不能再拆了，最少保留两门；空炮也不能拆。');
      else if (choice.kind === 'deleteCharm') toast('当前没有可拆的附魔。');
      else toast('这枚附魔现在没有地方可装。');
      return;
    }
    S.rewardPick = {
      kind: choice.kind, choiceIndex: index, id: choice.id, target: null, charmIndex: null,
      needTarget: choice.kind === 'delete' || choice.kind === 'charm' || choice.kind === 'deleteCharm'
    };
    SND.play('click');
    openModal(rewardPickHTML());
  }
  function pickRewardTarget(index, charmIndex) {
    if (!S.rewardPick || !S.rewardPick.needTarget || !S.run || !S.run.ring[index]) return;
    var p = S.rewardPick;
    if (p.kind === 'deleteCharm') {
      if (charmIndex == null) return;
      var same = p.target === index && p.charmIndex === charmIndex;
      p.target = index; p.charmIndex = charmIndex;
      if (same) { SND.play('click'); confirmReward(); return; }
      SND.play('click'); openModal(rewardPickHTML()); return;
    }
    var same2 = p.target === index;
    p.target = index; p.charmIndex = null;
    if (same2) { SND.play('click'); confirmReward(); return; }
    SND.play('click');
    openModal(rewardPickHTML());
  }
  function confirmReward() {
    if (!S.rewardPick || !S.run || !S.run.offer) return;
    var p = S.rewardPick, r;
    if (p.needTarget && p.target == null) return;
    if (p.kind === 'deleteCharm' && p.charmIndex == null) return;
    if (p.kind === 'cracker') r = G.applyOffer(S.run, p.choiceIndex);
    else if (p.kind === 'deleteCharm') r = G.applyOffer(S.run, p.choiceIndex, p.target, p.charmIndex);
    else r = G.applyOffer(S.run, p.choiceIndex, p.target);
    if (!r.ok) { toast(p.kind === 'charm' ? '这个位置装不上。' : (p.kind === 'delete' ? '这一门现在拆不了。' : (p.kind === 'deleteCharm' ? '这个附魔现在拆不了。' : '这一次没选成。'))); return; }
    if (p.kind === 'charm') CDX.onCharmInstall(S.meta, p.id);
    var message = (p.kind === 'delete') ? '拆掉了，附魔也一起消失。' : (p.kind === 'deleteCharm' ? '附魔拆掉了。' : (p.kind === 'charm' ? '附魔装上了。' : '新炮进了炮串。'));
    S.rewardPick = null;
    closeModal();
    finishReward(message);
  }
  function finishReward(message) {
    S.pendingChoice = null; S.rewardPick = null; S.mode = (S.run.offer ? 'reward' : 'idle'); S.rewardGuardUntil = 0;
    if (S.meta.tutorialSeen) S.meta.rewardHintSeen = true;
    var dead = settleDeadlock();
    saveApp(); render();
    if (message) toast(message, 1200);
    announceDeadlock(dead);
  }
  function skipOffer() {
    if (!S.run || !S.run.offer) return;
    if (Date.now() < S.rewardGuardUntil) return;
    openConfirm('跳过这次奖励？', '这一关的奖励会直接放过去，炮串不会变化。', function () {
      var r = G.skipOffer(S.run);
      if (r.ok) finishReward('');
    });
  }
  /* ---------- 开新局/重开 ---------- */
  function startRun(mode, date, seed, ascension) {
    mode = mode || 'endless';
    var asc = (ascension == null) ? (S.ascension || 0) : ascension;
    asc = clamp(parseInt(asc, 10) || 0, 0, C.ascensionMax);
    S.ascension = asc;
    if (mode === 'daily') date = date || todayBeijing();
    var seedInfo = null;
    if (mode !== 'daily' && seed) {
      if (typeof seed === 'string') {
        var parsed = SH.parseSeed(seed);
        if (parsed) {
          if (parsed.kind === 'daily') { mode = 'daily'; date = parsed.date; }
          else seedInfo = parsed;
        }
      } else if (seed.seedSpawn && seed.seedOffer) {
        seedInfo = { seedSpawn: String(seed.seedSpawn), seedOffer: String(seed.seedOffer) };
      }
    }
    var bonus = (S.meta.earlyFailStreak || 0) >= C.earlyFailBonusAfter;
    if (bonus) S.meta.earlyFailStreak = 0;
    var seeds;
    if (mode === 'daily') seeds = { spawn: 'daily-spawn-' + date, offer: 'daily-offer-' + date };
    else if (seedInfo) seeds = { spawn: seedInfo.seedSpawn, offer: seedInfo.seedOffer };
    else {
      var code = SH.newSeedCode();
      var pair = SH.parseSeed(code);
      seeds = { spawn: pair.seedSpawn, offer: pair.seedOffer };
    }
    var run = G.createState({ seedSpawn: seeds.spawn, seedOffer: seeds.offer, mode: mode, date: date || null, bonusReward: bonus, ascension: asc });
    S.run = run; S.screen = 'game'; S.preview = null; S.pendingChoice = null; S.animBase = null; S.animCtl = null;
    S.phaseSkip = null; S.pendingOut = null; S.queuedCell = null; S.mode = run.offer ? 'reward' : 'idle';
    S.rewardGuardUntil = run.offer ? Date.now() + C.durations.rewardGuardMs : 0;
    S.recommendKey = ''; S.recommendCell = -1; S.fastForward = false; S.animFinishing = false; S.levelUpCells = null;
    var dead = settleDeadlock();
    var out = CDX.onNewRun(S.meta, run);
    if (mode === 'daily') out = mergeOut(out, CDX.noteDaily(S.meta, date));
    if (bonus) queueNotice({ icon: '补', text: '连续两局早早熄灯，送你一次开局奖励。' });
    saveApp(); render();
    handleOut(out);
    announceDeadlock(dead);
  }
  function startPickerHTML() {
    var c = S.startChoice; if (!c) return '';
    var active = S.run && !S.run.result;
    var intro = c.tutorial
      ? '先选本局进阶，再开始新手引导。'
      : (active ? '当前这一局会被放下，本地记录和图鉴保留。' : '选好本局进阶再开始。');
    var buttons = ASCENSION_NAMES.map(function (name, i) {
      return '<button type="button" class="asc-btn' + (S.ascension === i ? ' active' : '') + '" data-action="pickStartAscension" data-ascension="' + i + '" aria-pressed="' + (S.ascension === i) + '">' + esc(name) + '</button>';
    }).join('');
    return '<h2>' + esc(c.title) + '</h2>' +
      '<p>' + esc(intro) + '</p>' +
      '<div class="home-ascension start-asc-box"><div class="asc-head"><span>开局模式</span><b>' + esc(ascensionLabel(S.ascension)) + '</b></div>' +
      '<div class="asc-options">' + buttons + '</div>' +
      '<div class="asc-desc">' + esc(ASCENSION_DESC[S.ascension] || ASCENSION_DESC[0]) + '</div></div>' +
      '<div class="modal-actions"><button type="button" class="btn ghost" data-action="closeModal">取消</button>' +
      '<button type="button" class="btn primary" data-action="confirmStartRun">' + esc(c.confirm) + '</button></div>';
  }
  function openStartPicker(mode, opts) {
    opts = opts || {};
    S.startChoice = {
      mode: mode || 'endless', date: opts.date || null, seed: opts.seed || null,
      tutorial: !!opts.tutorial, title: opts.title || '开始守岁', confirm: opts.confirm || '开始'
    };
    openModal(startPickerHTML());
  }
  function confirmStartRun() {
    var c = S.startChoice; if (!c) return;
    closeModal(); S.startChoice = null;
    if (c.tutorial) {
      S.meta.tutorialSeen = true; S.meta.tutorialStep = 0; S.meta.rewardHintSeen = false;
      saveApp();
      startRun('endless', null, null, S.ascension);
      return;
    }
    startRun(c.mode, c.date, c.seed, S.ascension);
  }
  function requestRun(mode) {
    openStartPicker(mode, {
      title: mode === 'daily' ? '今日守岁' : '开始守岁',
      confirm: mode === 'daily' ? '开始今日守岁' : '开始守岁'
    });
  }
  function requestRestart() {
    if (!S.run || S.run.result) return;
    if (S.mode === 'anim') return;
    openConfirm('重开这一局？', '当前这一夜会立刻按失败结算并进入收灯画面，不会直接开新局；结算后可以选同种子重开或再来一局。', function () {
      closeModal();
      var run = S.run;
      var r = G.abandon(run);
      if (!r.ok) return;
      S.preview = null; S.rewardPick = null; S.pendingChoice = null; S.mode = 'gameover';
      S.screen = 'end';
      var out = CDX.onEvents(S.meta, run, [{ type: 'gameOver', reason: 'restart', stage: run.stage, shots: run.turn, fortune: run.score, maxShot: (run.stats && run.stats.maxShot) || 0 }]);
      saveApp(); render(); handleOut(out);
    });
  }
  function retrySameRun() {
    if (!S.run) return;
    var mode = S.run.mode || 'endless', date = S.run.date || (mode === 'daily' ? todayBeijing() : null);
    var seed = mode === 'daily' ? null : { seedSpawn: S.run.seedSpawn, seedOffer: S.run.seedOffer };
    startRun(mode, date, seed, S.run.ascension || 0);
  }
  function againRun() {
    if (!S.run) { openStartPicker('endless', { title: '再来一局', confirm: '再来一局' }); return; }
    var mode = S.run.mode || 'endless', date = mode === 'daily' ? (S.run.date || todayBeijing()) : null;
    openStartPicker(mode, { date: date, title: '再来一局', confirm: '再来一局' });
  }
  function continueRun() {
    if (!S.run) return;
    S.ascension = S.run.ascension || 0;
    S.screen = S.run.result ? 'end' : 'game';
    S.mode = S.screen === 'game' ? modeForGame() : 'gameover';
    S.rewardGuardUntil = (S.run.offer ? Date.now() + C.durations.rewardGuardMs : 0);
    var dead = settleDeadlock();
    saveApp(); render();
    announceDeadlock(dead);
  }

  /* ---------- 读信 / 图鉴 ---------- */
  function openLetter(from) {
    S.backFrom = from || S.screen;
    S.screen = 'letter'; S.preview = null; S.pendingChoice = null;
    saveApp(); render();
  }
  function openCodex(from) {
    S.backFrom = from || S.screen;
    S.screen = 'codex'; S.preview = null; S.pendingChoice = null;
    saveApp(); render();
  }
  function renderLetter() {
    var to = S.recipient || LET.toDefault;
    var paragraphs = LET.paragraphs.map(function (p, i) {
      return '<p><span class="year-tag">第 ' + (i + 1) + ' 年</span>' + esc(p) + '</p>';
    }).join('');
    var progress = LET.yearStages.map(function (stage, i) {
      var on = (S.meta.letterUnlocks || []).indexOf(i + 1) >= 0;
      return '<i class="' + (on ? 'on' : '') + '" title="第 ' + (i + 1) + ' 年 · 第 ' + stage + ' 关">' + (i + 1) + '</i>';
    }).join('');
    var memories = (LET.memories || []).map(function (m) { return '<div>· ' + esc(m) + '</div>'; }).join('');
    document.getElementById('screen-letter').innerHTML =
      '<div class="letter-wrap">' +
      '<div class="letter-photo-frame"><div class="letter-photo"><img src="assets/web/lantern-wishes.jpg" alt="灯火"><span class="letter-photo-stamp">福</span></div><p class="letter-photo-caption">灯火可亲</p><div class="letter-monsters" aria-hidden="true"><img src="assets/art/nian.svg" alt=""><img src="assets/art/xi.svg" alt=""></div></div>' +
      '<div class="letter-paper">' +
      '<span class="paper-corner tl"></span><span class="paper-corner tr"></span><span class="paper-corner bl"></span><span class="paper-corner br"></span>' +
      '<div class="letter-meta"><span>腊月 · 除夕</span><span>' + esc(String(LET.date).split('·')[0].trim()) + '</span></div>' +
      '<h2><span class="letter-seal">守</span>' + esc(LET.title) + '</h2>' +
      '<div class="letter-salute">' + esc(to) + '：</div>' +
      '<div class="letter-body"><p>' + esc(LET.intro) + '</p>' + paragraphs + '</div>' +
      '<div class="letter-memories"><b>我记得的</b>' + memories + '</div>' +
      (S.meta.eggs && S.meta.eggs.shousuideng ? '<div class="letter-postscript">' + esc(LET.shousuidengPostscript) + '</div>' : '') +
      '<div class="letter-sign">' + esc(LET.from) + '<br>' + esc(LET.date) + '</div>' +
      '<div class="letter-progress"><span>读信全文已展开。守过的年份：</span>' + progress + '</div>' +
      '<div class="letter-back"><button type="button" class="btn ghost wide" data-action="backFrom">返回</button></div></div></div>';
  }
  function renderCodex() {
    var p = CDX.progress(S.meta), tab = S.codexTab;
    var tabs = [['crackers', '鞭炮'], ['charms', '附魔'], ['beasts', '年兽'], ['achievements', '成就'], ['eggs', '彩蛋']];
    var tabHtml = tabs.map(function (t) { return '<button type="button" class="codex-tab ' + (tab === t[0] ? 'active' : '') + '" data-codex-tab="' + t[0] + '">' + t[1] + ' ' + (t[0] === 'beasts' ? p.levels : p[t[0]]) + '</button>'; }).join('');
    var body = '';
    if (tab === 'crackers') {
      body = '<div class="codex-grid">' + CR.order.map(function (id) {
        var seen = S.meta.seenCrackers[id], d = CR.defs[id];
        if (!seen) return '<button type="button" class="codex-card locked" disabled><span class="codex-silhouette">?</span><span class="codex-name">???</span><span class="codex-meta">在奖励里见过了吗</span></button>';
        return '<button type="button" class="codex-card" data-action="codexItem" data-kind="cracker" data-id="' + id + '">' + crackerIcon(id) + '<span class="codex-name">' + esc(d.name) + '</span><span class="codex-meta">' + CR.rarityLabel[d.rarity] + ' · 用过 ' + (S.meta.crackerUses[id] || 0) + ' 次</span></button>';
      }).join('') + '</div>';
    } else if (tab === 'charms') {
      body = '<div class="codex-grid">' + CH.order.map(function (id) {
        var seen = S.meta.seenCharms[id], d = CH.defs[id];
        if (!seen) return '<button type="button" class="codex-card locked" disabled><span class="codex-silhouette">?</span><span class="codex-name">???</span><span class="codex-meta">在奖励里见过了吗</span></button>';
        return '<button type="button" class="codex-card" data-action="codexItem" data-kind="charm" data-id="' + id + '">' + charmIcon(id) + '<span class="codex-name">' + esc(d.name) + '</span><span class="codex-meta">' + CR.rarityLabel[d.rarity] + ' · 装过 ' + (S.meta.charmInstalls[id] || 0) + ' 次</span></button>';
      }).join('') + '</div>';
    } else if (tab === 'beasts') {
      body = '<div class="codex-beasts">';
      for (var lv = 1; lv <= C.maxLevel; lv++) {
        var seenLv = S.meta.seenLevels[lv], name = CDX.levelName(lv);
        if (!seenLv) body += '<button type="button" class="beast-card locked" disabled><span class="beast-icon"><span class="codex-silhouette">?</span></span><span><b>???</b><span>' + lv + ' 级 · 还没见过</span></span></button>';
        else body += '<button type="button" class="beast-card" data-action="codexItem" data-kind="beast" data-id="' + lv + '"><span class="beast-icon">' + beastHTML(lv) + '</span><span><b>' + esc(name) + '</b><span>' + lv + ' 级 · 离场福气 ' + G.levelFortune(lv) + '</span></span></button>';
      }
      body += '</div>';
    } else if (tab === 'achievements') {
      body = '<div class="ach-list">' + C.achievements.map(function (id) {
        var a = CDX.ACH[id], done = !!S.meta.achievements[id];
        return '<button type="button" class="ach-item ' + (done ? 'done' : '') + '" data-action="codexItem" data-kind="achievement" data-id="' + id + '"><span class="ach-icon">' + (done ? '成' : '未') + '</span><span><b>' + esc(a.name) + '</b><span>' + esc(a.hint) + (done ? ' · 已达成' : '') + '</span></span></button>';
      }).join('') + '</div>';
    } else {
      body = '<div class="ach-list">' + C.eggs.map(function (id) {
        var e = CDX.EGGS[id], done = !!S.meta.eggs[id];
        return '<button type="button" class="egg-card ' + (done ? 'unlocked' : '') + '" data-action="codexItem" data-kind="egg" data-id="' + id + '"><span class="egg-sil">' + (done ? '彩' : '?') + '</span><span><b>' + (done ? esc(e.name) : '???') + '</b><span>' + (done ? esc(e.msg) : esc(e.hint)) + '</span></span></button>';
      }).join('') + '</div>';
    }
    document.getElementById('screen-codex').innerHTML =
      '<div class="codex-head"><div><h2>图鉴</h2><p>鞭炮与附魔在奖励里见过就点亮；年兽合成过就记下。</p></div><div class="codex-monsters" aria-hidden="true"><img src="assets/art/nian.svg" alt=""><img src="assets/art/xi.svg" alt=""></div></div>' +
      '<div class="codex-tabs">' + tabHtml + '</div>' + body +
      '<div class="letter-back"><button type="button" class="btn ghost wide" data-action="backFrom">返回</button></div>';
  }
  function openCodexItem(kind, id) {
    var html = '';
    if (kind === 'cracker') {
      var d = CR.defs[id], seen = S.meta.seenCrackers[id]; if (!seen) return;
      html = '<div class="detail-head">' + crackerIcon(id) + '<div><h2>' + esc(d.name) + '</h2><div class="detail-sub">' + CR.rarityLabel[d.rarity] + ' · 用过 ' + (S.meta.crackerUses[id] || 0) + ' 次 · 模拟参考 ' + (d.rate >= 0 ? '+' : '') + d.rate + '</div></div></div>' +
        '<div class="detail-desc">' + esc(d.desc) + '</div>' + rangeGrid(id) +
        '<div class="detail-note">图示从爆点开始的作用点示意；实际以棋盘边界、等级与当时局面为准。' + (id === 'yingzi' ? ' 影子炮默认重放摔炮。' : '') + '</div>';
    } else if (kind === 'charm') {
      var c = CH.defs[id]; if (!S.meta.seenCharms[id]) return;
      html = '<div class="detail-head">' + charmIcon(id) + '<div><h2>' + esc(c.name) + '</h2><div class="detail-sub">' + CR.rarityLabel[c.rarity] + ' · 装过 ' + (S.meta.charmInstalls[id] || 0) + ' 次</div></div></div>' +
        '<div class="detail-desc">' + esc(c.desc) + '</div><div class="detail-note">每门炮最多两个附魔，同名不叠；拆掉炮时附魔一起消失。</div>';
    } else if (kind === 'beast') {
      var lv = parseInt(id, 10); if (!S.meta.seenLevels[lv]) return;
      html = '<div class="detail-head"><span class="beast-icon" style="width:64px;height:64px">' + beastHTML(lv) + '</span><div><h2>' + esc(CDX.levelName(lv)) + '</h2><div class="detail-sub">' + lv + ' 级年兽</div></div></div>' +
        '<div class="detail-desc">离场福气：<b>' + G.levelFortune(lv) + '</b><br>两个同级相撞会合到下一级。</div>';
    } else if (kind === 'achievement') {
      var a = CDX.ACH[id]; if (!a) return;
      html = '<h2>' + esc(a.name) + '</h2><div class="detail-desc">' + esc(a.hint) + (S.meta.achievements[id] ? ' <b>已达成。</b>' : ' <span class="muted">还没达成。</span>') + '</div>';
    } else if (kind === 'egg') {
      var e = CDX.EGGS[id]; if (!e) return;
      html = '<h2>' + (S.meta.eggs[id] ? esc(e.name) : '???') + '</h2><div class="detail-desc">' + (S.meta.eggs[id] ? esc(e.msg) : esc(e.hint)) + '</div>';
    }
    openModal(html + '<div class="modal-actions"><button type="button" class="btn primary" data-action="closeModal">知道了</button></div>');
  }

  /* ---------- 结束 ---------- */
  function renderEnd() {
    if (!S.run || !S.run.result) { S.screen = 'home'; render(); return; }
    var r = S.run.result;
    var isRestart = r.reason === 'restart';
    var reason = isRestart ? '你选择了重开，这一夜按失败结算，提前收灯。' : (r.reason === 'crowded' ? '年兽把棋盘挤满，最后一盏灯也灭了。' : (r.reason === 'stuck' ? '所有空格都被挡住，最后一盏灯也灭了。' : '这一关的福气没达到目标，最后一盏灯灭了。'));
    var ring = (S.run.ring || []).map(function (x) { return crackerIcon(x.id); }).join('');
    document.getElementById('screen-end').innerHTML =
      '<div class="end-card">' +
      '<div class="end-kicker">' + (isRestart ? '失败结算 · 中途重开' : '收灯 · 2027') + '</div>' +
      '<div class="end-head"><div><h2>这一夜，守到这里</h2><p class="end-reason">' + esc(reason) + '</p></div><img class="end-beast" src="assets/art/xi.svg" alt=""></div>' +
      '<div class="end-big"><b>' + r.stage + '</b><span>守到第几关</span></div>' +
      '<div class="end-date">' + esc((S.run.mode === 'daily' ? '今日守岁 · ' : '守岁夜 · ') + dateCN(S.run.date || todayBeijing())) + '</div>' +
      '<div class="end-lamps">' + lampsHTML(0, (S.run && S.run.maxLamps) || C.maxLamps) + '</div>' +
      '<div class="end-stats"><div class="end-stat"><b>' + r.fortune + '</b><span>福气</span></div><div class="end-stat"><b>' + r.shots + '</b><span>守到第几响</span></div><div class="end-stat"><b>' + r.maxShot + '</b><span>最强一响</span></div></div>' +
      '<div class="end-ring"><span>这一夜的炮串</span>' + ring + '</div>' +
      '<p class="best-line">最远关数 ' + (S.meta.bestStage || r.stage) + ' · 最高福气 ' + (S.meta.bestScore || 0) + ' · 单次最多 ' + (S.meta.bestShot || 0) + ' · ' + (r.shots > 0 ? '守了 ' + r.shots + ' 响' : '刚刚开始') + '</p>' +
      '<div class="end-actions">' + (isRestart ? '<button type="button" class="btn primary big wide" data-action="retrySameRun">重开本局（同种子）</button>' : '') +
        '<button type="button" class="btn' + (isRestart ? '' : ' primary big wide') + '" data-action="againRun">再来一局</button>' +
        '<button type="button" class="btn" data-action="openLetter">读信</button><button type="button" class="btn" data-action="goHome">回首页</button></div>' +
      '<button type="button" class="btn ghost wide end-share" data-action="shareRun">复制这一夜</button>' +
      '<p class="end-motto">灯灭了也没关系。天亮以后，我们再把第一盏点上。</p></div>';
  }
  function copyShare() {
    if (!S.run || !S.run.result) return;
    var r = S.run.result;
    var ring = (S.run.ring || []).map(function (x) { return CR.defs[x.id] ? CR.defs[x.id].short : '?'; }).join(' · ');
    var text = '一响守岁 · ' + dateCN(S.run.date || todayBeijing()) + '\n' +
      '守到第 ' + r.stage + ' 关 · 第 ' + r.shots + ' 响\n' +
      '福气 ' + r.fortune + ' · 最强一响 ' + r.maxShot + '\n' +
      '炮串 ' + ring + '\n' + (location.href.split('#')[0]);
    function done(ok) { toast(ok ? '已复制这一夜，可以去分享了。' : '复制不了，请手动选中这局文字。', 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); document.body.removeChild(ta); done(!!ok);
    } catch (e) { done(false); }
  }

  /* ---------- 导航/派发 ---------- */
  function screenChanged(name) {
    S.screen = name; S.preview = null; S.pendingChoice = null;
    if (name === 'game' && S.run) S.mode = modeForGame();
    saveApp(); render();
  }
  function render() {
    document.querySelectorAll('.screen').forEach(function (el) { el.classList.remove('active'); });
    var target = document.getElementById('screen-' + S.screen); if (target) target.classList.add('active');
    document.body.dataset.screen = S.screen;
    renderTopbar();
    if (S.screen === 'home') renderHome();
    else if (S.screen === 'game') renderGame();
    else if (S.screen === 'letter') renderLetter();
    else if (S.screen === 'codex') renderCodex();
    else if (S.screen === 'end') renderEnd();
    setTimeout(maybeShowTutorial, 0);
    applyAnimSpeed();
  }
  function dispatchAction(name) {
    if (name === 'home') { closeModal(); screenChanged('home'); return true; }
    if (name === 'goHome') { closeModal(); screenChanged('home'); return true; }
    if (name === 'startEndless') { requestRun('endless'); return true; }
    if (name === 'startDaily') { requestRun('daily'); return true; }
    if (name === 'confirmStartRun') { confirmStartRun(); return true; }
    if (name === 'startTutorial') { startTutorial(); return true; }
    if (name === 'continueRun') { closeModal(); continueRun(); return true; }
    if (name === 'restart') { requestRestart(); return true; }
    if (name === 'retrySameRun') { closeModal(); retrySameRun(); return true; }
    if (name === 'againRun') { closeModal(); againRun(); return true; }
    if (name === 'openLetter') { closeModal(); openLetter(S.screen); return true; }
    if (name === 'openCodex') { closeModal(); openCodex(S.screen); return true; }
    if (name === 'openHelp') { openHelp(); return true; }
    if (name === 'openSave') { openSaveModal(); return true; }
    if (name === 'saveTab') { return false; }
    if (name === 'copySeed') {
      var sd = SH.seedDisplay(S.run); if (!sd) { toast('还没有正在进行的局。'); return true; }
      copyText(sd.code, '种子已复制。'); return true;
    }
    if (name === 'copySeedLink') {
      var sl = SH.seedDisplay(S.run); if (!sl) { toast('还没有正在进行的局。'); return true; }
      copyText(seedLink(sl.code, S.run && S.run.ascension), '种子链接已复制。'); return true;
    }
    if (name === 'seedSubmit') { seedSubmitFromInput(); return true; }
    if (name === 'viewSave') { viewSaveFromInput(); return true; }
    if (name === 'copySaveCode') {
      var saveCode = S.run ? SH.encodeSave(S.run, S.meta) : null;
      if (!saveCode) { toast('还没有可以分享的存档。'); return true; }
      copyText(saveCode, '存档码已复制。'); return true;
    }
    if (name === 'importSave') { importGuestSave(); return true; }
    if (name === 'closeModal') { closeModal(); return true; }
    if (name === 'tutorialNew') { chooseTutorialNew(); return true; }
    if (name === 'tutorialVeteran') { chooseTutorialVeteran(); return true; }
    if (name === 'replayTutorial') { replayTutorial(); return true; }
    if (name === 'skipTutorial') { skipTutorial(); return true; }
    if (name === 'tutorialNext') { tutorialNext(); return true; }
    if (name === 'confirmYes') { var cb = S.confirmCallback; closeModal(); if (cb) cb(); return true; }
    if (name === 'cancelShot') { clearPreview(); return true; }
    if (name === 'confirmShot') { confirmShot(); return true; }
    if (name === 'skipOffer') { skipOffer(); return true; }
    if (name === 'confirmReward') { confirmReward(); return true; }
    if (name === 'openAnimSettings') { openAnimSettings(); return true; }
    if (name === 'toggleSound') { toggleSound(); return true; }
    if (name === 'shareRun') { copyShare(); return true; }
    if (name === 'backFrom') { closeModal(); screenChanged(S.backFrom === 'end' || S.backFrom === 'home' ? S.backFrom : 'home'); return true; }
    if (name === 'titleClick') {
      var out = CDX.clickTitle(S.meta); saveApp(); handleOut(out);
      var f = CDX.clickTitle; /* title click count is not rendered; effects are handled above */
      return true;
    }
    if (name === 'codexItem') return false;
    return false;
  }
  function toggleSound() {
    S.settings.sound = !S.settings.sound;
    SND.setMuted(!S.settings.sound);
    if (S.settings.sound) SND.init();
    saveApp();
    var btn = document.getElementById('soundBtn'); if (btn) { btn.textContent = S.settings.sound ? '♪' : '×'; btn.setAttribute('aria-label', S.settings.sound ? '关闭声音' : '打开声音'); }
    document.querySelectorAll('[data-action="toggleSound"]').forEach(function (el) { el.textContent = S.settings.sound ? '♪' : '×'; });
  }
  function onCodexTab(tab) {
    if (['crackers', 'charms', 'beasts', 'achievements', 'eggs'].indexOf(tab) < 0) return;
    S.codexTab = tab; SND.play('click'); renderCodex();
  }
  function onClick(e) {
    if (S.ringDragUntil && Date.now() < S.ringDragUntil) { S.ringDragUntil = 0; return; }
    if (Date.now() < S.inputLockUntil) {
      if (!(S.screen === 'game' && (S.mode === 'anim' || S.mode === 'stage' || S.mode === 'year'))) return;
    }
    if (S.screen === 'game' && S.mode === 'anim') {
      var cellWhileAnim = e.target.closest('.cell');
      if (cellWhileAnim && S.animBase && S.animBase.board[+cellWhileAnim.dataset.cell] === 0 && S.queuedCell == null) {
        S.queuedCell = +cellWhileAnim.dataset.cell;
      }
      S.fastForward = true;
      S.inputLockUntil = Date.now() + 220;
      if (S.animCtl) S.animCtl.skip();
      return;
    }
    if (S.screen === 'game' && (S.mode === 'stage' || S.mode === 'year')) {
      S.inputLockUntil = Date.now() + 160;
      if (S.phaseSkip) S.phaseSkip();
      return;
    }
    var modalRoot = document.getElementById('modalRoot');
    var modalOpen = modalRoot.classList.contains('open');
    if (modalOpen && e.target === modalRoot) {
      if (S.tutorialAskOpen) return;
      closeModal();
      return;
    }
    var actionEl = e.target.closest('[data-action]');
    if (actionEl) {
      var name = actionEl.dataset.action;
      if (name === 'codexItem') {
        openCodexItem(actionEl.dataset.kind, actionEl.dataset.kind === 'beast' ? actionEl.dataset.id : actionEl.dataset.id);
        return;
      }
      if (name === 'setAscension') { S.ascension = clamp(parseInt(actionEl.dataset.ascension, 10) || 0, 0, C.ascensionMax); render(); return; }
      if (name === 'pickRewardTarget') { pickRewardTarget(+actionEl.dataset.target, actionEl.dataset.charm == null ? null : +actionEl.dataset.charm); return; }
      if (name === 'saveTab') { S.saveTab = actionEl.dataset.saveTab || 'seed'; openSaveModal(); return; }
      if (name === 'pickStartAscension') { S.ascension = clamp(parseInt(actionEl.dataset.ascension, 10) || 0, 0, C.ascensionMax); openModal(startPickerHTML()); return; }
      if (name === 'setAnimSpeed') {
        S.settings.animSpeed = actionEl.dataset.animSpeed;
        applyAnimSpeed(); saveApp(); closeModal();
        toast('动画速度：' + animSpeedDef(S.settings.animSpeed).name, 1200);
        return;
      }
      if (dispatchAction(name)) return;
    }
    if (modalOpen) return;
    var tabEl = e.target.closest('[data-codex-tab]');
    if (tabEl) { onCodexTab(tabEl.dataset.codexTab); return; }
    var card = e.target.closest('[data-offer-choice]');
    if (card && S.screen === 'game' && S.mode === 'reward') { openRewardChoice(+card.dataset.offerChoice); return; }
    if (S.screen === 'game') {
      var ringEl = e.target.closest('.ring-item');
      if (ringEl) {
        if (S.mode === 'idle' || S.mode === 'preview' || S.mode === 'reward') { showRingDetail(+ringEl.dataset.ringIndex); return; }
        return;
      }
      var cellEl = e.target.closest('.cell');
      if (cellEl) {
        var cell = +cellEl.dataset.cell;
        if (S.mode === 'reward' || S.mode === 'anim' || S.mode === 'stage' || S.mode === 'year') return;
        if (S.run.board[cell] > 0) { showBeastInfo(cell); return; }
        selectPreview(cell); return;
      }
      if (S.mode === 'preview' && !e.target.closest('.board') && !e.target.closest('.preview-info')) { clearPreview(); return; }
    }
  }
  function onPointerDown(e) {
    if (e.isTrusted) S.userGestured = true;
    SND.init(); SND.setMuted(!S.settings.sound);
    var row = (e.target && e.target.closest) ? e.target.closest('.ring-row') : null;
    if (row && (e.pointerType !== 'mouse' || e.button === 0)) {
      S.ringDrag = { row: row, pointerId: e.pointerId, startX: e.clientX, startLeft: row.scrollLeft, moved: false };
    }
  }
  function onRingMove(e) {
    var d = S.ringDrag; if (!d || e.pointerId !== d.pointerId) return;
    var dx = e.clientX - d.startX;
    if (Math.abs(dx) > 4) d.moved = true;
    if (d.moved) {
      d.row.scrollLeft = d.startLeft - dx;
      if (e.cancelable) e.preventDefault();
    }
  }
  function onRingEnd(e) {
    var d = S.ringDrag; if (!d || e.pointerId !== d.pointerId) return;
    S.ringDrag = null;
    if (d.moved) S.ringDragUntil = Date.now() + 260;
  }

  /* ---------- 绑定/启动 ---------- */
  function bindEvents() {
    document.addEventListener('click', onClick, false);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onRingMove, { passive: false });
    document.addEventListener('pointerup', onRingEnd, true);
    document.addEventListener('pointercancel', onRingEnd, true);
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'seedAscension') S.seedAscension = clamp(parseInt(e.target.value, 10) || 0, 0, C.ascensionMax);
    });
    document.addEventListener('visibilitychange', function () {
      var hidden = document.hidden;
      document.body.classList.toggle('app-paused', hidden);
      if (hidden) {
        saveApp(); SND.suspend();
        if (S.animCtl && S.mode === 'anim') S.animCtl.pause();
        if (S.mode === 'stage' && S.phaseTimer) {
          clearTimeout(S.phaseTimer); S.phaseTimer = null;
          S.phaseRemaining = Math.max(0, S.phaseRemaining - (Date.now() - S.phaseStarted));
        }
        if (S.mode === 'year' && S.fireworksCtl) S.fireworksCtl.pause();
      } else {
        SND.setMuted(!S.settings.sound); SND.resume();
        if (S.animCtl && S.mode === 'anim') S.animCtl.resume();
        if (S.mode === 'stage' && S.phaseRemaining != null && !S.phaseTimer && S.phaseResume) {
          S.phaseStarted = Date.now(); S.phaseTimer = setTimeout(S.phaseResume, S.phaseRemaining);
        }
        if (S.mode === 'year' && S.fireworksCtl) S.fireworksCtl.resume();
      }
    });
    window.addEventListener('pagehide', function () { saveApp(); SND.suspend(); });
    try {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.addEventListener) mq.addEventListener('change', applyReduceMotion);
    } catch (e) {}
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (document.getElementById('modalRoot').classList.contains('open')) { if (!S.tutorialAskOpen) closeModal(); }
        else if (S.screen === 'game' && (S.mode === 'preview')) clearPreview();
      }
      if (S.screen === 'game' && S.mode === 'preview' && !document.getElementById('modalRoot').classList.contains('open') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); confirmShot(); }
    });
  }

  window.YXSS = { app: S, render: render, startRun: startRun, performShot: performShot, confirmShot: confirmShot, recommendCell: recommendCell, settleDeadlock: function () { var ev = settleDeadlock(); if (ev && ev.length) { saveApp(); render(); announceDeadlock(ev); } return ev; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
