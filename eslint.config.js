export default [
 { ignores: ['public/**', '.vercel/**'] },
 {
  files: ['**/*.{js,mjs}'],
  rules: { 'no-unused-vars': ['error', { args: 'all' }] },
 },
];
