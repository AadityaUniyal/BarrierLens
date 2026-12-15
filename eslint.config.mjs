import { FlatCompat } from '@eslint/eslintrc';

// eslint-config-next 15 ships legacy (eslintrc) presets; FlatCompat adapts them to flat config.
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  ...compat.extends('next/core-web-vitals'),
  {
    ignores: ['.next/**', 'node_modules/**', 'scratch/**', '.agents/**', 'test-results/**'],
  },
];

export default config;
