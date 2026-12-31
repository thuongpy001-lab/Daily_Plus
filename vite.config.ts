import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import zlib from 'zlib';

interface CachedArtifact {
  sig: string;
  raw: Buffer;
  gz: Buffer;
}

function computePreviewSignature(rootDir: string): string {
  const hash = crypto.createHash('sha1');
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, {withFileTypes: true});
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        try {
          const st = fs.statSync(full);
          hash.update(`${path.relative(rootDir, full)}:${st.mtimeMs}:${st.size}\n`);
        } catch {
          // ignore transient files
        }
      }
    }
  };
  walk(path.join(rootDir, 'src'));
  for (const extra of ['firebase-applet-config.json', 'index.html', 'package.json']) {
    try {
      const full = path.join(rootDir, extra);
      const st = fs.statSync(full);
      hash.update(`${extra}:${st.mtimeMs}:${st.size}\n`);
    } catch {
      // ignore missing optional files
    }
  }
  return hash.digest('hex').slice(0, 12);
}

function collectViteEnvDefines(): Record<string, string> {
  const defines: Record<string, string> = {
    'import.meta.env.PROD': 'false',
    'import.meta.env.DEV': 'true',
    'import.meta.env.MODE': '"development"',
    'import.meta.env.BASE_URL': '"/"',
    'import.meta.env.SSR': 'false',
    'process.env.NODE_ENV': '"production"',
  };
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('VITE_') && typeof value === 'string') {
      defines[`import.meta.env.${key}`] = JSON.stringify(value);
    }
  }
  return defines;
}

function aiStudioPreviewBundlePlugin(): Plugin {
  let jsCache: CachedArtifact | null = null;
  let cssCache: CachedArtifact | null = null;
  let inflightJs: Promise<CachedArtifact> | null = null;
  let inflightCss: Promise<CachedArtifact> | null = null;

  return {
    name: 'ai-studio-preview-bundle',
    apply: 'serve',
    configureServer(server) {
      if (process.env.DISABLE_HMR !== 'true') return;
      const rootDir = server.config.root;

      const buildJs = async (sig: string): Promise<CachedArtifact> => {
        if (jsCache && jsCache.sig === sig) return jsCache;
        if (inflightJs) return inflightJs;
        inflightJs = (async () => {
          try {
            const result = await esbuild.build({
              entryPoints: [path.join(rootDir, 'src/main.tsx')],
              bundle: true,
              write: false,
              format: 'esm',
              platform: 'browser',
              target: ['es2020'],
              minify: true,
              jsx: 'automatic',
              alias: {'@': rootDir},
              define: collectViteEnvDefines(),
              plugins: [
                {
                  name: 'ai-preview-stubs',
                  setup(build) {
                    build.onResolve({filter: /^virtual:/}, (args) => ({
                      path: args.path,
                      namespace: 'virtual-stub',
                    }));
                    build.onLoad({filter: /.*/, namespace: 'virtual-stub'}, () => ({
                      contents: 'export const registerSW = () => () => {};',
                      loader: 'js',
                    }));
                    build.onLoad({filter: /\.css$/}, () => ({
                      contents: '',
                      loader: 'js',
                    }));
                  },
                },
              ],
            });
            const raw = Buffer.from(result.outputFiles[0].contents);
            const gz = zlib.gzipSync(raw, {level: 6});
            jsCache = {sig, raw, gz};
            return jsCache;
          } finally {
            inflightJs = null;
          }
        })();
        return inflightJs;
      };

      const buildCss = async (sig: string): Promise<CachedArtifact> => {
        if (cssCache && cssCache.sig === sig) return cssCache;
        if (inflightCss) return inflightCss;
        inflightCss = (async () => {
          try {
            const mod = server.moduleGraph.getModuleById(path.join(rootDir, 'src/index.css'));
            if (mod) server.moduleGraph.invalidateModule(mod);
            const transformed = await server.transformRequest('/src/index.css?direct');
            const cssText = transformed?.code ?? '';
            const raw = Buffer.from(cssText, 'utf8');
            const gz = zlib.gzipSync(raw, {level: 6});
            cssCache = {sig, raw, gz};
            return cssCache;
          } finally {
            inflightCss = null;
          }
        })();
        return inflightCss;
      };

      const sendCached = (
        req: import('http').IncomingMessage,
        res: import('http').ServerResponse,
        contentType: string,
        artifact: CachedArtifact
      ) => {
        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        res.statusCode = 200;
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Vary', 'Accept-Encoding');
        if (acceptEncoding.includes('gzip')) {
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', artifact.gz.length);
          res.end(artifact.gz);
        } else {
          res.setHeader('Content-Length', artifact.raw.length);
          res.end(artifact.raw);
        }
      };

      // Warm up preview bundle asynchronously right when server boots
      const initialSig = computePreviewSignature(rootDir);
      void buildCss(initialSig).catch(() => {});
      void buildJs(initialSig).catch(() => {});

      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' || !req.url) return next();
        const urlPath = req.url.split('?')[0];

        if (urlPath === '/__ai_preview/app.js') {
          try {
            const sig = computePreviewSignature(rootDir);
            const artifact = await buildJs(sig);
            sendCached(req, res, 'text/javascript; charset=utf-8', artifact);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(`throw new Error(${JSON.stringify('Lỗi build preview: ' + message.slice(0, 200))});`);
          }
          return;
        }

        if (urlPath === '/__ai_preview/app.css') {
          try {
            const sig = computePreviewSignature(rootDir);
            const artifact = await buildCss(sig);
            sendCached(req, res, 'text/css; charset=utf-8', artifact);
          } catch (err) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/css; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(`/* preview css error: ${String(err).replace(/\*\//g, '')} */`);
          }
          return;
        }

        if (urlPath === '/' || urlPath === '/index.html') {
          try {
            const sig = computePreviewSignature(rootDir);
            const htmlPath = path.join(rootDir, 'index.html');
            let html = fs.readFileSync(htmlPath, 'utf8');
            html = html.replace(
              '</head>',
              `    <link rel="stylesheet" href="/__ai_preview/app.css?v=${sig}" />\n  </head>`
            );
            html = html.replace(
              /<script\s+type="module"\s+src="\/src\/main\.tsx"><\/script>/,
              `<script type="module" src="/__ai_preview/app.js?v=${sig}"></script>`
            );
            const raw = Buffer.from(html, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Length', raw.length);
            res.end(raw);
          } catch {
            next();
          }
          return;
        }

        return next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      aiStudioPreviewBundlePlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          lang: 'vi',
          name: 'Quản Lý Tài Chính Cá Nhân',
          short_name: 'Hũ Tài Chính',
          description: 'Ứng dụng phân bổ ngân sách, chia quỹ thu nhập hàng tháng, lịch âm và kho cá nhân.',
          theme_color: '#7B1117',
          background_color: '#FBF4E9',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-push.js?v=2'],
          navigateFallbackDenylist: [/^\/__\//, /^\/api\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            '**/index-standalone.html',
            '**/sw-push.js',
            '**/assets/aistudio/image_68334061.png',
            '**/assets/aistudio/image_0a9eedfe.png',
            '**/assets/aistudio/image_d0029848.png',
            '**/assets/aistudio/image_af9971b9.png',
            '**/assets/aistudio/image_ffc33af4.png',
            '**/assets/aistudio/image_b603ee0c.png',
            '**/assets/aistudio/image_f9e3739b.png',
          ],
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
            {
              urlPattern: /\/assets\/tet2027\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'tet-2027-assets-cache',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
