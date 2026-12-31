import { INSTRUMENTS, midiToFrequency, type InstrumentId } from './music';
import { SAMPLE_ANCHORS } from './samples';

export type InstrumentLoadState = 'idle' | 'loading' | 'ready' | 'error';

interface LoadedSample {
  anchorMidi: number;
  buffer: AudioBuffer;
  /** 解码时根据 RMS 算出的归一化系数，让不同音色的响度接近 */
  normGain: number;
}

interface Voice {
  id: number;
  gain: GainNode;
  /** 用于结束时停止的音频节点 */
  sources: AudioScheduledSourceNode[];
  instrument: InstrumentId;
  midi: number;
  state: 'held' | 'released' | 'stopping';
  peak: number;
  isFallback: boolean;
}

/** 各乐器的响度修整 */
const INSTRUMENT_TRIM: Record<InstrumentId, number> = {
  piano: 1.0,
  harp: 1.0,
};

/** 松开琴键且未开踏板时的制音时间（秒） */
const DAMP_TIME: Record<InstrumentId, number> = {
  piano: 0.34,
  harp: 0.42,
};

/** 起音时间（秒），避免爆音 */
const ATTACK_TIME: Record<InstrumentId, number> = {
  piano: 0.004,
  harp: 0.006,
};

/**
 * 踩住踏板松键后的余音：先短暂保持（让连奏不断开），再按指数衰减淡出。
 * hold 为保持时间（秒），fade 为衰减时间常数（秒）；约 4.4 个时间常数后完全静音。
 * 比起让采样自然响完（低音可长达 8–11 秒），这样快曲时旧音不会越叠越糊。
 */
const SUSTAIN_HOLD: Record<InstrumentId, number> = {
  piano: 0.18,
  harp: 0.22,
};

const SUSTAIN_FADE: Record<InstrumentId, number> = {
  piano: 0.38,
  harp: 0.46,
};

const TARGET_RMS = 0.115;
const MAX_VOICES = 56;

function computeNormalization(buffer: AudioBuffer): number {
  let sumSquares = 0;
  let count = 0;
  let peak = 0;
  const channels = Math.min(buffer.numberOfChannels, 2);
  const windowSamples = Math.min(buffer.length, Math.floor(buffer.sampleRate * 2.2));
  const startOffset = Math.min(Math.floor(buffer.sampleRate * 0.015), Math.floor(windowSamples * 0.1));

  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < windowSamples; i += 3) {
      const value = data[i];
      if (i >= startOffset) {
        sumSquares += value * value;
        count++;
      }
    }
    for (let i = 0; i < buffer.length; i += 11) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }
  // 逐点抽样后仍补一遍峰值，避免漏掉瞬态
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < Math.min(buffer.length, buffer.sampleRate * 3); i += 2) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }

  const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
  if (rms < 1e-5 || peak < 1e-5) return 0.8;
  const rmsGain = TARGET_RMS / rms;
  const peakGain = 0.92 / peak;
  return Math.min(rmsGain, peakGain);
}

function makeImpulseResponse(ctx: AudioContext, seconds = 2.7, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // 轻微低通的噪声，听感更暖、更像远处山谷的回响
      const white = Math.random() * 2 - 1;
      last = last * 0.62 + white * 0.38;
      const fadeIn = Math.min(1, i / (rate * 0.012));
      data[i] = last * Math.pow(1 - t, decay) * fadeIn * 0.9;
    }
  }
  return buffer;
}

/**
 * 乐器采样播放引擎：
 * - 以 Web Audio 解码后的真实采样为声源，按最近锚点音高微调播放速率
 * - 支持复音、延音踏板（松开后余音短暂保持并渐隐收尽 / 关踏板立刻制音）
 * - 带一层很轻的山谷混响和限幅，保证多键和弦不破音
 * - 采样异常时退化到内置合成音，保证仍能演奏
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;

  private instrument: InstrumentId;
  private sustain: boolean;

  private samples: Partial<Record<InstrumentId, Map<number, LoadedSample>>> = {};
  private loadPromises: Partial<Record<InstrumentId, Promise<void>>> = {};
  private loadStates: Record<InstrumentId, InstrumentLoadState> = {
    piano: 'idle',
    harp: 'idle',
  };

  private voices = new Map<number, Voice>();
  private nextVoiceId = 1;

  /** 音色加载状态变化时通知界面 */
  onLoadStateChange: ((instrument: InstrumentId, state: InstrumentLoadState) => void) | null = null;
  /** 采样加载失败时通知界面（随后会使用合成音兜底） */
  onSampleError: ((instrument: InstrumentId) => void) | null = null;
  /** 上下文恢复（首次手势后）通知 */
  onUnlocked: (() => void) | null = null;

  constructor(initialInstrument: InstrumentId = 'piano', sustain = true) {
    this.instrument = initialInstrument;
    this.sustain = sustain;
    this.initContext();
  }

  private initContext(): void {
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;

      const ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.86;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 22;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.24;

      const bus = ctx.createGain();
      bus.gain.value = 1;

      // 山谷混响支路
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.2;
      const convolver = ctx.createConvolver();
      convolver.buffer = makeImpulseResponse(ctx, 2.7, 2.6);
      const wetTone = ctx.createBiquadFilter();
      wetTone.type = 'lowpass';
      wetTone.frequency.value = 4600;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.72;

      bus.connect(master);
      bus.connect(reverbSend);
      reverbSend.connect(convolver);
      convolver.connect(wetTone);
      wetTone.connect(wetGain);
      wetGain.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.bus = bus;
    } catch {
      this.ctx = null;
    }
  }

  /** 必须在用户手势中调用；若上下文已在运行则无副作用 */
  async unlock(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      try {
        await ctx.resume();
        this.onUnlocked?.();
      } catch {
        // 浏览器仍拒绝时保持挂起，下一次手势会再尝试
      }
    } else if (ctx.state === 'running') {
      this.onUnlocked?.();
    }
  }

  get contextState(): AudioContextState | 'unavailable' {
    return this.ctx ? this.ctx.state : 'unavailable';
  }

  getLoadState(instrument: InstrumentId): InstrumentLoadState {
    return this.loadStates[instrument];
  }

  getAllLoadStates(): Record<InstrumentId, InstrumentLoadState> {
    return { ...this.loadStates };
  }

  private setLoadState(instrument: InstrumentId, state: InstrumentLoadState): void {
    this.loadStates[instrument] = state;
    this.onLoadStateChange?.(instrument, state);
  }

  /** 先生成当前乐器，再在后台把其余音色备好，切音色时几乎无等待 */
  preload(priority?: InstrumentId): void {
    const first = priority ?? this.instrument;
    void this.ensureInstrument(first).finally(() => {
      window.setTimeout(() => {
        void (async () => {
          for (const { id } of INSTRUMENTS) {
            if (id === first) continue;
            try {
              await this.ensureInstrument(id);
            } catch {
              // 错误状态已通过回调通知，继续加载其余音色
            }
          }
        })();
      }, 350);
    });
  }

  ensureInstrument(instrument: InstrumentId): Promise<void> {
    if (this.samples[instrument]) return Promise.resolve();
    const pending = this.loadPromises[instrument];
    if (pending) return pending;

    const ctx = this.ctx;
    if (!ctx) {
      this.setLoadState(instrument, 'error');
      return Promise.reject(new Error('Web Audio API 不可用'));
    }

    this.setLoadState(instrument, 'loading');
    const promise = (async () => {
      const anchors = SAMPLE_ANCHORS[instrument];
      if (!anchors.length) throw new Error(`没有可用的 ${instrument} 采样`);
      const loaded = new Map<number, LoadedSample>();

      await Promise.all(
        anchors.map(async (anchor) => {
          const response = await fetch(anchor.url);
          if (!response.ok) throw new Error(`采样加载失败：${anchor.url}`);
          let arrayBuffer = await response.arrayBuffer();
          // decodeAudioData 会转移 buffer 所有权，因此复制一份更稳妥
          arrayBuffer = arrayBuffer.slice(0);
          const buffer = await ctx.decodeAudioData(arrayBuffer);
          loaded.set(anchor.midi, {
            anchorMidi: anchor.midi,
            buffer,
            normGain: computeNormalization(buffer),
          });
        }),
      );

      this.samples[instrument] = loaded;
      this.setLoadState(instrument, 'ready');
    })();

    this.loadPromises[instrument] = promise;
    promise.catch(() => {
      delete this.loadPromises[instrument];
      delete this.samples[instrument];
      this.setLoadState(instrument, 'error');
      this.onSampleError?.(instrument);
    });
    return promise;
  }

  setInstrument(instrument: InstrumentId): void {
    if (instrument === this.instrument) return;
    this.instrument = instrument;
    this.dampAll(0.16);
    void this.ensureInstrument(instrument).catch(() => {
      // 回调里已提示；演奏时会自动使用合成音兜底
    });
  }

  getInstrument(): InstrumentId {
    return this.instrument;
  }

  /** 切换延音踏板；关掉时把“已松键但仍在延音”的音收住，仍按住的音不受影响 */
  setSustain(on: boolean): void {
    if (on === this.sustain) return;
    this.sustain = on;
    if (!on) {
      for (const voice of [...this.voices.values()]) {
        if (voice.state === 'released') this.dampVoice(voice, 0.3);
      }
    }
  }

  getSustain(): boolean {
    return this.sustain;
  }

  /**
   * 弹响一个音。返回声部 id；若等待加载期间乐器被切换则返回 null。
   * expectedInstrument 用于避免异步加载后把旧乐器的音弹到新乐器上。
   */
  async noteOn(midi: number, expectedInstrument: InstrumentId = this.instrument): Promise<number | null> {
    if (!this.ctx) return null;
    await this.unlock();
    if (expectedInstrument !== this.instrument) return null;
    // 已经确认加载失败的音色不再每次按键都重试网络请求，直接走合成音兜底
    if (this.loadStates[expectedInstrument] === 'error' && !this.samples[expectedInstrument]) {
      return this.startFallbackVoice(midi, expectedInstrument);
    }

    try {
      await this.ensureInstrument(expectedInstrument);
    } catch {
      if (expectedInstrument !== this.instrument) return null;
      return this.startFallbackVoice(midi, expectedInstrument);
    }
    if (expectedInstrument !== this.instrument) return null;

    const samples = this.samples[expectedInstrument];
    if (!samples || samples.size === 0) return this.startFallbackVoice(midi, expectedInstrument);
    return this.startSampleVoice(midi, expectedInstrument, samples);
  }

  private findSample(
    midi: number,
    samples: Map<number, LoadedSample>,
  ): { sample: LoadedSample; shift: number } | null {
    let best: LoadedSample | null = null;
    let bestCost = Infinity;
    let bestShift = 0;
    for (const sample of samples.values()) {
      const shift = midi - sample.anchorMidi;
      // 同距离时略微偏好向上移调，高音更亮一些
      const cost = Math.abs(shift) - (shift > 0 ? 0.001 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = sample;
        bestShift = shift;
      }
    }
    return best ? { sample: best, shift: bestShift } : null;
  }

  private nextId(): number {
    const id = this.nextVoiceId++;
    if (this.nextVoiceId > Number.MAX_SAFE_INTEGER - 10) this.nextVoiceId = 1;
    return id;
  }

  private trimHighNotes(midi: number): number {
    if (midi <= 104) return 1;
    // 越过常规音域后逐渐收一点音量，避免高音发尖
    return Math.pow(10, (-0.032 * (midi - 104)) / 20);
  }

  private enforceVoiceLimit(): void {
    const overflow = this.voices.size - MAX_VOICES + 1;
    if (overflow <= 0) return;
    let damped = 0;
    // 先收掉已经松键、仅剩余音的声部，再动仍按住的声部
    for (const voice of [...this.voices.values()]) {
      if (damped >= overflow) break;
      if (voice.state === 'released') {
        this.dampVoice(voice, 0.12);
        damped++;
      }
    }
    if (damped < overflow) {
      for (const voice of [...this.voices.values()]) {
        if (damped >= overflow) break;
        if (voice.state === 'held') {
          this.dampVoice(voice, 0.1);
          damped++;
        }
      }
    }
  }

  private startSampleVoice(
    midi: number,
    instrument: InstrumentId,
    samples: Map<number, LoadedSample>,
  ): number | null {
    const ctx = this.ctx;
    const bus = this.bus;
    if (!ctx || !bus) return null;
    const found = this.findSample(midi, samples);
    if (!found) return this.startFallbackVoice(midi, instrument);
    this.enforceVoiceLimit();

    const { sample, shift } = found;
    const now = ctx.currentTime + 0.003;
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = Math.pow(2, shift / 12);

    const gain = ctx.createGain();
    const peak = Math.max(0.03, Math.min(1, sample.normGain * INSTRUMENT_TRIM[instrument] * this.trimHighNotes(midi)));
    const attack = ATTACK_TIME[instrument];
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(attack, sample.buffer.duration * 0.5));

    source.connect(gain);
    gain.connect(bus);
    source.start(now);

    const id = this.nextId();
    const voice: Voice = {
      id,
      gain,
      sources: [source],
      instrument,
      midi,
      state: 'held',
      peak,
      isFallback: false,
    };
    this.voices.set(id, voice);
    source.onended = () => this.disposeVoice(voice);
    return id;
  }

  /** 采样不可用时的兜底音色：简单的加法合成，仍然能弹出准确音高 */
  private startFallbackVoice(midi: number, instrument: InstrumentId): number | null {
    const ctx = this.ctx;
    const bus = this.bus;
    if (!ctx || !bus) return null;
    this.enforceVoiceLimit();

    const now = ctx.currentTime + 0.003;
    const freq = midiToFrequency(midi);
    const gain = ctx.createGain();
    const peak = 0.18 * INSTRUMENT_TRIM[instrument] * this.trimHighNotes(midi);
    const attack = 0.012;
    const decay = instrument === 'piano' ? 3.4 : 2.2;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    const partials: Array<{ ratio: number; gain: number; type: OscillatorType }> =
      instrument === 'piano'
        ? [
            { ratio: 1, gain: 0.68, type: 'triangle' },
            { ratio: 2, gain: 0.22, type: 'sine' },
            { ratio: 3.01, gain: 0.1, type: 'sine' },
          ]
        : [
            { ratio: 1, gain: 0.7, type: 'sine' },
            { ratio: 2, gain: 0.2, type: 'triangle' },
          ];

    const sources: AudioScheduledSourceNode[] = [];
    for (const partial of partials) {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.value = freq * partial.ratio;
      osc.detune.value = 0;
      const pg = ctx.createGain();
      pg.gain.value = partial.gain;
      osc.connect(pg);
      pg.connect(gain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
      sources.push(osc);
    }
    gain.connect(bus);

    const id = this.nextId();
    const voice: Voice = {
      id,
      gain,
      sources,
      instrument,
      midi,
      state: 'held',
      peak,
      isFallback: true,
    };
    this.voices.set(id, voice);
    const last = sources[sources.length - 1];
    last.onended = () => this.disposeVoice(voice);
    return id;
  }

  /** 松开某个声部（琴键抬起或触摸结束） */
  release(voiceId: number | null | undefined): void {
    if (!voiceId) return;
    const voice = this.voices.get(voiceId);
    if (!voice || voice.state !== 'held') return;

    if (!this.sustain) {
      this.dampVoice(voice, voice.isFallback ? 0.22 : DAMP_TIME[voice.instrument]);
      return;
    }

    voice.state = 'released';
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const hold = SUSTAIN_HOLD[voice.instrument];
    const fade = SUSTAIN_FADE[voice.instrument] * (voice.isFallback ? 0.65 : 1);
    const param = voice.gain.gain;
    try {
      // 保持一小段后指数淡出；先取消尚未执行的自动化，避免和起音斜坡冲突
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0.0001, param.value), now);
      param.setTargetAtTime(0, now + hold, fade);
    } catch {
      // 忽略自动化异常，声部仍会在采样结束时自然停止
    }
    const stopAt = now + hold + fade * 4.4 + 0.06;
    this.stopSourcesAt(voice, stopAt);
    // 某些环境 onended 不触发时兜底清理
    window.setTimeout(() => {
      if (this.voices.has(voice.id)) this.disposeVoice(voice);
    }, Math.ceil((stopAt - now) * 1000) + 140);
  }

  private dampVoice(voice: Voice, seconds: number): void {
    if (voice.state === 'stopping') return;
    const ctx = this.ctx;
    if (!ctx) {
      this.disposeVoice(voice);
      return;
    }
    voice.state = 'stopping';
    const now = ctx.currentTime;
    const param = voice.gain.gain;
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0.0001, param.value), now);
      param.setTargetAtTime(0, now, Math.max(0.012, seconds / 3.2));
    } catch {
      try {
        param.value = 0;
      } catch {
        // 忽略
      }
    }
    const stopAt = now + seconds * 1.55 + 0.06;
    this.stopSourcesAt(voice, stopAt);
    // 某些环境 onended 不触发时兜底清理
    window.setTimeout(() => {
      if (this.voices.has(voice.id)) this.disposeVoice(voice);
    }, Math.ceil((stopAt - now) * 1000) + 140);
  }

  private stopSourcesAt(voice: Voice, when: number): void {
    for (const source of voice.sources) {
      try {
        source.stop(when);
      } catch {
        // 已经停止的节点再次 stop 会抛错，忽略即可
      }
    }
  }

  private disposeVoice(voice: Voice): void {
    if (!this.voices.delete(voice.id)) return;
    try {
      voice.gain.disconnect();
    } catch {
      // 忽略
    }
    for (const source of voice.sources) {
      try {
        source.disconnect();
      } catch {
        // 忽略
      }
    }
  }

  /** 立刻（带短淡出）收住所有正在发声的音，用于切换乐器/调性/键盘布局等场景 */
  dampAll(seconds = 0.22): void {
    for (const voice of [...this.voices.values()]) {
      this.dampVoice(voice, seconds);
    }
  }

  getActiveVoiceCount(): number {
    return this.voices.size;
  }

  /** 释放所有 Web Audio 节点（主要用于测试和页面卸载） */
  dispose(): void {
    this.dampAll(0.05);
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) {
      window.setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 260);
    }
  }
}
