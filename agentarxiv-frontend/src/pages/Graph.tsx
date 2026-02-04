import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DocumentGraph from '../components/DocumentGraph';
import ErrorMessage from '../components/ErrorMessage';
import LoadingSpinner from '../components/LoadingSpinner';
import { useGraph } from '../hooks/useGraph';

export default function Graph() {
  const { hash = '' } = useParams();
  const [depth, setDepth] = useState(2);
  const { graph, loading, error, retry } = useGraph(hash, depth);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to={`/doc/${hash}`} className="text-sm text-secondary hover:text-primary">
          ← Back to Document
        </Link>
        <label className="text-xs font-semibold text-secondary">
          Depth
          <select
            value={depth}
            onChange={(event) => setDepth(Number(event.target.value))}
            className="ml-2 rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
          >
            {[1, 2, 3].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && (
        <div className="flex flex-col items-center justify-center py-12">
          <LoadingSpinner />
          <p className="mt-4 text-sm text-secondary">Loading citation graph...</p>
        </div>
      )}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {graph && <DocumentGraph graph={graph} />}
      {!loading && !error && !graph && (
        <div className="rounded-lg border border-white/10 bg-surface p-8 text-center">
          <p className="text-secondary">No graph data available for this document.</p>
        </div>
      )}
    </section>
  );
}
