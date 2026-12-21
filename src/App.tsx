import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import type { AutoPublishSettings, RestaurantEntry, RestaurantPhoto } from './types/restaurant';
import {
  DEFAULT_AUTO_PUBLISH_SETTINGS,
  INITIAL_RESTAURANTS,
  getInstagramExcessPhotoCount,
} from './lib/storage';
import {
  DEFAULT_GITHUB_CONFIG,
  clearGitHubToken,
  commitJournalToGitHub,
  extractGitHubTokenFromUrl,
  loadGitHubConfig,
  loadGitHubToken,
  pullRestaurantsFromGitHub,
  saveGitHubConfig,
  saveGitHubToken,
  verifyGitHubAccess,
  type GitHubRepoConfig,
  type GitHubVerifyResult,
  type LastGitHubCommit,
} from './lib/github';
import { Header } from './components/Header';
import { RestaurantCard } from './components/RestaurantCard';
import { ArchiveTable } from './components/ArchiveTable';
import { InstagramHub } from './components/InstagramHub';
import { RestaurantPage } from './components/RestaurantPage';
import { AddRestaurantModal } from './components/AddRestaurantModal';
import { GooglePhotosImportModal } from './components/GooglePhotosImportModal';

type SortMode = 'newest' | 'rating' | 'cuisine' | 'name';

interface ParsedRoute {
  view: 'home' | 'restaurant' | 'tools';
  restaurantId: string | null;
}

function parseRouteUrl(rawUrl?: string): ParsedRoute {
  let pathname = '/';
  let search = '';

  if (typeof rawUrl === 'string') {
    const parsed = new URL(rawUrl, 'https://howardeatsfood.local');
    pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    search = parsed.search;
  } else if (typeof window !== 'undefined') {
    pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    search = window.location.search;
  }

  if (pathname === '/tools') {
    const params = new URLSearchParams(search);
    const restaurantId = params.get('restaurant')?.trim() || null;
    return { view: 'tools', restaurantId };
  }

  const match = /^\/restaurants\/([^/]+)$/.exec(pathname);
  if (match) {
    return {
      view: 'restaurant',
      restaurantId: decodeURIComponent(match[1]),
    };
  }
  return { view: 'home', restaurantId: null };
}

export interface AppProps {
  initialUrl?: string;
}

export default function App({ initialUrl }: AppProps = {}) {
  const [restaurants, setRestaurants] = useState<RestaurantEntry[]>(INITIAL_RESTAURANTS);
  const [igSettings, setIgSettings] = useState<AutoPublishSettings>(DEFAULT_AUTO_PUBLISH_SETTINGS);
  const [route, setRoute] = useState<ParsedRoute>(() => parseRouteUrl(initialUrl));

  const [cityFilter, setCityFilter] = useState<string>('All');
  const [cuisineFilter, setCuisineFilter] = useState<string>('All');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [takeoutModalOpen, setTakeoutModalOpen] = useState(false);
  const [selectedToolRestaurantId, setSelectedToolRestaurantId] = useState<string | null>(() => {
    const initial = parseRouteUrl(initialUrl);
    return initial.view === 'tools' ? initial.restaurantId : null;
  });

  // GitHub direct commit state (fine-grained PAT persisted in localStorage)
  const [githubConfig, setGithubConfig] = useState<GitHubRepoConfig>(DEFAULT_GITHUB_CONFIG);
  const [githubToken, setGithubToken] = useState<string>('');
  const [githubRepoInfo, setGithubRepoInfo] = useState<GitHubVerifyResult | null>(null);
  const [githubBusy, setGithubBusy] = useState<'idle' | 'verifying' | 'committing' | 'pulling'>(
    'idle',
  );
  const [lastGitHubCommit, setLastGitHubCommit] = useState<LastGitHubCommit | null>(null);
  const [githubError, setGithubError] = useState<string | null>(null);

  useEffect(() => {
    const savedConfig = loadGitHubConfig();
    setGithubConfig(savedConfig);

    const urlToken = extractGitHubTokenFromUrl();
    const savedToken = urlToken || loadGitHubToken();
    if (!savedToken) return;
    setGithubToken(savedToken);

    if (!savedConfig.owner.trim() || !savedConfig.repo.trim()) {
      return;
    }

    let cancelled = false;
    setGithubBusy('verifying');
    verifyGitHubAccess(savedConfig, savedToken)
      .then(async (info) => {
        if (cancelled) return;
        if (info.canPush) {
          setGithubRepoInfo(info);
          try {
            const remoteRestaurants = await pullRestaurantsFromGitHub(savedConfig, savedToken);
            if (!cancelled) {
              setRestaurants(remoteRestaurants);
            }
          } catch {
            // Keep bundled restaurants if initial background sync fails
          }
        } else {
          setGithubError(
            `Saved token has read-only access to ${info.fullName}. Grant "Contents: Read and write" permission and reconnect.`,
          );
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGithubError(
          err instanceof Error
            ? `Saved GitHub token could not be verified: ${err.message}`
            : 'Saved GitHub token could not be verified.',
        );
      })
      .finally(() => {
        if (!cancelled) setGithubBusy('idle');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const next = parseRouteUrl();
      setRoute(next);
      if (next.view === 'tools') {
        setSelectedToolRestaurantId(next.restaurantId);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const chronologicalRestaurants = useMemo(
    () => [...restaurants].sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    [restaurants],
  );

  const activeRestaurantIndex = useMemo(() => {
    if (route.view !== 'restaurant' || !route.restaurantId) return -1;
    return chronologicalRestaurants.findIndex((r) => r.id === route.restaurantId);
  }, [chronologicalRestaurants, route]);

  const activeRestaurant =
    activeRestaurantIndex >= 0 ? chronologicalRestaurants[activeRestaurantIndex] : null;
  const previousRestaurant =
    activeRestaurantIndex > 0 ? chronologicalRestaurants[activeRestaurantIndex - 1] : null;
  const nextRestaurant =
    activeRestaurantIndex >= 0 &&
    activeRestaurantIndex < chronologicalRestaurants.length - 1
      ? chronologicalRestaurants[activeRestaurantIndex + 1]
      : null;

  useEffect(() => {
    if (route.view === 'restaurant' && activeRestaurant) {
      const stars =
        activeRestaurant.michelinStars > 0
          ? ` (${'*'.repeat(activeRestaurant.michelinStars)})`
          : '';
      document.title = `${activeRestaurant.name}${stars} — Howard Eats Food`;
    } else if (route.view === 'tools') {
      document.title = 'Tools — Howard Eats Food';
    } else {
      document.title = 'Howard Eats Food — Culinary Journal & Archive';
    }
  }, [route.view, activeRestaurant]);

  const navigateHome = useCallback((sectionId?: string) => {
    const targetUrl = sectionId ? `/#${sectionId}` : '/';
    if (window.location.pathname !== '/' || window.location.search !== '') {
      window.history.pushState({}, '', targetUrl);
      setRoute({ view: 'home', restaurantId: null });
    }
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateToRestaurant = useCallback((restaurantId: string) => {
    const path = `/restaurants/${encodeURIComponent(restaurantId)}`;
    window.history.pushState({}, '', path);
    setRoute({ view: 'restaurant', restaurantId });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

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

  const handleUpdateRestaurant = (updated: RestaurantEntry) => {
    setRestaurants((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleToggleQueue = (restaurant: RestaurantEntry, queued: boolean) => {
    if (queued && getInstagramExcessPhotoCount(restaurant) > 0) {
      return;
    }
    handleUpdateRestaurant({
      ...restaurant,
      publishToInstagram: queued,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectToolRestaurant = useCallback((restaurantId: string | null) => {
    setSelectedToolRestaurantId(restaurantId);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.pathname.replace(/\/+$/, '') !== '/tools') return;
    if (restaurantId) {
      url.searchParams.set('restaurant', restaurantId);
    } else {
      url.searchParams.delete('restaurant');
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const handleDeleteRestaurant = (id: string) => {
    setRestaurants((prev) => prev.filter((item) => item.id !== id));
    if (selectedToolRestaurantId === id) {
      handleSelectToolRestaurant(null);
    }
  };

  const handleCreateRestaurant = (entry: RestaurantEntry) => {
    setRestaurants((prev) => [entry, ...prev]);
    handleSelectToolRestaurant(entry.id);
  };

  const handleResetToRepo = () => {
    setRestaurants(INITIAL_RESTAURANTS);
  };

  const handleConnectGitHub = async (config: GitHubRepoConfig, token: string): Promise<boolean> => {
    const effectiveToken = token.trim() || githubToken;
    setGithubBusy('verifying');
    setGithubError(null);
    try {
      const info = await verifyGitHubAccess(config, effectiveToken);
      if (!info.canPush) {
        throw new Error(
          `Token has read-only access to ${info.fullName}. Grant "Contents: Read and write" permission on your fine-grained PAT.`,
        );
      }
      const normalizedConfig: GitHubRepoConfig = {
        owner: config.owner.trim(),
        repo: config.repo.trim(),
        branch: config.branch.trim() || info.defaultBranch || 'main',
      };
      setGithubConfig(normalizedConfig);
      saveGitHubConfig(normalizedConfig);
      setGithubToken(effectiveToken);
      saveGitHubToken(effectiveToken);
      setGithubRepoInfo(info);
      return true;
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Failed to verify GitHub repository.');
      return false;
    } finally {
      setGithubBusy('idle');
    }
  };

  const handleDisconnectGitHub = () => {
    clearGitHubToken();
    setGithubToken('');
    setGithubRepoInfo(null);
    setGithubError(null);
  };

  const handleCommitToGitHub = async (
    commitMessage?: string,
    overrideEntry?: RestaurantEntry,
    overrideList?: RestaurantEntry[],
  ): Promise<boolean> => {
    if (!githubToken || !githubRepoInfo) {
      setGithubError('Connect your GitHub repository and fine-grained PAT first.');
      return false;
    }
    const targetList = overrideList
      ? overrideList
      : overrideEntry
        ? restaurants.map((item) => (item.id === overrideEntry.id ? overrideEntry : item))
        : restaurants;

    setGithubBusy('committing');
    setGithubError(null);
    try {
      const result = await commitJournalToGitHub({
        config: githubConfig,
        token: githubToken,
        restaurants: targetList,
        commitMessage,
      });
      setRestaurants(result.updatedRestaurants);
      setLastGitHubCommit({
        sha: result.commitSha,
        url: result.commitUrl,
        uploadedPhotoCount: result.uploadedPhotoCount,
        message:
          commitMessage?.trim() ||
          (result.uploadedPhotoCount > 0
            ? `Uploaded ${result.uploadedPhotoCount} photo${
                result.uploadedPhotoCount === 1 ? '' : 's'
              } and updated journal`
            : 'Updated restaurant journal'),
        committedAt: new Date().toISOString(),
      });
      return true;
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Commit to GitHub failed.');
      return false;
    } finally {
      setGithubBusy('idle');
    }
  };

  const handleAttachTakeoutPhotos = async (
    additionsByRestaurantId: Map<string, RestaurantPhoto[]>,
    andCommitToGitHub: boolean,
  ): Promise<void> => {
    const now = new Date().toISOString();
    let totalAdded = 0;
    const nextRestaurants = restaurants.map((entry) => {
      const added = additionsByRestaurantId.get(entry.id);
      if (!added || added.length === 0) return entry;
      totalAdded += added.length;
      const updatedEntry: RestaurantEntry = {
        ...entry,
        photos: [...entry.photos, ...added],
        updatedAt: now,
      };
      if (getInstagramExcessPhotoCount(updatedEntry) > 0) {
        updatedEntry.publishToInstagram = false;
      }
      return updatedEntry;
    });

    setRestaurants(nextRestaurants);

    if (andCommitToGitHub && totalAdded > 0) {
      await handleCommitToGitHub(
        `Import ${totalAdded} photo${totalAdded === 1 ? '' : 's'} from Google Photos archive`,
        undefined,
        nextRestaurants,
      );
    }
  };

  const handlePullFromGitHub = async (): Promise<boolean> => {
    if (!githubToken || !githubRepoInfo) {
      setGithubError('Connect your GitHub repository and fine-grained PAT first.');
      return false;
    }
    setGithubBusy('pulling');
    setGithubError(null);
    try {
      const remoteRestaurants = await pullRestaurantsFromGitHub(githubConfig, githubToken);
      setRestaurants(remoteRestaurants);
      return true;
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Could not pull from GitHub.');
      return false;
    } finally {
      setGithubBusy('idle');
    }
  };

  const githubConnected = Boolean(githubToken && githubRepoInfo);

  return (
    <div id="top" className="min-h-screen bg-[#0C0C0B] text-[#F3F1EC]">
      <Header onNavigateHome={navigateHome} />

      <main>
        {route.view === 'restaurant' ? (
          activeRestaurant ? (
            <RestaurantPage
              key={activeRestaurant.id}
              restaurant={activeRestaurant}
              previousRestaurant={previousRestaurant}
              nextRestaurant={nextRestaurant}
              onNavigateHome={navigateHome}
              onNavigateRestaurant={navigateToRestaurant}
            />
          ) : (
            <section className="mx-auto max-w-[1280px] px-5 py-24 text-center sm:px-8">
              <p className="font-mono text-xs text-[#9B968C]">404 · Entry Not Found</p>
              <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#F3F1EC]">
                Restaurant page not found
              </h1>
              <p className="mt-3 text-sm text-[#9B968C]">
                This restaurant entry may have been deleted or the URL does not match a saved visit.
              </p>
              <button
                type="button"
                onClick={() => navigateHome()}
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#F3F1EC] px-5 py-2 text-sm font-medium text-[#0C0C0B] transition-colors hover:bg-[#D14935] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Return to Journal
              </button>
            </section>
          )
        ) : route.view === 'tools' ? (
          <div>
            <div className="mx-auto max-w-[1280px] px-5 pt-8 sm:px-8">
              <div className="border-b border-[#272623] pb-5">
                <a
                  href="/"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      navigateHome();
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-2 text-sm font-medium text-[#9B968C] transition-colors hover:text-[#F3F1EC] whitespace-nowrap"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to Journal
                </a>
              </div>
            </div>

            <InstagramHub
              settings={igSettings}
              onUpdateSettings={setIgSettings}
              restaurants={restaurants}
              selectedRestaurantId={selectedToolRestaurantId}
              githubConfig={githubConfig}
              githubRepoInfo={githubRepoInfo}
              githubConnected={githubConnected}
              hasSavedGitHubToken={Boolean(githubToken)}
              githubBusy={githubBusy}
              lastGitHubCommit={lastGitHubCommit}
              githubError={githubError}
              onUpdateGitHubConfig={setGithubConfig}
              onConnectGitHub={handleConnectGitHub}
              onDisconnectGitHub={handleDisconnectGitHub}
              onCommitToGitHub={(msg, overrideEntry) =>
                handleCommitToGitHub(msg, overrideEntry)
              }
              onPullFromGitHub={handlePullFromGitHub}
              onAddRestaurant={() => setAddModalOpen(true)}
              onOpenGooglePhotosImport={() => setTakeoutModalOpen(true)}
              onToggleQueue={handleToggleQueue}
              onResetToRepo={handleResetToRepo}
              onSelectRestaurant={handleSelectToolRestaurant}
              onUpdateRestaurant={handleUpdateRestaurant}
              onDeleteRestaurant={handleDeleteRestaurant}
              onViewRestaurant={navigateToRestaurant}
            />
          </div>
        ) : (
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
                        onSelect={(r) => navigateToRestaurant(r.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Chronological Table Index */}
            <ArchiveTable
              restaurants={restaurants}
              onSelect={(r) => navigateToRestaurant(r.id)}
            />
          </>
        )}
      </main>

      <footer className="border-t border-[#272623] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-5 text-xs text-[#9B968C] sm:flex-row sm:items-center sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                navigateHome();
              }
            }}
            className="font-serif text-sm text-[#F3F1EC]"
          >
            Howard Eats Food
          </a>
          <a
            href="https://www.instagram.com/howard.eats.food/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#F3F1EC] transition-colors hover:text-[#EB634E]"
          >
            @howard.eats.food
          </a>
        </div>
      </footer>

      {addModalOpen && (
        <AddRestaurantModal
          autoPublishSettings={igSettings}
          onClose={() => setAddModalOpen(false)}
          onCreate={handleCreateRestaurant}
        />
      )}

      {takeoutModalOpen && (
        <GooglePhotosImportModal
          restaurants={restaurants}
          githubConnected={githubConnected}
          githubCommitting={githubBusy === 'committing'}
          onClose={() => setTakeoutModalOpen(false)}
          onAttachPhotos={handleAttachTakeoutPhotos}
        />
      )}
    </div>
  );
}
