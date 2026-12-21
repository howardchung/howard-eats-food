import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
import { JournalHome } from './components/JournalHome';
import { InstagramHub } from './components/InstagramHub';
import { RestaurantPage } from './components/RestaurantPage';
import { AddRestaurantModal } from './components/AddRestaurantModal';
import { GooglePhotosImportModal } from './components/GooglePhotosImportModal';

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
    () =>
      route.view === 'restaurant'
        ? [...restaurants].sort((a, b) => b.visitDate.localeCompare(a.visitDate))
        : [],
    [restaurants, route.view],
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

  const handleUpdateRestaurant = useCallback((updated: RestaurantEntry) => {
    setRestaurants((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  }, []);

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
              onCommitToGitHub={(msg, overrideEntry, overrideList) =>
                handleCommitToGitHub(msg, overrideEntry, overrideList)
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
          <JournalHome
            restaurants={restaurants}
            onSelectRestaurant={navigateToRestaurant}
          />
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
