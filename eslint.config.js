import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**', 'tests/**'], languageOptions: { globals: globals.node } },
  { files: ['tests/browser/**'], languageOptions: { globals: globals.browser } },
  { rules: { eqeqeq: 'error', 'no-shadow': 'error', 'no-var': 'error', 'prefer-const': 'error' } },
];
