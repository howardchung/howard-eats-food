import restaurantsData from '../data/restaurants.json';
import type { AutoPublishSettings, RestaurantEntry } from '../types/restaurant';

export const INITIAL_RESTAURANTS: RestaurantEntry[] = restaurantsData as RestaurantEntry[];
const RESTAURANTS_KEY = 'hef_restaurants_v1';
const SETTINGS_KEY = 'hef_ig_settings_v1';

export const DEFAULT_AUTO_PUBLISH_SETTINGS: AutoPublishSettings = {
  autoPublishOnSave: false,
  defaultHashtags: '#howardeatsfood #finedining #foodjournal #restaurantreview',
  includeRatingInCaption: true,
  includeDateInCaption: true,
};

const REMOVED_PLACEHOLDER_PREFIX = '/src/assets/images/';
const REMOVED_RESTAURANT_IDS = new Set(['husk-2025-09-18', 'ramie-2026-12-17']);

const INITIAL_BY_ID = new Map(INITIAL_RESTAURANTS.map((r) => [r.id, r]));

export function loadRestaurants(): RestaurantEntry[] {
  if (typeof localStorage === 'undefined') return INITIAL_RESTAURANTS;
  try {
    const raw = localStorage.getItem(RESTAURANTS_KEY);
    if (!raw) return INITIAL_RESTAURANTS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_RESTAURANTS;
    return (parsed as RestaurantEntry[])
      .filter((entry) => !REMOVED_RESTAURANT_IDS.has(entry.id))
      .map((entry) => {
        const isOldArchipelago = entry.id === 'archipelago-2026-01-02';
        const migratedId = isOldArchipelago ? 'archipelago-2026-02-13' : entry.id;
        const migratedVisitDate =
          isOldArchipelago && entry.visitDate === '2026-01-02'
            ? '2026-02-13'
            : entry.visitDate;
        const migratedName =
          entry.id === 'sai-sushi-2026-01-03' && entry.name === 'SAI Sushi'
            ? 'SAI Sushi & Sake'
            : entry.name;
        const cleanedPhotos = Array.isArray(entry.photos)
          ? entry.photos.filter(
              (photo) =>
                typeof photo?.url === 'string' &&
                !photo.url.startsWith(REMOVED_PLACEHOLDER_PREFIX),
            )
          : [];
        const repoMatch = INITIAL_BY_ID.get(migratedId);
        return {
          ...entry,
          id: migratedId,
          visitDate: migratedVisitDate,
          name: migratedName,
          coordinates: entry.coordinates ?? repoMatch?.coordinates,
          photos: cleanedPhotos,
        };
      });
  } catch {
    return INITIAL_RESTAURANTS;
  }
}

export function saveRestaurants(restaurants: RestaurantEntry[]): void {
  try {
    localStorage.setItem(RESTAURANTS_KEY, JSON.stringify(restaurants));
  } catch (err) {
    console.warn('Could not persist restaurants to localStorage:', err);
  }
}

export function resetRestaurantsToRepo(): RestaurantEntry[] {
  try {
    localStorage.removeItem(RESTAURANTS_KEY);
  } catch {
    // Ignore storage removal errors
  }
  return INITIAL_RESTAURANTS;
}

export function loadAutoPublishSettings(): AutoPublishSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_AUTO_PUBLISH_SETTINGS;
    return {
      ...DEFAULT_AUTO_PUBLISH_SETTINGS,
      ...(JSON.parse(raw) as Partial<AutoPublishSettings>),
    };
  } catch {
    return DEFAULT_AUTO_PUBLISH_SETTINGS;
  }
}

export function saveAutoPublishSettings(settings: AutoPublishSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues for settings
  }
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

  const metaParts: string[] = [restaurant.cuisine];
  if (settings.includeDateInCaption && restaurant.visitDate) {
    metaParts.push(formatVisitDate(restaurant.visitDate));
  }
  if (settings.includeRatingInCaption && restaurant.rating !== null) {
    metaParts.push(`${restaurant.rating.toFixed(1)}/10`);
  }
  lines.push(metaParts.join(' · '));
  lines.push('');

  if (restaurant.review.trim()) {
    lines.push(restaurant.review.trim());
  } else if (restaurant.summary.trim()) {
    lines.push(restaurant.summary.trim());
  }

  if (restaurant.standoutDishes.length > 0) {
    lines.push('');
    lines.push(`Highlights: ${restaurant.standoutDishes.join(', ')}`);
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
  return `${JSON.stringify(restaurants, null, 2)}\n`;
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
