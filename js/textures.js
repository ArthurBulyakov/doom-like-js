'use strict';

/*
 * Текстуры 64×64 собираются кодом. Чужих картинок нет —
 * кирпич, металл, дверь и рубильник выхода рисуются здесь.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};
  var SIZE = 64;

  function make(paint) {
    var data = new Uint32Array(SIZE * SIZE);
    function set(x, y, c) {
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
      data[y * SIZE + x] = c;
    }
    paint(set, Doom.makeRand(paint.seed || 1));
    return { w: SIZE, h: SIZE, data: data };
  }

  function vary(rand, r, g, b, amp) {
    var d = (rand() - 0.5) * amp;
    return Doom.rgba(
      Doom.clamp(r + d, 0, 255),
      Doom.clamp(g + d * 0.9, 0, 255),
      Doom.clamp(b + d * 0.7, 0, 255)
    );
  }

  function stone(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      var row = (y / 16) | 0;
      var offset = (row & 1) ? 16 : 0;
      for (var x = 0; x < SIZE; x++) {
        var mx = (x + offset) % 32;
        var my = y % 16;
        var mortar = mx < 2 || my < 2 || mx === 31;
        if (mortar) set(x, y, vary(rand, 58, 52, 46, 10));
        else set(x, y, vary(rand, 118, 104, 86, 28));
      }
    }
  }
  stone.seed = 11;

  function metal(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var seam = (x % 16) < 1 || (y % 32) < 1;
        var base = seam ? vary(rand, 42, 50, 58, 8) : vary(rand, 92, 106, 116, 16);
        set(x, y, base);
      }
    }
    /* Заклёпки по углам панелей. */
    for (var py = 4; py < SIZE; py += 32) {
      for (var px = 4; px < SIZE; px += 16) {
        set(px, py, Doom.rgba(40, 44, 48));
        set(px + 1, py, Doom.rgba(160, 170, 176));
        set(px, py + 1, Doom.rgba(30, 32, 36));
      }
    }
  }
  metal.seed = 29;

  function rust(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var stripe = (x % 21) < 2;
        if (stripe) set(x, y, vary(rand, 48, 28, 22, 8));
        else set(x, y, vary(rand, 102, 62, 44, 22));
      }
    }
  }
  rust.seed = 47;

  function door(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var frame = x < 4 || x > 59 || y < 3 || y > 60;
        if (frame) set(x, y, Doom.rgba(168, 150, 96));
        else set(x, y, vary(rand, 70, 78, 84, 12));
      }
    }
    for (var x2 = 6; x2 < 58; x2++) {
      for (var y2 = 28; y2 < 36; y2++) set(x2, y2, Doom.rgba(196, 154, 48));
    }
    /* Ручка. */
    for (var hy = 40; hy < 48; hy++) {
      for (var hx = 46; hx < 52; hx++) set(hx, hy, Doom.rgba(210, 196, 140));
    }
  }
  door.seed = 71;

  function exitTile(set) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var border = x < 6 || y < 6 || x > 57 || y > 57;
        if (border) {
          var hazard = ((x + y) & 8) === 0;
          set(x, y, hazard ? Doom.rgba(214, 170, 32) : Doom.rgba(24, 24, 24));
        } else {
          set(x, y, Doom.rgba(36, 42, 40));
        }
      }
    }
    var cx = 32;
    var cy = 32;
    for (var y3 = 16; y3 < 48; y3++) {
      for (var x3 = 16; x3 < 48; x3++) {
        var dx = x3 - cx;
        var dy = y3 - cy;
        if (dx * dx + dy * dy < 150) set(x3, y3, Doom.rgba(64, 200, 96));
        if (dx * dx + dy * dy < 40) set(x3, y3, Doom.rgba(210, 255, 220));
      }
    }
  }

  function floor(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var crack = rand() > 0.97 || ((x * 3 + y * 5) % 37) === 0;
        if (crack) set(x, y, vary(rand, 42, 38, 34, 8));
        else set(x, y, vary(rand, 86, 78, 66, 18));
      }
    }
  }
  floor.seed = 101;

  function ceil(set, rand) {
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        var seam = (x % 32) < 1 || (y % 32) < 1;
        if (seam) set(x, y, Doom.rgba(18, 20, 26));
        else set(x, y, vary(rand, 38, 42, 52, 10));
      }
    }
    /* Редкие лампы: светлое пятно, чтобы потолок не был плоским. */
    for (var ly = 10; ly < 22; ly++) {
      for (var lx = 10; lx < 22; lx++) set(lx, ly, Doom.rgba(150, 146, 120));
    }
  }
  ceil.seed = 131;

  Doom.createTextures = function () {
    var T = Doom.TILE;
    var tex = {
      stone: make(stone),
      metal: make(metal),
      rust: make(rust),
      door: make(door),
      exit: make(exitTile),
      floor: make(floor),
      ceil: make(ceil)
    };
    tex.byTile = [];
    tex.byTile[T.STONE] = tex.stone;
    tex.byTile[T.METAL] = tex.metal;
    tex.byTile[T.RUST] = tex.rust;
    tex.byTile[T.EXIT] = tex.exit;
    tex.byTile[T.DOOR] = tex.door;
    return tex;
  };
})();
