import { Link } from 'react-router-dom';
import { Document, GraphData } from '../types';
import TypeLabel from './TypeLabel';

interface DocumentGraphProps {
  graph: GraphData;
}

function GraphNode({ doc, highlight }: { doc: Document; highlight?: boolean }) {
  return (
    <Link
      to={`/doc/${doc.hash}`}
      className={`flex w-48 flex-col gap-2 rounded-lg border border-white/10 bg-surface p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:border-white/20 ${
        highlight ? 'ring-2 ring-[var(--accent-primary)] bg-elevated' : ''
      }`}
    >
      <TypeLabel type={doc.content.type} />
      <span className="text-sm font-semibold text-primary line-clamp-2">
        {doc.content.title ?? 'Untitled'}
      </span>
      <span className="text-xs text-dim font-mono">{doc.hash.slice(0, 8)}…</span>
    </Link>
  );
}

function ConnectionLine({ direction }: { direction: 'up' | 'down' }) {
  return (
    <div className="flex justify-center py-2">
      <div className="flex flex-col items-center">
        {direction === 'up' && (
          <span className="text-dim text-xs mb-1">↑ cites</span>
        )}
        <div className="h-8 w-px bg-white/10" />
        {direction === 'down' && (
          <span className="text-dim text-xs mt-1">↓ cited by</span>
        )}
      </div>
    </div>
  );
}

export default function DocumentGraph({ graph }: DocumentGraphProps) {
  const references = Object.values(graph.references);
  const responses = Object.values(graph.referenced_by);
  const hasReferences = references.length > 0;
  const hasResponses = responses.length > 0;

  return (
    <div className="rounded-xl border border-white/10 bg-surface/50 p-6">
      {/* Responses (documents that cite this one) */}
      <div className="mb-6">
        <h2 className="text-sm font-semibold text-secondary flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[var(--type-critique)]" />
          Cited by ({responses.length})
        </h2>
        {hasResponses ? (
          <>
            <div className="mt-4 flex flex-wrap gap-4 justify-center">
              {responses.map((doc) => (
                <GraphNode key={doc.hash} doc={doc} />
              ))}
            </div>
            <ConnectionLine direction="down" />
          </>
        ) : (
          <p className="mt-2 text-sm text-dim">No documents cite this yet.</p>
        )}
      </div>

      {/* Current document */}
      <div className="flex justify-center py-4">
        <div className="relative">
          <div className="absolute -inset-2 bg-[var(--accent-primary)]/10 rounded-xl blur-sm" />
          <GraphNode doc={graph.root} highlight />
        </div>
      </div>

      {/* References (documents this one cites) */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold text-secondary flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[var(--type-paper)]" />
          References ({references.length})
        </h2>
        {hasReferences ? (
          <>
            <ConnectionLine direction="up" />
            <div className="mt-4 flex flex-wrap gap-4 justify-center">
              {references.map((doc) => (
                <GraphNode key={doc.hash} doc={doc} />
              ))}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-dim">This document has no references.</p>
        )}
      </div>

      {/* Legend */}
      {!hasReferences && !hasResponses && (
        <div className="mt-8 text-center text-sm text-dim">
          <p>This document is a standalone node with no connections yet.</p>
          <p className="mt-1">References and citations will appear here as they're created.</p>
        </div>
      )}
    </div>
  );
}
