// The only file that touches Web Audio (SPEC §6.7): one `AudioContext`, started on the first
// user gesture, with a volume per channel. ZzFX builds the samples. Its module creates the
// context as soon as it is imported, so it is imported only from `unlock`.
import type { ZzfxParams } from './params';

export type Bus = 'music' | 'effects';

export interface AudioOutput {
  /** True when the context exists and sound is coming out. */
  readonly running: boolean;
  /** `none` until the first gesture. */
  readonly state: 'none' | AudioContextState;
  /** The audio clock, in seconds. */
  now(): number;
  /** Schedules a sound at `when` on the audio clock; returns how long it lasts (0: not played). */
  play(params: ZzfxParams, bus: Bus, when: number): number;
  /** Stops the music notes already scheduled. */
  stopMusic(): void;
  /** Volumes 0–100. */
  setVolumes(music: number, effects: number): void;
  /** Call from a user gesture: creates the context, or resumes it. */
  unlock(): void;
  /** Silence while the page is away. */
  suspend(): void;
  resume(): void;
}

export interface Synth {
  readonly sampleRate: number;
  readonly audioContext: AudioContext;
  buildSamples(...parameters: ZzfxParams): Float32Array;
}

/** ZzFX's own master level, kept so that the sounds come out as loud as designed. */
const MASTER = 0.3;

const loadZzfx = async (): Promise<Synth> => (await import('zzfx')).ZZFX;

export function createAudioOutput(load: () => Promise<Synth> = loadZzfx): AudioOutput {
  let synth: Synth | null = null;
  let loading = false;
  let gains: Record<Bus, GainNode> | null = null;
  const volumes: Record<Bus, number> = { music: 60, effects: 80 };
  const buffers = new Map<string, AudioBuffer>();
  const music = new Set<AudioBufferSourceNode>();

  const context = (): AudioContext | null => synth?.audioContext ?? null;

  const applyVolumes = (): void => {
    if (gains === null) return;
    for (const bus of ['music', 'effects'] as const) {
      gains[bus].gain.value = (MASTER * volumes[bus]) / 100;
    }
  };

  const resume = (): void => {
    const ctx = context();
    // Refused without a gesture the browser accepts: the next one tries again.
    if (ctx !== null && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  };

  const start = async (): Promise<void> => {
    const loaded = await load();
    const ctx = loaded.audioContext;
    const gain = (): GainNode => {
      const node = ctx.createGain();
      node.connect(ctx.destination);
      return node;
    };
    gains = { music: gain(), effects: gain() };
    synth = loaded;
    applyVolumes();
    resume();
  };

  const bufferOf = (from: Synth, params: ZzfxParams): AudioBuffer | null => {
    const key = params.join();
    const known = buffers.get(key);
    if (known !== undefined) return known;
    const samples = from.buildSamples(...params);
    if (samples.length === 0) return null;
    const buffer = from.audioContext.createBuffer(1, samples.length, from.sampleRate);
    buffer.getChannelData(0).set(samples);
    buffers.set(key, buffer);
    return buffer;
  };

  return {
    get running() {
      return context()?.state === 'running';
    },
    get state() {
      return context()?.state ?? 'none';
    },
    now: () => context()?.currentTime ?? 0,
    play(params, bus, when) {
      if (synth === null || gains === null) return 0;
      const buffer = bufferOf(synth, params);
      if (buffer === null) return 0;
      const source = synth.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(gains[bus]);
      if (bus === 'music') {
        music.add(source);
        source.onended = () => {
          music.delete(source);
        };
      }
      source.start(when);
      return buffer.duration;
    },
    stopMusic() {
      for (const source of music) source.stop();
      music.clear();
    },
    setVolumes(musicVolume, effects) {
      volumes.music = musicVolume;
      volumes.effects = effects;
      applyVolumes();
    },
    unlock() {
      if (synth !== null) resume();
      else if (!loading) {
        loading = true;
        // No sound is a smaller loss than a broken page: a failed load is retried later.
        void start()
          .catch(() => undefined)
          .finally(() => {
            loading = false;
          });
      }
    },
    suspend() {
      const ctx = context();
      if (ctx?.state === 'running') void ctx.suspend().catch(() => undefined);
    },
    resume,
  };
}
