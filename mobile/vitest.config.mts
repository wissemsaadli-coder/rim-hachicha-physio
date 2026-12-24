import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: { alias: { '@shared': at('../client/src/lib'), '@locales': at('../client/src/i18n/locales'), '@': at('./src') } },
  test: { include: ['tests/**/*.test.ts'] },
});
