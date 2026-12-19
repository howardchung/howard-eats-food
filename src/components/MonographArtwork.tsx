import type { RestaurantEntry } from '../types/restaurant';
import { formatCuisine } from '../lib/storage';

interface MonographArtworkProps {
  restaurant: Pick<
    RestaurantEntry,
    'name' | 'city' | 'cuisine' | 'cuisineSubtype' | 'visitDate' | 'michelinStars'
  >;
  compact?: boolean;
}

export function MonographArtwork({ restaurant, compact = false }: MonographArtworkProps) {
  const initials = restaurant.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#1B1A18] text-[#F3F1EC] ${
        compact ? 'p-5' : 'p-6 sm:p-7'
      }`}
    >
      {/* Subtle architectural gallery lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
        preserveAspectRatio="xMidYMid slice"
      >
        <circle cx="315" cy="150" r="108" fill="none" stroke="#8E897F" strokeWidth="0.9" />
        <circle cx="315" cy="150" r="72" fill="none" stroke="#8E897F" strokeWidth="0.7" strokeDasharray="3 5" />
        <line x1="24" y1="24" x2="376" y2="24" stroke="#57534B" strokeWidth="0.7" />
        <line x1="24" y1="276" x2="376" y2="276" stroke="#57534B" strokeWidth="0.7" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-xs text-[#9B968C]">
        <span className="font-mono tabular-nums tracking-tight">{restaurant.visitDate}</span>
        <span>{restaurant.city}</span>
      </div>

      <div className="relative z-10 my-auto py-4">
        <div className="font-serif text-4xl sm:text-5xl font-normal tracking-tight text-[#F3F1EC]/90">
          {initials}
          {restaurant.michelinStars > 0 && (
            <span className="ml-1 text-[#EB634E]" aria-label={`${restaurant.michelinStars} Michelin star`}>
              *
            </span>
          )}
        </div>
        <p className="mt-2 max-w-[26ch] text-xs text-[#9B968C]">{formatCuisine(restaurant)}</p>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-[#2E2D29] pt-3 text-xs text-[#9B968C]">
        <span>No photos yet</span>
        <span className="font-medium text-[#F3F1EC]">Add photos</span>
      </div>
    </div>
  );
}
