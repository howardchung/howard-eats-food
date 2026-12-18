#!/usr/bin/env node
/**
 * Build-time Static Site Generator (SSG) for Howard Eats Food.
 * Pre-renders `/` and every `/restaurants/<id>/index.html` into standalone static HTML
 * with per-page <title>, <meta name="description">, and OpenGraph tags.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const ssrDir = path.join(rootDir, 'dist-ssr');
const templatePath = path.join(distDir, 'index.html');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyPageMeta(template, route) {
  const safeTitle = escapeHtml(route.title);
  const safeDesc = escapeHtml(route.description);
  const safeType = escapeHtml(route.ogType);

  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    () => `<meta name="description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    () => `<meta property="og:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
    () => `<meta property="og:description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/,
    () => `<meta property="og:type" content="${safeType}" />`,
  );

  const extraHeadTags = route.ogImage
    ? `<meta property="og:image" content="${escapeHtml(route.ogImage)}" />`
    : '';
  html = html.replace('<!--app-head-->', () => extraHeadTags);

  return html;
}

async function main() {
  if (!fs.existsSync(templatePath)) {
    throw new Error('dist/index.html not found. Run the client Vite build first.');
  }

  const ssrEntryCandidates = [
    path.join(ssrDir, 'entry-server.js'),
    path.join(ssrDir, 'entry-server.mjs'),
  ];
  const ssrEntryPath = ssrEntryCandidates.find((candidate) => fs.existsSync(candidate));
  if (!ssrEntryPath) {
    throw new Error('dist-ssr/entry-server.js not found. Run the Vite SSR build first.');
  }

  const template = fs.readFileSync(templatePath, 'utf-8');

  // Preserve a clean client-mount shell as 404.html for newly added localStorage routes
  const fallbackHtml = template
    .replace('<!--app-head-->', () => '')
    .replace('<!--app-html-->', () => '');
  fs.writeFileSync(path.join(distDir, '404.html'), fallbackHtml, 'utf-8');

  const serverModule = await import(pathToFileURL(ssrEntryPath).href);
  const routes = serverModule.getPrerenderRoutes();

  for (const route of routes) {
    const appHtml = serverModule.renderRoute(route.url);
    const pageHtml = applyPageMeta(template, route).replace('<!--app-html-->', () => appHtml);

    const outFile = path.join(distDir, route.outputPath);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, pageHtml, 'utf-8');
  }

  // Clean temporary SSR bundle directory
  fs.rmSync(ssrDir, { recursive: true, force: true });

  console.log(`Pre-rendered ${routes.length} static HTML pages into dist/`);
}

main().catch((err) => {
  console.error('Static pre-render failed:', err);
  process.exit(1);
});
