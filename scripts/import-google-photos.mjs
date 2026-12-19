#!/usr/bin/env node
/**
 * Local CLI importer for Google Photos Takeout archives.
 * Matches photos against src/data/restaurants.json by visit date and/or GPS coordinates,
 * copies matched images into public/photos/<restaurant-id>/, and links them in restaurants.json.
 *
 * Usage:
 *   node scripts/import-google-photos.mjs "/path/to/Takeout/Google Photos" [options]
 *
 * Options:
 *   --dry-run                     Print matched photos without copying files or editing restaurants.json
 *   --all                         Include restaurants that already have photos (default: only those without photos)
 *   --restaurant=<id-or-name,...> Target specific restaurant IDs or names (comma-separated)
 *   --mode=either|both|location   Matching rule (default: both)
 *   --radius-km=0.5               GPS proximity radius in kilometers (default: 0.5)
 *   --date-buffer=1               Allowed +/- day difference for timezone shifts (default: 1)
 */

import fs from 'node:fs';
import path from 'node:path';

const RESTAURANTS_PATH = path.resolve(process.cwd(), 'src/data/restaurants.json');
const PUBLIC_PHOTOS_DIR = path.resolve(process.cwd(), 'public/photos');
const SUPPORTED_EXT = /\.(jpe?g|png|webp)$/i;

function parseArgs(argv) {
  let takeoutDir = '';
  let dryRun = false;
  let includeAll = false;
  let restaurantFilters = [];
  let mode = 'both';
  let radiusKm = 0.5;
  let dateBuffer = 1;

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--all') {
      includeAll = true;
    } else if (arg.startsWith('--restaurant=')) {
      const vals = arg
        .slice('--restaurant='.length)
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
      restaurantFilters.push(...vals);
    } else if (arg.startsWith('--mode=')) {
      const val = arg.slice('--mode='.length);
      if (['both', 'either', 'location'].includes(val)) mode = val;
    } else if (arg.startsWith('--radius-km=')) {
      const n = Number(arg.slice('--radius-km='.length));
      if (Number.isFinite(n) && n > 0) radiusKm = n;
    } else if (arg.startsWith('--date-buffer=')) {
      const n = Number(arg.slice('--date-buffer='.length));
      if (Number.isFinite(n) && n >= 0) dateBuffer = Math.floor(n);
    } else if (!arg.startsWith('--') && !takeoutDir) {
      takeoutDir = arg;
    }
  }

  return { takeoutDir, dryRun, includeAll, restaurantFilters, mode, radiusKm, dateBuffer };
}

function hasExistingPhotos(restaurant) {
  const safeRestaurantDir = sanitizeSlug(restaurant.id, 'visit');
  const dirPath = path.join(PUBLIC_PHOTOS_DIR, safeRestaurantDir);
  if (fs.existsSync(dirPath)) {
    const files = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isFile() && SUPPORTED_EXT.test(entry.name));
    if (files.length > 0) return true;
  }
  if (Array.isArray(restaurant.photos)) {
    return restaurant.photos.some(
      (p) => p && typeof p.url === 'string' && p.url.trim().startsWith('https://'),
    );
  }
  return false;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isoDateToDay(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

function minDateDiffDays(timestampMs, visitDate) {
  const visitDay = isoDateToDay(visitDate);
  if (visitDay === null) return null;
  const d = new Date(timestampMs);
  const utcDay = Math.floor(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000,
  );
  const localDay = Math.floor(
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000,
  );
  return Math.min(Math.abs(utcDay - visitDay), Math.abs(localDay - visitDay));
}

function stripTakeoutJsonSuffix(jsonName) {
  let base = jsonName.slice(0, -5);
  const suppIdx = base.toLowerCase().lastIndexOf('.suppl');
  if (suppIdx > 0) base = base.slice(0, suppIdx);
  return base;
}

function parseSidecar(filePath) {
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const rawTs = data.photoTakenTime?.timestamp || data.creationTime?.timestamp;
    const tsSec = rawTs ? Number(rawTs) : Number.NaN;
    const timestampMs = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : null;

    const pickCoords = (geo) => {
      if (!geo) return null;
      const lat = Number(geo.latitude);
      const lng = Number(geo.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return null;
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

function readJpegExif(filePath) {
  if (!/\.jpe?g$/i.test(filePath)) return { timestampMs: null, lat: null, lng: null };
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(131072);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    const view = new DataView(buf.buffer, buf.byteOffset, bytesRead);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return { timestampMs: null, lat: null, lng: null };
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const segLen = view.getUint16(offset, false);
        if (offset + 8 > view.byteLength) break;
        const hdr = buf.toString('ascii', offset + 2, offset + 6);
        if (hdr !== 'Exif') {
          offset += segLen;
          continue;
        }
        const tiffStart = offset + 8;
        const le = view.getUint16(tiffStart, false) === 0x4949;
        const firstIfd = view.getUint32(tiffStart + 4, le);

        const readAscii = (rel, count) => {
          const start = tiffStart + rel;
          if (start < 0 || start + count > view.byteLength) return '';
          return buf.toString('ascii', start, start + count).replace(/\0.*$/, '').trim();
        };
        const readRat = (pos) => {
          if (pos + 8 > view.byteLength) return Number.NaN;
          const num = view.getUint32(pos, le);
          const den = view.getUint32(pos + 4, le);
          return den === 0 ? Number.NaN : num / den;
        };
        const parseDate = (raw) => {
          const m = /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/.exec(raw);
          if (!m) return null;
          return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
        };
        const walkIfd = (rel, fn) => {
          const pos = tiffStart + rel;
          if (pos + 2 > view.byteLength) return;
          const n = view.getUint16(pos, le);
          for (let i = 0; i < n; i++) {
            const ep = pos + 2 + i * 12;
            if (ep + 12 > view.byteLength) break;
            fn(
              view.getUint16(ep, le),
              view.getUint32(ep + 4, le),
              view.getUint32(ep + 8, le),
              ep,
            );
          }
        };

        let timestampMs = null;
        let exifIfd = null;
        let gpsIfd = null;
        walkIfd(firstIfd, (tag, count, val) => {
          if (tag === 0x0132 && !timestampMs) timestampMs = parseDate(readAscii(val, count));
          else if (tag === 0x8769) exifIfd = val;
          else if (tag === 0x8825) gpsIfd = val;
        });
        if (exifIfd !== null) {
          walkIfd(exifIfd, (tag, count, val) => {
            if (tag === 0x9003 || (tag === 0x9004 && !timestampMs)) {
              const p = parseDate(readAscii(val, count));
              if (p) timestampMs = p;
            }
          });
        }
        let lat = null;
        let lng = null;
        if (gpsIfd !== null) {
          let latRef = 'N';
          let lngRef = 'E';
          let latV = null;
          let lngV = null;
          walkIfd(gpsIfd, (tag, count, val, ep) => {
            if (tag === 0x0001) latRef = String.fromCharCode(view.getUint8(ep + 8)).toUpperCase();
            else if (tag === 0x0003)
              lngRef = String.fromCharCode(view.getUint8(ep + 8)).toUpperCase();
            else if (tag === 0x0002 && count === 3) {
              const p = tiffStart + val;
              const d = readRat(p),
                m = readRat(p + 8),
                s = readRat(p + 16);
              if (Number.isFinite(d) && Number.isFinite(m) && Number.isFinite(s)) {
                latV = d + m / 60 + s / 3600;
              }
            } else if (tag === 0x0004 && count === 3) {
              const p = tiffStart + val;
              const d = readRat(p),
                m = readRat(p + 8),
                s = readRat(p + 16);
              if (Number.isFinite(d) && Number.isFinite(m) && Number.isFinite(s)) {
                lngV = d + m / 60 + s / 3600;
              }
            }
          });
          if (latV !== null && lngV !== null) {
            lat = latRef === 'S' ? -latV : latV;
            lng = lngRef === 'W' ? -lngV : lngV;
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
      offset += view.getUint16(offset, false);
    }
  } catch {
    // Ignore unreadable EXIF
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return { timestampMs: null, lat: null, lng: null };
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function sanitizeSlug(str, fallback) {
  const cleaned = str
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return cleaned || fallback;
}

function main() {
  const { takeoutDir, dryRun, includeAll, restaurantFilters, mode, radiusKm, dateBuffer } =
    parseArgs(process.argv.slice(2));
  if (!takeoutDir) {
    console.error(
      'Usage: node scripts/import-google-photos.mjs "/path/to/Takeout/Google Photos" [--dry-run] [--all] [--restaurant=id1,id2] [--mode=both|either|location] [--radius-km=0.5] [--date-buffer=1]',
    );
    process.exit(1);
  }

  const resolvedTakeout = path.resolve(takeoutDir);
  if (!fs.existsSync(resolvedTakeout)) {
    console.error(`Directory not found: ${resolvedTakeout}`);
    process.exit(1);
  }

  const restaurants = JSON.parse(fs.readFileSync(RESTAURANTS_PATH, 'utf-8'));

  let targetRestaurants = restaurants;
  if (restaurantFilters.length > 0) {
    targetRestaurants = restaurants.filter((r) =>
      restaurantFilters.some(
        (f) => r.id.toLowerCase().includes(f) || r.name.toLowerCase().includes(f),
      ),
    );
  } else if (!includeAll) {
    targetRestaurants = restaurants.filter((r) => !hasExistingPhotos(r));
  }

  if (targetRestaurants.length === 0) {
    console.log('No matching restaurants to import photos for (all restaurants already have photos; pass --all to re-scan).');
    return;
  }

  console.log(
    `Targeting ${targetRestaurants.length} restaurant(s): ${targetRestaurants
      .map((r) => `${r.name} (${r.id})`)
      .join(', ')}`,
  );

  const allFiles = walkFiles(resolvedTakeout);

  const sidecarMap = new Map();
  const imageFiles = [];
  for (const filePath of allFiles) {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.json')) {
      const parsed = parseSidecar(filePath);
      if (!parsed) continue;
      const dir = path.dirname(filePath);
      const base = path.basename(filePath);
      if (parsed.title) {
        sidecarMap.set(path.join(dir, parsed.title.toLowerCase()), parsed);
      }
      const stripped = stripTakeoutJsonSuffix(base).toLowerCase();
      sidecarMap.set(path.join(dir, stripped), parsed);
      const dup = /^(.+)\.([a-z0-9]+)\((\d+)\)$/i.exec(stripped);
      if (dup) {
        sidecarMap.set(path.join(dir, `${dup[1]}(${dup[3]}).${dup[2]}`), parsed);
      }
    } else if (SUPPORTED_EXT.test(lower)) {
      imageFiles.push(filePath);
    }
  }

  console.log(
    `Scanned ${imageFiles.length} images and ${sidecarMap.size} sidecar keys (mode=${mode}, radius=${radiusKm}km, dateBuffer=±${dateBuffer}d)`,
  );

  let totalMatched = 0;
  let totalAdded = 0;
  let jsonModified = false;

  for (const imgPath of imageFiles) {
    const dir = path.dirname(imgPath);
    const name = path.basename(imgPath);
    const lowerName = name.toLowerCase();

    let sidecar = sidecarMap.get(path.join(dir, lowerName));
    if (!sidecar) {
      const unedited = lowerName.replace(/-edited(\.[a-z0-9]+)$/i, '$1');
      if (unedited !== lowerName) sidecar = sidecarMap.get(path.join(dir, unedited));
    }

    let timestampMs = sidecar?.timestampMs ?? null;
    let lat = sidecar?.lat ?? null;
    let lng = sidecar?.lng ?? null;

    if (timestampMs === null || (lat === null && lng === null)) {
      const exif = readJpegExif(imgPath);
      if (timestampMs === null && exif.timestampMs !== null) timestampMs = exif.timestampMs;
      if (lat === null && lng === null && exif.lat !== null && exif.lng !== null) {
        lat = exif.lat;
        lng = exif.lng;
      }
    }

    let best = null;
    for (const r of targetRestaurants) {
      const daysDiff = timestampMs !== null ? minDateDiffDays(timestampMs, r.visitDate) : null;
      const dateOk = daysDiff !== null && daysDiff <= dateBuffer;
      const distKm =
        lat !== null && lng !== null && r.coordinates
          ? haversineKm(lat, lng, r.coordinates.lat, r.coordinates.lng)
          : null;
      const locOk = distKm !== null && distKm <= radiusKm;

      let reason = null;
      let score = 0;
      if (dateOk && locOk) {
        reason = 'date+gps';
        score = 1000 - distKm * 100 - daysDiff * 10;
      } else if (locOk && mode !== 'both') {
        reason = 'gps';
        score = 600 - distKm * 100;
      } else if (dateOk && mode === 'either') {
        reason = 'date';
        score = 300 - daysDiff * 50;
      }

      if (reason && (!best || score > best.score)) {
        best = { restaurant: r, reason, distKm, daysDiff, score };
      }
    }

    if (!best) continue;
    totalMatched += 1;

    const safeRestaurantDir = sanitizeSlug(best.restaurant.id, 'visit');
    const ext = path.extname(name).toLowerCase() || '.jpg';
    const baseName = sanitizeSlug(path.basename(name, path.extname(name)), `photo-${totalMatched}`);
    const filename = `${baseName}${ext}`;
    const destDiskPath = path.join(PUBLIC_PHOTOS_DIR, safeRestaurantDir, filename);

    const alreadyPresent = fs.existsSync(destDiskPath);

    const distLabel = best.distKm !== null ? `${Math.round(best.distKm * 1000)}m` : 'no-gps';
    console.log(
      `  [${best.restaurant.name}] ${name} (${best.reason}, ${distLabel})${
        alreadyPresent ? ' — already in public/photos, skipping' : ''
      }`,
    );

    if (alreadyPresent || dryRun) continue;

    fs.mkdirSync(path.dirname(destDiskPath), { recursive: true });
    fs.copyFileSync(imgPath, destDiskPath);

    const description = sidecar?.description?.trim() || '';
    if (description) {
      if (!Array.isArray(best.restaurant.photos)) {
        best.restaurant.photos = [];
      }
      best.restaurant.photos.push({
        file: filename,
        caption: description,
      });
      best.restaurant.updatedAt = new Date().toISOString();
      jsonModified = true;
    }
    totalAdded += 1;
  }

  if (!dryRun && totalAdded > 0) {
    if (jsonModified) {
      fs.writeFileSync(RESTAURANTS_PATH, `${JSON.stringify(restaurants, null, 2)}\n`, 'utf-8');
      console.log(
        `\nImported ${totalAdded} new photo(s) into public/photos/ and saved photo captions to src/data/restaurants.json.`,
      );
    } else {
      console.log(
        `\nImported ${totalAdded} new photo(s) into public/photos/ (auto-discovered at build/dev time; no restaurants.json changes needed).`,
      );
    }
  } else if (dryRun) {
    console.log(`\nDry run complete. Found ${totalMatched} matching photo(s). Re-run without --dry-run to import.`);
  } else {
    console.log(`\nNo new photos added (${totalMatched} matched, already in public/photos).`);
  }
}

main();
