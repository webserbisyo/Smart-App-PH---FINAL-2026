import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/node_modules/**',
      '**/database.types.ts',
      '**/.turbo/**',
      '**/coverage/**',
      'tooling/fixtures/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        {
          assertionStyle: 'never',
        },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': true,
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
        },
      ],
    },
  },
  // React Hooks
  {
    files: ['**/*.{tsx,jsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  // Installed shadcn components in packages/ui (after React Hooks so it wins; decision T27)
  {
    files: ['packages/ui/src/components/**'],
    rules: {
      '@typescript-eslint/consistent-type-assertions': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      // DiceUI Cropper (founder, 2026-10-26)
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'no-useless-assignment': 'off',
    },
  },
  // Scope @typescript-eslint/no-empty-object-type: off to only installed DiceUI files that declare empty prop interfaces (decision T39, T64)
  {
    files: ['packages/ui/src/components/gauge.tsx', 'packages/ui/src/components/time-picker.tsx'],
    rules: {
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },
  // Scope reportUnusedDisableDirectives: off to only installed files with unused directives (decision T39)
  {
    files: [
      'packages/ui/src/components/reui/data-grid/data-grid-table.tsx',
      'packages/ui/src/components/reui/data-grid/data-grid-table-virtual.tsx',
    ],
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to only installed files with unused vars (decision T39)
  {
    files: [
      'packages/ui/src/components/reui/data-grid/data-grid-table.tsx',
      'packages/ui/src/components/reui/data-grid/data-grid-table-dnd.tsx',
      'packages/ui/src/components/reui/emoji-picker.tsx',
    ],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Scope @typescript-eslint/no-explicit-any: off to installed kanban.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/kanban.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  // Installed evilcharts (decision T77): unused imports, two type-only imports and unused disable directives
  {
    files: ['packages/ui/src/components/evilcharts/**'],
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
  // Scope react-hooks/purity: off to installed event-calendar-event.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar-event.tsx'],
    rules: {
      'react-hooks/purity': 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to installed event-calendar-lib.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar-lib.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to installed event-calendar-month-view.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar-month-view.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to installed event-calendar-resource-view.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar-resource-view.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to installed event-calendar-time-grid.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar-time-grid.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Scope @typescript-eslint/no-unused-vars: off to installed event-calendar.tsx (decision T39)
  {
    files: ['packages/ui/src/components/reui/event-calendar/event-calendar.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  // Next.js plugin (storefront and the landing page, T214)
  {
    files: ['apps/storefront/**/*.{ts,tsx}', 'apps/landing/**/*.{ts,tsx}'],
    plugins: {
      '@next/next': nextPlugin,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
    },
  },
  // CSS walls outside packages/ui (one entry)
  {
    files: [
      'apps/**/*.{ts,tsx,js,jsx}',
      'packages/core/**/*.{ts,tsx}',
      'packages/data/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "JSXAttribute[name.name='style']:not([value.expression.callee.name='cssVars']), JSXAttribute[name.name='className'] Literal[value=/(\\w-\\[|#[0-9a-fA-F]{3,8})/], JSXAttribute[name.name='className'] TemplateElement[value.raw=/(\\w-\\[|#[0-9a-fA-F]{3,8})/], CallExpression[callee.name=/^(cn|cva)$/] Literal[value=/(\\w-\\[|#[0-9a-fA-F]{3,8})/], CallExpression[callee.name=/^(cn|cva)$/] TemplateElement[value.raw=/(\\w-\\[|#[0-9a-fA-F]{3,8})/]",
          message:
            'CSS wall: token classes only. No arbitrary values (\\w-[), no hex colors, and no JSX style attribute unless its value is a cssVars(...) call.',
        },
      ],
    },
  },
  // Import walls for apps/dashboard
  {
    files: ['apps/dashboard/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@smartapp/storefront*',
                '@smartapp/landing*',
                '@smartapp/api*',
                '**/storefront/**',
                '**/landing/**',
                '**/api/**',
              ],
              message: 'Import wall: apps may never import each other.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
          ],
        },
      ],
    },
  },
  // Import walls for apps/storefront
  {
    files: ['apps/storefront/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@smartapp/dashboard*',
                '@smartapp/landing*',
                '@smartapp/api*',
                '**/dashboard/**',
                '**/landing/**',
                '**/api/**',
              ],
              message: 'Import wall: apps may never import each other.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
          ],
        },
      ],
    },
  },
  // Import walls for apps/landing: a still page that reads no shop data (T214)
  {
    files: ['apps/landing/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@smartapp/dashboard*',
                '@smartapp/storefront*',
                '@smartapp/api*',
                '**/dashboard/**',
                '**/storefront/**',
                '**/api/**',
              ],
              message: 'Import wall: apps may never import each other.',
            },
            {
              group: ['@smartapp/data*'],
              message: 'Import wall: the landing page reads no shop data.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
          ],
        },
      ],
    },
  },
  // Import wall: packages/data calls NestJS only (decisions T34, T116: login moved to NestJS, no exceptions left)
  {
    files: ['packages/data/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
          ],
        },
      ],
    },
  },
  // Offline engine wall (decision T176, blueprint 6.1): the engine runs in a browser, in Node tests and later in a
  // native app, so it reaches storage, the network and other tabs only through its ports.
  {
    files: ['packages/data/src/offline/engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'indexedDB',
          'localStorage',
          'sessionStorage',
          'navigator',
          'BroadcastChannel',
          'caches',
          'self',
          'fetch',
        ].map((name) => ({
          name,
          message: 'Offline engine wall: use the ports in engine/ports.ts, not browser globals.',
        })),
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
            {
              group: ['idb', '../web/**', '**/offline/web/**', 'react', 'react-dom'],
              message: 'Offline engine wall: the engine may not import web or React code.',
            },
          ],
        },
      ],
    },
  },
  // Import walls for apps/api
  {
    files: ['apps/api/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@smartapp/dashboard*',
                '@smartapp/storefront*',
                '@smartapp/landing*',
                '**/dashboard/**',
                '**/storefront/**',
                '**/landing/**',
              ],
              message: 'Import wall: apps may never import each other.',
            },
          ],
        },
      ],
    },
  },
  // Import wall: packages/core may not import React or Supabase, nor @smartapp/ui, nor @smartapp/data
  {
    files: ['packages/core/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              message: 'Import wall: packages/core may not import React.',
            },
            {
              name: 'react-dom',
              message: 'Import wall: packages/core may not import React.',
            },
          ],
          patterns: [
            {
              group: [
                'react/*',
                'react-dom/*',
                '@types/react*',
                '@supabase/*',
                '@smartapp/ui*',
                '@smartapp/data*',
              ],
              message:
                'Import wall: packages/core may not import React, Supabase, @smartapp/ui, or @smartapp/data.',
            },
          ],
        },
      ],
    },
  },
  // Import wall: packages/ui may not import @smartapp/data or @supabase/*
  {
    files: ['packages/ui/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@smartapp/data*'],
              message: 'Import wall: packages/ui may not import @smartapp/data.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
          ],
        },
      ],
    },
  },
  // Import wall: files in apps/dashboard/src/features/<a> may not import features/<b>
  {
    files: ['apps/dashboard/src/features/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@smartapp/storefront*',
                '@smartapp/landing*',
                '@smartapp/api*',
                '**/storefront/**',
                '**/landing/**',
                '**/api/**',
              ],
              message: 'Import wall: apps may never import each other.',
            },
            {
              group: ['@supabase/*', '@supabase/**'],
              message: 'Import wall: only apps/api may import @supabase/*.',
            },
            {
              group: ['@/features/**', '**/features/**', '../*/**'],
              message:
                'Import wall: dashboard features may not cross-import. Shared code goes in apps/dashboard/src/app/.',
            },
          ],
        },
      ],
    },
  },
);
