import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from 'lucide-react';
import type { RestaurantEntry } from '../types/restaurant';

interface ArchiveTableProps {
  restaurants: RestaurantEntry[];
  onSelect: (restaurant: RestaurantEntry) => void;
}

type ArchiveSortKey = 'visitDate' | 'name' | 'city' | 'cuisine' | 'rating';
type SortDirection = 'asc' | 'desc';

export function ArchiveTable({ restaurants, onSelect }: ArchiveTableProps) {
  const [sortKey, setSortKey] = useState<ArchiveSortKey>('visitDate');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (key: ArchiveSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'visitDate' || key === 'rating' ? 'desc' : 'asc');
    }
  };

  const sortedRestaurants = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...restaurants].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'city':
          return (a.city.localeCompare(b.city) || a.name.localeCompare(b.name)) * dir;
        case 'cuisine':
          return (
            (a.cuisine.localeCompare(b.cuisine) ||
              (a.cuisineSubtype || '').localeCompare(b.cuisineSubtype || '') ||
              a.name.localeCompare(b.name)) * dir
          );
        case 'rating':
          return (((a.rating ?? -1) - (b.rating ?? -1)) || a.visitDate.localeCompare(b.visitDate)) * dir;
        case 'visitDate':
        default:
          return a.visitDate.localeCompare(b.visitDate) * dir;
      }
    });
  }, [restaurants, sortKey, sortDir]);

  const getLiveInstagramPost = (restaurant: RestaurantEntry) =>
    restaurant.instagramPosts.find(
      (post) => typeof post.permalink === 'string' && post.permalink.trim().startsWith('https://'),
    );

  const hasAnyLiveInstagramPost = useMemo(
    () => sortedRestaurants.some((restaurant) => Boolean(getLiveInstagramPost(restaurant))),
    [sortedRestaurants],
  );

  const renderSortIcon = (key: ArchiveSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 text-[#6E6A62]" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#EB634E]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#EB634E]" aria-hidden="true" />
    );
  };

  return (
    <section id="archive" className="scroll-mt-20 border-t border-[#272623] py-16 sm:py-20">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#9B968C]">Chronological Index</p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#F3F1EC]">
              Complete Dining Log
            </h2>
          </div>
          <p className="font-mono text-xs tabular-nums text-[#9B968C]">
            {sortedRestaurants.length} recorded tables · 2023–2026
          </p>
        </div>

        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#32302C] text-xs font-medium text-[#9B968C]">
                <th className="py-3 pr-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('visitDate')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer ${
                      sortKey === 'visitDate' ? 'text-[#F3F1EC]' : ''
                    }`}
                  >
                    Date
                    {renderSortIcon('visitDate')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer ${
                      sortKey === 'name' ? 'text-[#F3F1EC]' : ''
                    }`}
                  >
                    Restaurant
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('city')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer ${
                      sortKey === 'city' ? 'text-[#F3F1EC]' : ''
                    }`}
                  >
                    City
                    {renderSortIcon('city')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('cuisine')}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer ${
                      sortKey === 'cuisine' ? 'text-[#F3F1EC]' : ''
                    }`}
                  >
                    Cuisine
                    {renderSortIcon('cuisine')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium text-right">Photos</th>
                <th className={`py-3 font-medium text-right ${hasAnyLiveInstagramPost ? 'px-4' : 'pl-4'}`}>
                  <button
                    type="button"
                    onClick={() => handleSort('rating')}
                    className={`inline-flex items-center justify-end gap-1.5 whitespace-nowrap transition-colors hover:text-[#F3F1EC] cursor-pointer ${
                      sortKey === 'rating' ? 'text-[#F3F1EC]' : ''
                    }`}
                  >
                    Rating
                    {renderSortIcon('rating')}
                  </button>
                </th>
                {hasAnyLiveInstagramPost && (
                  <th className="py-3 pl-4 font-medium text-right">Instagram</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#22211E] text-sm">
              {sortedRestaurants.map((restaurant) => {
                const livePost = getLiveInstagramPost(restaurant);
                return (
                  <tr
                    key={restaurant.id}
                    onClick={() => onSelect(restaurant)}
                    className="group cursor-pointer transition-colors hover:bg-[#151513]"
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-[#9B968C] whitespace-nowrap">
                      {restaurant.visitDate}
                    </td>
                    <td className="py-3.5 px-4 font-serif text-base font-medium text-[#F3F1EC] group-hover:text-[#EB634E] transition-colors">
                      <a
                        href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelect(restaurant);
                          }
                        }}
                        className="hover:underline underline-offset-4"
                      >
                        {restaurant.name}
                        {restaurant.michelinStars > 0 && (
                          <span className="ml-1 text-[#EB634E]" title="Michelin Star">
                            {'*'.repeat(restaurant.michelinStars)}
                          </span>
                        )}
                      </a>
                    </td>
                    <td className="py-3.5 px-4 text-[#9B968C] whitespace-nowrap">
                      {restaurant.city}
                    </td>
                    <td className="py-3.5 px-4 text-[#D5D2CA]">
                      <span>{restaurant.cuisine}</span>
                      {restaurant.cuisineSubtype && (
                        <span className="text-[#8E897F]"> · {restaurant.cuisineSubtype}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#9B968C]">
                      {restaurant.photos.length}
                    </td>
                    <td
                      className={`py-3.5 text-right font-mono text-xs font-medium tabular-nums text-[#F3F1EC] ${
                        hasAnyLiveInstagramPost ? 'px-4' : 'pl-4'
                      }`}
                    >
                      {restaurant.rating !== null ? `${restaurant.rating.toFixed(1)}/10` : '—'}
                    </td>
                    {hasAnyLiveInstagramPost && (
                      <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                        {livePost ? (
                          <a
                            href={livePost.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center justify-end gap-1 text-xs font-medium text-[#EB634E] hover:underline underline-offset-4"
                          >
                            View Post
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#6E6A62]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
