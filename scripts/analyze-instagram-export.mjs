#!/usr/bin/env node
/**
 * Extracts and searches text captions from an extracted Instagram data export
 * (posts_1.json and stories.json) for restaurant reviews and mentions of entries
 * in src/data/restaurants.json.
 *
 * Usage:
 *   node scripts/analyze-instagram-export.mjs <path-to-extracted-instagram-export-dir>
 */
import fs from 'node:fs';
import path from 'node:path';

const exportDir = process.argv[2] ? path.resolve(process.argv[2]) : null;
const restaurantsPath = path.resolve(process.cwd(), 'src', 'data', 'restaurants.json');

if (!exportDir || !fs.existsSync(exportDir)) {
  console.error(
    'Usage: node scripts/analyze-instagram-export.mjs <path-to-extracted-instagram-export-dir>',
  );
  process.exit(1);
}

function fixIgEncoding(str) {
  if (typeof str !== 'string') return '';
  try {
    return Buffer.from(str, 'latin1').toString('utf8');
  } catch {
    return str;
  }
}

function formatTs(ts) {
  if (!ts) return 'unknown-date';
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

function loadCaptions(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const items = Array.isArray(data)
    ? data
    : data.ig_posts || data.ig_stories || Object.values(data).find(Array.isArray) || [];

  const extracted = [];
  for (const item of items) {
    let text = item.title ? fixIgEncoding(item.title) : '';
    let ts = item.creation_timestamp;
    let mediaCount = 0;
    if (Array.isArray(item.media)) {
      mediaCount = item.media.length;
      if (!ts && item.media[0]?.creation_timestamp) ts = item.media[0].creation_timestamp;
      if (!text) {
        const titles = item.media
          .map((m) => (m.title ? fixIgEncoding(m.title) : ''))
          .filter(Boolean);
        text = [...new Set(titles)].join('\n---\n');
      }
    }
    if (text && text.trim()) {
      extracted.push({ date: formatTs(ts), mediaCount, text: text.trim() });
    }
  }
  return extracted;
}

const restaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8'));
const restaurantNames = restaurants.map((r) => r.name.toLowerCase());
const diningPattern =
  /\b(michelin|omakase|tasting menu|restaurant week|course 1|courses|fine dining|kaiseki|bistro|buffet|restaurant|sushi|ramen|wagyu)\b/i;

const postsPath = path.join(exportDir, 'your_instagram_activity', 'media', 'posts_1.json');
const storiesPath = path.join(exportDir, 'your_instagram_activity', 'media', 'stories.json');

const posts = loadCaptions(postsPath);
const stories = loadCaptions(storiesPath);

console.log(`Loaded ${posts.length} posts and ${stories.length} stories with text.`);

console.log('\n=== MATCHING POSTS ===');
for (const p of posts) {
  const lower = p.text.toLowerCase();
  const matched = restaurantNames.filter((n) => lower.includes(n));
  if (matched.length > 0 || diningPattern.test(p.text)) {
    console.log(
      `\n[${p.date}] (${p.mediaCount} media)${matched.length ? ` MATCH: ${matched.join(', ')}` : ''}`,
    );
    console.log(p.text);
  }
}

console.log('\n=== MATCHING STORIES ===');
for (const s of stories) {
  const lower = s.text.toLowerCase();
  const matched = restaurantNames.filter((n) => lower.includes(n));
  if (matched.length > 0 || diningPattern.test(s.text)) {
    console.log(`[${s.date}] ${s.text}`);
  }
}
