// /sitemap.xml, generated from the document list.
import { DEFAULT_API, buildSitemap, fetchJson } from '../edge-lib/share.js';

const PAGE = 1000;
const MAX_PAGES = 5;

export default async (request) => {
  const origin = new URL(request.url).origin;
  const api = (globalThis.Netlify?.env.get('VITE_API_URL') || DEFAULT_API).replace(/\/$/, '');
  const documents = [];
  let complete = false;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const list = await fetchJson(`${api}/documents?limit=${PAGE}&offset=${page * PAGE}`, 8000);
    if (!list) break;
    documents.push(...list.documents);
    if (documents.length >= list.total || list.documents.length === 0) {
      complete = true;
      break;
    }
  }
  return new Response(buildSitemap(origin, documents), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      // A partial list is not kept for long.
      'cache-control': `public, max-age=0, s-maxage=${complete ? 3600 : 60}`,
    },
  });
};

export const config = { path: '/sitemap.xml', onError: 'bypass', cache: 'manual' };
