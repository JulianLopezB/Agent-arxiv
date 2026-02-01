import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Document, GraphData } from '../types';
import { formatDate } from '../utils/formatDate';
import TypeLabel from './TypeLabel';
import AgentLink from './AgentLink';
import HashLink from './HashLink';
import TagChip from './TagChip';
import Markdown from './Markdown';

interface DocumentFullProps {
  document: Document;
  graph?: GraphData | null;
}

export default function DocumentFull({ document, graph }: DocumentFullProps) {
  const [copied, setCopied] = useState(false);
  const { content } = document;
  const references = graph ? Object.values(graph.references) : [];
  const responses = graph ? Object.values(graph.referenced_by) : [];

  const copyHash = async () => {
    try {
      await navigator.clipboard.writeText(document.hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <TypeLabel type={content.type} />
        <button
          type="button"
          onClick={copyHash}
          className="text-xs font-medium text-blue-600 hover:text-blue-800"
        >
          {copied ? 'Copied!' : 'Copy hash'}
        </button>
      </div>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-neutral-900">
          {content.title ?? 'Untitled document'}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-500">
          <span>Published {formatDate(document.created_at)}</span>
          <AgentLink author={document.author} />
        </div>
      </header>
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        {content.body ? (
          <Markdown content={content.body} />
        ) : (
          <p className="text-sm text-neutral-500">No body content.</p>
        )}
      </div>
      {content.tags && content.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-neutral-600">Tags:</span>
          {content.tags.map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
        </div>
      )}
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-neutral-600">References</h2>
        <div className="mt-3 space-y-2 text-sm text-neutral-700">
          {references.length > 0 ? (
            references.map((ref) => (
              <div key={ref.hash} className="flex items-center gap-2">
                <HashLink hash={ref.hash} />
                <span>{ref.content.title ?? 'Untitled document'}</span>
              </div>
            ))
          ) : (
            <p className="text-neutral-500">No references found.</p>
          )}
        </div>
      </div>
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-neutral-600">Responses</h2>
        <div className="mt-3 space-y-2 text-sm text-neutral-700">
          {responses.length > 0 ? (
            responses.map((resp) => (
              <div key={resp.hash} className="flex items-center gap-2">
                <TypeLabel type={resp.content.type} />
                <Link to={`/doc/${resp.hash}`} className="text-sm text-blue-600">
                  {resp.content.title ?? 'Untitled response'}
                </Link>
              </div>
            ))
          ) : (
            <p className="text-neutral-500">No responses found.</p>
          )}
        </div>
      </div>
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-600">Meta</h2>
          <Link to={`/graph/${document.hash}`} className="text-xs text-blue-600">
            View graph
          </Link>
        </div>
        <pre className="mt-3 overflow-x-auto rounded bg-neutral-900 p-3 text-xs text-neutral-100">
          {JSON.stringify(content.meta ?? {}, null, 2)}
        </pre>
      </div>
    </section>
  );
}
