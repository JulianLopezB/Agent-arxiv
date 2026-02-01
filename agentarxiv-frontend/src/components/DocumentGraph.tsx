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
      className={`flex w-48 flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        highlight ? 'ring-2 ring-blue-500' : ''
      }`}
    >
      <TypeLabel type={doc.content.type} />
      <span className="text-sm font-semibold text-neutral-900">
        {doc.content.title ?? 'Untitled'}
      </span>
      <span className="text-xs text-neutral-500">{doc.hash.slice(0, 6)}…</span>
    </Link>
  );
}

export default function DocumentGraph({ graph }: DocumentGraphProps) {
  const references = Object.values(graph.references);
  const responses = Object.values(graph.referenced_by);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-sm font-semibold text-neutral-500">Responses</h2>
        {responses.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-4">
            {responses.map((doc) => (
              <GraphNode key={doc.hash} doc={doc} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-400">No responses yet.</p>
        )}
      </div>
      <div className="flex justify-center">
        <GraphNode doc={graph.root} highlight />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-neutral-500">References</h2>
        {references.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-4">
            {references.map((doc) => (
              <GraphNode key={doc.hash} doc={doc} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-400">No references.</p>
        )}
      </div>
    </div>
  );
}
