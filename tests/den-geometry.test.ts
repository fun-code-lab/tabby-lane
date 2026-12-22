// The den's art against the den's rules (FR-23): every item of the catalogue has its sprite and one
// fixed spot in the box; the spots match their slots, do not overlap and stay clear of the card
// that the den screen puts on the right; the cat curls up and falls asleep.
import { describe, expect, it } from 'vitest';
import { artRegistry } from '../src/art';
import { catCurlRig, CURL_MS } from '../src/art/rigs/cat-curl';
import {
  CURL_ASLEEP,
  CURL_FRAMES,
  DEN_BOX_H,
  DEN_BOX_W,
  catCurl,
  denItemSheetId,
} from '../src/art/sprites/den';
import {
  DEN_BOX_AT,
  DEN_CAT_AT,
  DEN_FLOOR_Y,
  DEN_HEIGHT,
  DEN_SPOTS,
  DEN_WIDTH,
} from '../src/art/tiles/den';
import { DEN_CATALOGUE, type DenSlot } from '../src/core/den/catalogue';
import { sampleRig } from '../src/render/rig-player';
import { placeById } from '../src/core/street/places';
import { STREET_FRONTS, STREET_PROPS } from '../src/art/tiles/street';

const sheet = (id: string) => {
  const found = artRegistry.sheets.find((s) => s.id === id);
  if (found === undefined) throw new Error(`no sheet ${id}`);
  return found;
};

interface Rect {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const rectOf = (id: string): Rect => {
  const spot = DEN_SPOTS[id];
  const s = sheet(denItemSheetId(id));
  if (spot === undefined) throw new Error(`no spot for ${id}`);
  return {
    id,
    x: spot.x - s.anchor.x,
    y: spot.y - s.anchor.y,
    w: s.frameW,
    h: s.frameH,
  };
};

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Interior of the box: between its walls and under its tape. */
const INSIDE = {
  left: DEN_BOX_AT.x + 11,
  right: DEN_BOX_AT.x + DEN_BOX_W - 11,
  top: DEN_BOX_AT.y - DEN_BOX_H + 1 + 32,
};

describe('den geometry', () => {
  it('has a sprite and one spot for every item of the catalogue, and nothing else', () => {
    expect(Object.keys(DEN_SPOTS).sort()).toEqual(DEN_CATALOGUE.map((item) => item.id).sort());
    for (const item of DEN_CATALOGUE) {
      const found = sheet(denItemSheetId(item.id));
      expect(found.animations.still, item.id).toBeDefined();
      // Props are drawn on 8 px multiples (docs/art-style.md).
      expect(found.frameW % 8, `${item.id} width`).toBe(0);
      expect(found.frameH % 8, `${item.id} height`).toBe(0);
    }
  });

  it('puts every item where its slot says, and no two items overlap', () => {
    const zones: Readonly<Record<DenSlot, (id: string) => void>> = {
      'floor-left': (id) => {
        expect(DEN_SPOTS[id]?.y, id).toBe(DEN_FLOOR_Y);
      },
      'floor-centre': (id) => {
        expect(DEN_SPOTS[id]?.y, id).toBe(DEN_FLOOR_Y);
      },
      'floor-right': (id) => {
        expect(DEN_SPOTS[id]?.y, id).toBe(DEN_FLOOR_Y);
      },
      corner: (id) => {
        // The corner is the left one, beside the first wall; it stands on the floor.
        expect(DEN_SPOTS[id]?.y, id).toBe(DEN_FLOOR_Y);
        expect(rectOf(id).x, id).toBeLessThan(INSIDE.left + 16);
      },
      'wall-left': (id) => {
        expect(rectOf(id).y + rectOf(id).h, id).toBeLessThan(DEN_FLOOR_Y - 24);
      },
      'wall-right': (id) => {
        expect(rectOf(id).y, id).toBeLessThan(DEN_FLOOR_Y - 48);
      },
      front: (id) => {
        expect(DEN_SPOTS[id]?.y, id).toBeGreaterThan(DEN_BOX_AT.y);
      },
      ground: (id) => {
        expect(DEN_SPOTS[id]?.y, id).toBeGreaterThan(DEN_BOX_AT.y);
      },
    };
    for (const item of DEN_CATALOGUE) {
      zones[item.slot](item.id);
      const inside = DEN_SPOTS[item.id]?.inside;
      expect(inside, item.id).toBe(item.slot !== 'front' && item.slot !== 'ground');
    }
    // Centre-first order of the floor slots: left, centre, right.
    const slotX = (slot: DenSlot): number =>
      DEN_SPOTS[DEN_CATALOGUE.find((item) => item.slot === slot)?.id ?? '']?.x ?? -1;
    expect(slotX('floor-left')).toBeLessThan(slotX('floor-centre'));
    expect(slotX('floor-centre')).toBeLessThan(slotX('floor-right'));
    expect(slotX('wall-left')).toBeLessThan(slotX('wall-right'));

    const rects = DEN_CATALOGUE.map((item) => rectOf(item.id));
    for (const [i, a] of rects.entries()) {
      for (const b of rects.slice(i + 1)) expect(overlaps(a, b), `${a.id} and ${b.id}`).toBe(false);
    }
  });

  it('keeps the things in the box inside it and every item clear of the screen card', () => {
    for (const item of DEN_CATALOGUE) {
      const r = rectOf(item.id);
      if (DEN_SPOTS[item.id]?.inside === true) {
        expect(r.x, item.id).toBeGreaterThanOrEqual(INSIDE.left);
        expect(r.x + r.w, item.id).toBeLessThanOrEqual(INSIDE.right);
        expect(r.y, item.id).toBeGreaterThanOrEqual(INSIDE.top - 8);
      }
      // The den screen's card covers the right half of the picture: items stay on the left.
      expect(r.x + r.w, item.id).toBeLessThanOrEqual(DEN_WIDTH / 2 + 16);
      expect(r.y + r.h, item.id).toBeLessThanOrEqual(DEN_HEIGHT);
    }
    expect(DEN_BOX_AT.x + DEN_BOX_W).toBeLessThanOrEqual(DEN_WIDTH / 2 + 16);
  });

  it('the cat curls up on the blanket: standing first, curled and asleep last', () => {
    const idle = sheet('cat').animations.idle?.frames[0];
    expect(catCurl.animations.curlUp?.frames).toHaveLength(CURL_FRAMES);
    expect(catCurl.animations.curlUp?.frames[0]).toEqual(idle);
    expect(CURL_ASLEEP).toBe(CURL_FRAMES - 1);
    // The cat lies on the blanket: the blanket's top is where its feet are.
    const blanket = rectOf('blanket');
    expect(DEN_CAT_AT.y).toBeGreaterThan(blanket.y);
    expect(DEN_CAT_AT.y).toBeLessThanOrEqual(DEN_FLOOR_Y);
    expect(Math.abs(DEN_CAT_AT.x - (DEN_SPOTS.blanket?.x ?? -999))).toBeLessThanOrEqual(8);

    // The rig runs through the frames in order, then sleeps on the last one.
    const during = [0, 1, 2, 3, 4, 5].map(
      (frame) =>
        sampleRig(catCurlRig, 'curlUp', frame * 170 + 10).find((p) => p.part === 'cat')?.frame,
    );
    expect(during).toEqual([0, 1, 2, 3, 4, 5]);
    expect(sampleRig(catCurlRig, 'sleep', 0).find((p) => p.part === 'cat')?.frame).toBe(
      CURL_ASLEEP,
    );
    // The z's are out of sight while it curls up, and over its head once it sleeps.
    const zzz = (anim: string, ms: number) =>
      sampleRig(catCurlRig, anim, ms).find((p) => p.part === 'zzz');
    expect(zzz('curlUp', CURL_MS / 2)?.x).toBeLessThan(-1000);
    expect(zzz('sleep', 0)?.x).toBeGreaterThan(0);
    expect(zzz('sleep', 1700)?.y).toBeLessThan(zzz('sleep', 0)?.y ?? 0);
  });

  it('the street shows the box where the den place is, in the alley of the first screen', () => {
    const place = placeById('alley-box');
    expect(STREET_FRONTS.find((front) => front.place === 'alley-box')?.x).toBe(place.x);
    expect(STREET_PROPS.find((prop) => prop.sheet === 'den-box-street')?.x).toBe(place.x);
    expect(place.x).toBeLessThan(480);
  });
});
