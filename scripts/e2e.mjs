import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = path.resolve('qa-shots');
fs.mkdirSync(OUT, { recursive: true });

let passed = 0;
const failures = [];
function check(condition, message, detail) {
  if (condition) {
    passed++;
    console.log(`  ok  ${message}`);
  } else {
    failures.push(`${message}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
    console.log(`FAIL  ${message}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
  }
}
function eq(actual, expected, message) {
  check(JSON.stringify(actual) === JSON.stringify(expected), message, { actual, expected });
}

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

const state = () => page.evaluate(() => window.__YJQ__.getState());
const audio = () => page.evaluate(() => window.__YJQ__.getAudio());
const keys = () => page.evaluate(() => window.__YJQ__.getKeys());
const wait = (ms) => page.waitForTimeout(ms);
const waitAudioReady = async () => {
  await page.waitForFunction(
    () => Object.values(window.__YJQ__.getAudio().loadStates).every((s) => s === 'ready'),
    null,
    { timeout: 20000 },
  );
};

async function gotoApp(search) {
  await page.goto(`${BASE}${search}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}${search}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
  await waitAudioReady();
  await wait(700);
}

async function activeKeyIndexes() {
  return page.evaluate(() =>
    [...document.querySelectorAll('.key.is-active')].map((el) => Number(el.dataset.index)),
  );
}

try {
  /* ---------------------------------------------------------------- */
  console.log('\n[1] 首屏默认状态与 22 键布局');
  await gotoApp('?time=10:00&debug=1');
  let s = await state();
  let a = await audio();
  check(a.contextState === 'running', 'AudioContext 已就绪', a.contextState);
  eq(s.instrument, 'piano', '默认音色为钢琴');
  eq(s.keyId, 'C', '默认调性为 C 大调');
  eq(s.sustain, true, '默认开启延音踏板');
  eq(s.octaveUp, false, '默认不升八度');
  eq(s.layout, '22', '默认键盘为 22 键');
  eq(s.scene, 'morning', '10:00 对应上午场景');
  eq(await page.locator('.key').count(), 22, '页面渲染 22 个琴键');
  let k = await keys();
  eq(k.map((x) => x.label).join(' '), 'C D E F G A B C D E F G A B C D E F G A B C', '22 键音名按 C 大调自然音阶排列');
  eq(k[0].keyCode, 'Digit1', '最低音默认键位 Digit1');
  eq(k[6].keyCode, 'KeyW', 'B1 默认键位 W');
  eq(k[7].keyCode, 'KeyE', 'C2 默认键位 E');
  eq(k[13].keyCode, 'KeyF', 'B2 默认键位 F');
  eq(k[14].keyCode, 'KeyG', '第三组 Do（第 15 键）默认键位 G');
  eq(k[21].keyCode, 'Space', '最高音（第四组 Do）默认键位 Space');
  eq(k[0].midi, 48, '22 键最低音为 C3（MIDI 48）');
  eq(k[21].midi, 84, '22 键最高音为 C6（MIDI 84）');
  const hintTexts = await page.locator('.key .key-hint').allTextContents();
  eq(hintTexts, ['1', '2', '3', '4', '5', 'Q', 'W', 'E', 'R', 'T', 'A', 'S', 'D', 'F', 'G', 'Z', 'X', 'C', 'V', 'B', 'N', '空格'], '键帽提示与默认键位一致');
  eq(await page.locator('#hero-period').textContent(), '上午', '时段标签为上午');
  eq(await page.locator('#hero-clock').textContent(), '10:00', '时钟显示 10:00');
  eq(await page.locator('#hero-line').textContent(), '风很轻，把音符放进云里', '展示上午氛围短句');
  eq(await page.locator('#hero-meta').textContent(), '钢琴 · C 大调', '演奏状态显示 钢琴 · C 大调');
  eq(await page.locator('#panel-title').textContent(), '详情', '快捷栏面板标题为「详情」');
  eq(await page.locator('.instrument-card').count(), 2, '提供 2 种乐器音色（钢琴、竖琴）');
  eq(await page.locator('.key-pill').count(), 12, '提供 C 到 B 共 12 个大调');
  eq(await page.locator('#toggle-sustain').getAttribute('aria-checked'), 'true', '延音踏板开关默认开启');
  eq(await page.locator('#toggle-octave').getAttribute('aria-checked'), 'false', '升八度开关默认关闭');
  const scaleTokens = () => page.locator('#scale-notes .token').allTextContents();
  eq(await scaleTokens(), ['C', 'D', 'E', 'F', 'G', 'A', 'B'], '面板显示 C 大调音阶');
  eq(await page.locator('#scale-notes').getAttribute('aria-label'), 'C 大调音阶：C D E F G A B', '面板音阶的无障碍文本正确');
  const gridInfo = await page.evaluate(() => {
    const keys = [...document.querySelectorAll('.key')];
    const rows = new Map();
    for (const el of keys) {
      const r = el.getBoundingClientRect();
      const row = Math.round(r.top);
      rows.set(row, (rows.get(row) || 0) + 1);
    }
    return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  });
  eq(gridInfo, [5, 5, 5, 5, 2], '22 键按 5 行排列：前四行 5 键、第五行 2 键');
  const glyphFlags = await page.evaluate(() =>
    [...document.querySelectorAll('.key')].slice(0, 8).map((el) => ({
      mask: Boolean(el.querySelector('.key-glyph mask')),
      circle: Boolean(el.querySelector('.key-glyph circle')),
    })),
  );
  eq(glyphFlags.slice(0, 7), [
    { mask: true, circle: true },
    { mask: false, circle: false },
    { mask: false, circle: true },
    { mask: false, circle: false },
    { mask: false, circle: true },
    { mask: false, circle: true },
    { mask: false, circle: false },
  ], '光遇式图形随音级变化（Do 菱+圆、Re 菱、Mi 圆…）');
  const fontInfo = await page.evaluate(() => {
    const fam = (sel) => getComputedStyle(document.querySelector(sel)).fontFamily;
    return {
      keyNote: fam('.key .key-note'),
      scaleNotes: fam('#scale-notes'),
      clock: fam('#hero-clock'),
    };
  });
  check(fontInfo.keyNote.startsWith('"Segoe UI"'), '琴键音名使用 Segoe UI 字体', fontInfo.keyNote);
  check(fontInfo.scaleNotes.startsWith('"Segoe UI"'), '详情面板音阶预览使用 Segoe UI 字体');
  check(fontInfo.clock.startsWith('"Segoe UI"'), '时段时钟数字使用 Segoe UI 字体');
  check(await page.evaluate(() => document.fonts.check('400 16px "Yunjian Sans"')), '中文字体子集已加载');

  /* ---------------------------------------------------------------- */
  console.log('\n[2] 电脑键盘演奏、和弦与延音踏板');
  await page.keyboard.down('Digit1');
  await wait(280);
  a = await audio();
  check(a.voices >= 1, '按 1 发声（声部数 ≥ 1）', a.voices);
  eq(await activeKeyIndexes(), [0], '按 1 时第 1 个琴键高亮');
  await page.keyboard.down('KeyQ');
  await wait(200);
  a = await audio();
  check(a.voices >= 2, '同时按 Q 形成和弦（声部数 ≥ 2）', a.voices);
  eq(await activeKeyIndexes(), [0, 5], '和弦时两个琴键同时高亮');
  await page.keyboard.up('Digit1');
  await page.keyboard.up('KeyQ');
  await wait(160);
  eq(await activeKeyIndexes(), [], '松开后琴键高亮取消');
  await wait(900);
  a = await audio();
  check(a.voices >= 2, '延音踏板开启时，松键后余音短暂延续（不会立刻消失）', a.voices);
  // 延音余音要收得住：开踏板时松键后约 2 秒内应完全安静，快曲不糊
  await wait(1250);
  eq((await audio()).voices, 0, '延音踏板开启时，松键后的余音在约 2 秒内收尽');
  await page.keyboard.down('Digit3');
  await wait(220);
  await page.keyboard.up('Digit3');
  await wait(2000);
  eq((await audio()).voices, 0, '单音松键 2 秒后，延音余音已完全收尽（钢琴）');
  check((await page.locator('#hint-text').textContent()).includes('和弦'), '首次演奏后底部提示更新');
  let activeMotes = await page.locator('.mote').count();

  // 打开详情面板，关闭延音：余音应被制住
  await page.click('#quick-trigger');
  await wait(650);
  check(await page.evaluate(() => document.querySelector('#quick-panel').getAttribute('aria-hidden') === 'false'), '点击快捷栏后详情面板打开');
  await page.click('#toggle-sustain');
  await wait(1100);
  s = await state();
  a = await audio();
  eq(s.sustain, false, '延音踏板可关闭');
  eq(a.voices, 0, '关闭踏板后，之前松键的余音被收住');
  eq(await page.locator('#hero-meta').textContent(), '钢琴 · C 大调 · 延音关闭', '关闭踏板后状态文案更新');
  await page.screenshot({ path: path.join(OUT, 'panel-sustain-off.png') });
  await page.keyboard.press('Escape');
  await wait(500);
  check(await page.evaluate(() => !window.__YJQ__.getState().panelOpen), 'Esc 关闭详情面板');

  // 关闭踏板后的断奏
  await page.keyboard.down('Digit2');
  await wait(280);
  check((await audio()).voices >= 1, '关闭踏板后仍可正常发声');
  await page.keyboard.up('Digit2');
  await wait(1050);
  eq((await audio()).voices, 0, '关闭踏板时，松键后声音迅速收住');

  // 重新打开踏板，恢复正常
  await page.click('#quick-trigger');
  await wait(500);
  await page.click('#toggle-sustain');
  await wait(300);
  eq((await state()).sustain, true, '可重新开启延音踏板');
  eq(await page.locator('#hero-meta').textContent(), '钢琴 · C 大调', '重新开启后状态文案恢复');

  /* ---------------------------------------------------------------- */
  console.log('\n[3] 调性切换、音名拼写与升八度');
  await page.click('.key-pill[data-key="A"]');
  await wait(400);
  s = await state();
  check(s.keyId === 'A', '点击 A 切换为 A 大调');
  k = await keys();
  eq(k.slice(0, 8).map((x) => x.label).join(' '), 'A B C♯ D E F♯ G♯ A', 'A 大调音名按自然大调排列：A B C♯ D E F♯ G♯');
  eq(k[0].midi, 57, '22 键 A 大调最低音为 A3（MIDI 57）');
  eq(k[21].midi, 93, '22 键 A 大调最高音为 A6（MIDI 93）');
  eq(await page.locator('#scale-notes .token').allTextContents(), ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯'], '面板音阶预览同步为 A 大调');
  eq(await page.locator('#key-current').textContent(), 'A 大调', '面板显示当前 A 大调');
  let visibleLabels = await page.locator('.key .key-note').allTextContents();
  eq(visibleLabels.slice(0, 7), ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯'], '琴键上的音名实时更新为 A 大调');
  const accFont = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.key .key-note .accidental')).fontFamily,
  );
  check(accFont.includes('Segoe UI Symbol'), '升号 ♯ 使用 Segoe UI Symbol 字体', accFont);
  eq(await page.locator('#hero-meta').textContent(), '钢琴 · A 大调', '状态栏同步为 A 大调');
  await page.screenshot({ path: path.join(OUT, 'key-a-major.png') });

  await page.click('.key-pill[data-key="Db"]');
  await wait(350);
  k = await keys();
  eq(k.slice(0, 7).map((x) => x.label).join(' '), 'D♭ E♭ F G♭ A♭ B♭ C', 'D♭ 大调拼写正确：D♭ E♭ F G♭ A♭ B♭ C');
  eq(k[0].midi, 49, 'D♭ 大调最低音为 D♭3（MIDI 49）');

  await page.click('.key-pill[data-key="B"]');
  await wait(300);
  eq((await keys())[0].midi, 59, 'B 大调最低音为 B3（MIDI 59）');
  await page.click('#toggle-octave');
  await wait(350);
  s = await state();
  k = await keys();
  eq(s.octaveUp, true, '升八度开关可开启');
  eq(k[0].midi, 71, 'B 大调升八度后最低音为 B4（MIDI 71）');
  eq(k[21].midi, 107, 'B 大调升八度后最高音 MIDI 107（B7）');
  eq(await page.locator('#hero-meta').textContent(), '钢琴 · B 大调 · 升八度', '状态栏显示升八度');
  eq((await activeKeyIndexes()).length, 0, '切换调性/八度后没有残留按键状态');
  // 极高音也要能发声（引擎用最高采样移调）
  await page.keyboard.down('Space');
  await wait(320);
  check((await audio()).voices >= 1, 'B 大调 + 升八度时最高音仍可发声');
  await page.keyboard.up('Space');
  await wait(120);
  await page.click('#toggle-octave');
  await wait(900);
  eq((await audio()).voices, 0, '关闭升八度时旧余音被清理');
  eq((await keys())[21].midi, 95, '恢复原八度后 B 大调最高音为 B6（MIDI 95）');

  // 12 个调全部可点击且无异常
  const pillIds = await page.locator('.key-pill').evaluateAll((els) => els.map((e) => e.dataset.key));
  for (const id of pillIds) {
    await page.click(`.key-pill[data-key="${id}"]`);
    await wait(90);
  }
  eq((await state()).keyId, 'B', '12 个调均可依次切换');
  await page.click('.key-pill[data-key="C"]');
  await wait(300);

  /* ---------------------------------------------------------------- */
  console.log('\n[4] 乐器音色切换');
  const instNames = { piano: '钢琴', harp: '竖琴' };
  for (const [id, name] of Object.entries(instNames)) {
    await page.click(`.instrument-card[data-instrument="${id}"]`);
    await wait(id === 'piano' ? 300 : 450);
    s = await state();
    a = await audio();
    eq(s.instrument, id, `点击「${name}」切换音色`);
    eq(a.instrument, id, `音频引擎当前音色为 ${name}`);
    check(
      (await page.locator(`.instrument-card[data-instrument="${id}"]`).getAttribute('aria-checked')) === 'true',
      `${name} 卡片为选中态`,
    );
    eq(await page.locator('#hero-meta').textContent(), `${name} · C 大调`, `状态栏音色显示为${name}`);
    if (id !== 'piano') {
      await page.keyboard.down('Digit1');
      await page.keyboard.down('KeyW');
      await page.keyboard.down('KeyT');
      await wait(260);
      check((await audio()).voices >= 3, `${name} 可弹奏三音和弦`, (await audio()).voices);
      await page.keyboard.up('Digit1');
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyT');
      await wait(2800);
      eq((await audio()).voices, 0, `${name}在踏板开启时，松键后的余音同样在约 2 秒内收尽`);
    }
  }
  // 切回钢琴并确认余音清理
  await page.click('.instrument-card[data-instrument="piano"]');
  await wait(950);
  eq((await audio()).voices, 0, '切换音色时旧乐器余音被清理');
  eq(await page.locator('#instrument-hint').textContent(), '清澈温润', '音色提示文案恢复为钢琴');
  // 切到竖琴再回到钢琴，供后续测试
  await page.click('.instrument-card[data-instrument="harp"]');
  await wait(500);
  eq((await audio()).instrument, 'harp', '可随时切回竖琴');
  await page.click('.instrument-card[data-instrument="piano"]');
  await wait(600);
  await page.keyboard.press('Escape');
  await wait(550);

  /* ---------------------------------------------------------------- */
  console.log('\n[5] 15 键键盘与布局切换');
  await page.click('.layout-seg [data-layout="15"]');
  await wait(750);
  s = await state();
  eq(s.layout, '15', '顶栏可切换到 15 键键盘');
  eq(await page.locator('.key').count(), 15, '15 键布局渲染 15 个琴键');
  k = await keys();
  eq(k.length, 15, '调试数据为 15 个音');
  eq(k[0].midi, 60, '15 键最低音为 C4（MIDI 60）');
  eq(k[14].label, 'C', '15 键最高音为第三个八度的 Do');
  eq(k[14].midi, 84, '15 键最高音为 C6（MIDI 84）');
  eq(k[14].keyCode, 'KeyG', '15 键最高 Do 默认键位为 G');
  let rows = await page.evaluate(() => {
    const map = new Map();
    for (const el of document.querySelectorAll('.key')) {
      const t = Math.round(el.getBoundingClientRect().top);
      map.set(t, (map.get(t) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  });
  eq(rows, [5, 5, 5], '15 键按 3 行 5 列排列');
  const labels15 = await page.locator('.key .key-note').allTextContents();
  eq(labels15.join(' '), 'C D E F G A B C D E F G A B C', '15 键音名按行从左到右、从上到下递增');
  await page.keyboard.down('KeyG');
  await wait(260);
  eq(await activeKeyIndexes(), [14], '按 G 触发 15 键最高 Do');
  check((await audio()).voices >= 1, '15 键键盘可正常发声');
  await page.keyboard.up('KeyG');
  await page.keyboard.down('KeyZ');
  await wait(150);
  eq(await activeKeyIndexes(), [], '15 键布局下，22 键专用的 Z 不再触发琴键');
  await page.keyboard.up('KeyZ');
  await page.screenshot({ path: path.join(OUT, 'layout-15-day.png') });

  // 面板内布局切换同步
  await page.click('#quick-trigger');
  await wait(550);
  await page.click('.panel-layout-seg [data-layout="22"]');
  await wait(650);
  eq((await state()).layout, '22', '详情面板内也能切回 22 键');
  eq(await page.locator('.top-actions [data-layout="22"]').getAttribute('aria-pressed'), 'true', '顶栏布局按钮状态同步');
  eq(await page.locator('.key').count(), 22, '切回后恢复 22 个琴键');
  await page.click('.panel-layout-seg [data-layout="15"]');
  await wait(600);
  await page.click('.panel-layout-seg [data-layout="22"]');
  await wait(650);

  /* ---------------------------------------------------------------- */
  console.log('\n[6] 按键换绑');
  await page.click('#open-rebind');
  await wait(600);
  check(await page.evaluate(() => window.__YJQ__.getState().modalOpen), '点击「按键换绑」打开换绑弹窗');
  eq(await page.locator('.bind-cell').count(), 22, '换绑弹窗列出 22 个琴键');
  eq((await page.locator('.bind-note').first().innerText()).replace(/\s+/g, ''), 'C1', '换绑列表音名带相对组号（C1）');
  check(
    await page.evaluate(() => getComputedStyle(document.querySelector('.bind-note')).fontFamily.startsWith('"Segoe UI"')),
    '换绑列表音名使用 Segoe UI 字体',
  );
  eq((await page.locator('.bind-note').last().innerText()).replace(/\s+/g, ''), 'C4', '换绑列表最高音为 C4');

  // 绑定到空闲键 H
  await page.click('[data-bind-index="4"]');
  await wait(150);
  eq((await state()).listeningIndex, 4, '点击琴键后进入录制状态');
  eq(await page.locator('[data-bind-index="4"] .bind-key').innerText(), '请按键…', '录制状态显示「请按键…」');
  await page.keyboard.press('KeyH');
  await wait(300);
  s = await state();
  eq(s.listeningIndex, null, '按下新按键后结束录制');
  eq(s.bindings['22'][4], 'KeyH', 'G1 成功换绑到 H');
  eq(s.bindings['22'][0], 'Digit1', '其他琴键不受影响');
  eq(await page.locator('[data-bind-index="4"] .bind-key').innerText(), 'H', '列表键帽更新为 H');
  eq(await page.locator('.key[data-index="4"] .key-hint').textContent(), 'H', '主键盘提示同步更新为 H');
  check((await page.locator('.toast').last().innerText()).includes('已换绑'), '换绑后出现轻提示');

  // 绑定到已占用键 E? 使用 KeyH 已被 4 占用，把 5 绑到 KeyH → 交换
  await page.click('[data-bind-index="5"]');
  await wait(120);
  await page.keyboard.press('KeyH');
  await wait(300);
  s = await state();
  eq(s.bindings['22'][5], 'KeyH', 'A1 绑定到已被占用的 H');
  eq(s.bindings['22'][4], 'KeyQ', '原 G1 自动获得 A1 原来的 Q（交换）');
  eq(new Set(s.bindings['22']).size, 22, '交换后没有重复键位');
  eq(await page.locator('[data-bind-index="4"] .bind-key').innerText(), 'Q', '交换方键帽同步为 Q');
  eq(await page.locator('.key[data-index="4"] .key-hint').textContent(), 'Q', '主键盘交换方提示同步为 Q');

  // Esc 取消录制
  await page.click('[data-bind-index="6"]');
  await wait(120);
  await page.keyboard.press('Escape');
  await wait(250);
  s = await state();
  eq(s.listeningIndex, null, '录制中按 Esc 取消');
  eq(s.modalOpen, true, '取消录制不会关闭弹窗');
  eq(s.bindings['22'][6], 'KeyW', '取消录制后原键位保持不变');

  // 修饰键 / 系统键拦截（Shift、F5）
  await page.click('[data-bind-index="6"]');
  await wait(120);
  await page.keyboard.down('Shift');
  await page.keyboard.up('Shift');
  await wait(200);
  s = await state();
  eq(s.listeningIndex, 6, '单独按 Shift 不会绑定，仍在等待');
  check((await page.locator('#rebind-status').innerText()).includes('修饰键'), '提示修饰键不可单独绑定');
  await page.keyboard.press('F5');
  await wait(250);
  s = await state();
  eq(s.listeningIndex, 6, 'F5 不会绑定，仍在等待');
  check((await page.locator('#rebind-status').innerText()).includes('保留'), '提示系统保留键');
  check(await page.evaluate(() => Boolean(window.__YJQ__)), '按 F5 没有刷新页面');
  await page.keyboard.press('Escape');
  await wait(200);

  // 绑定到 Space（被 C4 占用）→ 交换
  await page.click('[data-bind-index="0"]');
  await wait(120);
  await page.keyboard.press('Space');
  await wait(300);
  s = await state();
  eq(s.bindings['22'][0], 'Space', 'C1 换绑到空格');
  eq(s.bindings['22'][21], 'Digit1', '原 C4 自动获得 C1 原来的 1（交换）');
  eq(await page.locator('.key[data-index="0"] .key-hint').textContent(), '空格', 'C1 键帽提示更新为空格');
  eq(await page.locator('.key[data-index="21"] .key-hint').textContent(), '1', '最高音键帽提示更新为 1');
  eq(new Set(s.bindings['22']).size, 22, '再次交换后仍是一键一音');
  await page.screenshot({ path: path.join(OUT, 'rebind-after-swap.png') });

  // 切到 15 键标签独立换绑并恢复默认
  await page.click('[data-bind-layout="15"]');
  await wait(300);
  eq((await state()).modalLayout, '15', '换绑弹窗可切换到 15 键键盘');
  eq(await page.locator('.bind-cell').count(), 15, '15 键列表显示 15 个琴键');
  await page.click('[data-bind-index="14"]');
  await wait(120);
  await page.keyboard.press('KeyJ');
  await wait(280);
  s = await state();
  eq(s.bindings['15'][14], 'KeyJ', '15 键键盘的最高 Do 可独立换绑到 J');
  eq(s.bindings['22'][0], 'Space', '修改 15 键键位不影响 22 键键位');
  await page.click('#rebind-reset');
  await wait(300);
  s = await state();
  eq(s.bindings['15'], s.bindings['15'].map((_, i) => windowDefault15(i)), '恢复默认只重置 15 键键盘');
  eq(s.bindings['22'][0], 'Space', '恢复 15 键默认不会重置 22 键');
  await page.click('[data-bind-layout="22"]');
  await wait(250);
  eq(await page.locator('[data-bind-index="0"] .bind-key').innerText(), '空格', '切回 22 键标签仍保留自定义键位');

  // 关闭弹窗和面板，验证新键位在演奏中生效
  await page.keyboard.press('Escape');
  await wait(350);
  s = await state();
  eq(s.modalOpen, false, 'Esc 关闭换绑弹窗');
  eq(s.panelOpen, true, '关闭弹窗后详情面板仍在');
  await page.keyboard.press('Escape');
  await wait(600);
  eq((await state()).panelOpen, false, '再按 Esc 关闭详情面板');

  await page.keyboard.down('KeyH');
  await wait(200);
  eq(await activeKeyIndexes(), [5], '按 H 现在触发 A1（第 6 个键）');
  await page.keyboard.up('KeyH');
  await wait(100);
  await page.keyboard.down('KeyQ');
  await wait(200);
  eq(await activeKeyIndexes(), [4], '按 Q 现在触发 G1（第 5 个键）');
  await page.keyboard.up('KeyQ');
  await wait(100);
  await page.keyboard.down('Space');
  await wait(200);
  eq(await activeKeyIndexes(), [0], '按空格现在触发 C1（第 1 个键）');
  await page.keyboard.up('Space');
  await wait(100);
  await page.keyboard.down('Digit1');
  await wait(200);
  eq(await activeKeyIndexes(), [21], '按 1 现在触发最高的 Do 键');
  await page.keyboard.up('Digit1');
  await wait(100);
  await page.keyboard.down('KeyZ');
  await wait(180);
  eq(await activeKeyIndexes(), [15], '未改动的 Z 仍触发 D3（index 15）');
  await page.keyboard.up('KeyZ');
  await wait(120);
  await page.click('#quick-trigger');
  await wait(500);
  await page.click('#toggle-sustain');
  await wait(900);
  eq((await audio()).voices, 0, '清理测试余音');

  /* ---------------------------------------------------------------- */
  console.log('\n[7] 设置持久化（刷新后保留）');
  await page.click('.instrument-card[data-instrument="harp"]');
  await wait(400);
  await page.click('.key-pill[data-key="F"]');
  await wait(250);
  await page.click('#toggle-octave');
  await wait(250);
  await page.click('.panel-layout-seg [data-layout="15"]');
  await wait(550);
  await page.click('#open-rebind');
  await wait(450);
  await page.click('[data-bind-layout="15"]');
  await wait(200);
  await page.click('[data-bind-index="0"]');
  await wait(100);
  await page.keyboard.press('KeyK');
  await wait(250);
  await page.keyboard.press('Escape');
  await wait(250);
  await page.keyboard.press('Escape');
  await wait(400);
  s = await state();
  eq(
    [s.instrument, s.keyId, s.sustain, s.octaveUp, s.layout, s.bindings['15'][0]],
    ['harp', 'F', false, true, '15', 'KeyK'],
    '刷新前设置已改为 竖琴/F 大调/延音关/升八度/15 键/K 键',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
  await waitAudioReady();
  await wait(800);
  s = await state();
  eq(
    [s.instrument, s.keyId, s.sustain, s.octaveUp, s.layout, s.bindings['15'][0], s.bindings['22'][0]],
    ['harp', 'F', false, true, '15', 'KeyK', 'Space'],
    '刷新后完整恢复自定义设置与两套键位',
  );
  eq(await page.locator('.key').count(), 15, '刷新后保持 15 键布局');
  eq(await page.locator('.key[data-index="0"] .key-hint').textContent(), 'K', '刷新后 15 键首键提示为 K');
  eq(await page.locator('.key[data-index="0"] .key-note').textContent(), 'F', '刷新后按键音名为 F 大调主音');
  eq(await page.locator('#hero-meta').textContent(), '竖琴 · F 大调 · 升八度 · 延音关闭', '刷新后状态栏与设置一致');
  await page.keyboard.down('KeyK');
  await wait(300);
  eq(await activeKeyIndexes(), [0], '刷新后新键位 K 可直接演奏');
  check((await audio()).voices >= 1, '刷新后竖琴音色可发声');
  await page.keyboard.up('KeyK');

  /* ---------------------------------------------------------------- */
  console.log('\n[8] 不同时段与主题');
  for (const [time, sceneId, periodName, keyTheme] of [
    ['03:30', 'lateNight', '凌晨', 'dark'],
    ['06:30', 'dawn', '清晨', 'light'],
    ['14:30', 'afternoon', '下午', 'light'],
    ['18:30', 'dusk', '黄昏', 'dark'],
    ['22:00', 'evening', '晚上', 'dark'],
  ]) {
    await page.goto(`${BASE}?time=${encodeURIComponent(time)}&debug=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
    await wait(700);
    const sc = await page.evaluate(() => ({
      scene: window.__YJQ__.getState().scene,
      period: document.querySelector('#hero-period').textContent,
      theme: document.querySelector('#app').dataset.keyTheme,
      line: document.querySelector('#hero-line').textContent,
      clock: document.querySelector('#hero-clock').textContent,
    }));
    eq([sc.scene, sc.period, sc.theme, sc.clock], [sceneId, periodName, keyTheme, time], `?time=${time} → ${periodName}（${sceneId} / ${keyTheme}）`);
    check(sc.line.length >= 6, `${periodName}氛围短句已显示`);
    await page.screenshot({ path: path.join(OUT, `scene-check-${sceneId}.png`) });
  }

  /* ---------------------------------------------------------------- */
  console.log('\n[9] 鼠标与触屏演奏');
  await waitAudioReady();
  const keyCenter = (target, index) =>
    target.evaluate((i) => {
      const r = document.querySelector(`.key[data-index="${i}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, index);
  const p2 = await keyCenter(page, 2);
  await page.mouse.move(p2.x, p2.y);
  await page.mouse.down();
  await wait(260);
  eq(await activeKeyIndexes(), [2], '鼠标按住第 3 个琴键时琴键高亮');
  check((await audio()).voices >= 1, '鼠标按下琴键即可发声');
  await page.mouse.move(p2.x + 240, p2.y + 60, { steps: 5 });
  await wait(140);
  eq(await activeKeyIndexes(), [2], '按住后拖出琴键仍保持发声（指针捕获）');
  await page.mouse.up();
  await wait(180);
  eq(await activeKeyIndexes(), [], '鼠标松开后琴键高亮取消');
  const p5 = await keyCenter(page, 5);
  await page.mouse.move(p5.x, p5.y);
  await page.mouse.down({ button: 'right' });
  await wait(160);
  eq(await activeKeyIndexes(), [], '鼠标右键不会误触发琴键');
  await page.mouse.up({ button: 'right' });
  await wait(100);
  await page.mouse.click(p5.x, p5.y);
  await wait(220);
  eq(await page.evaluate(() => document.querySelectorAll('.key.is-active').length), 0, '鼠标单击后不残留按下状态');
  check((await audio()).voices >= 2, '鼠标单击同样产生余音');

  const touchContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const tp = await touchContext.newPage();
  const touchLogs = [];
  tp.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') touchLogs.push(`[${msg.type()}] ${msg.text()}`);
  });
  tp.on('pageerror', (err) => touchLogs.push(`[pageerror] ${err.message}`));
  await tp.goto(`${BASE}?time=10:00&debug=1`, { waitUntil: 'networkidle' });
  await tp.evaluate(() => localStorage.clear());
  await tp.reload({ waitUntil: 'networkidle' });
  await tp.waitForFunction(() => Boolean(window.__YJQ__), null, { timeout: 15000 });
  await tp.waitForFunction(
    () => Object.values(window.__YJQ__.getAudio().loadStates).every((s) => s === 'ready'),
    null,
    { timeout: 20000 },
  );
  await wait(600);
  await tp.tap('.key[data-index="3"]');
  await wait(320);
  check((await tp.evaluate(() => window.__YJQ__.getAudio().voices)) >= 1, '触屏轻点琴键即可发声');
  check((await tp.evaluate(() => window.__YJQ__.getAudio().contextState)) === 'running', '触屏操作后 AudioContext 正常运行');
  const touchPts = await tp.evaluate(() => {
    const get = (i) => {
      const r = document.querySelector(`.key[data-index="${i}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    return [get(0), get(6), get(21)];
  });
  const cdp = await touchContext.newCDPSession(tp);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: touchPts[0].x, y: touchPts[0].y, id: 1 },
      { x: touchPts[1].x, y: touchPts[1].y, id: 2 },
      { x: touchPts[2].x, y: touchPts[2].y, id: 3 },
    ],
  });
  await wait(300);
  eq(
    await tp.evaluate(() => [...document.querySelectorAll('.key.is-active')].map((el) => Number(el.dataset.index)).sort((a, b) => a - b)),
    [0, 6, 21],
    '触屏三指可同时按住三个琴键',
  );
  check((await tp.evaluate(() => window.__YJQ__.getAudio().voices)) >= 4, '触屏多指和弦可同时发声');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(200);
  eq(await tp.evaluate(() => document.querySelectorAll('.key.is-active').length), 0, '触屏抬起后全部琴键复位');
  await tp.tap('#quick-trigger');
  await wait(700);
  check(await tp.evaluate(() => window.__YJQ__.getState().panelOpen), '触屏可点开快捷栏详情面板');
  await tp.screenshot({ path: path.join(OUT, 'touch-panel-open.png') });
  await tp.tap('#panel-close');
  await wait(600);
  check(await tp.evaluate(() => !window.__YJQ__.getState().panelOpen), '触屏可关闭详情面板');
  eq(touchLogs, [], '触屏流程无控制台错误或警告');
  await touchContext.close();

  console.log(`\n控制台错误/警告：${logs.length}`);
  logs.forEach((l) => console.log('  ' + l));
  check(logs.length === 0, '整个流程无控制台错误或页面异常', logs);
} catch (err) {
  failures.push(`测试执行异常：${err.stack || err}`);
  console.error(err);
  try {
    await page.screenshot({ path: path.join(OUT, 'e2e-failure.png') });
  } catch {
    // ignore
  }
} finally {
  await browser.close();
}

// 15 键默认键位（用于恢复默认断言，避免依赖页面内部数据）
function windowDefault15(i) {
  return ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'][i];
}

console.log(`\n===== 结果：${passed} 通过，${failures.length} 失败 =====`);
if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
