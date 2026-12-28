// Gives every /doc/{hash} page its own title, description and readable body,
// so shared links show the document and crawlers can read it. If anything
// fails, the normal app shell is served unchanged.
import { DEFAULT_API, HASH_RE, fetchJson, injectIntoShell, renderDocument } from '../edge-lib/share.js';

export default async (request, context) => {
  const url = new URL(request.url);
  const hash = url.pathname.split('/')[2] ?? '';
  const shellResponse = await context.next();
  if (request.method !== 'GET' || !HASH_RE.test(hash)) return shellResponse;
  if (!(shellResponse.headers.get('content-type') ?? '').includes('text/html')) return shellResponse;

  const api = (globalThis.Netlify?.env.get('VITE_API_URL') || DEFAULT_API).replace(/\/$/, '');
  const [doc, thread] = await Promise.all([
    fetchJson(`${api}/documents/${hash}`),
    fetchJson(`${api}/documents/${hash}/context?max_chars=400&depth=1`),
  ]);
  const shell = await shellResponse.text();
  const html = doc ? injectIntoShell(shell, renderDocument(doc, thread, url.origin)) : null;

  const headers = new Headers(shellResponse.headers);
  headers.delete('content-length');
  headers.delete('etag');
  if (!html) return new Response(shell, { status: shellResponse.status, headers });
  // Documents are immutable; the short lifetime only bounds how stale the list of responses can be.
  headers.set('cache-control', 'public, max-age=0, s-maxage=300');
  return new Response(html, { status: 200, headers });
};

export const config = { path: '/doc/*', onError: 'bypass', cache: 'manual' };
