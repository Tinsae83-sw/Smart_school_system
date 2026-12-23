import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      'uploads/**',
      'reports/**',
      'private-documents/**',
      'coverage/**'
    ]
  },
  js.configs.recommended,
  {
    files: ['src/**/*.js', '*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node
      }
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-console': 'off',
      'no-useless-catch': 'off'
    }
  },
  {
    files: ['test/**/*.js', 'tests/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  }
];
