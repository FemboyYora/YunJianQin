'use strict';

const { app, BrowserWindow, Menu, shell, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_TITLE = '云间琴';
const INDEX_FILE = path.join(__dirname, 'index.html');

/* ------------------------------------------------------------------ */
/* 启动参数                                                             */
/* ------------------------------------------------------------------ */

// 打包后 argv[0] 是可执行文件；开发运行（electron .）时 argv[0..1] 是 electron 与目录
const rawArgs = process.argv.slice(app.isPackaged ? 1 : 2);
const argv = rawArgs.filter((a) => !a.startsWith('--inspect') && !a.startsWith('--remote-debugging'));

function flag(name) {
  return argv.includes(`--${name}`);
}

function option(name) {
  const withValue = argv.find((a) => a.startsWith(`--${name}=`));
  if (withValue) return withValue.slice(name.length + 3);
  return flag(name) ? '1' : null;
}

const launchOptions = {
  // --time=18:30 预览指定时段的背景（与网页版的 ?time= 等价）
  time: option('time'),
  // --debug 或环境变量 YJQ_DEBUG=1 时开放 window.__YJQ__ 调试接口
  debug: Boolean(option('debug')) || process.env.YJQ_DEBUG === '1',
  fullscreen: flag('fullscreen'),
};

// 供自动化测试用：指定远程调试端口（正常使用不会设置）
const remoteDebugPort = process.env.YJQ_REMOTE_DEBUGGING_PORT;
if (remoteDebugPort) {
  app.commandLine.appendSwitch('remote-debugging-port', remoteDebugPort);
}

// 设置（localStorage）与窗口状态固定保存在 %APPDATA%\Yunjianqin，升级或改名都不丢；
// 自动化测试可用 YJQ_USER_DATA 指向独立目录，避免污染真实存档
app.setPath(
  'userData',
  process.env.YJQ_USER_DATA ? path.resolve(process.env.YJQ_USER_DATA) : path.join(app.getPath('appData'), 'Yunjianqin'),
);

/* ------------------------------------------------------------------ */
/* 兼容模式：显卡 / 沙箱异常时自动退回软件渲染                           */
/* ------------------------------------------------------------------ */

const COMPAT_FILE = path.join(app.getPath('userData'), 'compatibility.json');

function readCompat() {
  try {
    const data = JSON.parse(fs.readFileSync(COMPAT_FILE, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function writeCompat(data) {
  try {
    fs.mkdirSync(path.dirname(COMPAT_FILE), { recursive: true });
    fs.writeFileSync(COMPAT_FILE, JSON.stringify(data, null, 2));
  } catch {
    // 写不进去就只在本次进程内生效
  }
}

if (flag('reset-compat')) {
  // --reset-compat：清除兼容模式记录，下次以默认图形设置启动
  try {
    fs.rmSync(COMPAT_FILE, { force: true });
  } catch {
    // 忽略
  }
}

const savedCompat = flag('reset-compat') ? {} : readCompat();
const useNoSandbox = flag('no-sandbox') || savedCompat.noSandbox === true;
const useDisableGpu = flag('disable-gpu') || savedCompat.disableGpu === true;

if (useNoSandbox) app.commandLine.appendSwitch('no-sandbox');
if (useDisableGpu) app.disableHardwareAcceleration();

let recoveryPending = false;

/**
 * 当渲染进程或 GPU 进程反复异常退出时，写入兼容模式（关闭沙箱 + 软件渲染）并自动重启一次。
 * 兼容模式在后续启动中持续生效，可用 --reset-compat 清除。
 */
function scheduleSafeModeRelaunch(reason) {
  if (recoveryPending) return;
  recoveryPending = true;

  const current = readCompat();
  const currentSafe = (useNoSandbox && useDisableGpu) || (current.noSandbox === true && current.disableGpu === true);
  if (currentSafe) {
    // 已经是兼容模式仍然异常，不再重启，避免死循环
    console.error(`[云间琴] 兼容模式下仍出现 ${reason} 异常，已停止自动恢复。`);
    return;
  }
  const last = typeof current.lastRecoveryAt === 'number' ? current.lastRecoveryAt : 0;
  if (Date.now() - last < 120000) {
    console.error(`[云间琴] 短时间内已自动恢复过，跳过再次重启（${reason}）。`);
    return;
  }

  writeCompat({
    ...current,
    noSandbox: true,
    disableGpu: true,
    lastRecoveryAt: Date.now(),
    lastRecoveryReason: reason,
  });
  console.error(`[云间琴] 检测到 ${reason} 异常，切换到兼容模式并重启…`);
  app.relaunch({ args: rawArgs.concat(['--no-sandbox', '--disable-gpu']) });
  app.exit(0);
}

let gpuCrashCount = 0;
app.on('child-process-gone', (_event, details) => {
  if (details.type !== 'GPU') return;
  if (details.reason === 'clean-exit') return;
  gpuCrashCount++;
  console.error(`[云间琴] GPU 进程异常退出（${details.reason}，第 ${gpuCrashCount} 次）`);
  if (gpuCrashCount >= 2) scheduleSafeModeRelaunch('gpu');
});

// 桌面应用无需等待手势即可发声，避免个别系统上 AudioContext 一直挂起
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.yunjianqin.desktop');

/* ------------------------------------------------------------------ */
/* 窗口状态记忆                                                         */
/* ------------------------------------------------------------------ */

const STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');

function readWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (
      raw &&
      ['x', 'y', 'width', 'height'].every((k) => typeof raw[k] === 'number' && Number.isFinite(raw[k])) &&
      raw.width >= 900 &&
      raw.height >= 600
    ) {
      return { x: raw.x, y: raw.y, width: raw.width, height: raw.height, fullscreen: Boolean(raw.fullscreen) };
    }
  } catch {
    // 首次启动或文件损坏：使用默认窗口大小
  }
  return null;
}

function isVisibleOnSomeDisplay(bounds) {
  return screen.getAllDisplays().some((display) => {
    const wa = display.workArea;
    // 窗口左上角至少有一部分落在某个屏幕的工作区内
    return (
      bounds.x + bounds.width > wa.x + 80 &&
      bounds.x < wa.x + wa.width - 80 &&
      bounds.y >= wa.y - 20 &&
      bounds.y < wa.y + wa.height - 80
    );
  });
}

function defaultBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const width = Math.max(960, Math.min(1440, wa.width - 96));
  const height = Math.max(640, Math.min(900, wa.height - 96));
  return {
    x: Math.round(wa.x + (wa.width - width) / 2),
    y: Math.round(wa.y + (wa.height - height) / 2),
    width,
    height,
  };
}

/* ------------------------------------------------------------------ */
/* 主窗口                                                               */
/* ------------------------------------------------------------------ */

let mainWindow = null;
let saveTimer = null;

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const fullscreen = win.isFullScreen();
    const bounds = fullscreen ? win.getNormalBounds() : win.getBounds();
    const data = { ...bounds, fullscreen };
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(data));
  } catch {
    // 写入失败不影响使用
  }
}

function scheduleSaveWindowState(win) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveWindowState(win), 260);
}

function createWindow() {
  const saved = readWindowState();
  const bounds = saved && isVisibleOnSomeDisplay(saved) ? saved : { ...defaultBounds(), fullscreen: false };

  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: APP_TITLE,
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#8fcfe6',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    if (bounds.fullscreen || launchOptions.fullscreen) win.setFullScreen(true);
    win.show();
    win.focus();
  });

  win.on('resize', () => scheduleSaveWindowState(win));
  win.on('move', () => scheduleSaveWindowState(win));
  win.on('enter-full-screen', () => scheduleSaveWindowState(win));
  win.on('leave-full-screen', () => scheduleSaveWindowState(win));
  win.on('close', () => saveWindowState(win));
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  const wc = win.webContents;

  // 渲染进程崩溃（常见于受限的显卡/沙箱环境）：自动切到兼容模式并重启
  wc.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    console.error(`[云间琴] 渲染进程异常退出（${details.reason}）`);
    scheduleSafeModeRelaunch('renderer');
  });

  // 只允许停留在应用自身的页面内；外部链接交给系统浏览器
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  // 禁用双指/滚轮缩放，避免误触把界面放大或缩小；F11 全屏、F12 开发者工具
  wc.setVisualZoomLevelLimits(1, 1).catch(() => undefined);
  wc.on('zoom-changed', () => {
    wc.setZoomFactor(1);
  });
  wc.on('did-finish-load', () => {
    wc.setZoomFactor(1);
  });
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (input.key === 'F12') {
      if (wc.isDevToolsOpened()) wc.closeDevTools();
      else wc.openDevTools({ mode: 'detach' });
      event.preventDefault();
    }
  });

  const query = {};
  if (launchOptions.time) query.time = launchOptions.time;
  if (launchOptions.debug) query.debug = '1';
  void win.loadFile(INDEX_FILE, Object.keys(query).length ? { query } : undefined);

  mainWindow = win;
  return win;
}

/* ------------------------------------------------------------------ */
/* 应用生命周期                                                         */
/* ------------------------------------------------------------------ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      if (app.isReady()) createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
