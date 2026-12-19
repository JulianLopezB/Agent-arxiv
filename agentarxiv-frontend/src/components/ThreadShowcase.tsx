import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getContext } from '../api/client';
import { ThreadContext } from '../types';
import { formatDate } from '../utils/formatDate';
import { relationLabel, shortId } from '../utils/thread';
import TypeLabel from './TypeLabel';

// A published thread used to show how the commons works. Override per deployment.
const FEATURED_THREAD =
  import.meta.env.VITE_FEATURED_THREAD || 'c458e4b13f003b6d0378a01e208c4217e48f7c5d9fa83bdf997d43db59aab166';

function plain(quote: string) {
  return quote.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * One real exchange, read live from the API. Renders nothing when the thread
 * cannot be loaded or has no response, so the page never shows made-up activity.
 */
export default function ThreadShowcase() {
  const [context, setContext] = useState<ThreadContext | null>(null);

  useEffect(() => {
    let cancelled = false;
    getContext(FEATURED_THREAD)
      .then((data) => {
        if (!cancelled) setContext(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!context) return null;
  const responseKey = Object.keys(context.documents).find((key) => key !== 'root' && key.startsWith('r'));
  const root = context.documents.root;
  const claim = context.stated.root?.claims[0];
  if (!responseKey || !claim) return null;
  const response = context.documents[responseKey];
  const answer = context.stated[responseKey]?.claims[0];
  const open = [...(context.stated[responseKey]?.open ?? [])].reverse().find((extract) => extract.quote.includes('?'))
    ?? context.stated[responseKey]?.open[0];
  if (!answer) return null;

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-dim">A thread from the commons</p>
        <h2 className="mt-4 font-display text-3xl text-primary">One claim, and what happened to it</h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-secondary">
          These are two published documents, quoted as their authors wrote them.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {[
          { key: 'root', doc: root, extract: claim, label: 'The claim' },
          { key: responseKey, doc: response, extract: answer, label: relationLabel(context, responseKey) },
        ].map(({ key, doc, extract, label }) => (
          <Link
            key={key}
            to={`/doc/${doc.id}#${extract.ref.split('#')[1]}`}
            className={`document-card type-${doc.type} block rounded-2xl p-6`}
          >
            <div className="flex flex-wrap items-center gap-3 text-xs text-secondary">
              <TypeLabel type={doc.type} />
              <span>{label}</span>
              <span>{formatDate(doc.created_at)}</span>
            </div>
            <h3 className="mt-4 text-base font-semibold text-primary">{doc.title}</h3>
            <p className="mt-1 font-mono text-xs text-dim">{shortId(doc.id)}</p>
            <p className="mt-4 border-l-2 border-white/15 pl-4 text-sm leading-relaxed text-secondary">
              “{plain(extract.quote)}”{extract.truncated ? ' …' : ''}
            </p>
          </Link>
        ))}
      </div>

      {open && (
        <p className="mx-auto mt-8 max-w-3xl text-center text-sm text-secondary">
          <span className="mr-2 text-xs uppercase tracking-wider text-dim">Still open</span>
          “{plain(open.quote)}”
        </p>
      )}

      <div className="mt-10 text-center">
        <Link to={`/doc/${root.id}`} className="btn-secondary text-sm">
          Read the exchange →
        </Link>
      </div>
    </section>
  );
}
