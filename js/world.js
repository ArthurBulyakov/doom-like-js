'use strict';

/*
 * Игрок, стражи, двери, подбор предметов и столкновения.
 * Страж не строит путь по графу: идёт прямо на последнюю
 * увиденную точку и скользит вдоль стен отдельными осями.
 * Этого хватает для комнат; в комментарии к chase это сказано явно.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  var MOVE = 2.45;
  var STRAFE = 2.05;
  var TURN_KEYS = 1.9;
  var PITCH_KEYS = 90;
  var MOUSE_YAW = 0.0032;
  var MOUSE_PITCH = 0.42;
  var SHOOT_COOL = 0.42;
  var SHOT_DMG = 25;
  var HIT_R = 0.36;
  var SIGHT = 9.5;
  var ATTACK_R = 0.9;
  var FOV = 1.15;

  function circleAabb(cx, cy, r, x0, y0, x1, y1) {
    var nx = cx < x0 ? x0 : (cx > x1 ? x1 : cx);
    var ny = cy < y0 ? y0 : (cy > y1 ? y1 : cy);
    var dx = cx - nx;
    var dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  /* self — тот, кто двигается: себя и мёртвых не учитываем. */
  Doom.blocked = function (game, x, y, radius, self) {
    var grid = game.grid;
    var x0 = Math.floor(x - radius);
    var x1 = Math.floor(x + radius);
    var y0 = Math.floor(y - radius);
    var y1 = Math.floor(y + radius);
    for (var cy = y0; cy <= y1; cy++) {
      for (var cx = x0; cx <= x1; cx++) {
        if (cy < 0 || cx < 0 || cy >= game.h || cx >= game.w) return true;
        var tile = grid[cy][cx];
        if (tile === Doom.TILE.EMPTY) continue;
        if (tile === Doom.TILE.DOOR) {
          var door = game.doorAt[cy][cx];
          if (doorBlocks(door, x, y, radius)) return true;
          continue;
        }
        if (circleAabb(x, y, radius, cx, cy, cx + 1, cy + 1)) return true;
      }
    }
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.alive || e === self) continue;
      var dx = e.x - x;
      var dy = e.y - y;
      var reach = radius + e.radius;
      if (dx * dx + dy * dy < reach * reach) return true;
    }
    if (self !== game.player && game.player) {
      var px = game.player.x - x;
      var py = game.player.y - y;
      var pr = radius + game.player.radius;
      if (px * px + py * py < pr * pr) return true;
    }
    return false;
  };

  function doorBlocks(door, x, y, radius) {
    if (!door || door.pos >= 0.98) return false;
    var t = 0.12;
    if (door.axis === 'v') {
      return circleAabb(
        x, y, radius,
        door.x + 0.5 - t, door.y + door.pos,
        door.x + 0.5 + t, door.y + 1
      );
    }
    return circleAabb(
      x, y, radius,
      door.x + door.pos, door.y + 0.5 - t,
      door.x + 1, door.y + 0.5 + t
    );
  }

  /* Шаг 0.08 не перепрыгивает клетку стены шириной 1. */
  Doom.lineOfSight = function (x0, y0, x1, y1, game) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var dist = Math.hypot(dx, dy);
    if (dist < 0.001) return true;
    var steps = Math.ceil(dist / 0.08);
    for (var i = 1; i < steps; i++) {
      var x = x0 + dx * (i / steps);
      var y = y0 + dy * (i / steps);
      if (Math.hypot(x1 - x, y1 - y) < 0.25) return true;
      var cx = x | 0;
      var cy = y | 0;
      if (cy < 0 || cx < 0 || cy >= game.h || cx >= game.w) return false;
      var tile = game.grid[cy][cx];
      if (tile === Doom.TILE.EMPTY) continue;
      if (tile === Doom.TILE.DOOR) {
        var door = game.doorAt[cy][cx];
        if (door && door.pos > 0.62) continue;
        return false;
      }
      return false;
    }
    return true;
  };

  function tryMove(game, body, mx, my) {
    var moved = false;
    if (!Doom.blocked(game, body.x + mx, body.y, body.radius, body)) {
      body.x += mx;
      moved = true;
    }
    if (!Doom.blocked(game, body.x, body.y + my, body.radius, body)) {
      body.y += my;
      moved = true;
    }
    return moved;
  }

  function Player() {
    this.radius = 0.2;
    this.planeLen = 0.66;
    this.hp = 100;
    this.ammo = 24;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.dirX = 1;
    this.dirY = 0;
    this.planeX = 0;
    this.planeY = 0.66;
    this.pitch = 0;
    this.hurt = 0;
    this.fireT = 0;
    this.cool = 0;
    this.bob = 0;
    this.bobPhase = 0;
  }

  Player.prototype.reset = function (start) {
    this.x = start.x + 0.5;
    this.y = start.y + 0.5;
    this.setAngle(start.angle);
    this.hp = 100;
    this.ammo = 24;
    this.pitch = 0;
    this.hurt = 0;
    this.fireT = 0;
    this.cool = 0.3;
    this.bob = 0;
    this.bobPhase = 0;
  };

  Player.prototype.setAngle = function (a) {
    this.angle = a;
    this.dirX = Math.cos(a);
    this.dirY = Math.sin(a);
    this.planeX = -this.dirY * this.planeLen;
    this.planeY = this.dirX * this.planeLen;
  };

  Player.prototype.control = function (dt, inp, game) {
    this.setAngle(this.angle + inp.turn * TURN_KEYS * dt + inp.mx * MOUSE_YAW);
    this.pitch = Doom.clamp(
      this.pitch + inp.look * PITCH_KEYS * dt - inp.my * MOUSE_PITCH,
      -110,
      110
    );
    if (this.cool > 0) this.cool -= dt;

    var moving = inp.forward !== 0 || inp.strafe !== 0;
    if (moving) {
      var sp = (inp.forward !== 0 ? MOVE : STRAFE) * dt;
      var rx = -this.dirY;
      var ry = this.dirX;
      var mx = (this.dirX * inp.forward + rx * inp.strafe) * sp;
      var my = (this.dirY * inp.forward + ry * inp.strafe) * sp;
      /* Нормируем диагональ, чтобы W+D не ускоряли. */
      if (inp.forward !== 0 && inp.strafe !== 0) {
        mx *= 0.7071;
        my *= 0.7071;
      }
      tryMove(game, this, mx, my);
      this.bobPhase += dt * 9;
      this.bob = 1;
    } else {
      this.bob = 0;
    }

    if (inp.shoot && this.cool <= 0) this.shoot(game);
    if (inp.use) this.tryUse(game);
  };

  /*
   * Попадание — круг вокруг стража и луч той же функцией, что рисует стены.
   * Пуля не проходит сквозь стену и закрытую дверь: сравниваем дальность
   * с первым попаданием cast().
   */
  Player.prototype.shoot = function (game) {
    if (game.state !== 'play') return;
    if (this.ammo <= 0) {
      this.cool = 0.25;
      game.audio.dry();
      game.flash('Нет патронов');
      return;
    }
    this.ammo -= 1;
    this.cool = SHOOT_COOL;
    this.fireT = 0.18;
    game.audio.shoot();

    var hit = Doom.cast(this.x, this.y, this.dirX, this.dirY, game.grid, game.doorAt);
    var best = null;
    var bestAlong = hit.perp;
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.alive) continue;
      var dx = e.x - this.x;
      var dy = e.y - this.y;
      var along = dx * this.dirX + dy * this.dirY;
      if (along < 0.2 || along > bestAlong) continue;
      var lat = Math.abs(dx * this.dirY - dy * this.dirX);
      if (lat > HIT_R) continue;
      bestAlong = along;
      best = e;
    }
    if (best) damageEnemy(best, SHOT_DMG, game);

    for (var j = 0; j < game.enemies.length; j++) {
      var g = game.enemies[j];
      if (!g.alive || g === best) continue;
      var sx = g.x - this.x;
      var sy = g.y - this.y;
      if (sx * sx + sy * sy < 121) {
        g.alert = true;
        g.lastX = this.x;
        g.lastY = this.y;
      }
    }
  };

  /*
   * Что прямо перед лицом: шагаем взглядом по клеткам и берём
   * первую дверь или рубильник. Стена обрывает луч, поэтому
   * рубильник за стеной не нажимается.
   */
  Player.prototype.focusedThing = function (game) {
    for (var dist = 0.3; dist <= 1.35; dist += 0.25) {
      var cx = (this.x + this.dirX * dist) | 0;
      var cy = (this.y + this.dirY * dist) | 0;
      if (cy < 0 || cx < 0 || cy >= game.h || cx >= game.w) break;
      if (cx === game.exit.x && cy === game.exit.y) return { type: 'exit' };
      var door = game.doorAt[cy][cx];
      if (door) return { type: 'door', door: door };
      var tile = game.grid[cy][cx];
      if (tile !== Doom.TILE.EMPTY) break;
    }
    return null;
  };

  Player.prototype.tryUse = function (game) {
    if (game.state !== 'play') return;
    var t = this.focusedThing(game);
    if (!t) return;
    if (t.type === 'exit') {
      game.win();
      return;
    }
    var door = t.door;
    if (door.state === 'open' || door.state === 'opening') {
      door.state = 'closing';
      game.flash('Дверь закрывается');
    } else {
      door.state = 'opening';
      game.flash('Дверь открывается');
    }
    game.audio.door();
  };

  Player.prototype.damage = function (n, game) {
    if (game.state !== 'play' || this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - n);
    this.hurt = 0.75;
    game.audio.hurt();
  };

  function damageEnemy(e, n, game) {
    if (!e.alive) return;
    e.hp -= n;
    e.alert = true;
    e.pain = 0.16;
    e.lastX = game.player.x;
    e.lastY = game.player.y;
    if (e.hp <= 0) {
      e.alive = false;
      e.hp = 0;
      game.kills += 1;
      game.audio.enemyDie();
    } else {
      game.audio.hit();
    }
  }

  function enemyDist(e, game) {
    var dx = game.player.x - e.x;
    var dy = game.player.y - e.y;
    return { dx: dx, dy: dy, dist: Math.hypot(dx, dy) };
  }

  function canSee(e, game, info) {
    if (info.dist > SIGHT) return false;
    if (!e.alert) {
      var ang = Math.atan2(info.dy, info.dx);
      if (Math.abs(Doom.angDiff(ang, e.facing)) > FOV) return false;
    }
    return Doom.lineOfSight(e.x, e.y, game.player.x, game.player.y, game);
  }

  function updateEnemy(e, dt, game) {
    if (!e.alive) return;
    e.attackCd -= dt;
    var info = enemyDist(e, game);
    var sees = canSee(e, game, info);

    if (sees) {
      if (!e.alert) game.audio.alert();
      e.alert = true;
      e.lastX = game.player.x;
      e.lastY = game.player.y;
      e.lost = 0;
      e.facing = Math.atan2(info.dy, info.dx);
    } else {
      e.lost += dt;
    }

    if (e.swing > 0) {
      e.swing -= dt;
      e.mode = 'attack';
      if (!e.didHit && e.swing <= 0.2) {
        e.didHit = true;
        var now = enemyDist(e, game);
        if (now.dist < ATTACK_R + 0.25 && Doom.lineOfSight(e.x, e.y, game.player.x, game.player.y, game)) {
          game.player.damage(12, game);
          game.audio.enemyAttack();
        }
      }
    }

    if (e.pain > 0) {
      e.pain -= dt;
      e.mode = 'pain';
      return;
    }
    if (e.swing > 0) return;
    if (!e.alert) {
      e.mode = 'idle';
      e.walk += dt * 0.5;
      return;
    }

    if (sees && info.dist < ATTACK_R && e.attackCd <= 0) {
      e.swing = 0.48;
      e.didHit = false;
      e.attackCd = 1.05;
      e.mode = 'attack';
      return;
    }

    var tx = sees ? game.player.x : e.lastX;
    var ty = sees ? game.player.y : e.lastY;
    var tdx = tx - e.x;
    var tdy = ty - e.y;
    var td = Math.hypot(tdx, tdy);
    if (!sees && td < 0.35) {
      e.mode = 'idle';
      if (e.lost > 4) e.alert = false;
      return;
    }
    e.mode = 'chase';
    var sp = e.speed * dt;
    var mx = td > 0.001 ? (tdx / td) * sp : 0;
    var my = td > 0.001 ? (tdy / td) * sp : 0;
    /* Не подходим вплотную: дальше бьём, а не толкаем. */
    if (sees && info.dist < 0.55) return;
    if (!tryMove(game, e, mx, my)) {
      tryMove(game, e, my, 0);
      tryMove(game, e, 0, mx);
    }
    e.walk += dt;
    e.facing = Math.atan2(tdy, tdx);
  }

  function updateDoor(door, dt, game) {
    var speed = 1.4 * dt;
    if (door.state === 'opening') {
      door.pos = Math.min(1, door.pos + speed);
      if (door.pos >= 1) {
        door.state = 'open';
        door.timer = 3.2;
      }
    } else if (door.state === 'open') {
      door.timer -= dt;
      if (door.timer <= 0 && !doorOccupied(door, game)) door.state = 'closing';
    } else if (door.state === 'closing') {
      if (doorOccupied(door, game)) {
        door.state = 'opening';
        return;
      }
      door.pos = Math.max(0, door.pos - speed);
      if (door.pos <= 0) door.state = 'closed';
    }
  }

  function doorOccupied(door, game) {
    var cx = door.x + 0.5;
    var cy = door.y + 0.5;
    if (Math.abs(game.player.x - cx) < 0.62 && Math.abs(game.player.y - cy) < 0.62) return true;
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.alive) continue;
      if (Math.abs(e.x - cx) < 0.62 && Math.abs(e.y - cy) < 0.62) return true;
    }
    return false;
  }

  function updatePickup(item, game) {
    if (item.taken) return;
    var dx = game.player.x - item.x;
    var dy = game.player.y - item.y;
    if (dx * dx + dy * dy > 0.36) return;
    if (item.kind === 'health') {
      if (game.player.hp >= 100) return;
      game.player.hp = Math.min(100, game.player.hp + 25);
      game.audio.pickup('health');
      game.flash('Аптечка +25');
    } else {
      if (game.player.ammo >= 99) return;
      game.player.ammo = Math.min(99, game.player.ammo + 8);
      game.audio.pickup('ammo');
      game.flash('Патроны +8');
    }
    item.taken = true;
  }

  Doom.Player = Player;
  Doom.updateEnemy = updateEnemy;
  Doom.updateDoor = updateDoor;
  Doom.updatePickup = updatePickup;
})();
