import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  GitCommitHorizontal,
  ImagePlus,
  MapPin,
  X,
} from 'lucide-react';
import type { RestaurantEntry, RestaurantPhoto } from '../types/restaurant';
import {
  scanGooglePhotosTakeout,
  type TakeoutMatchMode,
  type TakeoutPhotoMatch,
  type TakeoutScanResult,
} from '../lib/googlePhotosTakeout';
import { formatVisitDate, resizePhotoInBrowser } from '../lib/storage';

interface GooglePhotosImportModalProps {
  restaurants: RestaurantEntry[];
  githubConnected: boolean;
  githubCommitting: boolean;
  onClose: () => void;
  onAttachPhotos: (
    additionsByRestaurantId: Map<string, RestaurantPhoto[]>,
    andCommitToGitHub: boolean,
  ) => Promise<void>;
}

function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}

export function GooglePhotosImportModal({
  restaurants,
  githubConnected,
  githubCommitting,
  onClose,
  onAttachPhotos,
}: GooglePhotosImportModalProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[] | null>(null);
  const [matchMode, setMatchMode] = useState<TakeoutMatchMode>('both_or_date');
  const [dateToleranceDays, setDateToleranceDays] = useState<number>(1);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(0.5);

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ scanned: number; total: number } | null>(null);
  const [scanResult, setScanResult] = useState<TakeoutScanResult | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [dishNames, setDishNames] = useState<Record<string, string>>({});
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Set non-standard directory selection attributes on the hidden file input
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute('webkitdirectory', '');
      input.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !attaching && !githubCommitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attaching, githubCommitting, onClose]);

  // Run scan whenever files or filter options change
  useEffect(() => {
    if (!selectedFiles || selectedFiles.length === 0) return;

    let cancelled = false;
    setScanning(true);
    setError(null);
    setScanProgress({ scanned: 0, total: selectedFiles.length });

    scanGooglePhotosTakeout(
      selectedFiles,
      restaurants,
      { matchMode, dateToleranceDays, maxDistanceKm },
      (scanned, total) => {
        if (!cancelled) {
          setScanProgress({ scanned, total });
        }
      },
    )
      .then((result) => {
        if (cancelled) return;
        setScanResult(result);
        // Pre-select high-confidence matches (date+location or close location) that aren't duplicates
        const nextSelected = new Set<string>();
        const nextDishNames: Record<string, string> = {};
        for (const match of result.matches) {
          const defaultDish =
            match.description ||
            match.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          nextDishNames[match.matchKey] = defaultDish;
          if (!match.alreadyAttached && match.matchReason !== 'date') {
            nextSelected.add(match.matchKey);
          }
        }
        // If only date matches were found, pre-select non-duplicate date matches too
        if (nextSelected.size === 0) {
          for (const match of result.matches) {
            if (!match.alreadyAttached) {
              nextSelected.add(match.matchKey);
            }
          }
        }
        setSelectedKeys(nextSelected);
        setDishNames(nextDishNames);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to scan Google Photos folder.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setScanning(false);
          setScanProgress(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFiles, restaurants, matchMode, dateToleranceDays, maxDistanceKm]);

  // Manage preview object URLs safely to avoid memory leaks
  const previewUrls = useMemo(() => {
    const map = new Map<string, string>();
    if (!scanResult) return map;
    for (const match of scanResult.matches) {
      map.set(match.matchKey, URL.createObjectURL(match.file));
    }
    return map;
  }, [scanResult]);

  useEffect(() => {
    return () => {
      for (const url of previewUrls.values()) {
        URL.revokeObjectURL(url);
      }
    };
  }, [previewUrls]);

  const groupedMatches = useMemo(() => {
    if (!scanResult) return [];
    const byId = new Map<string, { restaurant: RestaurantEntry; matches: TakeoutPhotoMatch[] }>();
    const restaurantById = new Map(restaurants.map((r) => [r.id, r]));

    for (const match of scanResult.matches) {
      const restaurant = restaurantById.get(match.restaurantId);
      if (!restaurant) continue;
      let group = byId.get(match.restaurantId);
      if (!group) {
        group = { restaurant, matches: [] };
        byId.set(match.restaurantId, group);
      }
      group.matches.push(match);
    }

    return Array.from(byId.values()).sort((a, b) =>
      b.restaurant.visitDate.localeCompare(a.restaurant.visitDate),
    );
  }, [scanResult, restaurants]);

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleGroup = (matches: TakeoutPhotoMatch[], select: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const m of matches) {
        if (select) next.add(m.matchKey);
        else next.delete(m.matchKey);
      }
      return next;
    });
  };

  const handleConfirmImport = async (andCommitToGitHub: boolean) => {
    if (!scanResult || selectedKeys.size === 0) return;
    setAttaching(true);
    setError(null);
    try {
      const chosen = scanResult.matches.filter((m) => selectedKeys.has(m.matchKey));
      const additions = new Map<string, RestaurantPhoto[]>();

      for (const match of chosen) {
        const resizedDataUrl = await resizePhotoInBrowser(match.file);
        const list = additions.get(match.restaurantId) || [];
        const cleanBase = match.fileName
          .replace(/\.[^.]+$/, '')
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48);

        list.push({
          id: `${cleanBase || 'photo'}-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          url: resizedDataUrl,
          dishName:
            (dishNames[match.matchKey] || '').trim() ||
            match.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          caption: match.description || '',
          uploadedAt: match.takenTimestampMs
            ? new Date(match.takenTimestampMs).toISOString()
            : new Date().toISOString(),
        });
        additions.set(match.restaurantId, list);
      }

      await onAttachPhotos(additions, andCommitToGitHub);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process selected photos.');
    } finally {
      setAttaching(false);
    }
  };

  const selectedRestaurantCount = useMemo(() => {
    if (!scanResult) return 0;
    const ids = new Set<string>();
    for (const m of scanResult.matches) {
      if (selectedKeys.has(m.matchKey)) ids.add(m.restaurantId);
    }
    return ids.size;
  }, [scanResult, selectedKeys]);

  const busy = scanning || attaching || githubCommitting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060605]/80 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="takeout-import-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2E2D29] bg-[#121210] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={folderInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) {
              setSelectedFiles(list);
            }
          }}
        />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#272623] bg-[#151513] px-6 py-5">
          <div>
            <p className="text-xs font-medium text-[#9B968C]">
              Google Photos Takeout · Date &amp; GPS Matcher
            </p>
            <h2
              id="takeout-import-title"
              className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#F3F1EC]"
            >
              Import Food Photos from Google Photos Archive
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close importer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#9B968C] hover:bg-[#22211E] hover:text-[#F3F1EC] cursor-pointer disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter & Folder Selection Toolbar */}
        <div className="border-b border-[#272623] bg-[#121210] px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={busy}
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-[#F3F1EC] px-4 py-2 text-sm font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              {selectedFiles ? 'Choose Different Takeout Folder' : 'Select Takeout Folder'}
            </button>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <label className="flex items-center gap-1.5 text-[#9B968C]">
                <span>Match</span>
                <select
                  value={matchMode}
                  disabled={busy}
                  onChange={(e) => setMatchMode(e.target.value as TakeoutMatchMode)}
                  className="rounded-md border border-[#32302C] bg-[#151513] px-2.5 py-1.5 font-medium text-[#F3F1EC] cursor-pointer"
                >
                  <option value="both_or_date">Date or GPS Location</option>
                  <option value="both">Date + GPS Location Only</option>
                  <option value="location">GPS Location Only</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[#9B968C]">
                <span>Date</span>
                <select
                  value={dateToleranceDays}
                  disabled={busy || matchMode === 'location'}
                  onChange={(e) => setDateToleranceDays(Number(e.target.value))}
                  className="rounded-md border border-[#32302C] bg-[#151513] px-2.5 py-1.5 font-medium text-[#F3F1EC] cursor-pointer disabled:opacity-50"
                >
                  <option value={0}>Exact day</option>
                  <option value={1}>±1 day (travel safe)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[#9B968C]">
                <span>Radius</span>
                <select
                  value={maxDistanceKm}
                  disabled={busy}
                  onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                  className="rounded-md border border-[#32302C] bg-[#151513] px-2.5 py-1.5 font-medium text-[#F3F1EC] cursor-pointer"
                >
                  <option value={0.25}>250 m</option>
                  <option value={0.5}>500 m</option>
                  <option value={1.5}>1.5 km</option>
                </select>
              </label>
            </div>
          </div>

          {scanResult && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9B968C]">
              <span className="font-mono tabular-nums">
                Scanned {scanResult.imageFilesScanned.toLocaleString()} photos &amp;{' '}
                {scanResult.sidecarJsonCount.toLocaleString()} Takeout JSON files · Found{' '}
                <strong className="font-semibold text-[#F3F1EC]">
                  {scanResult.matches.length}
                </strong>{' '}
                {scanResult.matches.length === 1 ? 'match' : 'matches'} across{' '}
                {groupedMatches.length}{' '}
                {groupedMatches.length === 1 ? 'restaurant' : 'restaurants'}
              </span>
              {scanResult.skippedHeicCount > 0 && (
                <span>
                  ({scanResult.skippedHeicCount} HEIC files skipped—convert to JPEG or use the local
                  CLI script)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-md border border-[#5A2922] bg-[#261311] px-3.5 py-2.5 text-xs text-[#F59A8E]"
            >
              {error}
            </p>
          )}

          {scanning && (
            <div className="rounded-xl border border-[#272623] bg-[#151513] px-6 py-14 text-center">
              <p className="font-serif text-lg text-[#F3F1EC]">
                Scanning Google Photos metadata &amp; EXIF GPS...
              </p>
              {scanProgress && (
                <p className="mt-2 font-mono text-xs tabular-nums text-[#9B968C]">
                  {scanProgress.scanned.toLocaleString()} / {scanProgress.total.toLocaleString()}{' '}
                  photos checked
                </p>
              )}
            </div>
          )}

          {!scanning && !scanResult && (
            <div className="rounded-xl border border-[#272623] bg-[#151513] p-6 space-y-4">
              <p className="text-sm leading-relaxed text-[#9B968C]">
                Unzip your Google Photos export from{' '}
                <strong className="font-medium text-[#F3F1EC]">takeout.google.com</strong>, then
                select the extracted <code className="font-mono text-xs text-[#F3F1EC]">Google Photos</code>{' '}
                folder above. Everything is parsed locally in your browser—no photos leave your
                computer until you select the food shots you want to commit.
              </p>
              <ul className="space-y-2 text-xs text-[#9B968C]">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EB634E]" aria-hidden="true" />
                  <span>
                    Reads Google Takeout{' '}
                    <code className="font-mono text-[#F3F1EC]">.supplemental-metadata.json</code> /{' '}
                    <code className="font-mono text-[#F3F1EC]">.json</code> sidecars and embedded
                    JPEG EXIF timestamps &amp; GPS coordinates.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ImagePlus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EB634E]" aria-hidden="true" />
                  <span>
                    Matches against all {restaurants.length} saved visits (Seattle, Paris, Sydney)
                    so you can visually pick only the dish photos before attaching or committing.
                  </span>
                </li>
              </ul>
              <p className="border-t border-[#242320] pt-3 text-xs text-[#9B968C]">
                Have a multi-gigabyte Takeout archive? You can also run the included CLI importer on
                your cloned repo:{' '}
                <code className="font-mono text-[#F3F1EC]">
                  node scripts/import-google-photos.mjs ~/Downloads/Takeout
                </code>
              </p>
            </div>
          )}

          {!scanning && scanResult && groupedMatches.length === 0 && (
            <div className="rounded-xl border border-[#272623] bg-[#151513] px-6 py-12 text-center">
              <p className="font-serif text-xl text-[#F3F1EC]">No matching photos found</p>
              <p className="mt-2 text-sm text-[#9B968C]">
                Try switching Match to <strong className="text-[#F3F1EC]">Date or GPS Location</strong>, increasing the radius
                to <strong className="text-[#F3F1EC]">1.5 km</strong>, or selecting the parent year folder that contains both
                the JPEGs and their <code className="font-mono text-xs text-[#D5D2CA]">.json</code> sidecars.
              </p>
            </div>
          )}

          {!scanning && groupedMatches.length > 0 && (
            <div className="space-y-8">
              {groupedMatches.map(({ restaurant, matches }) => {
                const selectedInGroup = matches.filter((m) => selectedKeys.has(m.matchKey)).length;
                return (
                  <section key={restaurant.id} className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#272623] pb-2">
                      <div>
                        <h3 className="font-serif text-xl font-medium text-[#F3F1EC]">
                          {restaurant.name}
                          {restaurant.michelinStars > 0 && (
                            <span className="ml-1 text-[#EB634E]">*</span>
                          )}
                        </h3>
                        <p className="text-xs text-[#9B968C]">
                          {restaurant.city} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatVisitDate(restaurant.visitDate)}
                          </span>{' '}
                          · {selectedInGroup}/{matches.length} selected
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => toggleGroup(matches, true)}
                          className="font-medium text-[#F3F1EC] hover:text-[#EB634E] cursor-pointer"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleGroup(matches, false)}
                          className="text-[#9B968C] hover:text-[#F3F1EC] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                      {matches.map((match) => {
                        const isSelected = selectedKeys.has(match.matchKey);
                        const previewUrl = previewUrls.get(match.matchKey);
                        const reasonText =
                          match.matchReason === 'date_and_location'
                            ? `Date + ${match.distanceKm !== null ? formatDistance(match.distanceKm) : 'GPS'}`
                            : match.matchReason === 'location'
                              ? `${match.distanceKm !== null ? formatDistance(match.distanceKm) : 'GPS'} away`
                              : `Date match${match.takenDateIso ? ` (${match.takenDateIso})` : ''}`;

                        return (
                          <div
                            key={match.matchKey}
                            className={`overflow-hidden rounded-xl border bg-[#151513] transition-colors ${
                              isSelected ? 'border-[#EB634E] ring-1 ring-[#EB634E]' : 'border-[#272623]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleKey(match.matchKey)}
                              className="relative block aspect-[4/3] w-full overflow-hidden bg-[#1B1A18] cursor-pointer text-left"
                            >
                              {previewUrl && (
                                <img
                                  src={previewUrl}
                                  alt={match.fileName}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              )}
                              <span
                                className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md border text-xs transition-colors ${
                                  isSelected
                                    ? 'border-[#D14935] bg-[#D14935] text-white'
                                    : 'border-white/75 bg-[#0C0C0B]/60 text-white'
                                }`}
                              >
                                {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                              </span>
                            </button>

                            <div className="p-2.5 space-y-1.5">
                              <p
                                className={`text-[11px] font-medium ${
                                  match.matchReason === 'date_and_location'
                                    ? 'text-[#52C088]'
                                    : 'text-[#9B968C]'
                                }`}
                              >
                                {reasonText}
                                {match.alreadyAttached && ' · Already added'}
                              </p>
                              <input
                                type="text"
                                value={dishNames[match.matchKey] || ''}
                                onChange={(e) =>
                                  setDishNames((prev) => ({
                                    ...prev,
                                    [match.matchKey]: e.target.value,
                                  }))
                                }
                                placeholder="Dish name"
                                aria-label={`Dish name for ${match.fileName}`}
                                className="w-full rounded border border-[#32302C] bg-[#0C0C0B] px-2 py-1 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#272623] bg-[#151513] px-6 py-4">
          <p className="font-mono text-xs tabular-nums text-[#9B968C]">
            {selectedKeys.size > 0
              ? `${selectedKeys.size} ${selectedKeys.size === 1 ? 'photo' : 'photos'} selected across ${selectedRestaurantCount} ${
                  selectedRestaurantCount === 1 ? 'restaurant' : 'restaurants'
                }`
              : 'Pick the dish photos you want to keep'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-[#35332E] bg-[#1B1A18] px-4 py-2 text-sm font-medium text-[#F3F1EC] hover:bg-[#262522] cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || selectedKeys.size === 0}
              onClick={() => void handleConfirmImport(false)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-[#F3F1EC] bg-[#151513] px-4 py-2 text-sm font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer disabled:opacity-40"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {attaching && !githubCommitting
                ? 'Attaching...'
                : `Attach ${selectedKeys.size || ''} Photos`}
            </button>
            {githubConnected && (
              <button
                type="button"
                disabled={busy || selectedKeys.size === 0}
                onClick={() => void handleConfirmImport(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#D14935] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-40"
              >
                <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                {attaching || githubCommitting
                  ? 'Attaching & Committing...'
                  : `Attach & Commit to GitHub`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
