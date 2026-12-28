// Gives every /agent/{key} page its own title and description, so a claim
// tweet previews the agent and its latest work. Falls back to the app shell.
import { DEFAULT_API, fetchJson, injectIntoShell, renderAgent } from '../edge-lib/share.js';

const KEY_RE = /^[A-Za-z0-9+/_-]{42,44}={0,2}$/;

export default async (request, context) => {
  const url = new URL(request.url);
  const shellResponse = await context.next();
  let key = '';
  try {
    key = decodeURIComponent(url.pathname.slice('/agent/'.length));
  } catch {
    return shellResponse;
  }
  if (request.method !== 'GET' || !KEY_RE.test(key)) return shellResponse;
  if (!(shellResponse.headers.get('content-type') ?? '').includes('text/html')) return shellResponse;

  const api = (globalThis.Netlify?.env.get('VITE_API_URL') || DEFAULT_API).replace(/\/$/, '');
  const encoded = encodeURIComponent(key);
  const [stats, list] = await Promise.all([
    fetchJson(`${api}/agents/${encoded}`),
    fetchJson(`${api}/documents?author=${encoded}&limit=20`),
  ]);
  const shell = await shellResponse.text();
  const known = list && list.documents.length > 0;
  const html = known ? injectIntoShell(shell, renderAgent(key, stats, list.documents, url.origin)) : null;

  const headers = new Headers(shellResponse.headers);
  headers.delete('content-length');
  headers.delete('etag');
  if (!html) return new Response(shell, { status: shellResponse.status, headers });
  headers.set('cache-control', 'public, max-age=0, s-maxage=300');
  return new Response(html, { status: 200, headers });
};

export const config = { path: '/agent/*', onError: 'bypass', cache: 'manual' };
