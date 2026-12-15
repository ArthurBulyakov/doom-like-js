'use strict';

/*
 * Один уровень: бункер из нескольких комнат и коридоров.
 * Символы карты:
 *   # камень   M металл   B ржавый пояс
 *   D дверь    X рубильник выхода (стена)
 *   . пол      S старт    E страж
 *   H аптечка  A патроны
 *
 * parseLevel проверяет, что от старта можно дойти до клетки
 * перед выходом, и что двери стоят в проёмах, а не в тупике.
 */
(function () {
  var Doom = window.Doom = window.Doom || {};
  var T = Doom.TILE;

  var ROWS = [
    '########################',
    '#S....E..M.............#',
    '#........M......A......#',
    '#..H.....D.............#',
    '#........M......E......#',
    '#........M.............#',
    '######.#####....########',
    '#......#........M......#',
    '#..E...#...E....M......#',
    '#......D........D...H..#',
    '#..A...M........M......#',
    '#......M....E...M..X...#',
    '########........M......#',
    '#...............D......#',
    '#....H..........M......#',
    '#........E.........E...#',
    '#......................#',
    '########################'
  ];

  function isWall(tile) {
    return tile >= T.STONE && tile <= T.EXIT;
  }

  function pushPickup(list, x, y, kind) {
    list.push({
      x: x + 0.5,
      y: y + 0.5,
      kind: kind,
      taken: false,
      phase: list.length * 1.7
    });
  }

  function makeEnemy(x, y, start) {
    var ex = x + 0.5;
    var ey = y + 0.5;
    return {
      x: ex,
      y: ey,
      hp: 50,
      alive: true,
      radius: 0.26,
      speed: 1.45,
      facing: Math.atan2((start.y + 0.5) - ey, (start.x + 0.5) - ex),
      alert: false,
      lastX: ex,
      lastY: ey,
      lost: 0,
      pain: 0,
      swing: 0,
      didHit: false,
      attackCd: 0.4,
      walk: Math.random() * 3,
      mode: 'idle'
    };
  }

  Doom.parseLevel = function () {
    var h = ROWS.length;
    var w = ROWS[0].length;
    var grid = [];
    var doorAt = [];
    var doors = [];
    var enemies = [];
    var pickups = [];
    var start = null;
    var exit = null;

    for (var y = 0; y < h; y++) {
      if (ROWS[y].length !== w) {
        throw new Error('Строка карты ' + y + ' имеет длину ' + ROWS[y].length + ', ожидалось ' + w);
      }
      grid[y] = [];
      doorAt[y] = [];
      for (var x = 0; x < w; x++) {
        var ch = ROWS[y].charAt(x);
        var tile = T.EMPTY;
        if (ch === '#') tile = T.STONE;
        else if (ch === 'M') tile = T.METAL;
        else if (ch === 'B') tile = T.RUST;
        else if (ch === 'X') {
          tile = T.EXIT;
          exit = { x: x, y: y };
        } else if (ch === 'D') tile = T.DOOR;
        else if (ch === 'S') start = { x: x, y: y };
        else if (ch === 'E') enemies.push({ cx: x, cy: y });
        else if (ch === 'H') pushPickup(pickups, x, y, 'health');
        else if (ch === 'A') pushPickup(pickups, x, y, 'ammo');
        else if (ch !== '.') throw new Error('Неизвестный символ карты: ' + ch);
        grid[y][x] = tile;
      }
    }

    if (!start) throw new Error('На карте нет старта S');
    if (!exit) throw new Error('На карте нет выхода X');

    for (var y2 = 0; y2 < h; y2++) {
      for (var x2 = 0; x2 < w; x2++) {
        if (grid[y2][x2] !== T.DOOR) continue;
        var wallN = isWall(grid[y2 - 1][x2]);
        var wallS = isWall(grid[y2 + 1][x2]);
        var wallW = isWall(grid[y2][x2 - 1]);
        var wallE = isWall(grid[y2][x2 + 1]);
        /* Ось панели: v — вертикаль (x = const), перекрывает ход на восток/запад. */
        var axis;
        if (wallN && wallS) axis = 'v';
        else if (wallW && wallE) axis = 'h';
        else throw new Error('Дверь не в проёме: ' + x2 + ',' + y2);
        var door = {
          x: x2,
          y: y2,
          axis: axis,
          pos: 0,
          state: 'closed',
          timer: 0
        };
        doors.push(door);
        doorAt[y2][x2] = door;
      }
    }

    var angle = 0;
    var look = [[1, 0, 0], [0, 1, Math.PI / 2], [-1, 0, Math.PI], [0, -1, -Math.PI / 2]];
    for (var i = 0; i < look.length; i++) {
      var nx = start.x + look[i][0];
      var ny = start.y + look[i][1];
      if (grid[ny][nx] === T.EMPTY) {
        angle = look[i][2];
        break;
      }
    }
    start.angle = angle;

    var guards = [];
    for (var e = 0; e < enemies.length; e++) {
      guards.push(makeEnemy(enemies[e].cx, enemies[e].cy, start));
    }

    var level = {
      grid: grid,
      doorAt: doorAt,
      doors: doors,
      enemies: guards,
      pickups: pickups,
      start: start,
      exit: exit,
      w: w,
      h: h
    };
    validate(level);
    return level;
  };

  function validate(level) {
    var grid = level.grid;
    var w = level.w;
    var h = level.h;
    for (var x = 0; x < w; x++) {
      if (!isWall(grid[0][x]) || !isWall(grid[h - 1][x])) {
        throw new Error('Карта без сплошной северной или южной стены');
      }
    }
    for (var y = 0; y < h; y++) {
      if (!isWall(grid[y][0]) || !isWall(grid[y][w - 1])) {
        throw new Error('Карта без сплошной боковой стены');
      }
    }
    if (level.doors.length < 1) throw new Error('Нужна хотя бы одна дверь');
    if (level.enemies.length < 3) throw new Error('Нужно несколько стражей');
    if (level.pickups.length < 2) throw new Error('Нужны аптечки и патроны');

    var seen = [];
    for (var yy = 0; yy < h; yy++) seen[yy] = [];
    var q = [{ x: level.start.x, y: level.start.y }];
    seen[level.start.y][level.start.x] = true;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var qi = 0; qi < q.length; qi++) {
      var c = q[qi];
      for (var d = 0; d < 4; d++) {
        var xx = c.x + dirs[d][0];
        var yx = c.y + dirs[d][1];
        if (seen[yx][xx]) continue;
        var tile = grid[yx][xx];
        if (tile !== T.EMPTY && tile !== T.DOOR) continue;
        seen[yx][xx] = true;
        q.push({ x: xx, y: yx });
      }
    }

    var exitNear = false;
    for (var k = 0; k < 4; k++) {
      var ex = level.exit.x + dirs[k][0];
      var ey = level.exit.y + dirs[k][1];
      if (seen[ey][ex]) exitNear = true;
    }
    if (!exitNear) throw new Error('До рубильника выхода нельзя дойти');

    for (var p = 0; p < level.pickups.length; p++) {
      var cellX = level.pickups[p].x | 0;
      var cellY = level.pickups[p].y | 0;
      if (!seen[cellY][cellX]) throw new Error('Предмет вне досягаемости');
    }
    for (var n = 0; n < level.enemies.length; n++) {
      var gx = level.enemies[n].x | 0;
      var gy = level.enemies[n].y | 0;
      if (!seen[gy][gx]) throw new Error('Страж стоит за стеной');
    }
  }
})();
