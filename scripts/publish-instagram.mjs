import fs from 'node:fs';
import path from 'node:path';

const IG_GRAPH_BASE = 'https://graph.instagram.com/v21.0';
const RESTAURANTS_PATH = path.resolve(process.cwd(), 'src', 'data', 'restaurants.json');
const PUBLIC_PHOTOS_DIR = path.resolve(process.cwd(), 'public', 'photos');
const SUPPORTED_PHOTO_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;
const MAX_INSTAGRAM_PHOTOS = 20;

function getRestaurantPhotoUrls(entry) {
  const dirPrefix = `/photos/${entry.id}/`;
  const discoveredUrls = [];

  const dirPath = path.join(PUBLIC_PHOTOS_DIR, entry.id);
  if (fs.existsSync(dirPath)) {
    const files = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((d) => d.isFile() && SUPPORTED_PHOTO_EXT.test(d.name))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    for (const file of files) {
      discoveredUrls.push(`${dirPrefix}${file}`);
    }
  }

  if (Array.isArray(entry.photos)) {
    for (const p of entry.photos) {
      if (!p || typeof p !== 'object') continue;
      if (typeof p.file === 'string' && p.file.trim()) continue;
      if (typeof p.url === 'string' && p.url.trim() && !p.url.startsWith(dirPrefix)) {
        discoveredUrls.push(p.url.trim());
      }
    }
  }

  const excludedSet = new Set(
    Array.isArray(entry.instagramExcludedPhotoUrls)
      ? entry.instagramExcludedPhotoUrls
          .filter((u) => typeof u === 'string')
          .map((u) => u.trim())
          .filter(Boolean)
      : [],
  );

  const includedUrls = discoveredUrls.filter((url) => !excludedSet.has(url));

  const coverUrl =
    typeof entry.coverPhotoUrl === 'string' && entry.coverPhotoUrl.trim()
      ? entry.coverPhotoUrl.trim()
      : null;
  if (coverUrl && !excludedSet.has(coverUrl)) {
    const coverIdx = includedUrls.indexOf(coverUrl);
    if (coverIdx > 0) {
      includedUrls.splice(coverIdx, 1);
      includedUrls.unshift(coverUrl);
    }
  }

  if (Array.isArray(entry.instagramPhotoUrls) && entry.instagramPhotoUrls.length > 0) {
    const availableSet = new Set(includedUrls);
    const seen = new Set();
    const ordered = [];
    for (const rawUrl of entry.instagramPhotoUrls) {
      if (typeof rawUrl !== 'string') continue;
      const trimmed = rawUrl.trim();
      if (!trimmed || seen.has(trimmed) || excludedSet.has(trimmed)) continue;
      if (availableSet.has(trimmed) || trimmed.startsWith('https://')) {
        seen.add(trimmed);
        ordered.push(trimmed);
      }
    }
    for (const url of includedUrls) {
      if (!seen.has(url)) {
        seen.add(url);
        ordered.push(url);
      }
    }
    return ordered;
  }

  return includedUrls;
}

const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
if (!accessToken) {
  console.error('Missing INSTAGRAM_ACCESS_TOKEN environment variable.');
  process.exit(1);
}

const githubRepo = process.env.GITHUB_REPOSITORY?.trim() || '';
const githubBranch = process.env.GITHUB_REF_NAME?.trim() || 'main';

function formatVisitDate(isoDate) {
  const parts = String(isoDate || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate || '';
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function buildCaption(entry) {
  if (typeof entry.instagramCaption === 'string' && entry.instagramCaption.trim()) {
    return entry.instagramCaption.trim().slice(0, 2200);
  }
  const stars = entry.michelinStars > 0 ? ` (${'*'.repeat(entry.michelinStars)})` : '';
  const location =
    entry.neighborhood && entry.neighborhood !== entry.city
      ? `${entry.neighborhood}, ${entry.city}`
      : entry.city;

  const lines = [`${entry.name}${stars} — ${location}`];
  const cuisineLabel = [entry.cuisine, entry.cuisineSubtype].filter(Boolean).join(' · ');
  const meta = cuisineLabel ? [cuisineLabel] : [];
  if (entry.visitDate) meta.push(formatVisitDate(entry.visitDate));
  if (typeof entry.rating === 'number') meta.push(`${entry.rating.toFixed(1)}/10`);
  lines.push(meta.join(' · '));
  lines.push('');

  const trimmedSummary = entry.summary?.trim() || '';
  const trimmedReview = entry.review?.trim() || '';
  if (trimmedSummary) {
    lines.push(trimmedSummary);
  }
  if (trimmedReview && trimmedReview !== trimmedSummary) {
    if (trimmedSummary) lines.push('');
    lines.push(trimmedReview);
  }

  const standoutDishes = Array.isArray(entry.photos)
    ? entry.photos
        .filter((p) => p && p.standout && typeof p.dishName === 'string' && p.dishName.trim())
        .map((p) => p.dishName.trim())
    : [];
  if (standoutDishes.length > 0) {
    lines.push('');
    lines.push(`Highlights: ${standoutDishes.join(', ')}`);
  }

  const cityTag = `#${String(entry.city || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}food`;
  lines.push('');
  lines.push(`#howardeatsfood #finedining #foodjournal ${cityTag}`.trim());

  return lines.join('\n').slice(0, 2200);
}

function resolvePublicPhotoUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Empty photo URL');
  }
  const url = rawUrl.trim();

  if (url.startsWith('data:')) {
    throw new Error(
      'Cannot publish inline base64 data URLs. Commit the JPEG to public/photos/ or paste a public HTTPS GitHub URL.',
    );
  }

  if (url.startsWith('https://')) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      throw new Error(`Photo URL must use HTTPS: ${url}`);
    }
    return parsed.toString();
  }

  if (url.startsWith('/photos/')) {
    if (githubRepo) {
      return `https://raw.githubusercontent.com/${githubRepo}/${githubBranch}/public${url}`;
    }
    throw new Error(
      `Run inside GitHub Actions (or set GITHUB_REPOSITORY) to resolve repo photo path: ${url}`,
    );
  }

  if (url.startsWith('/src/assets/')) {
    if (githubRepo) {
      return `https://raw.githubusercontent.com/${githubRepo}/${githubBranch}${url}`;
    }
    throw new Error(
      `Run inside GitHub Actions (or set GITHUB_REPOSITORY) to resolve asset path: ${url}`,
    );
  }

  throw new Error(`Unsupported photo URL format (must be https:// or /photos/...): ${url}`);
}

async function igPost(endpoint, params) {
  const body = new URLSearchParams({ ...params, access_token: accessToken });
  const resp = await fetch(`${IG_GRAPH_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error) {
    throw new Error(data.error?.message || `Instagram API POST ${endpoint} failed (${resp.status})`);
  }
  return data;
}

async function igGet(endpoint, query = {}) {
  const url = new URL(`${IG_GRAPH_BASE}${endpoint}`);
  for (const [k, v] of Object.entries(query)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('access_token', accessToken);
  const resp = await fetch(url);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error) {
    throw new Error(data.error?.message || `Instagram API GET ${endpoint} failed (${resp.status})`);
  }
  return data;
}

async function waitForContainer(creationId) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const data = await igGet(`/${encodeURIComponent(creationId)}`, {
      fields: 'status_code,status',
    });
    if (!data.status_code || data.status_code === 'FINISHED') return;
    if (data.status_code === 'ERROR' || data.status_code === 'EXPIRED') {
      throw new Error(`Instagram container failed: ${data.status || data.status_code}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function resolveAccount() {
  const profile = await igGet('/me', { fields: 'user_id,username' });
  const igUserId = String(profile.user_id || profile.id || '');
  const username = String(profile.username || 'howard.eats.food');
  if (!igUserId) {
    throw new Error('Could not resolve Instagram creator user ID.');
  }
  return { igUserId, username };
}

async function publishRestaurant(entry, account) {
  const photoUrls = getRestaurantPhotoUrls(entry);
  if (photoUrls.length === 0) {
    console.log(`Skipping "${entry.name}" — no included photos found for Instagram.`);
    return false;
  }
  if (photoUrls.length > MAX_INSTAGRAM_PHOTOS) {
    const excess = photoUrls.length - MAX_INSTAGRAM_PHOTOS;
    throw new Error(
      `Cannot publish "${entry.name}" — ${photoUrls.length} photos are included for Instagram (max ${MAX_INSTAGRAM_PHOTOS}). Exclude at least ${excess} photo${excess === 1 ? '' : 's'} on /tools first.`,
    );
  }

  const publicUrls = photoUrls.map((url) => resolvePublicPhotoUrl(url));
  const caption = buildCaption(entry);
  const userSegment = encodeURIComponent(account.igUserId);
  let creationId;

  if (publicUrls.length === 1) {
    const container = await igPost(`/${userSegment}/media`, {
      image_url: publicUrls[0],
      caption,
    });
    creationId = String(container.id);
    await waitForContainer(creationId);
  } else {
    const childIds = [];
    for (const imageUrl of publicUrls) {
      const child = await igPost(`/${userSegment}/media`, {
        image_url: imageUrl,
        is_carousel_item: 'true',
      });
      const childId = String(child.id);
      await waitForContainer(childId);
      childIds.push(childId);
    }
    const carousel = await igPost(`/${userSegment}/media`, {
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      caption,
    });
    creationId = String(carousel.id);
    await waitForContainer(creationId);
  }

  const published = await igPost(`/${userSegment}/media_publish`, {
    creation_id: creationId,
  });
  const mediaId = String(published.id);

  let permalink = `https://www.instagram.com/${account.username}/`;
  let timestamp = new Date().toISOString();
  try {
    const details = await igGet(`/${encodeURIComponent(mediaId)}`, {
      fields: 'id,permalink,timestamp',
    });
    if (details.permalink) permalink = details.permalink;
    if (details.timestamp) timestamp = details.timestamp;
  } catch {
    // Keep profile fallback if permalink query fails
  }

  const record = {
    mediaId,
    permalink,
    publishedAt: timestamp,
    caption,
    mediaType: publicUrls.length > 1 ? 'CAROUSEL' : 'IMAGE',
    username: account.username,
    photoCount: publicUrls.length,
  };

  entry.instagramPosts = [record, ...(Array.isArray(entry.instagramPosts) ? entry.instagramPosts : [])];
  entry.publishToInstagram = false;
  entry.updatedAt = new Date().toISOString();
  console.log(`Published "${entry.name}" to @${account.username}: ${permalink}`);
  return true;
}

async function main() {
  const raw = fs.readFileSync(RESTAURANTS_PATH, 'utf8');
  const restaurants = JSON.parse(raw);

  const queued = restaurants.filter((r) => r.publishToInstagram === true);
  if (queued.length === 0) {
    console.log('No restaurants queued with publishToInstagram: true.');
    return;
  }

  const account = await resolveAccount();
  let publishedCount = 0;

  for (const entry of queued) {
    const ok = await publishRestaurant(entry, account);
    if (ok) publishedCount += 1;
  }

  if (publishedCount > 0) {
    fs.writeFileSync(RESTAURANTS_PATH, `${JSON.stringify(restaurants, null, 2)}\n`, 'utf8');
    console.log(`Updated src/data/restaurants.json with ${publishedCount} published post(s).`);
  }
}

main().catch((err) => {
  console.error('Instagram publish failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
