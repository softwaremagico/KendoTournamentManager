import {fileURLToPath} from 'node:url';
import {transformAsync} from '@babel/core';
import angularLinker from '@angular/compiler-cli/linker/babel';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  // wizardry-theme is consumed from its partially compiled FESM output. The
  // Angular CLI linker normally processes it, but Vitest does not, so apply the
  // same linker transform to both source and prebundled wizardry modules.
  plugins: [{
    name: 'link-wizardry-angular-package',
    enforce: 'pre',
    async transform(code, id) {
      const clean = id.split('?')[0];
      const isSource = clean.includes('@biit-solutions/wizardry-theme') && clean.endsWith('.mjs');
      const isPrebundled = clean.includes('@biit-solutions_wizardry-theme_') && clean.endsWith('.js');
      if (!isSource && !isPrebundled) {
        return null;
      }
      const result = await transformAsync(code, {
        filename: clean,
        babelrc: false,
        configFile: false,
        plugins: [angularLinker],
        compact: false,
        sourceMaps: false
      });
      return result?.code ? {code: result.code} : null;
    }
  }],
  cacheDir: process.env['VITEST_CACHE_DIR'] ?? 'node_modules/.vite/vitest',
  optimizeDeps: {
    exclude: ['@biit-solutions/wizardry-theme', '@biit-solutions/biit-icons-collection', '@biit-solutions/wizardry-fonts']
  },
  test: {
    restoreMocks: true,
    setupFiles: ['src/test-vitest.setup.ts'],
    server: {
      deps: {
        inline: [/wizardry-theme/]
      }
    }
  },
  resolve: {
    alias: [
      {
        find: /^@biit-solutions\/biit-icons-collection$/,
        replacement: fileURLToPath(new URL('./node_modules/@biit-solutions/biit-icons-collection/index.mjs', import.meta.url))
      }
    ]
  }
});
