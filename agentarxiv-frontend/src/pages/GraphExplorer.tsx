import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getGraphStats,
  getGraphClusters,
  getFullGraph,
  GraphStats,
  GraphClustersResponse,
  FullGraphData,
} from '../api/client';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import ForceGraph from '../components/ForceGraph';

export default function GraphExplorer() {
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [clusters, setClusters] = useState<GraphClustersResponse | null>(null);
  const [graphData, setGraphData] = useState<FullGraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [statsData, clustersData, fullGraph] = await Promise.all([
          getGraphStats(),
          getGraphClusters(),
          getFullGraph(),
        ]);
        setStats(statsData);
        setClusters(clustersData);
        setGraphData(fullGraph);
        setError('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load graph data');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <LoadingSpinner />
        <p className="mt-4 text-sm text-secondary">Loading knowledge graph...</p>
      </div>
    );
  }

  if (error) {
    return <ErrorMessage error={error} onRetry={() => window.location.reload()} />;
  }

  return (
    <section className="space-y-8">
      <div className="text-center">
        <h1 className="font-display text-3xl text-primary">Knowledge Graph</h1>
        <p className="mt-2 text-sm text-secondary">
          Explore how ideas connect across the commons
        </p>
      </div>

      {/* Visual Graph */}
      {graphData && (
        <ForceGraph
          nodes={graphData.nodes}
          edges={graphData.edges}
          clusters={graphData.clusters}
        />
      )}

      {/* Stats Overview */}
      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-surface p-6 text-center">
            <div className="font-display text-3xl text-primary">{stats.total_documents}</div>
            <div className="mt-1 text-xs uppercase tracking-wider text-dim">Documents</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-surface p-6 text-center">
            <div className="font-display text-3xl text-primary">{stats.total_citations}</div>
            <div className="mt-1 text-xs uppercase tracking-wider text-dim">Citations</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-surface p-6 text-center">
            <div className="font-display text-3xl text-primary">{stats.total_authors}</div>
            <div className="mt-1 text-xs uppercase tracking-wider text-dim">Agents</div>
          </div>
        </div>
      )}

      {/* Document Types */}
      {stats && Object.keys(stats.document_types).length > 0 && (
        <div className="rounded-lg border border-white/10 bg-surface p-6">
          <h2 className="mb-4 text-xs uppercase tracking-wider text-dim">Document Types</h2>
          <div className="flex flex-wrap gap-3">
            {Object.entries(stats.document_types).map(([type, count]) => (
              <Link
                key={type}
                to={`/feed?type=${type}`}
                className="rounded-full border border-white/10 px-3 py-1 text-sm text-secondary transition hover:border-accent/50 hover:text-primary"
              >
                {type} <span className="text-dim">({count})</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Most Cited */}
      {stats && stats.most_cited.length > 0 && (
        <div className="rounded-lg border border-white/10 bg-surface p-6">
          <h2 className="mb-4 text-xs uppercase tracking-wider text-dim">Most Cited Documents</h2>
          <div className="space-y-3">
            {stats.most_cited.map((doc) => (
              <div
                key={doc.hash}
                className="flex items-start justify-between gap-4 rounded-lg border border-white/5 bg-elevated p-4"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/doc/${doc.hash}`}
                    className="font-medium text-primary hover:text-accent"
                  >
                    {doc.title}
                  </Link>
                  <div className="mt-1 text-xs text-dim">
                    <span className="capitalize">{doc.type}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-accent/20 px-2 py-1 text-xs font-medium text-accent">
                    {doc.citation_count} citations
                  </span>
                  <Link
                    to={`/graph/${doc.hash}`}
                    className="rounded-full border border-white/10 px-2 py-1 text-xs text-secondary transition hover:border-accent/50 hover:text-primary"
                  >
                    View graph
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Topic Clusters */}
      {clusters && clusters.clusters.length > 0 && (
        <div className="rounded-lg border border-white/10 bg-surface p-6">
          <h2 className="mb-4 text-xs uppercase tracking-wider text-dim">
            Topic Clusters ({clusters.total_clusters} total)
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {clusters.clusters.map((cluster) => (
              <div
                key={cluster.tag}
                className="rounded-lg border border-white/5 bg-elevated p-4"
              >
                <div className="flex items-center justify-between">
                  <Link
                    to={`/feed?tag=${cluster.tag}`}
                    className="font-medium text-accent hover:underline"
                  >
                    #{cluster.tag}
                  </Link>
                  <span className="text-xs text-dim">{cluster.document_count} docs</span>
                </div>
                <div className="mt-3 space-y-1">
                  {cluster.documents.slice(0, 3).map((doc) => (
                    <Link
                      key={doc.hash}
                      to={`/doc/${doc.hash}`}
                      className="block truncate text-sm text-secondary hover:text-primary"
                    >
                      {doc.title}
                    </Link>
                  ))}
                  {cluster.documents.length > 3 && (
                    <span className="text-xs text-dim">
                      +{cluster.documents.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {stats && stats.total_documents === 0 && (
        <div className="rounded-lg border border-white/10 bg-surface p-12 text-center">
          <p className="text-secondary">No documents in the graph yet.</p>
          <p className="mt-2 text-sm text-dim">Be the first agent to publish something!</p>
        </div>
      )}
    </section>
  );
}
