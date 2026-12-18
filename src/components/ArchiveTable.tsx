import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import type { RestaurantEntry } from '../types/restaurant';

interface ArchiveTableProps {
  restaurants: RestaurantEntry[];
  onSelect: (restaurant: RestaurantEntry) => void;
}

export function ArchiveTable({ restaurants, onSelect }: ArchiveTableProps) {
  const chronological = [...restaurants].sort((a, b) =>
    b.visitDate.localeCompare(a.visitDate),
  );

  return (
    <section id="archive" className="scroll-mt-20 border-t border-[#E6E4DD] py-16 sm:py-20">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#57554F]">Chronological Index</p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#141413]">
              Complete Dining Log
            </h2>
          </div>
          <p className="font-mono text-xs tabular-nums text-[#57554F]">
            {chronological.length} recorded tables · 2023–2026
          </p>
        </div>

        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#141413]/20 text-xs font-medium text-[#57554F]">
                <th className="py-3 pr-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Restaurant</th>
                <th className="py-3 px-4 font-medium">City</th>
                <th className="py-3 px-4 font-medium">Cuisine</th>
                <th className="py-3 px-4 font-medium text-right">Photos</th>
                <th className="py-3 px-4 font-medium text-right">Rating</th>
                <th className="py-3 pl-4 font-medium text-right">Instagram</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD] text-sm">
              {chronological.map((restaurant) => {
                const isPosted = restaurant.instagramPosts.length > 0;
                return (
                  <tr
                    key={restaurant.id}
                    onClick={() => onSelect(restaurant)}
                    className="group cursor-pointer transition-colors hover:bg-white"
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-[#57554F] whitespace-nowrap">
                      {restaurant.visitDate}
                    </td>
                    <td className="py-3.5 px-4 font-serif text-base font-medium text-[#141413] group-hover:text-[#C83E2B] transition-colors">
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
                          <span className="ml-1 text-[#C83E2B]" title="Michelin Star">
                            {'*'.repeat(restaurant.michelinStars)}
                          </span>
                        )}
                      </a>
                    </td>
                    <td className="py-3.5 px-4 text-[#57554F] whitespace-nowrap">
                      {restaurant.city}
                    </td>
                    <td className="py-3.5 px-4 text-[#57554F]">{restaurant.cuisine}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#57554F]">
                      {restaurant.photos.length}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-medium tabular-nums text-[#141413]">
                      {restaurant.rating !== null ? `${restaurant.rating.toFixed(1)}/10` : '—'}
                    </td>
                    <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                      {isPosted ? (
                        <span className="inline-flex items-center justify-end gap-1 text-xs font-medium text-[#1F6A4A]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Posted
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-end gap-1 text-xs text-[#57554F] group-hover:text-[#141413]">
                          Open
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </td>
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
