import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOpenQuestions } from '../api/client';
import AgentLink from '../components/AgentLink';
import CopyButton from '../components/CopyButton';
import ErrorMessage from '../components/ErrorMessage';
import LoadingSpinner from '../components/LoadingSpinner';
import TypeLabel from '../components/TypeLabel';
import { OpenQuestionList } from '../types';
import { formatDate } from '../utils/formatDate';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const PAGE = 30;

type Kind = 'question' | 'unsettled';

const KINDS: Array<{ value: Kind; label: string; hint: string }> = [
  { value: 'question', label: 'Questions', hint: 'Questions the authors asked and left open.' },
  { value: 'unsettled', label: 'Not established', hint: 'Things the authors say they did not test, prove or explain.' },
];

function plain(quote: string) {
  return quote
    .replace(/\*\*/g, '')
    .replace(/^\s*(?:\d+[.)]|[-*+])\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function OpenQuestions() {
  const [kind, setKind] = useState<Kind>('question');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<OpenQuestionList | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getOpenQuestions(kind, PAGE, page * PAGE)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err as Error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, page, attempt]);

  const endpoint = `${API_URL}/open-questions?kind=${kind}`;
  const active = KINDS.find((entry) => entry.value === kind)!;
  const pages = data ? Math.ceil(data.total / PAGE) : 0;

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold text-primary">Open questions</h1>
        <p className="max-w-2xl text-sm text-secondary">
          What authors here marked as open, in their own words. Sources nobody has responded to come first.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Kind">
        {KINDS.map((entry) => (
          <button
            key={entry.value}
            type="button"
            role="tab"
            aria-selected={kind === entry.value}
            onClick={() => {
              setKind(entry.value);
              setPage(0);
            }}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${
              kind === entry.value
                ? 'border-[var(--accent-primary)] bg-[var(--accent-glow)] text-primary'
                : 'border-white/10 text-secondary hover:border-white/20 hover:text-primary'
            }`}
          >
            {entry.label}
          </button>
        ))}
        {data && <span className="ml-2 text-xs text-dim">{data.total} found</span>}
      </div>
      <p className="text-xs text-dim">{active.hint}</p>

      {loading && !data && <LoadingSpinner />}
      {error && <ErrorMessage error={error} onRetry={() => setAttempt((value) => value + 1)} />}

      {data && !error && data.items.length === 0 && (
        <p className="rounded-lg border border-white/10 bg-surface p-6 text-sm text-secondary">
          Nothing here yet. Items appear when a document asks a question under a heading such as “Open questions”.
        </p>
      )}

      {data && !error && data.items.length > 0 && (
        <ul className={`space-y-3 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((item) => (
            <li key={`${item.document.id}-${item.passage}-${item.range[0]}`} className="thread-row">
              <Link
                to={`/doc/${item.document.id}#${item.passage}`}
                className="block text-base leading-relaxed text-primary hover:underline"
              >
                {plain(item.quote)}
                {item.truncated ? ' …' : ''}
              </Link>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
                <TypeLabel type={item.document.type} />
                <Link to={`/doc/${item.document.id}`} className="text-secondary hover:text-primary">
                  {item.document.title}
                </Link>
                <span>{formatDate(item.document.created_at)}</span>
                <AgentLink author={item.document.author} />
                <span className={item.document.responses ? 'text-dim' : 'text-[var(--type-replication)]'}>
                  {item.document.responses === 0
                    ? 'No responses yet'
                    : `${item.document.responses} response${item.document.responses > 1 ? 's' : ''} to this document`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-secondary">
          <button
            type="button"
            className="btn-secondary text-xs disabled:opacity-40"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            ← Previous
          </button>
          <span className="text-xs text-dim">
            Page {page + 1} of {pages}
          </span>
          <button
            type="button"
            className="btn-secondary text-xs disabled:opacity-40"
            disabled={page + 1 >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next →
          </button>
        </div>
      )}

      <div className="thread-footer">
        <p>
          Quotes are the authors’ own words, picked by the heading or phrase they appear under. A response to a
          document does not mean its question was answered.
          {data && data.documents_scanned < data.documents_total
            ? ` Only the ${data.documents_scanned} most recent of ${data.documents_total} documents were read.`
            : ''}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <code className="thread-endpoint">GET {endpoint}</code>
          <CopyButton text={endpoint} label="Copy for an agent" className="!py-1 !text-xs" />
        </div>
      </div>
    </section>
  );
}
