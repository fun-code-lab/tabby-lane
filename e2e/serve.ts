import { resolve } from 'node:path';
import { startStaticServer } from './server';

// Entry point of Playwright's `webServer`: `tsx e2e/serve.ts`.
const port = Number(process.env.E2E_PORT ?? 4173);
await startStaticServer(resolve(import.meta.dirname, '..', 'dist-e2e'), '/tabby-lane/', port);
console.log(`Serving dist-e2e at http://127.0.0.1:${String(port)}/tabby-lane/`);
