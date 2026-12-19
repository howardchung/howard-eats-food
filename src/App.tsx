import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Instagram, Plus, Search } from 'lucide-react';
import type { AutoPublishSettings, RestaurantEntry, RestaurantPhoto } from './types/restaurant';
import {
  DEFAULT_AUTO_PUBLISH_SETTINGS,
  INITIAL_RESTAURANTS,
  downloadRestaurantsJson,
  loadAutoPublishSettings,
  loadRestaurants,
  resetRestaurantsToRepo,
  saveAutoPublishSettings,
  saveRestaurants,
} from './lib/storage';
import {
  DEFAULT_GITHUB_CONFIG,
  clearGitHubToken,
  commitJournalToGitHub,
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
import {
  RestaurantPage,
  type RestaurantPageTab,
} from './components/RestaurantPage';
import { AddRestaurantModal } from './components/AddRestaurantModal';
import { GooglePhotosImportModal } from './components/GooglePhotosImportModal';

type SortMode = 'newest' | 'rating' | 'name';

interface ParsedRoute {
  view: 'home' | 'restaurant';
  restaurantId: string | null;
  tab: RestaurantPageTab;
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

  const match = /^\/restaurants\/([^/]+)$/.exec(pathname);
  if (match) {
    const params = new URLSearchParams(search);
    const rawTab = params.get('tab');
    const tab: RestaurantPageTab =
      rawTab === 'edit' || rawTab === 'instagram' ? rawTab : 'journal';
    return {
      view: 'restaurant',
      restaurantId: decodeURIComponent(match[1]),
      tab,
    };
  }
  return { view: 'home', restaurantId: null, tab: 'journal' };
}

export interface AppProps {
  initialUrl?: string;
}

export default function App({ initialUrl }: AppProps = {}) {
  // Initialize with SSR-safe repo defaults so pre-rendered HTML hydrates cleanly,
  // then load browser localStorage state in an effect right after mount.
  const [restaurants, setRestaurants] = useState<RestaurantEntry[]>(INITIAL_RESTAURANTS);
  const [igSettings, setIgSettings] = useState<AutoPublishSettings>(DEFAULT_AUTO_PUBLISH_SETTINGS);
  const [storageReady, setStorageReady] = useState(false);
  const [route, setRoute] = useState<ParsedRoute>(() => parseRouteUrl(initialUrl));

  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [takeoutModalOpen, setTakeoutModalOpen] = useState(false);

  // GitHub direct commit state (repo config and fine-grained PAT persisted in localStorage)
  const [githubConfig, setGithubConfig] = useState<GitHubRepoConfig>(DEFAULT_GITHUB_CONFIG);
  const [githubToken, setGithubToken] = useState<string>('');
  const [githubRepoInfo, setGithubRepoInfo] = useState<GitHubVerifyResult | null>(null);
  const [githubBusy, setGithubBusy] = useState<'idle' | 'verifying' | 'committing' | 'pulling'>(
    'idle',
  );
  const [lastGitHubCommit, setLastGitHubCommit] = useState<LastGitHubCommit | null>(null);
  const [githubError, setGithubError] = useState<string | null>(null);

  useEffect(() => {
    setRestaurants(loadRestaurants());
    setIgSettings(loadAutoPublishSettings());
    const savedConfig = loadGitHubConfig();
    const savedToken = loadGitHubToken();
    setGithubConfig(savedConfig);
    setGithubToken(savedToken);
    setStorageReady(true);

    if (!savedToken || !savedConfig.owner.trim() || !savedConfig.repo.trim()) {
      return;
    }

    let cancelled = false;
    setGithubBusy('verifying');
    verifyGitHubAccess(savedConfig, savedToken)
      .then((info) => {
        if (cancelled) return;
        if (info.canPush) {
          setGithubRepoInfo(info);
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
    if (!storageReady) return;
    saveRestaurants(restaurants);
  }, [restaurants, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    saveAutoPublishSettings(igSettings);
  }, [igSettings, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    saveGitHubConfig(githubConfig);
  }, [githubConfig, storageReady]);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRouteUrl());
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
    } else {
      document.title = 'Howard Eats Food — Culinary Journal & Archive';
    }
  }, [route.view, activeRestaurant]);

  const navigateHome = useCallback((sectionId?: string) => {
    const targetUrl = sectionId ? `/#${sectionId}` : '/';
    if (window.location.pathname !== '/' || window.location.search !== '') {
      window.history.pushState({}, '', targetUrl);
      setRoute({ view: 'home', restaurantId: null, tab: 'journal' });
    }
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateToRestaurant = useCallback(
    (restaurantId: string, tab: RestaurantPageTab = 'journal') => {
      const path = `/restaurants/${encodeURIComponent(restaurantId)}`;
      const url = tab === 'journal' ? path : `${path}?tab=${tab}`;
      window.history.pushState({}, '', url);
      setRoute({ view: 'restaurant', restaurantId, tab });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [],
  );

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

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = restaurants.filter((r) => {
      if (cityFilter !== 'All' && r.city !== cityFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.neighborhood.toLowerCase().includes(q) ||
        r.review.toLowerCase().includes(q) ||
        r.standoutDishes.some((d) => d.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'rating') {
        return (b.rating ?? -1) - (a.rating ?? -1) || b.visitDate.localeCompare(a.visitDate);
      }
      if (sortMode === 'name') {
        return a.name.localeCompare(b.name);
      }
      return b.visitDate.localeCompare(a.visitDate);
    });
  }, [restaurants, cityFilter, sortMode, searchQuery]);

  const totalPhotos = useMemo(
    () => restaurants.reduce((sum, r) => sum + r.photos.length, 0),
    [restaurants],
  );

  const totalQueued = useMemo(
    () => restaurants.filter((r) => r.publishToInstagram).length,
    [restaurants],
  );

  const totalPublished = useMemo(
    () => restaurants.reduce((sum, r) => sum + r.instagramPosts.length, 0),
    [restaurants],
  );

  const uniqueCityCount = Math.max(0, cities.length - 1);

  const handleUpdateRestaurant = (updated: RestaurantEntry) => {
    setRestaurants((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleToggleQueue = (restaurant: RestaurantEntry, queued: boolean) => {
    handleUpdateRestaurant({
      ...restaurant,
      publishToInstagram: queued,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteRestaurant = (id: string) => {
    setRestaurants((prev) => prev.filter((item) => item.id !== id));
    navigateHome();
  };

  const handleCreateRestaurant = (entry: RestaurantEntry) => {
    setRestaurants((prev) => [entry, ...prev]);
    navigateToRestaurant(entry.id, 'journal');
  };

  const handleResetToRepo = () => {
    setRestaurants(resetRestaurantsToRepo());
  };

  const handleConnectGitHub = async (config: GitHubRepoConfig, token: string): Promise<boolean> => {
    setGithubBusy('verifying');
    setGithubError(null);
    try {
      const info = await verifyGitHubAccess(config, token);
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
      const trimmedToken = token.trim();
      setGithubConfig(normalizedConfig);
      setGithubToken(trimmedToken);
      saveGitHubToken(trimmedToken);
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
      return {
        ...entry,
        photos: [...entry.photos, ...added],
        updatedAt: now,
      };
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
  const githubRepoLabel = githubRepoInfo
    ? `${githubRepoInfo.fullName} (${githubConfig.branch})`
    : null;

  return (
    <div id="top" className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      <Header
        onAddRestaurant={() => setAddModalOpen(true)}
        onNavigateHome={navigateHome}
      />

      <main>
        {route.view === 'restaurant' ? (
          activeRestaurant ? (
            <RestaurantPage
              restaurant={activeRestaurant}
              initialTab={route.tab}
              previousRestaurant={previousRestaurant}
              nextRestaurant={nextRestaurant}
              autoPublishSettings={igSettings}
              githubConnected={githubConnected}
              githubRepoLabel={githubRepoLabel}
              githubCommitting={githubBusy === 'committing'}
              lastGitHubCommit={lastGitHubCommit}
              githubError={githubError}
              onCommitToGitHub={handleCommitToGitHub}
              onNavigateHome={navigateHome}
              onNavigateRestaurant={navigateToRestaurant}
              onExportJson={() => downloadRestaurantsJson(restaurants)}
              onUpdate={handleUpdateRestaurant}
              onDelete={handleDeleteRestaurant}
            />
          ) : (
            <section className="mx-auto max-w-[1280px] px-5 py-24 text-center sm:px-8">
              <p className="font-mono text-xs text-[#57554F]">404 · Entry Not Found</p>
              <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#141413]">
                Restaurant page not found
              </h1>
              <p className="mt-3 text-sm text-[#57554F]">
                This restaurant entry may have been deleted or the URL does not match a saved visit.
              </p>
              <button
                type="button"
                onClick={() => navigateHome()}
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#141413] px-5 py-2 text-sm font-medium text-[#FAF9F6] transition-colors hover:bg-[#C83E2B] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Return to Journal
              </button>
            </section>
          )
        ) : (
          <>
            {/* Editorial Hero */}
            <section className="mx-auto max-w-[1280px] px-5 pt-10 pb-10 sm:px-8 sm:pt-14 sm:pb-12">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-[#57554F]">
                    Culinary Monograph · @howard.eats.food
                  </p>
                  <h1 className="mt-3 font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-medium leading-[1.06] tracking-tight text-[#141413] [text-wrap:balance]">
                    Tables Worth Remembering
                  </h1>
                  <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#57554F]">
                    A static restaurant journal and dish photography archive from Seattle, Paris,
                    and Sydney—with GitHub Actions auto-publishing to{' '}
                    <span className="font-medium text-[#141413]">@howard.eats.food</span>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#C83E2B] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#AE3322] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Log a Visit
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateHome('instagram')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#DCD8CE] bg-white px-4 py-2.5 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <Instagram className="h-4 w-4" aria-hidden="true" />
                    Instagram Queue ({totalQueued})
                  </button>
                </div>
              </div>

              {/* Full-width 4-column quantitative strip */}
              <dl className="mt-10 grid grid-cols-2 gap-6 border-y border-[#E6E4DD] py-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-[#57554F]">Restaurants Logged</dt>
                  <dd className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                    {restaurants.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#57554F]">Cities Visited</dt>
                  <dd className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                    {uniqueCityCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#57554F]">Photos Archived</dt>
                  <dd className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                    {totalPhotos}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#57554F]">IG Queued · Posted</dt>
                  <dd className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
                    {totalQueued}
                    <span className="mx-2 text-[#C7C3B8]">/</span>
                    {totalPublished}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Journal Gallery Section */}
            <section id="journal" className="scroll-mt-20 py-10 sm:py-14">
              <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#57554F]">Selected Tables</p>
                    <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#141413]">
                      Restaurant Journal
                    </h2>
                  </div>

                  {/* Filter & Search Toolbar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div
                      role="group"
                      aria-label="Filter restaurants by city"
                      className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EFECE4] p-1"
                    >
                      {cities.map((city) => (
                        <button
                          key={city}
                          type="button"
                          onClick={() => setCityFilter(city)}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            cityFilter === city
                              ? 'bg-white text-[#141413] shadow-xs'
                              : 'text-[#57554F] hover:text-[#141413]'
                          }`}
                        >
                          {city}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Sort restaurants"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="min-h-[36px] rounded-lg border border-[#DCD8CE] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] cursor-pointer"
                    >
                      <option value="newest">Newest First</option>
                      <option value="rating">Highest Rated</option>
                      <option value="name">Alphabetical</option>
                    </select>

                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C867A]"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search restaurants or dishes..."
                        aria-label="Search restaurants or dishes"
                        className="min-h-[36px] w-full rounded-lg border border-[#DCD8CE] bg-white pl-8 pr-3 py-1.5 text-xs text-[#141413] placeholder:text-[#8C867A] focus:border-[#141413] focus:outline-none sm:w-56"
                      />
                    </div>
                  </div>
                </div>

                {filteredRestaurants.length === 0 ? (
                  <div className="mt-10 rounded-xl border border-[#E6E4DD] bg-white px-6 py-14 text-center">
                    <p className="font-serif text-xl text-[#141413]">
                      No restaurants match your filter
                    </p>
                    <p className="mt-1 text-sm text-[#57554F]">
                      Clear your search query or add a new dining visit.
                    </p>
                    <div className="mt-5 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCityFilter('All');
                          setSearchQuery('');
                        }}
                        className="rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-xs font-medium text-[#141413] hover:bg-[#F2EFE8] cursor-pointer"
                      >
                        Reset Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#141413] px-4 py-2 text-xs font-medium text-white hover:bg-[#C83E2B] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add Restaurant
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
                          !searchQuery.trim() &&
                          restaurant.photos.length > 0
                        }
                        onSelect={(r) => navigateToRestaurant(r.id, 'journal')}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Chronological Table Index */}
            <ArchiveTable
              restaurants={restaurants}
              onSelect={(r) => navigateToRestaurant(r.id, 'journal')}
            />

            {/* Static GitHub Actions Instagram Auto-Publish Studio */}
            <InstagramHub
              settings={igSettings}
              onUpdateSettings={setIgSettings}
              restaurants={restaurants}
              githubConfig={githubConfig}
              githubRepoInfo={githubRepoInfo}
              githubConnected={githubConnected}
              githubBusy={githubBusy}
              lastGitHubCommit={lastGitHubCommit}
              githubError={githubError}
              onUpdateGitHubConfig={setGithubConfig}
              onConnectGitHub={handleConnectGitHub}
              onDisconnectGitHub={handleDisconnectGitHub}
              onCommitToGitHub={(msg) => handleCommitToGitHub(msg)}
              onPullFromGitHub={handlePullFromGitHub}
              onOpenGooglePhotosImport={() => setTakeoutModalOpen(true)}
              onToggleQueue={handleToggleQueue}
              onResetToRepo={handleResetToRepo}
              onOpenRestaurantForPublish={(r) =>
                navigateToRestaurant(r.id, 'instagram')
              }
            />
          </>
        )}
      </main>

      <footer className="border-t border-[#E6E4DD] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-5 text-xs text-[#57554F] sm:flex-row sm:items-center sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                navigateHome();
              }
            }}
            className="font-serif text-sm text-[#141413]"
          >
            Howard Eats Food
          </a>
          <div className="flex flex-wrap items-center gap-6">
            <a
              href="/#journal"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateHome('journal');
                }
              }}
              className="hover:text-[#141413]"
            >
              Journal
            </a>
            <a
              href="/#archive"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateHome('archive');
                }
              }}
              className="hover:text-[#141413]"
            >
              Archive
            </a>
            <a
              href="/#instagram"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  navigateHome('instagram');
                }
              }}
              className="hover:text-[#141413]"
            >
              @howard.eats.food
            </a>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="font-medium text-[#141413] hover:text-[#C83E2B] cursor-pointer"
            >
              Add Restaurant
            </button>
          </div>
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
