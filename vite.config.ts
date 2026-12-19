import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const VIRTUAL_PHOTOS_ID = 'virtual:restaurant-photos';
const RESOLVED_VIRTUAL_PHOTOS_ID = `\0${VIRTUAL_PHOTOS_ID}`;
const SUPPORTED_PHOTO_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;

function scanPublicPhotos(photosRoot: string): Record<string, string[]> {
  const manifest: Record<string, string[]> = {};
  if (!fs.existsSync(photosRoot)) {
    return manifest;
  }

  const dirs = fs
    .readdirSync(photosRoot, {withFileTypes: true})
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const dir of dirs) {
    const dirPath = path.join(photosRoot, dir.name);
    const files = fs
      .readdirSync(dirPath, {withFileTypes: true})
      .filter((entry) => entry.isFile() && SUPPORTED_PHOTO_EXT.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'}));

    if (files.length > 0) {
      manifest[dir.name] = files;
    }
  }

  return manifest;
}

function restaurantPhotosPlugin(): Plugin {
  const photosRoot = path.resolve(__dirname, 'public/photos');

  return {
    name: 'restaurant-photos-manifest',
    resolveId(id) {
      if (id === VIRTUAL_PHOTOS_ID) {
        return RESOLVED_VIRTUAL_PHOTOS_ID;
      }
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_PHOTOS_ID) {
        const manifest = scanPublicPhotos(photosRoot);
        return `export default ${JSON.stringify(manifest)};`;
      }
    },
    configureServer(server) {
      if (process.env.DISABLE_HMR === 'true') {
        return;
      }
      const reloadIfPhotoChanged = (changedPath: string) => {
        const resolved = path.resolve(changedPath);
        if (resolved === photosRoot || resolved.startsWith(`${photosRoot}${path.sep}`)) {
          const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_PHOTOS_ID);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
          server.ws.send({type: 'full-reload'});
        }
      };

      server.watcher.add(photosRoot);
      server.watcher.on('add', reloadIfPhotoChanged);
      server.watcher.on('unlink', reloadIfPhotoChanged);
      server.watcher.on('addDir', reloadIfPhotoChanged);
      server.watcher.on('unlinkDir', reloadIfPhotoChanged);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      restaurantPhotosPlugin(),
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
    ],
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
