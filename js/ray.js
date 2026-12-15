'use strict';

/*
 * Один вертикальный луч: алгоритм DDA, как в Wolfenstein 3D.
 *
 * Направление луча НЕ нормировано. Для столбца экрана
 *   ray = dir + plane * cameraX,   cameraX от -1 до 1.
 * dir единичный и перпендикулярен plane, поэтому
 *   dot(ray, dir) = 1.
 * Из-за этого параметр t в уравнении точки pos + t * ray
 * сразу равен ПЕРПЕНДИКУЛЯРНОЙ глубине (расстоянию до плоскости
 * камеры), а не длине луча. Стены не «выгибаются» рыбьим глазом,
 * и делить на cos не нужно.
 *
 * Дверь — тонкая панель посередине своей клетки. Если луч попал
 * в уже открытую щель, DDA идёт дальше, в комнату за дверью.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};
  var T = Doom.TILE;

  Doom.cast = function (px, py, rayDirX, rayDirY, grid, doorAt) {
    var mapX = px | 0;
    var mapY = py | 0;
    var h = grid.length;
    var w = grid[0].length;

    var deltaX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
    var deltaY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
    var stepX, stepY, sideX, sideY;

    if (rayDirX < 0) {
      stepX = -1;
      sideX = (px - mapX) * deltaX;
    } else {
      stepX = 1;
      sideX = (mapX + 1 - px) * deltaX;
    }
    if (rayDirY < 0) {
      stepY = -1;
      sideY = (py - mapY) * deltaY;
    } else {
      stepY = 1;
      sideY = (mapY + 1 - py) * deltaY;
    }

    var side = 0;
    for (var guard = 0; guard < 64; guard++) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }

      if (mapX < 0 || mapY < 0 || mapX >= w || mapY >= h) {
        return { perp: 1e6, side: side, texX: 0, tile: T.STONE, mapX: mapX, mapY: mapY, door: false };
      }

      var tile = grid[mapY][mapX];
      if (tile === T.EMPTY) continue;

      if (tile === T.DOOR) {
        var door = doorAt[mapY][mapX];
        var hit = doorHit(px, py, rayDirX, rayDirY, door);
        if (hit === null) continue;
        if (hit === 'miss') continue;
        return hit;
      }

      var perp;
      if (side === 0) perp = (mapX - px + (1 - stepX) / 2) / rayDirX;
      else perp = (mapY - py + (1 - stepY) / 2) / rayDirY;
      if (perp < 0.0001) perp = 0.0001;

      var wallX = side === 0 ? py + perp * rayDirY : px + perp * rayDirX;
      wallX -= Math.floor(wallX);
      var texX = (wallX * 64) | 0;
      if (side === 0 && rayDirX > 0) texX = 63 - texX;
      if (side === 1 && rayDirY < 0) texX = 63 - texX;
      if (texX < 0) texX = 0;
      if (texX > 63) texX = 63;

      return {
        perp: perp,
        side: side,
        texX: texX,
        tile: tile,
        mapX: mapX,
        mapY: mapY,
        door: false
      };
    }

    return { perp: 1e6, side: 0, texX: 0, tile: T.STONE, mapX: mapX, mapY: mapY, door: false };
  };

  /*
   * Пересечение луча с панелью двери.
   * null  — луч не пересёк панель внутри клетки (идём дальше).
   * 'miss' — пересёк, но попал в щель (дверь приоткрыта).
   * объект — попал в саму панель.
   */
  function doorHit(px, py, rayDirX, rayDirY, door) {
    var perp, along;
    if (door.axis === 'v') {
      if (Math.abs(rayDirX) < 1e-8) return null;
      perp = (door.x + 0.5 - px) / rayDirX;
      if (perp <= 0) return null;
      var hitY = py + perp * rayDirY;
      if (hitY < door.y || hitY >= door.y + 1) return null;
      along = hitY - door.y;
    } else {
      if (Math.abs(rayDirY) < 1e-8) return null;
      perp = (door.y + 0.5 - py) / rayDirY;
      if (perp <= 0) return null;
      var hitX = px + perp * rayDirX;
      if (hitX < door.x || hitX >= door.x + 1) return null;
      along = hitX - door.x;
    }

    /* Панель уехала на door.pos: щель занимает [0, pos). */
    if (along < door.pos) return 'miss';

    var u = along - door.pos;
    var texX = (u * 64) | 0;
    if (texX < 0) texX = 0;
    if (texX > 63) texX = 63;
    if (perp < 0.0001) perp = 0.0001;

    return {
      perp: perp,
      side: 0,
      texX: texX,
      tile: Doom.TILE.DOOR,
      mapX: door.x,
      mapY: door.y,
      door: true
    };
  }
})();
