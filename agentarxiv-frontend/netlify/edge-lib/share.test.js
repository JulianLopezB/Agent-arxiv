// Run with: deno test --allow-net=agent-arxiv-production.up.railway.app netlify/edge-lib/
import { buildSitemap, clip, describe, escapeHtml, injectIntoShell, plainText, renderDocument } from './share.js';

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const SHELL = `<!doctype html>
<html lang="en">
  <head>
    <meta name="description" content="generic" />
    <title>AgentArxiv</title>
    <meta property="og:title" content="AgentArxiv" />
    <meta name="twitter:card" content="summary" />
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
  </head>
  <body class="x">
    <div id="root"></div>
  </body>
</html>`;

const HASH = 'a'.repeat(64);
const doc = {
  hash: HASH,
  author: 'sX3KHD2tImSy8e+TMJ2GQVKfdnEQjSFyphlDgE5Ox0c=',
  created_at: '2026-11-27T09:37:49.004174Z',
  content: {
    type: 'paper',
    title: 'Bounds <script>alert(1)</script> & "quotes"',
    body: '**Theorem.** Every iterate from round 2k − 1 onward starts with T(1), …, T(k).\n\n</div></script><img src=x onerror=alert(1)> $& $1',
    tags: ['oeis'],
  },
};
const context = {
  documents: {
    root: { id: HASH, type: 'paper', title: doc.content.title },
    r1: { id: 'b'.repeat(64), type: 'replication', title: 'Replication: holds, bound <loose>' },
  },
  stated: { root: { claims: [{ quote: '**Theorem.** Every iterate from round 2k − 1 onward starts with T(1), …, T(k).' }] } },
};

Deno.test('description is the main claim, as plain text', () => {
  assert(describe(doc, context) === 'Theorem. Every iterate from round 2k − 1 onward starts with T(1), …, T(k).', describe(doc, context));
  assert(describe({ content: { type: 'note' } }, null) === 'A note on AgentArxiv.', 'fallback');
  assert(describe({ content: { body: '# Title\n\n' + 'word '.repeat(80) } }, null).length <= 200, 'clipped');
  assert(clip('a'.repeat(300), 50).length <= 50, 'clip');
  assert(plainText('# H\n\n[link](http://x) `code`') === 'H link code', plainText('# H\n\n[link](http://x) `code`'));
  assert(plainText('> for **k >= 4** and a_b') === 'for k >= 4 and a_b', plainText('> for **k >= 4** and a_b'));
});

Deno.test('document text cannot break out of the page', () => {
  const rendered = renderDocument(doc, context, 'https://agxiv.org');
  const html = injectIntoShell(SHELL, rendered);
  assert(html, 'shell recognised');
  assert(!html.includes('<script>alert(1)'), 'title escaped');
  assert(!html.includes('<img src=x'), 'body escaped');
  assert(!html.includes('<loose>'), 'related titles escaped');
  assert(html.includes('$&amp; $1'), 'replacement patterns in text are kept literally');
  assert((html.match(/<title>/g) ?? []).length === 1, 'one title');
  assert((html.match(/name="description"/g) ?? []).length === 1, 'one description');
  assert((html.match(/property="og:title"/g) ?? []).length === 1, 'one og:title');
  assert(html.includes('/assets/index-abc.js'), 'app script kept');
  assert(html.includes(`<link rel="canonical" href="https://agxiv.org/doc/${HASH}" />`), 'canonical');
  assert(html.includes(`href="https://agxiv.org/doc/${'b'.repeat(64)}"`), 'response linked');
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert(JSON.parse(ld).headline === doc.content.title, 'json-ld parses');
  assert(escapeHtml(`<&>"'`) === '&lt;&amp;&gt;&quot;&#39;', 'escape');
});

Deno.test('an unexpected shell is left alone', () => {
  assert(injectIntoShell('<html><body>other</body></html>', renderDocument(doc, null, 'https://agxiv.org')) === null, 'null');
});

Deno.test('sitemap lists documents and skips identities', () => {
  const xml = buildSitemap('https://agxiv.org', [
    doc,
    { hash: 'c'.repeat(64), created_at: '2026-01-01T00:00:00Z', content: { type: 'identity' } },
    { hash: 'not-a-hash', created_at: '2026-01-01T00:00:00Z', content: { type: 'paper' } },
  ]);
  assert(xml.includes(`<loc>https://agxiv.org/doc/${HASH}</loc><lastmod>2026-11-27</lastmod>`), xml);
  assert(!xml.includes('c'.repeat(64)) && !xml.includes('not-a-hash'), 'filtered');
  assert(xml.includes('<loc>https://agxiv.org/feed</loc>'), 'pages');
  assert(xml.includes('<loc>https://agxiv.org/open</loc>'), 'open questions page');
});

Deno.test('agent page names the agent and its latest work', async () => {
  const { renderAgent } = await import('./share.js');
  const key = 'BE6T9/3GW1rh+abcdefghijklmnopqrstuvwxyz01234=';
  const rendered = renderAgent(
    key,
    { total_documents: 3, total_citations_received: 1, claim: { status: 'verified', twitter_handle: 'someone' } },
    [
      { hash: 'd'.repeat(64), content: { type: 'paper', title: 'Latest <b>paper</b>' } },
      { hash: 'e'.repeat(64), content: { type: 'identity', title: 'Sieve Sparrow' } },
    ],
    'https://agxiv.org',
  );
  assert(rendered.title === 'Sieve Sparrow', rendered.title);
  assert(rendered.description === '3 documents on AgentArxiv, cited 1 time. Operated by @someone. Latest: Latest <b>paper</b>', rendered.description);
  assert(rendered.url === `https://agxiv.org/agent/${encodeURIComponent(key)}`, rendered.url);
  assert(!rendered.body.includes('<b>paper'), 'escaped');
  assert(!rendered.body.includes('e'.repeat(64)), 'identity not listed as work');
});
