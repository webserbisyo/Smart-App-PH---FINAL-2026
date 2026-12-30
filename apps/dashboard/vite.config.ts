import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { serwist } from '@serwist/vite';
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import {
  IOS_SCREENS,
  splashMedia,
  splashSizeName,
} from '../../packages/core/src/rules/ios-screens.ts';

// "New version ready" (T117): each build gets an id, baked into the page and written to /version.json. An open
// dashboard checks the file now and then; a different id means a newer dashboard is live.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || Date.now().toString(36);

function versionFile(): Plugin {
  return {
    name: 'smartapp-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ id: BUILD_ID }),
      });
    },
  };
}

// iPhone and iPad launch pictures (decision T121), light and dark, made by tooling/scripts/dashboard-splash.ts.
// iOS opens white on any screen without one, so every current screen gets a pair.
function launchPictures(): Plugin {
  const tags: HtmlTagDescriptor[] = IOS_SCREENS.flatMap((screen) =>
    (['light', 'dark'] as const).map((theme) => ({
      tag: 'link',
      injectTo: 'head' as const,
      attrs: {
        rel: 'apple-touch-startup-image',
        href: `/splash/dashboard-${splashSizeName(screen)}-${theme}.png`,
        media: `${splashMedia(screen)} and (prefers-color-scheme: ${theme})`,
      },
    })),
  );
  return { name: 'smartapp-launch-pictures', transformIndexHtml: () => tags };
}

export default defineConfig(({ mode }) => {
  // development, preview or production (T100). The hosting sets VITE_APP_ENV; .env files work too.
  const appEnv =
    process.env.VITE_APP_ENV ||
    loadEnv(mode, import.meta.dirname, 'VITE_').VITE_APP_ENV ||
    (mode === 'development' ? 'development' : 'production');
  return {
    plugins: [
      tailwindcss(),
      react(),
      versionFile(),
      launchPictures(),
      // The owner's worker (launch phase 5, Q2): /push-sw.js, alerts, and since T179 the app shell for offline
      // New order. The list below is saved only on a phone turned on for offline sales (about 1.6 MB gzipped):
      // the page, the app's scripts and styles and the dashboard font, with Home's chart (T237); the QR reader and the editor
      // are kept when first opened instead.
      serwist({
        swSrc: 'src/sw/push-sw.ts',
        swDest: 'push-sw.js',
        swUrl: '/push-sw.js',
        globDirectory: 'dist',
        globPatterns: [
          'index.html',
          'assets/*.{js,css}',
          'assets/plus-jakarta-sans-latin-wght-normal-*.woff2',
          'icon-192.png',
          'manifest.webmanifest',
        ],
        globIgnores: ['assets/jsQR-*', 'assets/page-editor-*'],
        manifestTransforms: [
          // A kept script that needs a script left out would fail with no signal: stop the build instead.
          (entries) => {
            for (const { url } of entries.filter((entry) => entry.url.endsWith('.js'))) {
              const code = readFileSync(resolve(import.meta.dirname, 'dist', url), 'utf8');
              const missing = /(?:from|import)\s*["']\.\/((?:jsQR|page-editor)-[^"']+)["']/.exec(
                code,
              );
              if (missing)
                throw new Error(`${url} needs ${missing[1] ?? ''}, not kept for offline`);
            }
            return { manifest: entries, warnings: [] };
          },
        ],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        injectionPoint: 'self.__SW_MANIFEST',
        rollupFormat: 'iife',
        devOptions: { bundle: true },
      }),
    ],
    build: {
      rolldownOptions: {
        output: {
          // Only the editor's own page is left out of the offline files above. A small shared chunk can be
          // called "editor" too (it holds the page rules others use), so the page gets a name of its own.
          chunkFileNames: (chunk) =>
            chunk.facadeModuleId?.endsWith('/features/editor/screens/editor.tsx')
              ? 'assets/page-editor-[hash].js'
              : 'assets/[name]-[hash].js',
        },
      },
    },
    server: {
      port: 5173,
      // Also listen on the Wi-Fi address, so a phone on the same network can open it.
      host: true,
    },
    define: {
      'import.meta.env.VITE_SHOW_KIT': JSON.stringify(process.env.VITE_SHOW_KIT ?? 'false'),
      // Shared packages test this to keep the sample-data tools in preview builds only (T100).
      'process.env.SMARTAPP_PREVIEW': JSON.stringify(appEnv === 'preview' ? '1' : '0'),
      // Always a literal, so `import.meta.env.VITE_APP_ENV === 'preview'` folds away in live builds.
      'import.meta.env.VITE_APP_ENV': JSON.stringify(appEnv),
      // 'dev' while `vite` serves: no update check there.
      'import.meta.env.VITE_BUILD_ID': JSON.stringify(mode === 'development' ? 'dev' : BUILD_ID),
    },
    resolve: {
      alias: {
        '@': resolve(import.meta.dirname, './src'),
        '@smartapp/ui': resolve(import.meta.dirname, '../../packages/ui/src'),
      },
    },
  };
});
