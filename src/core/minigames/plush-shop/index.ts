// Strike a Pose (`plush-shop`, FR-17): freeze in a pose among the plush cats of a toy shop window
// whenever the clerk looks, and slip into the stockroom.
import { PLUSH_SHOP_BALANCE } from '../../balance/plush-shop';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { PlushShopState } from './step';
import {
  catX,
  createPlushShop,
  plushShopProgress,
  plushShopResult,
  plushShopTension,
  stepPlushShop,
} from './step';

export const plushShop: MinigameDef<PlushShopState> = {
  id: 'plush-shop',
  verb: 'freeze',
  balance: PLUSH_SHOP_BALANCE,
  survival: false,
  create: createPlushShop,
  step: stepPlushShop,
  status: (s) => (s.phase === 'play' ? 'running' : s.phase === 'cleared' ? 'cleared' : 'failed'),
  result: plushShopResult,
  progress: plushShopProgress,
  tension: plushShopTension,
  focusX: catX,
  hash: (s) => hashData(s),
};

export * from './clerk';
export * from './step';
export * from './world';
