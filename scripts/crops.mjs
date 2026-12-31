import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=Translate', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.goto(`${BASE}?time=10:00&debug=1`, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.goto(`${BASE}?time=10:00&debug=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__YJYQ__ ?? window.__YJQ__), null, { timeout: 15000 });
await page.waitForTimeout(1600);

const report = await page.evaluate(() => {
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight };
  };
  return {
    keyNote: pick('.key .key-note'),
    keyHint: pick('.key .key-hint'),
    clock: pick('#hero-clock'),
    scaleNotes: pick('#scale-notes'),
  };
});
console.log(JSON.stringify(report, null, 2));

const hero = await page.locator('.hero').boundingBox();
await page.screenshot({
  path: path.join(OUT, 'crop-hero.png'),
  clip: { x: hero.x - 120, y: hero.y - 10, width: hero.width + 240, height: hero.height + 20 },
});

const keys = await page.evaluate(() => {
  const list = [...document.querySelectorAll('.key')];
  const a = list[0].getBoundingClientRect();
  const b = list[7].getBoundingClientRect();
  return { x: a.left - 10, y: a.top - 8, width: b.right - a.left + 20, height: Math.min(280, b.bottom + 120 - a.top + 16) };
});
await page.screenshot({ path: path.join(OUT, 'crop-keys.png'), clip: keys });

// A 大调 + 打开详情面板
await page.click('#quick-trigger');
await page.waitForTimeout(700);
await page.click('.key-pill[data-key="A"]');
await page.waitForTimeout(500);
const scale = await page.locator('.scale-row, #scale-notes').first().boundingBox();
const kb = await page.locator('.keyboard-zone').boundingBox();
await page.screenshot({ path: path.join(OUT, 'crop-keys-a.png'), clip: { x: kb.x, y: kb.y, width: kb.width, height: Math.min(kb.height, 530) } });
const panel = await page.locator('#quick-panel').boundingBox();
await page.screenshot({
  path: path.join(OUT, 'crop-panel.png'),
  clip: { x: panel.x, y: panel.y, width: panel.width, height: panel.height },
});

// 换绑弹窗
await page.click('#open-rebind');
await page.waitForTimeout(700);
const modal = await page.locator('#rebind-modal').boundingBox();
await page.screenshot({
  path: path.join(OUT, 'crop-rebind.png'),
  clip: { x: modal.x, y: modal.y, width: modal.width, height: Math.min(modal.height, 420) },
});

await browser.close();
