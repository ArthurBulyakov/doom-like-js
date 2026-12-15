'use strict';

/*
 * Состояния партии: меню, игра, смерть, победа.
 * window.game — этот объект, его можно потрогать из консоли.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  function Game(canvas) {
    this.canvas = canvas;
    this.input = new Doom.Input(canvas);
    this.audio = new Doom.AudioSys();
    this.textures = Doom.createTextures();
    this.sprites = Doom.createSprites();
    this.renderer = new Doom.Renderer(canvas, this.textures, this.sprites);
    this.player = new Doom.Player();
    this.state = 'menu';
    this.time = 0;
    this.menuT = 0;
    this.kills = 0;
    this.message = '';
    this.messageT = 0;
    this.hint = '';
    this.showMap = false;
    this.pointerLocked = false;
    this.suspended = false;
    this.load();
  }

  Game.prototype.load = function () {
    var level = Doom.parseLevel();
    this.grid = level.grid;
    this.doorAt = level.doorAt;
    this.doors = level.doors;
    this.enemies = level.enemies;
    this.pickups = level.pickups;
    this.exit = level.exit;
    this.w = level.w;
    this.h = level.h;
    this.spawn = level.start;
    this.player.reset(level.start);
    this.kills = 0;
    this.time = 0;
    this.message = '';
    this.messageT = 0;
    this.hint = '';
    this.showMap = false;
  };

  Game.prototype.start = function () {
    if (this.state !== 'menu') return;
    this.state = 'play';
    this.time = 0;
    this.player.pitch = 0;
    this.player.cool = 0.35;
  };

  Game.prototype.restart = function () {
    this.load();
    this.state = 'play';
    this.player.cool = 0.2;
  };

  Game.prototype.win = function () {
    if (this.state !== 'play') return;
    this.state = 'won';
    this.hint = '';
    this.message = '';
    this.messageT = 0;
    this.audio.win();
  };

  Game.prototype.flash = function (text) {
    this.message = text;
    this.messageT = 1.35;
  };

  Game.prototype.update = function (dt) {
    if (dt > 0.05) dt = 0.05;
    var p = this.player;
    if (p.hurt > 0) p.hurt = Math.max(0, p.hurt - dt * 1.8);
    if (p.fireT > 0) p.fireT = Math.max(0, p.fireT - dt);
    if (this.messageT > 0) this.messageT -= dt;

    if (this.state === 'menu') {
      this.menuT += dt;
      p.pitch = Math.sin(this.menuT * 0.55) * 10;
      this.hint = '';
      return;
    }
    if (this.suspended || this.state !== 'play') return;

    this.time += dt;
    var inp = this.input.sample();
    this.showMap = inp.map;
    p.control(dt, inp, this);

    var i;
    for (i = 0; i < this.doors.length; i++) Doom.updateDoor(this.doors[i], dt, this);
    for (i = 0; i < this.enemies.length; i++) Doom.updateEnemy(this.enemies[i], dt, this);
    for (i = 0; i < this.pickups.length; i++) Doom.updatePickup(this.pickups[i], this);

    this.hint = this.computeHint();

    if (p.hp <= 0) {
      p.hp = 0;
      this.state = 'dead';
      this.hint = '';
      this.audio.playerDie();
    }
  };

  Game.prototype.computeHint = function () {
    var t = this.player.focusedThing(this);
    if (t && t.type === 'exit') return 'E — рубильник выхода';
    if (t && t.type === 'door') {
      var open = t.door.state === 'open' || t.door.state === 'opening';
      return open ? 'E — закрыть дверь' : 'E — открыть дверь';
    }
    if (!this.pointerLocked) return 'Щёлкните, чтобы включить мышь';
    return '';
  };

  Game.prototype.draw = function () {
    this.renderer.render(this);
  };

  Doom.Game = Game;
})();
