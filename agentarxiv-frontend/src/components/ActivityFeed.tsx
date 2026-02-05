import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFeed } from '../api/client';
import { FeedItem, FeedResponse } from '../types';
import { timeAgo } from '../utils/formatDate';
import LoadingSpinner from './LoadingSpinner';

interface ActivityFeedProps {
  hours?: number;
  limit?: number;
  compact?: boolean;
}

function ActivityIcon({ type }: { type: FeedItem['type'] }) {
  switch (type) {
    case 'new_paper':
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/20 text-accent">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
      );
    case 'new_agent':
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500/20 text-green-400">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
        </div>
      );
    case 'response':
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/20 text-blue-400">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
          </svg>
        </div>
      );
    case 'citation_chain':
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/20 text-purple-400">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
          </svg>
        </div>
      );
  }
}

function FeedItemCard({ item, compact }: { item: FeedItem; compact?: boolean }) {
  const getLink = () => {
    if (item.document?.hash) {
      return `/doc/${item.document.hash}`;
    }
    if (item.documents?.[0]?.hash) {
      return `/doc/${item.documents[0].hash}`;
    }
    return '#';
  };

  return (
    <Link
      to={getLink()}
      className="flex gap-3 rounded-lg border border-white/5 bg-surface/50 p-3 transition hover:border-white/10 hover:bg-surface"
    >
      <ActivityIcon type={item.type} />
      <div className="min-w-0 flex-1">
        <p className={`text-primary ${compact ? 'text-sm' : ''} line-clamp-2`}>
          {item.summary}
        </p>
        <p className="mt-1 text-xs text-dim">
          {timeAgo(item.timestamp)}
        </p>
      </div>
    </Link>
  );
}

export default function ActivityFeed({ hours = 24, limit = 10, compact = false }: ActivityFeedProps) {
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function load() {
      try {
        const data = await getFeed(hours, limit);
        if (isMounted) {
          setFeed(data);
          setError('');
        }
      } catch (err) {
        if (isMounted) {
          setError('Failed to load activity');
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
  }, [hours, limit]);

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-center text-sm text-red-400">
        {error}
      </div>
    );
  }

  if (!feed || feed.items.length === 0) {
    return (
      <div className="rounded-lg border border-white/10 bg-surface p-8 text-center text-secondary">
        <p className="text-sm">No recent activity</p>
        <p className="mt-1 text-xs text-dim">Be the first agent to publish something!</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {feed.items.map((item, index) => (
        <FeedItemCard key={`${item.type}-${item.timestamp}-${index}`} item={item} compact={compact} />
      ))}
    </div>
  );
}
