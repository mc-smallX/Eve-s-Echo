/* 表现层：只读取 core 的事件列表。播放、暂停、跳过和减少动态效果都在这里处理。 */
(function (root) {
  'use strict';
  var doc = root.document;
  var speed = 1;
  function setSpeed(mult) { speed = (typeof mult === 'number' && isFinite(mult) && mult > 0) ? mult : 1; }
  function reduced() { return !!(doc && doc.body && doc.body.classList.contains('reduce-motion')); }
  // 手机端的炮串和年兽更多，逐格飞影/震屏是后期最重的一层；保留结果、分数和主要提示，但给移动端限流。
  function lowFx() {
    if (!root.matchMedia) return false;
    try { return root.matchMedia('(max-width: 899px)').matches; } catch (e) { return false; }
  }
  function center(boardEl, cell, geo) {
    if (geo && geo.centers[cell]) return geo.centers[cell];
    if (!boardEl) return null;
    var el = boardEl.querySelector('.cell[data-cell="' + cell + '"]');
    if (!el) return null;
    var br = boardEl.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2, w: r.width, h: r.height };
  }
  function measureCells(boardEl) {
    var geo = { centers: {}, els: {} };
    if (!boardEl) return geo;
    var br = boardEl.getBoundingClientRect();
    var cells = boardEl.querySelectorAll('.cell[data-cell]');
    for (var i = 0; i < cells.length; i++) {
      var el = cells[i], r = el.getBoundingClientRect();
      var cell = el.dataset.cell;
      geo.centers[cell] = { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2, w: r.width, h: r.height };
      geo.els[cell] = el;
    }
    return geo;
  }
  function layer(boardEl) {
    var el = boardEl.querySelector('.fx-layer');
    if (!el) { el = doc.createElement('div'); el.className = 'fx-layer'; boardEl.appendChild(el); }
    return el;
  }
  function pulse(boardEl, cell, cls, geo) {
    var el = (geo && geo.els[cell]) || boardEl.querySelector('.cell[data-cell="' + cell + '"]'); if (!el) return;
    el.classList.remove(cls || 'fx-pulse'); void el.offsetWidth; el.classList.add(cls || 'fx-pulse');
    setTimeout(function () { if (el) el.classList.remove(cls || 'fx-pulse'); }, 360 * speed);
  }
  function floatText(boardEl, cell, text, cls, geo) {
    var c = center(boardEl, cell, geo); if (!c) return;
    var el = doc.createElement('span');
    el.className = 'fx-float ' + (cls || '');
    el.textContent = text;
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    layer(boardEl).appendChild(el);
    var a = null;
    try { a = el.animate([{ transform: 'translate(-50%,-50%) scale(.85)', opacity: 0.95 }, { transform: 'translate(-50%,-120%) scale(1.05)', opacity: 0 }], { duration: 650 * speed, easing: 'ease-out', fill: 'forwards' }); } catch (e) {}
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 680 * speed);
    return a;
  }
  function dimCell(boardEl, cell, geo) {
    var el = (geo && geo.els[cell]) || boardEl.querySelector('.cell[data-cell="' + cell + '"]'); if (el) el.classList.add('fx-dim');
  }
  function ghost(boardEl, from, to, level, tag, cls, anims, geo) {
    var a = center(boardEl, from, geo), b = center(boardEl, to, geo);
    if (!a || !b) return;
    var el = doc.createElement('span');
    el.className = 'fx-ghost fx-beast ' + (cls || '') + ' lv' + level;
    var img = doc.createElement('img'); img.src = 'assets/art/nian.svg'; img.alt = '';
    var num = doc.createElement('span'); num.className = 'fx-ghost-num'; num.textContent = String(level);
    el.appendChild(img); el.appendChild(num);
    if (tag) { var t = doc.createElement('span'); t.className = 'fx-ghost-tag'; t.textContent = tag; el.appendChild(t); }
    el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
    layer(boardEl).appendChild(el);
    try {
      var an = el.animate([
        { transform: 'translate(-50%,-50%)', opacity: 0.9 },
        { transform: 'translate(calc(-50% + ' + (b.x - a.x) + 'px),calc(-50% + ' + (b.y - a.y) + 'px))', opacity: 0.55 }
      ], { duration: 160 * speed, easing: 'ease-out', fill: 'forwards' });
      if (anims) anims.push(an);
    } catch (e) {}
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 180 * speed);
  }
  function spawnGhost(boardEl, cell, level, geo) {
    var c = center(boardEl, cell, geo); if (!c) return;
    var el = doc.createElement('span');
    el.className = 'fx-ghost fx-beast fx-spawn lv' + level;
    var img = doc.createElement('img'); img.src = 'assets/art/nian.svg'; img.alt = '';
    var num = doc.createElement('span'); num.className = 'fx-ghost-num'; num.textContent = String(level);
    el.appendChild(img); el.appendChild(num);
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    layer(boardEl).appendChild(el);
    var an = null;
    try { an = el.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.85 }], { duration: 180 * speed, fill: 'forwards' }); } catch (e) {}
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200 * speed);
    return an;
  }
  function shake(boardEl) {
    if (!boardEl || reduced() || lowFx()) return;
    boardEl.classList.remove('fx-shake'); void boardEl.offsetWidth; boardEl.classList.add('fx-shake');
    setTimeout(function () { boardEl.classList.remove('fx-shake'); }, 330 * speed);
  }
  function playEvents(events, opts) {
    opts = opts || {};
    var boardEl = opts.boardEl;
    if (!boardEl) { if (opts.onDone) opts.onDone(); return { skip: function () {}, pause: function () {}, resume: function () {} }; }
    var sound = root.YG.sound;
    var anims = [];
    var done = false, paused = false, raf = 0, start = 0, pausedAt = 0, pausedTotal = 0, next = 0;
    var visual = events.slice();
    var baseGap = Math.max(16, Math.min(80, 700 / Math.max(1, visual.length)));
    var gap = baseGap * speed;
    var total = Math.max(180 * speed, visual.length * gap + 220 * speed);
    var geo = measureCells(boardEl);
    var exitStep = 0, exitCount = events.filter(function (e) { return e.type === 'exit'; }).length;
    var low = lowFx();
    var ghostBudget = low ? 8 : Infinity, ghostSeen = 0, pushBudget = low ? 6 : Infinity, pushSeen = 0;
    function cue(e) {
      if (!e) return;
      if (e.type === 'shot') return;
      if (e.type === 'blast') {
        pulse(boardEl, e.cell, 'fx-blast', geo); if (sound) sound.play('blast');
      } else if (e.type === 'move' || e.type === 'rotate') {
        dimCell(boardEl, e.from, geo);
        if (ghostSeen < ghostBudget) {
          ghost(boardEl, e.from, e.to, e.level, '', e.method === 'pull' ? 'is-pull' : '', anims, geo);
          ghostSeen++;
        }
        if (sound && pushSeen < pushBudget) { sound.play('push'); pushSeen++; }
      } else if (e.type === 'merge') {
        dimCell(boardEl, e.from, geo);
        ghost(boardEl, e.from, e.cell, e.level, '合', 'is-merge', anims, geo);
        floatText(boardEl, e.cell, '+' + e.level + '级', 'is-merge', geo);
        if (sound) sound.play('merge');
      } else if (e.type === 'exit') {
        dimCell(boardEl, e.from, geo);
        floatText(boardEl, e.from, '出 +' + e.amount, 'is-exit', geo);
        if (sound) sound.play('exit', { step: exitStep++ });
      } else if (e.type === 'blocked') {
        floatText(boardEl, e.cell, '×', 'is-block', geo);
      } else if (e.type === 'promote') {
        floatText(boardEl, e.cell, '升 ' + e.toLevel, 'is-merge', geo);
        if (sound) sound.play('merge');
      } else if (e.type === 'spawn') {
        var an = spawnGhost(boardEl, e.cell, 1, geo); if (an) anims.push(an);
      } else if (e.type === 'clear') {
        dimCell(boardEl, e.cell, geo);
      } else if (e.type === 'bonus') {
        floatText(boardEl, e.cell != null ? e.cell : 12, '+' + e.amount, 'is-bonus', geo);
      } else if (e.type === 'borrow') {
        floatText(boardEl, 12, '借力', 'is-bonus', geo);
      } else if (e.type === 'stageEnd') {
        if (sound) sound.play(e.met ? 'stage' : 'fail');
      } else if (e.type === 'lampLost') {
        if (sound) sound.play('fail');
      } else if (e.type === 'year') {
        if (sound) sound.play('year');
      }
    }
    function finish() {
      if (done) return; done = true;
      if (raf) cancelAnimationFrame(raf);
      anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
      if (boardEl) boardEl.classList.remove('fx-shake');
      var l = boardEl && boardEl.querySelector('.fx-layer'); if (l) l.innerHTML = '';
      if (opts.onDone) opts.onDone();
    }
    function loop(now) {
      if (done) return;
      if (paused) return;
      var elapsed = now - start - pausedTotal;
      while (next < visual.length && next * gap <= elapsed) { cue(visual[next]); next++; }
      if (elapsed >= total) { finish(); return; }
      raf = requestAnimationFrame(loop);
    }
    var ctl = {
      skip: function () { finish(); },
      pause: function () {
        if (paused || done) return; paused = true;
        if (raf) cancelAnimationFrame(raf); raf = 0;
        pausedAt = performance.now();
        anims.forEach(function (a) { try { a.pause(); } catch (e) {} });
      },
      resume: function () {
        if (!paused || done) return; paused = false;
        pausedTotal += performance.now() - pausedAt;
        anims.forEach(function (a) { try { a.play(); } catch (e) {} });
        raf = requestAnimationFrame(loop);
      }
    };
    if (reduced()) {
      // 减少动态效果：不做滑动、震屏和烟花；规则结果仍立刻呈现，声音仍保留。
      setTimeout(function () { finish(); }, 160 * speed);
    } else {
      start = performance.now(); raf = requestAnimationFrame(loop);
      if (exitCount >= 3) setTimeout(function () { if (!done) shake(boardEl); }, Math.min(180, total / 3));
    }
    return ctl;
  }

  function fireworks(onDone) {
    if (reduced() || !doc) { if (onDone) onDone(); return { skip: function () {}, pause: function () {}, resume: function () {} }; }
    var host = doc.createElement('div'); host.className = 'fx-fireworks';
    var count = lowFx() ? 18 : 32;
    for (var i = 0; i < count; i++) {
      var s = doc.createElement('i');
      s.style.setProperty('--a', (i * 11.25 + Math.random() * 7) + 'deg');
      s.style.setProperty('--d', (55 + Math.random() * 80) + 'px');
      s.style.setProperty('--h', (20 + Math.random() * 40) + 'deg');
      s.style.setProperty('--t', ((0.55 + Math.random() * 0.65) * speed) + 's');
      host.appendChild(s);
    }
    doc.body.appendChild(host);
    var done = false, paused = false, remaining = 1500 * speed, started = Date.now();
    function finish() { if (done) return; done = true; clearTimeout(t); if (host.parentNode) host.parentNode.removeChild(host); if (onDone) onDone(); }
    function arm() { started = Date.now(); t = setTimeout(finish, remaining); }
    var t; arm();
    return {
      skip: function () { clearTimeout(t); finish(); },
      pause: function () { if (paused || done) return; paused = true; clearTimeout(t); remaining = Math.max(0, remaining - (Date.now() - started)); },
      resume: function () { if (!paused || done) return; paused = false; arm(); }
    };
  }
  function temporaryOverlay(cls, text, ms) {
    if (!doc) return;
    if (reduced()) return;
    var el = doc.createElement('div'); el.className = 'fx-egg ' + cls; el.textContent = text;
    doc.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (ms || 1800) * speed);
  }
  function hangFirecrackers() { temporaryOverlay('fx-hang', '一串鞭', 2000); }
  function dropFu() { temporaryOverlay('fx-fu', '福', 2000); }
  function redPackets() { temporaryOverlay('fx-redpacket', '压岁钱', 1800); }
  function hiddenBlessing(text) { temporaryOverlay('fx-blessing', text, 3200); }

  root.YG = root.YG || {};
  root.YG.fx = {
    reduced: reduced, setSpeed: setSpeed, playEvents: playEvents, fireworks: fireworks, pulse: pulse,
    floatText: floatText, shake: shake, hangFirecrackers: hangFirecrackers,
    dropFu: dropFu, redPackets: redPackets, hiddenBlessing: hiddenBlessing
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
