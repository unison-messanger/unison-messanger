import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
    resolve: {
        alias: [{
            find: /^@unison-messanger\/ui-kit$/,
            replacement: fileURLToPath(new URL('../src/index.ts', import.meta.url)),
        }],
    },
});
