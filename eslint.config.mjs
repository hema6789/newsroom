import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/dist-web/**', '**/.expo/**', '**/expo-env.d.ts'] },
  ...tseslint.configs.recommended,
];
