import type { RestaurantEntry } from '../types/restaurant';

export type TakeoutMatchMode = 'both_or_date' | 'both' | 'location';

export interface TakeoutScanOptions {
  matchMode: TakeoutMatchMode;
  dateToleranceDays: number; // 0 = exact day, 1 = +/- 1 day for travel timezones
  maxDistanceKm: number; // GPS proximity radius in km
}

export interface TakeoutPhotoMatch {
  matchKey: string;
  restaurantId: string;
  restaurantName: string;
  file: File;
  fileName: string;
  takenDateIso: string | null;
  takenTimestampMs: number | null;
  distanceKm: number | null;
  daysDiff: number | null;
  matchReason: 'date_and_location' | 'location' | 'date';
  description: string;
  metadataSource: 'takeout_json' | 'exif' | 'filename' | 'file_mtime';
  alreadyAttached: boolean;
}

export interface TakeoutScanResult {
  totalFiles: number;
  imageFilesScanned: number;
  sidecarJsonCount: number;
  skippedHeicCount: number;
  matches: TakeoutPhotoMatch[];
}

interface ParsedSidecar {
  title?: string;
  description?: string;
  timestampMs: number | null;
  lat: number | null;
  lng: number | null;
}

const SUPPORTED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatLocalDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoDateToEpochDay(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

function minDateDiffDays(timestampMs: number, visitDate: string): number | null {
  const visitDay = isoDateToEpochDay(visitDate);
  if (visitDay === null) return null;
  const utcDay = isoDateToEpochDay(formatUtcDate(timestampMs));
  const localDay = isoDateToEpochDay(formatLocalDate(timestampMs));
  const diffs: number[] = [];
  if (utcDay !== null) diffs.push(Math.abs(utcDay - visitDay));
  if (localDay !== null) diffs.push(Math.abs(localDay - visitDay));
  return diffs.length > 0 ? Math.min(...diffs) : null;
}

function parseDateFromFilename(fileName: string): number | null {
  // Matches PXL_20260326_..., IMG_20260902_..., 2026-02-13...
  const match = /(?:^|[^0-9])(20[12]\d)[-_]?([01]\d)[-_]?([0-3]\d)(?:[^0-9]|$)/.exec(fileName);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day, 12, 0, 0);
}

function getRelativeDirAndName(file: File): { dir: string; name: string } {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const normalized = rel.replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  if (idx === -1) return { dir: '', name: normalized };
  return { dir: normalized.slice(0, idx), name: normalized.slice(idx + 1) };
}

function stripTakeoutJsonSuffix(jsonName: string): string {
  // Handles:
  //   IMG_1234.JPG.supplemental-metadata.json
  //   IMG_1234.JPG.supplemental-metada.json (truncated)
  //   IMG_1234.JPG.suppl.json
  //   IMG_1234.JPG.json
  //   IMG_1234.JPG(1).json -> IMG_1234(1).JPG
  const lower = jsonName.toLowerCase();
  if (!lower.endsWith('.json')) return jsonName;
  let base = jsonName.slice(0, -5); // remove .json

  const suppIdx = base.toLowerCase().lastIndexOf('.suppl');
  if (suppIdx > 0) {
    base = base.slice(0, suppIdx);
  }
  return base;
}

function parseSidecarJson(text: string): ParsedSidecar | null {
  try {
    const data = JSON.parse(text) as {
      title?: string;
      description?: string;
      photoTakenTime?: { timestamp?: string };
      creationTime?: { timestamp?: string };
      geoDataExif?: { latitude?: number; longitude?: number };
      geoData?: { latitude?: number; longitude?: number };
    };

    const rawTs = data.photoTakenTime?.timestamp || data.creationTime?.timestamp;
    const tsSec = rawTs ? Number(rawTs) : Number.NaN;
    const timestampMs = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : null;

    const pickCoords = (
      geo?: { latitude?: number; longitude?: number },
    ): { lat: number; lng: number } | null => {
      if (!geo) return null;
      const lat = Number(geo.latitude);
      const lng = Number(geo.longitude);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
      ) {
        return null;
      }
      return { lat, lng };
    };

    const coords = pickCoords(data.geoDataExif) || pickCoords(data.geoData);

    return {
      title: typeof data.title === 'string' ? data.title : undefined,
      description: typeof data.description === 'string' ? data.description.trim() : '',
      timestampMs,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight zero-dependency JPEG EXIF reader (first 128 KB only)
 * for DateTimeOriginal and GPS coordinates when Google Takeout JSON sidecars aren't present.
 */
async function readMinimalJpegExif(
  file: File,
): Promise<{ timestampMs: number | null; lat: number | null; lng: number | null }> {
  if (!/\.jpe?g$/i.test(file.name)) {
    return { timestampMs: null, lat: null, lng: null };
  }

  try {
    const buffer = await file.slice(0, 131072).arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return { timestampMs: null, lat: null, lng: null };
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const segmentLen = view.getUint16(offset, false);
        if (offset + 8 > view.byteLength) break;
        const header =
          String.fromCharCode(
            view.getUint8(offset + 2),
            view.getUint8(offset + 3),
            view.getUint8(offset + 4),
            view.getUint8(offset + 5),
          );
        if (header !== 'Exif') {
          offset += segmentLen;
          continue;
        }

        const tiffStart = offset + 8;
        if (tiffStart + 8 > view.byteLength) break;
        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);

        const readAscii = (valOffset: number, count: number): string => {
          const start = tiffStart + valOffset;
          if (start < 0 || start + count > view.byteLength) return '';
          let out = '';
          for (let i = 0; i < count; i++) {
            const code = view.getUint8(start + i);
            if (code === 0) break;
            out += String.fromCharCode(code);
          }
          return out.trim();
        };

        const readRational = (bytePos: number): number => {
          if (bytePos + 8 > view.byteLength) return Number.NaN;
          const num = view.getUint32(bytePos, littleEndian);
          const den = view.getUint32(bytePos + 4, littleEndian);
          return den === 0 ? Number.NaN : num / den;
        };

        const parseExifDate = (raw: string): number | null => {
          const m = /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/.exec(raw);
          if (!m) return null;
          return Date.UTC(
            Number(m[1]),
            Number(m[2]) - 1,
            Number(m[3]),
            Number(m[4]),
            Number(m[5]),
            Number(m[6]),
          );
        };

        let timestampMs: number | null = null;
        let exifIfdOffset: number | null = null;
        let gpsIfdOffset: number | null = null;

        const walkIfd = (ifdRelOffset: number, handler: (tag: number, type: number, count: number, valOrOffset: number, entryPos: number) => void) => {
          const pos = tiffStart + ifdRelOffset;
          if (pos + 2 > view.byteLength) return;
          const entries = view.getUint16(pos, littleEndian);
          for (let i = 0; i < entries; i++) {
            const entryPos = pos + 2 + i * 12;
            if (entryPos + 12 > view.byteLength) break;
            const tag = view.getUint16(entryPos, littleEndian);
            const type = view.getUint16(entryPos + 2, littleEndian);
            const count = view.getUint32(entryPos + 4, littleEndian);
            const valOrOffset = view.getUint32(entryPos + 8, littleEndian);
            handler(tag, type, count, valOrOffset, entryPos);
          }
        };

        walkIfd(firstIfdOffset, (tag, _type, count, valOrOffset) => {
          if (tag === 0x0132 && !timestampMs) {
            timestampMs = parseExifDate(readAscii(valOrOffset, count));
          } else if (tag === 0x8769) {
            exifIfdOffset = valOrOffset;
          } else if (tag === 0x8825) {
            gpsIfdOffset = valOrOffset;
          }
        });

        if (exifIfdOffset !== null) {
          walkIfd(exifIfdOffset, (tag, _type, count, valOrOffset) => {
            if (tag === 0x9003 || (tag === 0x9004 && !timestampMs)) {
              const parsed = parseExifDate(readAscii(valOrOffset, count));
              if (parsed) timestampMs = parsed;
            }
          });
        }

        let lat: number | null = null;
        let lng: number | null = null;
        if (gpsIfdOffset !== null) {
          let latRef = 'N';
          let lngRef = 'E';
          let latVal: number | null = null;
          let lngVal: number | null = null;

          walkIfd(gpsIfdOffset, (tag, _type, count, valOrOffset, entryPos) => {
            if (tag === 0x0001) {
              latRef = String.fromCharCode(view.getUint8(entryPos + 8)).toUpperCase();
            } else if (tag === 0x0003) {
              lngRef = String.fromCharCode(view.getUint8(entryPos + 8)).toUpperCase();
            } else if (tag === 0x0002 && count === 3) {
              const p = tiffStart + valOrOffset;
              const d = readRational(p);
              const m = readRational(p + 8);
              const s = readRational(p + 16);
              if (Number.isFinite(d) && Number.isFinite(m) && Number.isFinite(s)) {
                latVal = d + m / 60 + s / 3600;
              }
            } else if (tag === 0x0004 && count === 3) {
              const p = tiffStart + valOrOffset;
              const d = readRational(p);
              const m = readRational(p + 8);
              const s = readRational(p + 16);
              if (Number.isFinite(d) && Number.isFinite(m) && Number.isFinite(s)) {
                lngVal = d + m / 60 + s / 3600;
              }
            }
          });

          if (latVal !== null && lngVal !== null) {
            lat = latRef === 'S' ? -latVal : latVal;
            lng = lngRef === 'W' ? -lngVal : lngVal;
            if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
              lat = null;
              lng = null;
            }
          }
        }

        return { timestampMs, lat, lng };
      }

      if ((marker & 0xff00) !== 0xff00) break;
      if (offset + 2 > view.byteLength) break;
      const segLen = view.getUint16(offset, false);
      offset += segLen;
    }
  } catch {
    // Ignore malformed EXIF headers
  }

  return { timestampMs: null, lat: null, lng: null };
}

export async function scanGooglePhotosTakeout(
  fileList: FileList | File[],
  restaurants: RestaurantEntry[],
  options: TakeoutScanOptions,
  onProgress?: (scanned: number, total: number) => void,
): Promise<TakeoutScanResult> {
  const files = Array.from(fileList);
  const jsonFiles: File[] = [];
  const imageFiles: File[] = [];
  let skippedHeicCount = 0;

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.json')) {
      jsonFiles.push(file);
    } else if (SUPPORTED_IMAGE_EXT.test(lower)) {
      imageFiles.push(file);
    } else if (HEIC_EXT.test(lower)) {
      skippedHeicCount += 1;
    }
  }

  // Index Takeout JSON sidecars by "<dir>/<normalized-media-filename>"
  const sidecarByPath = new Map<string, ParsedSidecar>();
  for (const jf of jsonFiles) {
    const { dir, name } = getRelativeDirAndName(jf);
    const text = await jf.text();
    const parsed = parseSidecarJson(text);
    if (!parsed) continue;

    if (parsed.title) {
      sidecarByPath.set(`${dir}/${parsed.title.toLowerCase()}`, parsed);
    }
    const stripped = stripTakeoutJsonSuffix(name).toLowerCase();
    sidecarByPath.set(`${dir}/${stripped}`, parsed);

    // Handle Google Takeout's numbered duplicate pattern: photo.jpg(1).json -> photo(1).jpg
    const dupMatch = /^(.+)\.([a-z0-9]+)\((\d+)\)$/i.exec(stripped);
    if (dupMatch) {
      const reordered = `${dupMatch[1]}(${dupMatch[3]}).${dupMatch[2]}`;
      sidecarByPath.set(`${dir}/${reordered}`, parsed);
    }
  }

  const existingPhotoNamesByRestaurant = new Map<string, Set<string>>();
  for (const r of restaurants) {
    const set = new Set<string>();
    for (const p of r.photos) {
      set.add(p.dishName.trim().toLowerCase());
      const urlName = p.url.split('/').pop()?.toLowerCase();
      if (urlName) set.add(urlName);
    }
    existingPhotoNamesByRestaurant.set(r.id, set);
  }

  const matches: TakeoutPhotoMatch[] = [];

  for (let idx = 0; idx < imageFiles.length; idx++) {
    const file = imageFiles[idx];
    if (onProgress && (idx % 25 === 0 || idx === imageFiles.length - 1)) {
      onProgress(idx + 1, imageFiles.length);
    }

    const { dir, name } = getRelativeDirAndName(file);
    const lowerName = name.toLowerCase();

    let sidecar = sidecarByPath.get(`${dir}/${lowerName}`);
    if (!sidecar) {
      // Handle "-edited" suffix (e.g. IMG_1234-edited.jpg -> IMG_1234.jpg)
      const unedited = lowerName.replace(/-edited(\.[a-z0-9]+)$/i, '$1');
      if (unedited !== lowerName) {
        sidecar = sidecarByPath.get(`${dir}/${unedited}`);
      }
    }

    let timestampMs: number | null = sidecar?.timestampMs ?? null;
    let lat: number | null = sidecar?.lat ?? null;
    let lng: number | null = sidecar?.lng ?? null;
    let metadataSource: TakeoutPhotoMatch['metadataSource'] = sidecar
      ? 'takeout_json'
      : 'file_mtime';

    if (timestampMs === null || (lat === null && lng === null)) {
      const exif = await readMinimalJpegExif(file);
      if (timestampMs === null && exif.timestampMs !== null) {
        timestampMs = exif.timestampMs;
        if (!sidecar) metadataSource = 'exif';
      }
      if (lat === null && lng === null && exif.lat !== null && exif.lng !== null) {
        lat = exif.lat;
        lng = exif.lng;
        if (!sidecar) metadataSource = 'exif';
      }
    }

    if (timestampMs === null) {
      const fromName = parseDateFromFilename(name);
      if (fromName !== null) {
        timestampMs = fromName;
        metadataSource = 'filename';
      } else if (file.lastModified > 0) {
        timestampMs = file.lastModified;
        metadataSource = 'file_mtime';
      }
    }

    // Score against all restaurants and pick the best matching visit
    let bestMatch: {
      restaurant: RestaurantEntry;
      matchReason: TakeoutPhotoMatch['matchReason'];
      distanceKm: number | null;
      daysDiff: number | null;
      score: number;
    } | null = null;

    for (const restaurant of restaurants) {
      const daysDiff =
        timestampMs !== null ? minDateDiffDays(timestampMs, restaurant.visitDate) : null;
      const dateMatched = daysDiff !== null && daysDiff <= options.dateToleranceDays;

      const distanceKm =
        lat !== null && lng !== null && restaurant.coordinates
          ? haversineKm(lat, lng, restaurant.coordinates.lat, restaurant.coordinates.lng)
          : null;
      const locationMatched = distanceKm !== null && distanceKm <= options.maxDistanceKm;

      let matchReason: TakeoutPhotoMatch['matchReason'] | null = null;
      let score = 0;

      if (dateMatched && locationMatched) {
        matchReason = 'date_and_location';
        score = 1000 - (distanceKm ?? 0) * 100 - (daysDiff ?? 0) * 10;
      } else if (locationMatched && options.matchMode !== 'both') {
        matchReason = 'location';
        score = 600 - (distanceKm ?? 0) * 100;
      } else if (dateMatched && options.matchMode === 'both_or_date') {
        matchReason = 'date';
        score = 300 - (daysDiff ?? 0) * 50;
      }

      if (matchReason && (!bestMatch || score > bestMatch.score)) {
        bestMatch = { restaurant, matchReason, distanceKm, daysDiff, score };
      }
    }

    if (bestMatch) {
      const cleanDish = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const existingNames = existingPhotoNamesByRestaurant.get(bestMatch.restaurant.id);
      const alreadyAttached = Boolean(
        existingNames?.has(cleanDish.toLowerCase()) || existingNames?.has(lowerName),
      );

      matches.push({
        matchKey: `${bestMatch.restaurant.id}::${dir}/${name}::${file.size}`,
        restaurantId: bestMatch.restaurant.id,
        restaurantName: bestMatch.restaurant.name,
        file,
        fileName: name,
        takenDateIso: timestampMs !== null ? formatLocalDate(timestampMs) : null,
        takenTimestampMs: timestampMs,
        distanceKm: bestMatch.distanceKm,
        daysDiff: bestMatch.daysDiff,
        matchReason: bestMatch.matchReason,
        description: sidecar?.description || '',
        metadataSource,
        alreadyAttached,
      });
    }
  }

  // Sort: date_and_location first, then location, then date; chronologically within each
  const tierRank: Record<TakeoutPhotoMatch['matchReason'], number> = {
    date_and_location: 0,
    location: 1,
    date: 2,
  };
  matches.sort((a, b) => {
    const rankDiff = tierRank[a.matchReason] - tierRank[b.matchReason];
    if (rankDiff !== 0) return rankDiff;
    return (a.takenTimestampMs ?? 0) - (b.takenTimestampMs ?? 0);
  });

  return {
    totalFiles: files.length,
    imageFilesScanned: imageFiles.length,
    sidecarJsonCount: jsonFiles.length,
    skippedHeicCount,
    matches,
  };
}
