/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';

// The course data files (data/) are served as-is at <base>/data/ and read by the engine
// at runtime, exactly as the desktop program reads them. The site uses notation 2 only, so
// data/syntax1/ (kept for the engine's tests) is not served.
function courseData(): Plugin {
  const dataDir = join(__dirname, 'data');
  const notation1 = join(dataDir, 'syntax1');
  const served = (file: string) => file.startsWith(dataDir + sep) && file !== notation1 && !file.startsWith(notation1 + sep);
  return {
    name: 'course-data',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const base = server.config.base;
        const url = decodeURIComponent((req.url ?? '').split('?')[0]);
        if (!url.startsWith(base + 'data/')) return next();
        const file = normalize(join(dataDir, url.slice((base + 'data/').length)));
        if (!served(file) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404; // a missing data file must not fall through to index.html
          return res.end('not found');
        }
        res.setHeader('Content-Type', file.endsWith('.pdf') ? 'application/pdf' : 'text/plain; charset=utf-8');
        res.end(readFileSync(file));
      });
    },
    writeBundle(options) {
      cpSync(dataDir, join(options.dir ?? 'dist', 'data'), { recursive: true, filter: (file) => file === dataDir || served(file) });
    },
  };
}

export default defineConfig({
  base: '/logic2010/',
  plugins: [react(), courseData()],
  server: {
    proxy: { '/logic2010/api': 'http://127.0.0.1:8710' },
  },
  test: {
    globals: true,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'server/**/*.test.ts'],
    testTimeout: 120000,
  },
});
