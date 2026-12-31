import { chromium } from 'playwright-core';
import pngToIco from 'png-to-ico';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('desktop');
const TMP = path.join(OUT, 'build');
fs.mkdirSync(TMP, { recursive: true });

const SIZES = [256, 128, 64, 48, 32, 24, 16];

/** 与界面同源的星光标志（32×32 坐标系） */
const STAR =
  '<path d="M16 4.2c1.15 5.6 3.9 8.35 9.4 9.4-5.5 1.05-8.25 3.8-9.4 9.4-1.15-5.6-3.9-8.35-9.4-9.4 5.5-1.05 8.25-3.8 9.4-9.4Z" fill="currentColor"/>';
const SWOOSH =
  '<path d="M24.6 21.2c-3.7 3.05-8.2 4.45-13.5 4.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>' +
  '<circle cx="9.2" cy="24.2" r="1.5" fill="currentColor"/>';

function iconHtml(size) {
  const small = size <= 32;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;background:transparent;width:${size}px;height:${size}px;overflow:hidden}
    svg{display:block;width:${size}px;height:${size}px}
  </style></head><body>
  <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0.1" y1="0" x2="0.75" y2="1">
        <stop offset="0" stop-color="#8fd5ec"/>
        <stop offset="0.5" stop-color="#57aecb"/>
        <stop offset="1" stop-color="#2b8aa2"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.26" cy="0.16" r="0.72">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.6"/>
        <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.08"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="tile" x1="0.1" y1="0" x2="0.6" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="1" stop-color="#e6f7fb" stop-opacity="0.8"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="${small ? 104 : 116}" fill="url(#bg)"/>
    <rect width="512" height="512" rx="${small ? 104 : 116}" fill="url(#glow)"/>
    ${
      small
        ? `<g transform="translate(${(512 - 32 * 13.2) / 2} ${(512 - 32 * 13.2) / 2}) scale(13.2)" color="#ffffff">${STAR}</g>`
        : `<path d="M0 398 C 112 338 208 432 306 406 C 392 384 452 352 512 376 L512 512 L0 512 Z" fill="#ffffff" opacity="0.17"/>
    <rect x="112" y="112" width="288" height="288" rx="78" fill="url(#tile)" stroke="#ffffff" stroke-opacity="0.9" stroke-width="6"/>
    <g transform="translate(${(512 - 32 * 6.4) / 2} ${(512 - 32 * 6.4) / 2 + 4}) scale(6.4)" color="#0d6679">${STAR}${SWOOSH}</g>`
    }
  </svg></body></html>`;
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--default-background-color=00000000'],
});

const files = [];
for (const size of SIZES) {
  const context = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.setContent(iconHtml(size), { waitUntil: 'load' });
  const file = path.join(TMP, `icon-${size}.png`);
  await page.screenshot({ path: file, omitBackground: true });
  await context.close();
  files.push(file);
}
await browser.close();

const ico = await pngToIco(files);
fs.writeFileSync(path.join(OUT, 'icon.ico'), ico);
fs.copyFileSync(path.join(TMP, 'icon-256.png'), path.join(OUT, 'icon.png'));
const preview = Buffer.from(iconHtml(512).replace('width:512px;height:512px', 'width:512px;height:512px'), 'utf8');
fs.writeFileSync(path.join(TMP, 'icon-preview.html'), preview);
console.log('icon.ico', (ico.length / 1024).toFixed(1) + 'KB', 'sizes:', SIZES.join(','));
