import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 桌面版实机验证：启动打包后的 云间琴.exe，通过远程调试端口连接其窗口，
 * 检查渲染、字体、内联采样、键盘/鼠标演奏、设置切换与重启后的持久化。
 * 用法：node scripts/verify-exe.mjs [exe 路径]
 */

const EXE = path.resolve(
  process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', '云间琴.exe'),
);
const PORT = Number(process.env.YJQ_TEST_PORT || 9347);
const OUT = path.resolve('qa-shots');
// 使用独立的临时用户数据目录，避免污染真实的 %APPDATA%\Yunjianqin
const PROFILE = path.join(os.tmpdir(), `yjq-exe-profile-${Date.now()}`);
fs.mkdirSync(PROFILE, { recursive: true });

let passed = 0;
const failures = [];
function check(cond, message, detail) {
  if (cond) {
    passed++;
    console.log(`  ok  ${message}`);
  } else {
    failures.push(`${message}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
    console.log(`FAIL  ${message}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
  }
}
const eq = (a, b, m) => check(JSON.stringify(a) === JSON.stringify(b), m, { actual: a, expected: b });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 构造干净的启动环境：去掉 ELECTRON_RUN_AS_NODE，否则 Electron 会退化成普通 Node 进程 */
function childEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

async function launch(extraArgs = []) {
  const child = spawn(EXE, extraArgs, {
    env: childEnv({
      YJQ_REMOTE_DEBUGGING_PORT: String(PORT),
      YJQ_DEBUG: '1',
      YJQ_USER_DATA: PROFILE,
    }),
    stdio: 'ignore',
    windowsHide: false,
  });
  let exited = false;
  child.on('exit', () => {
    exited = true;
  });

  // 首次启动若触发「兼容模式自动重启」，原进程会退出、由新进程接管调试端口，因此这里持续重试
  const deadline = Date.now() + 60000;
  let version = null;
  let browser = null;
  let page = null;
  while (Date.now() < deadline && !page) {
    if (!version) {
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
        if (res.ok) version = await res.json();
      } catch {
        // 还没起来
      }
    }
    if (version && !browser) {
      try {
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
      } catch {
        version = null;
      }
    }
    if (browser) {
      for (const ctx of browser.contexts()) {
        for (const p of ctx.pages()) {
          if (p.url().includes('index.html')) {
            try {
              await p.evaluate(() => 1);
              page = p;
            } catch {
              page = null;
            }
          }
        }
      }
      if (!page) {
        try {
          await browser.close();
        } catch {
          // 忽略
        }
        browser = null;
        version = null;
      }
    }
    if (exited && !version) {
      // 原进程退出后稍等片刻，给重启后的新进程留出启动时间
      await wait(400);
    } else if (!page) {
      await wait(300);
    }
  }
  if (!page) throw new Error('没有找到应用窗口页面');
  return { child, browser, page, version };
}

async function shutdown({ child, browser, page }) {
  try {
    await page.evaluate(() => window.close());
  } catch {
    // 忽略
  }
  const deadline = Date.now() + 4500;
  while (Date.now() < deadline && child.exitCode === null) await wait(150);
  try {
    await browser.close();
  } catch {
    // 连接已随进程结束
  }
  // 兼容模式重启后进程号已变化，按镜像名收尾（仅测试机使用）
  await wait(300);
  const check = spawnSync('tasklist', ['/fi', 'IMAGENAME eq 云间琴.exe'], { encoding: 'utf8', windowsHide: true });
  if ((check.stdout || '').includes('云间琴.exe')) {
    spawnSync('taskkill', ['/im', '云间琴.exe', '/f'], { stdio: 'ignore', windowsHide: true });
    await wait(500);
  }
}

let session = null;
try {
  console.log(`\n== 桌面包实机验证：${EXE}`);
  check(fs.existsSync(EXE), '可执行文件存在');
  session = await launch(['--time=10:00']);
  let { page } = session;
  const compat = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(PROFILE, 'compatibility.json'), 'utf8'));
    } catch {
      return null;
    }
  })();
  console.log(
    compat
      ? `  ℹ  本机首次启动触发渲染/显卡异常，已自动切换兼容模式（noSandbox=${compat.noSandbox}, disableGpu=${compat.disableGpu}, 原因=${compat.lastRecoveryReason}）`
      : '  ℹ  本机以默认图形设置直接启动成功（未启用兼容模式）',
  );
  check(session.version.Browser.includes('Electron') || Boolean(session.version['User-Agent']?.includes('Electron')), '远程调试已连接 Electron 窗口', session.version.Browser);

  await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 20000 });
  await wait(800);

  const ua = await page.evaluate(() => navigator.userAgent);
  check(ua.includes('Electron'), '渲染进程运行在 Electron 中', ua);
  check(page.url().startsWith('file://'), '从本地打包资源加载页面（离线）', page.url().slice(0, 80));

  let s = await page.evaluate(() => window.__YJQ__.getState());
  eq([s.instrument, s.keyId, s.sustain, s.octaveUp, s.layout, s.scene, s.clock], ['piano', 'C', true, false, '22', 'morning', '10:00'], '启动后为默认状态：22 键 / C 大调 / 钢琴 / 延音开 / 上午 10:00');

  eq(await page.locator('.key').count(), 22, '窗口内渲染 22 个琴键');
  let k = await page.evaluate(() => window.__YJQ__.getKeys());
  eq([k[0].midi, k[21].midi], [48, 84], '22 键音域为 C3–C6（MIDI 48–84）');

  const fonts = await page.evaluate(() => ({
    note: getComputedStyle(document.querySelector('.key .key-note')).fontFamily,
    clock: getComputedStyle(document.querySelector('#hero-clock')).fontFamily,
    cjk: document.fonts.check('400 16px "Yunjian Sans"'),
    keysFont: [...document.fonts].map((f) => `${f.family}:${f.status}`),
  }));
  check(fonts.note.startsWith('"Segoe UI"'), '桌面版琴键音名使用 Segoe UI', fonts.note);
  check(fonts.cjk, '内联中文字体在桌面版中生效');

  // 采样从 asar 内联数据加载
  await page.waitForFunction(
    () => Object.values(window.__YJQ__.getAudio().loadStates).every((st) => st === 'ready'),
    null,
    { timeout: 40000 },
  );
  let a = await page.evaluate(() => window.__YJQ__.getAudio());
  eq(a.contextState, 'running', 'AudioContext 已就绪（无需等待手势）');
  eq(Object.values(a.loadStates), ['ready', 'ready'], '钢琴与竖琴采样全部加载完成');

  // 键盘演奏
  await page.keyboard.down('Digit1');
  await wait(300);
  a = await page.evaluate(() => window.__YJQ__.getAudio());
  check(a.voices >= 1, '按 1 键（最低音 C3）可发声', a.voices);
  eq(await page.evaluate(() => [...document.querySelectorAll('.key.is-active')].map((el) => Number(el.dataset.index))), [0], '按 1 键时最低键高亮');
  await page.keyboard.up('Digit1');
  await wait(120);

  // 鼠标点击琴键
  const box = await page.locator('.key[data-index="7"]').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await wait(300);
  check((await page.evaluate(() => window.__YJQ__.getAudio().voices)) >= 2, '鼠标点击琴键可发声');
  await page.screenshot({ path: path.join(OUT, 'exe-window.png') });

  // 详情面板：切换音色 / 调性 / 布局 / 延音
  await page.click('#quick-trigger');
  await wait(700);
  check(await page.evaluate(() => window.__YJQ__.getState().panelOpen), '可打开快捷栏详情面板');
  await page.click('.instrument-card[data-instrument="harp"]');
  await wait(500);
  await page.click('.key-pill[data-key="A"]');
  await wait(400);
  k = await page.evaluate(() => window.__YJQ__.getKeys());
  eq(k.slice(0, 7).map((x) => x.label).join(' '), 'A B C♯ D E F♯ G♯', '切换 A 大调后音名正确');
  eq([k[0].midi, k[21].midi], [57, 93], 'A 大调 22 键音域为 A3–A6');
  await page.click('#toggle-sustain');
  await wait(250);
  await page.click('.panel-layout-seg [data-layout="15"]');
  await wait(600);
  s = await page.evaluate(() => window.__YJQ__.getState());
  eq([s.instrument, s.keyId, s.sustain, s.layout], ['harp', 'A', false, '15'], '面板内切换：竖琴 / A 大调 / 延音关 / 15 键');
  k = await page.evaluate(() => window.__YJQ__.getKeys());
  eq([k.length, k[0].midi, k[14].midi], [15, 69, 93], '15 键从 A4（MIDI 69）到 A6（MIDI 93）');
  await page.keyboard.press('Escape');
  await wait(500);
  await page.keyboard.down('KeyG');
  await wait(380);
  a = await page.evaluate(() => window.__YJQ__.getAudio());
  check(a.voices >= 1 && a.instrument === 'harp', '切换后按 G 键（15 键最高音）竖琴可发声', a);
  await page.keyboard.up('KeyG');
  await wait(150);
  await page.screenshot({ path: path.join(OUT, 'exe-window-15-a.png') });

  await shutdown(session);
  session = null;
  await wait(600);

  // 重启后持久化
  session = await launch(['--time=10:00']);
  page = session.page;
  await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 20000 });
  await wait(900);
  s = await page.evaluate(() => window.__YJQ__.getState());
  eq([s.instrument, s.keyId, s.sustain, s.layout], ['harp', 'A', false, '15'], '关闭重开后设置保持：竖琴 / A 大调 / 延音关 / 15 键');
  eq(await page.locator('.key').count(), 15, '重开后保持 15 键布局');

  // 单实例：再次启动不会出现第二个窗口
  const second = spawnSync(EXE, ['--time=22:00'], {
    env: childEnv({ YJQ_USER_DATA: PROFILE }),
    stdio: 'ignore',
    windowsHide: true,
    timeout: 8000,
  });
  check(second.status === 0, '再次启动时新进程立即退出（单实例锁生效）', second.status);
  await wait(500);
  const pages = session.browser.contexts().flatMap((c) => c.pages());
  eq(pages.length, 1, '仍然只有一个应用窗口');

  await shutdown(session);
  session = null;
} catch (err) {
  failures.push(`测试执行异常：${err.stack || err}`);
  console.error(err);
  if (session) await shutdown(session);
} 

try {
  fs.rmSync(PROFILE, { recursive: true, force: true });
} catch {
  // 清不掉也不影响结果
}

console.log(`\n===== 桌面版实机验证：${passed} 通过，${failures.length} 失败 =====`);
if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
