import type { LayoutId } from './music';

/**
 * 每个琴键绑定的是 KeyboardEvent.code（物理键位），
 * 这样不受输入法、大小写与键盘布局影响。
 */
export const DEFAULT_BINDINGS: Record<LayoutId, string[]> = {
  '22': [
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyW',
    'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF',
    'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'Space',
  ],
  '15': [
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyW',
    'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF',
    'KeyG',
  ],
};

const NEVER_BINDABLE = new Set([
  '',
  'Unidentified',
  'Escape',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'PrintScreen',
  'Pause',
  'ContextMenu',
  'F5',
  'F11',
  'F12',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

const PURE_MODIFIERS = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

/** 是否允许绑定到琴键（Esc 专门用于取消录制） */
export function isBindableCode(code: string): boolean {
  if (!code || NEVER_BINDABLE.has(code) || PURE_MODIFIERS.has(code)) return false;
  return true;
}

/** 录制换绑时，系统级修饰键需要提示用户而不是静默失败 */
export function isModifierCode(code: string): boolean {
  return PURE_MODIFIERS.has(code);
}

const PUNCTUATION_LABELS: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  IntlRo: '¥',
  IntlYen: '¥',
};

const NAMED_LABELS: Record<string, string> = {
  Space: '空格',
  Enter: '回车',
  NumpadEnter: '回车',
  Backspace: '退格',
  Tab: 'Tab',
  Delete: 'Del',
  Insert: 'Ins',
  Home: 'Home',
  End: 'End',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  NumpadAdd: 'N+',
  NumpadSubtract: 'N-',
  NumpadMultiply: 'N*',
  NumpadDivide: 'N/',
  NumpadDecimal: 'N.',
  NumpadEqual: 'N=',
};

/** 把 KeyboardEvent.code 显示成紧凑、适合键帽的文案 */
export function formatKeyLabel(code: string): string {
  if (!code) return '—';
  if (NAMED_LABELS[code]) return NAMED_LABELS[code];
  if (PUNCTUATION_LABELS[code]) return PUNCTUATION_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `N${code.slice(6)}`;
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  if (PURE_MODIFIERS.has(code)) {
    if (code.startsWith('Shift')) return 'Shift';
    if (code.startsWith('Control')) return 'Ctrl';
    if (code.startsWith('Alt')) return 'Alt';
    return 'Win';
  }
  return code.replace(/^(Key|Digit)/, '').slice(0, 5);
}

export function createInverseMap(bindings: string[]): Map<string, number> {
  const map = new Map<string, number>();
  bindings.forEach((code, index) => {
    if (code && !map.has(code)) map.set(code, index);
  });
  return map;
}

export interface AssignResult {
  bindings: string[];
  /** 若新按键原本属于另一个琴键，这里给出那个琴键的序号 */
  swappedIndex: number | null;
  oldCode: string;
}

/**
 * 把 code 绑定到第 index 个琴键。
 * 如果该键已被第 j 个琴键占用，则两者交换，保证一键一音、不丢键位。
 */
export function assignBinding(bindings: string[], index: number, code: string): AssignResult {
  if (index < 0 || index >= bindings.length) {
    throw new RangeError(`Binding index out of range: ${index}`);
  }
  const next = [...bindings];
  const oldCode = next[index];
  if (oldCode === code) {
    return { bindings: next, swappedIndex: null, oldCode };
  }
  const owner = next.indexOf(code);
  if (owner !== -1 && owner !== index) {
    next[owner] = oldCode;
    next[index] = code;
    return { bindings: next, swappedIndex: owner, oldCode };
  }
  next[index] = code;
  return { bindings: next, swappedIndex: null, oldCode };
}

/** 恢复当前布局的默认键位 */
export function defaultBindingsFor(layout: LayoutId): string[] {
  return [...DEFAULT_BINDINGS[layout]];
}

/** 校验外部数据（localStorage）是否为一套合法键位，不合法则退回默认 */
export function normalizeBindings(layout: LayoutId, value: unknown): string[] {
  const expected = DEFAULT_BINDINGS[layout].length;
  if (!Array.isArray(value) || value.length !== expected) {
    return defaultBindingsFor(layout);
  }
  const seen = new Set<string>();
  for (const code of value) {
    if (typeof code !== 'string' || !isBindableCode(code) || seen.has(code)) {
      return defaultBindingsFor(layout);
    }
    seen.add(code);
  }
  return [...(value as string[])];
}
