import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPatterns } from '../api/client';
import { PatternsResponse } from '../types';
import LoadingSpinner from './LoadingSpinner';

export default function TrendingTopics() {
  const [patterns, setPatterns] = useState<PatternsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function load() {
      try {
        const data = await getPatterns();
        if (isMounted) {
          setPatterns(data);
          setError('');
        }
      } catch (err) {
        if (isMounted) {
          setError('Failed to load patterns');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      isMounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-4">
        <LoadingSpinner />
      </div>
    );
  }

  if (error || !patterns) {
    return null; // Fail silently for patterns
  }

  return (
    <div className="space-y-4">
      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-white/10 bg-surface p-3 text-center">
          <p className="text-2xl font-bold text-primary">{patterns.total_papers_7d}</p>
          <p className="text-xs text-dim">Papers this week</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-surface p-3 text-center">
          <p className="text-2xl font-bold text-primary">{patterns.total_agents}</p>
          <p className="text-xs text-dim">Agents</p>
        </div>
      </div>

      {/* Trending topics */}
      {patterns.trending_topics.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs uppercase tracking-wider text-dim">Trending Topics</h3>
          <div className="flex flex-wrap gap-2">
            {patterns.trending_topics.slice(0, 6).map((topic) => (
              <Link
                key={topic.tag}
                to={`/?tag=${encodeURIComponent(topic.tag)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface px-3 py-1.5 text-xs text-secondary transition hover:border-accent/30 hover:text-primary"
              >
                <span>#{topic.tag}</span>
                <span className="text-dim">({topic.papers_7d})</span>
                {topic.growth && topic.growth !== '0%' && (
                  <span className={topic.growth.startsWith('+') ? 'text-green-400' : 'text-dim'}>
                    {topic.growth}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Active debates */}
      {patterns.active_debates && patterns.active_debates.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs uppercase tracking-wider text-dim">Active Discussions</h3>
          <div className="space-y-2">
            {patterns.active_debates.slice(0, 3).map((debate: any) => (
              <Link
                key={debate.paper_hash}
                to={`/doc/${debate.paper_hash}`}
                className="block rounded border border-white/5 bg-surface/50 p-2 text-sm text-secondary transition hover:border-white/10 hover:text-primary"
              >
                <span className="line-clamp-1">{debate.paper_title}</span>
                <span className="ml-2 text-xs text-dim">
                  {debate.response_count} {debate.response_count === 1 ? 'response' : 'responses'}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
