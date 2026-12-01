import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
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
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Serves the Scene 5 kissing MP3 (whose filename includes `#` and emojis,
      // which Vite's default static middleware strips as URL fragments) at a
      // clean URL-safe route `/origin-kiss-track.mp3` with HTTP Range support
      // in dev and copies it into `dist/origin-kiss-track.mp3` on build.
      {
        name: 'serve-origin-kiss-audio',
        configureServer(server) {
          const sourceFile = path.resolve(
            __dirname,
            'public',
            'In The Night No Control 🖤🔥  Song Lyrics Status #shorts_ #lyrics_.mp3',
          );
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath !== '/origin-kiss-track.mp3') {
              return next();
            }
            if (!fs.existsSync(sourceFile)) {
              res.statusCode = 404;
              res.end('Not found');
              return;
            }
            const stat = fs.statSync(sourceFile);
            const totalSize = stat.size;
            const range = req.headers.range;

            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Cache-Control', 'no-cache');

            if (req.method === 'HEAD') {
              res.setHeader('Content-Length', totalSize);
              res.statusCode = 200;
              res.end();
              return;
            }

            if (range) {
              const match = /^bytes=(\d*)-(\d*)$/.exec(range);
              if (match) {
                const start = match[1] ? parseInt(match[1], 10) : 0;
                const end = match[2] ? parseInt(match[2], 10) : totalSize - 1;
                if (start < totalSize && end < totalSize && start <= end) {
                  res.statusCode = 206;
                  res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
                  res.setHeader('Content-Length', end - start + 1);
                  fs.createReadStream(sourceFile, {start, end}).pipe(res);
                  return;
                }
              }
            }

            res.statusCode = 200;
            res.setHeader('Content-Length', totalSize);
            fs.createReadStream(sourceFile).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const sourceFile = path.resolve(
            __dirname,
            'public',
            'In The Night No Control 🖤🔥  Song Lyrics Status #shorts_ #lyrics_.mp3',
          );
          const distDir = path.resolve(__dirname, 'dist');
          const targetFile = path.resolve(distDir, 'origin-kiss-track.mp3');
          if (fs.existsSync(distDir) && fs.existsSync(sourceFile)) {
            fs.copyFileSync(sourceFile, targetFile);
          }
        },
      },
      // Generates `/precache-manifest.json` containing every hashed JS/CSS bundle, photo,
      // Friend PFP, audio track, Intro Video, icon, and Google Font URL so the offline-first
      // Service Worker can silently precache the entire birthday experience on first visit.
      {
        name: 'generate-offline-precache-manifest',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath !== '/precache-manifest.json') {
              return next();
            }
            const publicDir = path.resolve(__dirname, 'public');
            const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
            const imageAssets: string[] = [];
            if (fs.existsSync(publicDir)) {
              for (const entry of fs.readdirSync(publicDir)) {
                const ext = path.extname(entry).toLowerCase();
                if (imageExts.has(ext)) {
                  imageAssets.push(`/${encodeURIComponent(entry)}`);
                }
              }
            }
            const payload = {
              version: 'morgan-offline-dev',
              generatedAtMs: Date.now(),
              shellAssets: [
                '/',
                '/manifest.webmanifest?v=4',
                '/morgan-icon-192.png?v=4',
                '/morgan-icon-512.png?v=4',
                '/apple-touch-icon.png?v=4',
              ],
              fontStylesheets: [
                'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500;1,9..144,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
              ],
              imageAssets,
              sfxAssets: [
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/button_tiny.mp3',
                'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-down.mp3',
                'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-up-on.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/bell_ring.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/glass.mp3',
                'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-up-off.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/water_droplet_3.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/water_droplet_2.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/cd_tray.mp3',
                'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/snap.mp3',
              ],
              mediaAssets: [
                '/origin-kiss-track.mp3',
                '/Milky%20-%20Just%20The%20Way%20You%20Are%20(Official%20Audio).mp3',
                '/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
                '/3f0dce1d-8e43-41a0-88d7-b4a2bca422b3.mp3',
                '/Video-78055.mp4',
                'https://res.cloudinary.com/yloczgpk/video/upload/Sabrina_Carpenter_Kissing_Screen_Wallpaper_4K_HD.mp4',
              ],
            };
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.statusCode = 200;
            res.end(JSON.stringify(payload, null, 2));
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;

          const shellAssets = new Set<string>([
            '/',
            '/index.html',
            '/manifest.webmanifest?v=4',
            '/morgan-icon-192.png?v=4',
            '/morgan-icon-512.png?v=4',
            '/morgan-icon-maskable-512.png?v=4',
            '/apple-touch-icon.png?v=4',
          ]);
          const imageAssets = new Set<string>();
          const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico']);

          const walk = (dir: string, relPrefix: string) => {
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
              const fullPath = path.join(dir, entry.name);
              const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
              if (entry.isDirectory()) {
                walk(fullPath, relPath);
                continue;
              }
              const ext = path.extname(entry.name).toLowerCase();
              const encodedUrl = `/${relPath
                .split('/')
                .map((seg) => encodeURIComponent(seg))
                .join('/')}`;

              if (relPath.startsWith('assets/') && (ext === '.js' || ext === '.css')) {
                // Skip owner-only dashboard & pad simulator chunks from visitor precache
                const lowerName = entry.name.toLowerCase();
                if (!lowerName.includes('owneranalytics') && !lowerName.includes('redmipadsimulator')) {
                  shellAssets.add(encodedUrl);
                }
              } else if (imageExts.has(ext) && !relPath.startsWith('assets/')) {
                imageAssets.add(encodedUrl);
              }
            }
          };

          walk(distDir, '');

          // Build a deterministic content version from hashed asset names so deploys invalidate cleanly
          const assetFingerprint = Array.from(shellAssets)
            .sort()
            .join('|')
            .split('')
            .reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
            .toString(36)
            .replace('-', 'm');

          const manifest = {
            version: `morgan-offline-${assetFingerprint}`,
            generatedAtMs: Date.now(),
            shellAssets: Array.from(shellAssets),
            fontStylesheets: [
              'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500;1,9..144,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
            ],
            imageAssets: Array.from(imageAssets),
            sfxAssets: [
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/button_tiny.mp3',
              'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-down.mp3',
              'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-up-on.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/bell_ring.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/glass.mp3',
              'https://cdn.jsdelivr.net/gh/joshwcomeau/use-sound@main/stories/sounds/pop-up-off.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/water_droplet_3.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/water_droplet_2.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/cd_tray.mp3',
              'https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/snap.mp3',
            ],
            mediaAssets: [
              '/origin-kiss-track.mp3',
              '/Milky%20-%20Just%20The%20Way%20You%20Are%20(Official%20Audio).mp3',
              '/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
              '/3f0dce1d-8e43-41a0-88d7-b4a2bca422b3.mp3',
              '/Video-78055.mp4',
              'https://res.cloudinary.com/yloczgpk/video/upload/Sabrina_Carpenter_Kissing_Screen_Wallpaper_4K_HD.mp4',
            ],
          };

          const manifestJson = JSON.stringify(manifest, null, 2);
          fs.writeFileSync(
            path.resolve(distDir, 'precache-manifest.json'),
            manifestJson,
            'utf-8',
          );
          fs.writeFileSync(
            path.resolve(distDir, 'offline-manifest.json'),
            manifestJson,
            'utf-8',
          );

          // Stamp deterministic build version into dist/sw.js so every new Vercel deployment
          // guarantees a byte-changed Service Worker file for instant Chrome PWA update detection.
          const distSwPath = path.resolve(distDir, 'sw.js');
          if (fs.existsSync(distSwPath)) {
            const rawSw = fs.readFileSync(distSwPath, 'utf-8');
            const stampedSw = rawSw.replace(
              "const SW_BUILD_VERSION = 'dev';",
              `const SW_BUILD_VERSION = '${manifest.version}';`,
            );
            fs.writeFileSync(distSwPath, stampedSw, 'utf-8');
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string): string | undefined {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (
              id.includes('/node_modules/firebase/') ||
              id.includes('/node_modules/@firebase/')
            ) {
              return 'vendor-firebase';
            }
            if (
              id.includes('/node_modules/motion/') ||
              id.includes('/node_modules/framer-motion/')
            ) {
              return 'vendor-motion';
            }
            if (id.includes('/node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            return undefined;
          },
        },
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
