import {
  INSTRUMENTS,
  LAYOUTS,
  isMajorKeyId,
  type InstrumentId,
  type LayoutId,
  type MajorKeyId,
} from './music';
import { defaultBindingsFor, normalizeBindings } from './bindings';

export interface AppSettings {
  instrument: InstrumentId;
  keyId: MajorKeyId;
  /** 延音踏板：默认开启（相当于一直踩着踏板） */
  sustain: boolean;
  /** 整体升高一个八度：默认关闭 */
  octaveUp: boolean;
  layout: LayoutId;
  bindings: Record<LayoutId, string[]>;
}

export const STORAGE_KEY = 'yunjianqin.settings.v1';

const INSTRUMENT_IDS = new Set(INSTRUMENTS.map((i) => i.id));

export function defaultSettings(): AppSettings {
  return {
    instrument: 'piano',
    keyId: 'C',
    sustain: true,
    octaveUp: false,
    layout: '22',
    bindings: {
      '22': defaultBindingsFor('22'),
      '15': defaultBindingsFor('15'),
    },
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** 读取设置；任何字段缺失或损坏都单独回退到默认值 */
export function loadSettings(storage: StorageLike | null = getDefaultStorage()): AppSettings {
  const fallback = defaultSettings();
  if (!storage) return fallback;
  let raw: unknown;
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return fallback;
    raw = JSON.parse(text);
  } catch {
    return fallback;
  }
  if (!raw || typeof raw !== 'object') return fallback;
  const data = raw as Record<string, unknown>;
  const storedBindings =
    data.bindings && typeof data.bindings === 'object'
      ? (data.bindings as Record<string, unknown>)
      : {};

  return {
    instrument: INSTRUMENT_IDS.has(data.instrument as InstrumentId)
      ? (data.instrument as InstrumentId)
      : fallback.instrument,
    keyId: isMajorKeyId(data.keyId) ? data.keyId : fallback.keyId,
    sustain: typeof data.sustain === 'boolean' ? data.sustain : fallback.sustain,
    octaveUp: typeof data.octaveUp === 'boolean' ? data.octaveUp : fallback.octaveUp,
    layout: data.layout === '22' || data.layout === '15' ? data.layout : fallback.layout,
    bindings: {
      '22': normalizeBindings('22', storedBindings['22']),
      '15': normalizeBindings('15', storedBindings['15']),
    },
  };
}

export function saveSettings(
  settings: AppSettings,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 隐私模式或存储已满时静默失败，演奏本身不受影响
  }
}

export function isLayoutId(value: unknown): value is LayoutId {
  return value === '22' || value === '15';
}

export function layoutNoteCount(layout: LayoutId): number {
  return LAYOUTS[layout].keyCount;
}
