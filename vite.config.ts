import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { mistralDevProxy } from './dev-proxy.ts';

/** Im fertigen Build darf die Seite nur mit sich selbst und Mistral sprechen. */
const contentSecurityPolicy: Plugin = {
  name: 'kompass-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; media-src 'self' blob:" />`,
    ),
};

export default defineConfig({
  base: './',
  plugins: [svelte(), mistralDevProxy(), contentSecurityPolicy],
  test: { include: ['tests/**/*.test.ts'] },
});
