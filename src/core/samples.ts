import type { InstrumentId } from './music';

export interface SampleAnchor {
  /** 采样本身的 MIDI 音高 */
  midi: number;
  /** 打包后的音频 URL（单文件构建中为内联 data URL） */
  url: string;
}

/**
 * Vite 会把 assets/audio 下所有采样收进构建：
 * 开发时按 URL 懒加载，单文件构建时内联为 data URL，离线双击也能发声。
 */
const audioModules = import.meta.glob('../assets/audio/*/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const anchors: Record<InstrumentId, SampleAnchor[]> = {
  piano: [],
  harp: [],
};

for (const [path, url] of Object.entries(audioModules)) {
  const match = /\/audio\/(piano|harp)\/(\d+)\.mp3$/.exec(path);
  if (!match) continue;
  const instrument = match[1] as InstrumentId;
  anchors[instrument].push({ midi: Number(match[2]), url });
}

for (const list of Object.values(anchors)) {
  list.sort((a, b) => a.midi - b.midi);
}

export const SAMPLE_ANCHORS: Record<InstrumentId, SampleAnchor[]> = anchors;
