import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  CloudDownload,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  KeyRound,
  LogOut,
  RotateCcw,
  Send,
  Settings2,
} from 'lucide-react';
import type { AutoPublishSettings, RestaurantEntry } from '../types/restaurant';
import {
  countInlinePhotos,
  type GitHubRepoConfig,
  type GitHubVerifyResult,
  type LastGitHubCommit,
} from '../lib/github';
import {
  downloadRestaurantsJson,
  formatVisitDate,
  isGitHubPublishableUrl,
  serializeRestaurantsJson,
} from '../lib/storage';

interface InstagramHubProps {
  settings: AutoPublishSettings;
  onUpdateSettings: (next: AutoPublishSettings) => void;
  restaurants: RestaurantEntry[];
  githubConfig: GitHubRepoConfig;
  githubRepoInfo: GitHubVerifyResult | null;
  githubConnected: boolean;
  hasSavedGitHubToken: boolean;
  githubBusy: 'idle' | 'verifying' | 'committing' | 'pulling';
  lastGitHubCommit: LastGitHubCommit | null;
  githubError: string | null;
  onUpdateGitHubConfig: (next: GitHubRepoConfig) => void;
  onConnectGitHub: (config: GitHubRepoConfig, token: string) => Promise<boolean>;
  onDisconnectGitHub: () => void;
  onCommitToGitHub: (commitMessage?: string) => Promise<boolean>;
  onPullFromGitHub: () => Promise<boolean>;
  onOpenGooglePhotosImport: () => void;
  onToggleQueue: (restaurant: RestaurantEntry, queued: boolean) => void;
  onResetToRepo: () => void;
  onOpenRestaurantForPublish: (restaurant: RestaurantEntry) => void;
}

export function InstagramHub({
  settings,
  onUpdateSettings,
  restaurants,
  githubConfig,
  githubRepoInfo,
  githubConnected,
  hasSavedGitHubToken,
  githubBusy,
  lastGitHubCommit,
  githubError,
  onUpdateGitHubConfig,
  onConnectGitHub,
  onDisconnectGitHub,
  onCommitToGitHub,
  onPullFromGitHub,
  onOpenGooglePhotosImport,
  onToggleQueue,
  onResetToRepo,
  onOpenRestaurantForPublish,
}: InstagramHubProps) {
  const [copiedJson, setCopiedJson] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [patInput, setPatInput] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [pullSuccess, setPullSuccess] = useState(false);

  const queuedRestaurants = restaurants.filter((r) => r.publishToInstagram === true);
  const pendingInlinePhotoCount = countInlinePhotos(restaurants);

  const publishedPosts = restaurants
    .flatMap((restaurant) =>
      restaurant.instagramPosts.map((post) => ({
        restaurant,
        post,
      })),
    )
    .sort((a, b) => b.post.publishedAt.localeCompare(a.post.publishedAt));

  const readyToQueue = restaurants.filter(
    (r) =>
      !r.publishToInstagram &&
      r.photos.length > 0 &&
      r.instagramPosts.length === 0,
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializeRestaurantsJson(restaurants));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setCopiedJson(false);
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onConnectGitHub(githubConfig, patInput);
    if (ok) {
      setPatInput('');
    }
  };

  const handleCommitClick = async () => {
    const ok = await onCommitToGitHub(commitMessage);
    if (ok) {
      setCommitMessage('');
    }
  };

  const handlePullClick = async () => {
    const ok = await onPullFromGitHub();
    if (ok) {
      setPullSuccess(true);
      window.setTimeout(() => setPullSuccess(false), 2600);
    }
  };

  return (
    <section id="instagram" className="scroll-mt-20 border-t border-[#E6E4DD] py-16 sm:py-20">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#57554F]">
              Static Site · Direct GitHub Commit &amp; Auto-Publish
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#141413] [text-wrap:balance]">
              Sync to GitHub &amp; @howard.eats.food
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#57554F]">
              Zero server required. Commit new photos and reviews straight to your GitHub
              repository from the browser—uploading images to{' '}
              <code className="font-mono text-sm text-[#141413]">public/photos/</code>, updating{' '}
              <code className="font-mono text-sm text-[#141413]">src/data/restaurants.json</code>,
              and triggering GitHub Actions to publish queued posts to{' '}
              <span className="font-medium text-[#141413]">@howard.eats.food</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenGooglePhotosImport}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Import Google Photos
            </button>
            <button
              type="button"
              onClick={() => downloadRestaurantsJson(restaurants)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer"
            >
              {copiedJson ? (
                <>
                  <Check className="h-4 w-4 text-[#1F6A4A]" aria-hidden="true" />
                  Copied JSON
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left column: Direct GitHub Commit + Actions Guide + Caption Defaults */}
          <div className="space-y-6 lg:col-span-7">
            {/* Direct GitHub Commit Card */}
            <div className="rounded-xl border border-[#E6E4DD] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <GitCommitHorizontal className="h-4 w-4 text-[#C83E2B]" aria-hidden="true" />
                  <h3 className="font-serif text-xl font-medium text-[#141413]">
                    Commit Directly to GitHub
                  </h3>
                </div>
                {githubConnected && githubRepoInfo && (
                  <button
                    type="button"
                    onClick={onDisconnectGitHub}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57554F] hover:text-[#141413] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Forget Token
                  </button>
                )}
              </div>

              {!githubConnected ? (
                <form onSubmit={handleConnectSubmit} className="mt-4 space-y-4">
                  <p className="text-xs leading-relaxed text-[#57554F]">
                    Connect your repository with a fine-grained GitHub Personal Access Token scoped
                    only to this repo (<strong className="font-medium text-[#141413]">Contents: Read and write</strong>).
                    The token is saved in this browser’s <code className="font-mono">localStorage</code> for
                    future publishes—never committed to GitHub or included in exported JSON.
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="gh-owner"
                        className="block text-xs font-medium text-[#141413]"
                      >
                        GitHub Owner
                      </label>
                      <input
                        id="gh-owner"
                        type="text"
                        required
                        value={githubConfig.owner}
                        onChange={(e) =>
                          onUpdateGitHubConfig({ ...githubConfig, owner: e.target.value })
                        }
                        placeholder="howardqchung"
                        className="mt-1 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="gh-repo" className="block text-xs font-medium text-[#141413]">
                        Repository
                      </label>
                      <input
                        id="gh-repo"
                        type="text"
                        required
                        value={githubConfig.repo}
                        onChange={(e) =>
                          onUpdateGitHubConfig({ ...githubConfig, repo: e.target.value })
                        }
                        placeholder="howard-eats-food"
                        className="mt-1 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gh-branch"
                        className="block text-xs font-medium text-[#141413]"
                      >
                        Branch
                      </label>
                      <input
                        id="gh-branch"
                        type="text"
                        required
                        value={githubConfig.branch}
                        onChange={(e) =>
                          onUpdateGitHubConfig({ ...githubConfig, branch: e.target.value })
                        }
                        placeholder="main"
                        className="mt-1 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label htmlFor="gh-pat" className="block text-xs font-medium text-[#141413]">
                        Fine-Grained Personal Access Token (Saved in Browser)
                      </label>
                      <input
                        id="gh-pat"
                        type="password"
                        required={!hasSavedGitHubToken}
                        autoComplete="off"
                        spellCheck={false}
                        value={patInput}
                        onChange={(e) => setPatInput(e.target.value)}
                        placeholder={
                          hasSavedGitHubToken
                            ? 'Saved token in browser (leave blank to reuse)'
                            : 'github_pat_...'
                        }
                        className="mt-1 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={githubBusy !== 'idle'}
                      className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-md bg-[#141413] px-4 py-2 text-xs font-medium text-[#FAF9F6] whitespace-nowrap transition-colors hover:bg-[#C83E2B] cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      {githubBusy === 'verifying' ? 'Verifying...' : 'Connect Repo'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-[#141413]">
                      <CheckCircle2 className="h-4 w-4 text-[#1F6A4A]" aria-hidden="true" />
                      Connected to{' '}
                      <code className="font-mono">{githubRepoInfo?.fullName}</code>
                      <span className="text-[#57554F]">({githubConfig.branch})</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#57554F]">
                      {pendingInlinePhotoCount} new{' '}
                      {pendingInlinePhotoCount === 1 ? 'photo' : 'photos'} ·{' '}
                      {queuedRestaurants.length} IG queued
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="gh-commit-msg"
                      className="block text-xs font-medium text-[#141413]"
                    >
                      Commit Message (Optional)
                    </label>
                    <input
                      id="gh-commit-msg"
                      type="text"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      placeholder="Add photos and review notes"
                      className="mt-1 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCommitClick()}
                      disabled={githubBusy !== 'idle'}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#C83E2B] px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#AE3322] cursor-pointer disabled:opacity-50"
                    >
                      <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                      {githubBusy === 'committing'
                        ? 'Committing to GitHub...'
                        : pendingInlinePhotoCount > 0
                          ? `Commit ${pendingInlinePhotoCount} ${
                              pendingInlinePhotoCount === 1 ? 'Photo' : 'Photos'
                            } & Journal`
                          : 'Commit Journal to GitHub'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePullClick()}
                      disabled={githubBusy !== 'idle'}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#DCD8CE] bg-white px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#F2EFE8] cursor-pointer disabled:opacity-50"
                    >
                      <CloudDownload className="h-4 w-4" aria-hidden="true" />
                      {githubBusy === 'pulling'
                        ? 'Pulling...'
                        : pullSuccess
                          ? 'Synced from GitHub'
                          : 'Pull Latest from GitHub'}
                    </button>
                  </div>

                  <p className="text-xs text-[#57554F]">
                    Uploads all new browser photos to{' '}
                    <code className="font-mono text-[#141413]">public/photos/</code> and updates{' '}
                    <code className="font-mono text-[#141413]">src/data/restaurants.json</code> in a
                    single atomic commit.
                  </p>
                </div>
              )}

              {githubError && (
                <p
                  role="alert"
                  className="mt-4 rounded-md border border-[#E5B8B0] bg-[#FDF5F3] px-3.5 py-2.5 text-xs text-[#8F281A]"
                >
                  {githubError}
                </p>
              )}

              {lastGitHubCommit && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#CBE3D6] bg-[#F4FAF6] px-3.5 py-2.5 text-xs text-[#1F6A4A]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Committed{' '}
                    <code className="font-mono">{lastGitHubCommit.sha.slice(0, 7)}</code>
                    {lastGitHubCommit.uploadedPhotoCount > 0 && (
                      <span>
                        · {lastGitHubCommit.uploadedPhotoCount}{' '}
                        {lastGitHubCommit.uploadedPhotoCount === 1 ? 'photo' : 'photos'} uploaded
                      </span>
                    )}
                  </span>
                  <a
                    href={lastGitHubCommit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#1F6A4A] hover:underline whitespace-nowrap"
                  >
                    View Commit
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>

            {/* GitHub Actions Setup Reference */}
            <div className="rounded-xl border border-[#E6E4DD] bg-white p-6">
              <div className="flex items-center gap-2.5">
                <GitBranch className="h-4 w-4 text-[#C83E2B]" aria-hidden="true" />
                <h3 className="font-serif text-xl font-medium text-[#141413]">
                  How GitHub Actions Auto-Publish Works
                </h3>
              </div>

              <ol className="mt-5 space-y-4 text-sm text-[#57554F]">
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-medium tabular-nums text-[#141413] pt-0.5">
                    01.
                  </span>
                  <span>
                    Save your{' '}
                    <strong className="font-medium text-[#141413]">Instagram Access Token</strong>{' '}
                    as a GitHub Actions secret named{' '}
                    <code className="rounded bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-xs text-[#141413]">
                      INSTAGRAM_ACCESS_TOKEN
                    </code>
                    .
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-medium tabular-nums text-[#141413] pt-0.5">
                    02.
                  </span>
                  <span>
                    Upload dish photos and write your review right in this UI, optionally queue the
                    visit for Instagram, and click{' '}
                    <strong className="font-medium text-[#141413]">Commit to GitHub</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-medium tabular-nums text-[#141413] pt-0.5">
                    03.
                  </span>
                  <span>
                    The commit deploys your updated static site to GitHub Pages and publishes any
                    queued posts to{' '}
                    <span className="font-medium text-[#141413]">@howard.eats.food</span>, then
                    commits the live Instagram permalink back to the repo.
                  </span>
                </li>
              </ol>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE4] pt-4 text-xs text-[#57554F]">
                <span>
                  Workflow:{' '}
                  <code className="font-mono text-[#141413]">publish-instagram.yml</code>
                </span>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 font-medium text-[#57554F] hover:text-[#141413] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reload bundled JSON
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span>Discard unsaved edits?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetToRepo();
                        setConfirmReset(false);
                      }}
                      className="rounded bg-[#141413] px-2.5 py-1 font-medium text-white cursor-pointer"
                    >
                      Reload
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded border border-[#DCD8CE] px-2.5 py-1 text-[#141413] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Caption Defaults */}
            <div className="rounded-xl border border-[#E6E4DD] bg-white p-6">
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#57554F]" aria-hidden="true" />
                <h3 className="font-serif text-lg font-medium text-[#141413]">
                  Caption &amp; Queue Defaults
                </h3>
              </div>

              <div className="mt-5 space-y-4">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div>
                    <span className="block text-sm font-medium text-[#141413]">
                      Auto-queue new visits with public photo URLs
                    </span>
                    <span className="block text-xs text-[#57554F]">
                      Pre-checks <code className="font-mono">publishToInstagram: true</code> when
                      adding a new restaurant.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoPublishOnSave}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        autoPublishOnSave: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-[#C83E2B] cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-1 gap-4 border-t border-[#EFECE4] pt-4 sm:grid-cols-2">
                  <label className="flex items-center gap-2.5 text-sm text-[#141413] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.includeRatingInCaption}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          includeRatingInCaption: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#C83E2B] cursor-pointer"
                    />
                    Include rating in caption
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#141413] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.includeDateInCaption}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          includeDateInCaption: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#C83E2B] cursor-pointer"
                    />
                    Include visit date in caption
                  </label>
                </div>

                <div className="border-t border-[#EFECE4] pt-4">
                  <label
                    htmlFor="default-hashtags"
                    className="block text-xs font-medium text-[#141413]"
                  >
                    Default Hashtags
                  </label>
                  <input
                    id="default-hashtags"
                    type="text"
                    value={settings.defaultHashtags}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        defaultHashtags: e.target.value,
                      })
                    }
                    placeholder="#howardeatsfood #finedining #seattlefood"
                    className="mt-1.5 w-full rounded-md border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Queued for next push & Published Log */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-xl border border-[#E6E4DD] bg-white p-6">
              <div className="flex items-baseline justify-between">
                <h3 className="font-serif text-lg font-medium text-[#141413]">
                  Queued for Next Git Push
                </h3>
                <span className="font-mono text-xs tabular-nums text-[#C83E2B] font-medium">
                  {queuedRestaurants.length} queued
                </span>
              </div>
              <p className="mt-1 text-xs text-[#57554F]">
                Entries marked <code className="font-mono">publishToInstagram: true</code> will post
                to @howard.eats.food when pushed to GitHub.
              </p>

              {queuedRestaurants.length === 0 ? (
                <p className="mt-4 border-t border-[#EFECE4] pt-4 text-sm text-[#57554F]">
                  No restaurants queued right now. Open any restaurant’s{' '}
                  <strong className="font-medium text-[#141413]">Publish to IG</strong> tab or pick
                  one below.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-[#EFECE4] border-t border-[#EFECE4]">
                  {queuedRestaurants.map((restaurant) => {
                    const hasLocalOnly = restaurant.photos.some(
                      (p) => !isGitHubPublishableUrl(p.url),
                    );
                    return (
                      <li
                        key={restaurant.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[#141413]">
                            <Clock
                              className="h-3.5 w-3.5 shrink-0 text-[#C83E2B]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{restaurant.name}</span>
                          </p>
                          <p className="text-xs text-[#57554F]">
                            {restaurant.photos.length}{' '}
                            {restaurant.photos.length === 1 ? 'photo' : 'photos'}
                            {hasLocalOnly && ' · Uploads to public/photos/ on commit'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenRestaurantForPublish(restaurant)}
                            className="text-xs font-medium text-[#141413] hover:text-[#C83E2B] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleQueue(restaurant, false)}
                            className="rounded-md border border-[#DCD8CE] px-2.5 py-1 text-xs text-[#57554F] hover:text-[#141413] cursor-pointer"
                          >
                            Unqueue
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {readyToQueue.length > 0 && (
                <div className="mt-5 border-t border-[#EFECE4] pt-4">
                  <p className="text-xs font-medium text-[#57554F]">
                    Photographed &amp; Unpublished
                  </p>
                  <ul className="mt-2 divide-y divide-[#EFECE4]">
                    {readyToQueue.slice(0, 5).map((restaurant) => (
                      <li
                        key={restaurant.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#141413]">
                            {restaurant.name}
                            {restaurant.michelinStars > 0 && (
                              <span className="ml-1 text-[#C83E2B]">*</span>
                            )}
                          </p>
                          <p className="text-xs text-[#57554F]">
                            {restaurant.city} ·{' '}
                            <span className="font-mono tabular-nums">
                              {restaurant.photos.length}{' '}
                              {restaurant.photos.length === 1 ? 'photo' : 'photos'}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenRestaurantForPublish(restaurant)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md border border-[#DCD8CE] bg-white px-3 py-1 text-xs font-medium text-[#141413] whitespace-nowrap transition-colors hover:border-[#141413] hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          Prepare Post
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E6E4DD] bg-white p-6">
              <div className="flex items-baseline justify-between">
                <h3 className="font-serif text-lg font-medium text-[#141413]">
                  Published Log
                </h3>
                <span className="font-mono text-xs tabular-nums text-[#57554F]">
                  {publishedPosts.length} live
                </span>
              </div>

              {publishedPosts.length === 0 ? (
                <p className="mt-4 border-t border-[#EFECE4] pt-4 text-sm text-[#57554F]">
                  Once GitHub Actions publishes a queued restaurant, the live Instagram permalink is
                  committed back to <code className="font-mono text-xs">restaurants.json</code> and
                  appears here.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-[#EFECE4] border-t border-[#EFECE4]">
                  {publishedPosts.map(({ restaurant, post }) => (
                    <li
                      key={post.mediaId}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[#141413]">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-[#1F6A4A]"
                            aria-hidden="true"
                          />
                          <span className="truncate">{restaurant.name}</span>
                        </p>
                        <p className="text-xs text-[#57554F]">
                          @{post.username} ·{' '}
                          {post.mediaType === 'CAROUSEL'
                            ? `${post.photoCount} photos`
                            : 'Single photo'}{' '}
                          ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatVisitDate(post.publishedAt.slice(0, 10))}
                          </span>
                        </p>
                      </div>
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#C83E2B] hover:underline whitespace-nowrap"
                      >
                        View
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
