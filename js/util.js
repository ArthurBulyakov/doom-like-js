'use strict';

/*
 * Общие мелочи: цвет пикселя, туман, случайные числа.
 *
 * Кадр рисуется в ImageData. На little-endian (все обычные ПК) пиксель
 * Uint32 лежит в памяти как R, G, B, A, поэтому в числе каналы
 * идут в обратном порядке: 0xAABBGGRR.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  Doom.VIEW_W = 480;
  Doom.VIEW_H = 300;
  Doom.HUD_H = 78;

  /* Индексы клеток карты. 0 — пусто, по ней ходят. */
  Doom.TILE = {
    EMPTY: 0,
    STONE: 1,
    METAL: 2,
    RUST: 3,
    EXIT: 4,
    DOOR: 9
  };

  Doom.rgba = function (r, g, b, a) {
    return (((a === undefined ? 255 : a) | 0) << 24) |
      ((b | 0) << 16) |
      ((g | 0) << 8) |
      (r | 0);
  };

  /* Цвет тумана. Дальние стены и пол к нему «растворяются». */
  Doom.FOG_R = 14;
  Doom.FOG_G = 16;
  Doom.FOG_B = 22;
  Doom.FOG = Doom.rgba(Doom.FOG_R, Doom.FOG_G, Doom.FOG_B);

  /*
   * light = 1 — исходный цвет, light = 0 — чистый туман.
   * Так расстояние читается глазом без отдельного «чёрного провала».
   */
  Doom.shade = function (color, light) {
    if (light < 0) light = 0;
    else if (light > 1) light = 1;
    var inv = 1 - light;
    var r = ((color & 255) * light + Doom.FOG_R * inv) | 0;
    var g = (((color >> 8) & 255) * light + Doom.FOG_G * inv) | 0;
    var b = (((color >> 16) & 255) * light + Doom.FOG_B * inv) | 0;
    return (255 << 24) | (b << 16) | (g << 8) | r;
  };

  Doom.clamp = function (v, a, b) {
    return v < a ? a : (v > b ? b : v);
  };

  /* Разница углов в диапазоне -π…π. */
  Doom.angDiff = function (a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  /* Детерминированный ГПСЧ, чтобы текстуры не мигали между кадрами. */
  Doom.makeRand = function (seed) {
    var s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Doom.formatTime = function (t) {
    var s = Math.max(0, Math.floor(t));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };
})();
