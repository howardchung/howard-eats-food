import { memo, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  EyeOff,
  GitBranch,
  GitCommitHorizontal,
  Instagram,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { AutoPublishSettings, RestaurantEntry, RestaurantPhoto } from '../types/restaurant';
import type { LastGitHubCommit } from '../lib/github';
import {
  MAX_INSTAGRAM_PHOTOS,
  buildInstagramCaption,
  isGitHubPublishableUrl,
  resolveSelectedInstagramPhotos,
} from '../lib/storage';
import { MonographArtwork } from './MonographArtwork';

const DRAFT_FLUSH_DEBOUNCE_MS = 300;

interface PhotoThumbnailStripProps {
  photos: RestaurantPhoto[];
  activePhotoIndex: number;
  coverPhotoUrl?: string;
  excludedPhotoUrlSet: Set<string>;
  onSelectIndex: (index: number) => void;
}

const PhotoThumbnailStrip = memo(function PhotoThumbnailStrip({
  photos,
  activePhotoIndex,
  coverPhotoUrl,
  excludedPhotoUrlSet,
  onSelectIndex,
}: PhotoThumbnailStripProps) {
  const effectiveCoverUrl = coverPhotoUrl || photos[0]?.url;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {photos.map((photo, index) => {
        const isExcluded = excludedPhotoUrlSet.has(photo.url);
        const isCover = photo.url === effectiveCoverUrl;
        return (
          <button
            key={photo.id}
            type="button"
            onClick={() => onSelectIndex(index)}
            className={`relative h-14 w-18 overflow-hidden rounded-lg border-2 transition-opacity cursor-pointer ${
              index === activePhotoIndex
                ? 'border-[#EB634E] opacity-100'
                : isExcluded
                  ? 'border-[#32302C] opacity-40 hover:opacity-75'
                  : 'border-transparent opacity-65 hover:opacity-100'
            }`}
          >
            <img
              src={photo.url}
              alt={photo.dishName || `Photo ${index + 1}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            {photo.standout && (
              <span
                title="Standout dish"
                className="absolute left-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-[#0C0C0B]/85 text-[#F2B56B]"
              >
                <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              </span>
            )}
            {isExcluded && (
              <span
                title="Excluded from Instagram"
                className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-[#0C0C0B]/85 text-[#F59A8E]"
              >
                <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
              </span>
            )}
            {isCover && (
              <span
                title="Cover photo"
                className="pointer-events-none absolute bottom-1 left-1 rounded bg-[#0C0C0B]/85 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#52C088]"
              >
                Cover
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

interface InstagramPhotoSelectorGridProps {
  restaurantName: string;
  photos: RestaurantPhoto[];
  selectedCount: number;
  selectedOrderByUrl: Map<string, number>;
  excludedCount: number;
  excessInstagramPhotos: number;
  needsInstagramExclusions: boolean;
  onTogglePhoto: (url: string) => void;
  onMovePhoto: (url: string, direction: -1 | 1) => void;
  onExcludeBeyondMax: () => void;
  onIncludeAll: () => void;
  onExcludeAll: () => void;
}

const InstagramPhotoSelectorGrid = memo(function InstagramPhotoSelectorGrid({
  restaurantName,
  photos,
  selectedCount,
  selectedOrderByUrl,
  excludedCount,
  excessInstagramPhotos,
  needsInstagramExclusions,
  onTogglePhoto,
  onMovePhoto,
  onExcludeBeyondMax,
  onIncludeAll,
  onExcludeAll,
}: InstagramPhotoSelectorGridProps) {
  return (
    <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="font-serif text-lg font-medium text-[#F3F1EC]">
            Include, Exclude &amp; Order Instagram Photos
          </h4>
          <p className="mt-0.5 text-xs text-[#9B968C]">
            Click any photo to exclude it from Instagram (it stays on the restaurant page). Use
            arrows on included photos to adjust slide order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span
            className={`font-mono text-xs tabular-nums ${
              needsInstagramExclusions ? 'font-medium text-[#F07C6C]' : 'text-[#9B968C]'
            }`}
          >
            {selectedCount} / {MAX_INSTAGRAM_PHOTOS} included
            {excludedCount > 0 && ` · ${excludedCount} excluded`}
          </span>
          {needsInstagramExclusions && (
            <button
              type="button"
              onClick={onExcludeBeyondMax}
              className="rounded-md bg-[#D14935] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer"
            >
              Exclude Beyond {MAX_INSTAGRAM_PHOTOS}
            </button>
          )}
          <button
            type="button"
            onClick={onIncludeAll}
            disabled={excludedCount === 0}
            className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Include All
          </button>
          <button
            type="button"
            onClick={onExcludeAll}
            disabled={selectedCount === 0}
            className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#9B968C] whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Exclude All
          </button>
        </div>
      </div>

      {needsInstagramExclusions && (
        <p className="mt-3 text-xs text-[#F7B98B]">
          {photos.length} photos total — exclude at least{' '}
          <strong className="font-medium text-[#FCE0C8]">
            {excessInstagramPhotos} more {excessInstagramPhotos === 1 ? 'photo' : 'photos'}
          </strong>{' '}
          so {MAX_INSTAGRAM_PHOTOS} or fewer remain for Instagram.
        </p>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
        {photos.map((photo, idx) => {
          const selectedOrder = selectedOrderByUrl.get(photo.url);
          const isIncluded = selectedOrder !== undefined;
          const exceedsLimit = isIncluded && selectedOrder >= MAX_INSTAGRAM_PHOTOS;

          return (
            <div
              key={photo.id}
              className={`group relative aspect-square overflow-hidden rounded-lg border transition-all ${
                exceedsLimit
                  ? 'border-[#F07C6C] ring-2 ring-[#F07C6C]/70'
                  : isIncluded
                    ? 'border-[#D14935] ring-2 ring-[#D14935]/70'
                    : 'border-[#272623] opacity-45 hover:opacity-75'
              }`}
            >
              <button
                type="button"
                onClick={() => onTogglePhoto(photo.url)}
                aria-pressed={isIncluded}
                aria-label={
                  isIncluded
                    ? `Exclude slide ${selectedOrder + 1} (${photo.dishName || `Photo ${idx + 1}`}) from Instagram`
                    : `Include ${photo.dishName || `Photo ${idx + 1}`} in Instagram`
                }
                className="h-full w-full cursor-pointer"
              >
                <img
                  src={photo.url}
                  alt={photo.dishName || `${restaurantName} photo ${idx + 1}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>

              {isIncluded ? (
                <>
                  <span
                    className={`pointer-events-none absolute left-1.5 top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded px-1 font-mono text-[11px] font-semibold tabular-nums text-white shadow ${
                      exceedsLimit ? 'bg-[#B63524]' : 'bg-[#D14935]'
                    }`}
                  >
                    {selectedOrder + 1}
                  </span>

                  {selectedCount > 1 && (
                    <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        disabled={selectedOrder === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePhoto(photo.url, -1);
                        }}
                        aria-label={`Move slide ${selectedOrder + 1} earlier`}
                        className="flex h-6 w-6 items-center justify-center rounded bg-[#0C0C0B]/85 text-[#F3F1EC] hover:bg-[#D14935] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={selectedOrder === selectedCount - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePhoto(photo.url, 1);
                        }}
                        aria-label={`Move slide ${selectedOrder + 1} later`}
                        className="flex h-6 w-6 items-center justify-center rounded bg-[#0C0C0B]/85 text-[#F3F1EC] hover:bg-[#D14935] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-[#0C0C0B]/85 px-1.5 py-0.5 text-[10px] font-medium text-[#F59A8E]">
                  <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                  Excluded
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

interface RestaurantEditorProps {
  restaurants: RestaurantEntry[];
  selectedRestaurantId: string | null;
  expandInstagramSignal?: number;
  autoPublishSettings: AutoPublishSettings;
  githubConnected: boolean;
  githubCommitting: boolean;
  lastGitHubCommit: LastGitHubCommit | null;
  githubError: string | null;
  flushDraftRef?: MutableRefObject<(() => RestaurantEntry | null) | null>;
  onSelectRestaurant: (restaurantId: string) => void;
  onUpdate: (updated: RestaurantEntry) => void;
  onDelete: (id: string) => void;
  onCommitToGitHub: (
    commitMessage?: string,
    overrideEntry?: RestaurantEntry,
  ) => Promise<boolean>;
  onViewPublicPage: (restaurantId: string) => void;
}

export function RestaurantEditor({
  restaurants,
  selectedRestaurantId,
  expandInstagramSignal = 0,
  autoPublishSettings,
  githubConnected,
  githubCommitting,
  lastGitHubCommit,
  githubError,
  flushDraftRef,
  onSelectRestaurant,
  onUpdate,
  onDelete,
  onCommitToGitHub,
  onViewPublicPage,
}: RestaurantEditorProps) {
  const [filterQuery, setFilterQuery] = useState('');

  const sortedRestaurants = useMemo(
    () => [...restaurants].sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    [restaurants],
  );

  const filteredRestaurants = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return sortedRestaurants;
    return sortedRestaurants.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q),
    );
  }, [sortedRestaurants, filterQuery]);

  const sourceRestaurant = useMemo(() => {
    if (selectedRestaurantId) {
      const found = restaurants.find((r) => r.id === selectedRestaurantId);
      if (found) return found;
    }
    return sortedRestaurants[0] ?? null;
  }, [restaurants, selectedRestaurantId, sortedRestaurants]);

  // Buffer edits in local draft state so typing doesn't re-render App & InstagramHub on every keystroke.
  const [draft, setDraft] = useState<RestaurantEntry | null>(sourceRestaurant);
  const draftRef = useRef<RestaurantEntry | null>(sourceRestaurant);
  const dirtyRef = useRef(false);
  const flushTimerRef = useRef<number | null>(null);
  const lastFlushedRef = useRef<RestaurantEntry | null>(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const cancelPendingFlush = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, []);

  const flushDraft = useCallback((): RestaurantEntry | null => {
    cancelPendingFlush();
    if (!dirtyRef.current || !draftRef.current) {
      return null;
    }
    const toFlush = draftRef.current;
    dirtyRef.current = false;
    lastFlushedRef.current = toFlush;
    onUpdateRef.current(toFlush);
    return toFlush;
  }, [cancelPendingFlush]);

  useEffect(() => {
    if (!flushDraftRef) return;
    flushDraftRef.current = flushDraft;
    return () => {
      flushDraftRef.current = null;
    };
  }, [flushDraftRef, flushDraft]);

  // Flush any pending edits if the editor unmounts (e.g. navigating away from /tools).
  useEffect(() => {
    return () => {
      flushDraft();
    };
  }, [flushDraft]);

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [ratingText, setRatingText] = useState(
    sourceRestaurant && sourceRestaurant.rating !== null ? String(sourceRestaurant.rating) : '',
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [igExpanded, setIgExpanded] = useState(false);
  const [igPreviewIndex, setIgPreviewIndex] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);

  // Sync local draft when switching restaurants or when an external update occurs
  // (e.g. GitHub pull, reset to repo, Google Photos import, or sidebar queue toggle).
  useEffect(() => {
    if (!sourceRestaurant) {
      cancelPendingFlush();
      dirtyRef.current = false;
      draftRef.current = null;
      setDraft(null);
      return;
    }

    const currentDraft = draftRef.current;
    if (currentDraft && currentDraft.id !== sourceRestaurant.id) {
      flushDraft();
      draftRef.current = sourceRestaurant;
      setDraft(sourceRestaurant);
      setActivePhotoIndex(0);
      setRatingText(sourceRestaurant.rating !== null ? String(sourceRestaurant.rating) : '');
      setConfirmDelete(false);
      setIgPreviewIndex(0);
      return;
    }

    if (sourceRestaurant === lastFlushedRef.current) {
      return;
    }

    cancelPendingFlush();
    dirtyRef.current = false;
    draftRef.current = sourceRestaurant;
    setDraft(sourceRestaurant);
    setRatingText(sourceRestaurant.rating !== null ? String(sourceRestaurant.rating) : '');
  }, [sourceRestaurant, cancelPendingFlush, flushDraft]);

  const restaurant = draft;

  useEffect(() => {
    if (expandInstagramSignal > 0) {
      setIgExpanded(true);
    }
  }, [expandInstagramSignal]);

  useEffect(() => {
    if (!restaurant) return;
    if (activePhotoIndex >= restaurant.photos.length && restaurant.photos.length > 0) {
      setActivePhotoIndex(restaurant.photos.length - 1);
    }
  }, [restaurant?.photos.length, activePhotoIndex]);

  const excludedPhotoUrlSet = useMemo(
    () => new Set(restaurant?.instagramExcludedPhotoUrls ?? []),
    [restaurant?.instagramExcludedPhotoUrls],
  );
  const excludedPhotoUrlSetRef = useRef(excludedPhotoUrlSet);
  excludedPhotoUrlSetRef.current = excludedPhotoUrlSet;

  const selectedInstagramPhotos = useMemo(
    () => (restaurant ? resolveSelectedInstagramPhotos(restaurant) : []),
    [
      restaurant?.photos,
      restaurant?.coverPhotoUrl,
      restaurant?.instagramPhotoUrls,
      restaurant?.instagramExcludedPhotoUrls,
    ],
  );
  const selectedInstagramPhotosRef = useRef(selectedInstagramPhotos);
  selectedInstagramPhotosRef.current = selectedInstagramPhotos;

  const excessInstagramPhotos = Math.max(
    0,
    selectedInstagramPhotos.length - MAX_INSTAGRAM_PHOTOS,
  );
  const needsInstagramExclusions = excessInstagramPhotos > 0;

  const selectedOrderByUrl = useMemo(() => {
    const map = new Map<string, number>();
    selectedInstagramPhotos.forEach((photo, idx) => {
      map.set(photo.url, idx);
    });
    return map;
  }, [selectedInstagramPhotos]);

  useEffect(() => {
    if (selectedInstagramPhotos.length === 0) {
      if (igPreviewIndex !== 0) setIgPreviewIndex(0);
    } else if (igPreviewIndex >= selectedInstagramPhotos.length) {
      setIgPreviewIndex(selectedInstagramPhotos.length - 1);
    }
  }, [selectedInstagramPhotos.length, igPreviewIndex]);

  const publishablePhotos = useMemo(
    () => selectedInstagramPhotos.filter((p) => isGitHubPublishableUrl(p.url)),
    [selectedInstagramPhotos],
  );

  const localOnlyPhotos = useMemo(
    () => selectedInstagramPhotos.filter((p) => !isGitHubPublishableUrl(p.url)),
    [selectedInstagramPhotos],
  );

  const selectOptions = useMemo(() => {
    if (!restaurant) return filteredRestaurants;
    if (filteredRestaurants.some((r) => r.id === restaurant.id)) {
      return filteredRestaurants;
    }
    return [restaurant, ...filteredRestaurants];
  }, [filteredRestaurants, restaurant]);

  const effectiveCaption = useMemo(() => {
    if (!restaurant || !igExpanded) return '';
    return typeof restaurant.instagramCaption === 'string'
      ? restaurant.instagramCaption
      : buildInstagramCaption(restaurant, autoPublishSettings);
  }, [restaurant, igExpanded, autoPublishSettings]);

  const updateFields = useCallback(
    (patch: Partial<RestaurantEntry>, immediate = false) => {
      const current = draftRef.current;
      if (!current) return;
      const next: RestaurantEntry = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      draftRef.current = next;
      setDraft(next);

      if (immediate) {
        cancelPendingFlush();
        dirtyRef.current = false;
        lastFlushedRef.current = next;
        onUpdateRef.current(next);
        return;
      }

      dirtyRef.current = true;
      cancelPendingFlush();
      flushTimerRef.current = window.setTimeout(() => {
        flushDraft();
      }, DRAFT_FLUSH_DEBOUNCE_MS);
    },
    [cancelPendingFlush, flushDraft],
  );

  const updateInstagramPhotosState = useCallback(
    (nextIncludedUrls: string[], nextExcludedUrls: string[]) => {
      const current = draftRef.current;
      if (!current) return;
      const uniqueExcluded = Array.from(new Set(nextExcludedUrls));
      const excludedSet = new Set(uniqueExcluded);
      const uniqueIncluded = Array.from(new Set(nextIncludedUrls)).filter(
        (u) => !excludedSet.has(u),
      );
      const canStayQueued =
        uniqueIncluded.length > 0 && uniqueIncluded.length <= MAX_INSTAGRAM_PHOTOS;

      updateFields(
        {
          instagramPhotoUrls: uniqueIncluded.length > 0 ? uniqueIncluded : undefined,
          instagramExcludedPhotoUrls: uniqueExcluded.length > 0 ? uniqueExcluded : undefined,
          publishToInstagram: canStayQueued ? current.publishToInstagram : false,
        },
        true,
      );
    },
    [updateFields],
  );

  const handleToggleInstagramPhoto = useCallback(
    (url: string) => {
      const current = draftRef.current;
      if (!current) return;
      const currentIncluded = selectedInstagramPhotosRef.current.map((p) => p.url);
      const currentExcluded = current.instagramExcludedPhotoUrls ?? [];

      if (excludedPhotoUrlSetRef.current.has(url)) {
        const nextExcluded = currentExcluded.filter((u) => u !== url);
        const nextIncluded = [...currentIncluded, url];
        updateInstagramPhotosState(nextIncluded, nextExcluded);
        setIgPreviewIndex(nextIncluded.length - 1);
        return;
      }

      const nextIncluded = currentIncluded.filter((u) => u !== url);
      const nextExcluded = [...currentExcluded, url];
      updateInstagramPhotosState(nextIncluded, nextExcluded);
    },
    [updateInstagramPhotosState],
  );

  const handleMoveInstagramPhoto = useCallback(
    (url: string, direction: -1 | 1) => {
      const current = draftRef.current;
      if (!current) return;
      const currentUrls = selectedInstagramPhotosRef.current.map((p) => p.url);
      const idx = currentUrls.indexOf(url);
      if (idx === -1) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= currentUrls.length) return;
      const next = [...currentUrls];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      updateInstagramPhotosState(next, current.instagramExcludedPhotoUrls ?? []);
      setIgPreviewIndex((prev) => {
        if (prev === idx) return targetIdx;
        if (prev === targetIdx) return idx;
        return prev;
      });
    },
    [updateInstagramPhotosState],
  );

  const handleExcludeBeyondMaxInstagramPhotos = useCallback(() => {
    const current = draftRef.current;
    if (!current) return;
    const currentIncluded = selectedInstagramPhotosRef.current.map((p) => p.url);
    const kept = currentIncluded.slice(0, MAX_INSTAGRAM_PHOTOS);
    const trimmed = currentIncluded.slice(MAX_INSTAGRAM_PHOTOS);
    const nextExcluded = [...(current.instagramExcludedPhotoUrls ?? []), ...trimmed];
    updateInstagramPhotosState(kept, nextExcluded);
    setIgPreviewIndex(0);
  }, [updateInstagramPhotosState]);

  const handleIncludeAllInstagramPhotos = useCallback(() => {
    const current = draftRef.current;
    if (!current) return;
    const allUrls = current.photos.map((p) => p.url);
    updateInstagramPhotosState(allUrls, []);
    setIgPreviewIndex(0);
  }, [updateInstagramPhotosState]);

  const handleExcludeAllInstagramPhotos = useCallback(() => {
    const current = draftRef.current;
    if (!current) return;
    const allUrls = current.photos.map((p) => p.url);
    updateInstagramPhotosState([], allUrls);
    setIgPreviewIndex(0);
  }, [updateInstagramPhotosState]);

  if (!restaurant) {
    return (
      <div className="rounded-xl border border-[#272623] bg-[#151513] p-6 text-center">
        <p className="font-serif text-xl text-[#F3F1EC]">No restaurants yet</p>
        <p className="mt-1 text-sm text-[#9B968C]">
          Click Add Restaurant above to create your first entry.
        </p>
      </div>
    );
  }

  const handleRatingChange = (raw: string) => {
    setRatingText(raw);
    if (raw.trim() === '') {
      updateFields({ rating: null });
      return;
    }
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(10, Math.max(0, Math.round(parsed * 10) / 10));
      updateFields({ rating: clamped });
    }
  };

  const handleCopyCaption = async () => {
    try {
      const caption =
        effectiveCaption ||
        (typeof restaurant.instagramCaption === 'string'
          ? restaurant.instagramCaption
          : buildInstagramCaption(restaurant, autoPublishSettings));
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setCopiedCaption(false);
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    const removed = restaurant.photos.find((p) => p.id === photoId);
    const nextPhotos = restaurant.photos.filter((p) => p.id !== photoId);
    const nextSelectedUrls = Array.isArray(restaurant.instagramPhotoUrls)
      ? restaurant.instagramPhotoUrls.filter((u) => u !== removed?.url)
      : undefined;
    const nextExcludedUrls = Array.isArray(restaurant.instagramExcludedPhotoUrls)
      ? restaurant.instagramExcludedPhotoUrls.filter((u) => u !== removed?.url)
      : undefined;
    updateFields(
      {
        photos: nextPhotos,
        ...(removed?.url && restaurant.coverPhotoUrl === removed.url
          ? { coverPhotoUrl: undefined }
          : {}),
        instagramPhotoUrls:
          nextSelectedUrls && nextSelectedUrls.length > 0 ? nextSelectedUrls : undefined,
        instagramExcludedPhotoUrls:
          nextExcludedUrls && nextExcludedUrls.length > 0 ? nextExcludedUrls : undefined,
      },
      true,
    );
  };

  const handleMakeCoverPhoto = (photoId: string) => {
    const picked = restaurant.photos.find((p) => p.id === photoId);
    if (!picked) return;

    let nextInstagramPhotoUrls = restaurant.instagramPhotoUrls;
    if (!excludedPhotoUrlSet.has(picked.url)) {
      const currentIncluded = selectedInstagramPhotos.map((p) => p.url);
      nextInstagramPhotoUrls = [
        picked.url,
        ...currentIncluded.filter((u) => u !== picked.url),
      ];
    }

    updateFields(
      {
        coverPhotoUrl: picked.url,
        ...(nextInstagramPhotoUrls && nextInstagramPhotoUrls.length > 0
          ? { instagramPhotoUrls: nextInstagramPhotoUrls }
          : {}),
      },
      true,
    );
    if (!excludedPhotoUrlSet.has(picked.url)) {
      setIgPreviewIndex(0);
    }
  };

  const handleUpdatePhotoMeta = (
    photoId: string,
    field: 'dishName' | 'caption',
    value: string,
  ) => {
    const nextPhotos = restaurant.photos.map((p) =>
      p.id === photoId ? { ...p, [field]: value } : p,
    );
    updateFields({ photos: nextPhotos });
  };

  const handleToggleStandoutPhoto = (photoId: string) => {
    const nextPhotos = restaurant.photos.map((p) =>
      p.id === photoId ? { ...p, standout: p.standout ? undefined : true } : p,
    );
    updateFields({ photos: nextPhotos }, true);
  };

  const handleCaptionChange = (value: string) => {
    updateFields({ instagramCaption: value });
  };

  const handleResetCaption = () => {
    updateFields({ instagramCaption: undefined }, true);
  };

  const handleMakeFirstInstagramSlide = (url: string) => {
    const currentUrls = selectedInstagramPhotos.map((p) => p.url);
    const idx = currentUrls.indexOf(url);
    if (idx <= 0) return;
    const next = [...currentUrls];
    const [picked] = next.splice(idx, 1);
    next.unshift(picked);
    updateInstagramPhotosState(next, restaurant.instagramExcludedPhotoUrls ?? []);
    setIgPreviewIndex(0);
  };

  const handleQueueToggle = (nextQueued: boolean) => {
    if (
      nextQueued &&
      (selectedInstagramPhotos.length === 0 ||
        selectedInstagramPhotos.length > MAX_INSTAGRAM_PHOTOS)
    ) {
      return;
    }
    const caption =
      typeof restaurant.instagramCaption === 'string'
        ? restaurant.instagramCaption
        : buildInstagramCaption(restaurant, autoPublishSettings);
    updateFields(
      {
        publishToInstagram: nextQueued,
        instagramCaption: caption,
        instagramPhotoUrls: selectedInstagramPhotos.map((p) => p.url),
        instagramExcludedPhotoUrls:
          (restaurant.instagramExcludedPhotoUrls?.length ?? 0) > 0
            ? restaurant.instagramExcludedPhotoUrls
            : undefined,
      },
      true,
    );
  };

  const canEnableQueue =
    selectedInstagramPhotos.length > 0 && !needsInstagramExclusions;
  const isQueued = Boolean(restaurant.publishToInstagram);

  const currentPhoto = restaurant.photos[activePhotoIndex];
  const activeIgPhoto = selectedInstagramPhotos[igPreviewIndex] ?? null;

  return (
    <div
      id="restaurant-editor"
      className="scroll-mt-24 rounded-2xl border border-[#272623] bg-[#151513] p-5 sm:p-7"
    >
      {/* Editor Header & Restaurant Picker */}
      <div className="flex flex-col gap-4 border-b border-[#272623] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9B968C]">Restaurant Editor</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#F3F1EC]">
              {restaurant.name}
              {restaurant.michelinStars > 0 && (
                <span className="ml-1.5 text-[#EB634E]">
                  {'*'.repeat(restaurant.michelinStars)}
                </span>
              )}
            </h2>
            <a
              href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  flushDraft();
                  onViewPublicPage(restaurant.id);
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9B968C] transition-colors hover:text-[#EB634E]"
            >
              View Public Page
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E897F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter entries..."
              aria-label="Filter restaurants to edit"
              className="min-h-[38px] w-full rounded-lg border border-[#32302C] bg-[#0F0F0D] pl-8 pr-3 py-1.5 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none sm:w-44"
            />
          </div>

          <select
            aria-label="Select restaurant to edit"
            value={restaurant.id}
            onChange={(e) => {
              flushDraft();
              onSelectRestaurant(e.target.value);
            }}
            className="min-h-[38px] rounded-lg border border-[#32302C] bg-[#0F0F0D] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] cursor-pointer focus:border-[#EB634E] focus:outline-none sm:min-w-[240px]"
          >
            {selectOptions.length === 0 ? (
              <option value={restaurant.id}>No matching entries</option>
            ) : (
              selectOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.visitDate}) · {r.city}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Section 1: Photos + Details & Review */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left 6 cols: Photo Reference & Metadata */}
        <div className="space-y-4 lg:col-span-6">
          <div
            className={`relative w-full overflow-hidden rounded-xl border border-[#272623] bg-[#121210] ${
              currentPhoto
                ? 'flex h-[340px] items-center justify-center sm:h-[420px]'
                : 'aspect-[4/3]'
            }`}
          >
            {currentPhoto ? (
              <>
                <img
                  src={currentPhoto.url}
                  alt={currentPhoto.dishName || restaurant.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
                {restaurant.photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActivePhotoIndex((i) =>
                          i === 0 ? restaurant.photos.length - 1 : i - 1,
                        )
                      }
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/70 text-white hover:bg-[#0C0C0B] cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActivePhotoIndex((i) =>
                          i === restaurant.photos.length - 1 ? 0 : i + 1,
                        )
                      }
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/70 text-white hover:bg-[#0C0C0B] cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </>
            ) : (
              <MonographArtwork restaurant={restaurant} />
            )}
          </div>

          {restaurant.photos.length > 0 && (
            <PhotoThumbnailStrip
              photos={restaurant.photos}
              activePhotoIndex={activePhotoIndex}
              coverPhotoUrl={restaurant.coverPhotoUrl}
              excludedPhotoUrlSet={excludedPhotoUrlSet}
              onSelectIndex={setActivePhotoIndex}
            />
          )}

          {currentPhoto && (
            <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs tabular-nums text-[#9B968C]">
                  Photo {activePhotoIndex + 1} of {restaurant.photos.length}
                </span>
                <div className="flex items-center gap-3">
                  {currentPhoto.url ===
                  (restaurant.coverPhotoUrl || restaurant.photos[0]?.url) ? (
                    <span className="text-xs font-medium text-[#52C088]">Cover photo</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleMakeCoverPhoto(currentPhoto.id)}
                      className="text-xs font-medium text-[#F3F1EC] hover:text-[#EB634E] cursor-pointer"
                    >
                      Set as cover
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(currentPhoto.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#F07C6C] hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={currentPhoto.dishName}
                  onChange={(e) =>
                    handleUpdatePhotoMeta(currentPhoto.id, 'dishName', e.target.value)
                  }
                  onBlur={flushDraft}
                  placeholder="Dish name"
                  aria-label="Dish name"
                  className="w-full rounded-md border border-[#32302C] bg-[#151513] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                />
                <input
                  type="text"
                  value={currentPhoto.caption}
                  onChange={(e) =>
                    handleUpdatePhotoMeta(currentPhoto.id, 'caption', e.target.value)
                  }
                  onBlur={flushDraft}
                  placeholder="Photo note or lighting caption"
                  aria-label="Photo caption"
                  className="w-full rounded-md border border-[#32302C] bg-[#151513] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleToggleStandoutPhoto(currentPhoto.id)}
                    className={`inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      currentPhoto.standout
                        ? 'border-[#C79246]/70 bg-[#2A1F10] text-[#F2B56B] hover:bg-[#382915]'
                        : 'border-[#35332E] bg-[#151513] text-[#F3F1EC] hover:bg-[#22211E]'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${currentPhoto.standout ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    {currentPhoto.standout ? 'Standout Dish' : 'Mark as Standout'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleInstagramPhoto(currentPhoto.url)}
                    className={`inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      excludedPhotoUrlSet.has(currentPhoto.url)
                        ? 'border-[#D14935]/70 bg-[#2A1613] text-[#F59A8E] hover:bg-[#381C18]'
                        : 'border-[#35332E] bg-[#151513] text-[#F3F1EC] hover:bg-[#22211E]'
                    }`}
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    {excludedPhotoUrlSet.has(currentPhoto.url)
                      ? 'Excluded from IG'
                      : 'Exclude from IG'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 6 cols: Restaurant Details & Review (buffered locally, synced on blur/pause) */}
        <div className="space-y-5 lg:col-span-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-name" className="block text-xs font-medium text-[#F3F1EC]">
                Restaurant Name
              </label>
              <input
                id="edit-name"
                type="text"
                value={restaurant.name}
                onChange={(e) => updateFields({ name: e.target.value })}
                onBlur={flushDraft}
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edit-date" className="block text-xs font-medium text-[#F3F1EC]">
                Visit Date
              </label>
              <input
                id="edit-date"
                type="date"
                value={restaurant.visitDate}
                onChange={(e) => updateFields({ visitDate: e.target.value })}
                onBlur={flushDraft}
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 font-mono text-sm text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-city" className="block text-xs font-medium text-[#F3F1EC]">
                City
              </label>
              <input
                id="edit-city"
                type="text"
                value={restaurant.city}
                onChange={(e) => updateFields({ city: e.target.value })}
                onBlur={flushDraft}
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-neighborhood"
                className="block text-xs font-medium text-[#F3F1EC]"
              >
                Neighborhood
              </label>
              <input
                id="edit-neighborhood"
                type="text"
                value={restaurant.neighborhood}
                onChange={(e) => updateFields({ neighborhood: e.target.value })}
                onBlur={flushDraft}
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-cuisine" className="block text-xs font-medium text-[#F3F1EC]">
                Cuisine
              </label>
              <input
                id="edit-cuisine"
                type="text"
                value={restaurant.cuisine}
                onChange={(e) => updateFields({ cuisine: e.target.value })}
                onBlur={flushDraft}
                placeholder="Japanese, American, French..."
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-cuisine-subtype"
                className="block text-xs font-medium text-[#F3F1EC]"
              >
                Cuisine Subtype
              </label>
              <input
                id="edit-cuisine-subtype"
                type="text"
                value={restaurant.cuisineSubtype || ''}
                onChange={(e) =>
                  updateFields({ cuisineSubtype: e.target.value || undefined })
                }
                onBlur={flushDraft}
                placeholder="Edomae Omakase, Kaiseki, Neo-Bistro..."
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-rating" className="block text-xs font-medium text-[#F3F1EC]">
                Rating (0–10)
              </label>
              <input
                id="edit-rating"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={ratingText}
                onChange={(e) => handleRatingChange(e.target.value)}
                onBlur={flushDraft}
                placeholder="9.4"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 font-mono text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-[#F3F1EC]">Michelin Stars</span>
              <div className="mt-1.5 flex items-center gap-2">
                {[0, 1, 2, 3].map((stars) => (
                  <button
                    key={stars}
                    type="button"
                    onClick={() => updateFields({ michelinStars: stars }, true)}
                    className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      restaurant.michelinStars === stars
                        ? 'border-[#D14935] bg-[#D14935] text-white'
                        : 'border-[#35332E] bg-[#1B1A18] text-[#F3F1EC] hover:bg-[#262522]'
                    }`}
                  >
                    {stars === 0 ? (
                      'None'
                    ) : (
                      <>
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        {stars}
                      </>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="edit-summary" className="block text-xs font-medium text-[#F3F1EC]">
              Headline Summary
            </label>
            <input
              id="edit-summary"
              type="text"
              value={restaurant.summary}
              onChange={(e) => updateFields({ summary: e.target.value })}
              onBlur={flushDraft}
              placeholder="One-line editorial takeaway..."
              className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-review" className="block text-xs font-medium text-[#F3F1EC]">
              Full Review &amp; Tasting Notes
            </label>
            <textarea
              id="edit-review"
              rows={8}
              value={restaurant.review}
              onChange={(e) => updateFields({ review: e.target.value })}
              onBlur={flushDraft}
              placeholder="Write your full review, pacing impressions, wine pairings, and atmosphere notes..."
              className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm leading-relaxed text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Expandable Instagram Preview, Queue Toggle & Carousel Order */}
      <div
        id="instagram-preview-section"
        className="mt-8 scroll-mt-24 rounded-xl border border-[#272623] bg-[#121210]"
      >
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <button
            type="button"
            aria-expanded={igExpanded}
            onClick={() => setIgExpanded((prev) => !prev)}
            className="flex flex-1 items-center gap-3 text-left cursor-pointer"
          >
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#9B968C] transition-transform duration-200 ${
                igExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Instagram className="h-4 w-4 text-[#EB634E]" aria-hidden="true" />
                <h3 className="font-serif text-lg sm:text-xl font-medium text-[#F3F1EC]">
                  Instagram Post Preview
                </h3>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    needsInstagramExclusions ? 'font-medium text-[#F07C6C]' : 'text-[#9B968C]'
                  }`}
                >
                  · {selectedInstagramPhotos.length}/{MAX_INSTAGRAM_PHOTOS} photos
                  {needsInstagramExclusions && ` (exclude ${excessInstagramPhotos})`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#9B968C]">
                {igExpanded
                  ? 'Click to collapse Instagram preview, caption editor, and slide ordering.'
                  : 'Expand to preview your @howard.eats.food post, edit the caption, or reorder/exclude slides.'}
              </p>
            </div>
          </button>

          {/* Instagram Queue Toggle Switch */}
          <label
            className={`inline-flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2 transition-colors ${
              isQueued
                ? 'border-[#D14935]/70 bg-[#2A1613]'
                : 'border-[#32302C] bg-[#0F0F0D]'
            } ${
              !isQueued && !canEnableQueue
                ? 'cursor-not-allowed opacity-55'
                : 'cursor-pointer hover:border-[#55514A]'
            }`}
          >
            <div className="text-right">
              <span className="block text-xs font-medium text-[#F3F1EC]">
                Queue for @howard.eats.food
              </span>
              <span className="block text-[11px] text-[#9B968C]">
                {isQueued
                  ? 'Will publish on next Git push'
                  : needsInstagramExclusions
                    ? `Exclude ${excessInstagramPhotos} photo${excessInstagramPhotos === 1 ? '' : 's'} first`
                    : selectedInstagramPhotos.length === 0
                      ? 'Include at least 1 photo'
                      : 'Not queued'}
              </span>
            </div>
            <input
              type="checkbox"
              role="switch"
              aria-checked={isQueued}
              checked={isQueued}
              disabled={!isQueued && !canEnableQueue}
              onChange={(e) => handleQueueToggle(e.target.checked)}
              className="sr-only peer"
            />
            <span className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-[#2A2926] transition-colors peer-checked:bg-[#D14935] peer-focus-visible:ring-2 peer-focus-visible:ring-[#EB634E]">
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#F3F1EC] transition-transform ${
                  isQueued ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </label>
        </div>

        {igExpanded && (
          <div className="space-y-6 border-t border-[#272623] p-4 sm:p-5">

        {needsInstagramExclusions && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-[#6E3B1E] bg-[#26170E] px-4 py-3 text-xs text-[#F7B98B]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong className="font-medium text-[#FCE0C8]">Exclusion required:</strong> Instagram
              carousels allow at most {MAX_INSTAGRAM_PHOTOS} photos. Exclude at least{' '}
              <strong className="font-medium text-[#FCE0C8]">
                {excessInstagramPhotos}{' '}
                {excessInstagramPhotos === 1 ? 'more photo' : 'more photos'}
              </strong>{' '}
              in the grid below before enabling the queue toggle.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Instagram Feed Preview */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-5">
              <div className="flex items-center justify-between pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F1EC] font-serif text-xs font-semibold text-[#0C0C0B]">
                    H
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F3F1EC]">@howard.eats.food</p>
                    <p className="text-[11px] text-[#9B968C]">
                      {restaurant.name}, {restaurant.city}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    needsInstagramExclusions ? 'font-medium text-[#F07C6C]' : 'text-[#9B968C]'
                  }`}
                >
                  {needsInstagramExclusions
                    ? `${selectedInstagramPhotos.length}/${MAX_INSTAGRAM_PHOTOS} · Exclude ${excessInstagramPhotos}`
                    : selectedInstagramPhotos.length > 1
                      ? `Carousel · ${selectedInstagramPhotos.length}/${MAX_INSTAGRAM_PHOTOS} slides`
                      : selectedInstagramPhotos.length === 1
                        ? 'Single photo'
                        : 'All photos excluded'}
                </span>
              </div>

              <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#1B1A18]">
                {activeIgPhoto ? (
                  <>
                    <img
                      src={activeIgPhoto.url}
                      alt={activeIgPhoto.dishName || restaurant.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    {selectedInstagramPhotos.length > 1 && (
                      <>
                        <span className="absolute right-3 top-3 rounded-md bg-[#0C0C0B]/80 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#F3F1EC] backdrop-blur-xs">
                          {igPreviewIndex + 1} / {selectedInstagramPhotos.length}
                        </span>
                        <button
                          type="button"
                          aria-label="Previous carousel slide"
                          onClick={() =>
                            setIgPreviewIndex((prev) =>
                              prev === 0 ? selectedInstagramPhotos.length - 1 : prev - 1,
                            )
                          }
                          className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/75 text-[#F3F1EC] transition-colors hover:bg-[#0C0C0B] cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next carousel slide"
                          onClick={() =>
                            setIgPreviewIndex((prev) =>
                              prev === selectedInstagramPhotos.length - 1 ? 0 : prev + 1,
                            )
                          }
                          className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/75 text-[#F3F1EC] transition-colors hover:bg-[#0C0C0B] cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                    <p className="font-serif text-lg text-[#F3F1EC]">
                      {restaurant.photos.length > 0
                        ? 'All photos are excluded'
                        : 'No photos found for this visit'}
                    </p>
                    <p className="mt-1 text-xs text-[#9B968C]">
                      {restaurant.photos.length > 0
                        ? 'Click photos in the grid below to include them in your Instagram post.'
                        : `Add photos to public/photos/${restaurant.id}/ to prepare an Instagram post.`}
                    </p>
                  </div>
                )}
              </div>

              {activeIgPhoto && selectedInstagramPhotos.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#242320] pb-3 text-xs text-[#9B968C]">
                  <span className="truncate font-mono text-[11px] tabular-nums">
                    Slide {igPreviewIndex + 1}
                    {activeIgPhoto.dishName ? ` · ${activeIgPhoto.dishName}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {igPreviewIndex > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMakeFirstInstagramSlide(activeIgPhoto.url)}
                        className="rounded border border-[#32302C] bg-[#1B1A18] px-2 py-1 text-[11px] font-medium text-[#F3F1EC] hover:border-[#F3F1EC] cursor-pointer whitespace-nowrap"
                      >
                        Make Slide 1
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={igPreviewIndex === 0}
                      onClick={() => handleMoveInstagramPhoto(activeIgPhoto.url, -1)}
                      aria-label="Move slide earlier"
                      className="flex h-6 w-6 items-center justify-center rounded border border-[#32302C] bg-[#1B1A18] text-[#F3F1EC] hover:border-[#F3F1EC] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={igPreviewIndex === selectedInstagramPhotos.length - 1}
                      onClick={() => handleMoveInstagramPhoto(activeIgPhoto.url, 1)}
                      aria-label="Move slide later"
                      className="flex h-6 w-6 items-center justify-center rounded border border-[#32302C] bg-[#1B1A18] text-[#F3F1EC] hover:border-[#F3F1EC] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleInstagramPhoto(activeIgPhoto.url)}
                      aria-label="Exclude slide from post"
                      className="flex h-6 w-6 items-center justify-center rounded border border-[#32302C] bg-[#1B1A18] text-[#9B968C] hover:border-[#D14935] hover:text-[#F59A8E] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {effectiveCaption && (
                <div className="mt-3.5 max-h-36 overflow-y-auto text-xs leading-relaxed text-[#D5D2CA]">
                  <span className="mr-1.5 font-semibold text-[#F3F1EC]">howard.eats.food</span>
                  <span className="whitespace-pre-line">{effectiveCaption}</span>
                </div>
              )}
            </div>

            {/* Photo URL readiness check */}
            <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#F3F1EC]">Photo Readiness Check</span>
                <span className="font-mono tabular-nums text-[#9B968C]">
                  {publishablePhotos.length}/{selectedInstagramPhotos.length} included public
                </span>
              </div>
              {localOnlyPhotos.length > 0 ? (
                <p className="mt-1.5 leading-relaxed text-[#9B968C]">
                  {localOnlyPhotos.length}{' '}
                  {localOnlyPhotos.length === 1 ? 'included photo is' : 'included photos are'}{' '}
                  queued in your browser and will upload to{' '}
                  <code className="font-mono text-[#F3F1EC]">public/photos/{restaurant.id}/</code>{' '}
                  on commit.
                </p>
              ) : selectedInstagramPhotos.length > 0 ? (
                <p className="mt-1.5 text-[#52C088]">
                  All {selectedInstagramPhotos.length} included{' '}
                  {selectedInstagramPhotos.length === 1 ? 'photo uses a' : 'photos use'} public
                  GitHub-compatible path.
                </p>
              ) : (
                <p className="mt-1.5 text-[#9B968C]">
                  Include 1 to {MAX_INSTAGRAM_PHOTOS} photos to publish a single post or carousel.
                </p>
              )}
            </div>
          </div>

          {/* Right: Caption Editor */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <label htmlFor="ig-caption" className="text-xs font-medium text-[#F3F1EC]">
                Instagram Caption (auto-generated from review unless customized)
              </label>
              <button
                type="button"
                onClick={handleResetCaption}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#9B968C] hover:text-[#F3F1EC] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Reset from review
              </button>
            </div>

            <textarea
              id="ig-caption"
              rows={13}
              maxLength={2200}
              value={effectiveCaption}
              onChange={(e) => handleCaptionChange(e.target.value)}
              onBlur={flushDraft}
              className="w-full rounded-xl border border-[#32302C] bg-[#0F0F0D] p-4 text-sm leading-relaxed text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
            />

            <div className="flex items-center justify-between text-xs text-[#9B968C]">
              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center gap-1.5 font-medium text-[#F3F1EC] hover:text-[#EB634E] cursor-pointer"
              >
                {copiedCaption ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#52C088]" aria-hidden="true" />
                    Caption Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Caption
                  </>
                )}
              </button>
              <span className="font-mono tabular-nums">{effectiveCaption.length} / 2,200</span>
            </div>

            <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4 text-xs leading-relaxed text-[#9B968C]">
              <p className="flex items-center gap-1.5 font-medium text-[#F3F1EC]">
                <GitBranch className="h-3.5 w-3.5 text-[#EB634E]" aria-hidden="true" />
                Auto-Publish via GitHub Actions
              </p>
              <p className="mt-1">
                Enabling the queue toggle sets{' '}
                <code className="font-mono text-[#F3F1EC]">"publishToInstagram": true</code> and
                saves your slide order (up to {MAX_INSTAGRAM_PHOTOS} slides). Commit to GitHub to
                trigger <code className="font-mono text-[#D5D2CA]">publish-instagram.yml</code>.
              </p>
            </div>
          </div>
        </div>

        {/* Full-width Photo Selector & Exclusion Grid */}
        {restaurant.photos.length > 0 && (
          <InstagramPhotoSelectorGrid
            restaurantName={restaurant.name}
            photos={restaurant.photos}
            selectedCount={selectedInstagramPhotos.length}
            selectedOrderByUrl={selectedOrderByUrl}
            excludedCount={excludedPhotoUrlSet.size}
            excessInstagramPhotos={excessInstagramPhotos}
            needsInstagramExclusions={needsInstagramExclusions}
            onTogglePhoto={handleToggleInstagramPhoto}
            onMovePhoto={handleMoveInstagramPhoto}
            onExcludeBeyondMax={handleExcludeBeyondMaxInstagramPhotos}
            onIncludeAll={handleIncludeAllInstagramPhotos}
            onExcludeAll={handleExcludeAllInstagramPhotos}
          />
        )}
          </div>
        )}
      </div>

      {/* Footer Actions: Delete & Commit to GitHub */}
      <div className="mt-6 space-y-3 border-t border-[#272623] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F07C6C] hover:underline cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Restaurant
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#F07C6C]">Remove this entry?</span>
              <button
                type="button"
                onClick={() => {
                  cancelPendingFlush();
                  dirtyRef.current = false;
                  onDelete(restaurant.id);
                  setConfirmDelete(false);
                }}
                className="rounded-md bg-[#B63524] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#CF3F2C] cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs text-[#F3F1EC] hover:bg-[#262522] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {githubConnected && (
            <button
              type="button"
              disabled={githubCommitting}
              onClick={() => {
                const latest = flushDraft() ?? restaurant;
                void onCommitToGitHub(
                  isQueued
                    ? `Publish ${latest.name} to @howard.eats.food`
                    : `Update ${latest.name}`,
                  latest,
                );
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#D14935] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-50"
            >
              <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
              {githubCommitting ? 'Committing...' : 'Commit to GitHub'}
            </button>
          )}
        </div>

        {githubError && (
          <p role="alert" className="text-xs text-[#F07C6C]">
            {githubError}
          </p>
        )}
        {lastGitHubCommit && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-[#224735] bg-[#10241A] px-3.5 py-2 text-xs text-[#6EE0A5]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Committed <code className="font-mono">{lastGitHubCommit.sha.slice(0, 7)}</code>
            </span>
            <a
              href={lastGitHubCommit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium hover:underline"
            >
              View Commit
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
