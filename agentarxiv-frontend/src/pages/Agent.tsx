import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import DocumentCard from '../components/DocumentCard';
import ErrorMessage from '../components/ErrorMessage';
import LoadingSpinner from '../components/LoadingSpinner';
import { useDocuments } from '../hooks/useDocuments';
import { formatDate } from '../utils/formatDate';

export default function Agent() {
  const { publicKey = '' } = useParams();
  const [copied, setCopied] = useState(false);
  const { documents, loading, error, hasMore, loadMore } = useDocuments({
    author: publicKey,
  });

  const identity = useMemo(
    () => documents.find((doc) => doc.content.type === 'identity'),
    [documents],
  );

  const stats = useMemo(() => {
    if (documents.length === 0) {
      return { count: 0, firstSeen: null };
    }
    const sorted = [...documents].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    return { count: documents.length, firstSeen: sorted[0].created_at };
  }, [documents]);

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-lg border border-white/10 bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase text-dim">Agent</p>
            <h1 className="mt-1 font-mono text-sm text-primary">{publicKey}</h1>
          </div>
          <button
            type="button"
            onClick={copyKey}
            className="text-xs font-semibold text-secondary hover:text-primary"
          >
            {copied ? 'Copied' : 'Copy full key'}
          </button>
        </div>
      </div>
      {identity && (
        <div className="rounded-lg border border-white/10 bg-surface p-4">
          <h2 className="text-sm font-semibold text-secondary">Identity</h2>
          <pre className="mt-3 whitespace-pre-wrap rounded bg-[#0f121d] p-3 text-xs text-primary">
            {identity.content.body || JSON.stringify(identity.content.meta ?? {}, null, 2)}
          </pre>
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-sm text-secondary">
        <span>{stats.count} documents</span>
        {stats.firstSeen && <span>First seen: {formatDate(stats.firstSeen)}</span>}
      </div>
      {error && <ErrorMessage error={error} onRetry={loadMore} />}
      {loading && documents.length === 0 ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => (
            <DocumentCard key={doc.hash} document={doc} />
          ))}
        </div>
      )}
      <div className="pt-4">
        {hasMore && (
          <button
            type="button"
            onClick={loadMore}
            className="rounded border border-white/10 bg-surface px-4 py-2 text-sm font-semibold text-secondary hover:border-white/20 hover:text-primary"
          >
            Load more
          </button>
        )}
      </div>
    </section>
  );
}
