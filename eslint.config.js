import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['.vercel', 'video', 'dist', 'test-results', 'playwright-report'] },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  // Playwright fixtures call a function named "use".
  { files: ['tests/support/app-test.ts'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
)
