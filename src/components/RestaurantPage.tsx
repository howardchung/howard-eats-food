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
  buildInstagramCaption,
  formatVisitDate,
  isGitHubPublishableUrl,
  resizePhotoInBrowser,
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

  const publishablePhotos = useMemo(
    () => restaurant.photos.filter((p) => isGitHubPublishableUrl(p.url)),
    [restaurant.photos],
  );

  const localOnlyPhotos = useMemo(
    () => restaurant.photos.filter((p) => !isGitHubPublishableUrl(p.url)),
    [restaurant.photos],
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
    const nextPhotos = restaurant.photos.filter((p) => p.id !== photoId);
    onUpdate({
      ...restaurant,
      photos: nextPhotos,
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

  const handleToggleQueueForInstagram = () => {
    const nextQueued = !restaurant.publishToInstagram;
    onUpdate({
      ...restaurant,
      publishToInstagram: nextQueued,
      instagramCaption: caption,
      updatedAt: new Date().toISOString(),
    });
  };

  const currentPhoto = restaurant.photos[activePhotoIndex];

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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E4DD] pb-5">
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              onNavigateHome();
            }
          }}
          className="inline-flex min-h-[36px] items-center gap-2 text-sm font-medium text-[#57554F] transition-colors hover:text-[#141413] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Journal
        </a>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopyPageLink}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#DCD8CE] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#1F6A4A]" aria-hidden="true" />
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
            className="flex items-center gap-1 rounded-lg bg-[#EFECE4] p-1"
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
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#57554F] hover:text-[#141413]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Editorial Restaurant Masthead */}
      <header className="mt-8 flex flex-col gap-4 border-b border-[#E6E4DD] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#57554F]">
            <span>{restaurant.city}</span>
            {restaurant.neighborhood && restaurant.neighborhood !== restaurant.city && (
              <>
                <span aria-hidden="true">·</span>
                <span>{restaurant.neighborhood}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{restaurant.cuisine}</span>
            {restaurant.michelinStars > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#C83E2B]">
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
                <span className="inline-flex items-center gap-1 font-medium text-[#C83E2B]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Queued for IG
                </span>
              </>
            )}
          </div>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl font-medium tracking-tight text-[#141413] [text-wrap:balance]">
            {restaurant.name}
            {restaurant.michelinStars > 0 && (
              <span className="ml-2 text-[#C83E2B]" title="Michelin Star">
                {'*'.repeat(restaurant.michelinStars)}
              </span>
            )}
          </h1>
        </div>

        {restaurant.rating !== null && (
          <div className="sm:text-right shrink-0">
            <p className="text-xs text-[#57554F]">Howard’s Score</p>
            <p className="mt-0.5 font-mono text-3xl font-medium tabular-nums text-[#141413]">
              {restaurant.rating.toFixed(1)}
              <span className="text-base text-[#8C867A]">/10</span>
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
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#E6E4DD] bg-[#F2EFE8]">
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
                      className="absolute right-3.5 top-3.5 flex h-10 w-10 items-center justify-center rounded-md bg-[#141413]/75 text-white transition-colors hover:bg-[#141413] cursor-pointer"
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
                          className="absolute left-3.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#141413]/70 text-white hover:bg-[#141413] cursor-pointer"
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
                          className="absolute right-3.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#141413]/70 text-white hover:bg-[#141413] cursor-pointer"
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
                <div className="rounded-xl border border-[#E6E4DD] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs tabular-nums text-[#57554F]">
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
                          className="text-xs font-medium text-[#141413] hover:text-[#C83E2B] cursor-pointer"
                        >
                          Set as cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(currentPhoto.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#8F281A] hover:underline cursor-pointer"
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
                      className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={currentPhoto.caption}
                      onChange={(e) =>
                        handleUpdatePhotoMeta(currentPhoto.id, 'caption', e.target.value)
                      }
                      placeholder="Photo note or lighting caption"
                      aria-label="Photo caption"
                      className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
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
                          ? 'border-[#C83E2B] opacity-100'
                          : 'border-transparent opacity-70 hover:opacity-100'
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
                    className="flex h-16 w-20 flex-col items-center justify-center rounded-lg border border-dashed border-[#C7C3B8] bg-white text-xs text-[#57554F] transition-colors hover:border-[#141413] hover:text-[#141413] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-0.5 text-[11px]">Upload</span>
                  </button>
                </div>
              )}

              {/* Add Photos via GitHub URL or Local Upload */}
              <div className="rounded-xl border border-[#E6E4DD] bg-white p-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#141413]">
                    Add Photos to {restaurant.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#57554F]">
                    Upload local files (automatically uploaded to{' '}
                    <code className="font-mono">public/photos/</code> when you commit to GitHub) or
                    paste an existing public GitHub URL.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newPhotoDish}
                    onChange={(e) => setNewPhotoDish(e.target.value)}
                    placeholder="Optional dish name"
                    className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-2 text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                    placeholder="Optional photo caption"
                    className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-2 text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                  />
                </div>

                <form onSubmit={handleAddPhotoUrl} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="https://raw.githubusercontent.com/.../dish.jpg or /photos/..."
                    aria-label="Public GitHub photo URL"
                    className="flex-1 rounded-md border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#141413] px-4 py-2 text-xs font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Add GitHub URL
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-[#DCD8CE] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploading ? 'Loading...' : 'Local File'}
                  </button>
                </form>

                {uploadError && (
                  <p role="alert" className="text-xs text-[#8F281A]">
                    {uploadError}
                  </p>
                )}
              </div>
            </div>

            {/* Right 5 cols: Editorial Review & Tasting Notes */}
            <div className="flex flex-col justify-between space-y-8 lg:col-span-5">
              <div className="space-y-7">
                {restaurant.summary && (
                  <p className="font-serif text-2xl italic leading-snug text-[#141413]">
                    “{restaurant.summary}”
                  </p>
                )}

                <div className="border-t border-[#E6E4DD] pt-6">
                  <h2 className="text-xs font-medium text-[#57554F]">Review &amp; Tasting Notes</h2>
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[#2C2B28]">
                    {restaurant.review || 'No tasting notes written yet.'}
                  </p>
                </div>

                {restaurant.standoutDishes.length > 0 && (
                  <div className="border-t border-[#E6E4DD] pt-6">
                    <h2 className="text-xs font-medium text-[#57554F]">Standout Dishes</h2>
                    <ul className="mt-3 space-y-2 text-sm text-[#141413]">
                      {restaurant.standoutDishes.map((dish, idx) => (
                        <li key={`${dish}-${idx}`} className="flex items-baseline gap-3">
                          <span className="font-mono text-xs tabular-nums text-[#8C867A]">
                            0{idx + 1}.
                          </span>
                          <span>{dish}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {restaurant.instagramPosts.length > 0 && (
                  <div className="border-t border-[#E6E4DD] pt-6">
                    <h2 className="text-xs font-medium text-[#57554F]">
                      Instagram Posts (@howard.eats.food)
                    </h2>
                    <ul className="mt-3 space-y-2">
                      {restaurant.instagramPosts.map((post) => (
                        <li
                          key={post.mediaId}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#1F6A4A]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Published {formatVisitDate(post.publishedAt.slice(0, 10))}
                          </span>
                          <a
                            href={post.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#C83E2B] hover:underline"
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

              <div className="space-y-3 border-t border-[#E6E4DD] pt-6">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleTabChange('instagram')}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-[#C83E2B] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#AE3322] cursor-pointer"
                  >
                    <Instagram className="h-4 w-4" aria-hidden="true" />
                    {restaurant.publishToInstagram
                      ? 'Queued for @howard.eats.food'
                      : 'Prepare Instagram Post'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTabChange('edit')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#DCD8CE] bg-white px-4 py-2.5 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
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
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#C83E2B] cursor-pointer disabled:opacity-50"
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
                    onClick={() => onNavigateHome('instagram')}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <GitCommitHorizontal className="h-3.5 w-3.5 text-[#C83E2B]" aria-hidden="true" />
                    Connect GitHub Repo to Commit Directly
                  </button>
                )}

                {githubError && (
                  <p role="alert" className="text-xs text-[#8F281A]">
                    {githubError}
                  </p>
                )}
                {lastGitHubCommit && (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#1F6A4A]">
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
            className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[#E6E4DD] bg-white p-6 sm:p-8"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium text-[#141413]">
                  Restaurant Name
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="edit-date" className="block text-xs font-medium text-[#141413]">
                  Visit Date
                </label>
                <input
                  id="edit-date"
                  type="date"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="edit-city" className="block text-xs font-medium text-[#141413]">
                  City
                </label>
                <input
                  id="edit-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-neighborhood"
                  className="block text-xs font-medium text-[#141413]"
                >
                  Neighborhood
                </label>
                <input
                  id="edit-neighborhood"
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="edit-cuisine" className="block text-xs font-medium text-[#141413]">
                  Cuisine
                </label>
                <input
                  id="edit-cuisine"
                  type="text"
                  required
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-rating" className="block text-xs font-medium text-[#141413]">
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
                  className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-[#141413]">Michelin Stars</span>
                <div className="mt-1.5 flex items-center gap-2">
                  {[0, 1, 2, 3].map((stars) => (
                    <button
                      key={stars}
                      type="button"
                      onClick={() => setMichelinStars(stars)}
                      className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                        michelinStars === stars
                          ? 'border-[#C83E2B] bg-[#C83E2B] text-white'
                          : 'border-[#DCD8CE] bg-white text-[#141413] hover:bg-[#F2EFE8]'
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
              <label htmlFor="edit-summary" className="block text-xs font-medium text-[#141413]">
                Headline Summary
              </label>
              <input
                id="edit-summary"
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="One-line editorial takeaway..."
                className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-review" className="block text-xs font-medium text-[#141413]">
                Full Review &amp; Tasting Notes
              </label>
              <textarea
                id="edit-review"
                rows={6}
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder="Write your full review, pacing impressions, wine pairings, and atmosphere notes..."
                className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm leading-relaxed text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-dishes" className="block text-xs font-medium text-[#141413]">
                Standout Dishes (comma-separated)
              </label>
              <input
                id="edit-dishes"
                type="text"
                value={dishesText}
                onChange={(e) => setDishesText(e.target.value)}
                placeholder="Aged Otoro, Seared Scallop, Smoked Dashi"
                className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E6E4DD] pt-5">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F281A] hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Restaurant
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8F281A]">Remove this entry?</span>
                  <button
                    type="button"
                    onClick={() => onDelete(restaurant.id)}
                    className="rounded-md bg-[#8F281A] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md border border-[#DCD8CE] bg-white px-3 py-1.5 text-xs text-[#141413] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6A4A]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Saved locally
                  </span>
                )}
                <button
                  type="submit"
                  className="min-h-[40px] rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-sm font-medium text-[#141413] transition-colors hover:bg-[#F2EFE8] cursor-pointer"
                >
                  Save Locally
                </button>
                {githubConnected ? (
                  <button
                    type="button"
                    disabled={githubCommitting}
                    onClick={() => void handleSaveAndCommitDetails()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#C83E2B] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#AE3322] cursor-pointer disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    {githubCommitting ? 'Committing...' : 'Save & Commit to GitHub'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateHome('instagram')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer"
                  >
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    Connect GitHub
                  </button>
                )}
              </div>
            </div>

            {githubError && (
              <p role="alert" className="text-xs text-[#8F281A]">
                {githubError}
              </p>
            )}
            {lastGitHubCommit && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-[#CBE3D6] bg-[#F4FAF6] px-3.5 py-2 text-xs text-[#1F6A4A]">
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
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Instagram Feed Preview */}
            <div className="space-y-5 lg:col-span-6">
              <div className="rounded-2xl border border-[#E6E4DD] bg-white p-5">
                <div className="flex items-center justify-between pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#141413] font-serif text-xs font-semibold text-white">
                      H
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#141413]">@howard.eats.food</p>
                      <p className="text-[11px] text-[#57554F]">
                        {restaurant.name}, {restaurant.city}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#57554F]">
                    {restaurant.photos.length > 1
                      ? `Carousel · ${Math.min(restaurant.photos.length, 10)} slides`
                      : restaurant.photos.length === 1
                        ? 'Single photo'
                        : 'No photo yet'}
                  </span>
                </div>

                <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#F2EFE8]">
                  {restaurant.photos[0] ? (
                    <img
                      src={restaurant.photos[0].url}
                      alt={restaurant.photos[0].dishName || restaurant.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                      <p className="font-serif text-lg text-[#141413]">
                        Add a public GitHub photo URL
                      </p>
                      <p className="mt-1 text-xs text-[#57554F]">
                        Switch to Journal &amp; Photos to paste a GitHub HTTPS image URL or repo
                        photo path.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleTabChange('journal')}
                        className="mt-4 rounded-md bg-[#141413] px-4 py-2 text-xs font-medium text-white hover:bg-[#C83E2B] cursor-pointer"
                      >
                        Go to Photos
                      </button>
                    </div>
                  )}
                </div>

                {caption && (
                  <div className="mt-3.5 max-h-32 overflow-y-auto text-xs leading-relaxed text-[#2C2B28]">
                    <span className="mr-1.5 font-semibold text-[#141413]">
                      howard.eats.food
                    </span>
                    <span className="whitespace-pre-line">{caption}</span>
                  </div>
                )}
              </div>

              {/* Photo URL readiness check */}
              <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#141413]">Photo Readiness Check</span>
                  <span className="font-mono tabular-nums text-[#57554F]">
                    {publishablePhotos.length}/{restaurant.photos.length} public
                  </span>
                </div>
                {localOnlyPhotos.length > 0 ? (
                  <p className="mt-1.5 leading-relaxed text-[#57554F]">
                    {localOnlyPhotos.length}{' '}
                    {localOnlyPhotos.length === 1 ? 'photo is' : 'photos are'} queued in your
                    browser. Click{' '}
                    <strong className="font-medium text-[#141413]">Commit to GitHub</strong> to
                    upload {localOnlyPhotos.length === 1 ? 'it' : 'them'} automatically to{' '}
                    <code className="font-mono text-[#141413]">
                      public/photos/{restaurant.id}/
                    </code>{' '}
                    and assign public URLs for Instagram.
                  </p>
                ) : restaurant.photos.length > 0 ? (
                  <p className="mt-1.5 text-[#1F6A4A]">
                    All {restaurant.photos.length} photos use public GitHub-compatible paths and are
                    ready for GitHub Actions to publish.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[#57554F]">
                    Add 1 to 10 photos to publish a single post or carousel.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Caption & GitHub Actions Queue Controls */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label htmlFor="ig-caption" className="text-xs font-medium text-[#141413]">
                    Instagram Caption (saved in restaurants.json)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      handleCaptionChange(
                        buildInstagramCaption(restaurant, autoPublishSettings),
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#57554F] hover:text-[#141413] cursor-pointer"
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
                  className="w-full rounded-xl border border-[#DCD8CE] bg-white p-4 text-sm leading-relaxed text-[#141413] focus:border-[#141413] focus:outline-none"
                />

                <div className="flex items-center justify-between text-xs text-[#57554F]">
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1.5 font-medium text-[#141413] hover:text-[#C83E2B] cursor-pointer"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1F6A4A]" aria-hidden="true" />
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

                <div className="rounded-xl border border-[#E6E4DD] bg-white p-4 text-xs leading-relaxed text-[#57554F]">
                  <p className="flex items-center gap-1.5 font-medium text-[#141413]">
                    <GitBranch className="h-3.5 w-3.5 text-[#C83E2B]" aria-hidden="true" />
                    Commit &amp; Auto-Publish via GitHub Actions
                  </p>
                  <p className="mt-1">
                    Queueing sets{' '}
                    <code className="font-mono text-[#141413]">"publishToInstagram": true</code>.
                    Click <strong className="font-medium text-[#141413]">Commit to GitHub</strong>{' '}
                    below to upload your photos and trigger{' '}
                    <code className="font-mono">publish-instagram.yml</code> automatically.
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E6E4DD] pt-4">
                <button
                  type="button"
                  onClick={handleToggleQueueForInstagram}
                  disabled={restaurant.photos.length === 0 && !restaurant.publishToInstagram}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                    restaurant.publishToInstagram
                      ? 'border border-[#C83E2B] bg-[#FDF5F3] text-[#8F281A] hover:bg-[#FAE7E3]'
                      : 'bg-[#C83E2B] text-white hover:bg-[#AE3322]'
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
                      Queue for @howard.eats.food Auto-Publish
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
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer disabled:opacity-50"
                    >
                      <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                      {githubCommitting ? 'Committing...' : 'Commit to GitHub'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateHome('instagram')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer"
                    >
                      <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                      Connect GitHub to Commit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onExportJson}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Export JSON
                  </button>
                </div>

                {githubError && (
                  <p role="alert" className="text-xs text-[#8F281A]">
                    {githubError}
                  </p>
                )}
                {lastGitHubCommit && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[#CBE3D6] bg-[#F4FAF6] px-3.5 py-2 text-xs text-[#1F6A4A]">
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
        )}
      </div>

      {/* Previous / Next Table Route Navigation */}
      {(previousRestaurant || nextRestaurant) && (
        <nav
          aria-label="Adjacent restaurant visits"
          className="mt-16 grid grid-cols-1 gap-4 border-t border-[#E6E4DD] pt-8 sm:grid-cols-2"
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
                <span className="inline-flex items-center gap-1.5 text-xs text-[#57554F]">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Newer Visit
                </span>
                <span className="mt-1 font-serif text-xl font-medium text-[#141413] transition-colors group-hover:text-[#C83E2B]">
                  {previousRestaurant.name}
                  {previousRestaurant.michelinStars > 0 && (
                    <span className="ml-1 text-[#C83E2B]">*</span>
                  )}
                </span>
                <span className="mt-0.5 font-mono text-xs tabular-nums text-[#57554F]">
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
                <span className="inline-flex items-center gap-1.5 text-xs text-[#57554F]">
                  Earlier Visit
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="mt-1 font-serif text-xl font-medium text-[#141413] transition-colors group-hover:text-[#C83E2B]">
                  {nextRestaurant.name}
                  {nextRestaurant.michelinStars > 0 && (
                    <span className="ml-1 text-[#C83E2B]">*</span>
                  )}
                </span>
                <span className="mt-0.5 font-mono text-xs tabular-nums text-[#57554F]">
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
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#090908]/95 p-4 sm:p-8"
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
          <div className="mt-4 text-center text-white">
            <p className="font-serif text-lg">{currentPhoto.dishName || restaurant.name}</p>
            {currentPhoto.caption && (
              <p className="mt-1 text-sm text-white/75">{currentPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
