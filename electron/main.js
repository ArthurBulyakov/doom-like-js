'use strict';

/*
 * Окно рабочего стола. Игра остаётся обычными файлами index.html и js/:
 * Electron только открывает их. Node в страницу не подмешивается,
 * поэтому тот же index.html по-прежнему открывается в браузере.
 *
 * Мышь. Chromium внутри Electron умеет Pointer Lock так же, как браузер.
 * Захват по-прежнему запрашивает сама игра по щелчку «Начать».
 * Здесь мы явно разрешаем это разрешение, чтобы окно его не отклонило.
 */
const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

const INDEX = path.join(__dirname, '..', 'index.html');

function allowGamePermissions(ses) {
  ses.setPermissionRequestHandler(function (_wc, permission, callback) {
    callback(permission === 'pointerLock' || permission === 'fullscreen');
  });
  ses.setPermissionCheckHandler(function (_wc, permission) {
    return permission === 'pointerLock' || permission === 'fullscreen';
  });
}

function createWindow() {
  var win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#07080c',
    title: 'Бункер',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false
    }
  });

  win.setMenu(null);
  win.webContents.setWindowOpenHandler(function () {
    return { action: 'deny' };
  });

  win.webContents.on('before-input-event', function (event, input) {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  win.once('ready-to-show', function () {
    win.show();
    /* Большое окно на текущем мониторе. F11 — настоящий полный экран. */
    win.maximize();
  });

  win.loadFile(INDEX, { query: { desktop: '1' } });
  return win;
}

app.whenReady().then(function () {
  Menu.setApplicationMenu(null);
  allowGamePermissions(session.defaultSession);
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  app.quit();
});
