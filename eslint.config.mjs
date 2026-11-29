import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/.expo/**', '**/expo-env.d.ts'] },
  ...tseslint.configs.recommended,
];
