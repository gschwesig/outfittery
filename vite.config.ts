import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { thirdPartyLicenses } from './scripts/third-party-licenses.ts';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** Stops the build if the newest change-log entry doesn't match package.json, so the two can't drift apart. */
const checkChangelog = (): Plugin => ({
  name: 'check-changelog',
  buildStart() {
    const log = readFileSync(new URL('./src/changelog.ts', import.meta.url), 'utf8');
    const newest = log.match(/version: '([\d.]+)'/)?.[1];
    if (newest !== version) {
      this.error(`package.json hat Version ${version}, der neueste Eintrag in src/changelog.ts ist ${newest}. Bitte angleichen.`);
    }
  },
});

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [checkChangelog(), thirdPartyLicenses()],
  optimizeDeps: { exclude: ['@imgly/background-removal', 'onnxruntime-web'] },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    // Start page at /, the app itself at /app/.
    rollupOptions: { input: { start: 'index.html', app: 'app/index.html' } },
  },
});
