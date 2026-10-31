import eslint from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import enforceText from '../eslint-rules/enforce-text.cjs';

export default defineConfig([
    globalIgnores(['dist/**', 'storybook-static/**', 'node_modules/**']),
    eslint.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['src/**/*.{ts,tsx}', '.storybook/**/*.{ts,tsx}'],
        plugins: {
            'react-hooks': reactHooks,
            custom: { rules: { 'enforce-text': enforceText } },
        },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            'custom/enforce-text': 'error',
        },
    },
]);
