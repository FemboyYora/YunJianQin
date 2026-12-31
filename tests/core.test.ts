import { describe, expect, it } from 'vitest';
import {
  GLYPHS_BY_DEGREE,
  INSTRUMENTS,
  LAYOUTS,
  MAJOR_INTERVALS,
  MAJOR_KEYS,
  getMajorKey,
  getRelativeNotes,
  noteOrdinalHtml,
  noteToMidi,
} from '../src/core/music';
import {
  DEFAULT_BINDINGS,
  assignBinding,
  createInverseMap,
  defaultBindingsFor,
  formatKeyLabel,
  isBindableCode,
  normalizeBindings,
} from '../src/core/bindings';
import { STORAGE_KEY, defaultSettings, loadSettings, saveSettings, type StorageLike } from '../src/core/state';
import { formatClock, getPeriodForMinutes, parseTimeParam } from '../src/core/time';

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function spelledPitchClass(note: string): number {
  const letter = note[0];
  const accidental = note.slice(1);
  const accidentalOffset = [...accidental].reduce((sum, ch) => sum + (ch === '♯' ? 1 : ch === '♭' ? -1 : 0), 0);
  return (((LETTER_PC[letter] + accidentalOffset) % 12) + 12) % 12;
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('自然大调与 12 个调', () => {
  it('包含从 C 大调到 B 大调的 12 个调', () => {
    expect(MAJOR_KEYS.map((k) => k.id)).toEqual([
      'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
    ]);
    expect(getMajorKey('C').scale.join(' ')).toBe('C D E F G A B');
    expect(getMajorKey('Db').scale.join(' ')).toBe('D♭ E♭ F G♭ A♭ B♭ C');
    expect(getMajorKey('A').scale.join(' ')).toBe('A B C♯ D E F♯ G♯');
    expect(getMajorKey('B').scale.join(' ')).toBe('B C♯ D♯ E F♯ G♯ A♯');
  });

  it('每个调都严格符合 全-全-半-全-全-全-半 的音程，且音名拼写正确', () => {
    for (const key of MAJOR_KEYS) {
      expect(key.scale).toHaveLength(7);
      expect(MAJOR_INTERVALS).toEqual([0, 2, 4, 5, 7, 9, 11]);
      key.scale.forEach((note, degree) => {
        expect(spelledPitchClass(note), `${key.id} 大调第 ${degree + 1} 音`).toBe(
          (key.tonicPc + MAJOR_INTERVALS[degree]) % 12,
        );
      });
      // 相邻三度/六度等字母不重复，确保是严格的音阶拼写
      const letters = key.scale.map((n) => n[0]);
      expect(new Set(letters).size).toBe(7);
    }
  });

  it('包含降 C 的 G♭ 大调也拼写正确', () => {
    expect(getMajorKey('Gb').scale).toEqual(['G♭', 'A♭', 'B♭', 'C♭', 'D♭', 'E♭', 'F']);
  });
});

describe('琴键布局与音高', () => {
  it('22 键为 5 行 5 列（末行 2 键），15 键为 3 行 5 列', () => {
    expect(LAYOUTS['22'].keyCount).toBe(22);
    expect(LAYOUTS['22'].columns).toBe(5);
    expect(LAYOUTS['15'].keyCount).toBe(15);
    expect(LAYOUTS['15'].columns).toBe(5);
  });

  it('相对音名按行从左到右、从上到下由低到高排列，图形随音级变化', () => {
    const notes22 = getRelativeNotes('C', 22);
    expect(notes22.map((n) => n.label).join(' ')).toBe(
      'C D E F G A B C D E F G A B C D E F G A B C',
    );
    expect(notes22.map((n) => n.octave).join(',')).toBe(
      '1,1,1,1,1,1,1,2,2,2,2,2,2,2,3,3,3,3,3,3,3,4',
    );
    expect(notes22.map((n) => n.glyph)).toEqual(
      Array.from({ length: 22 }, (_, i) => GLYPHS_BY_DEGREE[i % 7]),
    );
    expect(notes22[21]).toMatchObject({ degree: 0, octave: 4, label: 'C', glyph: 'both' });

    const notes15 = getRelativeNotes('A', 15);
    expect(notes15.map((n) => n.label).join(' ')).toBe('A B C♯ D E F♯ G♯ A B C♯ D E F♯ G♯ A');
    expect(notes15[14]).toMatchObject({ degree: 0, octave: 3, label: 'A' });
  });

  it('C 大调 22 键从 C3 起连续上行到 C6，升八度整体 +12', () => {
    const midis = Array.from({ length: 22 }, (_, i) => noteToMidi(i, 'C', false, '22'));
    expect(midis[0]).toBe(48);
    expect(midis[6]).toBe(59);
    expect(midis[7]).toBe(60);
    expect(midis[13]).toBe(71);
    expect(midis[14]).toBe(72);
    expect(midis[21]).toBe(84);
    expect(midis.slice(1).every((m, i) => m > midis[i])).toBe(true);
    // 默认参数即 22 键
    expect(Array.from({ length: 22 }, (_, i) => noteToMidi(i, 'C', false))).toEqual(midis);
    expect(noteToMidi(0, 'C', true, '22')).toBe(60);
    expect(noteToMidi(21, 'C', true, '22')).toBe(96);
  });

  it('C 大调 15 键从 C4 起连续上行到 C6，升八度整体 +12', () => {
    const midis = Array.from({ length: 15 }, (_, i) => noteToMidi(i, 'C', false, '15'));
    expect(midis[0]).toBe(60);
    expect(midis[6]).toBe(71);
    expect(midis[7]).toBe(72);
    expect(midis[14]).toBe(84);
    expect(midis.slice(1).every((m, i) => m > midis[i])).toBe(true);
    expect(noteToMidi(0, 'C', true, '15')).toBe(72);
    expect(noteToMidi(14, 'C', true, '15')).toBe(96);
    // 22 键比 15 键整体低一个八度：相同相对序号的键相差 12 个半音
    for (let i = 0; i < 15; i++) {
      expect(noteToMidi(i, 'C', false, '22')).toBe(noteToMidi(i, 'C', false, '15') - 12);
    }
  });

  it('移调后音高正确平移（D♭、A、B 大调）', () => {
    // 22 键：D♭3 E♭3 F3 G♭3 A♭3 B♭3 C4 D♭4 = 49 51 53 54 56 58 60 61
    expect(Array.from({ length: 8 }, (_, i) => noteToMidi(i, 'Db', false, '22'))).toEqual([
      49, 51, 53, 54, 56, 58, 60, 61,
    ]);
    // 22 键 A 大调：A3 B3 C♯4 D4 E4 F♯4 G♯4 A4 = 57 59 61 62 64 66 68 69
    expect(Array.from({ length: 8 }, (_, i) => noteToMidi(i, 'A', false, '22'))).toEqual([
      57, 59, 61, 62, 64, 66, 68, 69,
    ]);
    // 15 键 A 大调从 A4 起：A4 B4 C♯5 D5 E5 F♯5 G♯5 A5 = 69..81
    expect(Array.from({ length: 8 }, (_, i) => noteToMidi(i, 'A', false, '15'))).toEqual([
      69, 71, 73, 74, 76, 78, 80, 81,
    ]);
    // 22 键 B 大调：最低 B3(59)，最高 B6(95)；升八度后最高 B7(107)
    expect(noteToMidi(0, 'B', false, '22')).toBe(59);
    expect(noteToMidi(21, 'B', false, '22')).toBe(95);
    expect(noteToMidi(21, 'B', true, '22')).toBe(107);
    expect(noteToMidi(14, 'B', false, '22')).toBe(83);
    // 15 键 B 大调最高 B6(95) 升八度 B7(107)
    expect(noteToMidi(14, 'B', false, '15')).toBe(95);
    expect(noteToMidi(14, 'B', true, '15')).toBe(107);
  });

  it('换绑页音名带相对组号下标', () => {
    expect(noteOrdinalHtml('D♭', 2)).toBe('D<span class="accidental">♭</span><sub>2</sub>');
    expect(noteOrdinalHtml('C', 1)).toBe('C<sub>1</sub>');
  });
});

describe('默认键位与按键换绑', () => {
  it('22 键默认键位与需求完全一致', () => {
    expect(DEFAULT_BINDINGS['22']).toEqual([
      'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyQ', 'KeyW',
      'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF',
      'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'Space',
    ]);
    const map = createInverseMap(DEFAULT_BINDINGS['22']);
    expect(map.get('Digit1')).toBe(0);
    expect(map.get('KeyW')).toBe(6);
    expect(map.get('KeyE')).toBe(7);
    expect(map.get('KeyF')).toBe(13);
    expect(map.get('KeyG')).toBe(14);
    expect(map.get('Space')).toBe(21);
    expect(map.size).toBe(22);
  });

  it('15 键默认键位沿用前 15 个音的顺序', () => {
    expect(DEFAULT_BINDINGS['15']).toHaveLength(15);
    expect(DEFAULT_BINDINGS['15']).toEqual(DEFAULT_BINDINGS['22'].slice(0, 15));
  });

  it('键帽文案友好：空格、数字、字母、方向键、标点', () => {
    expect(formatKeyLabel('Space')).toBe('空格');
    expect(formatKeyLabel('Digit1')).toBe('1');
    expect(formatKeyLabel('KeyQ')).toBe('Q');
    expect(formatKeyLabel('ArrowUp')).toBe('↑');
    expect(formatKeyLabel('Minus')).toBe('-');
    expect(formatKeyLabel('Backspace')).toBe('退格');
    expect(formatKeyLabel('Numpad5')).toBe('N5');
    expect(formatKeyLabel('')).toBe('—');
  });

  it('Esc、F5、F11、纯修饰键不能绑定', () => {
    for (const code of ['Escape', 'F5', 'F11', 'F12', 'ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft', 'CapsLock', '']) {
      expect(isBindableCode(code), code).toBe(false);
    }
    for (const code of ['Space', 'Digit1', 'KeyQ', 'ArrowUp', 'Minus', 'Tab', 'Enter', 'F6']) {
      expect(isBindableCode(code), code).toBe(true);
    }
  });

  it('换绑到空闲键时直接替换', () => {
    const result = assignBinding(defaultBindingsFor('22'), 0, 'KeyH');
    expect(result.bindings[0]).toBe('KeyH');
    expect(result.oldCode).toBe('Digit1');
    expect(result.swappedIndex).toBeNull();
    expect(new Set(result.bindings).size).toBe(22);
  });

  it('换绑到已被占用的键时自动交换，不产生重复', () => {
    const result = assignBinding(defaultBindingsFor('22'), 0, 'KeyE');
    expect(result.bindings[0]).toBe('KeyE');
    expect(result.bindings[7]).toBe('Digit1');
    expect(result.swappedIndex).toBe(7);
    expect(new Set(result.bindings).size).toBe(22);
  });

  it('绑定到自身当前按键时保持不变', () => {
    const before = defaultBindingsFor('15');
    const result = assignBinding(before, 3, before[3]);
    expect(result.bindings).toEqual(before);
    expect(result.swappedIndex).toBeNull();
  });

  it('读取损坏的键位数据时回退默认', () => {
    expect(normalizeBindings('22', null)).toEqual(DEFAULT_BINDINGS['22']);
    expect(normalizeBindings('22', ['KeyQ'])).toEqual(DEFAULT_BINDINGS['22']);
    const duplicated = defaultBindingsFor('15');
    duplicated[1] = duplicated[0];
    expect(normalizeBindings('15', duplicated)).toEqual(DEFAULT_BINDINGS['15']);
    const invalid = defaultBindingsFor('15');
    invalid[0] = 'Escape';
    expect(normalizeBindings('15', invalid)).toEqual(DEFAULT_BINDINGS['15']);
    const valid = defaultBindingsFor('15');
    valid[0] = 'KeyH';
    expect(normalizeBindings('15', valid)).toEqual(valid);
  });
});

describe('设置持久化', () => {
  it('默认设置：钢琴、C 大调、延音踏板开启、不升八度、22 键', () => {
    const s = defaultSettings();
    expect(s).toMatchObject({
      instrument: 'piano',
      keyId: 'C',
      sustain: true,
      octaveUp: false,
      layout: '22',
    });
    expect(s.bindings['22']).toEqual(DEFAULT_BINDINGS['22']);
    expect(s.bindings['15']).toEqual(DEFAULT_BINDINGS['15']);
  });

  it('保存后可以完整读回，损坏字段单独回退', () => {
    const storage = memoryStorage();
    const custom = defaultSettings();
    custom.instrument = 'harp';
    custom.keyId = 'A';
    custom.sustain = false;
    custom.octaveUp = true;
    custom.layout = '15';
    custom.bindings['15'] = ['KeyH', ...defaultBindingsFor('15').slice(1)];
    saveSettings(custom, storage);
    expect(loadSettings(storage)).toEqual(custom);

    const corrupted = { ...JSON.parse(storage.data[STORAGE_KEY]), keyId: 'H', sustain: 'yes', layout: '88' };
    storage.data[STORAGE_KEY] = JSON.stringify(corrupted);
    const loaded = loadSettings(storage);
    expect(loaded.keyId).toBe('C');
    expect(loaded.sustain).toBe(true);
    expect(loaded.layout).toBe('22');
    // 未损坏的字段仍保留
    expect(loaded.instrument).toBe('harp');
    expect(loaded.octaveUp).toBe(true);
    expect(loaded.bindings['15'][0]).toBe('KeyH');
  });

  it('已下架的乐器音色（吉他、小提琴）读取时回退为默认的钢琴', () => {
    expect(INSTRUMENTS.map((i) => i.id)).toEqual(['piano', 'harp']);
    for (const legacy of ['guitar', 'violin']) {
      const storage = memoryStorage({
        [STORAGE_KEY]: JSON.stringify({ ...defaultSettings(), instrument: legacy, keyId: 'A' }),
      });
      const loaded = loadSettings(storage);
      expect(loaded.instrument).toBe('piano');
      expect(loaded.keyId).toBe('A');
    }
  });

  it('没有存储或 JSON 非法时返回默认设置', () => {
    expect(loadSettings(memoryStorage())).toEqual(defaultSettings());
    expect(loadSettings(memoryStorage({ [STORAGE_KEY]: '{bad json' }))).toEqual(defaultSettings());
    expect(loadSettings(null)).toEqual(defaultSettings());
  });
});

describe('时段划分与时间参数', () => {
  it('六个时段边界正确', () => {
    expect(getPeriodForMinutes(0).id).toBe('lateNight');
    expect(getPeriodForMinutes(4 * 60 + 59).id).toBe('lateNight');
    expect(getPeriodForMinutes(5 * 60).id).toBe('dawn');
    expect(getPeriodForMinutes(7 * 60 + 59).id).toBe('dawn');
    expect(getPeriodForMinutes(8 * 60).id).toBe('morning');
    expect(getPeriodForMinutes(12 * 60).id).toBe('afternoon');
    expect(getPeriodForMinutes(17 * 60).id).toBe('dusk');
    expect(getPeriodForMinutes(20 * 60).id).toBe('evening');
    expect(getPeriodForMinutes(23 * 60 + 59).id).toBe('evening');
  });

  it('时钟格式化与 ?time= 解析', () => {
    expect(formatClock(3 * 60 + 5)).toBe('03:05');
    expect(formatClock(18 * 60 + 30)).toBe('18:30');
    expect(parseTimeParam('06:30')).toBe(390);
    expect(parseTimeParam('18:05')).toBe(1085);
    expect(parseTimeParam('24:00')).toBeNull();
    expect(parseTimeParam('12:60')).toBeNull();
    expect(parseTimeParam('abc')).toBeNull();
    expect(parseTimeParam(null)).toBeNull();
  });
});
