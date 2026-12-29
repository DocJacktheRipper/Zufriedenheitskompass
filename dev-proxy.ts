import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { loadEnv, type Plugin } from 'vite';

const TARGETS: Record<string, string> = {
  eu: 'https://api.eu.mistral.ai',
  global: 'https://api.mistral.ai',
};

/** Nur diese Pfade werden weitergeleitet: Gespräch und Spracheingabe. */
const ALLOWED = ['v1/chat/completions', 'v1/audio/transcriptions'];

/**
 * Nur für `npm run dev`: leitet /api/mistral/<region>/… an Mistral weiter und
 * ergänzt den Schlüssel aus .env. So landet er nie im Browser oder im Build.
 */
export function mistralDevProxy(): Plugin {
  return {
    name: 'kompass-mistral-dev-proxy',
    apply: 'serve',
    configureServer(server) {
      const key = loadEnv(server.config.mode, server.config.root, '').MISTRAL_API_KEY?.trim() ?? '';
      server.middlewares.use('/api/mistral', async (req, res) => {
        const url = req.url ?? '/';
        if (url === '/status') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ configured: Boolean(key) }));
          return;
        }
        const [, region = '', ...rest] = url.split('/');
        const target = TARGETS[region];
        const path = rest.join('/');
        if (!key || !target || req.method !== 'POST' || !ALLOWED.includes(path)) {
          res.statusCode = key ? 404 : 401;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const controller = new AbortController();
        res.on('close', () => controller.abort());
        try {
          const upstream = await fetch(`${target}/${path}`, {
            method: 'POST',
            // Bei Sprachaufnahmen multipart/form-data mit Grenze: unverändert weitergeben.
            headers: { 'Content-Type': req.headers['content-type'] ?? 'application/json', Authorization: `Bearer ${key}` },
            body: Buffer.concat(chunks),
            signal: controller.signal,
          });
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json');
          // pipeline statt pipe: Bricht der Browser ab (Pop-up zu), endet das sauber,
          // statt als unbehandelter Fehler den ganzen Entwicklungsserver zu beenden.
          if (upstream.body) await pipeline(Readable.fromWeb(upstream.body as never), res);
          else res.end();
        } catch {
          if (!res.headersSent) res.statusCode = 502;
          if (!res.writableEnded) res.destroy();
        }
      });
    },
  };
}
