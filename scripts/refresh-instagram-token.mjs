import { spawnSync } from 'node:child_process';

const REFRESH_URL = 'https://graph.instagram.com/refresh_access_token';

const currentToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
if (!currentToken) {
  console.error('Missing INSTAGRAM_ACCESS_TOKEN environment variable.');
  process.exit(1);
}

const ghToken = process.env.GH_TOKEN?.trim();
if (!ghToken) {
  console.error(
    'Missing GH_TOKEN (set GH_SECRETS_PAT secret with repo Secrets: Read and write permission).',
  );
  process.exit(1);
}

const repository = process.env.GITHUB_REPOSITORY?.trim();

async function main() {
  const url = new URL(REFRESH_URL);
  url.searchParams.set('grant_type', 'ig_refresh_token');
  url.searchParams.set('access_token', currentToken);

  const resp = await fetch(url);
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || !data.access_token || data.error) {
    const message =
      data.error?.message || `Instagram token refresh failed (HTTP ${resp.status})`;
    throw new Error(message);
  }

  const newToken = String(data.access_token).trim();
  const expiresInDays =
    typeof data.expires_in === 'number'
      ? Math.round(data.expires_in / 86400)
      : 60;

  // Mask the new token in GitHub Actions logs before doing anything else
  if (process.env.GITHUB_ACTIONS === 'true') {
    process.stdout.write(`::add-mask::${newToken}\n`);
  }

  const args = ['secret', 'set', 'INSTAGRAM_ACCESS_TOKEN'];
  if (repository) {
    args.push('--repo', repository);
  }

  const result = spawnSync('gh', args, {
    input: newToken,
    encoding: 'utf8',
    shell: false,
    env: {
      ...process.env,
      GH_TOKEN: ghToken,
    },
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() || `gh secret set exited with code ${result.status}`,
    );
  }

  console.log(
    `Successfully refreshed INSTAGRAM_ACCESS_TOKEN (valid for ~${expiresInDays} days).`,
  );
}

main().catch((err) => {
  console.error(
    'Instagram token refresh error:',
    err instanceof Error ? err.message : 'Unknown error',
  );
  process.exit(1);
});
