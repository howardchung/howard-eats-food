import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { RestaurantEntry } from '../types/restaurant';
import { RestaurantCard } from './RestaurantCard';
import { ArchiveTable } from './ArchiveTable';

type SortMode = 'newest' | 'rating' | 'cuisine' | 'name';

interface JournalHomeProps {
  restaurants: RestaurantEntry[];
  onSelectRestaurant: (restaurantId: string) => void;
}

export function JournalHome({ restaurants, onSelectRestaurant }: JournalHomeProps) {
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [cuisineFilter, setCuisineFilter] = useState<string>('All');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of restaurants) {
      counts.set(r.city, (counts.get(r.city) || 0) + 1);
    }
    return [
      'All',
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([city]) => city),
    ];
  }, [restaurants]);

  const cuisines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of restaurants) {
      const label = r.cuisine.trim();
      if (!label) continue;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [
      'All',
      ...Array.from(counts.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([cuisine]) => cuisine),
    ];
  }, [restaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = restaurants.filter((r) => {
      if (cityFilter !== 'All' && r.city !== cityFilter) return false;
      if (cuisineFilter !== 'All' && r.cuisine.trim() !== cuisineFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        (r.cuisineSubtype?.toLowerCase().includes(q) ?? false) ||
        r.neighborhood.toLowerCase().includes(q) ||
        r.review.toLowerCase().includes(q) ||
        r.photos.some(
          (p) =>
            p.dishName.toLowerCase().includes(q) || p.caption.toLowerCase().includes(q),
        )
      );
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'rating') {
        return (b.rating ?? -1) - (a.rating ?? -1) || b.visitDate.localeCompare(a.visitDate);
      }
      if (sortMode === 'cuisine') {
        return (
          a.cuisine.localeCompare(b.cuisine) ||
          (a.cuisineSubtype || '').localeCompare(b.cuisineSubtype || '') ||
          (b.rating ?? -1) - (a.rating ?? -1) ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortMode === 'name') {
        return a.name.localeCompare(b.name);
      }
      return b.visitDate.localeCompare(a.visitDate);
    });
  }, [restaurants, cityFilter, cuisineFilter, sortMode, searchQuery]);

  return (
    <>
      {/* Journal Gallery Section */}
      <section id="journal" className="scroll-mt-20 pt-10 pb-12 sm:pt-12 sm:pb-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-medium tracking-tight text-[#F3F1EC]">
              Restaurant Journal
            </h1>

            {/* Filter & Search Toolbar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div
                role="group"
                aria-label="Filter restaurants by city"
                className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[#272623] bg-[#151513] p-1"
              >
                {cities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setCityFilter(city)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      cityFilter === city
                        ? 'bg-[#282724] text-[#F3F1EC]'
                        : 'text-[#9B968C] hover:text-[#F3F1EC]'
                    }`}
                  >
                    {city}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter restaurants by cuisine"
                value={cuisineFilter}
                onChange={(e) => setCuisineFilter(e.target.value)}
                className="min-h-[36px] rounded-lg border border-[#32302C] bg-[#151513] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] cursor-pointer focus:border-[#EB634E] focus:outline-none"
              >
                {cuisines.map((cuisine) => (
                  <option key={cuisine} value={cuisine}>
                    {cuisine === 'All' ? 'All Cuisines' : cuisine}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort restaurants"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="min-h-[36px] rounded-lg border border-[#32302C] bg-[#151513] px-3 py-1.5 text-xs font-medium text-[#F3F1EC] cursor-pointer focus:border-[#EB634E] focus:outline-none"
              >
                <option value="newest">Newest First</option>
                <option value="rating">Highest Rated</option>
                <option value="cuisine">Cuisine (A–Z)</option>
                <option value="name">Alphabetical</option>
              </select>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E897F]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search restaurants or dishes..."
                  aria-label="Search restaurants or dishes"
                  className="min-h-[36px] w-full rounded-lg border border-[#32302C] bg-[#151513] pl-8 pr-3 py-1.5 text-xs text-[#F3F1EC] placeholder:text-[#8E897F] focus:border-[#EB634E] focus:outline-none sm:w-56"
                />
              </div>
            </div>
          </div>

          {filteredRestaurants.length === 0 ? (
            <div className="mt-10 rounded-xl border border-[#272623] bg-[#151513] px-6 py-14 text-center">
              <p className="font-serif text-xl text-[#F3F1EC]">
                No restaurants match your filter
              </p>
              <p className="mt-1 text-sm text-[#9B968C]">
                Clear your search query or reset filters to view all saved tables.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCityFilter('All');
                    setCuisineFilter('All');
                    setSearchQuery('');
                  }}
                  className="rounded-md border border-[#35332E] bg-[#1B1A18] px-4 py-2 text-xs font-medium text-[#F3F1EC] transition-colors hover:bg-[#262522] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredRestaurants.map((restaurant, idx) => (
                <RestaurantCard
                  key={restaurant.id}
                  restaurant={restaurant}
                  featured={
                    idx === 0 &&
                    cityFilter === 'All' &&
                    cuisineFilter === 'All' &&
                    !searchQuery.trim() &&
                    restaurant.photos.length > 0
                  }
                  onSelect={(r) => onSelectRestaurant(r.id)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Chronological Table Index */}
      <ArchiveTable
        restaurants={restaurants}
        onSelect={(r) => onSelectRestaurant(r.id)}
      />
    </>
  );
}
