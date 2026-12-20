#!/usr/bin/env node
/**
 * Scans a Google Photos Takeout directory for stationary multi-photo dining clusters
 * (both geotagged and non-GPS indoor/at-sea/in-flight sessions) and compares them
 * against existing entries in src/data/restaurants.json.
 *
 * Usage:
 *   node scripts/scan-takeout-dinners.mjs [path-to-Google-Photos-folder]
 */
import fs from 'node:fs';
import path from 'node:path';

const takeoutRoot = path.resolve(
  process.argv[2] ||
    path.join(process.cwd(), '..', 'takeout-20261217T201256Z-1-001', 'Takeout', 'Google Photos'),
);
const restaurantsPath = path.resolve(process.cwd(), 'src', 'data', 'restaurants.json');

const existingRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8'));

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

if (!fs.existsSync(takeoutRoot)) {
  console.error(`Google Photos Takeout folder not found: ${takeoutRoot}`);
  process.exit(1);
}

const yearDirs = fs
  .readdirSync(takeoutRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^Photos from 20(19|2[0-9])$/.test(d.name))
  .map((d) => path.join(takeoutRoot, d.name));

const geoPhotos = [];
const noGeoPhotos = [];
let jsonCount = 0;

for (const dir of yearDirs) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    jsonCount += 1;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const ts = Number(data.photoTakenTime?.timestamp || 0);
      if (!ts) continue;
      const title = data.title || '';
      if (!/\.(jpe?g|png|webp|heic)$/i.test(title)) continue;

      const geo =
        data.geoData && (data.geoData.latitude !== 0 || data.geoData.longitude !== 0)
          ? data.geoData
          : data.geoDataExif &&
              (data.geoDataExif.latitude !== 0 || data.geoDataExif.longitude !== 0)
            ? data.geoDataExif
            : null;

      const imagePath = path.join(dir, title);
      const exists = fs.existsSync(imagePath);

      if (geo && Number.isFinite(Number(geo.latitude)) && Number.isFinite(Number(geo.longitude))) {
        geoPhotos.push({
          ts,
          lat: Number(geo.latitude),
          lng: Number(geo.longitude),
          title,
          imagePath: exists ? imagePath : null,
        });
      } else if (exists && /^(PXL_|IMG_|MVIMG_)/i.test(title)) {
        noGeoPhotos.push({ ts, title, imagePath });
      }
    } catch {
      // Skip malformed JSON sidecars
    }
  }
}

geoPhotos.sort((a, b) => a.ts - b.ts);
noGeoPhotos.sort((a, b) => a.ts - b.ts);
console.log(
  `Scanned ${jsonCount} JSON files -> ${geoPhotos.length} geotagged photos, ${noGeoPhotos.length} non-GPS camera photos.`,
);

// Detect home location (grid cell visited on the most distinct days)
const cellDays = new Map();
for (const p of geoPhotos) {
  const key = `${Math.round(p.lat * 500)},${Math.round(p.lng * 500)}`;
  const day = new Date(p.ts * 1000).toISOString().slice(0, 10);
  if (!cellDays.has(key)) cellDays.set(key, { days: new Set(), latSum: 0, lngSum: 0, count: 0 });
  const c = cellDays.get(key);
  c.days.add(day);
  c.latSum += p.lat;
  c.lngSum += p.lng;
  c.count += 1;
}
const topCell = [...cellDays.values()].sort((a, b) => b.days.size - a.days.size)[0];
const homeLat = topCell ? topCell.latSum / topCell.count : null;
const homeLng = topCell ? topCell.lngSum / topCell.count : null;

// Cluster stationary sessions (within 120m and <= 45 min between consecutive photos)
const clusters = [];
let cur = null;
for (const p of geoPhotos) {
  if (!cur) {
    cur = { photos: [p], latSum: p.lat, lngSum: p.lng };
    continue;
  }
  const cLat = cur.latSum / cur.photos.length;
  const cLng = cur.lngSum / cur.photos.length;
  const gapMin = (p.ts - cur.photos[cur.photos.length - 1].ts) / 60;
  const dist = haversineMeters(cLat, cLng, p.lat, p.lng);
  if (gapMin <= 45 && dist <= 120) {
    cur.photos.push(p);
    cur.latSum += p.lat;
    cur.lngSum += p.lng;
  } else {
    clusters.push(cur);
    cur = { photos: [p], latSum: p.lat, lngSum: p.lng };
  }
}
if (cur) clusters.push(cur);

const candidates = [];
for (const c of clusters) {
  if (c.photos.length < 4) continue;
  const startTs = c.photos[0].ts;
  const endTs = c.photos[c.photos.length - 1].ts;
  const durationMin = Math.round((endTs - startTs) / 60);
  if (durationMin < 20 || durationMin > 270) continue;

  const lat = Number((c.latSum / c.photos.length).toFixed(6));
  const lng = Number((c.lngSum / c.photos.length).toFixed(6));
  if (homeLat != null && haversineMeters(lat, lng, homeLat, homeLng) < 250) continue;

  const matchedExisting = existingRestaurants.find(
    (r) =>
      r.coordinates && haversineMeters(lat, lng, r.coordinates.lat, r.coordinates.lng) < 250,
  );

  const avgIntervalMin = Number((durationMin / (c.photos.length - 1)).toFixed(1));
  const utcDate = new Date(startTs * 1000);
  const approxLocalHour = (utcDate.getUTCHours() + Math.round(lng / 15) + 24) % 24;

  let mealScore = 0;
  if (approxLocalHour >= 17 && approxLocalHour <= 22) mealScore += 3;
  else if (approxLocalHour >= 11 && approxLocalHour <= 15) mealScore += 2;
  if (c.photos.length >= 7 && c.photos.length <= 35) mealScore += 2;
  if (durationMin >= 45 && durationMin <= 210) mealScore += 2;
  if (avgIntervalMin >= 2.5 && avgIntervalMin <= 20) mealScore += 2;

  candidates.push({
    date: utcDate.toISOString().slice(0, 10),
    approxLocalHour,
    durationMin,
    photoCount: c.photos.length,
    avgIntervalMin,
    mealScore,
    lat,
    lng,
    existingMatch: matchedExisting ? matchedExisting.name : null,
    samplePhoto: c.photos[Math.floor(c.photos.length / 2)].imagePath || c.photos[0].imagePath,
  });
}

candidates.sort((a, b) => b.mealScore - a.mealScore || b.photoCount - a.photoCount);

console.log('\n--- EXISTING RESTAURANTS DETECTED ---');
for (const c of candidates.filter((x) => x.existingMatch)) {
  console.log(
    `${c.date} ~${String(c.approxLocalHour).padStart(2, '0')}:00 | ${String(c.photoCount).padStart(2)}p | ${String(c.durationMin).padStart(3)}m | score=${c.mealScore} | ${c.existingMatch}`,
  );
}

console.log('\n--- TOP NEW CANDIDATES (score >= 7) ---');
for (const c of candidates.filter((x) => !x.existingMatch && x.mealScore >= 7)) {
  console.log(
    `${c.date} ~${String(c.approxLocalHour).padStart(2, '0')}:00 | ${String(c.photoCount).padStart(2)}p | ${String(c.durationMin).padStart(3)}m | avg ${c.avgIntervalMin}m | score=${c.mealScore} | (${c.lat}, ${c.lng})`,
  );
}

// Non-GPS clusters (e.g., cruises, flights, basement venues)
const noGeoClusters = [];
let ngCur = null;
for (const p of noGeoPhotos) {
  if (!ngCur) {
    ngCur = [p];
    continue;
  }
  const gapMin = (p.ts - ngCur[ngCur.length - 1].ts) / 60;
  if (gapMin <= 35) {
    ngCur.push(p);
  } else {
    if (ngCur.length >= 5) {
      const dur = Math.round((ngCur[ngCur.length - 1].ts - ngCur[0].ts) / 60);
      if (dur >= 25 && dur <= 240) {
        noGeoClusters.push({
          date: new Date(ngCur[0].ts * 1000).toISOString().slice(0, 10),
          photoCount: ngCur.length,
          durationMin: dur,
          samplePhoto: ngCur[Math.floor(ngCur.length / 2)].imagePath,
        });
      }
    }
    ngCur = [p];
  }
}

console.log(`\n--- NON-GPS CAMERA CLUSTERS (${noGeoClusters.length}) ---`);
for (const c of noGeoClusters) {
  console.log(`${c.date} | ${String(c.photoCount).padStart(2)}p | ${String(c.durationMin).padStart(3)}m | ${c.samplePhoto}`);
}
