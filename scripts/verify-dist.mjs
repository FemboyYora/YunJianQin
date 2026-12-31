import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const target = path.resolve(process.argv[2] || 'dist/index.html');
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

if (!fs.existsSync(target)) {
  console.error('找不到构建产物：', target);
  process.exit(1);
}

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

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=Translate', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const logs = [];
const failedRequests = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => failedRequests.push(`${req.url().slice(0, 120)} :: ${req.failure()?.errorText}`));

const url = `${pathToFileURL(target).href}?debug=1&time=10:00`;
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 30000 });
await page.waitForTimeout(600);

console.log(`\n== 离线单文件：${target}（${(fs.statSync(target).size / 1024 / 1024).toFixed(2)} MB）`);
check(page.url().startsWith('file://'), '通过 file:// 本地打开，无需服务器', page.url());
const reqs = await page.evaluate(() => performance.getEntriesByType('resource').length);
eq(reqs, 0, '页面不发起任何额外网络/本地资源请求（全部内联）');
eq(await page.locator('.key').count(), 22, '离线打开后渲染 22 个琴键');
check(await page.evaluate(() => document.fonts.check('400 16px "Yunjian Sans"')), '内联中文字体已生效');
check(
  await page.evaluate(() => getComputedStyle(document.querySelector('.key .key-note')).fontFamily.startsWith('"Segoe UI"')),
  '琴键音名使用系统 Segoe UI 字体',
);

await page.waitForFunction(
  () => Object.values(window.__YJQ__.getAudio().loadStates).every((s) => s === 'ready'),
  null,
  { timeout: 30000 },
);
const a = await page.evaluate(() => window.__YJQ__.getAudio());
eq(Object.values(a.loadStates), ['ready', 'ready'], '钢琴与竖琴采样均已从内联数据解码完成');

// 逐一切换乐器并演奏
for (const [id, name] of [['piano', '钢琴'], ['harp', '竖琴']]) {
  await page.click('#quick-trigger');
  await page.waitForTimeout(550);
  await page.click(`.instrument-card[data-instrument="${id}"]`);
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  await page.keyboard.down('Digit1');
  await page.waitForTimeout(320);
  const info = await page.evaluate(() => window.__YJQ__.getAudio());
  await page.keyboard.up('Digit1');
  check(info.voices >= 1 && info.contextState === 'running', `离线状态下「${name}」可正常发声`, info);
  await page.waitForTimeout(120);
}

// 切换调性 / 15 键 / 换绑弹窗
await page.click('#quick-trigger');
await page.waitForTimeout(550);
await page.click('.key-pill[data-key="A"]');
await page.waitForTimeout(300);
eq(await page.locator('.key .key-note').allTextContents().then((x) => x.slice(0, 7).join(' ')), 'A B C♯ D E F♯ G♯', '离线状态下可切换 A 大调并正确显示音名');
await page.click('.panel-layout-seg [data-layout="15"]');
await page.waitForTimeout(500);
eq(await page.locator('.key').count(), 15, '离线状态下可切换 15 键');
await page.click('#open-rebind');
await page.waitForTimeout(450);
check(await page.evaluate(() => window.__YJQ__.getState().modalOpen), '离线状态下可打开按键换绑弹窗');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'dist-offline.png') });

eq(failedRequests, [], '无失败请求');
eq(logs, [], '离线运行无控制台错误或警告');
await browser.close();
console.log(`\n===== 离线产物校验：${passed} 通过，${failures.length} 失败 =====`);
if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
