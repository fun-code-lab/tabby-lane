import { describe, expect, it } from 'vitest';
import { BOX_SEEN_RANGE } from '../balance/stealth';
import { rect } from '../math/rect';
import { vec } from '../math/vec';
import { createBody } from '../physics/body';
import type { Cone } from './cone';
import { coneDepth, createCone } from './cone';
import { observe } from './detection';
import type { Hider } from './hides';
import {
  concealment,
  createSpot,
  hiderFromBody,
  isInside,
  isWorn,
  moveSpot,
  pickUpSpot,
  putDownSpot,
  updateWornBox,
} from './hides';

// Floor at y = 60. Cat hitboxes: standing 20×16, crouched 20×10 (same bottom edge).
const FLOOR = 60;
const SHAPE = { range: 160, nearHalf: 6, farHalf: 30 };
const crouched = (x: number, moving = false): Hider => ({
  rect: rect(x, FLOOR - 10, 20, 10),
  facing: 1,
  crouched: true,
  moving,
});
const standing = (x: number): Hider => ({
  rect: rect(x, FLOOR - 16, 20, 16),
  facing: 1,
  crouched: false,
  moving: false,
});
const sees = (cone: Cone, hider: Hider, spots: Parameters<typeof concealment>[1]): boolean =>
  observe(cone, hider, concealment(hider, spots), []) !== null;

describe('hides', () => {
  it('a hidden cat is not seen; a moving box is seen only at close range', () => {
    // A plant 40 px from a watcher looking left.
    const watcher = createCone(vec(300, 44), -1, SHAPE);
    const plant = createSpot({ id: 'plant', kind: 'cover', cover: rect(200, 30, 40, 30) });
    const spots = [plant];

    expect(concealment(crouched(210), spots)).toEqual({ level: 'hidden', spot: plant });
    expect(sees(watcher, crouched(210), spots)).toBe(false);
    // Standing, moving, or crouched outside the cover box: seen.
    expect(sees(watcher, standing(210), spots)).toBe(true);
    expect(sees(watcher, crouched(210, true), spots)).toBe(true);
    expect(sees(watcher, crouched(190), spots)).toBe(true);
    expect(isInside(plant, crouched(190).rect)).toBe(false);
    // A plant cannot be worn.
    expect(updateWornBox(plant, crouched(210, true))).toBe(false);

    // A box far from a watcher looking left; the cat crouches inside and sneaks towards it.
    const courier = createCone(vec(200, 44), -1, SHAPE);
    const box = createSpot({ id: 'box', kind: 'box', cover: rect(60, 46, 32, 14), movable: true });
    expect(sees(courier, crouched(66), [box])).toBe(false);
    expect(updateWornBox(box, crouched(66))).toBe(true);
    let unseen = 0;
    let seen = 0;
    for (let x = 66; x <= 150; x += 0.8) {
      const cat = crouched(x, true);
      expect(updateWornBox(box, cat)).toBe(true);
      expect(isWorn(box)).toBe(true);
      // The box keeps its place around the cat.
      expect(box.cover.x - x).toBeCloseTo(-6, 9);
      expect(box.cover.y).toBe(46);
      expect(concealment(cat, [box]).level).toBe('closeOnly');
      const head = { x: x + 20, y: FLOOR - 7.5 };
      const close = coneDepth(courier, head) <= BOX_SEEN_RANGE;
      expect(sees(courier, cat, [box])).toBe(close);
      if (close) seen++;
      else unseen++;
      // Still inside the box, never seen, even at close range.
      expect(sees(courier, crouched(x), [box])).toBe(false);
    }
    expect(unseen).toBeGreaterThan(0);
    expect(seen).toBeGreaterThan(0);

    // Standing up leaves the box where it is.
    const left = box.cover.x;
    const up = standing(150);
    expect(updateWornBox(box, up)).toBe(false);
    expect(isWorn(box)).toBe(false);
    expect(box.cover.x).toBe(left);
    expect(sees(courier, up, [box])).toBe(true);
    // A crouched cat outside the box does not put it on.
    expect(updateWornBox(box, crouched(10))).toBe(false);
    // Moving crouched inside a box that is not worn is like a plant: seen.
    expect(concealment(crouched(left + 6, true), [box]).level).toBe('exposed');
  });

  it('a carried basket moves the cat inside it', () => {
    const basket = createSpot({
      id: 'basket',
      kind: 'cover',
      cover: rect(100, 36, 40, 24),
      movable: true,
    });
    const cat = createBody(110, FLOOR - 10, 20, 10);
    const other = createBody(200, FLOOR - 16, 20, 16);
    const watchers = [
      createCone(vec(180, 30), -1, SHAPE),
      createCone(vec(40, 30), 1, { range: 400, nearHalf: 10, farHalf: 60 }),
    ];
    const hidden = (): boolean => {
      const hider = hiderFromBody(cat, true, 1);
      return watchers.every((w) => !sees(w, hider, [basket]));
    };
    expect(hidden()).toBe(true);

    // The neighbour lifts the basket 20 px and walks 200 px with it.
    pickUpSpot(basket);
    expect(basket.carried).toBe(true);
    for (let step = 1; step <= 100; step++) {
      const x = 100 + 2 * step;
      const y = 36 - Math.min(step, 20);
      expect(moveSpot(basket, x, y, cat)).toBe(true);
      expect([cat.x - basket.cover.x, cat.y - basket.cover.y]).toEqual([10, 14]);
      expect(cat.airTop).toBe(cat.y + cat.h);
      expect(hidden()).toBe(true);
      // Carried, the cat stays hidden even if it fidgets.
      const fidget = { ...hiderFromBody(cat, true, 1), moving: true };
      expect(concealment(fidget, [basket]).level).toBe('hidden');
    }
    // A body outside the basket is not carried.
    expect(moveSpot(basket, 300, 16, other)).toBe(false);
    expect([other.x, other.y]).toEqual([200, FLOOR - 16]);

    // Put down on the floor again: the cat is where the basket is, still hidden.
    expect(moveSpot(basket, 300, 36, cat)).toBe(true);
    putDownSpot(basket);
    expect(basket.carried).toBe(false);
    expect([cat.x, cat.y]).toEqual([310, FLOOR - 10]);
    expect(hidden()).toBe(true);

    // The courier picks up a worn box and wheels it away with the cat inside.
    const box = createSpot({ id: 'box', kind: 'box', cover: rect(20, 46, 32, 14), movable: true });
    const boxCat = createBody(26, FLOOR - 10, 20, 10);
    expect(updateWornBox(box, hiderFromBody(boxCat, true, 1))).toBe(true);
    pickUpSpot(box);
    expect(isWorn(box)).toBe(false);
    expect(updateWornBox(box, hiderFromBody(boxCat, true, 1))).toBe(false);
    expect(moveSpot(box, 80, 46, boxCat)).toBe(true);
    expect(boxCat.x).toBe(86);
    expect(concealment(hiderFromBody(boxCat, true, 1), [box]).level).toBe('hidden');
  });

  it('builds hiders and spots, and refuses impossible moves', () => {
    const body = createBody(0, 0, 20, 16);
    expect(hiderFromBody(body, false, -1)).toEqual({
      rect: rect(0, 0, 20, 16),
      facing: -1,
      crouched: false,
      moving: false,
    });
    body.vx = 0.8;
    expect(hiderFromBody(body, true, 1).moving).toBe(true);
    body.vx = 0;
    body.vy = 1;
    expect(hiderFromBody(body, true, 1).moving).toBe(true);

    const plant = createSpot({ id: 'plant', kind: 'cover', cover: rect(0, 0, 40, 40) });
    expect(plant.movable).toBe(false);
    expect(() => {
      pickUpSpot(plant);
    }).toThrow(/cannot be carried/);
    expect(() => moveSpot(plant, 10, 0)).toThrow(/cannot be carried/);
    const basket = createSpot({ id: 'b', kind: 'cover', cover: rect(0, 0, 40, 40), movable: true });
    expect(() => moveSpot(basket, Number.NaN, 0)).toThrow();
    expect(moveSpot(basket, 10, 0)).toBe(false);
    expect(() => createSpot({ id: 'x', kind: 'box', cover: rect(0, 0, 0, 10) })).toThrow();

    // Two spots that both hide the cat: the first in list order is reported.
    const pram = createSpot({ id: 'pram', kind: 'cover', cover: rect(-10, -10, 60, 60) });
    const cat = { rect: rect(5, 25, 20, 10), facing: 1, crouched: true, moving: false } as const;
    expect(concealment(cat, [plant, pram]).spot?.id).toBe('plant');
    expect(concealment(cat, [pram, plant]).spot?.id).toBe('pram');
    expect(concealment(cat, [])).toEqual({ level: 'exposed', spot: null });
  });
});
