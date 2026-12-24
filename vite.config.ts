import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';

const MANIFEST: Partial<ManifestOptions> = {
  id: '/',
  name: 'Paisa',
  short_name: 'Paisa',
  description: 'Track money sent, pending dues and saved contacts.',
  theme_color: '#000000',
  background_color: '#000000',
  display: 'standalone',
  start_url: '/',
  scope: '/',
  // Raise v when the pictures change, or phones keep the old icon
  icons: [
    {
      src: '/pwa-192x192.png?v=4',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png?v=4',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png?v=4',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

// Same app, but the phone's opening screen is light. index.html and settings.ts pick one.
const LIGHT_MANIFEST = { ...MANIFEST, theme_color: '#000000', background_color: '#ffffff' };

/** Runs the files in api/ on `npm run dev`, as Vercel does, with the keys from .env.local. */
function localApi(): Plugin {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv('development', __dirname, '');
      for (const key of ['GROQ_API_KEY', 'PAISA_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'CRON_SECRET']) {
        if (env[key]) process.env[key] ??= env[key];
      }
      const handle: Connect.NextHandleFunction = async (req, res, next) => {
        const name = (req.url ?? '').slice(1).split('?')[0];
        const file = path.resolve(__dirname, 'api', `${name}.js`);
        // Files starting with _ are shared code, not addresses
        if (!/^[a-z][a-z-]*$/.test(name) || !fs.existsSync(file)) return next();
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk);
          const text = Buffer.concat(chunks).toString('utf8');
          const reply = Object.assign(res, {
            status(code: number) {
              res.statusCode = code;
              return reply;
            },
            json(data: unknown) {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
              return reply;
            },
            send(data: string | Buffer) {
              res.end(data);
              return reply;
            },
          });
          const { default: handler } = await import(pathToFileURL(file).href);
          await handler(Object.assign(req, { body: text ? JSON.parse(text) : undefined }), reply);
        } catch (error) {
          next(error);
        }
      };
      server.middlewares.use('/api', handle);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      localApi(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: MANIFEST,
        workbox: {
          importScripts: ['/push-sw.js'],
          // Bank logos load when they are shown
          globIgnores: ['banks/**'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'light-manifest',
        apply: 'build',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'manifest-light.webmanifest',
            source: JSON.stringify(LIGHT_MANIFEST),
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          // Libraries change rarely, so phones keep them when only the app is updated
          codeSplitting: {
            groups: [
              { name: 'firebase', test: /node_modules[\\/]@?firebase/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
