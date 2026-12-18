import { describe, expect, it } from 'vitest';
import { simulate, world } from '../../../tests/support/world';
import { bodyBottom, createBody } from './body';
import { dropThrough, isFree, moveBody } from './collide';
import { createSolids } from './solids';

describe('collide', () => {
  it('stops on floors, walls and ceilings', () => {
    const room = world().room(200, 100).build();
    const body = createBody(50, 10, 10, 8);

    simulate(body, room, 60, { gravity: 0.5 });
    expect(bodyBottom(body)).toBe(100);
    expect(body).toMatchObject({ grounded: true, ground: 'tile', vy: 0, ceiling: false });

    simulate(body, room, 20, { vx: 12, gravity: 0.5 });
    expect(body.x).toBe(190);
    expect(body).toMatchObject({ wallRight: true, wallLeft: false, vx: 0, grounded: true });

    simulate(body, room, 20, { vx: -12, gravity: 0.5 });
    expect(body.x).toBe(0);
    expect(body).toMatchObject({ wallLeft: true, wallRight: false, vx: 0, grounded: true });

    body.vy = -12;
    simulate(body, room, 10);
    expect(body.y).toBe(0);
    expect(body).toMatchObject({ ceiling: true, grounded: false, vy: 0 });

    // A wall or floor 1 px thick stops a body at 12 px/step from any starting offset.
    const thin = world().solid(100, 0, 1, 50).solid(0, 200, 300, 1).build();
    for (let offset = 0; offset < 12; offset += 0.25) {
      const runner = createBody(offset, 10, 10, 8);
      simulate(runner, thin, 20, { vx: 12 });
      expect(runner.x).toBe(90);
      expect(runner.wallRight).toBe(true);

      const faller = createBody(20, offset, 10, 8);
      faller.vy = 12;
      simulate(faller, thin, 30);
      expect(bodyBottom(faller)).toBe(200);
      expect(faller.grounded).toBe(true);
    }

    // Free-space query for standing up under a low ceiling (one-way platforms never count).
    const low = world().solid(0, 0, 50, 10).oneWay(60, 0, 20).build();
    expect(isFree(low, { x: 10, y: 5, w: 10, h: 10 })).toBe(false);
    expect(isFree(low, { x: 10, y: 10, w: 10, h: 10 })).toBe(true);
    expect(isFree(low, { x: 62, y: 0, w: 10, h: 10 })).toBe(true);
  });

  it('one-way platforms block only from above and allow drop-through', () => {
    const solids = world()
      .room(200, 200)
      .oneWay(50, 120, 100)
      .oneWay(50, 160, 100, 'metal')
      .build();

    // Jumping up from the floor passes through both planks and lands on the upper one.
    const body = createBody(90, 192, 10, 8);
    simulate(body, solids, 1, { gravity: 0.5 });
    expect(body.grounded).toBe(true);
    body.vy = -11;
    let apex = bodyBottom(body);
    for (let i = 0; i < 60; i++) {
      body.vy += 0.5;
      moveBody(body, solids);
      apex = Math.min(apex, bodyBottom(body));
    }
    // Unblocked rise: 10.5 + 10 + … + 0.5 = 115.5 px above the floor, well over both planks.
    expect(apex).toBe(200 - 115.5);
    expect(bodyBottom(body)).toBe(120);
    expect(body).toMatchObject({ grounded: true, ground: 'wood' });

    // Walking sideways through a plank at body height is not blocked.
    const side = createBody(0, 116, 10, 8);
    simulate(side, solids, 10, { vx: 12 });
    expect(side.x).toBe(120);
    expect(side.wallRight).toBe(false);

    // A body whose bottom is already below a plank's top keeps falling: no pop-up onto it.
    // It lands on the next plank down (top at 160), from above.
    const under = createBody(90, 114, 10, 8);
    under.vy = 1;
    moveBody(under, solids);
    expect(bodyBottom(under)).toBe(123);
    expect(simulate(under, solids, 60, { gravity: 0.5 }).map((l) => l.y)).toEqual([160]);

    // Falling fast onto a plank never passes through it.
    const fast = createBody(60, 0, 10, 8);
    fast.vy = 12;
    simulate(fast, solids, 20);
    expect(bodyBottom(fast)).toBe(120);

    // Drop through the upper plank: lands on the lower one, then drops again to the floor.
    expect(dropThrough(body, solids)).toBe(true);
    const toLower = simulate(body, solids, 60, { gravity: 0.5 });
    expect(toLower.map((l) => [l.y, l.surface])).toEqual([[160, 'metal']]);
    expect(dropThrough(body, solids)).toBe(true);
    const toFloor = simulate(body, solids, 60, { gravity: 0.5 });
    expect(toFloor.map((l) => [l.y, l.surface])).toEqual([[200, 'tile']]);

    // Refused on a full floor and in the air.
    expect(dropThrough(body, solids)).toBe(false);
    body.vy = -5;
    moveBody(body, solids);
    expect(dropThrough(body, solids)).toBe(false);

    // Refused when part of the support is a full solid.
    const mixed = world().oneWay(0, 50, 40).solid(40, 50, 40, 10).build();
    const straddler = createBody(35, 42, 10, 8);
    simulate(straddler, mixed, 1, { gravity: 0.5 });
    expect(straddler.grounded).toBe(true);
    expect(dropThrough(straddler, mixed)).toBe(false);
  });

  it('reports landing with fall height and surface', () => {
    const solids = world()
      .floor(100, 0, 60, 'wood')
      .floor(100, 60, 200, 'metal')
      .floor(130, 200, 300, 'carpet')
      .build();

    // A plain drop: one landing, from bottom 40 to the floor at 100.
    const body = createBody(20, 32, 10, 8);
    const drop = simulate(body, solids, 60, { gravity: 0.5 });
    expect(drop).toEqual([{ type: 'landed', x: 25, y: 100, surface: 'wood', fallHeight: 60 }]);

    // Walking on the ground lands nothing.
    expect(simulate(body, solids, 20, { vx: 1, gravity: 0.5 })).toEqual([]);

    // A jump: the fall height is measured from the apex.
    body.vy = -6;
    let apex = bodyBottom(body);
    const jump = [];
    for (let i = 0; i < 60; i++) {
      body.vy += 0.5;
      const landing = moveBody(body, solids);
      apex = Math.min(apex, bodyBottom(body));
      if (landing) jump.push(landing);
    }
    expect(jump).toHaveLength(1);
    expect(jump[0]?.fallHeight).toBe(100 - apex);
    expect(jump[0]?.fallHeight).toBeGreaterThan(30);

    // Standing across two surfaces: the wider support names the surface.
    const left = createBody(52, 80, 10, 8);
    expect(simulate(left, solids, 30, { gravity: 0.5 })[0]?.surface).toBe('wood');
    const right = createBody(57, 80, 10, 8);
    expect(simulate(right, solids, 30, { gravity: 0.5 })[0]?.surface).toBe('metal');

    // Walking off a ledge onto a floor 30 px lower.
    const walker = createBody(180, 92, 10, 8);
    simulate(walker, solids, 1, { gravity: 0.5 });
    expect(walker.grounded).toBe(true);
    const off = simulate(walker, solids, 60, { vx: 1, gravity: 0.5 });
    expect(off).toHaveLength(1);
    expect(off[0]).toMatchObject({ y: 130, surface: 'carpet', fallHeight: 30 });
  });

  it('orders solids deterministically and rejects invalid ones', () => {
    const a = { x: 0, y: 10, w: 5, h: 5, surface: 'tile' } as const;
    const b = { x: 0, y: 10, w: 5, h: 5, surface: 'wood', oneWay: true } as const;
    const c = { x: 3, y: 0, w: 5, h: 5, surface: 'paper' } as const;
    expect(createSolids([a, b, c])).toEqual(createSolids([c, b, a]));
    expect(createSolids([b, a, c]).map((s) => s.surface)).toEqual(['paper', 'tile', 'wood']);
    expect(() => createSolids([{ ...a, w: 0 }])).toThrow();
    expect(() => createSolids([{ ...a, x: Number.NaN }])).toThrow();
    expect(() => createBody(0, 0, 0, 5)).toThrow();
  });
});
