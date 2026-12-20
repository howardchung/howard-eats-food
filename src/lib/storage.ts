import directoryPhotos from 'virtual:restaurant-photos';
import restaurantsData from '../data/restaurants.json';
import type {
  AutoPublishSettings,
  RawRestaurantEntry,
  RestaurantEntry,
  RestaurantPhoto,
  RestaurantPhotoOverride,
} from '../types/restaurant';

const REMOVED_PLACEHOLDER_PREFIX = '/src/assets/images/';
export const MAX_INSTAGRAM_PHOTOS = 20;

function extractLocalFilename(
  restaurantId: string,
  entry: RestaurantPhotoOverride,
): string | null {
  if (typeof entry.file === 'string' && entry.file.trim()) {
    return entry.file.trim().replace(/^\/+/, '');
  }
  const prefix = `/photos/${restaurantId}/`;
  if (typeof entry.url === 'string' && entry.url.startsWith(prefix)) {
    return entry.url.slice(prefix.length);
  }
  return null;
}

export function hydrateRestaurantEntry(raw: RawRestaurantEntry): RestaurantEntry {
  const dirFiles = directoryPhotos[raw.id] ?? [];
  const rawPhotos = Array.isArray(raw.photos) ? raw.photos : [];

  const overridesByFile = new Map<string, RestaurantPhotoOverride>();
  const externalPhotos: RestaurantPhoto[] = [];

  for (const item of rawPhotos) {
    if (!item || typeof item !== 'object') continue;
    const localFilename = extractLocalFilename(raw.id, item);
    if (localFilename) {
      overridesByFile.set(localFilename.toLowerCase(), item);
      continue;
    }

    if (
      typeof item.url === 'string' &&
      item.url.trim() &&
      !item.url.startsWith(REMOVED_PLACEHOLDER_PREFIX)
    ) {
      externalPhotos.push({
        id: item.id?.trim() || `${raw.id}/ext-${externalPhotos.length + 1}`,
        url: item.url.trim(),
        dishName: typeof item.dishName === 'string' ? item.dishName : '',
        caption: typeof item.caption === 'string' ? item.caption : '',
        ...(item.standout ? { standout: true } : {}),
        uploadedAt: typeof item.uploadedAt === 'string' ? item.uploadedAt : '',
      });
    }
  }

  const mergedDirPhotos: RestaurantPhoto[] = dirFiles.map((filename) => {
    const override = overridesByFile.get(filename.toLowerCase());
    return {
      id: override?.id?.trim() || `${raw.id}/${filename}`,
      url: `/photos/${raw.id}/${filename}`,
      dishName: typeof override?.dishName === 'string' ? override.dishName : '',
      caption: typeof override?.caption === 'string' ? override.caption : '',
      ...(override?.standout ? { standout: true } : {}),
      uploadedAt: typeof override?.uploadedAt === 'string' ? override.uploadedAt : '',
    };
  });

  const cuisineSubtype =
    typeof raw.cuisineSubtype === 'string' && raw.cuisineSubtype.trim()
      ? raw.cuisineSubtype.trim()
      : undefined;

  const mergedPhotos = [...mergedDirPhotos, ...externalPhotos];
  const validUrls = new Set(mergedPhotos.map((p) => p.url));

  const rawCoverUrl =
    typeof raw.coverPhotoUrl === 'string' && raw.coverPhotoUrl.trim()
      ? raw.coverPhotoUrl.trim()
      : undefined;
  const coverPhotoUrl = rawCoverUrl && validUrls.has(rawCoverUrl) ? rawCoverUrl : undefined;

  let instagramExcludedPhotoUrls: string[] | undefined;
  if (Array.isArray(raw.instagramExcludedPhotoUrls)) {
    const seenExcluded = new Set<string>();
    const cleanedExcluded: string[] = [];
    for (const item of raw.instagramExcludedPhotoUrls) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || seenExcluded.has(trimmed) || !validUrls.has(trimmed)) continue;
      seenExcluded.add(trimmed);
      cleanedExcluded.push(trimmed);
    }
    if (cleanedExcluded.length > 0) {
      instagramExcludedPhotoUrls = cleanedExcluded;
    }
  }

  const excludedSet = new Set(instagramExcludedPhotoUrls ?? []);
  let instagramPhotoUrls: string[] | undefined;
  if (Array.isArray(raw.instagramPhotoUrls)) {
    const seen = new Set<string>();
    const cleanedUrls: string[] = [];
    for (const item of raw.instagramPhotoUrls) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed) || !validUrls.has(trimmed) || excludedSet.has(trimmed)) {
        continue;
      }
      seen.add(trimmed);
      cleanedUrls.push(trimmed);
    }
    if (cleanedUrls.length > 0) {
      instagramPhotoUrls = cleanedUrls;
    }
  }

  return {
    ...raw,
    ...(cuisineSubtype ? { cuisineSubtype } : { cuisineSubtype: undefined }),
    ...(coverPhotoUrl ? { coverPhotoUrl } : { coverPhotoUrl: undefined }),
    ...(instagramPhotoUrls ? { instagramPhotoUrls } : { instagramPhotoUrls: undefined }),
    ...(instagramExcludedPhotoUrls
      ? { instagramExcludedPhotoUrls }
      : { instagramExcludedPhotoUrls: undefined }),
    photos: mergedPhotos,
    instagramPosts: Array.isArray(raw.instagramPosts) ? raw.instagramPosts : [],
  };
}

export function hydrateRestaurants(rawList: RawRestaurantEntry[]): RestaurantEntry[] {
  return rawList.map(hydrateRestaurantEntry);
}

export const INITIAL_RESTAURANTS: RestaurantEntry[] = hydrateRestaurants(
  restaurantsData as RawRestaurantEntry[],
);

export const DEFAULT_AUTO_PUBLISH_SETTINGS: AutoPublishSettings = {
  autoPublishOnSave: false,
  defaultHashtags: '#howardeatsfood #finedining #foodjournal #restaurantreview',
  includeRatingInCaption: true,
  includeDateInCaption: true,
};

export function resolveCoverPhoto(
  restaurant: Pick<RestaurantEntry, 'photos' | 'coverPhotoUrl'>,
): RestaurantPhoto | undefined {
  if (restaurant.photos.length === 0) return undefined;
  if (restaurant.coverPhotoUrl) {
    const match = restaurant.photos.find((p) => p.url === restaurant.coverPhotoUrl);
    if (match) return match;
  }
  return restaurant.photos[0];
}

export function resolveSelectedInstagramPhotos(
  restaurant: Pick<
    RestaurantEntry,
    'photos' | 'coverPhotoUrl' | 'instagramPhotoUrls' | 'instagramExcludedPhotoUrls'
  >,
): RestaurantPhoto[] {
  if (restaurant.photos.length === 0) return [];
  const excludedSet = new Set(restaurant.instagramExcludedPhotoUrls ?? []);
  const includedPhotos = restaurant.photos.filter((p) => !excludedSet.has(p.url));

  if (Array.isArray(restaurant.instagramPhotoUrls)) {
    const byUrl = new Map(includedPhotos.map((p) => [p.url, p]));
    const ordered: RestaurantPhoto[] = [];
    const seen = new Set<string>();
    for (const url of restaurant.instagramPhotoUrls) {
      if (seen.has(url)) continue;
      const match = byUrl.get(url);
      if (match) {
        seen.add(url);
        ordered.push(match);
      }
    }
    // Append any non-excluded photos not yet in the saved order (e.g. newly uploaded)
    for (const photo of includedPhotos) {
      if (!seen.has(photo.url)) {
        seen.add(photo.url);
        ordered.push(photo);
      }
    }
    return ordered;
  }

  if (restaurant.coverPhotoUrl && !excludedSet.has(restaurant.coverPhotoUrl)) {
    const coverIdx = includedPhotos.findIndex((p) => p.url === restaurant.coverPhotoUrl);
    if (coverIdx > 0) {
      const reordered = [...includedPhotos];
      const [coverPhoto] = reordered.splice(coverIdx, 1);
      reordered.unshift(coverPhoto);
      return reordered;
    }
  }

  return includedPhotos;
}

export function getInstagramExcessPhotoCount(
  restaurant: Pick<
    RestaurantEntry,
    'photos' | 'coverPhotoUrl' | 'instagramPhotoUrls' | 'instagramExcludedPhotoUrls'
  >,
): number {
  const included = resolveSelectedInstagramPhotos(restaurant);
  return Math.max(0, included.length - MAX_INSTAGRAM_PHOTOS);
}

export function formatCuisine(
  restaurant: Pick<RestaurantEntry, 'cuisine' | 'cuisineSubtype'>,
): string {
  const broad = restaurant.cuisine.trim();
  const sub = restaurant.cuisineSubtype?.trim();
  if (broad && sub) return `${broad} · ${sub}`;
  return broad || sub || '';
}

export function formatVisitDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function isGitHubPublishableUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/photos/') ||
    trimmed.startsWith('/src/assets/')
  );
}

export function validateSafeImageUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/photos/') || trimmed.startsWith('/src/assets/')) {
    if (trimmed.includes('..')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildInstagramCaption(
  restaurant: RestaurantEntry,
  settings: AutoPublishSettings,
): string {
  const stars = restaurant.michelinStars > 0 ? ` (${'*'.repeat(restaurant.michelinStars)})` : '';
  const location =
    restaurant.neighborhood && restaurant.neighborhood !== restaurant.city
      ? `${restaurant.neighborhood}, ${restaurant.city}`
      : restaurant.city;

  const lines: string[] = [];
  lines.push(`${restaurant.name}${stars} — ${location}`);

  const metaParts: string[] = [formatCuisine(restaurant)].filter(Boolean);
  if (settings.includeDateInCaption && restaurant.visitDate) {
    metaParts.push(formatVisitDate(restaurant.visitDate));
  }
  if (settings.includeRatingInCaption && restaurant.rating !== null) {
    metaParts.push(`${restaurant.rating.toFixed(1)}/10`);
  }
  lines.push(metaParts.join(' · '));
  lines.push('');

  const trimmedSummary = restaurant.summary.trim();
  const trimmedReview = restaurant.review.trim();
  if (trimmedSummary) {
    lines.push(trimmedSummary);
  }
  if (trimmedReview && trimmedReview !== trimmedSummary) {
    if (trimmedSummary) lines.push('');
    lines.push(trimmedReview);
  }

  const standoutDishes = restaurant.photos
    .filter((p) => p.standout)
    .map((p) => p.dishName.trim())
    .filter(Boolean);
  if (standoutDishes.length > 0) {
    lines.push('');
    lines.push(`Highlights: ${standoutDishes.join(', ')}`);
  }

  const cityTag = `#${restaurant.city.toLowerCase().replace(/[^a-z0-9]/g, '')}food`;
  const customTags = settings.defaultHashtags.trim();
  const tagLine = [customTags, cityTag].filter(Boolean).join(' ');
  if (tagLine) {
    lines.push('');
    lines.push(tagLine);
  }

  return lines.join('\n').slice(0, 2200);
}

export function serializeRestaurantsJson(restaurants: RestaurantEntry[]): string {
  const minimal: RawRestaurantEntry[] = restaurants.map((restaurant) => {
    const dirPrefix = `/photos/${restaurant.id}/`;
    const serializedPhotos: RestaurantPhotoOverride[] = [];

    for (const photo of restaurant.photos) {
      const dishName = photo.dishName.trim();
      const caption = photo.caption.trim();
      const standout = Boolean(photo.standout);

      if (photo.url.startsWith(dirPrefix)) {
        if (!dishName && !caption && !standout) {
          continue;
        }
        const override: RestaurantPhotoOverride = {
          file: photo.url.slice(dirPrefix.length),
        };
        if (dishName) override.dishName = dishName;
        if (caption) override.caption = caption;
        if (standout) override.standout = true;
        serializedPhotos.push(override);
      } else {
        serializedPhotos.push(
          standout ? { ...photo, standout: true } : { ...photo, standout: undefined },
        );
      }
    }

    const validPhotoUrls = new Set(restaurant.photos.map((p) => p.url));
    const {
      photos: _unused,
      cuisineSubtype,
      coverPhotoUrl,
      instagramPhotoUrls,
      instagramExcludedPhotoUrls,
      ...rest
    } = restaurant;
    const trimmedSubtype = cuisineSubtype?.trim();
    const cleanedCoverUrl =
      typeof coverPhotoUrl === 'string' && validPhotoUrls.has(coverPhotoUrl.trim())
        ? coverPhotoUrl.trim()
        : undefined;
    const cleanedExcludedUrls = Array.isArray(instagramExcludedPhotoUrls)
      ? Array.from(
          new Set(
            instagramExcludedPhotoUrls.map((u) => u.trim()).filter((u) => validPhotoUrls.has(u)),
          ),
        )
      : undefined;
    const excludedSet = new Set(cleanedExcludedUrls ?? []);
    const cleanedSelectedUrls = Array.isArray(instagramPhotoUrls)
      ? Array.from(
          new Set(
            instagramPhotoUrls
              .map((u) => u.trim())
              .filter((u) => validPhotoUrls.has(u) && !excludedSet.has(u)),
          ),
        )
      : undefined;

    const cleaned: RawRestaurantEntry = {
      ...rest,
      ...(trimmedSubtype ? { cuisineSubtype: trimmedSubtype } : {}),
      ...(cleanedCoverUrl ? { coverPhotoUrl: cleanedCoverUrl } : {}),
      ...(cleanedSelectedUrls && cleanedSelectedUrls.length > 0
        ? { instagramPhotoUrls: cleanedSelectedUrls }
        : {}),
      ...(cleanedExcludedUrls && cleanedExcludedUrls.length > 0
        ? { instagramExcludedPhotoUrls: cleanedExcludedUrls }
        : {}),
    };
    return serializedPhotos.length > 0 ? { ...cleaned, photos: serializedPhotos } : cleaned;
  });

  return `${JSON.stringify(minimal, null, 2)}\n`;
}

export function downloadRestaurantsJson(restaurants: RestaurantEntry[]): void {
  const blob = new Blob([serializeRestaurantsJson(restaurants)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'restaurants.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Resizes a local photo file in the browser into a compact Instagram-friendly JPEG data URL
 * for static preview (no server required).
 */
export async function resizePhotoInBrowser(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
      let width = img.naturalWidth;
      let height = img.naturalHeight;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height / width) * maxDim);
          width = maxDim;
        } else {
          width = Math.round((width / height) * maxDim);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = dataUrl;
  });
}
