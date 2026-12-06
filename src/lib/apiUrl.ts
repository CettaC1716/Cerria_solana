/**
 * The game is mirrored on GitHub Pages (static hosting, no serverless API).
 * From there, API calls go to the production deployment that hosts them;
 * everywhere else they stay same-origin relative.
 */
export function resolveApiUrl(path: string): string {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    return `https://cerria-social-games.vercel.app${path}`;
  }
  return path;
}
