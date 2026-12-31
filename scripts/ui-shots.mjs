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
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));

await page.goto(`${BASE}?time=10:00&debug=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__YJQ__));
await page.waitForTimeout(900);

// 1. open details panel
await page.click('#quick-trigger');
await page.waitForTimeout(750);
await page.screenshot({ path: path.join(OUT, 'panel-morning.png') });

// 2. open rebind modal
await page.click('#open-rebind');
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, 'rebind-grid.png') });

// 3. click a cell (listen state)
await page.click('[data-bind-index="8"]');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, 'rebind-listening.png') });

// 4. cancel and close modal, close panel; switch layout to 15
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await page.click('#rebind-close');
await page.waitForTimeout(300);
await page.click('#panel-close');
await page.waitForTimeout(500);
await page.click('.layout-seg [data-layout="15"]');
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(OUT, 'layout-15-morning.png') });

console.log('state', JSON.stringify(await page.evaluate(() => window.__YJQ__.getState())));
if (logs.length) console.log('logs:\n' + logs.join('\n'));
await browser.close();
