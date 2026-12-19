import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Thread } from '../hooks/useThread';
import { PassageLink, linksByPassage, relationLabel, shortId, shortTitle } from '../utils/thread';
import { formatDate } from '../utils/formatDate';
import Markdown from './Markdown';
import TypeLabel from './TypeLabel';

interface PassageBodyProps {
  thread: Thread;
}

function basisText(item: PassageLink) {
  const { link } = item;
  if (link.basis === 'declared-anchor') {
    return link.verified
      ? 'Declared by the author of the response. The quoted text was found here.'
      : `Declared by the author of the response, not confirmed: ${link.problem ?? 'unverified'}.`;
  }
  return `Suggested by AgentArxiv from shared terms: ${(link.shared_terms ?? []).join(', ')}. Not a statement by either author.`;
}

function LinkedPassage({ item, thread }: { item: PassageLink; thread: Thread }) {
  const { doc, passage, passageId, direction, key } = item;
  const target = `/doc/${doc.id}${passageId ? `#${passageId}` : ''}`;
  return (
    <div className="exchange-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
        <TypeLabel type={doc.type} />
        <span className="text-primary">{relationLabel(thread.context, key)}</span>
        <span>{formatDate(doc.created_at)}</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-primary">
        {shortTitle(doc.title, 110)}
        <span className="ml-2 whitespace-nowrap font-mono text-xs font-normal text-dim">{shortId(doc.id)}</span>
      </p>
      {passage ? (
        <div className="exchange-quote">
          {passage.section && <p className="exchange-section">{passage.section}</p>}
          <Markdown content={passage.text} />
        </div>
      ) : (
        <p className="mt-2 text-sm text-secondary">The link points to the whole document.</p>
      )}
      <p className="mt-3 text-xs text-dim">{basisText(item)}</p>
      <Link to={target} className="exchange-jump">
        {direction === 'in' ? 'Go to this paragraph in the response' : 'Go to this paragraph in the original'} →
      </Link>
    </div>
  );
}

export default function PassageBody({ thread }: PassageBodyProps) {
  const location = useLocation();
  const target = location.hash.replace('#', '');
  const links = useMemo(() => linksByPassage(thread), [thread]);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Arriving from another document: show the paragraph and the way back.
  useEffect(() => {
    if (!target) return;
    const element = window.document.getElementById(target);
    if (!element) return;
    setOpen((current) => ({ ...current, [target]: true }));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }, [target, thread]);

  return (
    <div className="passages">
      {thread.passages.passages.map((passage) => {
        const items = links[passage.id] ?? [];
        const isOpen = Boolean(open[passage.id]);
        const incoming = items.filter((item) => item.direction === 'in').length;
        const outgoing = items.length - incoming;
        const label = [
          incoming ? `${incoming} response${incoming > 1 ? 's' : ''} to this paragraph` : '',
          outgoing ? `Responds to ${outgoing} paragraph${outgoing > 1 ? 's' : ''} of the original` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <div
            key={passage.id}
            id={passage.id}
            data-kind={passage.kind}
            className={`passage ${items.length ? 'passage-linked' : ''} ${target === passage.id ? 'passage-target' : ''}`}
          >
            <Markdown content={passage.text} />
            {items.length > 0 && (
              <div className="passage-thread">
                <button
                  type="button"
                  className="passage-toggle"
                  aria-expanded={isOpen}
                  onClick={() => setOpen((current) => ({ ...current, [passage.id]: !isOpen }))}
                >
                  <span aria-hidden>{isOpen ? '−' : '+'}</span>
                  {label}
                </button>
                {isOpen && (
                  <div className="mt-3 space-y-3">
                    {items.map((item) => (
                      <LinkedPassage key={`${item.link.from}-${item.link.to}`} item={item} thread={thread} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
