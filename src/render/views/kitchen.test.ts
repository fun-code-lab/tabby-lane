import { describe, expect, it } from 'vitest';
import { artRegistry } from '../../art';
import { HAZARD_KINDS, KITCHEN_BALANCE } from '../../core/balance/kitchen';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  COOK_X,
  createKitchen,
  FLOOR_Y,
  hazardById,
  hazardDef,
  HAZARDS,
  kitchen,
  KITCHEN_EVENT_TYPES,
  PAN_W,
} from '../../core/minigames/kitchen';
import type { Hazard, HazardPhase } from '../../core/minigames/kitchen';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  broomHeadAt,
  catAnim,
  chainTop,
  cookPose,
  cueFor,
  HAZARD_CUES,
  KITCHEN_CUES,
  PAN_REST,
  PAN_STRIKE,
  panOffset,
  POT_HANG,
  potHeight,
  potShadowSize,
} from './kitchen';

/** A hazard put at step `step` of a phase `length` steps long. */
function at(id: string, phase: HazardPhase, step: number, length: number, cycle = 1): Hazard {
  const h = hazardById(createKitchen(1, 'normal'), id);
  h.phase = phase;
  h.phaseStep = step;
  h.phaseLength = length;
  h.cycle = cycle;
  return h;
}

describe('kitchen view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = [];
    for (const type of KITCHEN_EVENT_TYPES) {
      if (type.startsWith('hazard')) {
        for (const kind of HAZARD_KINDS) events.push({ type, kind } as SimEvent);
      } else events.push({ type });
    }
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
    // A cue exists only for an event that can happen, and an unknown event has none.
    for (const type of [...Object.keys(KITCHEN_CUES), ...Object.keys(HAZARD_CUES)]) {
      expect([...KITCHEN_EVENT_TYPES, 'timeLost']).toContain(type);
    }
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'hazardWarn' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    expect(KITCHEN_CUES.hit.effects).toEqual(expect.arrayContaining(['shake', 'flash', 'puff']));
  });

  it('every event a real attempt emits has a cue', () => {
    const attempt = createAttempt(kitchen, 'relaxed', 2);
    const seen = new Set<string>();
    // Walking right without looking: into the pots.
    for (let i = 0; i < 900; i++) {
      for (const event of stepAttempt(attempt, { ...NO_INPUT, right: true })) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['hazardWarn', 'hazardStrike', 'hazardCalm', 'hit']) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it('shows a pot coming for the whole warning: a growing shadow, then the fall', () => {
    expect(potShadowSize(at('pot1', 'idle', 1, 60))).toBeNull();
    expect(potShadowSize(at('pot1', 'cooldown', 1, 30))).toBeNull();
    const length = KITCHEN_BALANCE.normal.hazards.pot.warnSteps;
    const sizes = Array.from({ length }, (_, i) =>
      potShadowSize(at('pot1', 'warn', i + 1, length)),
    );
    expect(sizes).not.toContain(null);
    expect([...new Set(sizes)]).toEqual(['small', 'medium', 'large']);
    // It hangs where it is until it strikes, then falls to the surface and stays there.
    expect(potHeight(at('pot1', 'warn', length, length))).toBe(POT_HANG);
    expect(potHeight(at('pot1', 'active', 1, 14), 0)).toBe(POT_HANG);
    expect(potHeight(at('pot1', 'active', 8, 14))).toBe(0);
    expect(potHeight(at('pot1', 'cooldown', 1, 30))).toBe(0);
  });

  it('brings a pan in along its arc: outside its box before the strike, through it after', () => {
    for (const cycle of [1, 2]) {
      const rest = panOffset(at('pan1', 'idle', 1, 10, cycle - 1));
      const start = panOffset(at('pan1', 'warn', 1, 24, cycle), 0);
      const end = panOffset(at('pan1', 'warn', 24, 24, cycle));
      // No jump from rest into the swing, and it only comes closer while it warns.
      expect(start).toBe(rest);
      expect(Math.abs(start)).toBe(PAN_REST);
      expect(Math.abs(end)).toBe(PAN_STRIKE);
      expect(Math.sign(end)).toBe(Math.sign(start));
      expect(Math.abs(end)).toBeGreaterThan(PAN_W / 2);
      // While active it crosses the middle; then it goes on out to the other side.
      expect(panOffset(at('pan1', 'active', 9, 18, cycle))).toBeCloseTo(0);
      const out = panOffset(at('pan1', 'cooldown', 24, 24, cycle));
      expect(out).toBe(-start);
      expect(panOffset(at('pan1', 'idle', 1, 12, cycle))).toBe(out);
    }
  });

  it('winds the broom up behind the cook and sweeps it over its whole reach', () => {
    const { broomReach } = KITCHEN_BALANCE.challenge;
    const raised = broomHeadAt(at('broom', 'warn', 22, 22), broomReach);
    expect(raised.x).toBeGreaterThan(COOK_X);
    expect(raised.y).toBeLessThan(FLOOR_Y - 16);
    const xs = Array.from({ length: 26 }, (_, i) =>
      broomHeadAt(at('broom', 'active', i + 1, 26), broomReach),
    ).map((p) => p.x);
    // The left edge of the head (8 px from its middle) reaches the end of the reach.
    expect(Math.min(...xs) - 8).toBe(COOK_X - broomReach);
    expect(cookPose(at('broom', 'idle', 1, 10)).anim).toBe('idle');
    expect(cookPose(at('broom', 'warn', 1, 30))).toEqual({ anim: 'sweep', frame: 0 });
    const active = new Set(
      Array.from({ length: 26 }, (_, i) => cookPose(at('broom', 'active', i + 1, 26)).frame),
    );
    expect([...active].sort()).toEqual([1, 2]);
  });

  it('hangs every chain above what hangs from it', () => {
    for (const def of HAZARDS.filter((h) => h.kind === 'pot' || h.kind === 'pan')) {
      expect(chainTop(def), def.id).toBeLessThan(def.y - POT_HANG);
    }
    // Under a shelf the chain starts at the shelf; with nothing above, at the ceiling.
    expect(chainTop(hazardDef('pot3'))).toBe(92);
    expect(chainTop(hazardDef('pot1'))).toBe(15);
  });

  it('shows the cat knocked about, cheering, or as the rules have it', () => {
    const s = createKitchen(1, 'normal');
    expect(catAnim(s, false)).toBe(s.cat.anim);
    s.stun = 1;
    expect(catAnim(s, false)).toBe('fail');
    s.stun = 0;
    expect(catAnim(s, true)).toBe('fail');
    s.phase = 'cleared';
    expect(catAnim(s, false)).toBe('cheer');
  });

  it('only uses sheets that exist and has a view registered', () => {
    expect(hasView('kitchen')).toBe(true);
    expect(isPlayable('kitchen')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'jumpUp', 'fall', 'land', 'crouch', 'fail', 'cheer']],
      ['cook', ['idle', 'sweep']],
      ['broomHead', ['still']],
      ['pot', ['still', 'shards']],
      ['potShadow', ['small', 'medium', 'large']],
      ['pan', ['still']],
      ['steamJet', ['hiss', 'jet', 'wisps']],
      ['burnerGlow', ['glow']],
      ['kettle', ['still', 'rattle']],
      ['fish', ['shine']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(sheets.get('cook')?.animations.sweep?.frames).toHaveLength(3);
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('kitchen');
  });
});
