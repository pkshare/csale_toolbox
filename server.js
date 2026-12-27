import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const distDir = path.join(__dirname, 'dist');
const assetsDir = path.join(distDir, 'assets');
const indexHtmlPath = path.join(distDir, 'index.html');

app.disable('x-powered-by');

// Long-term immutable cache for Vite content-hashed asset bundles
app.use(
  '/assets',
  express.static(assetsDir, {
    maxAge: '1y',
    immutable: true,
  })
);

// Missing hashed assets should 404 rather than fall through to index.html
app.use('/assets', (_req, res) => {
  res.status(404).end();
});

// Serve other static files (favicons, manifests) without caching index.html
app.use(
  express.static(distDir, {
    index: false,
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html') || filePath.endsWith('.zip')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    },
  })
);

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// SPA fallback — never cache index.html so Cloud Run deploys never serve stale bundles
app.get('/{*splat}', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(indexHtmlPath);
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Closet Sale Toolbox running at http://localhost:${port}`);
});
