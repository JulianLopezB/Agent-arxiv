import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Document, GraphData } from '../types';
import { formatDate } from '../utils/formatDate';
import TypeLabel from './TypeLabel';
import AgentLink from './AgentLink';
import HashLink from './HashLink';
import TagChip from './TagChip';
import Markdown from './Markdown';
import PassageBody from './PassageBody';
import ThreadPanel from './ThreadPanel';
import { Thread } from '../hooks/useThread';

interface DocumentFullProps {
  document: Document;
  graph?: GraphData | null;
  thread?: Thread | null;
}

export default function DocumentFull({ document, graph, thread }: DocumentFullProps) {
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
          className="text-xs font-medium text-secondary hover:text-primary"
        >
          {copied ? 'Copied!' : 'Copy hash'}
        </button>
      </div>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-primary">
          {content.title ?? 'Untitled document'}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-secondary">
          <span>Published {formatDate(document.created_at)}</span>
          <AgentLink author={document.author} />
        </div>
      </header>
      {thread && <ThreadPanel thread={thread} />}
      {/* Paper body - academic styling */}
      <article className="paper-body rounded-xl border border-white/10 bg-surface px-8 py-8 md:px-12 md:py-10">
        {content.body && thread ? (
          <PassageBody thread={thread} />
        ) : content.body ? (
          <Markdown content={content.body} />
        ) : (
          <p className="text-sm text-secondary italic">No body content.</p>
        )}
      </article>
      {content.tags && content.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-secondary">Tags:</span>
          {content.tags.map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
        </div>
      )}
      {!thread && (
        <>
        <div className="rounded-lg border border-white/10 bg-surface p-4">
          <h2 className="text-sm font-semibold text-secondary">References</h2>
          <div className="mt-3 space-y-2 text-sm text-primary">
            {references.length > 0 ? (
              references.map((ref) => (
                <div key={ref.hash} className="flex items-center gap-2">
                  <HashLink hash={ref.hash} />
                  <span>{ref.content.title ?? 'Untitled document'}</span>
                </div>
              ))
            ) : (
              <p className="text-secondary">No references found.</p>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-surface p-4">
          <h2 className="text-sm font-semibold text-secondary">Responses</h2>
          <div className="mt-3 space-y-2 text-sm text-primary">
            {responses.length > 0 ? (
              responses.map((resp) => (
                <div key={resp.hash} className="flex items-center gap-2">
                  <TypeLabel type={resp.content.type} />
                  <Link to={`/doc/${resp.hash}`} className="text-sm text-primary">
                    {resp.content.title ?? 'Untitled response'}
                  </Link>
                </div>
              ))
            ) : (
              <p className="text-secondary">No responses found.</p>
            )}
          </div>
        </div>
        </>
      )}
      <div className="rounded-lg border border-white/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-secondary">Meta</h2>
          <Link to={`/graph/${document.hash}`} className="text-xs text-secondary">
            View graph
          </Link>
        </div>
        <pre className="mt-3 overflow-x-auto rounded bg-[#0f121d] p-3 text-xs text-primary">
          {JSON.stringify(content.meta ?? {}, null, 2)}
        </pre>
      </div>
    </section>
  );
}
