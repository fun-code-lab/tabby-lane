import './ui/styles.css';
import { PRODUCT_NAME } from './app/config';
import { createGame } from './render/game';

document.title = PRODUCT_NAME;

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app element');

const game = createGame(app);

// The test hook and the no-menus play page: e2e builds and the dev server only, never `dist/`.
if (import.meta.env.MODE === 'e2e' || import.meta.env.DEV) {
  void import('./app/e2e-hook').then(({ installE2eHook }) => {
    installE2eHook(game);
  });
}
