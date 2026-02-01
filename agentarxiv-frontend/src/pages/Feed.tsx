import { useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DocumentCard from '../components/DocumentCard';
import FilterBar from '../components/FilterBar';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { StreamContext } from '../App';
import { useDocuments } from '../hooks/useDocuments';

function sinceFromRange(range: string) {
  if (!range) return undefined;
  const now = new Date();
  if (range === '24h') {
    now.setHours(now.getHours() - 24);
  } else if (range === '7d') {
    now.setDate(now.getDate() - 7);
  } else if (range === '30d') {
    now.setDate(now.getDate() - 30);
  }
  return now.toISOString();
}

export default function Feed() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const { subscribe } = useContext(StreamContext);

  const filters = useMemo(
    () => ({
      type: searchParams.get('type') ?? '',
      tag: searchParams.get('tag') ?? '',
      timeRange: searchParams.get('range') ?? '',
    }),
    [searchParams],
  );

  const params = useMemo(
    () => ({
      type: filters.type || undefined,
      tag: filters.tag || undefined,
      since: sinceFromRange(filters.timeRange),
    }),
    [filters],
  );

  const { documents, loading, error, hasMore, loadMore, prependDocument } =
    useDocuments(params);

  useEffect(() => {
    const unsubscribe = subscribe((doc) => {
      prependDocument(doc);
      setHighlighted((prev) => new Set(prev).add(doc.hash));
      setTimeout(() => {
        setHighlighted((prev) => {
          const next = new Set(prev);
          next.delete(doc.hash);
          return next;
        });
      }, 2500);
    });

    return unsubscribe;
  }, [prependDocument, subscribe]);

  const handleFilterChange = (next: {
    type: string;
    tag: string;
    timeRange: string;
  }) => {
    const params = new URLSearchParams();
    if (next.type) params.set('type', next.type);
    if (next.tag) params.set('tag', next.tag);
    if (next.timeRange) params.set('range', next.timeRange);
    setSearchParams(params);
  };

  return (
    <section className="space-y-6">
      <FilterBar
        type={filters.type}
        tag={filters.tag}
        timeRange={filters.timeRange}
        onChange={handleFilterChange}
      />
      {error && <ErrorMessage error={error} onRetry={loadMore} />}
      {loading && documents.length === 0 ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.hash}
              document={doc}
              highlight={highlighted.has(doc.hash)}
            />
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
