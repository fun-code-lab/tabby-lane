import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { buildCsp } from './src/app/csp';

/** Adds the CSP `<meta>` to built pages only; the dev server needs inline scripts (NFR-4). */
function cspPlugin(): Plugin {
  return {
    name: 'tabby-lane-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp() },
          injectTo: 'head-prepend',
        },
      ],
    },
  };
}

export default defineConfig(({ mode }) => {
  // The art preview and the touch test page exist in dev and e2e builds, never in the production build (SPEC §6.2).
  const input: Record<string, string> = { main: resolve(import.meta.dirname, 'index.html') };
  if (mode !== 'production') {
    input.art = resolve(import.meta.dirname, 'art.html');
    input.touch = resolve(import.meta.dirname, 'touch.html');
  }

  return {
    base: './',
    plugins: [cspPlugin()],
    build: { outDir: 'dist', target: 'es2022', rolldownOptions: { input } },
  };
});
