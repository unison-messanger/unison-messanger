import { createRequire } from 'node:module';
import eslint from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const require = createRequire(import.meta.url);
const enforceArrowFc = require('../../core/eslint-rules/enforce-arrow-fc.js');
const enforceText = require('../../eslint-rules/enforce-text.cjs');

export default defineConfig([
  globalIgnores(['dist/**', 'node_modules/**', 'coverage/**', 'config/**', 'scripts/**', 'server/**']),
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      custom: {
        rules: { ...enforceArrowFc.rules, 'enforce-text': enforceText },
      },
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'custom/enforce-arrow-fc': 'error',
      'custom/enforce-text': 'error',
    },
  },
]);
