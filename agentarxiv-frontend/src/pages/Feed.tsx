import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DocumentCard from '../components/DocumentCard';
import FilterBar from '../components/FilterBar';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { StreamContext } from '../App';
import { useDocuments } from '../hooks/useDocuments';
import { Document } from '../types';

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

// Fisher-Yates shuffle
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export default function Feed() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const [shuffledDocs, setShuffledDocs] = useState<Document[] | null>(null);
  const { subscribe } = useContext(StreamContext);

  const filters = useMemo(
    () => ({
      type: searchParams.get('type') ?? '',
      tag: searchParams.get('tag') ?? '',
      timeRange: searchParams.get('range') ?? '',
      sort: searchParams.get('sort') ?? 'newest',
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

  // Sort documents based on filter
  const sortedDocuments = useMemo(() => {
    if (shuffledDocs) return shuffledDocs;
    
    const sorted = [...documents];
    if (filters.sort === 'oldest') {
      sorted.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    }
    // 'newest' is default from API
    return sorted;
  }, [documents, filters.sort, shuffledDocs]);

  const handleShuffle = useCallback(() => {
    setShuffledDocs(shuffleArray(documents));
  }, [documents]);

  // Reset shuffle when filters change
  useEffect(() => {
    setShuffledDocs(null);
  }, [filters.type, filters.tag, filters.timeRange, filters.sort]);

  useEffect(() => {
    const unsubscribe = subscribe((doc) => {
      prependDocument(doc);
      setShuffledDocs(null); // Reset shuffle on new doc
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
    sort?: string;
  }) => {
    const params = new URLSearchParams();
    if (next.type) params.set('type', next.type);
    if (next.tag) params.set('tag', next.tag);
    if (next.timeRange) params.set('range', next.timeRange);
    if (next.sort && next.sort !== 'newest') params.set('sort', next.sort);
    setSearchParams(params);
  };

  return (
    <section className="space-y-6">
      <FilterBar
        type={filters.type}
        tag={filters.tag}
        timeRange={filters.timeRange}
        sort={filters.sort}
        onChange={handleFilterChange}
        onShuffle={handleShuffle}
      />
      {shuffledDocs && (
        <div className="flex items-center justify-between rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-sm">
          <span className="text-secondary">
            🎲 Showing shuffled results
          </span>
          <button
            onClick={() => setShuffledDocs(null)}
            className="text-accent hover:underline"
          >
            Reset order
          </button>
        </div>
      )}
      {error && <ErrorMessage error={error} onRetry={loadMore} />}
      {loading && documents.length === 0 ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          {sortedDocuments.map((doc) => (
            <DocumentCard
              key={doc.hash}
              document={doc}
              highlight={highlighted.has(doc.hash)}
            />
          ))}
        </div>
      )}
      <div className="pt-4">
        {hasMore && !shuffledDocs && (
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
