import { createReadStream, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

function isFileInside(base: string, file: string): boolean {
  try {
    return file.startsWith(base + sep) && statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * Minimal static server for the e2e build. Serves `root` under `prefix` (e.g. `/tabby-lane/`),
 * like GitHub Pages does, and answers 404 for everything else (NFR-8).
 */
export function startStaticServer(root: string, prefix: string, port: number): Promise<Server> {
  const base = resolve(root);
  const server = createServer((req, res) => {
    const notFound = () => res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (!pathname.startsWith(prefix)) {
      notFound();
      return;
    }
    let relative = pathname.slice(prefix.length);
    if (relative === '' || relative.endsWith('/')) relative += 'index.html';
    const file = normalize(join(base, relative));
    if (!isFileInside(base, file)) {
      notFound();
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolveStart(server);
    });
  });
}
