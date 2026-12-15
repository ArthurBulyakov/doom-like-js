'use strict';

/*
 * Клавиатура и мышь.
 * Мышь крутит обзор только пока захвачен указатель (Pointer Lock):
 * иначе курсор по меню крутил бы камеру.
 * Стрелки — запасной обзор, если захват недоступен.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  function Input(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.mouseDown = false;
    this.useEdge = false;

    var self = this;

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Tab' || e.code === 'Space' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
      }
      self.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) self.useEdge = true;
    });

    window.addEventListener('keyup', function (e) {
      self.keys.delete(e.code);
    });

    window.addEventListener('blur', function () {
      self.keys.clear();
      self.mouseDown = false;
    });

    document.addEventListener('mousemove', function (e) {
      if (document.pointerLockElement !== canvas) return;
      self.mouseDX += e.movementX || 0;
      self.mouseDY += e.movementY || 0;
    });

    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      self.mouseDown = true;
    });

    window.addEventListener('mouseup', function (e) {
      if (e.button === 0) self.mouseDown = false;
    });

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });
  }

  /*
   * Снимок управления за кадр. Смещения мыши и край E сбрасываются,
   * зажатые клавиши — нет, чтобы движение было непрерывным.
   */
  Input.prototype.sample = function () {
    var k = this.keys;
    var snap = {
      forward: (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0),
      strafe: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      turn: (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0),
      look: (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0),
      shoot: k.has('Space') || this.mouseDown,
      use: this.useEdge,
      map: k.has('Tab'),
      mx: this.mouseDX,
      my: this.mouseDY
    };
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.useEdge = false;
    return snap;
  };

  Doom.Input = Input;
})();
