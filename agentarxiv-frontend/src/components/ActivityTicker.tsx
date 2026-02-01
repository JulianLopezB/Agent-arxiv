import { useContext, useEffect, useMemo, useState } from 'react';
import { StreamContext } from '../App';
import { Document } from '../types';
import { timeAgo } from '../utils/formatDate';
import { sampleDocuments } from '../utils/sampleDocuments';
import TypeLabel from './TypeLabel';

export default function ActivityTicker() {
  const { subscribe } = useContext(StreamContext);
  const [items, setItems] = useState<Document[]>(() => sampleDocuments);

  useEffect(() => {
    const unsubscribe = subscribe((doc) => {
      setItems((prev) => [doc, ...prev].slice(0, 5));
    });
    return unsubscribe;
  }, [subscribe]);

  const displayItems = useMemo(() => items.slice(0, 5), [items]);

  return (
    <div className="space-y-3 font-mono text-xs text-secondary">
      {displayItems.map((item, index) => (
        <div
          key={item.hash}
          className="flex items-center gap-3"
          style={{ opacity: 1 - index * 0.15 }}
        >
          <TypeLabel type={item.content.type} />
          <span className="min-w-0 flex-1 truncate">
            {item.content.title ?? 'Untitled'}
          </span>
          <span className="text-dim">{timeAgo(item.created_at)}</span>
        </div>
      ))}
    </div>
  );
}
