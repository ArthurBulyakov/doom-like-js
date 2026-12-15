'use strict';

/* Сборка страницы: цикл кадров, экраны меню / смерти / победы. */
(function () {
  var canvas = document.getElementById('view');
  var game = new Doom.Game(canvas);
  window.game = game;

  if (new URLSearchParams(location.search).get('desktop') === '1') {
    var desk = document.getElementById('hint-desktop');
    if (desk) desk.hidden = false;
  }

  var screenStart = document.getElementById('screen-start');
  var screenDead = document.getElementById('screen-dead');
  var screenWon = document.getElementById('screen-won');

  function begin() {
    game.audio.unlock();
    if (game.state === 'menu') game.start();
    if (game.state === 'play') {
      var lock = canvas.requestPointerLock && canvas.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
  }

  function restart() {
    game.audio.unlock();
    game.restart();
    begin();
  }

  document.getElementById('btn-start').addEventListener('click', begin);
  screenStart.addEventListener('click', begin);
  document.getElementById('btn-restart-dead').addEventListener('click', function (e) {
    e.stopPropagation();
    restart();
  });
  document.getElementById('btn-restart-won').addEventListener('click', function (e) {
    e.stopPropagation();
    restart();
  });

  canvas.addEventListener('mousedown', function () {
    if (game.state === 'play') begin();
  });

  window.addEventListener('keydown', function (e) {
    game.audio.unlock();
    if (game.state === 'menu' && (e.code === 'Enter' || e.code === 'Space')) begin();
    if ((game.state === 'dead' || game.state === 'won') && e.code === 'KeyR' && !e.repeat) {
      restart();
    }
  });

  function syncScreens() {
    game.pointerLocked = document.pointerLockElement === canvas;
    screenStart.hidden = game.state !== 'menu';
    screenDead.hidden = game.state !== 'dead';
    screenWon.hidden = game.state !== 'won';
    document.body.dataset.state = game.state;
    if (game.state === 'dead' || game.state === 'won') {
      var prefix = game.state === 'dead' ? 'dead' : 'won';
      document.getElementById(prefix + '-kills').textContent = String(game.kills);
      document.getElementById(prefix + '-time').textContent = Doom.formatTime(game.time);
    }
  }

  var last = performance.now();
  function frame(now) {
    var dt = (now - last) / 1000;
    last = now;
    game.update(dt);
    game.draw();
    syncScreens();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
