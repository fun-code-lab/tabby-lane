// How each golden run is recorded (`npm run golden:update`): minigames are played by their bot,
// the street by a written script. The recorded inputs are what the tests replay, so changing a bot
// changes no golden run until it is recorded again (with a `DECISIONS.md` entry, SPEC §8).
import type { Difficulty } from '../../src/core/balance/difficulty';
import type { MinigameId } from '../../src/core/framework/minigame';
import type { BotSkill } from '../support/bots/types';
import type { Script } from '../support/script';
import { script } from '../support/script';

export type Recipe =
  | {
      readonly name: string;
      readonly kind: 'minigame';
      readonly minigame: MinigameId;
      readonly difficulty: Difficulty;
      readonly seed: number;
      readonly skill: BotSkill;
    }
  | {
      readonly name: string;
      readonly kind: 'street';
      readonly seed: number;
      readonly script: Script;
    };

/**
 * A walk through the whole street: enter the lobby door, walk on (pigeons hop off), jump and crouch,
 * enter the manhole, the courtyard gate and the bedroom window, go on to the library door, the
 * street lamp and the vet clinic at the far end, then come back to the cat flap and the kitchen
 * window. Long enough for windows to change.
 */
const STREET_WALK: Script = script()
  .wait(30)
  .hold('right', 64)
  .wait(20)
  .tap('action', 40)
  .hold('right', 120)
  .hold(['right', 'jump'], 24)
  .hold('right', 40)
  .hold('down', 30)
  .hold(['down', 'right'], 60)
  .hold('right', 152)
  .wait(400)
  .tap('action', 20)
  .hold(['right', 'jump'], 30)
  .hold('right', 210)
  .wait(20)
  .tap('action', 20)
  .hold('right', 300)
  .wait(20)
  .tap('action', 20)
  // On to the library door, the street lamp and the vet clinic at the far end (P4.S1).
  .hold('right', 255)
  .wait(20)
  .tap('action', 20)
  .hold('right', 675)
  .wait(20)
  .tap('action', 20)
  .hold('right', 145)
  .wait(20)
  .tap('action', 20)
  .hold('left', 1740)
  .wait(20)
  .tap('action', 20)
  .hold('left', 80)
  .wait(20)
  .tap('action', 20)
  .tap('jump', 40)
  .wait(600);

export const RECIPES: readonly Recipe[] = [
  {
    name: 'box-trip-relaxed',
    kind: 'minigame',
    minigame: 'box-trip',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'box-trip-normal',
    kind: 'minigame',
    minigame: 'box-trip',
    difficulty: 'normal',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it is caught and still clears: covers the carry-back.
    name: 'box-trip-challenge',
    kind: 'minigame',
    minigame: 'box-trip',
    difficulty: 'challenge',
    seed: 1,
    skill: 'reasonable',
  },
  {
    name: 'kitchen-relaxed',
    kind: 'minigame',
    minigame: 'kitchen',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'kitchen-normal',
    kind: 'minigame',
    minigame: 'kitchen',
    difficulty: 'normal',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it is hit five times and still clears: covers the
    // knock-back and the time lost.
    name: 'kitchen-challenge',
    kind: 'minigame',
    minigame: 'kitchen',
    difficulty: 'challenge',
    seed: 10,
    skill: 'reasonable',
  },
  {
    name: 'kittens-relaxed',
    kind: 'minigame',
    minigame: 'kittens',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it loses a kitten (which is brought back) and still
    // survives the time: covers the loss, the return and the setback.
    name: 'kittens-normal',
    kind: 'minigame',
    minigame: 'kittens',
    difficulty: 'normal',
    seed: 3,
    skill: 'reasonable',
  },
  {
    name: 'kittens-challenge',
    kind: 'minigame',
    minigame: 'kittens',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'kneading-relaxed',
    kind: 'minigame',
    minigame: 'kneading',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it presses off the beat three times (three misses), the
    // owner stirs and a dream bubble is lost, and it still clears: covers misses, stray presses
    // and the stir meter.
    name: 'kneading-normal',
    kind: 'minigame',
    minigame: 'kneading',
    difficulty: 'normal',
    seed: 11,
    skill: 'reasonable',
  },
  {
    name: 'kneading-challenge',
    kind: 'minigame',
    minigame: 'kneading',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'cap-golf-relaxed',
    kind: 'minigame',
    minigame: 'cap-golf',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where the dog nudges the cap twice, the cap drops off steps
    // and bounces, the cat turns round, and it still clears over par: covers the dog, the walk
    // between strokes and the stroke count.
    name: 'cap-golf-normal',
    kind: 'minigame',
    minigame: 'cap-golf',
    difficulty: 'normal',
    seed: 16,
    skill: 'reasonable',
  },
  {
    name: 'cap-golf-challenge',
    kind: 'minigame',
    minigame: 'cap-golf',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it misses a moving piece, the water tosses it onto a
    // ledge (2 s lost) and it still clears: covers the Relaxed setback.
    name: 'rising-water-relaxed',
    kind: 'minigame',
    minigame: 'rising-water',
    difficulty: 'relaxed',
    seed: 12,
    skill: 'reasonable',
  },
  {
    // The reasonable bot, on a seed where it uses the lifebuoy once and still clears: covers the
    // lifebuoy and the toss.
    name: 'rising-water-normal',
    kind: 'minigame',
    minigame: 'rising-water',
    difficulty: 'normal',
    seed: 4,
    skill: 'reasonable',
  },
  {
    name: 'rising-water-challenge',
    kind: 'minigame',
    minigame: 'rising-water',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'library-relaxed',
    kind: 'minigame',
    minigame: 'library',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where the librarian goes "shh!" three times (back to the checkpoint
    // each time) and it still clears: covers the full meter, the put-back and the checkpoints.
    name: 'library-normal',
    kind: 'minigame',
    minigame: 'library',
    difficulty: 'normal',
    seed: 9,
    skill: 'reasonable',
  },
  {
    name: 'library-challenge',
    kind: 'minigame',
    minigame: 'library',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'plush-shop-relaxed',
    kind: 'minigame',
    minigame: 'plush-shop',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where the clerk sees it walk once and in the wrong pose once
    // and it still reaches the stockroom: covers both kinds of suspicion.
    name: 'plush-shop-normal',
    kind: 'minigame',
    minigame: 'plush-shop',
    difficulty: 'normal',
    seed: 7,
    skill: 'reasonable',
  },
  {
    name: 'plush-shop-challenge',
    kind: 'minigame',
    minigame: 'plush-shop',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'cushion-stack-relaxed',
    kind: 'minigame',
    minigame: 'cushion-stack',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it pushes two cells off the plan and still builds the
    // tower: covers pushes past par (no mastery) and a recovered mistake.
    name: 'cushion-stack-normal',
    kind: 'minigame',
    minigame: 'cushion-stack',
    difficulty: 'normal',
    seed: 35,
    skill: 'reasonable',
  },
  {
    name: 'cushion-stack-challenge',
    kind: 'minigame',
    minigame: 'cushion-stack',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'moth-relaxed',
    kind: 'minigame',
    minigame: 'moth',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it takes falling leaves for moths and knocks many away,
    // misses jumps and still reaches the target by the end: covers the decoys and chains that run
    // out.
    name: 'moth-normal',
    kind: 'minigame',
    minigame: 'moth',
    difficulty: 'normal',
    seed: 7,
    skill: 'reasonable',
  },
  {
    name: 'moth-challenge',
    kind: 'minigame',
    minigame: 'moth',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'cart-run-relaxed',
    kind: 'minigame',
    minigame: 'cart-run',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it brakes for a car too late and rolls into a cone,
    // wobbling twice, and still reaches the gate: covers the cars, wobbles and the loss of speed.
    name: 'cart-run-normal',
    kind: 'minigame',
    minigame: 'cart-run',
    difficulty: 'normal',
    seed: 14,
    skill: 'reasonable',
  },
  {
    name: 'cart-run-challenge',
    kind: 'minigame',
    minigame: 'cart-run',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'hoist-relaxed',
    kind: 'minigame',
    minigame: 'hoist',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it misses the cage at deck 1 (and waits a cycle for it),
    // stays on past deck 6 (and takes the ladder up from deck 5) and is hit twice, and still
    // reaches the top: covers the missed stops, the ladders and the knock-back.
    name: 'hoist-normal',
    kind: 'minigame',
    minigame: 'hoist',
    difficulty: 'normal',
    seed: 17,
    skill: 'reasonable',
  },
  {
    name: 'hoist-challenge',
    kind: 'minigame',
    minigame: 'hoist',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  {
    name: 'vet-escape-relaxed',
    kind: 'minigame',
    minigame: 'vet-escape',
    difficulty: 'relaxed',
    seed: 1,
    skill: 'perfect',
  },
  {
    // The reasonable bot, on a seed where it is caught in every section (the parrot twice and the
    // receptionist once in the waiting room, a box in the storeroom, a bucket in the corridor), each
    // section restarting on its own, and it still reaches the front door.
    name: 'vet-escape-normal',
    kind: 'minigame',
    minigame: 'vet-escape',
    difficulty: 'normal',
    seed: 15,
    skill: 'reasonable',
  },
  {
    name: 'vet-escape-challenge',
    kind: 'minigame',
    minigame: 'vet-escape',
    difficulty: 'challenge',
    seed: 1,
    skill: 'perfect',
  },
  { name: 'street', kind: 'street', seed: 1, script: STREET_WALK },
];
