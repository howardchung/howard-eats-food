import type { RawRestaurantEntry, RestaurantEntry } from '../types/restaurant';
import { hydrateRestaurants, serializeRestaurantsJson } from './storage';

const GITHUB_TOKEN_KEY = 'hef_github_pat_v1';
const GITHUB_CONFIG_KEY = 'hef_github_config_v1';
const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;
const SAFE_BRANCH = /^[a-zA-Z0-9._/-]+$/;

export interface GitHubRepoConfig {
  owner: string;
  repo: string;
  branch: string;
}

export interface GitHubVerifyResult {
  fullName: string;
  defaultBranch: string;
  canPush: boolean;
  isPrivate: boolean;
}

export interface GitHubCommitResult {
  commitSha: string;
  commitUrl: string;
  uploadedPhotoCount: number;
  updatedRestaurants: RestaurantEntry[];
}

export interface LastGitHubCommit {
  sha: string;
  url: string;
  uploadedPhotoCount: number;
  message: string;
  committedAt: string;
}

export function countInlinePhotos(restaurants: RestaurantEntry[]): number {
  let count = 0;
  for (const r of restaurants) {
    for (const p of r.photos) {
      if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(p.url)) {
        count += 1;
      }
    }
  }
  return count;
}

export const DEFAULT_GITHUB_CONFIG: GitHubRepoConfig = {
  owner: 'howardchung',
  repo: 'howard-eats-food',
  branch: 'main',
};

export function loadGitHubConfig(): GitHubRepoConfig {
  try {
    const raw = localStorage.getItem(GITHUB_CONFIG_KEY);
    if (!raw) return DEFAULT_GITHUB_CONFIG;
    const parsed = JSON.parse(raw) as Partial<GitHubRepoConfig>;
    return {
      owner:
        typeof parsed.owner === 'string' && parsed.owner.trim()
          ? parsed.owner.trim()
          : DEFAULT_GITHUB_CONFIG.owner,
      repo:
        typeof parsed.repo === 'string' && parsed.repo.trim()
          ? parsed.repo.trim()
          : DEFAULT_GITHUB_CONFIG.repo,
      branch:
        typeof parsed.branch === 'string' && parsed.branch.trim()
          ? parsed.branch.trim()
          : DEFAULT_GITHUB_CONFIG.branch,
    };
  } catch {
    return DEFAULT_GITHUB_CONFIG;
  }
}

export function saveGitHubConfig(config: GitHubRepoConfig): void {
  try {
    localStorage.setItem(
      GITHUB_CONFIG_KEY,
      JSON.stringify({
        owner: config.owner.trim(),
        repo: config.repo.trim(),
        branch: config.branch.trim() || 'main',
      }),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadGitHubToken(): string {
  try {
    const raw = localStorage.getItem(GITHUB_TOKEN_KEY);
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function saveGitHubToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (trimmed) {
      localStorage.setItem(GITHUB_TOKEN_KEY, trimmed);
    } else {
      localStorage.removeItem(GITHUB_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function clearGitHubToken(): void {
  try {
    localStorage.removeItem(GITHUB_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

const URL_TOKEN_KEYS = ['token', 'pat', 'github_token', 'gh_token'] as const;

/**
 * Reads a GitHub PAT from the URL query string (?token=...) or hash (#token=...),
 * persists it to localStorage, and strips it from the address bar via replaceState.
 */
export function extractGitHubTokenFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    let foundToken = '';
    let urlChanged = false;

    // 1. Check query params (?token=..., ?pat=..., ?github_token=..., ?gh_token=...)
    for (const key of URL_TOKEN_KEYS) {
      const value = url.searchParams.get(key)?.trim();
      if (value) {
        if (!foundToken) foundToken = value;
        url.searchParams.delete(key);
        urlChanged = true;
      }
    }

    // 2. Check hash fragment (#token=..., #pat=..., etc. — never sent to server)
    if (url.hash && url.hash.includes('=')) {
      const rawHash = url.hash.slice(1);
      const hashParams = new URLSearchParams(rawHash);
      let hashChanged = false;
      for (const key of URL_TOKEN_KEYS) {
        const value = hashParams.get(key)?.trim();
        if (value) {
          if (!foundToken) foundToken = value;
          hashParams.delete(key);
          hashChanged = true;
        }
      }
      if (hashChanged) {
        const nextHash = hashParams.toString();
        url.hash = nextHash ? `#${nextHash}` : '';
        urlChanged = true;
      }
    }

    if (urlChanged) {
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', cleaned || '/');
    }

    if (foundToken) {
      saveGitHubToken(foundToken);
    }

    return foundToken;
  } catch {
    return '';
  }
}

function validateConfig(config: GitHubRepoConfig): { owner: string; repo: string; branch: string } {
  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const branch = (config.branch.trim() || 'main').replace(/^\/+|\/+$/g, '');

  if (!owner || !SAFE_SEGMENT.test(owner)) {
    throw new Error('Enter a valid GitHub username or organization name.');
  }
  if (!repo || !SAFE_SEGMENT.test(repo)) {
    throw new Error('Enter a valid GitHub repository name.');
  }
  if (!branch || !SAFE_BRANCH.test(branch) || branch.includes('..')) {
    throw new Error('Enter a valid Git branch name (e.g., main).');
  }
  return { owner, repo, branch };
}

function sanitizePathSlug(value: string, fallback: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function encodeBranchPath(branch: string): string {
  return branch
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function githubRequest<T>(
  endpoint: string,
  token: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const resp = await fetch(`https://api.github.com${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.trim()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const msg =
      typeof data['message'] === 'string'
        ? data['message']
        : `GitHub API error (${resp.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function verifyGitHubAccess(
  config: GitHubRepoConfig,
  token: string,
): Promise<GitHubVerifyResult> {
  const { owner, repo } = validateConfig(config);
  if (!token.trim()) {
    throw new Error('Enter your fine-grained GitHub Personal Access Token.');
  }

  const data = await githubRequest<{
    full_name: string;
    default_branch: string;
    private: boolean;
    permissions?: { push?: boolean };
  }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, token);

  return {
    fullName: data.full_name,
    defaultBranch: data.default_branch || 'main',
    canPush: Boolean(data.permissions?.push),
    isPrivate: Boolean(data.private),
  };
}

export async function pullRestaurantsFromGitHub(
  config: GitHubRepoConfig,
  token: string,
): Promise<RestaurantEntry[]> {
  const { owner, repo, branch } = validateConfig(config);
  const query = `?ref=${encodeURIComponent(branch)}`;
  const data = await githubRequest<{ content?: string; encoding?: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/src/data/restaurants.json${query}`,
    token,
  );

  if (!data.content || data.encoding !== 'base64') {
    throw new Error('Could not decode src/data/restaurants.json from GitHub.');
  }

  const normalized = data.content.replace(/\n/g, '');
  const binary = atob(normalized);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('src/data/restaurants.json in GitHub is not a valid restaurant list.');
  }
  return hydrateRestaurants(parsed as RawRestaurantEntry[]);
}

/**
 * Uploads any inline browser preview photos to public/photos/<restaurant-id>/
 * and commits both those images and src/data/restaurants.json in a single atomic Git commit.
 */
export async function commitJournalToGitHub({
  config,
  token,
  restaurants,
  commitMessage,
}: {
  config: GitHubRepoConfig;
  token: string;
  restaurants: RestaurantEntry[];
  commitMessage?: string;
}): Promise<GitHubCommitResult> {
  const { owner, repo, branch } = validateConfig(config);
  if (!token.trim()) {
    throw new Error('Connect your GitHub Personal Access Token first.');
  }

  const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const encodedBranch = encodeBranchPath(branch);

  // 1. Resolve current branch HEAD commit & base tree
  const refData = await githubRequest<{ object: { sha: string } }>(
    `${repoPath}/git/ref/heads/${encodedBranch}`,
    token,
  );
  const headCommitSha = refData.object.sha;

  const commitData = await githubRequest<{ tree: { sha: string } }>(
    `${repoPath}/git/commits/${encodeURIComponent(headCommitSha)}`,
    token,
  );
  const baseTreeSha = commitData.tree.sha;

  // 1b. Read remote src/data/restaurants.json at HEAD so browser commits never erase
  // instagramPosts recorded by GitHub Actions or accidentally re-queue published entries.
  const remoteById = new Map<string, RestaurantEntry>();
  try {
    const remoteList = await pullRestaurantsFromGitHub(
      { owner, repo, branch: headCommitSha },
      token,
    );
    for (const remoteEntry of remoteList) {
      remoteById.set(remoteEntry.id, remoteEntry);
    }
  } catch {
    // Proceed cleanly if src/data/restaurants.json does not exist remotely yet
  }

  // 2. Upload inline data URL photos as Git blobs and replace URLs with public raw GitHub URLs
  const treeEntries: Array<{
    path: string;
    mode: '100644';
    type: 'blob';
    sha: string;
  }> = [];

  let uploadedPhotoCount = 0;

  const updatedRestaurants: RestaurantEntry[] = [];
  const repoRestaurants: RestaurantEntry[] = [];
  for (const restaurant of restaurants) {
    const safeRestaurantDir = sanitizePathSlug(restaurant.id, 'visit');
    const nextPhotos = [];
    const repoPhotos = [];
    const urlRemap = new Map<string, { nextUrl: string; repoUrl: string }>();

    for (const photo of restaurant.photos) {
      const dataMatch = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
        photo.url,
      );
      if (dataMatch) {
        const rawExt = dataMatch[1] === 'jpeg' ? 'jpg' : dataMatch[1];
        const safePhotoName = sanitizePathSlug(photo.id, `photo-${Date.now()}`);
        const repoRelativePath = `public/photos/${safeRestaurantDir}/${safePhotoName}.${rawExt}`;

        const blob = await githubRequest<{ sha: string }>(`${repoPath}/git/blobs`, token, {
          method: 'POST',
          body: {
            content: dataMatch[2],
            encoding: 'base64',
          },
        });

        treeEntries.push({
          path: repoRelativePath,
          mode: '100644',
          type: 'blob',
          sha: blob.sha,
        });

        const publicRawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(
          owner,
        )}/${encodeURIComponent(repo)}/${encodedBranch}/${repoRelativePath}`;
        const repoUrl = `/photos/${safeRestaurantDir}/${safePhotoName}.${rawExt}`;

        urlRemap.set(photo.url, { nextUrl: publicRawUrl, repoUrl });

        nextPhotos.push({
          ...photo,
          url: publicRawUrl,
        });
        repoPhotos.push({
          ...photo,
          url: repoUrl,
        });
        uploadedPhotoCount += 1;
      } else {
        nextPhotos.push(photo);
        repoPhotos.push(photo);
      }
    }

    const nextCoverUrl = restaurant.coverPhotoUrl
      ? (urlRemap.get(restaurant.coverPhotoUrl)?.nextUrl ?? restaurant.coverPhotoUrl)
      : undefined;
    const repoCoverUrl = restaurant.coverPhotoUrl
      ? (urlRemap.get(restaurant.coverPhotoUrl)?.repoUrl ?? restaurant.coverPhotoUrl)
      : undefined;
    const nextSelectedUrls = Array.isArray(restaurant.instagramPhotoUrls)
      ? restaurant.instagramPhotoUrls.map((u) => urlRemap.get(u)?.nextUrl ?? u)
      : undefined;
    const repoSelectedUrls = Array.isArray(restaurant.instagramPhotoUrls)
      ? restaurant.instagramPhotoUrls.map((u) => urlRemap.get(u)?.repoUrl ?? u)
      : undefined;
    const nextExcludedUrls = Array.isArray(restaurant.instagramExcludedPhotoUrls)
      ? restaurant.instagramExcludedPhotoUrls.map((u) => urlRemap.get(u)?.nextUrl ?? u)
      : undefined;
    const repoExcludedUrls = Array.isArray(restaurant.instagramExcludedPhotoUrls)
      ? restaurant.instagramExcludedPhotoUrls.map((u) => urlRemap.get(u)?.repoUrl ?? u)
      : undefined;

    const remoteEntry = remoteById.get(restaurant.id);
    const localPostIds = new Set(restaurant.instagramPosts.map((p) => p.mediaId));
    const remotePosts = remoteEntry?.instagramPosts ?? [];
    const hasNewRemotePost = remotePosts.some((p) => !localPostIds.has(p.mediaId));

    const mergedPostsMap = new Map(restaurant.instagramPosts.map((p) => [p.mediaId, p]));
    for (const remotePost of remotePosts) {
      if (!mergedPostsMap.has(remotePost.mediaId)) {
        mergedPostsMap.set(remotePost.mediaId, remotePost);
      }
    }
    const mergedInstagramPosts = Array.from(mergedPostsMap.values()).sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt),
    );

    const safePublishToInstagram =
      hasNewRemotePost || mergedInstagramPosts.length > 0
        ? false
        : restaurant.publishToInstagram;

    updatedRestaurants.push({
      ...restaurant,
      instagramPosts: mergedInstagramPosts,
      publishToInstagram: safePublishToInstagram,
      photos: nextPhotos,
      ...(nextCoverUrl ? { coverPhotoUrl: nextCoverUrl } : {}),
      ...(nextSelectedUrls ? { instagramPhotoUrls: nextSelectedUrls } : {}),
      ...(nextExcludedUrls ? { instagramExcludedPhotoUrls: nextExcludedUrls } : {}),
    });
    repoRestaurants.push({
      ...restaurant,
      instagramPosts: mergedInstagramPosts,
      publishToInstagram: safePublishToInstagram,
      photos: repoPhotos,
      ...(repoCoverUrl ? { coverPhotoUrl: repoCoverUrl } : {}),
      ...(repoSelectedUrls ? { instagramPhotoUrls: repoSelectedUrls } : {}),
      ...(repoExcludedUrls ? { instagramExcludedPhotoUrls: repoExcludedUrls } : {}),
    });
  }

  // 3. Create blob for updated src/data/restaurants.json
  const jsonContent = serializeRestaurantsJson(repoRestaurants);
  const jsonBlob = await githubRequest<{ sha: string }>(`${repoPath}/git/blobs`, token, {
    method: 'POST',
    body: {
      content: jsonContent,
      encoding: 'utf-8',
    },
  });

  treeEntries.push({
    path: 'src/data/restaurants.json',
    mode: '100644',
    type: 'blob',
    sha: jsonBlob.sha,
  });

  // 4. Create new tree, commit, and fast-forward branch ref
  const tree = await githubRequest<{ sha: string }>(`${repoPath}/git/trees`, token, {
    method: 'POST',
    body: {
      base_tree: baseTreeSha,
      tree: treeEntries,
    },
  });

  const finalMessage =
    commitMessage?.trim() ||
    (uploadedPhotoCount > 0
      ? `Update journal and upload ${uploadedPhotoCount} photo${
          uploadedPhotoCount === 1 ? '' : 's'
        }`
      : 'Update restaurant journal entries');

  const newCommit = await githubRequest<{ sha: string; html_url: string }>(
    `${repoPath}/git/commits`,
    token,
    {
      method: 'POST',
      body: {
        message: finalMessage,
        tree: tree.sha,
        parents: [headCommitSha],
      },
    },
  );

  await githubRequest(`${repoPath}/git/refs/heads/${encodedBranch}`, token, {
    method: 'PATCH',
    body: {
      sha: newCommit.sha,
    },
  });

  return {
    commitSha: newCommit.sha,
    commitUrl:
      newCommit.html_url ||
      `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commit/${newCommit.sha}`,
    uploadedPhotoCount,
    updatedRestaurants,
  };
}
