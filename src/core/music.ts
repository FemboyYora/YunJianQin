export type InstrumentId = 'piano' | 'harp';
export type LayoutId = '22' | '15';
export type MajorKeyId =
  | 'C'
  | 'Db'
  | 'D'
  | 'Eb'
  | 'E'
  | 'F'
  | 'Gb'
  | 'G'
  | 'Ab'
  | 'A'
  | 'Bb'
  | 'B';

export type GlyphKind = 'both' | 'diamond' | 'circle';

export interface InstrumentDef {
  id: InstrumentId;
  name: string;
  en: string;
  hint: string;
}

export const INSTRUMENTS: InstrumentDef[] = [
  { id: 'piano', name: '钢琴', en: 'Piano', hint: '清澈温润' },
  { id: 'harp', name: '竖琴', en: 'Harp', hint: '流光空灵' },
];

export const LAYOUTS: Record<
  LayoutId,
  { id: LayoutId; keyCount: number; columns: number; title: string; summary: string }
> = {
  '22': { id: '22', keyCount: 22, columns: 5, title: '22 键', summary: '3 个八度 + 高音 Do' },
  '15': { id: '15', keyCount: 15, columns: 5, title: '15 键', summary: '2 个八度 + 高音 Do' },
};

/** 自然大调音阶：全 - 全 - 半 - 全 - 全 - 全 - 半 */
export const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11] as const;

/** 光遇式琴键图形：Do 为菱+圆，Re 菱，Mi 圆，Fa 菱，Sol 圆，La 圆，Si 菱 */
export const GLYPHS_BY_DEGREE: GlyphKind[] = [
  'both',
  'diamond',
  'circle',
  'diamond',
  'circle',
  'circle',
  'diamond',
];

export interface MajorKeyDef {
  id: MajorKeyId;
  /** 主音在十二平均律中的音级（C = 0） */
  tonicPc: number;
  /** 根音显示，如 D♭ */
  label: string;
  /** 音阶内七个音的正确拼写，如 D♭ E♭ F G♭ A♭ B♭ C */
  scale: [string, string, string, string, string, string, string];
}

export const MAJOR_KEYS: MajorKeyDef[] = [
  { id: 'C', tonicPc: 0, label: 'C', scale: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] },
  { id: 'Db', tonicPc: 1, label: 'D♭', scale: ['D♭', 'E♭', 'F', 'G♭', 'A♭', 'B♭', 'C'] },
  { id: 'D', tonicPc: 2, label: 'D', scale: ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯'] },
  { id: 'Eb', tonicPc: 3, label: 'E♭', scale: ['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D'] },
  { id: 'E', tonicPc: 4, label: 'E', scale: ['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯'] },
  { id: 'F', tonicPc: 5, label: 'F', scale: ['F', 'G', 'A', 'B♭', 'C', 'D', 'E'] },
  { id: 'Gb', tonicPc: 6, label: 'G♭', scale: ['G♭', 'A♭', 'B♭', 'C♭', 'D♭', 'E♭', 'F'] },
  { id: 'G', tonicPc: 7, label: 'G', scale: ['G', 'A', 'B', 'C', 'D', 'E', 'F♯'] },
  { id: 'Ab', tonicPc: 8, label: 'A♭', scale: ['A♭', 'B♭', 'C', 'D♭', 'E♭', 'F', 'G'] },
  { id: 'A', tonicPc: 9, label: 'A', scale: ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯'] },
  { id: 'Bb', tonicPc: 10, label: 'B♭', scale: ['B♭', 'C', 'D', 'E♭', 'F', 'G', 'A'] },
  { id: 'B', tonicPc: 11, label: 'B', scale: ['B', 'C♯', 'D♯', 'E', 'F♯', 'G♯', 'A♯'] },
];

const KEY_LOOKUP = new Map(MAJOR_KEYS.map((k) => [k.id, k]));

export function getMajorKey(id: MajorKeyId): MajorKeyDef {
  const key = KEY_LOOKUP.get(id);
  if (!key) throw new Error(`Unknown major key: ${id}`);
  return key;
}

export function isMajorKeyId(value: unknown): value is MajorKeyId {
  return typeof value === 'string' && KEY_LOOKUP.has(value as MajorKeyId);
}

/**
 * 各键盘的基准音高（当前调主音在第一组的实际音高，科学音高记法）：
 * - 22 键：从 C3（MIDI 48）开始，C 大调范围 C3..C6（48..84），升八度后 C4..C7。
 * - 15 键：从 C4（MIDI 60）开始，C 大调范围 C4..C6（60..84），升八度后 C5..C7。
 * 其余调性按主音在十二平均律中的位置整体平移（如 B 大调 22 键为 B3..B6）。
 */
export const BASE_MIDI_BY_LAYOUT: Record<LayoutId, number> = { '22': 48, '15': 60 };

/** 某个键盘布局的最低基准音高（C 大调第一组 Do 的 MIDI 值） */
export function baseMidiFor(layout: LayoutId): number {
  return BASE_MIDI_BY_LAYOUT[layout];
}

export interface RelativeNote {
  /** 在当前键盘中的序号，0 为最低音 */
  index: number;
  /** 自然大调音级 0..6（do..si） */
  degree: number;
  /** 相对组号，从 1 开始（界面换绑页显示的 C1、C2…） */
  octave: number;
  /** 当前调性下该音级的音名，如 D♭ */
  label: string;
  /** 光遇式图形 */
  glyph: GlyphKind;
}

export function getRelativeNotes(keyId: MajorKeyId, count: number): RelativeNote[] {
  const key = getMajorKey(keyId);
  const notes: RelativeNote[] = [];
  for (let index = 0; index < count; index++) {
    const degree = index % 7;
    notes.push({
      index,
      degree,
      octave: Math.floor(index / 7) + 1,
      label: key.scale[degree],
      glyph: GLYPHS_BY_DEGREE[degree],
    });
  }
  return notes;
}

/** 计算某个相对琴键实际发声的 MIDI 音高（layout 决定整套键盘的起始八度） */
export function noteToMidi(
  noteIndex: number,
  keyId: MajorKeyId,
  octaveUp: boolean,
  layout: LayoutId = '22',
): number {
  const key = getMajorKey(keyId);
  const degree = noteIndex % 7;
  const octave = Math.floor(noteIndex / 7);
  return (
    BASE_MIDI_BY_LAYOUT[layout] + key.tonicPc + MAJOR_INTERVALS[degree] + octave * 12 + (octaveUp ? 12 : 0)
  );
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function instrumentName(id: InstrumentId): string {
  return INSTRUMENTS.find((i) => i.id === id)?.name ?? id;
}

/** 把音名拆成字母与变音记号，便于分别排版（D♭ → D + ♭） */
export function splitNoteLabel(label: string): { letter: string; accidental: string } {
  const letter = label.slice(0, 1);
  const accidental = label.slice(1);
  return { letter, accidental };
}

/** 带相对组号下标的 HTML 音名，如 D♭₂（用于换绑列表） */
export function noteOrdinalHtml(label: string, octave: number): string {
  const { letter, accidental } = splitNoteLabel(label);
  const acc = accidental ? `<span class="accidental">${accidental}</span>` : '';
  return `${letter}${acc}<sub>${octave}</sub>`;
}
