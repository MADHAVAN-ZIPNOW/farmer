import js from '@eslint/js';
import globals from 'globals';
import nodePlugin from 'eslint-plugin-n';

export default [
  { ignores: ['node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  nodePlugin.configs['flat/recommended-module'],
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.node,
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    settings: { node: { version: '>=20.0.0' } },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-throw-literal': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'require-await': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': 'error',

      // Node.js 20 server rules (eslint-plugin-n)
      'n/no-unsupported-features/node-builtins': [
        'error',
        { version: '>=20.0.0', allowExperimental: true, ignores: ['fetch'] }, // fetch is stable in Node 20
      ],
      'n/no-unsupported-features/es-syntax': ['error', { version: '>=20.0.0' }],
      'n/handle-callback-err': 'error',
      'n/no-callback-literal': 'error',
      'n/no-deprecated-api': 'error',
      'n/no-sync': 'error',
      'n/no-process-exit': 'error',
      'n/prefer-node-protocol': 'error',
      'n/prefer-promises/fs': 'error',
      'n/prefer-promises/dns': 'error',

      // Async error handling (Express 5 forwards rejected handler promises)
      'no-async-promise-executor': 'error',
      'no-promise-executor-return': 'error',
      'no-return-await': 'error',
      'no-await-in-loop': 'error',
      'no-shadow': 'error',

      // Unsafe globals and APIs
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-globals': ['error', 'escape', 'unescape'],
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'binding', message: 'Unsafe internal API.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Buffer'][callee.property.name='allocUnsafe']",
          message: 'Buffer.allocUnsafe may expose uninitialised memory; use Buffer.alloc.',
        },
        {
          selector:
            "CallExpression[callee.property.name='write'][callee.object.object.name='process'][callee.object.property.name=/^(stdout|stderr)$/]",
          message: 'Write output through src/logger.js, the approved logging path.',
        },
      ],
    },
  },
  {
    // The approved logging path is the only module allowed to write to the process streams.
    files: ['src/logger.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Buffer'][callee.property.name='allocUnsafe']",
          message: 'Buffer.allocUnsafe may expose uninitialised memory; use Buffer.alloc.',
        },
      ],
    },
  },
  {
    // Tests may read fixtures synchronously and use concise promise wrappers.
    files: ['test/**/*.js'],
    rules: { 'n/no-sync': 'off', 'no-promise-executor-return': 'off' },
  },
  {
    // CLI tools may print to the terminal.
    files: ['scripts/**/*.js'],
    rules: {
      'no-console': 'off',
      'n/no-process-exit': 'off',
      'n/no-sync': 'off',
      'no-restricted-syntax': 'off',
    },
  },
];
