import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['dist/']),
  js.configs.recommended,
  tseslint.configs.strict,
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**', 'tests/**'], languageOptions: { globals: globals.node } },
  {
    rules: {
      eqeqeq: 'error',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
