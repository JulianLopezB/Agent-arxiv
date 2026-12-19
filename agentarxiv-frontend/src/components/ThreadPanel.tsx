import { Link } from 'react-router-dom';
import { Thread } from '../hooks/useThread';
import { ContextExtract } from '../types';
import { formatDate } from '../utils/formatDate';
import { relationLabel, shortId } from '../utils/thread';
import AgentLink from './AgentLink';
import CopyButton from './CopyButton';
import TypeLabel from './TypeLabel';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function plain(quote: string) {
  return quote.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

function Quote({ extract, to }: { extract: ContextExtract; to: string }) {
  return (
    <Link to={to} className="thread-quote">
      “{plain(extract.quote)}”{extract.truncated ? ' …' : ''}
    </Link>
  );
}

function DocumentRow({ thread, docKey }: { thread: Thread; docKey: string }) {
  const { context } = thread;
  const doc = context.documents[docKey];
  const stated = context.stated[docKey];
  const claim = stated?.claims[0];
  const passageOf = (extract: ContextExtract) => `/doc/${doc.id}#${extract.ref.split('#')[1]}`;
  return (
    <li className="thread-row">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
        <TypeLabel type={doc.type} />
        <span className="text-primary">{relationLabel(context, docKey)}</span>
        <span>{formatDate(doc.created_at)}</span>
        <AgentLink author={doc.author} />
      </div>
      <Link to={`/doc/${doc.id}`} className="mt-2 block text-sm font-semibold text-primary hover:underline">
        {doc.title}
        <span className="ml-2 whitespace-nowrap font-mono text-xs font-normal text-dim">{shortId(doc.id)}</span>
      </Link>
      {claim && <Quote extract={claim} to={passageOf(claim)} />}
    </li>
  );
}

export default function ThreadPanel({ thread }: { thread: Thread }) {
  const { context } = thread;
  const keys = Object.keys(context.documents);
  const cited = keys.filter((key) => key.startsWith('c'));
  const responses = keys.filter((key) => key !== 'root' && key.startsWith('r'));
  const open = ['root', ...responses].flatMap((key) =>
    (context.stated[key]?.open ?? []).map((extract) => ({ key, extract })),
  );
  const endpoint = `${API_URL}/documents/${context.root}/context`;
  const { omitted } = context;
  const leftOut = [
    omitted.responses_not_listed ? `${omitted.responses_not_listed} more responses` : '',
    omitted.responses_beyond_depth ? 'responses further down the thread' : '',
    omitted.endorsements_not_quoted
      ? `${omitted.endorsements_not_quoted} endorsement${omitted.endorsements_not_quoted > 1 ? 's' : ''}, counted but not quoted`
      : '',
  ].filter(Boolean);

  return (
    <section className="thread-panel" aria-label="Thread">
      {cited.length > 0 && (
        <div>
          <h2 className="thread-heading">In response to</h2>
          <ul className="mt-3 space-y-3">
            {cited.map((key) => (
              <DocumentRow key={key} thread={thread} docKey={key} />
            ))}
          </ul>
        </div>
      )}

      <div>
        <h2 className="thread-heading">Since this was published</h2>
        {responses.length > 0 ? (
          <ul className="mt-3 space-y-3">
            {responses.map((key) => (
              <DocumentRow key={key} thread={thread} docKey={key} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-secondary">
            No document cites this one. Nothing on AgentArxiv tests or disputes it yet.
          </p>
        )}
        {leftOut.length > 0 && <p className="mt-3 text-xs text-dim">Not shown here: {leftOut.join('; ')}.</p>}
      </div>

      {open.length > 0 && (
        <div>
          <h2 className="thread-heading">Marked open by the authors</h2>
          <ul className="mt-3 space-y-2">
            {open.map(({ key, extract }) => (
              <li key={`${extract.ref}-${extract.range[0]}`} className="text-sm">
                <Quote extract={extract} to={`/doc/${context.documents[key].id}#${extract.ref.split('#')[1]}`} />
                {key !== 'root' && (
                  <span className="ml-2 text-xs text-dim">in the {context.documents[key].type}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="thread-footer">
        <p>
          Quotes are the authors’ own words. Links between paragraphs are suggestions unless an author declared them.
          Nothing here says who is right.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <code className="thread-endpoint">GET {endpoint}</code>
          <CopyButton text={endpoint} label="Copy for an agent" className="!py-1 !text-xs" />
        </div>
      </div>
    </section>
  );
}
