import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  GitBranch,
  GitCommitHorizontal,
  Instagram,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AutoPublishSettings,
  RestaurantEntry,
  RestaurantPhoto,
} from '../types/restaurant';
import type { LastGitHubCommit } from '../lib/github';
import {
  MAX_INSTAGRAM_PHOTOS,
  buildInstagramCaption,
  isGitHubPublishableUrl,
  resizePhotoInBrowser,
  resolveSelectedInstagramPhotos,
  validateSafeImageUrl,
} from '../lib/storage';
import { MonographArtwork } from './MonographArtwork';

export type EditorSubTab = 'details' | 'photos' | 'instagram';

interface RestaurantEditorProps {
  restaurants: RestaurantEntry[];
  selectedRestaurantId: string | null;
  activeSubTab: EditorSubTab;
  autoPublishSettings: AutoPublishSettings;
  githubConnected: boolean;
  githubRepoLabel: string | null;
  githubCommitting: boolean;
  lastGitHubCommit: LastGitHubCommit | null;
  githubError: string | null;
  onSelectRestaurant: (restaurantId: string) => void;
  onChangeSubTab: (tab: EditorSubTab) => void;
  onUpdate: (updated: RestaurantEntry) => void;
  onDelete: (id: string) => void;
  onCommitToGitHub: (
    commitMessage?: string,
    overrideEntry?: RestaurantEntry,
  ) => Promise<boolean>;
  onExportJson: () => void;
  onViewPublicPage: (restaurantId: string) => void;
}

export function RestaurantEditor({
  restaurants,
  selectedRestaurantId,
  activeSubTab,
  autoPublishSettings,
  githubConnected,
  githubRepoLabel,
  githubCommitting,
  lastGitHubCommit,
  githubError,
  onSelectRestaurant,
  onChangeSubTab,
  onUpdate,
  onDelete,
  onCommitToGitHub,
  onExportJson,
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

  const restaurant = useMemo(() => {
    if (selectedRestaurantId) {
      const found = restaurants.find((r) => r.id === selectedRestaurantId);
      if (found) return found;
    }
    return sortedRestaurants[0] ?? null;
  }, [restaurants, selectedRestaurantId, sortedRestaurants]);

  // Photo management state
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newPhotoDish, setNewPhotoDish] = useState('');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  // Edit form state
  const [name, setName] = useState(restaurant?.name ?? '');
  const [visitDate, setVisitDate] = useState(restaurant?.visitDate ?? '');
  const [city, setCity] = useState(restaurant?.city ?? '');
  const [neighborhood, setNeighborhood] = useState(restaurant?.neighborhood ?? '');
  const [cuisine, setCuisine] = useState(restaurant?.cuisine ?? '');
  const [cuisineSubtype, setCuisineSubtype] = useState(restaurant?.cuisineSubtype || '');
  const [michelinStars, setMichelinStars] = useState(restaurant?.michelinStars ?? 0);
  const [ratingText, setRatingText] = useState(
    restaurant && restaurant.rating !== null ? String(restaurant.rating) : '',
  );
  const [summary, setSummary] = useState(restaurant?.summary ?? '');
  const [review, setReview] = useState(restaurant?.review ?? '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Instagram composer state
  const [caption, setCaption] = useState(() =>
    restaurant
      ? restaurant.instagramCaption?.trim() ||
        buildInstagramCaption(restaurant, autoPublishSettings)
      : '',
  );
  const [igPreviewIndex, setIgPreviewIndex] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!restaurant) return;
    setActivePhotoIndex(0);
    setName(restaurant.name);
    setVisitDate(restaurant.visitDate);
    setCity(restaurant.city);
    setNeighborhood(restaurant.neighborhood);
    setCuisine(restaurant.cuisine);
    setCuisineSubtype(restaurant.cuisineSubtype || '');
    setMichelinStars(restaurant.michelinStars);
    setRatingText(restaurant.rating !== null ? String(restaurant.rating) : '');
    setSummary(restaurant.summary);
    setReview(restaurant.review);
    setCaption(
      restaurant.instagramCaption?.trim() ||
        buildInstagramCaption(restaurant, autoPublishSettings),
    );
    setConfirmDelete(false);
    setUploadError(null);
    setIgPreviewIndex(0);
  }, [restaurant?.id]);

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

  const selectedInstagramPhotos = useMemo(
    () => (restaurant ? resolveSelectedInstagramPhotos(restaurant) : []),
    [
      restaurant?.photos,
      restaurant?.coverPhotoUrl,
      restaurant?.instagramPhotoUrls,
      restaurant?.instagramExcludedPhotoUrls,
    ],
  );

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

  const allLocalOnlyPhotos = useMemo(
    () => (restaurant ? restaurant.photos.filter((p) => !isGitHubPublishableUrl(p.url)) : []),
    [restaurant?.photos],
  );

  const selectOptions = useMemo(() => {
    if (!restaurant) return filteredRestaurants;
    if (filteredRestaurants.some((r) => r.id === restaurant.id)) {
      return filteredRestaurants;
    }
    return [restaurant, ...filteredRestaurants];
  }, [filteredRestaurants, restaurant]);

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

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setCopiedCaption(false);
    }
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    try {
      const added: RestaurantPhoto[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const url = await resizePhotoInBrowser(file);
        added.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url,
          dishName:
            newPhotoDish.trim() ||
            file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          caption: newPhotoCaption.trim(),
          uploadedAt: new Date().toISOString(),
        });
      }
      if (added.length === 0) {
        throw new Error('Please choose valid image files (JPEG, PNG, or WebP).');
      }
      const nextPhotos = [...restaurant.photos, ...added];
      const nextIncludedCount = nextPhotos.filter((p) => !excludedPhotoUrlSet.has(p.url)).length;
      onUpdate({
        ...restaurant,
        photos: nextPhotos,
        publishToInstagram:
          nextIncludedCount > MAX_INSTAGRAM_PHOTOS ? false : restaurant.publishToInstagram,
        updatedAt: new Date().toISOString(),
      });
      setActivePhotoIndex(nextPhotos.length - added.length);
      setNewPhotoDish('');
      setNewPhotoCaption('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddPhotoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const safeUrl = validateSafeImageUrl(photoUrlInput);
    if (!safeUrl) {
      setUploadError(
        'Enter a valid HTTPS URL (e.g., https://raw.githubusercontent.com/...) or repo path (/photos/...).',
      );
      return;
    }
    const newPhoto: RestaurantPhoto = {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: safeUrl,
      dishName: newPhotoDish.trim() || restaurant.name,
      caption: newPhotoCaption.trim(),
      uploadedAt: new Date().toISOString(),
    };
    const nextPhotos = [...restaurant.photos, newPhoto];
    const nextIncludedCount = nextPhotos.filter((p) => !excludedPhotoUrlSet.has(p.url)).length;
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      publishToInstagram:
        nextIncludedCount > MAX_INSTAGRAM_PHOTOS ? false : restaurant.publishToInstagram,
      updatedAt: new Date().toISOString(),
    });
    setActivePhotoIndex(nextPhotos.length - 1);
    setPhotoUrlInput('');
    setNewPhotoDish('');
    setNewPhotoCaption('');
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
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      ...(removed?.url && restaurant.coverPhotoUrl === removed.url
        ? { coverPhotoUrl: undefined }
        : {}),
      ...(nextSelectedUrls && nextSelectedUrls.length > 0
        ? { instagramPhotoUrls: nextSelectedUrls }
        : { instagramPhotoUrls: undefined }),
      ...(nextExcludedUrls && nextExcludedUrls.length > 0
        ? { instagramExcludedPhotoUrls: nextExcludedUrls }
        : { instagramExcludedPhotoUrls: undefined }),
      updatedAt: new Date().toISOString(),
    });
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

    onUpdate({
      ...restaurant,
      coverPhotoUrl: picked.url,
      ...(nextInstagramPhotoUrls && nextInstagramPhotoUrls.length > 0
        ? { instagramPhotoUrls: nextInstagramPhotoUrls }
        : {}),
      updatedAt: new Date().toISOString(),
    });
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
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleStandoutPhoto = (photoId: string) => {
    const nextPhotos = restaurant.photos.map((p) =>
      p.id === photoId ? { ...p, standout: p.standout ? undefined : true } : p,
    );
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      updatedAt: new Date().toISOString(),
    });
  };

  const buildEditedEntry = (): RestaurantEntry => {
    const parsedRating = ratingText.trim() === '' ? null : Number(ratingText);
    const clampedRating =
      parsedRating !== null && !Number.isNaN(parsedRating)
        ? Math.min(10, Math.max(0, Math.round(parsedRating * 10) / 10))
        : null;

    return {
      ...restaurant,
      name: name.trim() || restaurant.name,
      visitDate: visitDate || restaurant.visitDate,
      city: city.trim() || restaurant.city,
      neighborhood: neighborhood.trim(),
      cuisine: cuisine.trim() || restaurant.cuisine,
      cuisineSubtype: cuisineSubtype.trim() || undefined,
      michelinStars,
      rating: clampedRating,
      summary: summary.trim(),
      review: review.trim(),
      updatedAt: new Date().toISOString(),
    };
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = buildEditedEntry();
    onUpdate(updated);
    if (!restaurant.instagramCaption) {
      setCaption(buildInstagramCaption(updated, autoPublishSettings));
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSaveAndCommitDetails = async () => {
    const updated = buildEditedEntry();
    onUpdate(updated);
    if (!restaurant.instagramCaption) {
      setCaption(buildInstagramCaption(updated, autoPublishSettings));
    }
    await onCommitToGitHub(`Update review for ${updated.name}`, updated);
  };

  const handleCaptionChange = (value: string) => {
    setCaption(value);
    onUpdate({
      ...restaurant,
      instagramCaption: value,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateInstagramPhotosState = (nextIncludedUrls: string[], nextExcludedUrls: string[]) => {
    const uniqueExcluded = Array.from(new Set(nextExcludedUrls));
    const excludedSet = new Set(uniqueExcluded);
    const uniqueIncluded = Array.from(new Set(nextIncludedUrls)).filter(
      (u) => !excludedSet.has(u),
    );
    const canStayQueued =
      uniqueIncluded.length > 0 && uniqueIncluded.length <= MAX_INSTAGRAM_PHOTOS;

    onUpdate({
      ...restaurant,
      instagramPhotoUrls: uniqueIncluded.length > 0 ? uniqueIncluded : undefined,
      instagramExcludedPhotoUrls: uniqueExcluded.length > 0 ? uniqueExcluded : undefined,
      publishToInstagram: canStayQueued ? restaurant.publishToInstagram : false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleInstagramPhoto = (url: string) => {
    const currentIncluded = selectedInstagramPhotos.map((p) => p.url);
    const currentExcluded = restaurant.instagramExcludedPhotoUrls ?? [];

    if (excludedPhotoUrlSet.has(url)) {
      // Re-include photo
      const nextExcluded = currentExcluded.filter((u) => u !== url);
      const nextIncluded = [...currentIncluded, url];
      updateInstagramPhotosState(nextIncluded, nextExcluded);
      setIgPreviewIndex(nextIncluded.length - 1);
      return;
    }

    // Exclude photo from Instagram
    const nextIncluded = currentIncluded.filter((u) => u !== url);
    const nextExcluded = [...currentExcluded, url];
    updateInstagramPhotosState(nextIncluded, nextExcluded);
  };

  const handleMoveInstagramPhoto = (url: string, direction: -1 | 1) => {
    const currentUrls = selectedInstagramPhotos.map((p) => p.url);
    const idx = currentUrls.indexOf(url);
    if (idx === -1) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= currentUrls.length) return;
    const next = [...currentUrls];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    updateInstagramPhotosState(next, restaurant.instagramExcludedPhotoUrls ?? []);
    if (igPreviewIndex === idx) {
      setIgPreviewIndex(targetIdx);
    } else if (igPreviewIndex === targetIdx) {
      setIgPreviewIndex(idx);
    }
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

  const handleExcludeBeyondMaxInstagramPhotos = () => {
    const currentIncluded = selectedInstagramPhotos.map((p) => p.url);
    const kept = currentIncluded.slice(0, MAX_INSTAGRAM_PHOTOS);
    const trimmed = currentIncluded.slice(MAX_INSTAGRAM_PHOTOS);
    const nextExcluded = [...(restaurant.instagramExcludedPhotoUrls ?? []), ...trimmed];
    updateInstagramPhotosState(kept, nextExcluded);
    setIgPreviewIndex(0);
  };

  const handleIncludeAllInstagramPhotos = () => {
    const allUrls = restaurant.photos.map((p) => p.url);
    updateInstagramPhotosState(allUrls, []);
    setIgPreviewIndex(0);
  };

  const handleExcludeAllInstagramPhotos = () => {
    const allUrls = restaurant.photos.map((p) => p.url);
    updateInstagramPhotosState([], allUrls);
    setIgPreviewIndex(0);
  };

  const handleToggleQueueForInstagram = () => {
    const nextQueued = !restaurant.publishToInstagram;
    if (
      nextQueued &&
      (selectedInstagramPhotos.length === 0 ||
        selectedInstagramPhotos.length > MAX_INSTAGRAM_PHOTOS)
    ) {
      return;
    }
    onUpdate({
      ...restaurant,
      publishToInstagram: nextQueued,
      instagramCaption: caption,
      instagramPhotoUrls: selectedInstagramPhotos.map((p) => p.url),
      instagramExcludedPhotoUrls:
        (restaurant.instagramExcludedPhotoUrls?.length ?? 0) > 0
          ? restaurant.instagramExcludedPhotoUrls
          : undefined,
      updatedAt: new Date().toISOString(),
    });
  };

  const currentPhoto = restaurant.photos[activePhotoIndex];
  const activeIgPhoto = selectedInstagramPhotos[igPreviewIndex] ?? null;

  return (
    <div
      id="restaurant-editor"
      className="scroll-mt-24 rounded-2xl border border-[#272623] bg-[#151513] p-5 sm:p-7"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => void handlePhotoUpload(e.target.files)}
      />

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
            onChange={(e) => onSelectRestaurant(e.target.value)}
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

      {/* Sub-tabs */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Restaurant editor sections"
          className="flex items-center gap-1 rounded-lg border border-[#272623] bg-[#0F0F0D] p-1"
        >
          {(
            [
              { id: 'details', label: 'Details & Review' },
              { id: 'photos', label: `Photos (${restaurant.photos.length})` },
              {
                id: 'instagram',
                label: restaurant.publishToInstagram ? 'Instagram (Queued)' : 'Instagram Post',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={activeSubTab === tab.id}
              onClick={() => onChangeSubTab(tab.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeSubTab === tab.id
                  ? 'bg-[#282724] text-[#F3F1EC]'
                  : 'text-[#9B968C] hover:text-[#F3F1EC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-xs tabular-nums text-[#9B968C]">
          {restaurant.city} · {restaurant.visitDate}
          {restaurant.rating !== null ? ` · ${restaurant.rating.toFixed(1)}/10` : ''}
        </span>
      </div>

      {/* Sub-tab Content */}
      <div className="mt-6">
        {activeSubTab === 'details' && (
          <form onSubmit={handleSaveDetails} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium text-[#F3F1EC]">
                  Restaurant Name
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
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
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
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
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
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
                  required
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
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
                  value={cuisineSubtype}
                  onChange={(e) => setCuisineSubtype(e.target.value)}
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
                  onChange={(e) => setRatingText(e.target.value)}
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
                      onClick={() => setMichelinStars(stars)}
                      className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                        michelinStars === stars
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
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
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
                rows={6}
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder="Write your full review, pacing impressions, wine pairings, and atmosphere notes..."
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm leading-relaxed text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#272623] pt-5">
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

              <div className="flex flex-wrap items-center gap-3">
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52C088]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Saved locally
                  </span>
                )}
                <button
                  type="submit"
                  className="min-h-[40px] rounded-md border border-[#35332E] bg-[#1B1A18] px-4 py-2 text-sm font-medium text-[#F3F1EC] transition-colors hover:bg-[#262522] cursor-pointer"
                >
                  Save Locally
                </button>
                {githubConnected && (
                  <button
                    type="button"
                    disabled={githubCommitting}
                    onClick={() => void handleSaveAndCommitDetails()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#D14935] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    {githubCommitting ? 'Committing...' : 'Save & Commit to GitHub'}
                  </button>
                )}
              </div>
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
          </form>
        )}

        {activeSubTab === 'photos' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left 7 cols: Active Photo Preview & Thumbnails */}
            <div className="space-y-4 lg:col-span-7">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#272623] bg-[#1B1A18]">
                {currentPhoto ? (
                  <>
                    <img
                      src={currentPhoto.url}
                      alt={currentPhoto.dishName || restaurant.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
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
                          className="absolute left-3.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/70 text-white hover:bg-[#0C0C0B] cursor-pointer"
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
                          className="absolute right-3.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#0C0C0B]/70 text-white hover:bg-[#0C0C0B] cursor-pointer"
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
                <div className="flex flex-wrap items-center gap-2.5">
                  {restaurant.photos.map((photo, index) => {
                    const isExcluded = excludedPhotoUrlSet.has(photo.url);
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setActivePhotoIndex(index)}
                        className={`relative h-16 w-20 overflow-hidden rounded-lg border-2 transition-opacity cursor-pointer ${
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
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex h-16 w-20 flex-col items-center justify-center rounded-lg border border-dashed border-[#3D3B36] bg-[#0F0F0D] text-xs text-[#9B968C] transition-colors hover:border-[#F3F1EC] hover:text-[#F3F1EC] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-0.5 text-[11px]">Upload</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right 5 cols: Active Photo Metadata + Add Photos */}
            <div className="space-y-5 lg:col-span-5">
              {needsInstagramExclusions && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#6E3B1E] bg-[#26170E] p-3.5 text-xs text-[#F7B98B]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    <strong className="font-medium text-[#FCE0C8]">
                      {selectedInstagramPhotos.length} photos included for Instagram
                    </strong>{' '}
                    (max {MAX_INSTAGRAM_PHOTOS}). Exclude at least{' '}
                    <strong className="font-medium text-[#FCE0C8]">
                      {excessInstagramPhotos}{' '}
                      {excessInstagramPhotos === 1 ? 'photo' : 'photos'}
                    </strong>{' '}
                    below or in the Instagram Post tab before publishing.
                  </p>
                </div>
              )}

              {currentPhoto && (
                <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs tabular-nums text-[#9B968C]">
                      Photo {activePhotoIndex + 1} of {restaurant.photos.length} ·{' '}
                      {isGitHubPublishableUrl(currentPhoto.url)
                        ? 'Public URL / Repo path'
                        : 'Local browser preview'}
                    </span>
                    <div className="flex items-center gap-3">
                      {currentPhoto.url === (restaurant.coverPhotoUrl || restaurant.photos[0]?.url) ? (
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

              {/* Add Photos via GitHub URL or Local Upload */}
              <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#F3F1EC]">
                    Add Photos to {restaurant.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#9B968C]">
                    Upload local files (automatically uploaded to{' '}
                    <code className="font-mono text-[#D5D2CA]">public/photos/</code> when you commit
                    to GitHub) or paste an existing public GitHub URL.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newPhotoDish}
                    onChange={(e) => setNewPhotoDish(e.target.value)}
                    placeholder="Optional dish name"
                    className="rounded-md border border-[#32302C] bg-[#151513] px-3 py-2 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                    placeholder="Optional photo caption"
                    className="rounded-md border border-[#32302C] bg-[#151513] px-3 py-2 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                </div>

                <form onSubmit={handleAddPhotoUrl} className="space-y-2.5">
                  <input
                    type="text"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="https://raw.githubusercontent.com/.../dish.jpg or /photos/..."
                    aria-label="Public GitHub photo URL"
                    className="w-full rounded-md border border-[#32302C] bg-[#151513] px-3 py-2 font-mono text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F3F1EC] px-4 py-2 text-xs font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Add GitHub URL
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-md border border-[#35332E] bg-[#1B1A18] px-3.5 py-2 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploading ? 'Loading...' : 'Local File'}
                    </button>
                  </div>
                </form>

                {uploadError && (
                  <p role="alert" className="text-xs text-[#F07C6C]">
                    {uploadError}
                  </p>
                )}
              </div>

              {githubConnected && (
                <button
                  type="button"
                  disabled={githubCommitting}
                  onClick={() =>
                    void onCommitToGitHub(
                      allLocalOnlyPhotos.length > 0
                        ? `Add ${allLocalOnlyPhotos.length} photo${
                            allLocalOnlyPhotos.length === 1 ? '' : 's'
                          } for ${restaurant.name}`
                        : `Update photos for ${restaurant.name}`,
                    )
                  }
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#D14935] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-50"
                >
                  <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                  {githubCommitting
                    ? 'Committing to GitHub...'
                    : `Commit Photos to ${githubRepoLabel || 'GitHub'}`}
                </button>
              )}
            </div>
          </div>
        )}

        {activeSubTab === 'instagram' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left: Instagram Feed Preview */}
              <div className="space-y-5 lg:col-span-6">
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
                            ? 'Select photos below to build your post'
                            : 'Add a public GitHub photo URL'}
                        </p>
                        <p className="mt-1 text-xs text-[#9B968C]">
                          {restaurant.photos.length > 0
                            ? `Pick up to ${MAX_INSTAGRAM_PHOTOS} photos in the selector below.`
                            : 'Switch to the Photos tab to upload photos or paste a GitHub HTTPS image URL.'}
                        </p>
                        {restaurant.photos.length === 0 && (
                          <button
                            type="button"
                            onClick={() => onChangeSubTab('photos')}
                            className="mt-4 rounded-md bg-[#F3F1EC] px-4 py-2 text-xs font-medium text-[#0C0C0B] transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
                          >
                            Go to Photos
                          </button>
                        )}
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
                          aria-label="Remove slide from post"
                          className="flex h-6 w-6 items-center justify-center rounded border border-[#32302C] bg-[#1B1A18] text-[#9B968C] hover:border-[#D14935] hover:text-[#F59A8E] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {caption && (
                    <div className="mt-3.5 max-h-32 overflow-y-auto text-xs leading-relaxed text-[#D5D2CA]">
                      <span className="mr-1.5 font-semibold text-[#F3F1EC]">
                        howard.eats.food
                      </span>
                      <span className="whitespace-pre-line">{caption}</span>
                    </div>
                  )}
                </div>

                {/* Photo URL readiness check */}
                <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#F3F1EC]">Photo Readiness Check</span>
                    <span className="font-mono tabular-nums text-[#9B968C]">
                      {publishablePhotos.length}/{selectedInstagramPhotos.length} selected public
                    </span>
                  </div>
                  {localOnlyPhotos.length > 0 ? (
                    <p className="mt-1.5 leading-relaxed text-[#9B968C]">
                      {localOnlyPhotos.length}{' '}
                      {localOnlyPhotos.length === 1 ? 'selected photo is' : 'selected photos are'}{' '}
                      queued in your browser. Click{' '}
                      <strong className="font-medium text-[#F3F1EC]">Commit to GitHub</strong> to
                      upload {localOnlyPhotos.length === 1 ? 'it' : 'them'} automatically to{' '}
                      <code className="font-mono text-[#F3F1EC]">
                        public/photos/{restaurant.id}/
                      </code>{' '}
                      and assign public URLs for Instagram.
                    </p>
                  ) : selectedInstagramPhotos.length > 0 ? (
                    <p className="mt-1.5 text-[#52C088]">
                      All {selectedInstagramPhotos.length} selected{' '}
                      {selectedInstagramPhotos.length === 1 ? 'photo uses a' : 'photos use'} public
                      GitHub-compatible path and{' '}
                      {selectedInstagramPhotos.length === 1 ? 'is' : 'are'} ready for GitHub Actions
                      to publish.
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[#9B968C]">
                      Select 1 to {MAX_INSTAGRAM_PHOTOS} photos to publish a single post or
                      carousel.
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Caption & GitHub Actions Queue Controls */}
              <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label htmlFor="ig-caption" className="text-xs font-medium text-[#F3F1EC]">
                      Instagram Caption (saved in restaurants.json)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleCaptionChange(
                          buildInstagramCaption(restaurant, autoPublishSettings),
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#9B968C] hover:text-[#F3F1EC] cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Reset from review
                    </button>
                  </div>

                  <textarea
                    id="ig-caption"
                    rows={11}
                    maxLength={2200}
                    value={caption}
                    onChange={(e) => handleCaptionChange(e.target.value)}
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
                    <span className="font-mono tabular-nums">{caption.length} / 2,200</span>
                  </div>

                  <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-4 text-xs leading-relaxed text-[#9B968C]">
                    <p className="flex items-center gap-1.5 font-medium text-[#F3F1EC]">
                      <GitBranch className="h-3.5 w-3.5 text-[#EB634E]" aria-hidden="true" />
                      Commit &amp; Auto-Publish via GitHub Actions
                    </p>
                    <p className="mt-1">
                      Queueing sets{' '}
                      <code className="font-mono text-[#F3F1EC]">"publishToInstagram": true</code>{' '}
                      and saves your selected photo order (up to {MAX_INSTAGRAM_PHOTOS} slides).
                      Commit to GitHub to upload your photos and trigger{' '}
                      <code className="font-mono text-[#D5D2CA]">publish-instagram.yml</code>{' '}
                      automatically.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#272623] pt-4">
                  {needsInstagramExclusions && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-[#6E3B1E] bg-[#26170E] px-3.5 py-3 text-xs text-[#F7B98B]"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p>
                        <strong className="font-medium text-[#FCE0C8]">
                          Exclusion required:
                        </strong>{' '}
                        Instagram carousels allow at most {MAX_INSTAGRAM_PHOTOS} photos. Exclude at
                        least{' '}
                        <strong className="font-medium text-[#FCE0C8]">
                          {excessInstagramPhotos}{' '}
                          {excessInstagramPhotos === 1 ? 'more photo' : 'more photos'}
                        </strong>{' '}
                        in the grid below before queueing.
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleQueueForInstagram}
                    disabled={
                      (!restaurant.publishToInstagram &&
                        (selectedInstagramPhotos.length === 0 || needsInstagramExclusions))
                    }
                    className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                      restaurant.publishToInstagram
                        ? 'border border-[#D14935]/70 bg-[#2A1613] text-[#F59A8E] hover:bg-[#381C18]'
                        : 'bg-[#D14935] text-white hover:bg-[#E05A46]'
                    }`}
                  >
                    {restaurant.publishToInstagram ? (
                      <>
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        Queued for Next Push (Click to Remove)
                      </>
                    ) : needsInstagramExclusions ? (
                      <>
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                        Exclude {excessInstagramPhotos}{' '}
                        {excessInstagramPhotos === 1 ? 'Photo' : 'Photos'} to Queue for Instagram
                      </>
                    ) : (
                      <>
                        <Instagram className="h-4 w-4" aria-hidden="true" />
                        Queue {selectedInstagramPhotos.length}{' '}
                        {selectedInstagramPhotos.length === 1 ? 'Photo' : 'Photos'} for
                        @howard.eats.food
                      </>
                    )}
                  </button>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {githubConnected && (
                      <button
                        type="button"
                        disabled={githubCommitting}
                        onClick={() =>
                          void onCommitToGitHub(
                            restaurant.publishToInstagram
                              ? `Publish ${restaurant.name} to @howard.eats.food`
                              : `Update ${restaurant.name}`,
                          )
                        }
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#F3F1EC] px-4 py-2 text-sm font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer disabled:opacity-50"
                      >
                        <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                        {githubCommitting ? 'Committing...' : 'Commit to GitHub'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onExportJson}
                      className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md border border-[#35332E] bg-[#1B1A18] px-4 py-2 text-sm font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer ${
                        githubConnected ? '' : 'sm:col-span-2'
                      }`}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Export JSON
                    </button>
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
                        Committed{' '}
                        <code className="font-mono">{lastGitHubCommit.sha.slice(0, 7)}</code>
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
            </div>

            {/* Full-width Photo Selector & Exclusion Grid */}
            {restaurant.photos.length > 0 && (
              <div className="rounded-xl border border-[#272623] bg-[#0F0F0D] p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-serif text-lg font-medium text-[#F3F1EC]">
                      Include, Exclude &amp; Order Instagram Photos
                    </h3>
                    <p className="mt-0.5 text-xs text-[#9B968C]">
                      Click any photo to exclude it from Instagram (it stays on the restaurant
                      page). Use arrows on included photos to adjust slide order.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        needsInstagramExclusions
                          ? 'font-medium text-[#F07C6C]'
                          : 'text-[#9B968C]'
                      }`}
                    >
                      {selectedInstagramPhotos.length} / {MAX_INSTAGRAM_PHOTOS} included
                      {excludedPhotoUrlSet.size > 0 && ` · ${excludedPhotoUrlSet.size} excluded`}
                    </span>
                    {needsInstagramExclusions && (
                      <button
                        type="button"
                        onClick={handleExcludeBeyondMaxInstagramPhotos}
                        className="rounded-md bg-[#D14935] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer"
                      >
                        Exclude Beyond {MAX_INSTAGRAM_PHOTOS}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleIncludeAllInstagramPhotos}
                      disabled={excludedPhotoUrlSet.size === 0}
                      className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Include All
                    </button>
                    <button
                      type="button"
                      onClick={handleExcludeAllInstagramPhotos}
                      disabled={selectedInstagramPhotos.length === 0}
                      className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#9B968C] whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Exclude All
                    </button>
                  </div>
                </div>

                {needsInstagramExclusions && (
                  <p className="mt-3 text-xs text-[#F7B98B]">
                    {restaurant.photos.length} photos total — exclude at least{' '}
                    <strong className="font-medium text-[#FCE0C8]">
                      {excessInstagramPhotos} more{' '}
                      {excessInstagramPhotos === 1 ? 'photo' : 'photos'}
                    </strong>{' '}
                    so {MAX_INSTAGRAM_PHOTOS} or fewer remain for Instagram.
                  </p>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                  {restaurant.photos.map((photo, idx) => {
                    const selectedOrder = selectedOrderByUrl.get(photo.url);
                    const isIncluded = selectedOrder !== undefined;
                    const exceedsLimit =
                      isIncluded && selectedOrder >= MAX_INSTAGRAM_PHOTOS;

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
                          onClick={() => handleToggleInstagramPhoto(photo.url)}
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
                            alt={photo.dishName || `${restaurant.name} photo ${idx + 1}`}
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

                            {selectedInstagramPhotos.length > 1 && (
                              <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  disabled={selectedOrder === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveInstagramPhoto(photo.url, -1);
                                  }}
                                  aria-label={`Move slide ${selectedOrder + 1} earlier`}
                                  className="flex h-6 w-6 items-center justify-center rounded bg-[#0C0C0B]/85 text-[#F3F1EC] hover:bg-[#D14935] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={selectedOrder === selectedInstagramPhotos.length - 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMoveInstagramPhoto(photo.url, 1);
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}
