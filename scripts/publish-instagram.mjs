import fs from 'node:fs';
import path from 'node:path';

const IG_LOGIN_GRAPH_BASE = 'https://graph.instagram.com/v21.0';
const FB_GRAPH_BASE = 'https://graph.facebook.com/v21.0';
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

const accessToken = (process.env.INSTAGRAM_ACCESS_TOKEN || '')
  .trim()
  .replace(/^Bearer\s+/i, '')
  .replace(/^['"]+|['"]+$/g, '')
  .replace(/\s+/g, '');

if (!accessToken) {
  console.error('Missing INSTAGRAM_ACCESS_TOKEN environment variable.');
  process.exit(1);
}

const isFacebookGraphToken = /^EAA/i.test(accessToken);
const GRAPH_BASE = isFacebookGraphToken ? FB_GRAPH_BASE : IG_LOGIN_GRAPH_BASE;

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

function formatApiError(data, fallbackMessage) {
  const baseMessage = data?.error?.message || fallbackMessage;
  if (/cannot parse access token/i.test(baseMessage)) {
    const tokenHint = accessToken.startsWith('EAA')
      ? 'EAA...'
      : accessToken.startsWith('IG')
        ? 'IG...'
        : 'unknown prefix';
    return `${baseMessage} (host=${GRAPH_BASE}, token=${tokenHint}, length=${accessToken.length}). Check that the INSTAGRAM_ACCESS_TOKEN GitHub secret contains the raw Meta/Instagram token with no extra characters.`;
  }
  return baseMessage;
}

async function igPost(endpoint, params) {
  const body = new URLSearchParams({ ...params, access_token: accessToken });
  const resp = await fetch(`${GRAPH_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error) {
    throw new Error(formatApiError(data, `Instagram API POST ${endpoint} failed (${resp.status})`));
  }
  return data;
}

async function igGet(endpoint, query = {}) {
  const url = new URL(`${GRAPH_BASE}${endpoint}`);
  for (const [k, v] of Object.entries(query)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('access_token', accessToken);
  const resp = await fetch(url);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error) {
    throw new Error(formatApiError(data, `Instagram API GET ${endpoint} failed (${resp.status})`));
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
  if (!isFacebookGraphToken) {
    const profile = await igGet('/me', { fields: 'user_id,username' });
    const igUserId = String(profile.user_id || profile.id || '');
    const username = String(profile.username || 'howard.eats.food');
    if (!igUserId) {
      throw new Error('Could not resolve Instagram creator user ID.');
    }
    return { igUserId, username };
  }

  const explicitAccountId = process.env.INSTAGRAM_ACCOUNT_ID?.trim();
  if (explicitAccountId) {
    const profile = await igGet(`/${encodeURIComponent(explicitAccountId)}`, {
      fields: 'id,username',
    });
    return {
      igUserId: String(profile.id || explicitAccountId),
      username: String(profile.username || 'howard.eats.food'),
    };
  }

  // Page access tokens expose instagram_business_account directly on /me
  try {
    const me = await igGet('/me', {
      fields: 'id,name,instagram_business_account{id,username}',
    });
    if (me.instagram_business_account?.id) {
      return {
        igUserId: String(me.instagram_business_account.id),
        username: String(me.instagram_business_account.username || 'howard.eats.food'),
      };
    }
  } catch {
    // System User / Facebook User tokens resolve connected pages via /me/accounts instead
  }

  const accounts = await igGet('/me/accounts', {
    fields: 'id,name,instagram_business_account{id,username}',
    limit: '50',
  });
  const pages = Array.isArray(accounts.data) ? accounts.data : [];
  const connected = pages
    .map((p) => p?.instagram_business_account)
    .filter((ig) => ig && ig.id);

  const preferred =
    connected.find((ig) => String(ig.username || '').toLowerCase() === 'howard.eats.food') ||
    connected[0];

  if (!preferred?.id) {
    throw new Error(
      'Could not find a linked Instagram Business/Creator account via Facebook Graph API. Link @howard.eats.food to a Facebook Page assigned to this token (with pages_show_list + instagram_content_publish), or set the INSTAGRAM_ACCOUNT_ID secret.',
    );
  }

  return {
    igUserId: String(preferred.id),
    username: String(preferred.username || 'howard.eats.food'),
  };
}

async function fetchRecentInstagramMedia(account) {
  try {
    const userSegment = encodeURIComponent(account.igUserId);
    const data = await igGet(`/${userSegment}/media`, {
      fields: 'id,caption,permalink,timestamp,media_type',
      limit: '25',
    });
    return Array.isArray(data.data) ? data.data : [];
  } catch {
    return [];
  }
}

function findMatchingExistingPost(entry, caption, recentMedia) {
  if (!Array.isArray(recentMedia) || recentMedia.length === 0) return null;

  const normalizedCaption = caption.trim();
  const captionLines = normalizedCaption
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const expectedTitleLine = (captionLines[0] || '').toLowerCase();
  const formattedDate = entry.visitDate ? formatVisitDate(entry.visitDate).toLowerCase() : '';

  for (const media of recentMedia) {
    if (!media || typeof media.caption !== 'string') continue;
    const remoteCaption = media.caption.trim();
    if (!remoteCaption) continue;

    if (remoteCaption === normalizedCaption) {
      return media;
    }

    const remoteLines = remoteCaption
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const remoteTitleLine = (remoteLines[0] || '').toLowerCase();
    const remoteMetaLine = (remoteLines[1] || '').toLowerCase();

    if (
      expectedTitleLine &&
      remoteTitleLine === expectedTitleLine &&
      (!formattedDate || remoteMetaLine.includes(formattedDate))
    ) {
      return media;
    }
  }

  return null;
}

async function publishRestaurant(entry, account, recentMedia) {
  if (Array.isArray(entry.instagramPosts) && entry.instagramPosts.length > 0) {
    console.log(
      `Skipping "${entry.name}" — already recorded as published (${entry.instagramPosts[0].permalink || entry.instagramPosts[0].mediaId}). Clearing publishToInstagram flag.`,
    );
    entry.publishToInstagram = false;
    entry.updatedAt = new Date().toISOString();
    return true;
  }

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

  const existingLivePost = findMatchingExistingPost(entry, caption, recentMedia);
  if (existingLivePost?.id) {
    const existingRecord = {
      mediaId: String(existingLivePost.id),
      permalink:
        existingLivePost.permalink || `https://www.instagram.com/${account.username}/`,
      publishedAt: existingLivePost.timestamp || new Date().toISOString(),
      caption: existingLivePost.caption || caption,
      mediaType:
        existingLivePost.media_type === 'CAROUSEL_ALBUM' || publicUrls.length > 1
          ? 'CAROUSEL'
          : 'IMAGE',
      username: account.username,
      photoCount: publicUrls.length,
    };
    entry.instagramPosts = [
      existingRecord,
      ...(Array.isArray(entry.instagramPosts) ? entry.instagramPosts : []),
    ];
    entry.publishToInstagram = false;
    entry.updatedAt = new Date().toISOString();
    console.log(
      `Skipping duplicate publish for "${entry.name}" — already live on @${account.username}: ${existingRecord.permalink}`,
    );
    return true;
  }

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
  const recentMedia = await fetchRecentInstagramMedia(account);
  let updatedCount = 0;

  for (const entry of queued) {
    const ok = await publishRestaurant(entry, account, recentMedia);
    if (ok) {
      updatedCount += 1;
      // Persist immediately after each entry so partial runs can never duplicate earlier posts
      fs.writeFileSync(RESTAURANTS_PATH, `${JSON.stringify(restaurants, null, 2)}\n`, 'utf8');
    }
  }

  if (updatedCount > 0) {
    console.log(`Updated src/data/restaurants.json for ${updatedCount} entry/entries.`);
  }
}

main().catch((err) => {
  console.error('Instagram publish failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
