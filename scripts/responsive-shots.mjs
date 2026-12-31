import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

const viewports = [
  { name: 'desktop-1920x1080', width: 1920, height: 1080, time: '10:00' },
  { name: 'laptop-1366x768', width: 1366, height: 768, time: '10:00' },
  { name: 'laptop-1280x720', width: 1280, height: 720, time: '18:30' },
  { name: 'short-1280x600', width: 1280, height: 600, time: '10:00' },
  { name: 'tablet-1024x768', width: 1024, height: 768, time: '14:30' },
  { name: 'tablet-820x1180', width: 820, height: 1180, time: '10:00' },
  { name: 'ipad-768x1024', width: 768, height: 1024, time: '10:00' },
  { name: 'phone-landscape-844x390', width: 844, height: 390, time: '10:00' },
  { name: 'phone-landscape-667x375', width: 667, height: 375, time: '18:30' },
  { name: 'phone-390x844', width: 390, height: 844, time: '06:30' },
  { name: 'phone-360x640', width: 360, height: 640, time: '22:00' },
];

let failures = 0;
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=Translate', '--hide-scrollbars'],
});

for (const vp of viewports) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    hasTouch: vp.width < 720,
    isMobile: vp.width < 720,
  });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));

  await page.goto(`${BASE}?time=${encodeURIComponent(vp.time)}&debug=1`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}?time=${encodeURIComponent(vp.time)}&debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
  await page.waitForTimeout(1800);

  const metrics = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const keys = [...document.querySelectorAll('.key')].map((el) => el.getBoundingClientRect());
    const kb = {
      l: Math.round(Math.min(...keys.map((k) => k.left))),
      t: Math.round(Math.min(...keys.map((k) => k.top))),
      r: Math.round(Math.max(...keys.map((k) => k.right))),
      b: Math.round(Math.max(...keys.map((k) => k.bottom))),
    };
    return {
      vw,
      vh,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      brand: r('.brand'),
      actions: r('.top-actions'),
      hero: r('.hero'),
      kb,
      key0: r('.key'),
      hint: r('.hint-pill'),
      keySizeVar: getComputedStyle(document.querySelector('#app')).getPropertyValue('--key-size').trim(),
    };
  });

  const problems = [];
  if (metrics.scrollW > metrics.vw + 1) problems.push(`横向溢出 scrollW=${metrics.scrollW}`);
  if (metrics.scrollH > metrics.vh + 1) problems.push(`纵向溢出 scrollH=${metrics.scrollH}`);
  if (metrics.brand && metrics.actions && metrics.brand.r > metrics.actions.l) problems.push(`顶栏品牌与按钮重叠 ${metrics.brand.r} > ${metrics.actions.l}`);
  if (metrics.hero && metrics.hero.b > metrics.kb.t + 1) problems.push(`标题与键盘重叠 hero.b=${metrics.hero.b} kb.t=${metrics.kb.t}`);
  if (metrics.kb.b > metrics.hint.t + 1) problems.push(`键盘与底部提示重叠 kb.b=${metrics.kb.b} hint.t=${metrics.hint.t}`);
  if (metrics.kb.l < -1 || metrics.kb.r > metrics.vw + 1) problems.push(`键盘超出左右视口 ${metrics.kb.l}..${metrics.kb.r}`);
  if (metrics.kb.b > metrics.vh + 1) problems.push(`键盘超出底部 ${metrics.kb.b} > ${metrics.vh}`);
  if (metrics.key0.w < 38) problems.push(`琴键过小 ${metrics.key0.w}px`);

  console.log(`\n== ${vp.name} (${vp.width}x${vp.height}) time=${vp.time}`);
  console.log('   metrics', JSON.stringify(metrics));
  console.log('   problems', problems.length ? problems.join(' | ') : 'none');
  if (logs.length) console.log('   logs\n   ' + logs.join('\n   '));
  failures += problems.length;

  await page.screenshot({ path: path.join(OUT, `resp-${vp.name}.png`) });

  // 详情面板
  await page.click('#quick-trigger');
  await page.waitForTimeout(750);
  const panelInfo = await page.evaluate(() => {
    const p = document.querySelector('#quick-panel').getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return { l: Math.round(p.left), t: Math.round(p.top), r: Math.round(p.right), b: Math.round(p.bottom), vw, vh };
  });
  const panelProblems = [];
  if (panelInfo.l < -1 || panelInfo.r > panelInfo.vw + 1) panelProblems.push(`面板超出左右 ${JSON.stringify(panelInfo)}`);
  if (panelInfo.t < -1 || panelInfo.b > panelInfo.vh + 1) panelProblems.push(`面板超出上下 ${JSON.stringify(panelInfo)}`);
  console.log('   panel', JSON.stringify(panelInfo), panelProblems.length ? 'PROBLEM: ' + panelProblems.join(' | ') : 'ok');
  failures += panelProblems.length;
  await page.screenshot({ path: path.join(OUT, `resp-${vp.name}-panel.png`) });

  // 换绑弹窗
  await page.click('#open-rebind');
  await page.waitForTimeout(700);
  const modalInfo = await page.evaluate(() => {
    const m = document.querySelector('#rebind-modal').getBoundingClientRect();
    const body = document.querySelector('#rebind-body');
    return {
      l: Math.round(m.left), t: Math.round(m.top), r: Math.round(m.right), b: Math.round(m.bottom),
      vw: window.innerWidth, vh: window.innerHeight,
      bodyScrollable: body ? body.scrollHeight > body.clientHeight + 1 : false,
      cols: getComputedStyle(document.querySelector('.bind-grid')).gridTemplateColumns.split(' ').length,
    };
  });
  const modalProblems = [];
  if (modalInfo.l < -1 || modalInfo.r > modalInfo.vw + 1) modalProblems.push(`弹窗超出左右 ${JSON.stringify(modalInfo)}`);
  if (modalInfo.t < -1 || modalInfo.b > modalInfo.vh + 1) modalProblems.push(`弹窗超出上下 ${JSON.stringify(modalInfo)}`);
  console.log('   modal', JSON.stringify(modalInfo), modalProblems.length ? 'PROBLEM: ' + modalProblems.join(' | ') : 'ok');
  failures += modalProblems.length;
  await page.screenshot({ path: path.join(OUT, `resp-${vp.name}-rebind.png`) });

  await context.close();
}

await browser.close();
console.log(`\n===== 响应式检查结束：问题 ${failures} 个 =====`);
process.exit(failures ? 1 : 0);
