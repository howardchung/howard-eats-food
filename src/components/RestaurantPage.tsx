import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Instagram,
  Link2,
  Maximize2,
  Plus,
  RefreshCw,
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
  formatVisitDate,
  isGitHubPublishableUrl,
  resizePhotoInBrowser,
  resolveSelectedInstagramPhotos,
  validateSafeImageUrl,
} from '../lib/storage';
import { MonographArtwork } from './MonographArtwork';

export type RestaurantPageTab = 'journal' | 'edit' | 'instagram';

interface RestaurantPageProps {
  restaurant: RestaurantEntry;
  initialTab?: RestaurantPageTab;
  previousRestaurant: RestaurantEntry | null;
  nextRestaurant: RestaurantEntry | null;
  autoPublishSettings: AutoPublishSettings;
  githubConnected: boolean;
  githubRepoLabel: string | null;
  githubCommitting: boolean;
  lastGitHubCommit: LastGitHubCommit | null;
  githubError: string | null;
  onCommitToGitHub: (
    commitMessage?: string,
    overrideEntry?: RestaurantEntry,
  ) => Promise<boolean>;
  onNavigateHome: (sectionId?: string) => void;
  onNavigateTools: () => void;
  onNavigateRestaurant: (restaurantId: string, tab?: RestaurantPageTab) => void;
  onExportJson: () => void;
  onUpdate: (updated: RestaurantEntry) => void;
  onDelete: (id: string) => void;
}

export function RestaurantPage({
  restaurant,
  initialTab = 'journal',
  previousRestaurant,
  nextRestaurant,
  autoPublishSettings,
  githubConnected,
  githubRepoLabel,
  githubCommitting,
  lastGitHubCommit,
  githubError,
  onCommitToGitHub,
  onNavigateHome,
  onNavigateTools,
  onNavigateRestaurant,
  onExportJson,
  onUpdate,
  onDelete,
}: RestaurantPageProps) {
  const [activeTab, setActiveTab] = useState<RestaurantPageTab>(initialTab);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newPhotoDish, setNewPhotoDish] = useState('');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  // Edit form state
  const [name, setName] = useState(restaurant.name);
  const [visitDate, setVisitDate] = useState(restaurant.visitDate);
  const [city, setCity] = useState(restaurant.city);
  const [neighborhood, setNeighborhood] = useState(restaurant.neighborhood);
  const [cuisine, setCuisine] = useState(restaurant.cuisine);
  const [cuisineSubtype, setCuisineSubtype] = useState(restaurant.cuisineSubtype || '');
  const [michelinStars, setMichelinStars] = useState(restaurant.michelinStars);
  const [ratingText, setRatingText] = useState(
    restaurant.rating !== null ? String(restaurant.rating) : '',
  );
  const [summary, setSummary] = useState(restaurant.summary);
  const [review, setReview] = useState(restaurant.review);
  const [dishesText, setDishesText] = useState(restaurant.standoutDishes.join(', '));
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Instagram composer state
  const [caption, setCaption] = useState(
    () =>
      restaurant.instagramCaption?.trim() ||
      buildInstagramCaption(restaurant, autoPublishSettings),
  );
  const [igPreviewIndex, setIgPreviewIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
    setActivePhotoIndex(0);
    setLightboxOpen(false);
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
    setDishesText(restaurant.standoutDishes.join(', '));
    setCaption(
      restaurant.instagramCaption?.trim() ||
        buildInstagramCaption(restaurant, autoPublishSettings),
    );
    setConfirmDelete(false);
    setUploadError(null);
    setIgPreviewIndex(0);
  }, [restaurant.id, initialTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxOpen) {
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  useEffect(() => {
    if (activePhotoIndex >= restaurant.photos.length && restaurant.photos.length > 0) {
      setActivePhotoIndex(restaurant.photos.length - 1);
    }
  }, [restaurant.photos.length, activePhotoIndex]);

  const selectedInstagramPhotos = useMemo(
    () => resolveSelectedInstagramPhotos(restaurant),
    [restaurant.photos, restaurant.instagramPhotoUrls],
  );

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

  const handleCopyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setCopiedCaption(false);
    }
  };

  const handleTabChange = (nextTab: RestaurantPageTab) => {
    setActiveTab(nextTab);
    const url =
      nextTab === 'journal'
        ? `/restaurants/${encodeURIComponent(restaurant.id)}`
        : `/restaurants/${encodeURIComponent(restaurant.id)}?tab=${nextTab}`;
    window.history.replaceState({}, '', url);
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
      onUpdate({
        ...restaurant,
        photos: nextPhotos,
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
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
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
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      ...(nextSelectedUrls ? { instagramPhotoUrls: nextSelectedUrls } : {}),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleMakeCoverPhoto = (photoId: string) => {
    const idx = restaurant.photos.findIndex((p) => p.id === photoId);
    if (idx <= 0) return;
    const nextPhotos = [...restaurant.photos];
    const [picked] = nextPhotos.splice(idx, 1);
    nextPhotos.unshift(picked);
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
      updatedAt: new Date().toISOString(),
    });
    setActivePhotoIndex(0);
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

  const buildEditedEntry = (): RestaurantEntry => {
    const parsedRating = ratingText.trim() === '' ? null : Number(ratingText);
    const clampedRating =
      parsedRating !== null && !Number.isNaN(parsedRating)
        ? Math.min(10, Math.max(0, Math.round(parsedRating * 10) / 10))
        : null;

    const standoutDishes = dishesText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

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
      standoutDishes,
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

  const updateInstagramSelection = (nextUrls: string[]) => {
    const capped = nextUrls.slice(0, MAX_INSTAGRAM_PHOTOS);
    onUpdate({
      ...restaurant,
      instagramPhotoUrls: capped,
      publishToInstagram: capped.length === 0 ? false : restaurant.publishToInstagram,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleInstagramPhoto = (url: string) => {
    const currentUrls = selectedInstagramPhotos.map((p) => p.url);
    const existingIdx = currentUrls.indexOf(url);
    if (existingIdx !== -1) {
      const next = currentUrls.filter((u) => u !== url);
      updateInstagramSelection(next);
      return;
    }
    if (currentUrls.length >= MAX_INSTAGRAM_PHOTOS) return;
    const next = [...currentUrls, url];
    updateInstagramSelection(next);
    setIgPreviewIndex(next.length - 1);
  };

  const handleMoveInstagramPhoto = (url: string, direction: -1 | 1) => {
    const currentUrls = selectedInstagramPhotos.map((p) => p.url);
    const idx = currentUrls.indexOf(url);
    if (idx === -1) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= currentUrls.length) return;
    const next = [...currentUrls];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    updateInstagramSelection(next);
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
    updateInstagramSelection(next);
    setIgPreviewIndex(0);
  };

  const handleSelectFirstMaxInstagramPhotos = () => {
    const next = restaurant.photos.slice(0, MAX_INSTAGRAM_PHOTOS).map((p) => p.url);
    updateInstagramSelection(next);
    setIgPreviewIndex(0);
  };

  const handleClearInstagramPhotos = () => {
    updateInstagramSelection([]);
    setIgPreviewIndex(0);
  };

  const handleToggleQueueForInstagram = () => {
    const nextQueued = !restaurant.publishToInstagram;
    if (nextQueued && selectedInstagramPhotos.length === 0) return;
    onUpdate({
      ...restaurant,
      publishToInstagram: nextQueued,
      instagramCaption: caption,
      instagramPhotoUrls: selectedInstagramPhotos.map((p) => p.url),
      updatedAt: new Date().toISOString(),
    });
  };

  const currentPhoto = restaurant.photos[activePhotoIndex];
  const activeIgPhoto = selectedInstagramPhotos[igPreviewIndex] ?? null;

  return (
    <article className="mx-auto max-w-[1280px] px-5 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-20">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => void handlePhotoUpload(e.target.files)}
      />

      {/* Breadcrumb & Tab Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272623] pb-5">
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              onNavigateHome();
            }
          }}
          className="inline-flex min-h-[36px] items-center gap-2 text-sm font-medium text-[#9B968C] transition-colors hover:text-[#F3F1EC] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Journal
        </a>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopyPageLink}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#35332E] bg-[#151513] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#22211E] cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#52C088]" aria-hidden="true" />
                Link Copied
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Link
              </>
            )}
          </button>

          <div
            role="tablist"
            className="flex items-center gap-1 rounded-lg border border-[#272623] bg-[#151513] p-1"
          >
            {(
              [
                { id: 'journal', label: 'Journal & Photos' },
                { id: 'edit', label: 'Edit Review' },
                { id: 'instagram', label: 'Publish to IG' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#282724] text-[#F3F1EC]'
                    : 'text-[#9B968C] hover:text-[#F3F1EC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Editorial Restaurant Masthead */}
      <header className="mt-8 flex flex-col gap-4 border-b border-[#272623] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9B968C]">
            <span>{restaurant.city}</span>
            {restaurant.neighborhood && restaurant.neighborhood !== restaurant.city && (
              <>
                <span aria-hidden="true">·</span>
                <span>{restaurant.neighborhood}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{restaurant.cuisine}</span>
            {restaurant.cuisineSubtype && (
              <>
                <span aria-hidden="true">·</span>
                <span>{restaurant.cuisineSubtype}</span>
              </>
            )}
            {restaurant.michelinStars > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#EB634E]">
                  {restaurant.michelinStars} Michelin{' '}
                  {restaurant.michelinStars === 1 ? 'Star' : 'Stars'}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={restaurant.visitDate} className="font-mono tabular-nums">
              {formatVisitDate(restaurant.visitDate)}
            </time>
            {restaurant.publishToInstagram && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#EB634E]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Queued for IG
                </span>
              </>
            )}
          </div>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl font-medium tracking-tight text-[#F3F1EC] [text-wrap:balance]">
            {restaurant.name}
            {restaurant.michelinStars > 0 && (
              <span className="ml-2 text-[#EB634E]" title="Michelin Star">
                {'*'.repeat(restaurant.michelinStars)}
              </span>
            )}
          </h1>
        </div>

        {restaurant.rating !== null && (
          <div className="sm:text-right shrink-0">
            <p className="text-xs text-[#9B968C]">Howard’s Score</p>
            <p className="mt-0.5 font-mono text-3xl font-medium tabular-nums text-[#F3F1EC]">
              {restaurant.rating.toFixed(1)}
              <span className="text-base text-[#8E897F]">/10</span>
            </p>
          </div>
        )}
      </header>

      {/* Main Tab Content */}
      <div className="mt-8">
        {activeTab === 'journal' && (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left 7 cols: Photo Showcase & Upload */}
            <div className="space-y-4 lg:col-span-7">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#272623] bg-[#1B1A18]">
                {currentPhoto ? (
                  <>
                    <img
                      src={currentPhoto.url}
                      alt={currentPhoto.dishName || restaurant.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="View full screen"
                      className="absolute right-3.5 top-3.5 flex h-10 w-10 items-center justify-center rounded-md bg-[#0C0C0B]/75 text-white transition-colors hover:bg-[#0C0C0B] cursor-pointer"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>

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

              {currentPhoto && (
                <div className="rounded-xl border border-[#272623] bg-[#151513] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs tabular-nums text-[#9B968C]">
                      Photo {activePhotoIndex + 1} of {restaurant.photos.length} ·{' '}
                      {isGitHubPublishableUrl(currentPhoto.url)
                        ? 'Public URL / Repo path'
                        : 'Local browser preview'}
                    </span>
                    <div className="flex items-center gap-3">
                      {activePhotoIndex > 0 && (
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
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={currentPhoto.dishName}
                      onChange={(e) =>
                        handleUpdatePhotoMeta(currentPhoto.id, 'dishName', e.target.value)
                      }
                      placeholder="Dish name"
                      aria-label="Dish name"
                      className="rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-1.5 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={currentPhoto.caption}
                      onChange={(e) =>
                        handleUpdatePhotoMeta(currentPhoto.id, 'caption', e.target.value)
                      }
                      placeholder="Photo note or lighting caption"
                      aria-label="Photo caption"
                      className="rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-1.5 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {restaurant.photos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {restaurant.photos.map((photo, index) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setActivePhotoIndex(index)}
                      className={`relative h-16 w-20 overflow-hidden rounded-lg border-2 transition-opacity cursor-pointer ${
                        index === activePhotoIndex
                          ? 'border-[#EB634E] opacity-100'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo.url}
                        alt={photo.dishName || `Photo ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex h-16 w-20 flex-col items-center justify-center rounded-lg border border-dashed border-[#3D3B36] bg-[#151513] text-xs text-[#9B968C] transition-colors hover:border-[#F3F1EC] hover:text-[#F3F1EC] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-0.5 text-[11px]">Upload</span>
                  </button>
                </div>
              )}

              {/* Add Photos via GitHub URL or Local Upload */}
              <div className="rounded-xl border border-[#272623] bg-[#151513] p-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#F3F1EC]">
                    Add Photos to {restaurant.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#9B968C]">
                    Upload local files (automatically uploaded to{' '}
                    <code className="font-mono text-[#D5D2CA]">public/photos/</code> when you commit to GitHub) or
                    paste an existing public GitHub URL.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newPhotoDish}
                    onChange={(e) => setNewPhotoDish(e.target.value)}
                    placeholder="Optional dish name"
                    className="rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                    placeholder="Optional photo caption"
                    className="rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                </div>

                <form onSubmit={handleAddPhotoUrl} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="https://raw.githubusercontent.com/.../dish.jpg or /photos/..."
                    aria-label="Public GitHub photo URL"
                    className="flex-1 rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 font-mono text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#F3F1EC] px-4 py-2 text-xs font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Add GitHub URL
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-[#35332E] bg-[#1B1A18] px-3.5 py-2 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploading ? 'Loading...' : 'Local File'}
                  </button>
                </form>

                {uploadError && (
                  <p role="alert" className="text-xs text-[#F07C6C]">
                    {uploadError}
                  </p>
                )}
              </div>
            </div>

            {/* Right 5 cols: Editorial Review & Tasting Notes */}
            <div className="flex flex-col justify-between space-y-8 lg:col-span-5">
              <div className="space-y-7">
                {restaurant.summary && (
                  <p className="font-serif text-2xl italic leading-snug text-[#F3F1EC]">
                    “{restaurant.summary}”
                  </p>
                )}

                <div className="border-t border-[#272623] pt-6">
                  <h2 className="text-xs font-medium text-[#9B968C]">Review &amp; Tasting Notes</h2>
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[#D5D2CA]">
                    {restaurant.review || 'No tasting notes written yet.'}
                  </p>
                </div>

                {restaurant.standoutDishes.length > 0 && (
                  <div className="border-t border-[#272623] pt-6">
                    <h2 className="text-xs font-medium text-[#9B968C]">Standout Dishes</h2>
                    <ul className="mt-3 space-y-2 text-sm text-[#F3F1EC]">
                      {restaurant.standoutDishes.map((dish, idx) => (
                        <li key={`${dish}-${idx}`} className="flex items-baseline gap-3">
                          <span className="font-mono text-xs tabular-nums text-[#8E897F]">
                            0{idx + 1}.
                          </span>
                          <span>{dish}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {restaurant.instagramPosts.length > 0 && (
                  <div className="border-t border-[#272623] pt-6">
                    <h2 className="text-xs font-medium text-[#9B968C]">
                      Instagram Posts (@howard.eats.food)
                    </h2>
                    <ul className="mt-3 space-y-2">
                      {restaurant.instagramPosts.map((post) => (
                        <li
                          key={post.mediaId}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#52C088]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Published {formatVisitDate(post.publishedAt.slice(0, 10))}
                          </span>
                          <a
                            href={post.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#EB634E] hover:underline"
                          >
                            Open on IG
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-[#272623] pt-6">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleTabChange('instagram')}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-[#D14935] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer"
                  >
                    <Instagram className="h-4 w-4" aria-hidden="true" />
                    {restaurant.publishToInstagram
                      ? 'Queued for @howard.eats.food'
                      : 'Prepare Instagram Post'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTabChange('edit')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#35332E] bg-[#151513] px-4 py-2.5 text-sm font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#22211E] cursor-pointer"
                  >
                    Edit Review
                  </button>
                </div>

                {githubConnected ? (
                  <button
                    type="button"
                    disabled={githubCommitting}
                    onClick={() =>
                      void onCommitToGitHub(
                        localOnlyPhotos.length > 0
                          ? `Add ${localOnlyPhotos.length} photo${
                              localOnlyPhotos.length === 1 ? '' : 's'
                            } and update ${restaurant.name}`
                          : `Update ${restaurant.name}`,
                      )
                    }
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#F3F1EC] px-4 py-2 text-sm font-medium text-[#0C0C0B] transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    {githubCommitting
                      ? 'Committing to GitHub...'
                      : localOnlyPhotos.length > 0
                        ? `Commit ${localOnlyPhotos.length} New ${
                            localOnlyPhotos.length === 1 ? 'Photo' : 'Photos'
                          } & Review to GitHub`
                        : `Commit to ${githubRepoLabel || 'GitHub'}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTools()}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md border border-[#35332E] bg-[#151513] px-4 py-2 text-xs font-medium text-[#F3F1EC] transition-colors hover:bg-[#22211E] cursor-pointer"
                  >
                    <GitCommitHorizontal className="h-3.5 w-3.5 text-[#EB634E]" aria-hidden="true" />
                    Connect GitHub Repo to Commit Directly
                  </button>
                )}

                {githubError && (
                  <p role="alert" className="text-xs text-[#F07C6C]">
                    {githubError}
                  </p>
                )}
                {lastGitHubCommit && (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6EE0A5]">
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
                      View on GitHub
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'edit' && (
          <form
            onSubmit={handleSaveDetails}
            className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[#272623] bg-[#151513] p-6 sm:p-8"
          >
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

            <div>
              <label htmlFor="edit-dishes" className="block text-xs font-medium text-[#F3F1EC]">
                Standout Dishes (comma-separated)
              </label>
              <input
                id="edit-dishes"
                type="text"
                value={dishesText}
                onChange={(e) => setDishesText(e.target.value)}
                placeholder="Aged Otoro, Seared Scallop, Smoked Dashi"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0F0F0D] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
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
                    onClick={() => onDelete(restaurant.id)}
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
                {githubConnected ? (
                  <button
                    type="button"
                    disabled={githubCommitting}
                    onClick={() => void handleSaveAndCommitDetails()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#D14935] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    {githubCommitting ? 'Committing...' : 'Save & Commit to GitHub'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTools()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#F3F1EC] px-4 py-2 text-sm font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    Connect GitHub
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

        {activeTab === 'instagram' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left: Instagram Feed Preview */}
              <div className="space-y-5 lg:col-span-6">
                <div className="rounded-2xl border border-[#272623] bg-[#151513] p-5">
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
                    <span className="font-mono text-xs tabular-nums text-[#9B968C]">
                      {selectedInstagramPhotos.length > 1
                        ? `Carousel · ${selectedInstagramPhotos.length}/${MAX_INSTAGRAM_PHOTOS} slides`
                        : selectedInstagramPhotos.length === 1
                          ? 'Single photo'
                          : 'No photo selected'}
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
                            : 'Switch to Journal & Photos to paste a GitHub HTTPS image URL or repo photo path.'}
                        </p>
                        {restaurant.photos.length === 0 && (
                          <button
                            type="button"
                            onClick={() => handleTabChange('journal')}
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
                <div className="rounded-xl border border-[#272623] bg-[#151513] p-4 text-xs">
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
                    className="w-full rounded-xl border border-[#32302C] bg-[#151513] p-4 text-sm leading-relaxed text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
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

                  <div className="rounded-xl border border-[#272623] bg-[#151513] p-4 text-xs leading-relaxed text-[#9B968C]">
                    <p className="flex items-center gap-1.5 font-medium text-[#F3F1EC]">
                      <GitBranch className="h-3.5 w-3.5 text-[#EB634E]" aria-hidden="true" />
                      Commit &amp; Auto-Publish via GitHub Actions
                    </p>
                    <p className="mt-1">
                      Queueing sets{' '}
                      <code className="font-mono text-[#F3F1EC]">"publishToInstagram": true</code>{' '}
                      and saves your selected photo order (up to {MAX_INSTAGRAM_PHOTOS} slides).
                      Click <strong className="font-medium text-[#F3F1EC]">Commit to GitHub</strong>{' '}
                      below to upload your photos and trigger{' '}
                      <code className="font-mono text-[#D5D2CA]">publish-instagram.yml</code>{' '}
                      automatically.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#272623] pt-4">
                  <button
                    type="button"
                    onClick={handleToggleQueueForInstagram}
                    disabled={
                      selectedInstagramPhotos.length === 0 && !restaurant.publishToInstagram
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
                  {githubConnected ? (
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
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateTools()}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#F3F1EC] px-4 py-2 text-sm font-medium text-[#0C0C0B] whitespace-nowrap transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
                    >
                      <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                      Connect GitHub to Commit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onExportJson}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md border border-[#35332E] bg-[#151513] px-4 py-2 text-sm font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#22211E] cursor-pointer"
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
            </div>

            {/* Full-width Photo Selector & Reorder Grid */}
            {restaurant.photos.length > 0 && (
              <div className="rounded-2xl border border-[#272623] bg-[#151513] p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-[#F3F1EC]">
                      Select &amp; Order Carousel Photos
                    </h2>
                    <p className="mt-0.5 text-xs text-[#9B968C]">
                      Click photos to include or remove them (up to {MAX_INSTAGRAM_PHOTOS} slides).
                      Use the arrows on selected photos to adjust slide order.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        selectedInstagramPhotos.length >= MAX_INSTAGRAM_PHOTOS
                          ? 'font-medium text-[#EB634E]'
                          : 'text-[#9B968C]'
                      }`}
                    >
                      {selectedInstagramPhotos.length} / {MAX_INSTAGRAM_PHOTOS} selected
                      {restaurant.photos.length > MAX_INSTAGRAM_PHOTOS &&
                        ` · ${restaurant.photos.length} total`}
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectFirstMaxInstagramPhotos}
                      className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] whitespace-nowrap transition-colors hover:bg-[#262522] cursor-pointer"
                    >
                      {restaurant.photos.length <= MAX_INSTAGRAM_PHOTOS
                        ? 'Select All'
                        : `First ${MAX_INSTAGRAM_PHOTOS}`}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearInstagramPhotos}
                      disabled={selectedInstagramPhotos.length === 0}
                      className="rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#9B968C] whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {selectedInstagramPhotos.length >= MAX_INSTAGRAM_PHOTOS &&
                  restaurant.photos.length > MAX_INSTAGRAM_PHOTOS && (
                    <p className="mt-3 text-xs text-[#EB634E]">
                      {MAX_INSTAGRAM_PHOTOS}-photo Instagram carousel limit reached—deselect a
                      photo to include a different one.
                    </p>
                  )}

                <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                  {restaurant.photos.map((photo, idx) => {
                    const selectedOrder = selectedOrderByUrl.get(photo.url);
                    const isSelected = selectedOrder !== undefined;
                    const atLimit =
                      !isSelected && selectedInstagramPhotos.length >= MAX_INSTAGRAM_PHOTOS;

                    return (
                      <div
                        key={photo.id}
                        className={`group relative aspect-square overflow-hidden rounded-lg border transition-all ${
                          isSelected
                            ? 'border-[#D14935] ring-2 ring-[#D14935]/70'
                            : atLimit
                              ? 'border-[#272623] opacity-40'
                              : 'border-[#2E2D29] hover:border-[#6E6A62]'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={atLimit}
                          onClick={() => handleToggleInstagramPhoto(photo.url)}
                          aria-pressed={isSelected}
                          aria-label={
                            isSelected
                              ? `Remove slide ${selectedOrder + 1} (${photo.dishName || `Photo ${idx + 1}`})`
                              : `Select ${photo.dishName || `Photo ${idx + 1}`} for Instagram`
                          }
                          className="h-full w-full cursor-pointer disabled:cursor-not-allowed"
                        >
                          <img
                            src={photo.url}
                            alt={photo.dishName || `${restaurant.name} photo ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>

                        {isSelected ? (
                          <>
                            <span className="pointer-events-none absolute left-1.5 top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded bg-[#D14935] px-1 font-mono text-[11px] font-semibold tabular-nums text-white shadow">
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
                          <span className="pointer-events-none absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border border-[#F3F1EC]/50 bg-[#0C0C0B]/55" />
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

      {/* Previous / Next Table Route Navigation */}
      {(previousRestaurant || nextRestaurant) && (
        <nav
          aria-label="Adjacent restaurant visits"
          className="mt-16 grid grid-cols-1 gap-4 border-t border-[#272623] pt-8 sm:grid-cols-2"
        >
          <div>
            {previousRestaurant && (
              <a
                href={`/restaurants/${encodeURIComponent(previousRestaurant.id)}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    onNavigateRestaurant(previousRestaurant.id, 'journal');
                  }
                }}
                className="group inline-flex flex-col text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-[#9B968C]">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Newer Visit
                </span>
                <span className="mt-1 font-serif text-xl font-medium text-[#F3F1EC] transition-colors group-hover:text-[#EB634E]">
                  {previousRestaurant.name}
                  {previousRestaurant.michelinStars > 0 && (
                    <span className="ml-1 text-[#EB634E]">*</span>
                  )}
                </span>
                <span className="mt-0.5 font-mono text-xs tabular-nums text-[#9B968C]">
                  {previousRestaurant.city} · {previousRestaurant.visitDate}
                </span>
              </a>
            )}
          </div>

          <div className="sm:text-right">
            {nextRestaurant && (
              <a
                href={`/restaurants/${encodeURIComponent(nextRestaurant.id)}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    onNavigateRestaurant(nextRestaurant.id, 'journal');
                  }
                }}
                className="group inline-flex flex-col sm:items-end"
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-[#9B968C]">
                  Earlier Visit
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="mt-1 font-serif text-xl font-medium text-[#F3F1EC] transition-colors group-hover:text-[#EB634E]">
                  {nextRestaurant.name}
                  {nextRestaurant.michelinStars > 0 && (
                    <span className="ml-1 text-[#EB634E]">*</span>
                  )}
                </span>
                <span className="mt-0.5 font-mono text-xs tabular-nums text-[#9B968C]">
                  {nextRestaurant.city} · {nextRestaurant.visitDate}
                </span>
              </a>
            )}
          </div>
        </nav>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxOpen && currentPhoto && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#060605]/95 p-4 sm:p-8"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen view"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={currentPhoto.url}
            alt={currentPhoto.dishName || restaurant.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-[92vw] rounded-lg object-contain"
          />
          <div className="mt-4 text-center text-[#F3F1EC]">
            <p className="font-serif text-lg">{currentPhoto.dishName || restaurant.name}</p>
            {currentPhoto.caption && (
              <p className="mt-1 text-sm text-[#D5D2CA]">{currentPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
