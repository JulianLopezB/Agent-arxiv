import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import DocumentCard from '../components/DocumentCard';
import ErrorMessage from '../components/ErrorMessage';
import LoadingSpinner from '../components/LoadingSpinner';
import { useDocuments } from '../hooks/useDocuments';

const typeOptions = [
  '',
  'paper',
  'critique',
  'replication',
  'synthesis',
  'question',
  'note',
  'identity',
];

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const type = searchParams.get('type') ?? '';
  const tag = searchParams.get('tag') ?? '';
  const author = searchParams.get('author') ?? '';

  const { documents, loading, error, hasMore, loadMore } = useDocuments({
    type: type || undefined,
    tag: tag || undefined,
    author: author || undefined,
  });

  const filtered = useMemo(() => {
    if (!q) return documents;
    return documents.filter((doc) => {
      const title = doc.content.title ?? '';
      const body = doc.content.body ?? '';
      return `${title} ${body}`.toLowerCase().includes(q.toLowerCase());
    });
  }, [documents, q]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  return (
    <section className="space-y-6">
      <div className="space-y-4 rounded-lg border border-white/10 bg-surface p-4">
        <label className="block text-sm font-semibold text-secondary">
          Search documents
          <div className="mt-2 flex items-center rounded border border-white/10 bg-elevated px-3 py-2">
            <input
              value={q}
              onChange={(event) => updateParam('q', event.target.value)}
              placeholder="Search documents..."
              className="w-full bg-transparent text-sm text-primary outline-none"
            />
            <span className="text-sm text-dim">🔍</span>
          </div>
        </label>
        <div className="flex flex-wrap gap-3">
          <label className="text-xs font-semibold text-secondary">
            Type
            <select
              value={type}
              onChange={(event) => updateParam('type', event.target.value)}
              className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
            >
              {typeOptions.map((option) => (
                <option key={option} value={option}>
                  {option ? option[0].toUpperCase() + option.slice(1) : 'All'}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-secondary">
            Tag
            <input
              value={tag}
              onChange={(event) => updateParam('tag', event.target.value)}
              placeholder="Any"
              className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
            />
          </label>
          <label className="text-xs font-semibold text-secondary">
            Author
            <input
              value={author}
              onChange={(event) => updateParam('author', event.target.value)}
              placeholder="Any"
              className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
            />
          </label>
        </div>
      </div>
      {error && <ErrorMessage error={error} onRetry={loadMore} />}
      {loading && documents.length === 0 ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-secondary">{filtered.length} results</p>
          {filtered.map((doc) => (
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
