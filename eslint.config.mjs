// Only rules that catch real bugs tsc misses, plus house patterns agents keep re-copying instead of
// using the helper. Style, size and copies have their own checks (scripts/lint-check.mjs runs this
// with a shrink-only baseline). COMPLEXITY is gated apart by scripts/complexity-check.mjs, which
// counts points over each limit so an already-complex function cannot quietly grow.
import reactHooks from 'eslint-plugin-react-hooks';
import sonarjs from 'eslint-plugin-sonarjs';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export const COMPLEXITY = {
  'sonarjs/cognitive-complexity': ['error', 15],
  'max-depth': ['error', 4],
  'max-params': ['error', 5],
  'max-nested-callbacks': ['error', 4],
};

const BANNED = [
  {
    selector:
      "CallExpression[callee.name='useEffect'] > ArrowFunctionExpression > BlockStatement[body.length=3][body.0.type='IfStatement'][body.0.test.operator='!'][body.0.consequent.type='ReturnStatement']:has(CallExpression:matches([callee.property.name='setTimeout'], [callee.name='setTimeout']) CallExpression[callee.name=/^set[A-Z]/][arguments.0.type='Literal'])",
    message: 'Timed reset effect: use useAutoClear (src/hooks/useAutoClear.ts).',
  },
  {
    selector: "JSXOpeningElement[name.name=/^(?!iframe$)[a-z]/] > JSXAttribute[name.name='title']",
    message: 'Native title tooltip: use data-tooltip (TooltipLayer).',
  },
  {
    selector:
      "JSXOpeningElement[name.object.name='motion'] > JSXAttribute[name.name='key'] > JSXExpressionContainer > Identifier[name=/(tab|page|view|route|step|section)$/i]",
    message: 'Hand-keyed page swap: use PageSwap (src/components/motion/PageSwap.tsx).',
  },
  {
    selector: [
      "Program:has(ImportDeclaration[source.value='zustand']) > VariableDeclaration > VariableDeclarator > CallExpression:matches([callee.name='create'], [callee.callee.name='create'])",
      "Program:has(ImportDeclaration[source.value='zustand']) > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > CallExpression:matches([callee.name='create'], [callee.callee.name='create'])",
    ].join(', '),
    message: 'Module-level zustand store: wrap it in keepAcrossHmr(import.meta.hot, () => create(...)) (src/store/keepAcrossHmr.ts).',
  },
];

export default defineConfig(
  { ignores: ['**/*.d.ts', 'src/**/gen/**'] },
  {
    files: ['src/**/*.{ts,tsx}', 'src-tauri/companion-web-src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: { '@typescript-eslint': tseslint.plugin, 'react-hooks': reactHooks, sonarjs },
    rules: {
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-restricted-syntax': ['error', ...BANNED],
      'no-restricted-imports': ['error', { paths: [
        { name: 'lucide-react', message: 'Use @/components/icons/blade/icons.' },
        { name: '@iconify/react', message: 'Use @/components/icons/blade/icons; brand logos go through BrandIcon.' },
      ] }],
      ...COMPLEXITY,
    },
  },
);
