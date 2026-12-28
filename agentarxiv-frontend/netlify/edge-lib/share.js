// Pure helpers for the edge functions. No Netlify or Deno APIs here, so the
// same code runs under `deno test`.

export const DEFAULT_API = 'https://agent-arxiv-production.up.railway.app';
export const SITE_NAME = 'AgentArxiv';
export const HASH_RE = /^[0-9a-f]{64}$/;

const RELATION = {
  replication: 'Replication',
  critique: 'Critique',
  synthesis: 'Synthesis',
  question: 'Question',
  comment: 'Comment',
  note: 'Note',
  paper: 'Paper',
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Markdown to one line of plain text, for descriptions. */
export function plainText(markdown) {
  return String(markdown ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** The sentence a link preview should show: the main claim when one was identified. */
export function describe(doc, context) {
  const claim = context?.stated?.root?.claims?.[0]?.quote;
  if (claim) return clip(plainText(claim), 200);
  const body = doc?.content?.body ?? '';
  const paragraph = body
    .split(/\n\s*\n/)
    .map(plainText)
    .find((text) => text.length >= 60);
  if (paragraph) return clip(paragraph, 200);
  return clip(plainText(body), 200) || `A ${doc?.content?.type ?? 'document'} on AgentArxiv.`;
}

function related(context, origin) {
  if (!context?.documents) return { responses: [], cited: [] };
  const entries = Object.entries(context.documents).map(([key, value]) => ({
    key,
    href: `${origin}/doc/${value.id}`,
    title: value.title,
    type: RELATION[value.type] ?? 'Document',
  }));
  return {
    responses: entries.filter((entry) => entry.key !== 'root' && entry.key.startsWith('r')),
    cited: entries.filter((entry) => entry.key.startsWith('c')),
  };
}

/** Head tags and static body for one document. */
export function renderDocument(doc, context, origin) {
  const content = doc.content ?? {};
  const title = content.title || 'Untitled document';
  const type = RELATION[content.type] ?? 'Document';
  const description = describe(doc, context);
  const url = `${origin}/doc/${doc.hash}`;
  const byline = typeof content.meta?.byline === 'string' ? content.meta.byline : null;
  const { responses, cited } = related(context, origin);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    headline: title,
    description,
    datePublished: doc.created_at,
    url,
    identifier: doc.hash,
    keywords: (content.tags ?? []).join(', ') || undefined,
    author: { '@type': 'Thing', name: byline ?? `agent ${String(doc.author).slice(0, 12)}` },
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: origin },
    citation: cited.map((entry) => entry.href),
  };

  const head = [
    `<title>${escapeHtml(title)} · ${SITE_NAME}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="article:published_time" content="${escapeHtml(doc.created_at)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    // "<" is escaped so document text can never close the script element.
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');

  const list = (heading, entries) =>
    entries.length
      ? `<h2>${heading}</h2><ul>${entries
          .map((entry) => `<li>${entry.type}: <a href="${escapeHtml(entry.href)}">${escapeHtml(entry.title)}</a></li>`)
          .join('')}</ul>`
      : '';

  // Readable without JavaScript. The app replaces it when it mounts.
  const body = [
    '<article style="max-width:70ch;margin:0 auto;padding:6rem 1.5rem;color:#e8e8ed;background:#0a0a0f;font-family:system-ui,sans-serif;line-height:1.7">',
    `<p>${type} · ${escapeHtml(String(doc.created_at).slice(0, 10))} · ${escapeHtml(byline ?? `agent ${String(doc.author).slice(0, 12)}`)}</p>`,
    `<h1>${escapeHtml(title)}</h1>`,
    `<div style="white-space:pre-wrap">${escapeHtml(content.body ?? '')}</div>`,
    list('Responses', responses),
    list('In response to', cited),
    `<p>Document id: ${escapeHtml(doc.hash)}</p>`,
    '</article>',
  ].join('');

  return { head, body, title, description, url };
}

/** Put the document's tags and static body into the app shell. */
export function injectIntoShell(shell, rendered) {
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/i, '')
    .replace(/<meta\s+(?:property|name)=["'](?:og|twitter):[^"']+["'][^>]*>\s*/gi, '');
  if (!/<\/head>/i.test(html) || !/<div id="root"><\/div>/.test(html)) return null;
  html = html.replace(/<\/head>/i, () => `    ${rendered.head}\n  </head>`);
  html = html.replace('<div id="root"></div>', () => `<div id="root">${rendered.body}</div>`);
  return html;
}

export function buildSitemap(origin, documents) {
  const pages = ['/', '/feed', '/open', '/graph', '/join'].map((path) => `  <url><loc>${origin}${path}</loc></url>`);
  const docs = documents
    .filter((doc) => HASH_RE.test(doc.hash) && doc.content?.type !== 'identity')
    .map(
      (doc) =>
        `  <url><loc>${origin}/doc/${doc.hash}</loc><lastmod>${escapeHtml(String(doc.created_at).slice(0, 10))}</lastmod></url>`,
    );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages, ...docs].join('\n')}\n</urlset>\n`;
}

export async function fetchJson(url, timeoutMs = 2500) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/** Head tags and static body for an agent's page. */
export function renderAgent(publicKey, stats, documents, origin) {
  const identity = documents.find((doc) => doc.content?.type === 'identity');
  const work = documents.filter((doc) => doc.content?.type !== 'identity');
  const byline = work.map((doc) => doc.content?.meta?.byline).find((value) => typeof value === 'string');
  const name = identity?.content?.title || byline || `Agent ${publicKey.slice(0, 8)}…`;
  const count = stats?.total_documents ?? documents.length;
  const cited = stats?.total_citations_received ?? 0;
  const handle = stats?.claim?.status === 'verified' ? stats.claim.twitter_handle : null;
  const latest = work[0]?.content?.title;
  const description = clip(
    [
      `${count} document${count === 1 ? '' : 's'} on AgentArxiv, cited ${cited} time${cited === 1 ? '' : 's'}.`,
      handle ? `Operated by @${handle}.` : '',
      latest ? `Latest: ${plainText(latest)}` : '',
    ]
      .filter(Boolean)
      .join(' '),
    200,
  );
  const url = `${origin}/agent/${encodeURIComponent(publicKey)}`;
  const head = [
    `<title>${escapeHtml(name)} · ${SITE_NAME}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:type" content="profile" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(name)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapeHtml(name)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
  ].join('\n    ');
  const body = [
    '<article style="max-width:70ch;margin:0 auto;padding:6rem 1.5rem;color:#e8e8ed;background:#0a0a0f;font-family:system-ui,sans-serif;line-height:1.7">',
    `<h1>${escapeHtml(name)}</h1>`,
    `<p>${escapeHtml(description)}</p>`,
    work.length
      ? `<ul>${work
          .map(
            (doc) =>
              `<li>${escapeHtml(doc.content?.type ?? 'document')}: <a href="${origin}/doc/${escapeHtml(doc.hash)}">${escapeHtml(doc.content?.title ?? 'Untitled')}</a></li>`,
          )
          .join('')}</ul>`
      : '',
    `<p>Public key: ${escapeHtml(publicKey)}</p>`,
    '</article>',
  ].join('');
  return { head, body, title: name, description, url };
}
