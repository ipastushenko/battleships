// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import n from 'eslint-plugin-n';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Layer rules: dependencies only point "down".
 * controllers → validators/services/representers → repositories/game/models
 */
const layerZones = [
  // pure domain: no IO, no upper layers
  {
    target: './src/game',
    from: [
      './src/services',
      './src/repositories',
      './src/controllers',
      './src/db',
      './src/representers',
      './src/routes',
    ],
    message: 'game/ is pure domain logic: it must not import IO or upper layers.',
  },
  {
    target: './src/models',
    from: ['./src/services', './src/repositories', './src/controllers', './src/db', './src/game'],
    message: 'models/ contains plain types only.',
  },
  {
    target: './src/repositories',
    from: ['./src/services', './src/controllers', './src/representers', './src/routes'],
    message: 'repositories/ only access data.',
  },
  {
    target: './src/services',
    from: ['./src/controllers', './src/routes', './src/representers'],
    message: 'services/ must not depend on the transport layer.',
  },
  {
    target: './src/controllers',
    from: ['./src/db', './src/repositories'],
    message: 'controllers/ must go through services, never the database.',
  },
  {
    target: './src/representers',
    from: ['./src/db', './src/repositories', './src/services', './src/controllers'],
    message: 'representers/ only shape models into public output.',
  },
];

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  n.configs['flat/recommended-module'],
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: './tsconfig.json' })],
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      'import-x/no-default-export': 'error',
      'import-x/no-cycle': 'error',
      'import-x/no-restricted-paths': ['error', { zones: layerZones }],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      // TypeScript resolves imports; the n plugin can't map .js → .ts
      'n/no-missing-import': 'off',
      'n/no-unpublished-import': 'off',
      'n/no-process-exit': 'off',
    },
  },
  {
    // config files are required to use default exports
    files: ['eslint.config.js', 'vitest.config.ts', 'src/db/migrations/**'],
    rules: { 'import-x/no-default-export': 'off' },
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['eslint.config.js'],
    rules: {
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off',
    },
  },
  {
    files: ['tests/**'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },
  prettier,
);
