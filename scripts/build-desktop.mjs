import { packager } from '@electron/packager';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESKTOP = path.join(ROOT, 'desktop');
const DIST_HTML = path.join(ROOT, 'dist', 'index.html');
const RELEASE_DIR = path.join(ROOT, 'release');
const APP_NAME = '云间琴';
const ELECTRON_VERSION = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules', 'electron', 'package.json'), 'utf8'),
).version;

/** 清理构建产物目录（某些沙箱环境会拦截 Node 的删除操作，此时退回系统命令） */
function removeDir(dir) {
  if (!fs.existsSync(dir)) return;
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // 忽略，下面再检查
  }
  if (!fs.existsSync(dir) || process.platform !== 'win32') return;
  spawnSync('cmd', ['/c', 'rmdir', '/s', '/q', dir], { stdio: 'ignore', windowsHide: true });
  if (fs.existsSync(dir)) throw new Error(`无法清理旧目录：${dir}`);
}

if (!fs.existsSync(DIST_HTML)) {
  console.error('找不到 dist/index.html，请先执行 npm run build');
  process.exit(1);
}

// 1. 把最新的单文件页面放进桌面壳，并同步一份离线网页版到工程根目录
fs.copyFileSync(DIST_HTML, path.join(DESKTOP, 'index.html'));
console.log(`已同步页面到 desktop/index.html（${(fs.statSync(DIST_HTML).size / 1024 / 1024).toFixed(2)} MB）`);
const OFFLINE_HTML = path.join(ROOT, '云间琴.html');
fs.copyFileSync(DIST_HTML, OFFLINE_HTML);
console.log(`已同步离线单文件网页版到 ${OFFLINE_HTML}`);

for (const required of ['main.cjs', 'icon.ico', 'package.json']) {
  if (!fs.existsSync(path.join(DESKTOP, required))) {
    console.error(`desktop/${required} 缺失，无法打包`);
    process.exit(1);
  }
}

/** 在 @electron/get 的本地缓存里寻找已下载的 Electron 运行时压缩包，避免打包时再次联网校验 */
function findElectronZipDir() {
  const zipName = `electron-v${ELECTRON_VERSION}-win32-x64.zip`;
  if (process.env.ELECTRON_ZIP_DIR) {
    const dir = path.resolve(process.env.ELECTRON_ZIP_DIR);
    if (fs.existsSync(path.join(dir, zipName))) return dir;
  }
  const cacheRoots = [
    process.env.ELECTRON_CACHE,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'electron', 'Cache') : null,
    path.join(process.env.HOME || process.env.USERPROFILE || '', '.cache', 'electron'),
  ].filter(Boolean);
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(root, entry.name);
      if (fs.existsSync(path.join(dir, zipName))) return dir;
    }
  }
  return null;
}

const zipDir = findElectronZipDir();
if (zipDir) {
  console.log(`使用本地 Electron ${ELECTRON_VERSION} 运行时缓存：${zipDir}`);
} else {
  console.warn(`未在本地缓存找到 electron-v${ELECTRON_VERSION}-win32-x64.zip，将尝试在线下载（需要网络代理）`);
}

// 2. 用 @electron/packager 生成 Windows 可执行程序（复用本机 Electron 运行时）
const t0 = Date.now();
removeDir(path.join(RELEASE_DIR, `${APP_NAME}-win32-x64`));
const appPaths = await packager({
  dir: DESKTOP,
  name: APP_NAME,
  platform: 'win32',
  arch: 'x64',
  out: RELEASE_DIR,
  overwrite: true,
  icon: path.join(DESKTOP, 'icon.ico'),
  electronVersion: ELECTRON_VERSION,
  ...(zipDir ? { electronZipDir: zipDir } : {}),
  asar: true,
  prune: true,
  appVersion: '1.0.0',
  appCopyright: '云间琴 · Yunjianqin',
  win32metadata: {
    CompanyName: 'Yunjianqin',
    FileDescription: '云间琴 · 治愈系自由演奏乐器',
    ProductName: '云间琴',
    InternalName: 'Yunjianqin',
    OriginalFilename: `${APP_NAME}.exe`,
    ShortcutName: APP_NAME,
  },
  ignore: (p) => p === '/build' || p.startsWith('/build/') || p === '/icon.png' || p === '/.gitignore',
});

const appDir = appPaths[0];
const exePath = path.join(appDir, `${APP_NAME}.exe`);
if (!fs.existsSync(exePath)) {
  console.error('打包完成但找不到可执行文件：', exePath);
  process.exit(1);
}

// 3. 复制到工程目录下的 bin\（发布目录，直接双击 bin\云间琴.exe 即可）
const installDir = path.join(ROOT, 'bin');
try {
  console.log('正在复制到 ' + installDir + ' …');
  removeDir(installDir);
  if (process.platform === 'win32') {
    // 用 robocopy 复制 300MB+ 的运行时目录，比 fs.cpSync 更快更稳（退出码 0–7 均为成功）
    const res = spawnSync(
      'robocopy',
      [appDir, installDir, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/nc', '/ns', '/njh'],
      { stdio: 'ignore', windowsHide: true },
    );
    if (res.status === null || res.status > 7) throw new Error(`robocopy 失败（退出码 ${res.status}）`);
  } else {
    fs.cpSync(appDir, installDir, { recursive: true });
  }
  if (!fs.existsSync(path.join(installDir, `${APP_NAME}.exe`))) {
    throw new Error('复制后未找到可执行文件');
  }
} catch (err) {
  console.error('复制失败：', err);
  process.exit(1);
}
const installedExe = path.join(installDir, `${APP_NAME}.exe`);

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

console.log(`\n打包完成（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
console.log(`  可执行文件：${installedExe}`);
console.log(`  目录大小：${(dirSize(installDir) / 1024 / 1024).toFixed(1)} MB`);
console.log(`  构建目录：${appDir}`);
