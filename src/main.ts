import './ui/styles.css';
import { PRODUCT_NAME } from './app/config';
import { createGame } from './render/game';

document.title = PRODUCT_NAME;

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app element');

createGame(app);

if (import.meta.env.MODE === 'e2e') {
  void import('./app/e2e-hook').then(({ installE2eHook }) => {
    installE2eHook();
  });
}
