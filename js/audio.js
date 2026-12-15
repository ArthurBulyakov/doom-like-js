'use strict';

/*
 * Звуки собираются в Web Audio API: осцилляторы и шум, без файлов.
 * AudioContext создаётся только после жеста (клик или клавиша),
 * иначе браузер пишет предупреждение и молчит.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  function AudioSys() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this._nextAlert = 0;
  }

  AudioSys.prototype.unlock = function () {
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      var len = (this.ctx.sampleRate * 0.6) | 0;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      var data = this.noise.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  };

  AudioSys.prototype._ok = function () {
    return !!(this.ctx && this.master);
  };

  /* Короткий тон. freq2 — частота в конце (скольжение), можно не задавать. */
  AudioSys.prototype.tone = function (freq, dur, type, gain, freq2) {
    if (!this._ok()) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(1, freq2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  /* Всплеск шума. band — частота полосового фильтра, 0 значит без фильтра. */
  AudioSys.prototype.burst = function (dur, gain, band) {
    if (!this._ok()) return;
    var t = this.ctx.currentTime;
    var src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var node = src;
    if (band) {
      var f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = band;
      f.Q.value = 0.7;
      src.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  };

  AudioSys.prototype.shoot = function () {
    this.burst(0.09, 0.55, 900);
    this.tone(210, 0.12, 'square', 0.1, 55);
  };

  AudioSys.prototype.dry = function () {
    this.tone(90, 0.05, 'square', 0.06, 50);
  };

  AudioSys.prototype.hit = function () {
    this.burst(0.06, 0.35, 400);
    this.tone(160, 0.07, 'triangle', 0.08, 70);
  };

  AudioSys.prototype.hurt = function () {
    this.tone(150, 0.18, 'sawtooth', 0.1, 50);
    this.burst(0.1, 0.2, 200);
  };

  AudioSys.prototype.playerDie = function () {
    this.tone(180, 0.45, 'sawtooth', 0.12, 40);
    this.tone(90, 0.5, 'square', 0.06, 30);
  };

  AudioSys.prototype.alert = function () {
    if (!this._ok()) return;
    var now = this.ctx.currentTime;
    if (now < this._nextAlert) return;
    this._nextAlert = now + 0.45;
    this.tone(110, 0.16, 'square', 0.08, 70);
    this.tone(70, 0.2, 'sawtooth', 0.05, 40);
  };

  AudioSys.prototype.enemyAttack = function () {
    this.burst(0.1, 0.3, 250);
    this.tone(100, 0.12, 'square', 0.07, 45);
  };

  AudioSys.prototype.enemyDie = function () {
    this.tone(200, 0.28, 'triangle', 0.09, 40);
    this.burst(0.15, 0.2, 300);
  };

  AudioSys.prototype.door = function () {
    this.burst(0.28, 0.22, 140);
    this.tone(80, 0.22, 'square', 0.04, 120);
  };

  AudioSys.prototype.pickup = function (kind) {
    if (kind === 'health') {
      this.tone(520, 0.08, 'sine', 0.08);
      this.tone(780, 0.12, 'sine', 0.07);
    } else {
      this.tone(660, 0.07, 'square', 0.05);
      this.tone(990, 0.1, 'square', 0.04);
    }
  };

  AudioSys.prototype.win = function () {
    var self = this;
    [523, 659, 784, 1046].forEach(function (f, i) {
      setTimeout(function () { self.tone(f, 0.18, 'square', 0.07); }, i * 110);
    });
  };

  Doom.AudioSys = AudioSys;
})();
