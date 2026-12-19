// `Actor` is what every view moves: its animation switching is checked here with a stand-in for
// the Phaser sprite (Phaser itself needs a browser).
import { describe, expect, it, vi } from 'vitest';
import { Actor } from './scene-base';

vi.mock('phaser', () => ({ default: { Scene: Object } }));

/** A sprite that behaves like Phaser's: a playing animation keeps overwriting the frame. */
function fakeScene(): { scene: never; playing: () => string | null; frame: () => string } {
  let playing: string | null = null;
  let frame = '';
  const sprite = {
    anims: {
      get isPlaying() {
        return playing !== null;
      },
      stop() {
        playing = null;
      },
    },
    play(key: string) {
      playing = key;
    },
    setFrame(name: string) {
      frame = name;
    },
    setOrigin() {
      return sprite;
    },
  };
  return {
    scene: { add: { sprite: () => sprite } } as never,
    playing: () => playing,
    frame: () => frame,
  };
}

describe('actor', () => {
  it('stops the running animation when it switches to a single frame', () => {
    const fake = fakeScene();
    const kettle = new Actor(fake.scene, 'kettle', 'rattle');
    expect(fake.playing()).toBe('kettle/rattle');
    kettle.play('still');
    expect(fake.playing()).toBeNull();
    expect(fake.frame()).toBe('still/0');
    kettle.play('rattle');
    expect(fake.playing()).toBe('kettle/rattle');
  });

  it('holds one frame of an animation still', () => {
    const fake = fakeScene();
    const cook = new Actor(fake.scene, 'cook', 'idle');
    cook.show('sweep', 2);
    expect(fake.playing()).toBeNull();
    expect(fake.frame()).toBe('sweep/2');
    cook.play('idle');
    expect(fake.playing()).toBe('cook/idle');
  });
});
