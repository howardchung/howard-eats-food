import { useState } from 'react';
import { ArrowUpRight, Camera, CheckCircle2, Clock } from 'lucide-react';
import type { RestaurantEntry } from '../types/restaurant';
import { formatCuisine, formatVisitDate, resolveCoverPhoto } from '../lib/storage';
import { MonographArtwork } from './MonographArtwork';

interface RestaurantCardProps {
  restaurant: RestaurantEntry;
  featured?: boolean;
  onSelect: (restaurant: RestaurantEntry) => void;
}

export function RestaurantCard({
  restaurant,
  featured = false,
  onSelect,
}: RestaurantCardProps) {
  const [imgError, setImgError] = useState(false);
  const coverPhoto = resolveCoverPhoto(restaurant);
  const hasValidPhoto = Boolean(coverPhoto && !imgError);
  const isPublished = restaurant.instagramPosts.length > 0;
  const isQueued = Boolean(restaurant.publishToInstagram);

  const href = `/restaurants/${encodeURIComponent(restaurant.id)}`;

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border border-[#272623] bg-[#151513] transition-colors duration-200 hover:border-[#3D3B36] ${
        featured ? 'lg:col-span-2' : ''
      }`}
    >
      <a
        href={href}
        onClick={(e) => {
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            onSelect(restaurant);
          }
        }}
        className="flex h-full w-full flex-col text-left cursor-pointer focus-visible:outline-none"
      >
        <div
          className={`relative w-full overflow-hidden bg-[#1B1A18] ${
            featured ? 'aspect-[16/10]' : 'aspect-[4/3]'
          }`}
        >
          {hasValidPhoto && coverPhoto ? (
            <img
              src={coverPhoto.url}
              alt={`${restaurant.name} — ${coverPhoto.dishName || formatCuisine(restaurant)}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.025]"
            />
          ) : (
            <MonographArtwork restaurant={restaurant} />
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
          <div>
            {/* Clean unboxed metadata row */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9B968C]">
              <span>{restaurant.city}</span>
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
                    {restaurant.michelinStars} Michelin {restaurant.michelinStars === 1 ? 'Star' : 'Stars'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <time dateTime={restaurant.visitDate} className="font-mono tabular-nums">
                {formatVisitDate(restaurant.visitDate)}
              </time>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-4">
              <h3
                className={`font-serif font-medium tracking-tight text-[#F3F1EC] transition-colors duration-150 group-hover:text-[#EB634E] ${
                  featured ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
                }`}
              >
                {restaurant.name}
                {restaurant.michelinStars > 0 && (
                  <span className="ml-1 text-[#EB634E]" title="Michelin Star">
                    *
                  </span>
                )}
              </h3>
              {restaurant.rating !== null && (
                <span className="font-mono text-sm font-medium tabular-nums text-[#F3F1EC] shrink-0">
                  {restaurant.rating.toFixed(1)}
                  <span className="text-[#8E897F]">/10</span>
                </span>
              )}
            </div>

            <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#9B968C]">
              {restaurant.summary || restaurant.review}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#242320] pt-4 text-xs text-[#9B968C]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Camera className="h-3.5 w-3.5 text-[#8E897F]" aria-hidden="true" />
                {restaurant.photos.length} {restaurant.photos.length === 1 ? 'photo' : 'photos'}
              </span>
              {isPublished ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#52C088] font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Posted to IG
                  </span>
                </>
              ) : isQueued ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#EB634E] font-medium">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Queued for IG
                  </span>
                </>
              ) : null}
            </div>

            <span className="inline-flex items-center gap-1 font-medium text-[#F3F1EC] group-hover:text-[#EB634E] transition-colors">
              Open page
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </a>
    </article>
  );
}
