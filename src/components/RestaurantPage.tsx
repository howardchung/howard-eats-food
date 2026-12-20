import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  Maximize2,
  Star,
  X,
} from 'lucide-react';
import type { RestaurantEntry } from '../types/restaurant';
import { formatVisitDate } from '../lib/storage';
import { MonographArtwork } from './MonographArtwork';

interface RestaurantPageProps {
  restaurant: RestaurantEntry;
  previousRestaurant: RestaurantEntry | null;
  nextRestaurant: RestaurantEntry | null;
  onNavigateHome: (sectionId?: string) => void;
  onNavigateRestaurant: (restaurantId: string) => void;
}

export function RestaurantPage({
  restaurant,
  previousRestaurant,
  nextRestaurant,
  onNavigateHome,
  onNavigateRestaurant,
}: RestaurantPageProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setActivePhotoIndex(0);
    setLightboxOpen(false);
  }, [restaurant.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxOpen) {
        setLightboxOpen(false);
        return;
      }

      if (restaurant.photos.length <= 1 || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActivePhotoIndex((i) => (i === 0 ? restaurant.photos.length - 1 : i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActivePhotoIndex((i) => (i === restaurant.photos.length - 1 ? 0 : i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, restaurant.photos.length]);

  useEffect(() => {
    if (activePhotoIndex >= restaurant.photos.length && restaurant.photos.length > 0) {
      setActivePhotoIndex(restaurant.photos.length - 1);
    }
  }, [restaurant.photos.length, activePhotoIndex]);

  const handleCopyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const currentPhoto = restaurant.photos[activePhotoIndex];
  const standoutPhotos = restaurant.photos
    .map((photo, index) => ({ photo, index }))
    .filter(({ photo }) => Boolean(photo.standout));

  return (
    <article className="mx-auto max-w-[1280px] px-5 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-20">
      {/* Breadcrumb & Share Toolbar */}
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

      {/* Main Read-Only Content */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left 8 cols: Photo Showcase */}
        <div className="space-y-4 lg:col-span-8">
          <div
            className={`relative w-full overflow-hidden rounded-2xl border border-[#272623] bg-[#121210] ${
              currentPhoto
                ? 'flex h-[460px] items-center justify-center sm:h-[600px] lg:h-[720px]'
                : 'aspect-[4/3]'
            }`}
          >
            {currentPhoto ? (
              <>
                <img
                  src={currentPhoto.url}
                  alt={currentPhoto.dishName || restaurant.name}
                  referrerPolicy="no-referrer"
                  onClick={() => setLightboxOpen(true)}
                  className="h-full w-full cursor-zoom-in object-contain"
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
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-[#272623] bg-[#151513] px-4 py-3">
              <div className="min-w-0">
                {(currentPhoto.dishName || currentPhoto.standout) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {currentPhoto.dishName && (
                      <p className="text-sm font-medium text-[#F3F1EC]">{currentPhoto.dishName}</p>
                    )}
                    {currentPhoto.standout && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#2A1B12] px-1.5 py-0.5 text-[11px] font-medium text-[#F2B56B]">
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        Standout
                      </span>
                    )}
                  </div>
                )}
                {currentPhoto.caption && (
                  <p className="mt-0.5 text-xs text-[#9B968C]">{currentPhoto.caption}</p>
                )}
              </div>
              <span className="font-mono text-xs tabular-nums text-[#9B968C] shrink-0">
                Photo {activePhotoIndex + 1} of {restaurant.photos.length}
              </span>
            </div>
          )}

          {restaurant.photos.length > 1 && (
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
                  {photo.standout && (
                    <span
                      title="Standout dish"
                      className="absolute left-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-[#0C0C0B]/80 text-[#F2B56B]"
                    >
                      <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right 4 cols: Editorial Review & Tasting Notes */}
        <div className="space-y-7 lg:col-span-4">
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

          {standoutPhotos.length > 0 && (
            <div className="border-t border-[#272623] pt-6">
              <h2 className="text-xs font-medium text-[#9B968C]">Standout Dishes</h2>
              <ul className="mt-3 space-y-2 text-sm text-[#F3F1EC]">
                {standoutPhotos.map(({ photo, index }, idx) => (
                  <li key={photo.id}>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIndex(index)}
                      className={`group flex w-full items-baseline gap-3 text-left transition-colors cursor-pointer ${
                        activePhotoIndex === index
                          ? 'text-[#EB634E]'
                          : 'text-[#F3F1EC] hover:text-[#EB634E]'
                      }`}
                    >
                      <span className="font-mono text-xs tabular-nums text-[#8E897F]">
                        0{idx + 1}.
                      </span>
                      <span>{photo.dishName || `Photo ${index + 1}`}</span>
                    </button>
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
                  <li key={post.mediaId} className="flex items-center justify-between text-xs">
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
                    onNavigateRestaurant(previousRestaurant.id);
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
                    onNavigateRestaurant(nextRestaurant.id);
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
