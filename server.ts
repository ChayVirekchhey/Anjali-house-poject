import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './src/server/db.ts';
import { createApp } from './src/server/app.ts';
import { processDueEventReminders } from './src/server/domain.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const db = getDb();
  const app = createApp(db);

  // Background reminder scheduler every 60s
  processDueEventReminders(db);
  setInterval(() => {
    try {
      processDueEventReminders(db);
    } catch {
      // keep server alive
    }
  }, 60_000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
        const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
        const host = forwardedHost || req.get('host');
        const configuredOrigin = process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL')
          ? process.env.APP_URL.replace(/\/+$/, '')
          : host
            ? `${forwardedProto || req.protocol || 'https'}://${host}`
            : '';
        if (configuredOrigin) {
          const html = fs
            .readFileSync(indexHtml, 'utf8')
            .replace(/content="\/og-image\.jpg"/g, `content="${configuredOrigin}/og-image.jpg"`);
          res.type('html').send(html);
          return;
        }
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Anjali House SIMS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
