import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
    resolve: {
        alias: {
            'auth/client': path.resolve(__dirname, '../microfonts/auth/src/client.ts'),
            '@': path.resolve(__dirname, 'src'),
        },
    },
    test: {
        include: ['src/**/*.test.{ts,tsx}'],
        environment: 'node',
    },
});
