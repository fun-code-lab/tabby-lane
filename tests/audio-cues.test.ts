// The views name a sound in each cue and the audio layer maps each event type to one; neither
// may import the other (SPEC §6.2), so this pins that they say the same.
import { describe, expect, it } from 'vitest';
import { BAR_SOUNDS, ENDED_SOUNDS, EVENT_SOUNDS, HAZARD_SOUNDS } from '../src/audio/sfx';
import { STREET_CUES } from '../src/render/street-cues';
import { BOX_TRIP_CUES, cueFor } from '../src/render/views/box-trip';
import { CAP_GOLF_CUES } from '../src/render/views/cap-golf';
import { CUSHION_STACK_CUES } from '../src/render/views/cushion-stack';
import { HAZARD_CUES, KITCHEN_CUES } from '../src/render/views/kitchen';
import { HOIST_CUES } from '../src/render/views/hoist';
import { KITTENS_CUES } from '../src/render/views/kittens';
import { BAR_CUES, KNEADING_CUES } from '../src/render/views/kneading';
import { LIBRARY_CUES } from '../src/render/views/library';
import { MOTH_CUES } from '../src/render/views/moth';
import { CART_RUN_CUES } from '../src/render/views/cart-run';
import { PLUSH_SHOP_CUES } from '../src/render/views/plush-shop';
import { RISING_WATER_CUES } from '../src/render/views/rising-water';
import { VET_ESCAPE_CUES } from '../src/render/views/vet-escape';

describe('audio and cues', () => {
  it('every cue names the sound its event plays', () => {
    for (const cues of [
      BOX_TRIP_CUES,
      KITCHEN_CUES,
      KITTENS_CUES,
      KNEADING_CUES,
      CAP_GOLF_CUES,
      RISING_WATER_CUES,
      LIBRARY_CUES,
      PLUSH_SHOP_CUES,
      CUSHION_STACK_CUES,
      MOTH_CUES,
      CART_RUN_CUES,
      HOIST_CUES,
      VET_ESCAPE_CUES,
      STREET_CUES,
    ]) {
      for (const [type, cue] of Object.entries(cues)) {
        expect(cue.sound, type).toBe(EVENT_SOUNDS[type as keyof typeof EVENT_SOUNDS]);
      }
    }
    for (const [type, byKind] of Object.entries(HAZARD_CUES)) {
      for (const [kind, cue] of Object.entries(byKind)) {
        const sounds = HAZARD_SOUNDS[type as keyof typeof HAZARD_SOUNDS];
        expect(cue.sound, `${type} ${kind}`).toBe(sounds[kind as keyof typeof sounds]);
      }
    }
    for (const [kind, cue] of Object.entries(BAR_CUES)) {
      expect(cue.sound, kind).toBe(BAR_SOUNDS[kind as keyof typeof BAR_SOUNDS]);
    }
    for (const [status, sound] of Object.entries(ENDED_SOUNDS)) {
      expect(cueFor({ type: 'attemptEnded', status } as never)?.sound, status).toBe(sound);
    }
  });
});
