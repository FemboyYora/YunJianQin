import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import './style.css';

import { AudioEngine } from './core/audio';
import { SkyBackground, getSceneForMinutes, type SceneDef } from './core/background';
import {
  DEFAULT_BINDINGS,
  assignBinding,
  createInverseMap,
  defaultBindingsFor,
  formatKeyLabel,
  isBindableCode,
  isModifierCode,
} from './core/bindings';
import {
  INSTRUMENTS,
  LAYOUTS,
  MAJOR_KEYS,
  getMajorKey,
  getRelativeNotes,
  instrumentName,
  noteOrdinalHtml,
  noteToMidi,
  splitNoteLabel,
  type GlyphKind,
  type InstrumentId,
  type LayoutId,
  type MajorKeyId,
} from './core/music';
import { loadSettings, saveSettings } from './core/state';
import { formatClock, getMinutesOfDay, parseTimeParam, type PeriodId } from './core/time';
import { icons, instrumentIcon, periodIcon } from './ui/icons';
import { applySceneTheme } from './ui/theme';

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (!appRoot) throw new Error('找不到 #app 挂载点');
const app: HTMLDivElement = appRoot;

const params = new URLSearchParams(window.location.search);
const overrideMinutes = parseTimeParam(params.get('time'));
const debugEnabled = import.meta.env.DEV || params.get('debug') === '1';
const reduceMotion =
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const settings = loadSettings();
let currentMinutes = overrideMinutes ?? getMinutesOfDay(new Date());
let currentScene: SceneDef = getSceneForMinutes(currentMinutes);

/* ------------------------------------------------------------------ */
/* 页面骨架                                                             */
/* ------------------------------------------------------------------ */

function noteHtml(label: string): string {
  const { letter, accidental } = splitNoteLabel(label);
  return accidental ? `${letter}<span class="accidental">${accidental}</span>` : letter;
}

function instrumentCardsHtml(): string {
  return INSTRUMENTS.map(
    (inst) => `
      <button class="instrument-card" type="button" role="radio" aria-checked="false" data-instrument="${inst.id}">
        <span class="instrument-icon">${instrumentIcon(inst.id)}</span>
        <span class="instrument-name">${inst.name}</span>
        <span class="instrument-mark" aria-hidden="true">${icons.check}</span>
      </button>`,
  ).join('');
}

function keyPillsHtml(): string {
  return MAJOR_KEYS.map(
    (key) =>
      `<button class="key-pill" type="button" role="radio" aria-checked="false" data-key="${key.id}" aria-label="${key.label} 大调">${key.label}</button>`,
  ).join('');
}

function layoutSegmentHtml(extraClass: string, label: string): string {
  return `
    <div class="segmented ${extraClass}" role="group" aria-label="${label}">
      <button type="button" data-layout="22" aria-pressed="false">22 键</button>
      <button type="button" data-layout="15" aria-pressed="false">15 键</button>
    </div>`;
}

function shellHtml(): string {
  return `
    <canvas id="sky" class="sky-canvas" aria-hidden="true"></canvas>
    <div class="atmosphere" aria-hidden="true"></div>

    <header class="topbar">
      <div class="brand" aria-label="云间琴">
        <span class="brand-mark" aria-hidden="true">${icons.logo}</span>
        <span class="brand-text">
          <span class="brand-name">云间琴</span>
          <span class="brand-sub">自由演奏 · CLOUDHARP</span>
        </span>
      </div>
      <div class="top-actions">
        ${layoutSegmentHtml('layout-seg', '切换键盘布局')}
        <button class="quick-trigger" id="quick-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="quick-panel" aria-label="打开快捷栏，查看详情">
          <span class="quick-icon">${icons.sliders}</span>
          <span class="quick-label">快捷栏</span>
        </button>
      </div>
    </header>

    <main class="stage">
      <section class="hero" aria-label="当前时段与演奏状态">
        <p class="hero-eyebrow" id="hero-eyebrow">
          <span class="hero-period-icon" id="hero-period-icon" aria-hidden="true"></span>
          <span id="hero-period"></span>
          <span class="hero-sep" aria-hidden="true">·</span>
          <span id="hero-clock"></span>
        </p>
        <h1 class="hero-line" id="hero-line"></h1>
        <p class="hero-meta" id="hero-meta"></p>
      </section>

      <section class="keyboard-zone" aria-label="演奏区域">
        <div class="keyboard-halo" aria-hidden="true"></div>
        <div class="keyboard" id="keyboard" role="group"></div>
      </section>
    </main>

    <footer class="bottombar">
      <div class="hint-pill" id="hint-pill">
        <span class="hint-pulse" aria-hidden="true"></span>
        <span id="hint-text">轻触琴键，或按键盘上对应的按键开始演奏</span>
      </div>
    </footer>

    <div class="fx-layer" id="fx-layer" aria-hidden="true"></div>

    <div class="scrim" id="panel-scrim" aria-hidden="true"></div>
    <aside class="quick-panel" id="quick-panel" role="dialog" aria-modal="true" aria-labelledby="panel-title" aria-hidden="true" inert>
      <div class="panel-head">
        <div>
          <p class="panel-eyebrow">快捷栏</p>
          <h2 class="panel-title" id="panel-title">详情</h2>
        </div>
        <button class="icon-btn" id="panel-close" type="button" aria-label="关闭详情">${icons.close}</button>
      </div>
      <div class="panel-body" id="panel-body">
        <section class="panel-section" aria-labelledby="sec-instrument">
          <div class="section-head">
            <h3 id="sec-instrument">乐器音色</h3>
            <span class="section-note" id="instrument-hint"></span>
          </div>
          <div class="instrument-grid" role="radiogroup" aria-label="乐器音色">
            ${instrumentCardsHtml()}
          </div>
        </section>

        <section class="panel-section" aria-labelledby="sec-key">
          <div class="section-head">
            <h3 id="sec-key">调性</h3>
            <span class="section-note section-note-accent" id="key-current"></span>
          </div>
          <div class="key-grid" role="radiogroup" aria-label="大调调性">
            ${keyPillsHtml()}
          </div>
          <div class="scale-preview">
            <span class="scale-caption">自然大调</span>
            <span class="scale-notes" id="scale-notes"></span>
          </div>
        </section>

        <section class="panel-section panel-section-tight" aria-label="演奏辅助">
          <button class="toggle-row" id="toggle-sustain" type="button" role="switch" aria-checked="true">
            <span class="row-icon" aria-hidden="true">${icons.sustain}</span>
            <span class="row-text">
              <span class="row-title">延音踏板</span>
              <span class="row-desc">开启后松开琴键，余音短暂延续后柔和收尽，快曲不糊</span>
            </span>
            <span class="switch" aria-hidden="true"><span class="switch-knob"></span></span>
          </button>
          <button class="toggle-row" id="toggle-octave" type="button" role="switch" aria-checked="false">
            <span class="row-icon" aria-hidden="true">${icons.octave}</span>
            <span class="row-text">
              <span class="row-title">移调高一个八度音程</span>
              <span class="row-desc">所有琴音整体升高 12 个半音，更清亮</span>
            </span>
            <span class="switch" aria-hidden="true"><span class="switch-knob"></span></span>
          </button>
        </section>

        <section class="panel-section" aria-labelledby="sec-keyboard">
          <div class="section-head">
            <h3 id="sec-keyboard">键盘与按键</h3>
            <span class="section-note" id="layout-note"></span>
          </div>
          ${layoutSegmentHtml('panel-layout-seg', '切换键盘布局')}
          <button class="rebind-entry" id="open-rebind" type="button">
            <span class="rebind-icon" aria-hidden="true">${icons.keyboard}</span>
            <span class="rebind-text">
              <strong>按键换绑</strong>
              <small>按自己的习惯，自定义每个琴键</small>
            </span>
            <span class="rebind-chevron" aria-hidden="true">${icons.chevronRight}</span>
          </button>
        </section>
      </div>
    </aside>

    <div class="modal-backdrop" id="rebind-layer" hidden>
      <div class="modal" id="rebind-modal" role="dialog" aria-modal="true" aria-labelledby="rebind-title" tabindex="-1">
        <div class="modal-head">
          <div>
            <p class="modal-eyebrow">键盘设置</p>
            <h2 id="rebind-title">按键换绑</h2>
            <p class="modal-sub">点击任意琴键，再按下你想使用的键盘按键</p>
          </div>
          <button class="icon-btn" id="rebind-close" type="button" aria-label="关闭按键换绑">${icons.close}</button>
        </div>
        <div class="modal-toolbar">
          <div class="segmented modal-tabs" role="tablist" aria-label="选择要换绑的键盘">
            <button type="button" role="tab" data-bind-layout="22" aria-selected="true">22 键键盘</button>
            <button type="button" role="tab" data-bind-layout="15" aria-selected="false">15 键键盘</button>
          </div>
          <button class="text-btn" id="rebind-reset" type="button">
            ${icons.reset}<span>恢复默认</span>
          </button>
        </div>
        <div class="modal-body" id="rebind-body" role="tabpanel"></div>
        <div class="modal-foot">
          <span class="modal-foot-left" id="rebind-status" role="status" aria-live="polite"></span>
          <span class="modal-foot-legend"><span class="legend-dot" aria-hidden="true"></span>点击键帽即可修改</span>
        </div>
      </div>
    </div>

    <div class="toast-stack" id="toast-stack" aria-live="polite"></div>
  `;
}

app.innerHTML = shellHtml();
app.dataset.layout = settings.layout;
app.dataset.keyTheme = currentScene.keyTheme;

function qs<T extends Element>(selector: string): T {
  const node = app.querySelector<T>(selector);
  if (!node) throw new Error(`缺少界面元素：${selector}`);
  return node;
}

const els = {
  canvas: qs<HTMLCanvasElement>('#sky'),
  quickTrigger: qs<HTMLButtonElement>('#quick-trigger'),
  layoutButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('[data-layout]')),
  heroEyebrow: qs<HTMLElement>('#hero-eyebrow'),
  heroPeriod: qs<HTMLElement>('#hero-period'),
  heroPeriodIcon: qs<HTMLElement>('#hero-period-icon'),
  heroClock: qs<HTMLElement>('#hero-clock'),
  heroLine: qs<HTMLElement>('#hero-line'),
  heroMeta: qs<HTMLElement>('#hero-meta'),
  keyboard: qs<HTMLDivElement>('#keyboard'),
  hintPill: qs<HTMLDivElement>('#hint-pill'),
  hintText: qs<HTMLSpanElement>('#hint-text'),
  fxLayer: qs<HTMLDivElement>('#fx-layer'),
  scrim: qs<HTMLDivElement>('#panel-scrim'),
  quickPanel: qs<HTMLElement>('#quick-panel'),
  panelClose: qs<HTMLButtonElement>('#panel-close'),
  instrumentButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('.instrument-card')),
  instrumentHint: qs<HTMLElement>('#instrument-hint'),
  keyPillButtons: Array.from(app.querySelectorAll<HTMLButtonElement>('.key-pill')),
  keyCurrent: qs<HTMLElement>('#key-current'),
  scaleNotes: qs<HTMLElement>('#scale-notes'),
  toggleSustain: qs<HTMLButtonElement>('#toggle-sustain'),
  toggleOctave: qs<HTMLButtonElement>('#toggle-octave'),
  layoutNote: qs<HTMLElement>('#layout-note'),
  openRebind: qs<HTMLButtonElement>('#open-rebind'),
  rebindLayer: qs<HTMLDivElement>('#rebind-layer'),
  rebindModal: qs<HTMLDivElement>('#rebind-modal'),
  rebindClose: qs<HTMLButtonElement>('#rebind-close'),
  rebindReset: qs<HTMLButtonElement>('#rebind-reset'),
  rebindTabs: Array.from(app.querySelectorAll<HTMLButtonElement>('[data-bind-layout]')),
  rebindBody: qs<HTMLDivElement>('#rebind-body'),
  rebindStatus: qs<HTMLElement>('#rebind-status'),
  toastStack: qs<HTMLDivElement>('#toast-stack'),
  themeMeta: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'),
};

function setInert(node: HTMLElement, value: boolean): void {
  (node as HTMLElement & { inert: boolean }).inert = value;
}

/* ------------------------------------------------------------------ */
/* 背景、主题、时段                                                     */
/* ------------------------------------------------------------------ */

applySceneTheme(app, currentScene);
const sky = new SkyBackground(els.canvas, { initialScene: currentScene });
sky.start();

function replayClass(node: Element, className: string): void {
  node.classList.remove(className);
  void (node as HTMLElement).offsetWidth;
  node.classList.add(className);
}

function applyScene(scene: SceneDef, animate: boolean): void {
  currentScene = scene;
  sky.setScene(scene);
  applySceneTheme(app, scene);
  els.heroPeriod.textContent = scene.name;
  els.heroPeriodIcon.innerHTML = periodIcon(scene.id);
  els.heroLine.textContent = scene.phrase;
  els.heroClock.textContent = formatClock(currentMinutes);
  els.themeMeta?.setAttribute('content', scene.sky[0]);
  if (animate && !reduceMotion) {
    replayClass(els.heroLine, 'text-enter');
    replayClass(els.heroEyebrow, 'chip-enter');
  }
}

function tickTime(): void {
  if (overrideMinutes !== null) return;
  currentMinutes = getMinutesOfDay(new Date());
  els.heroClock.textContent = formatClock(currentMinutes);
  const scene = getSceneForMinutes(currentMinutes);
  if (scene.id !== currentScene.id) applyScene(scene, true);
}

window.setInterval(tickTime, 15000);

/* ------------------------------------------------------------------ */
/* 音频引擎                                                             */
/* ------------------------------------------------------------------ */

const engine = new AudioEngine(settings.instrument, settings.sustain);

engine.onLoadStateChange = () => {
  updatePanel();
};

engine.onSampleError = (instrument) => {
  if (instrument === settings.instrument) {
    showToast(`${instrumentName(instrument)}音色加载失败，已启用内置合成音`, 'warn', 4200);
  }
};

/* ------------------------------------------------------------------ */
/* 琴键渲染与交互                                                       */
/* ------------------------------------------------------------------ */

let keyButtons: HTMLButtonElement[] = [];
let inverseMap = new Map<string, number>();
let glyphSalt = 0;

interface PressState {
  index: number;
  midi: number;
  instrument: InstrumentId;
  voiceId: number | null;
  cancelled: boolean;
}

const activeInputs = new Map<string, PressState>();
let hasPlayed = false;

function glyphSvg(kind: GlyphKind, index: number): string {
  const open = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">`;
  if (kind === 'diamond') {
    return `${open}<path d="M50 9 91 50 50 91 9 50Z"/></svg>`;
  }
  if (kind === 'circle') {
    return `${open}<circle cx="50" cy="50" r="28.5"/></svg>`;
  }
  const maskId = `glyph-mask-${index}-${++glyphSalt}`;
  return `${open}<defs><mask id="${maskId}"><rect width="100" height="100" fill="white"/><circle cx="50" cy="50" r="28.5" fill="black"/></mask></defs><path d="M50 9 91 50 50 91 9 50Z" mask="url(#${maskId})"/><circle cx="50" cy="50" r="28.5"/></svg>`;
}

function isWideKeyLabel(code: string): boolean {
  return formatKeyLabel(code).length > 1;
}

function keyAria(note: { label: string; octave: number }, code: string): string {
  return `${note.label}，相对音区 ${note.octave}，按键 ${formatKeyLabel(code)}`;
}

function keyButtonHtml(
  note: { index: number; label: string; octave: number; glyph: GlyphKind },
  code: string,
): string {
  const aria = keyAria(note, code);
  return `<button class="key" type="button" tabindex="-1" data-index="${note.index}" style="--i:${note.index}" aria-label="${aria}" aria-pressed="false">
    <span class="key-glyph" aria-hidden="true">${glyphSvg(note.glyph, note.index)}</span>
    <span class="key-note${note.label.length > 1 ? ' is-wide' : ''}" aria-hidden="true">${noteHtml(note.label)}</span>
    <span class="key-hint${isWideKeyLabel(code) ? ' is-wide' : ''}" aria-hidden="true">${formatKeyLabel(code)}</span>
  </button>`;
}

function bindKeyPointerEvents(btn: HTMLButtonElement): void {
  btn.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const index = Number(btn.dataset.index);
    if (!Number.isFinite(index)) return;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // 某些浏览器在特定指针类型下不支持 capture，不影响发声
    }
    pressInput(`pointer:${e.pointerId}`, index);
  });
  const end = (e: PointerEvent) => releaseInput(`pointer:${e.pointerId}`);
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('lostpointercapture', end);
}

function renderKeyboard(animate: boolean): void {
  const layout = LAYOUTS[settings.layout];
  const notes = getRelativeNotes(settings.keyId, layout.keyCount);
  const bindings = settings.bindings[settings.layout];
  els.keyboard.innerHTML = notes.map((note) => keyButtonHtml(note, bindings[note.index])).join('');
  keyButtons = Array.from(els.keyboard.querySelectorAll<HTMLButtonElement>('.key'));
  keyButtons.forEach((btn) => {
    bindKeyPointerEvents(btn);
    if (animate && !reduceMotion) btn.classList.add('is-entering');
  });
  inverseMap = createInverseMap(bindings);
  els.keyboard.setAttribute('aria-label', `${layout.title}演奏键盘，${getMajorKey(settings.keyId).label} 大调`);
}

function updateKeyHintVisuals(): void {
  const layout = LAYOUTS[settings.layout];
  const notes = getRelativeNotes(settings.keyId, layout.keyCount);
  const bindings = settings.bindings[settings.layout];
  inverseMap = createInverseMap(bindings);
  keyButtons.forEach((btn, i) => {
    const note = notes[i];
    const code = bindings[i];
    if (!note) return;
    const hint = btn.querySelector<HTMLElement>('.key-hint');
    if (hint) {
      hint.textContent = formatKeyLabel(code);
      hint.classList.toggle('is-wide', isWideKeyLabel(code));
    }
    btn.setAttribute('aria-label', keyAria(note, code));
  });
}

function updateKeyLabels(): void {
  const layout = LAYOUTS[settings.layout];
  const notes = getRelativeNotes(settings.keyId, layout.keyCount);
  const bindings = settings.bindings[settings.layout];
  keyButtons.forEach((btn, i) => {
    const note = notes[i];
    if (!note) return;
    const noteEl = btn.querySelector<HTMLElement>('.key-note');
    if (noteEl) {
      noteEl.innerHTML = noteHtml(note.label);
      noteEl.classList.toggle('is-wide', note.label.length > 1);
    }
    btn.setAttribute('aria-label', keyAria(note, bindings[i]));
    if (!reduceMotion) replayClass(btn, 'label-pop');
  });
  els.keyboard.setAttribute('aria-label', `${layout.title}演奏键盘，${getMajorKey(settings.keyId).label} 大调`);
}

function updateKeyVisual(index: number): void {
  const btn = keyButtons[index];
  if (!btn) return;
  let active = false;
  for (const press of activeInputs.values()) {
    if (press.index === index) {
      active = true;
      break;
    }
  }
  btn.classList.toggle('is-active', active);
  btn.setAttribute('aria-pressed', String(active));
}

function releaseAllInputs(): void {
  if (activeInputs.size === 0) return;
  const presses = [...activeInputs.values()];
  activeInputs.clear();
  for (const press of presses) {
    press.cancelled = true;
    if (press.voiceId !== null) engine.release(press.voiceId);
  }
  for (const btn of keyButtons) {
    btn.classList.remove('is-active');
    btn.setAttribute('aria-pressed', 'false');
  }
}

function releaseInput(inputId: string): void {
  const press = activeInputs.get(inputId);
  if (!press) return;
  activeInputs.delete(inputId);
  press.cancelled = true;
  if (press.voiceId !== null) engine.release(press.voiceId);
  updateKeyVisual(press.index);
}

function spawnMote(btn: HTMLButtonElement, midi: number): void {
  if (reduceMotion) return;
  const rect = btn.getBoundingClientRect();
  if (rect.width === 0) return;
  const el = document.createElement('span');
  el.className = 'mote';
  const useNote = Math.random() < 0.36;
  const scale = 0.8 + ((midi - 60) / 60) * 0.5;
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top + rect.height * 0.34}px`;
  el.style.width = `${(useNote ? 20 : 17) * scale}px`;
  el.style.height = el.style.width;
  el.innerHTML = useNote
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17.5V6.2l10-2.2v10.6"/><circle cx="6.6" cy="17.6" r="2.5"/><circle cx="16.6" cy="14.7" r="2.5"/></svg>`
    : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4c.9 4.95 3.2 7.25 8.15 8.15-4.95.9-7.25 3.2-8.15 8.15-.9-4.95-3.2-7.25-8.15-8.15C8.8 9.65 11.1 7.35 12 2.4Z" fill="currentColor"/></svg>`;
  els.fxLayer.appendChild(el);

  const drift = (Math.random() - 0.5) * 86;
  const rise = 74 + Math.random() * 76;
  const rotate = (Math.random() - 0.5) * 44;
  const duration = 1000 + Math.random() * 480;
  const animation = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.45) rotate(0deg)', opacity: 0 },
      {
        transform: `translate(calc(-50% + ${drift * 0.28}px), calc(-50% - ${rise * 0.32}px)) scale(1) rotate(${rotate * 0.45}deg)`,
        opacity: 0.96,
        offset: 0.26,
      },
      {
        transform: `translate(calc(-50% + ${drift}px), calc(-50% - ${rise}px)) scale(0.78) rotate(${rotate}deg)`,
        opacity: 0,
      },
    ],
    { duration, easing: 'cubic-bezier(.18,.72,.32,1)' },
  );
  animation.onfinish = () => el.remove();
  animation.oncancel = () => el.remove();
  window.setTimeout(() => el.remove(), duration + 260);
}

function pressInput(inputId: string, index: number): void {
  if (activeInputs.has(inputId)) return;
  const btn = keyButtons[index];
  if (!btn) return;

  // 必须在用户手势的同步调用栈里恢复 AudioContext
  void engine.unlock();

  const midi = noteToMidi(index, settings.keyId, settings.octaveUp, settings.layout);
  const press: PressState = {
    index,
    midi,
    instrument: settings.instrument,
    voiceId: null,
    cancelled: false,
  };
  activeInputs.set(inputId, press);
  updateKeyVisual(index);
  spawnMote(btn, midi);

  if (!hasPlayed) {
    hasPlayed = true;
    els.hintText.textContent = '可同时按住多个琴键，用和弦与旋律自由演奏';
    els.hintPill.classList.add('is-ready');
  }

  void engine
    .noteOn(midi, press.instrument)
    .then((voiceId) => {
      if (voiceId === null) return;
      press.voiceId = voiceId;
      // 语音加载完成前已经松键：若踩着踏板就让余音短暂延续，否则迅速制音
      if (press.cancelled) engine.release(voiceId);
    })
    .catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* 全局键盘事件                                                         */
/* ------------------------------------------------------------------ */

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function onGlobalKeyDown(e: KeyboardEvent): void {
  if (modalOpen) {
    handleModalKeyDown(e);
    return;
  }
  if (e.code === 'Escape') {
    if (panelOpen) {
      e.preventDefault();
      closePanel();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.isComposing || isEditableTarget(e.target)) return;
  const index = inverseMap.get(e.code);
  if (index === undefined) return;
  e.preventDefault();
  if (e.repeat) return;
  const inputId = `key:${e.code}`;
  if (activeInputs.has(inputId)) return;
  pressInput(inputId, index);
}

function onGlobalKeyUp(e: KeyboardEvent): void {
  if (modalOpen) return;
  releaseInput(`key:${e.code}`);
}

window.addEventListener('keydown', onGlobalKeyDown, true);
window.addEventListener('keyup', onGlobalKeyUp, true);
window.addEventListener('blur', () => releaseAllInputs());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllInputs();
});

/* ------------------------------------------------------------------ */
/* 设置更新                                                             */
/* ------------------------------------------------------------------ */

function updateHeroMeta(): void {
  const parts = [instrumentName(settings.instrument), `${getMajorKey(settings.keyId).label} 大调`];
  if (settings.octaveUp) parts.push('升八度');
  if (!settings.sustain) parts.push('延音关闭');
  els.heroMeta.textContent = parts.join(' · ');
}

function updatePanel(): void {
  for (const btn of els.instrumentButtons) {
    const id = btn.dataset.instrument as InstrumentId;
    const active = id === settings.instrument;
    const state = engine.getLoadState(id);
    btn.classList.toggle('is-active', active);
    btn.classList.toggle('is-loading', state === 'loading');
    btn.classList.toggle('is-error', state === 'error');
    btn.setAttribute('aria-checked', String(active));
  }
  const currentDef = INSTRUMENTS.find((i) => i.id === settings.instrument) ?? INSTRUMENTS[0];
  const state = engine.getLoadState(settings.instrument);
  els.instrumentHint.textContent =
    state === 'loading' ? '正在准备音色…' : state === 'error' ? '已启用备用合成音' : currentDef.hint;

  const key = getMajorKey(settings.keyId);
  els.keyCurrent.textContent = `${key.label} 大调`;
  els.scaleNotes.innerHTML = key.scale
    .map(
      (note, i) =>
        `${i > 0 ? '<span class="dot" aria-hidden="true"></span>' : ''}<span class="token${i === 0 ? ' is-tonic' : ''}">${noteHtml(note)}</span>`,
    )
    .join('');
  els.scaleNotes.setAttribute('aria-label', `${key.label} 大调音阶：${key.scale.join(' ')}`);
  for (const btn of els.keyPillButtons) {
    const active = btn.dataset.key === settings.keyId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  }

  els.toggleSustain.classList.toggle('is-on', settings.sustain);
  els.toggleSustain.setAttribute('aria-checked', String(settings.sustain));
  els.toggleOctave.classList.toggle('is-on', settings.octaveUp);
  els.toggleOctave.setAttribute('aria-checked', String(settings.octaveUp));

  for (const btn of els.layoutButtons) {
    const active = btn.dataset.layout === settings.layout;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  const layout = LAYOUTS[settings.layout];
  els.layoutNote.textContent = `${layout.title} · ${layout.summary}`;
}

function commitSettings(): void {
  saveSettings(settings);
  updateHeroMeta();
  updatePanel();
}

function setInstrument(instrument: InstrumentId): void {
  if (settings.instrument === instrument) return;
  releaseAllInputs();
  engine.dampAll(0.16);
  settings.instrument = instrument;
  engine.setInstrument(instrument);
  commitSettings();
  if (engine.getLoadState(instrument) === 'error') {
    showToast(`${instrumentName(instrument)}音色暂不可用，已启用内置合成音`, 'warn', 3800);
  }
}

function setKeyId(keyId: MajorKeyId): void {
  if (settings.keyId === keyId) return;
  releaseAllInputs();
  engine.dampAll(0.22);
  settings.keyId = keyId;
  commitSettings();
  updateKeyLabels();
}

function setLayout(layout: LayoutId): void {
  if (settings.layout === layout) return;
  releaseAllInputs();
  engine.dampAll(0.2);
  settings.layout = layout;
  app.dataset.layout = layout;
  commitSettings();
  renderKeyboard(true);
}

function toggleSustain(): void {
  settings.sustain = !settings.sustain;
  engine.setSustain(settings.sustain);
  commitSettings();
}

function toggleOctave(): void {
  releaseAllInputs();
  engine.dampAll(0.22);
  settings.octaveUp = !settings.octaveUp;
  commitSettings();
}

/* ------------------------------------------------------------------ */
/* 快捷栏「详情」面板                                                   */
/* ------------------------------------------------------------------ */

let panelOpen = false;

function openPanel(): void {
  if (panelOpen || modalOpen) return;
  panelOpen = true;
  setInert(els.quickPanel, false);
  els.quickPanel.setAttribute('aria-hidden', 'false');
  els.quickTrigger.setAttribute('aria-expanded', 'true');
  app.classList.add('panel-open');
  updatePanel();
  els.panelClose.focus({ preventScroll: true });
}

function closePanel(restoreFocus = true): void {
  if (!panelOpen) return;
  panelOpen = false;
  app.classList.remove('panel-open');
  els.quickPanel.setAttribute('aria-hidden', 'true');
  setInert(els.quickPanel, true);
  els.quickTrigger.setAttribute('aria-expanded', 'false');
  if (restoreFocus && !modalOpen) els.quickTrigger.focus({ preventScroll: true });
}

els.quickTrigger.addEventListener('click', () => {
  if (panelOpen) closePanel();
  else openPanel();
});
els.panelClose.addEventListener('click', () => closePanel());
els.scrim.addEventListener('click', () => closePanel());
els.instrumentButtons.forEach((btn) => {
  btn.addEventListener('click', () => setInstrument(btn.dataset.instrument as InstrumentId));
});
els.keyPillButtons.forEach((btn) => {
  btn.addEventListener('click', () => setKeyId(btn.dataset.key as MajorKeyId));
});
els.layoutButtons.forEach((btn) => {
  btn.addEventListener('click', () => setLayout(btn.dataset.layout as LayoutId));
});
els.toggleSustain.addEventListener('click', () => toggleSustain());
els.toggleOctave.addEventListener('click', () => toggleOctave());

/* ------------------------------------------------------------------ */
/* 按键换绑弹窗                                                         */
/* ------------------------------------------------------------------ */

let modalOpen = false;
let modalLayout: LayoutId = settings.layout;
let listeningIndex: number | null = null;
let lastModalFocus: HTMLElement | null = null;

function setRebindStatus(text: string, notice: boolean): void {
  els.rebindStatus.textContent = text;
  els.rebindStatus.classList.toggle('is-notice', notice);
}

function updateModalTabs(): void {
  for (const tab of els.rebindTabs) {
    const active = tab.dataset.bindLayout === modalLayout;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
}

function renderRebindGrid(focusIndex?: number): void {
  const layout = LAYOUTS[modalLayout];
  const notes = getRelativeNotes(settings.keyId, layout.keyCount);
  const bindings = settings.bindings[modalLayout];
  const cells = notes
    .map((note) => {
      const listening = listeningIndex === note.index;
      const code = bindings[note.index];
      const keyText = listening ? '请按键…' : formatKeyLabel(code);
      const aria = listening
        ? `${note.label}${note.octave}，正在等待新的按键，按 Esc 取消`
        : `${note.label}${note.octave}，相对音区 ${note.octave}，当前按键 ${formatKeyLabel(code)}，点击换绑`;
      return `<button class="bind-cell${listening ? ' is-listening' : ''}" type="button" data-bind-index="${note.index}" aria-label="${aria}">
        <span class="bind-note">${noteOrdinalHtml(note.label, note.octave)}</span>
        <span class="bind-key"><kbd>${keyText}</kbd></span>
      </button>`;
    })
    .join('');
  els.rebindBody.innerHTML = `<div class="bind-grid" role="group" aria-label="${layout.title}键盘按键列表">${cells}</div>`;
  if (focusIndex !== undefined) {
    const cell = els.rebindBody.querySelector<HTMLElement>(`[data-bind-index="${focusIndex}"]`);
    cell?.focus({ preventScroll: true });
  }
}

function openRebind(): void {
  if (modalOpen) return;
  lastModalFocus = document.activeElement instanceof HTMLElement ? document.activeElement : els.openRebind;
  releaseAllInputs();
  modalOpen = true;
  modalLayout = settings.layout;
  listeningIndex = null;
  els.rebindLayer.hidden = false;
  app.classList.add('modal-open');
  if (panelOpen) setInert(els.quickPanel, true);
  updateModalTabs();
  renderRebindGrid();
  setRebindStatus(`点击任意琴键开始换绑 · 按 Esc 取消录制`, false);
  window.requestAnimationFrame(() => els.rebindModal.focus({ preventScroll: true }));
}

function closeRebind(): void {
  if (!modalOpen) return;
  modalOpen = false;
  listeningIndex = null;
  els.rebindLayer.hidden = true;
  app.classList.remove('modal-open');
  if (panelOpen) setInert(els.quickPanel, false);
  const target =
    lastModalFocus && document.contains(lastModalFocus)
      ? lastModalFocus
      : panelOpen
        ? els.openRebind
        : els.quickTrigger;
  target.focus({ preventScroll: true });
}

function trapFocus(e: KeyboardEvent, container: HTMLElement): void {
  const focusables = Array.from(
    container.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'),
  ).filter((node) => node.offsetParent !== null);
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (e.shiftKey) {
    if (active === first || !container.contains(active)) {
      e.preventDefault();
      last.focus();
    }
  } else if (active === last || !container.contains(active)) {
    e.preventDefault();
    first.focus();
  }
}

function cancelListening(message: string): void {
  const index = listeningIndex;
  listeningIndex = null;
  renderRebindGrid(index ?? undefined);
  setRebindStatus(message, false);
}

function applyRebind(code: string): void {
  if (listeningIndex === null) return;
  const index = listeningIndex;
  const layout = modalLayout;
  const before = settings.bindings[layout];
  const result = assignBinding(before, index, code);
  const notes = getRelativeNotes(settings.keyId, LAYOUTS[layout].keyCount);
  const note = notes[index];
  const keyLabel = formatKeyLabel(code);

  if (result.oldCode === code) {
    cancelListening(`${note.label}${note.octave} 原本就是 ${keyLabel}，未做修改`);
    return;
  }

  settings.bindings[layout] = result.bindings;
  saveSettings(settings);
  listeningIndex = null;
  if (layout === settings.layout) updateKeyHintVisuals();
  renderRebindGrid(index);

  if (result.swappedIndex !== null) {
    const other = notes[result.swappedIndex];
    const oldLabel = formatKeyLabel(result.oldCode);
    showToast(
      `已换绑：${note.label}${note.octave} → ${keyLabel}，${oldLabel} 已交换给 ${other.label}${other.octave}`,
      'key',
    );
    setRebindStatus(
      `已把 ${keyLabel} 绑给 ${note.label}${note.octave}，原来的 ${oldLabel} 交换给了 ${other.label}${other.octave}`,
      true,
    );
  } else {
    showToast(`已换绑：${note.label}${note.octave} → ${keyLabel}`, 'key');
    setRebindStatus(`已将 ${note.label}${note.octave} 绑定到 ${keyLabel}`, true);
  }
}

function handleModalKeyDown(e: KeyboardEvent): void {
  if (!modalOpen) return;
  if (listeningIndex !== null) {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancelListening('已取消录制，按键未修改');
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) {
      setRebindStatus('组合快捷键不能用于琴键，请直接按单个按键', true);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (isModifierCode(e.code)) {
      setRebindStatus('Shift、Ctrl 等修饰键不能单独绑定，请换一个按键', true);
      return;
    }
    if (!isBindableCode(e.code)) {
      setRebindStatus('这个按键被系统保留，换一个按键试试', true);
      return;
    }
    applyRebind(e.code);
    return;
  }
  if (e.code === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeRebind();
    return;
  }
  if (e.code === 'Tab') trapFocus(e, els.rebindModal);
}

els.openRebind.addEventListener('click', openRebind);
els.rebindClose.addEventListener('click', closeRebind);
els.rebindLayer.addEventListener('pointerdown', (e) => {
  if (e.target === els.rebindLayer) closeRebind();
});
els.rebindTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const layout = tab.dataset.bindLayout as LayoutId;
    if (layout === modalLayout) return;
    modalLayout = layout;
    listeningIndex = null;
    updateModalTabs();
    renderRebindGrid();
    setRebindStatus(`已切换到 ${LAYOUTS[layout].title}键盘 · 点击键帽修改按键`, false);
  });
});
els.rebindReset.addEventListener('click', () => {
  listeningIndex = null;
  settings.bindings[modalLayout] = defaultBindingsFor(modalLayout);
  saveSettings(settings);
  if (modalLayout === settings.layout) updateKeyHintVisuals();
  renderRebindGrid();
  const title = LAYOUTS[modalLayout].title;
  setRebindStatus(`${title}键盘已恢复默认按键`, true);
  showToast(`${title}键盘已恢复默认按键`, 'key');
});
els.rebindBody.addEventListener('click', (e) => {
  const cell = (e.target as Element | null)?.closest<HTMLElement>('.bind-cell');
  if (!cell) return;
  const index = Number(cell.dataset.bindIndex);
  if (!Number.isFinite(index)) return;
  listeningIndex = index;
  renderRebindGrid(index);
  const note = getRelativeNotes(settings.keyId, LAYOUTS[modalLayout].keyCount)[index];
  setRebindStatus(`正在为 ${note.label}${note.octave} 录制新按键… 按下键盘按键，Esc 取消`, true);
});

/* ------------------------------------------------------------------ */
/* 轻提示                                                               */
/* ------------------------------------------------------------------ */

const SPARK_PATH =
  'M12 2.4c.9 4.95 3.2 7.25 8.15 8.15-4.95.9-7.25 3.2-8.15 8.15-.9-4.95-3.2-7.25-8.15-8.15C8.8 9.65 11.1 7.35 12 2.4Z';

function showToast(message: string, kind: 'info' | 'key' | 'warn' = 'info', duration = 2800): void {
  const toast = document.createElement('div');
  toast.className = `toast toast-${kind}`;
  toast.setAttribute('role', 'status');
  const iconMarkup =
    kind === 'key'
      ? icons.keyboard
      : kind === 'warn'
        ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.2 21 19.5H3L12 4.2Z"/><path d="M12 9.8v4.6M12 16.9h.01"/></svg>`
        : `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${SPARK_PATH}" fill="currentColor"/></svg>`;
  const iconEl = document.createElement('span');
  iconEl.className = 'toast-icon';
  iconEl.innerHTML = iconMarkup;
  const textEl = document.createElement('span');
  textEl.className = 'toast-text';
  textEl.textContent = message;
  toast.append(iconEl, textEl);
  els.toastStack.appendChild(toast);
  while (els.toastStack.children.length > 3) {
    els.toastStack.firstElementChild?.remove();
  }
  window.requestAnimationFrame(() => toast.classList.add('is-visible'));
  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 340);
  }, duration);
}

/* ------------------------------------------------------------------ */
/* 启动                                                                 */
/* ------------------------------------------------------------------ */

function updateHeroStatic(): void {
  updateHeroMeta();
}

renderKeyboard(true);
updatePanel();
applyScene(currentScene, true);
updateHeroStatic();
engine.preload(settings.instrument);

if (debugEnabled) {
  const debugApi = {
    getState: () => ({
      instrument: settings.instrument,
      keyId: settings.keyId,
      sustain: settings.sustain,
      octaveUp: settings.octaveUp,
      layout: settings.layout,
      bindings: { '22': [...settings.bindings['22']], '15': [...settings.bindings['15']] },
      scene: currentScene.id,
      clock: formatClock(currentMinutes),
      panelOpen,
      modalOpen,
      modalLayout,
      listeningIndex,
      activeInputs: [...activeInputs.values()].map((p) => ({ index: p.index, midi: p.midi, voiceId: p.voiceId })),
    }),
    getAudio: () => ({
      contextState: engine.contextState,
      voices: engine.getActiveVoiceCount(),
      loadStates: engine.getAllLoadStates(),
      sustain: engine.getSustain(),
      instrument: engine.getInstrument(),
    }),
    getKeys: () => {
      const notes = getRelativeNotes(settings.keyId, LAYOUTS[settings.layout].keyCount);
      const bindings = settings.bindings[settings.layout];
      return notes.map((note) => ({
        index: note.index,
        label: note.label,
        octave: note.octave,
        glyph: note.glyph,
        keyCode: bindings[note.index],
        keyLabel: formatKeyLabel(bindings[note.index]),
        midi: noteToMidi(note.index, settings.keyId, settings.octaveUp, settings.layout),
      }));
    },
    defaults: DEFAULT_BINDINGS,
    periods: ['lateNight', 'dawn', 'morning', 'afternoon', 'dusk', 'evening'] as PeriodId[],
  };
  (window as unknown as { __YJQ__: typeof debugApi }).__YJQ__ = debugApi;
}
