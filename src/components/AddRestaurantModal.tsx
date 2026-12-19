import { useEffect, useRef, useState } from 'react';
import { Instagram, Link2, Star, Trash2, Upload, X } from 'lucide-react';
import type {
  AutoPublishSettings,
  RestaurantEntry,
  RestaurantPhoto,
} from '../types/restaurant';
import {
  buildInstagramCaption,
  resizePhotoInBrowser,
  validateSafeImageUrl,
} from '../lib/storage';

interface AddRestaurantModalProps {
  autoPublishSettings: AutoPublishSettings;
  onClose: () => void;
  onCreate: (entry: RestaurantEntry) => void;
}

export function AddRestaurantModal({
  autoPublishSettings,
  onClose,
  onCreate,
}: AddRestaurantModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState('');
  const [visitDate, setVisitDate] = useState(todayIso);
  const [city, setCity] = useState('Seattle');
  const [neighborhood, setNeighborhood] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [cuisineSubtype, setCuisineSubtype] = useState('');
  const [michelinStars, setMichelinStars] = useState(0);
  const [ratingText, setRatingText] = useState('');
  const [summary, setSummary] = useState('');
  const [review, setReview] = useState('');
  const [dishesText, setDishesText] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photos, setPhotos] = useState<RestaurantPhoto[]>([]);
  const [queueForInstagram, setQueueForInstagram] = useState(
    autoPublishSettings.autoPublishOnSave,
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: RestaurantPhoto[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const url = await resizePhotoInBrowser(file);
        uploaded.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url,
          dishName: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          caption: '',
          uploadedAt: new Date().toISOString(),
        });
      }
      setPhotos((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load photo.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddPhotoUrl = () => {
    setError(null);
    const safeUrl = validateSafeImageUrl(photoUrlInput);
    if (!safeUrl) {
      setError(
        'Enter a valid HTTPS GitHub image URL (https://...) or repo path (/photos/...).',
      );
      return;
    }
    setPhotos((prev) => [
      ...prev,
      {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: safeUrl,
        dishName: name.trim() || 'Dish photo',
        caption: '',
        uploadedAt: new Date().toISOString(),
      },
    ]);
    setPhotoUrlInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !city.trim() || !cuisine.trim()) {
      setError('Please fill in restaurant name, city, and cuisine.');
      return;
    }

    const parsedRating = ratingText.trim() === '' ? null : Number(ratingText);
    const clampedRating =
      parsedRating !== null && !Number.isNaN(parsedRating)
        ? Math.min(10, Math.max(0, Math.round(parsedRating * 10) / 10))
        : null;

    const standoutDishes = dishesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const draft: RestaurantEntry = {
      id: `${slug || 'visit'}-${visitDate}`,
      name: name.trim(),
      michelinStars,
      visitDate,
      city: city.trim(),
      neighborhood: neighborhood.trim(),
      cuisine: cuisine.trim(),
      ...(cuisineSubtype.trim() ? { cuisineSubtype: cuisineSubtype.trim() } : {}),
      rating: clampedRating,
      summary: summary.trim(),
      review: review.trim(),
      standoutDishes,
      photos,
      publishToInstagram: queueForInstagram && photos.length > 0,
      instagramPosts: [],
      updatedAt: new Date().toISOString(),
    };

    if (draft.publishToInstagram) {
      draft.instagramCaption = buildInstagramCaption(draft, autoPublishSettings);
    }

    onCreate(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060605]/80 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-restaurant-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2E2D29] bg-[#121210] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#272623] bg-[#151513] px-6 py-4">
          <div>
            <p className="text-xs text-[#9B968C]">New Entry</p>
            <h2
              id="add-restaurant-title"
              className="font-serif text-2xl font-medium tracking-tight text-[#F3F1EC]"
            >
              Add Restaurant Visit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-[#32302C] bg-[#1B1A18] text-[#F3F1EC] transition-colors hover:bg-[#262522] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-name" className="block text-xs font-medium text-[#F3F1EC]">
                Restaurant Name *
              </label>
              <input
                id="add-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Benu, Atomix, Le Bernardin"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="add-date" className="block text-xs font-medium text-[#F3F1EC]">
                Visit Date *
              </label>
              <input
                id="add-date"
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 font-mono text-sm text-[#F3F1EC] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-city" className="block text-xs font-medium text-[#F3F1EC]">
                City *
              </label>
              <input
                id="add-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Seattle"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="add-neighborhood"
                className="block text-xs font-medium text-[#F3F1EC]"
              >
                Neighborhood
              </label>
              <input
                id="add-neighborhood"
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Capitol Hill"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-cuisine" className="block text-xs font-medium text-[#F3F1EC]">
                Cuisine *
              </label>
              <input
                id="add-cuisine"
                type="text"
                required
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="Japanese, American, French..."
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="add-cuisine-subtype"
                className="block text-xs font-medium text-[#F3F1EC]"
              >
                Cuisine Subtype
              </label>
              <input
                id="add-cuisine-subtype"
                type="text"
                value={cuisineSubtype}
                onChange={(e) => setCuisineSubtype(e.target.value)}
                placeholder="Edomae Omakase, Kaiseki, Neo-Bistro..."
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-rating" className="block text-xs font-medium text-[#F3F1EC]">
                Rating (0–10)
              </label>
              <input
                id="add-rating"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={ratingText}
                onChange={(e) => setRatingText(e.target.value)}
                placeholder="9.2"
                className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 font-mono text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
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
            <label htmlFor="add-summary" className="block text-xs font-medium text-[#F3F1EC]">
              One-Line Summary
            </label>
            <input
              id="add-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Memorable wood-fired seafood and razor-sharp pacing."
              className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="add-review" className="block text-xs font-medium text-[#F3F1EC]">
              Review &amp; Tasting Notes
            </label>
            <textarea
              id="add-review"
              rows={4}
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="Share what stood out from the meal..."
              className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm leading-relaxed text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="add-dishes" className="block text-xs font-medium text-[#F3F1EC]">
              Standout Dishes (comma-separated)
            </label>
            <input
              id="add-dishes"
              type="text"
              value={dishesText}
              onChange={(e) => setDishesText(e.target.value)}
              placeholder="Dry-aged duck, Uni toast, Roasted heirloom carrots"
              className="mt-1.5 w-full rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-2 text-sm text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
            />
          </div>

          {/* Photos via GitHub URL or Local File */}
          <div className="rounded-xl border border-[#272623] bg-[#151513] p-4 space-y-3">
            <div>
              <p className="text-xs font-medium text-[#F3F1EC]">Photos</p>
              <p className="text-xs text-[#9B968C]">
                Paste public GitHub image URLs (or <code className="font-mono text-[#D5D2CA]">/photos/...</code>)
                for GitHub Actions publishing, or add local preview files.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="https://raw.githubusercontent.com/.../dish.jpg"
                className="flex-1 rounded-md border border-[#32302C] bg-[#0C0C0B] px-3 py-1.5 font-mono text-xs text-[#F3F1EC] placeholder:text-[#7D786F] focus:border-[#EB634E] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddPhotoUrl}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-[#F3F1EC] px-3 py-1.5 text-xs font-medium text-[#0C0C0B] transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Add URL
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-[#35332E] bg-[#1B1A18] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] hover:bg-[#262522] cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploading ? 'Loading...' : 'Local File'}
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative aspect-square overflow-hidden rounded-lg border border-[#272623]"
                  >
                    <img
                      src={photo.url}
                      alt={photo.dishName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                      aria-label="Remove photo"
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#0C0C0B]/85 text-white hover:bg-[#D14935] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Queue for GitHub Actions Auto-Publish */}
          <div className="rounded-xl border border-[#272623] bg-[#151513] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={queueForInstagram}
                disabled={photos.length === 0}
                onChange={(e) => setQueueForInstagram(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#D14935] cursor-pointer disabled:cursor-not-allowed"
              />
              <div className="text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F3F1EC]">
                  <Instagram className="h-3.5 w-3.5 text-[#EB634E]" aria-hidden="true" />
                  Queue for @howard.eats.food auto-publish on next Git push
                </span>
                <p className="mt-0.5 text-[#9B968C]">
                  {photos.length === 0
                    ? 'Add at least 1 photo URL above to queue for Instagram.'
                    : 'Marks publishToInstagram: true so GitHub Actions publishes automatically when you export and push restaurants.json.'}
                </p>
              </div>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#5A2922] bg-[#261311] px-4 py-3 text-sm text-[#F59A8E]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#272623] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-[#35332E] bg-[#1B1A18] px-4 py-2 text-sm font-medium text-[#F3F1EC] hover:bg-[#262522] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="min-h-[40px] rounded-md bg-[#D14935] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E05A46] cursor-pointer disabled:opacity-50"
            >
              Save Restaurant
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
