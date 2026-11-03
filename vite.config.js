import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'fs';
const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
export default defineConfig({
  plugins: [preact(), viteSingleFile()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2019', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.js'] },
});
