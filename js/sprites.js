'use strict';

/*
 * Спрайты тоже нарисованы кодом: страж бункера, аптечка, обойма,
 * пистолет от первого лица и лицо на панели.
 * Прозрачный пиксель — это 0 (альфа 0). Чёрный в рисунке чуть светлее
 * нуля, чтобы не стать «дыркой».
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  function paint(w, h, fn) {
    var data = new Uint32Array(w * h);
    var s = {
      w: w,
      h: h,
      data: data,
      set: function (x, y, c) {
        x = x | 0;
        y = y | 0;
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        data[y * w + x] = c;
      }
    };
    s.rect = function (x, y, rw, rh, c) {
      for (var j = 0; j < rh; j++) {
        for (var i = 0; i < rw; i++) s.set(x + i, y + j, c);
      }
    };
    fn(s);
    if (typeof document !== 'undefined') {
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      var img = ctx.createImageData(w, h);
      new Uint32Array(img.data.buffer).set(data);
      ctx.putImageData(img, 0, 0);
      s.canvas = canvas;
    }
    return s;
  }

  var C = null;
  function cols() {
    if (C) return C;
    C = {
      armor: Doom.rgba(62, 86, 80),
      armorLit: Doom.rgba(128, 158, 146),
      armorDark: Doom.rgba(28, 40, 38),
      visor: Doom.rgba(255, 58, 36),
      under: Doom.rgba(36, 32, 30),
      boot: Doom.rgba(14, 14, 14),
      gun: Doom.rgba(46, 50, 56),
      gunLit: Doom.rgba(150, 158, 164),
      skin: Doom.rgba(186, 150, 112),
      glove: Doom.rgba(40, 48, 44),
      red: Doom.rgba(196, 40, 36),
      white: Doom.rgba(236, 232, 220),
      cloth: Doom.rgba(70, 78, 86),
      brown: Doom.rgba(92, 62, 40)
    };
    return C;
  }

  /* frame: 0 и 1 — шаг, 2 — удар. */
  function drawGuard(s, frame) {
    var c = cols();
    var spread = frame === 1 ? 5 : 0;
    /* Ноги. */
    s.rect(22 - spread, 52, 12, 22, c.under);
    s.rect(34 + spread, 52, 12, 22, c.under);
    s.rect(22 - spread, 72, 12, 6, c.boot);
    s.rect(34 + spread, 72, 12, 6, c.boot);
    /* Корпус. */
    s.rect(18, 30, 28, 26, c.armor);
    s.rect(22, 34, 20, 16, c.armorLit);
    s.rect(18, 50, 28, 4, c.armorDark);
    /* Плечи. */
    s.rect(10, 30, 10, 8, c.armorDark);
    s.rect(44, 30, 10, 8, c.armorDark);
    /* Руки. */
    if (frame === 2) {
      s.rect(8, 36, 8, 16, c.armor);
      s.rect(46, 32, 8, 10, c.armor);
      s.rect(52, 34, 12, 5, c.gun);
      s.rect(60, 33, 3, 7, c.gunLit);
    } else {
      s.rect(8, 36, 8, 18, c.armor);
      s.rect(48, 36, 8, 18, c.armor);
      s.rect(52, 48, 10, 5, c.gun);
    }
    /* Шлем и визор. */
    s.rect(20, 8, 24, 22, c.armorDark);
    s.rect(22, 10, 20, 8, c.armor);
    s.rect(22, 18, 20, 5, c.visor);
    s.rect(24, 19, 4, 2, Doom.rgba(255, 210, 180));
  }

  function drawCorpse(s) {
    var c = cols();
    s.rect(6, 16, 18, 16, c.armorDark);
    s.rect(8, 20, 12, 4, c.visor);
    s.rect(22, 18, 28, 14, c.armor);
    s.rect(26, 20, 16, 6, c.armorLit);
    s.rect(48, 20, 16, 8, c.under);
    s.rect(60, 22, 8, 6, c.boot);
    s.rect(40, 28, 10, 4, c.gun);
  }

  /* Пистолет от первого лица: широкий, чтобы читался внизу кадра. */
  function drawGun(s, firing) {
    var c = cols();
    var slide = firing ? 8 : 0;
    if (firing) {
      s.rect(58, 0, 60, 16, Doom.rgba(255, 186, 48));
      s.rect(70, 0, 36, 10, Doom.rgba(255, 244, 210));
    }
    s.rect(70, 10, 36, 52, c.gun);
    s.rect(100, 10, 6, 52, c.gunLit);
    s.rect(70, 10, 4, 52, Doom.rgba(28, 30, 34));
    if (!firing) s.rect(78, 8, 20, 6, Doom.rgba(16, 16, 18));
    s.rect(62, 54 + slide, 52, 26, Doom.rgba(132, 138, 144));
    s.rect(66, 60 + slide, 44, 4, Doom.rgba(72, 76, 82));
    s.rect(66, 76, 44, 18, Doom.rgba(86, 92, 98));
    s.rect(80, 88, 24, 32, c.brown);
    s.rect(84, 92, 5, 24, Doom.rgba(62, 40, 26));
    s.rect(4, 78, 64, 42, c.glove);
    s.rect(112, 80, 60, 40, c.glove);
    s.rect(16, 86, 16, 12, c.skin);
    s.rect(128, 88, 14, 12, c.skin);
  }

  function drawFlash(s) {
    var colors = [
      Doom.rgba(255, 244, 210),
      Doom.rgba(255, 196, 64),
      Doom.rgba(255, 120, 32)
    ];
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = x - 15.5;
        var dy = y - 15.5;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 5) s.set(x, y, colors[0]);
        else if (d < 10) s.set(x, y, colors[1]);
        else if (d < 15) s.set(x, y, colors[2]);
      }
    }
  }

  function drawKit(s) {
    var c = cols();
    s.rect(6, 8, 20, 18, c.white);
    s.rect(7, 9, 18, 16, Doom.rgba(214, 214, 206));
    s.rect(13, 11, 6, 12, c.red);
    s.rect(10, 14, 12, 6, c.red);
  }

  function drawAmmo(s) {
    s.rect(8, 10, 16, 16, Doom.rgba(186, 150, 48));
    s.rect(10, 12, 12, 12, Doom.rgba(92, 78, 40));
    for (var i = 0; i < 3; i++) {
      s.rect(11 + i * 4, 8, 2, 8, Doom.rgba(210, 186, 96));
    }
  }

  function drawFace(s, stage) {
    var skin = stage === 2 ? Doom.rgba(150, 70, 60) : Doom.rgba(196, 158, 118);
    var helm = Doom.rgba(50, 56, 52);
    s.rect(4, 2, 24, 28, helm);
    s.rect(8, 10, 16, 16, skin);
    var eye = stage === 0 ? Doom.rgba(80, 200, 120) : (stage === 1 ? Doom.rgba(220, 170, 40) : Doom.rgba(220, 40, 32));
    s.rect(10, 14, 5, 3, eye);
    s.rect(17, 14, 5, 3, eye);
    s.rect(14, 20, 4, 2, Doom.rgba(90, 50, 40));
    if (stage === 2) {
      s.rect(8, 12, 3, 8, Doom.rgba(140, 16, 16));
      s.rect(20, 18, 6, 3, Doom.rgba(140, 16, 16));
    } else if (stage === 1) {
      s.rect(22, 12, 2, 6, Doom.rgba(120, 24, 24));
    }
    s.rect(6, 2, 20, 6, Doom.rgba(70, 78, 72));
  }

  Doom.createSprites = function () {
    return {
      enemyWalk0: paint(64, 80, function (s) { drawGuard(s, 0); }),
      enemyWalk1: paint(64, 80, function (s) { drawGuard(s, 1); }),
      enemyAttack: paint(64, 80, function (s) { drawGuard(s, 2); }),
      enemyDead: paint(72, 36, drawCorpse),
      health: paint(32, 32, drawKit),
      ammo: paint(32, 32, drawAmmo),
      gunIdle: paint(176, 120, function (s) { drawGun(s, false); }),
      gunFire: paint(176, 120, function (s) { drawGun(s, true); }),
      flash: paint(32, 32, drawFlash),
      faceOk: paint(32, 32, function (s) { drawFace(s, 0); }),
      faceMid: paint(32, 32, function (s) { drawFace(s, 1); }),
      faceLow: paint(32, 32, function (s) { drawFace(s, 2); })
    };
  };
})();
