import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Các pattern bị cấm trong AGENTS.md, ép bằng lint để CI chặn được.
const bannedImports = {
  paths: [
    { name: 'gridfs-stream', message: 'Cấm gridfs-stream (bỏ bảo trì). Media đi Cloudinary signed upload.' },
    { name: 'multer-gridfs-storage', message: 'Cấm lưu file vào GridFS. Dùng multer memoryStorage + Cloudinary.' },
    { name: 'firebase', message: 'Firebase v8 namespace API bị cấm. Import modular: firebase/app, firebase/auth.' },
    { name: 'react-dom', importNames: ['render', 'hydrate'], message: 'React 19 đã gỡ ReactDOM.render. Dùng createRoot từ react-dom/client.' },
  ],
  patterns: [{ group: ['firebase/compat', 'firebase/compat/*'], message: 'firebase/compat là API v8. Dùng modular v10.' }],
}

const bannedSyntax = [
  {
    selector: "MemberExpression[object.name='ReactDOM'][property.name=/^(render|hydrate)$/]",
    message: 'React 19 đã gỡ ReactDOM.render/hydrate. Dùng createRoot/hydrateRoot.',
  },
  {
    selector: "Literal[value=/https?:\\/\\/[^\\s'\"]*herokuapp\\.com/i]",
    message: 'Không viết cứng URL herokuapp. Đọc base URL từ env (VITE_API_URL).',
  },
  {
    selector: 'TemplateElement[value.raw=/https?:\\/\\/[^\\s]*herokuapp\\.com/i]',
    message: 'Không viết cứng URL herokuapp. Đọc base URL từ env (VITE_API_URL).',
  },
]

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.patches/**',
      'Claude outputs/**',
      // Fixture cố ý chứa lỗi cho MCP audit server (EX3-T2).
      'packages/mcp-audit-server/fixtures/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-restricted-imports': ['error', bannedImports],
      'no-restricted-syntax': ['error', ...bannedSyntax],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Cho phép `declare global { namespace Express { ... } }` (augment Request ở apps/api).
      '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    ...jsxA11y.flatConfigs.recommended,
    files: ['apps/web/**/*.tsx'],
  },
)
