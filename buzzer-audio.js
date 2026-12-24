/* 부저 잭팟(홀덤 미니게임 v8.6.0) — Web Audio 효과음 (외부 파일 없이 합성)
 *  · tick/second : 라운드 중 매초 울리는 틱 + 심장박동 (상금이 오를수록 음이 높아지고 빨라진다)
 *  · buzz()      : 부저를 누를 때의 묵직한 타격음
 *  · bust()      : 조기 탈락 — 떨어지는 저음
 *  · win()       : 우승 — 반짝이는 상승 아르페지오
 *  · reveal()    : 비밀 최소 상금 공개 — 짧은 서스펜스 차임
 */
(function (root) {
  'use strict';
  var A = { ctx: null, muted: false, master: null, KEY: 'holdem_buzzer_muted' };

  try { A.muted = localStorage.getItem(A.KEY) === '1'; } catch (e) { /* ignore */ }

  function ensureCtx() {
    if (A.ctx) return A.ctx;
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = 0.5;
      A.master.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; }
    return A.ctx;
  }

  function resume() {
    var c = ensureCtx();
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { /* ignore */ } }
    return c;
  }

  A.unlock = function () { resume(); };

  A.setMuted = function (m) {
    A.muted = !!m;
    try { localStorage.setItem(A.KEY, A.muted ? '1' : '0'); } catch (e) { /* ignore */ }
  };

  function tone(opts) {
    if (A.muted) return;
    var c = resume();
    if (!c) return;
    try {
      var t0 = c.currentTime + (opts.delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(opts.freq || 440, t0);
      if (opts.toFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toFreq), t0 + (opts.dur || 0.2));
      var vol = (opts.vol == null ? 0.25 : opts.vol);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (opts.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.2));
      osc.connect(g); g.connect(A.master);
      osc.start(t0); osc.stop(t0 + (opts.dur || 0.2) + 0.05);
    } catch (e) { /* ignore */ }
  }

  function noise(opts) {
    if (A.muted) return;
    var c = resume();
    if (!c) return;
    try {
      var t0 = c.currentTime + (opts.delay || 0);
      var dur = opts.dur || 0.12;
      var len = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.cutoff || 1200;
      var g = c.createGain(); g.gain.value = opts.vol == null ? 0.3 : opts.vol;
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  /* 매초 틱 + 심장박동: heat 0..1 (상금 배율이 오를수록 높고 급해진다) */
  A.tick = function (secIdx, heat) {
    if (A.muted) return;
    var h = Math.max(0, Math.min(1, heat == null ? 0 : heat));
    var f = 620 + h * 520;
    tone({ type: 'triangle', freq: f, dur: 0.055, vol: 0.10 + h * 0.05 });
    tone({ type: 'sine', freq: 62 + h * 14, toFreq: 42, dur: 0.16, vol: 0.30 + h * 0.10 });
    if (h > 0.45) tone({ type: 'sine', freq: 70 + h * 16, toFreq: 46, dur: 0.14, vol: 0.22, delay: 0.16 });
  };

  A.buzz = function () {
    noise({ dur: 0.10, cutoff: 900, vol: 0.4 });
    tone({ type: 'sawtooth', freq: 180, toFreq: 82, dur: 0.22, vol: 0.34 });
    tone({ type: 'square', freq: 92, toFreq: 60, dur: 0.18, vol: 0.20 });
  };

  A.bust = function () {
    tone({ type: 'sawtooth', freq: 220, toFreq: 55, dur: 0.5, vol: 0.3 });
    tone({ type: 'square', freq: 160, toFreq: 40, dur: 0.55, vol: 0.12, delay: 0.02 });
  };

  A.reveal = function () {
    tone({ type: 'sine', freq: 520, dur: 0.14, vol: 0.16 });
    tone({ type: 'sine', freq: 780, dur: 0.2, vol: 0.2, delay: 0.14 });
  };

  A.win = function () {
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < notes.length; i++) {
      tone({ type: 'triangle', freq: notes[i], dur: 0.22, vol: 0.24, delay: i * 0.09 });
      tone({ type: 'sine', freq: notes[i] * 2, dur: 0.16, vol: 0.07, delay: i * 0.09 });
    }
    tone({ type: 'sine', freq: 1318.5, dur: 0.6, vol: 0.18, delay: 0.5 });
  };

  A.tap = function () {
    tone({ type: 'triangle', freq: 700, dur: 0.05, vol: 0.12 });
  };

  root.BuzzerAudio = A;
})(typeof window !== 'undefined' ? window : globalThis);
