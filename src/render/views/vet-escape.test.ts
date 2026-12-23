import { describe, expect, it } from 'vitest';
import { vetEscapeBot } from '../../../tests/support/bots/vet-escape';
import { playBot } from '../../../tests/support/ladder';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  BOX_SIZE,
  createVetEscape,
  SHELVES,
  STOREROOM_W,
  vetEscape,
  VET_ESCAPE_EVENT_TYPES,
  WAITING_W,
  type FallingBox,
  type VetEscapeState,
  type Watcher,
} from '../../core/minigames/vet-escape';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  boxLook,
  catLook,
  copiesFor,
  cueFor,
  isHidden,
  sectionMarks,
  turnProgress,
  turningTo,
  vetLook,
  VET_ESCAPE_CUES,
  watcherLook,
  worldWidthOf,
} from './vet-escape';

const fresh = (difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal', seed = 1) =>
  createVetEscape(seed, difficulty);

const watcher = (state: VetEscapeState, id: Watcher['id']): Watcher => {
  if (state.room.kind !== 'waiting') throw new Error('not in the waiting room');
  const found = state.room.watchers.find((w) => w.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found;
};

describe('vet escape view', () => {
  it('is playable: the clinic door no longer says "Coming soon"', () => {
    expect(hasView('vet-escape')).toBe(true);
    expect(isPlayable('vet-escape')).toBe(true);
  });

  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = VET_ESCAPE_EVENT_TYPES.map((type) => ({ type }));
    for (const status of ['cleared', 'failed', 'quit']) {
      events.push({ type: 'attemptEnded', status } as SimEvent);
    }
    for (const event of events) {
      const found = cueFor(event);
      const what = JSON.stringify(event);
      expect(found, what).not.toBeNull();
      expect((found?.effects.length ?? 0) > 0 || found?.sound != null, what).toBe(true);
      for (const effect of found?.effects ?? []) expect(EFFECT_CUES).toContain(effect);
    }
    for (const type of Object.keys(VET_ESCAPE_CUES)) expect(VET_ESCAPE_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // A box's wobble is seen and heard before it falls; being caught shakes the screen.
    expect(VET_ESCAPE_CUES.boxWobble.effects).toContain('exclaim');
    expect(VET_ESCAPE_CUES.boxWobble.sound).not.toBeNull();
    expect(VET_ESCAPE_CUES.caught.effects).toContain('shake');
    expect(VET_ESCAPE_CUES.turnStart.sound).not.toBeNull();
  });

  it('every event a real run emits has a cue', () => {
    const seen = new Set<string>();
    for (const [skill, difficulty, seed] of [
      ['perfect', 'normal', 2],
      ['reasonable', 'challenge', 5],
    ] as const) {
      const { inputs } = playBot(vetEscape, vetEscapeBot, skill, difficulty, seed);
      const attempt = createAttempt(vetEscape, difficulty, seed);
      for (const input of inputs) {
        for (const event of stepAttempt(attempt, input)) {
          seen.add(event.type);
          expect(cueFor(event), event.type).not.toBeNull();
        }
      }
    }
    for (const type of ['turnStart', 'hid', 'boxWobble', 'boxFall', 'doorReached', 'escaped']) {
      expect(seen.has(type), type).toBe(true);
    }
  }, 60_000);

  it('marks the rooms behind, the one the cat is in and the ones ahead', () => {
    const s = fresh();
    expect(sectionMarks(s)).toEqual(['now', 'next', 'next']);
    s.section = 1;
    expect(sectionMarks(s)).toEqual(['done', 'now', 'next']);
    s.phase = 'cleared';
    expect(sectionMarks(s)).toEqual(['done', 'done', 'done']);
  });

  it('draws a watcher by what it does: a turn is fluffed up, a caught look is shown', () => {
    const s = fresh();
    const parrot = watcher(s, 'parrot');
    parrot.action = 'look';
    expect(watcherLook(parrot, s).anim).toBe('look');
    parrot.action = 'turn';
    expect(watcherLook(parrot, s).anim).toBe('turn');
    const receptionist = watcher(s, 'receptionist');
    receptionist.action = 'look';
    expect(watcherLook(receptionist, s).anim).toBe('idle');
    s.phase = 'caught';
    s.caughtBy = 'receptionist';
    expect(watcherLook(receptionist, s).anim).toBe('caught');
    // The rabbit never turns: it always faces the way its carrier opens.
    const rabbit = watcher(s, 'rabbit');
    for (const action of ['doze', 'stir', 'look'] as const) {
      rabbit.action = action;
      expect(watcherLook(rabbit, s).facing).toBe(-1);
    }
    rabbit.action = 'doze';
    expect(watcherLook(rabbit, s).anim).toBe('doze');
    rabbit.action = 'stir';
    expect(watcherLook(rabbit, s).anim).toBe('stir');
  });

  it('shows a turn coming: the way it will look and how far its telegraph has run', () => {
    const s = fresh();
    const parrot = watcher(s, 'parrot');
    parrot.action = 'look';
    expect(turningTo(parrot)).toBeNull();
    expect(turnProgress(parrot)).toBeNull();
    parrot.action = 'turn';
    parrot.facing = 1;
    expect(turningTo(parrot)).toBe(-1);
    parrot.facing = -1;
    expect(turningTo(parrot)).toBe(1);
    parrot.phaseStep = 0;
    parrot.phaseLength = 100;
    const early = turnProgress(parrot) ?? -1;
    parrot.phaseStep = 99;
    const late = turnProgress(parrot) ?? -1;
    expect(early).toBeGreaterThanOrEqual(0);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(1);
  });

  it('draws a box by its phase: still, wobbling with a warning, falling, lying', () => {
    const shelf = SHELVES.find((x) => x.id === 'a');
    expect(shelf).toBeDefined();
    const box = (phase: FallingBox['phase'], y: number): FallingBox =>
      ({ shelf: 'a', phase, y }) as unknown as FallingBox;
    expect(boxLook(box('idle', 0))).toMatchObject({ anim: 'still', warning: false });
    expect(boxLook(box('wobble', 0))).toMatchObject({ anim: 'wobble', warning: true });
    const falling = boxLook(box('falling', 120));
    expect(falling).toMatchObject({ anim: 'fall', warning: false });
    expect(falling.bottom).toBe(120 + BOX_SIZE);
    const lying = boxLook(box('lying', 0));
    expect(lying.anim).toBe('lie');
    expect(lying.bottom).toBe(shelf?.top);
  });

  it('draws the cat: walking, riding in the corridor, startled when caught, cheering when out', () => {
    const s = fresh();
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat', anim: s.cat.anim });
    expect(catLook(s, 'failed')).toEqual({ sheet: 'cat', anim: 'fail' });
    expect(catLook(s, 'cleared')).toEqual({ sheet: 'cat', anim: 'cheer' });
    s.phase = 'caught';
    expect(catLook(s, 'running').anim).toBe('fail');
    s.phase = 'cleared';
    expect(catLook(s, 'running').anim).toBe('cheer');
  });

  it('puts the cat on the trolley in the corridor', () => {
    const { inputs } = playBot(vetEscape, vetEscapeBot, 'perfect', 'normal', 2);
    const attempt = createAttempt(vetEscape, 'normal', 2);
    let rode = false;
    for (const input of inputs) {
      stepAttempt(attempt, input);
      if (attempt.state.room.kind === 'corridor' && attempt.state.phase === 'play') {
        expect(catLook(attempt.state, 'running').sheet).toBe('cat-ride');
        rode = true;
        break;
      }
    }
    expect(rode).toBe(true);
  });

  it('hides the cat only behind cover in the waiting room', () => {
    const s = fresh();
    if (s.room.kind !== 'waiting') throw new Error('starts in the waiting room');
    s.room.cover = 'exposed';
    expect(isHidden(s)).toBe(false);
    s.room.cover = 'hidden';
    expect(isHidden(s)).toBe(true);
    s.phase = 'caught';
    expect(isHidden(s)).toBe(false);
  });

  it('shows the vet at the exam-room door once the cat is far, and pointing when it is caught', () => {
    const s = fresh();
    expect(vetLook(s, 0).visible).toBe(false);
    s.cat.body.x = 400;
    const away = vetLook(s, 0);
    expect(away.visible).toBe(true);
    expect(away.anim).toBe('idle');
    s.phase = 'caught';
    expect(vetLook(s, 0).anim).toBe('caught');
  });

  it('sizes each room: the camera moves within its width, a corridor is longer than a screen', () => {
    const s = fresh();
    expect(worldWidthOf(s)).toBe(WAITING_W);
    expect(STOREROOM_W).toBeLessThan(WAITING_W);
    expect(copiesFor(480, 0.5)).toBeGreaterThanOrEqual(2);
    expect(copiesFor(4000, 0.5)).toBeGreaterThan(copiesFor(480, 0.5));
    expect(copiesFor(4000, 1)).toBeGreaterThan(copiesFor(4000, 0.5));
  });
});
