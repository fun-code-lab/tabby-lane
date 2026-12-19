import { describe, expect, it } from 'vitest';
import { createGameAudio } from './game-audio';
import { createAudioOutput, type Synth } from './output';

/** Enough of Web Audio to see what is created, started and stopped. */
function fakeSynth() {
  const log = { loads: 0, started: [] as number[], stopped: 0, gains: [] as { value: number }[] };
  const context = {
    state: 'suspended' as AudioContextState,
    currentTime: 0,
    destination: {},
    resume() {
      context.state = 'running';
      return Promise.resolve();
    },
    suspend() {
      context.state = 'suspended';
      return Promise.resolve();
    },
    createGain() {
      const gain = { value: 1 };
      log.gains.push(gain);
      return { gain, connect: () => undefined };
    },
    createBuffer: (_channels: number, length: number, rate: number) => ({
      duration: length / rate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => ({
      connect: () => undefined,
      start: (when: number) => log.started.push(when),
      stop: () => (log.stopped += 1),
    }),
  };
  const synth: Synth = {
    sampleRate: 100,
    audioContext: context as unknown as AudioContext,
    buildSamples: () => new Float32Array(50),
  };
  const load = (): Promise<Synth> => {
    log.loads += 1;
    return Promise.resolve(synth);
  };
  return { log, context, load };
}

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

describe('audio output', () => {
  it('creates nothing and plays nothing before the first gesture', async () => {
    const { log, load } = fakeSynth();
    const target = new EventTarget();
    const audio = createGameAudio(target as unknown as Window, createAudioOutput(load));
    audio.setVolumes(50, 100);
    audio.play('jump');
    audio.update({ kind: 'street' });
    await settle();
    expect(log.loads).toBe(0);
    expect(audio.summary().context).toBe('none');

    target.dispatchEvent(new Event('keydown'));
    target.dispatchEvent(new Event('pointerdown'));
    await settle();
    expect(log.loads).toBe(1);
    expect(audio.summary().context).toBe('running');
    expect(log.gains.map((g) => g.value)).toEqual([0.15, 0.3]);
    audio.play('jump');
    expect(log.started).toEqual([0]);
  });

  it('plays the music of the moment, slows it under tension and stops it', async () => {
    const { log, context, load } = fakeSynth();
    const output = createAudioOutput(load);
    const audio = createGameAudio(new EventTarget() as unknown as Window, output);
    output.unlock();
    await settle();

    /** Times at which music starts over ten seconds of frames. */
    const listen = (tension: number): number => {
      audio.update({ kind: 'silence' });
      log.started.length = 0;
      for (let frame = 0; frame < 600; frame++) {
        context.currentTime += 1 / 60;
        audio.update({ kind: 'minigame', verb: 'sneak', tension });
      }
      return new Set(log.started).size;
    };
    const calm = listen(0.5);
    expect(audio.summary().song).toBe('stealth');
    const tense = listen(0.6);
    expect(tense / calm).toBeCloseTo(0.75, 1);

    const stopped = log.stopped;
    audio.update({ kind: 'street' });
    expect(audio.summary().song).toBe('street-day');
    expect(log.stopped).toBeGreaterThan(stopped);

    audio.suspend();
    log.started.length = 0;
    audio.update({ kind: 'street' });
    audio.play('jump');
    expect(log.started).toEqual([]);
    audio.resume();
    expect(audio.summary().context).toBe('running');
  });
});
