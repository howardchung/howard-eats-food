import type { RestaurantEntry } from '../types/restaurant';

interface MonographArtworkProps {
  restaurant: Pick<RestaurantEntry, 'name' | 'city' | 'cuisine' | 'visitDate' | 'michelinStars'>;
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
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#F2EFE8] text-[#141413] ${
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
        <circle cx="315" cy="150" r="108" fill="none" stroke="#8C867A" strokeWidth="0.9" />
        <circle cx="315" cy="150" r="72" fill="none" stroke="#8C867A" strokeWidth="0.7" strokeDasharray="3 5" />
        <line x1="24" y1="24" x2="376" y2="24" stroke="#B6B0A4" strokeWidth="0.7" />
        <line x1="24" y1="276" x2="376" y2="276" stroke="#B6B0A4" strokeWidth="0.7" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-xs text-[#6B675E]">
        <span className="font-mono tabular-nums tracking-tight">{restaurant.visitDate}</span>
        <span>{restaurant.city}</span>
      </div>

      <div className="relative z-10 my-auto py-4">
        <div className="font-serif text-4xl sm:text-5xl font-normal tracking-tight text-[#141413]/85">
          {initials}
          {restaurant.michelinStars > 0 && (
            <span className="ml-1 text-[#C83E2B]" aria-label={`${restaurant.michelinStars} Michelin star`}>
              *
            </span>
          )}
        </div>
        <p className="mt-2 max-w-[24ch] text-xs text-[#57554F]">{restaurant.cuisine}</p>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-[#DCD8CE] pt-3 text-xs text-[#57554F]">
        <span>No photos yet</span>
        <span className="font-medium text-[#141413]">Add photos</span>
      </div>
    </div>
  );
}
