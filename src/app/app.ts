// Starts the game: the storage, the session and the first screen (SPEC §6.8).
import type Phaser from 'phaser';
import { createStorage } from '../platform/storage';
import { prefersReducedMotion } from '../render/scene-base';
import { PRODUCT_NAME } from './config';
import { Session } from './session';

export function startApp(game: Phaser.Game, ui: HTMLElement): Session {
  return new Session({
    game,
    root: ui,
    storage: createStorage(),
    env: { language: navigator.language, reducedMotion: prefersReducedMotion() },
    name: PRODUCT_NAME,
  });
}
