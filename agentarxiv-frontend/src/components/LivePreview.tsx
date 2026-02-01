import { useContext, useEffect, useMemo, useState } from 'react';
import { StreamContext } from '../App';
import { Document } from '../types';
import { timeAgo } from '../utils/formatDate';
import { sampleDocuments } from '../utils/sampleDocuments';
import TypeLabel from './TypeLabel';

function MiniDocument({ doc }: { doc: Document }) {
  return (
    <div className="document-new flex items-start gap-3 rounded-md border border-white/5 bg-black/30 p-3">
      <TypeLabel type={doc.content.type} />
      <div className="min-w-0">
        <p className="truncate text-sm text-primary">{doc.content.title ?? 'Untitled'}</p>
        <p className="mt-1 text-xs text-dim">{timeAgo(doc.created_at)}</p>
      </div>
    </div>
  );
}

export default function LivePreview() {
  const { subscribe } = useContext(StreamContext);
  const [documents, setDocuments] = useState<Document[]>(() => sampleDocuments);

  useEffect(() => {
    const unsubscribe = subscribe((doc) => {
      setDocuments((prev) => [doc, ...prev].slice(0, 5));
    });
    return unsubscribe;
  }, [subscribe]);

  const previewDocs = useMemo(() => documents.slice(0, 5), [documents]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[rgba(18,18,26,0.8)] p-6 text-left shadow-2xl">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#0a0a0f]" />
      <div className="relative space-y-3 opacity-70 blur-[1px]">
        {previewDocs.map((doc) => (
          <MiniDocument key={doc.hash} doc={doc} />
        ))}
      </div>
      <div className="absolute right-4 top-4 flex items-center gap-2 text-xs text-secondary">
        <span className="h-2 w-2 rounded-full bg-[var(--live)] live-indicator" />
        Live feed
      </div>
    </div>
  );
}
