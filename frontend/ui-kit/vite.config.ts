import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    build: {
        lib: {
            entry: {
                index: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
                phone: fileURLToPath(new URL('./src/common/lib/phone/index.ts', import.meta.url)),
            },
            formats: ['es', 'cjs'],
            fileName: (format, name) => `${name}.${format === 'es' ? 'js' : 'cjs'}`,
            cssFileName: 'styles',
        },
        rollupOptions: {
            external: (id) => /^(react|react-dom|libphonenumber-js)(\/|$)/.test(id),
            // Keep component modules available for route splitting in the app.
            output: { preserveModules: true },
        },
        sourcemap: true,
    },
});
