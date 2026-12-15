'use strict';

/*
 * Кадр собирается в таком порядке:
 *   1. Пол и потолок горизонтальными полосами (у каждой полосы своя даль).
 *   2. Стены: по лучу на столбец, в z-буфер пишется глубина.
 *   3. Спрайты — плоские билборды, дальние раньше ближних.
 *      Столбец спрайта рисуется, только если он ближе стены в z-буфере.
 *   4. Оружие и вспышка уже в экранных координатах, без тумана.
 *   5. Красная вспышка урона, подсказка, панель, карта по Tab.
 *
 * Взгляд вверх/вниз — это сдвиг горизонта (y-shearing), как в
 * программном DOOM: лучи остаются горизонтальными, «ползёт» линия горизонта.
 * Прицел поэтому сидит на горизонте, а не в геометрическом центре экрана:
 * туда же попадает центральный луч hitscan.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};

  function frac64(v) {
    var f = v - Math.floor(v);
    var t = (f * 64) | 0;
    return t < 0 ? 0 : (t > 63 ? 63 : t);
  }

  function Renderer(canvas, textures, sprites) {
    this.w = Doom.VIEW_W;
    this.h = Doom.VIEW_H;
    this.hudH = Doom.HUD_H;
    this.textures = textures;
    this.sprites = sprites;
    canvas.width = this.w;
    canvas.height = this.h + this.hudH;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.image = this.ctx.createImageData(this.w, this.h);
    this.pixels = new Uint32Array(
      this.image.data.buffer,
      this.image.data.byteOffset,
      this.w * this.h
    );
    this.zbuf = new Float32Array(this.w);
    this.font = 'Inter, "Noto Sans", "Liberation Sans", "DejaVu Sans", sans-serif';
  }

  Renderer.prototype.render = function (game) {
    var ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    this.drawFloors(game.player);
    this.drawWalls(game);
    this.drawSprites(game);
    this.drawCrosshair(game.player);
    this.ctx.putImageData(this.image, 0, 0);
    this.drawWeapon(game.player);
    this.drawHurt(game.player);
    this.drawHint(game);
    this.drawHud(game);
    if (game.showMap) this.drawMinimap(game);
  };

  Renderer.prototype.drawFloors = function (player) {
    var w = this.w;
    var h = this.h;
    var buf = this.pixels;
    var horizon = (h / 2 + player.pitch) | 0;
    var dirX = player.dirX;
    var dirY = player.dirY;
    var planeX = player.planeX;
    var planeY = player.planeY;
    var floorTex = this.textures.floor.data;
    var ceilTex = this.textures.ceil.data;
    var fog = Doom.FOG;

    for (var y = 0; y < h; y++) {
      var row = y * w;
      if (y === horizon) {
        for (var xf = 0; xf < w; xf++) buf[row + xf] = fog;
        continue;
      }
      var ceiling = y < horizon;
      var p = ceiling ? horizon - y : y - horizon;
      var rowDist = (h * 0.5) / p;
      if (p < 1 || rowDist > 22) {
        for (var xg = 0; xg < w; xg++) buf[row + xg] = fog;
        continue;
      }
      var light = 1 - rowDist * (ceiling ? 0.085 : 0.07);
      if (ceiling) light *= 0.75;
      if (light < 0) light = 0;
      var stepX = rowDist * (2 * planeX) / w;
      var stepY = rowDist * (2 * planeY) / w;
      var fx = player.x + rowDist * (dirX - planeX);
      var fy = player.y + rowDist * (dirY - planeY);
      var tex = ceiling ? ceilTex : floorTex;
      for (var x = 0; x < w; x++) {
        buf[row + x] = Doom.shade(tex[frac64(fy) * 64 + frac64(fx)], light);
        fx += stepX;
        fy += stepY;
      }
    }
  };

  Renderer.prototype.drawWalls = function (game) {
    var w = this.w;
    var h = this.h;
    var player = game.player;
    var buf = this.pixels;
    var zbuf = this.zbuf;
    var horizon = (h / 2 + player.pitch) | 0;
    var byTile = this.textures.byTile;

    for (var x = 0; x < w; x++) {
      var cameraX = 2 * x / w - 1;
      var rayDirX = player.dirX + player.planeX * cameraX;
      var rayDirY = player.dirY + player.planeY * cameraX;
      var hit = Doom.cast(player.x, player.y, rayDirX, rayDirY, game.grid, game.doorAt);
      zbuf[x] = hit.perp;

      var lineH = (h / hit.perp) | 0;
      if (lineH < 1) lineH = 1;
      var drawStart = (-lineH / 2 + horizon) | 0;
      var drawEnd = (lineH / 2 + horizon) | 0;
      var y0 = drawStart < 0 ? 0 : drawStart;
      var y1 = drawEnd >= h ? h - 1 : drawEnd;
      var tex = byTile[hit.tile] || this.textures.stone;
      var step = tex.h / lineH;
      var texPos = (y0 - horizon + lineH / 2) * step;
      var light = 1 - hit.perp * 0.068;
      if (!hit.door && hit.side === 1) light *= 0.72;
      if (light < 0) light = 0;
      var texX = hit.texX;
      var data = tex.data;
      var tw = tex.w;

      for (var y = y0; y <= y1; y++) {
        var texY = texPos | 0;
        if (texY < 0) texY = 0;
        else if (texY >= tex.h) texY = tex.h - 1;
        buf[y * w + x] = Doom.shade(data[texY * tw + texX], light);
        texPos += step;
      }
    }
  };

  Renderer.prototype.drawSprites = function (game) {
    var list = [];
    var player = game.player;
    var sprites = this.sprites;
    var i;

    for (i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      var spr;
      if (!e.alive) spr = sprites.enemyDead;
      else if (e.mode === 'attack') spr = sprites.enemyAttack;
      else if (((e.walk * 5) | 0) & 1) spr = sprites.enemyWalk1;
      else spr = sprites.enemyWalk0;
      list.push({
        x: e.x,
        y: e.y,
        spr: spr,
        scale: e.alive ? 0.9 : 0.36,
        bob: 0,
        tint: e.alive && e.pain > 0
      });
    }
    for (i = 0; i < game.pickups.length; i++) {
      var p = game.pickups[i];
      if (p.taken) continue;
      list.push({
        x: p.x,
        y: p.y,
        spr: p.kind === 'health' ? sprites.health : sprites.ammo,
        scale: 0.34,
        bob: Math.sin(game.time * 3 + p.phase) * 8,
        tint: false
      });
    }

    for (i = 0; i < list.length; i++) {
      var dx = list[i].x - player.x;
      var dy = list[i].y - player.y;
      list[i].dist2 = dx * dx + dy * dy;
    }
    list.sort(function (a, b) { return b.dist2 - a.dist2; });

    for (i = 0; i < list.length; i++) this.blitSprite(player, list[i]);
  };

  Renderer.prototype.blitSprite = function (player, ent) {
    var spr = ent.spr;
    var w = this.w;
    var h = this.h;
    var dx = ent.x - player.x;
    var dy = ent.y - player.y;
    var invDet = 1 / (player.planeX * player.dirY - player.dirX * player.planeY);
    var tx = invDet * (player.dirY * dx - player.dirX * dy);
    var ty = invDet * (-player.planeY * dx + player.planeX * dy);
    if (ty <= 0.08) return;

    var horizon = (h / 2 + player.pitch) | 0;
    var screenX = (w / 2) * (1 + tx / ty);
    var fullH = h / ty;
    var sprH = Math.abs(fullH * ent.scale);
    var sprW = sprH * (spr.w / spr.h);
    var startY = horizon + fullH / 2 - sprH + ent.bob;
    var startX = screenX - sprW / 2;
    var light = 1 - ty * 0.068;
    if (light < 0) light = 0;
    if (ent.tint) light = Math.min(1, light + 0.45);

    var x0 = startX | 0;
    var x1 = (startX + sprW) | 0;
    var y0 = startY | 0;
    var y1 = (startY + sprH) | 0;
    if (x1 < 0 || x0 >= w || y1 < 0 || y0 >= h) return;

    var buf = this.pixels;
    var zbuf = this.zbuf;
    var data = spr.data;
    var sw = spr.w;
    var sh = spr.h;

    for (var sx = x0; sx <= x1; sx++) {
      if (sx < 0 || sx >= w) continue;
      if (ty >= zbuf[sx]) continue;
      var u = ((sx - startX) / sprW) * sw;
      var ui = u | 0;
      if (ui < 0 || ui >= sw) continue;
      for (var sy = y0; sy <= y1; sy++) {
        if (sy < 0 || sy >= h) continue;
        var v = ((sy - startY) / sprH) * sh;
        var vi = v | 0;
        if (vi < 0 || vi >= sh) continue;
        var col = data[vi * sw + ui];
        if ((col >>> 24) === 0) continue;
        if (ent.tint) {
          var r = ((col & 255) + 255) >> 1;
          var g = (((col >> 8) & 255) + 180) >> 1;
          var b = ((col >> 16) & 255) >> 1;
          col = Doom.rgba(r, g, b);
        }
        buf[sy * w + sx] = Doom.shade(col, light);
      }
    }
  };

  Renderer.prototype.drawCrosshair = function (player) {
    var x = this.w >> 1;
    var y = (this.h / 2 + player.pitch) | 0;
    var buf = this.pixels;
    var light = Doom.rgba(243, 234, 215);
    var dark = Doom.rgba(8, 8, 10);
    var marks = [[0, -4], [0, -3], [0, 3], [0, 4], [-4, 0], [-3, 0], [3, 0], [4, 0]];
    var i;
    for (i = 0; i < marks.length; i++) plot(buf, this.w, this.h, x + marks[i][0], y + marks[i][1], light);
    var outline = [[0, -5], [0, 5], [-5, 0], [5, 0], [0, -2], [0, 2], [-2, 0], [2, 0]];
    for (i = 0; i < outline.length; i++) plot(buf, this.w, this.h, x + outline[i][0], y + outline[i][1], dark);
  };

  function plot(buf, w, h, x, y, c) {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    buf[y * w + x] = c;
  }

  Renderer.prototype.drawWeapon = function (player) {
    var spr = player.fireT > 0.06 ? this.sprites.gunFire : this.sprites.gunIdle;
    if (!spr.canvas) return;
    var bobX = player.bob ? Math.cos(player.bobPhase) * 8 : 0;
    var bobY = player.bob ? Math.abs(Math.sin(player.bobPhase)) * 6 : 0;
    /* Отдача не больше одного кадра выстрела, даже если таймер чуть больше. */
    var recoil = Math.min(16, Math.max(0, player.fireT) * (16 / 0.18));
    var dx = (this.w - spr.w) / 2 + bobX;
    var dy = this.h - spr.h + 16 + bobY - recoil;
    this.ctx.drawImage(spr.canvas, dx, dy);
    if (player.fireT > 0.1 && this.sprites.flash.canvas) {
      this.ctx.drawImage(this.sprites.flash.canvas, dx + spr.w / 2 - 18, dy - 6, 36, 36);
    }
  };

  Renderer.prototype.drawHurt = function (player) {
    if (player.hurt <= 0) return;
    this.ctx.fillStyle = 'rgba(170, 16, 16, ' + (player.hurt * 0.5).toFixed(3) + ')';
    this.ctx.fillRect(0, 0, this.w, this.h);
  };

  Renderer.prototype.drawHint = function (game) {
    var text = (game.messageT > 0 && game.message) ? game.message : game.hint;
    if (!text) return;
    var ctx = this.ctx;
    ctx.font = '14px ' + this.font;
    ctx.textBaseline = 'middle';
    var tw = ctx.measureText(text).width;
    var x = (this.w - tw) / 2;
    var y = this.h - 22;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x - 8, y - 11, tw + 16, 22);
    ctx.fillStyle = '#f3ead7';
    ctx.fillText(text, x, y);
  };

  Renderer.prototype.drawHud = function (game) {
    var ctx = this.ctx;
    var y0 = this.h;
    var p = game.player;
    ctx.fillStyle = '#12100e';
    ctx.fillRect(0, y0, this.w, this.hudH);
    ctx.fillStyle = '#e6c27a';
    ctx.fillRect(0, y0, this.w, 2);

    var face = p.hp > 60 ? this.sprites.faceOk : (p.hp > 30 ? this.sprites.faceMid : this.sprites.faceLow);
    if (face.canvas) ctx.drawImage(face.canvas, 12, y0 + 12, 52, 52);

    ctx.textBaseline = 'top';
    ctx.font = '11px ' + this.font;
    ctx.fillStyle = '#a89880';
    ctx.fillText('ЗДОРОВЬЕ', 78, y0 + 14);
    ctx.fillText('ПАТРОНЫ', 196, y0 + 14);
    ctx.fillText('УБИЙСТВА', 310, y0 + 14);
    ctx.fillText('БУНКЕР', 404, y0 + 14);

    ctx.font = 'bold 26px ' + this.font;
    ctx.fillStyle = p.hp > 60 ? '#b7d39a' : (p.hp > 30 ? '#e6c27a' : '#e06a5c');
    ctx.fillText(String(Math.max(0, p.hp | 0)), 78, y0 + 30);
    ctx.fillStyle = p.ammo > 0 ? '#f3ead7' : '#e06a5c';
    ctx.fillText(String(p.ammo | 0), 196, y0 + 30);
    ctx.fillStyle = '#f3ead7';
    ctx.fillText(String(game.kills | 0), 310, y0 + 30);
    ctx.font = 'bold 20px ' + this.font;
    ctx.fillText(Doom.formatTime(game.state === 'menu' ? 0 : game.time), 404, y0 + 34);

    ctx.fillStyle = '#3a342c';
    ctx.fillRect(78, y0 + 62, 72, 4);
    ctx.fillStyle = p.hp > 30 ? '#7d9a62' : '#e06a5c';
    ctx.fillRect(78, y0 + 62, 72 * Doom.clamp(p.hp / 100, 0, 1), 4);
  };

  Renderer.prototype.drawMinimap = function (game) {
    var ctx = this.ctx;
    var scale = 6;
    var ox = 8;
    var oy = 8;
    var mw = game.w * scale;
    var mh = game.h * scale;
    ctx.fillStyle = 'rgba(6, 7, 10, 0.78)';
    ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);

    var grid = game.grid;
    var T = Doom.TILE;
    for (var y = 0; y < game.h; y++) {
      for (var x = 0; x < game.w; x++) {
        var tile = grid[y][x];
        var color = '#1c1e24';
        if (tile === T.STONE) color = '#8d8476';
        else if (tile === T.METAL) color = '#6d7e8a';
        else if (tile === T.RUST) color = '#8a5340';
        else if (tile === T.EXIT) color = '#3dcc6e';
        else if (tile === T.DOOR) {
          var door = game.doorAt[y][x];
          color = door && door.pos > 0.5 ? '#3f4a32' : '#c4a15a';
        }
        ctx.fillStyle = color;
        ctx.fillRect(ox + x * scale, oy + y * scale, scale - 1, scale - 1);
      }
    }

    var i;
    for (i = 0; i < game.pickups.length; i++) {
      var item = game.pickups[i];
      if (item.taken) continue;
      ctx.fillStyle = item.kind === 'health' ? '#d25050' : '#e6c27a';
      ctx.fillRect(ox + item.x * scale - 1, oy + item.y * scale - 1, 3, 3);
    }
    for (i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.alive) continue;
      ctx.fillStyle = '#ff4a32';
      ctx.fillRect(ox + e.x * scale - 1.5, oy + e.y * scale - 1.5, 4, 4);
    }

    var px = ox + game.player.x * scale;
    var py = oy + game.player.y * scale;
    ctx.fillStyle = '#f3ead7';
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(game.player.angle) * 6, py + Math.sin(game.player.angle) * 6);
    ctx.lineTo(px + Math.cos(game.player.angle + 2.4) * 4, py + Math.sin(game.player.angle + 2.4) * 4);
    ctx.lineTo(px + Math.cos(game.player.angle - 2.4) * 4, py + Math.sin(game.player.angle - 2.4) * 4);
    ctx.closePath();
    ctx.fill();
  };

  Doom.Renderer = Renderer;
})();
