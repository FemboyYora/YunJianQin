import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

const time = process.argv[2] || '10:00';
const width = Number(process.argv[3] || 1440);
const height = Number(process.argv[4] || 900);
const name = process.argv[5] || `preview-${time.replace(':', '')}-${width}`;

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=Translate', '--hide-scrollbars'],
});
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));

await page.goto(`${BASE}?time=${encodeURIComponent(time)}&debug=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
await page.waitForTimeout(1600);
await page.screenshot({ path: path.join(OUT, `${name}.png`) });
console.log('saved', path.join(OUT, `${name}.png`));
console.log('state', JSON.stringify(await page.evaluate(() => window.__YJQ__.getState())));
console.log('audio', JSON.stringify(await page.evaluate(() => window.__YJQ__.getAudio())));
if (logs.length) console.log('logs:\n' + logs.join('\n'));
await browser.close();
