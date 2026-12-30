/* 轻量 WebAudio 音效；不加载任何音频文件，首次点击后启用，可静音。 */
(function (root) {
  'use strict';
  var ctx = null, muted = false, enabled = false;
  function ac() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function tone(freq, dur, type, vol, delay) {
    var a = ac(); if (!a || muted) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.value = 0.0001;
    var t = a.currentTime + (delay || 0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.06), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol) {
    var a = ac(); if (!a || muted) return;
    var len = Math.floor(a.sampleRate * dur);
    var b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = a.createBufferSource(), g = a.createGain();
    s.buffer = b; g.gain.value = vol || 0.04; s.connect(g); g.connect(a.destination); s.start();
  }
  function play(name, opts) {
    opts = opts || {};
    if (muted) return;
    if (name === 'blast') { noise(0.12, 0.06); tone(140, 0.18, 'sine', 0.06); }
    else if (name === 'push') tone(240, 0.07, 'triangle', 0.025);
    else if (name === 'merge') { tone(420, 0.12, 'triangle', 0.045); tone(620, 0.16, 'sine', 0.035, 0.04); }
    else if (name === 'exit') {
      var step = opts.step || 0;
      tone(520 + Math.min(step, 8) * 70, 0.16, 'triangle', 0.055);
      tone(780 + Math.min(step, 8) * 90, 0.14, 'sine', 0.035, 0.035);
    }
    else if (name === 'combo') { tone(90, 0.22, 'sine', 0.11); noise(0.18, 0.07); }
    else if (name === 'reward') { tone(520, 0.18, 'triangle', 0.05); tone(700, 0.2, 'sine', 0.04, 0.08); }
    else if (name === 'stage') { tone(392, 0.22, 'triangle', 0.05); tone(523, 0.24, 'sine', 0.04, 0.1); }
    else if (name === 'year') { [392, 494, 587, 784].forEach(function (f, i) { tone(f, 0.45, 'triangle', 0.045, i * 0.15); }); }
    else if (name === 'unlock') { tone(880, 0.12, 'sine', 0.035); tone(1175, 0.16, 'sine', 0.03, 0.08); }
    else if (name === 'fail') { tone(220, 0.3, 'sine', 0.05); tone(146, 0.5, 'sine', 0.045, 0.12); }
    else if (name === 'click') tone(620, 0.04, 'square', 0.012);
  }
  function init() {
    enabled = true;
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }
  function setMuted(v) { muted = !!v; }
  function isMuted() { return muted; }
  function suspend() { if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} } }
  function resume() { if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} } }
  root.YG = root.YG || {};
  root.YG.sound = { init: init, play: play, setMuted: setMuted, isMuted: isMuted, suspend: suspend, resume: resume };
})(typeof globalThis !== 'undefined' ? globalThis : this);
