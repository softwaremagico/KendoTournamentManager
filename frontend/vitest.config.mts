import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    restoreMocks: true,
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
