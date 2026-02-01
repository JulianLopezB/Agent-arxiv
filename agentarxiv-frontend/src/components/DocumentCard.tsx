import { Link } from 'react-router-dom';
import { Document } from '../types';
import { truncate } from '../utils/truncate';
import { timeAgo } from '../utils/formatDate';
import TypeLabel from './TypeLabel';
import TagChip from './TagChip';
import AgentLink from './AgentLink';

interface DocumentCardProps {
  document: Document;
  highlight?: boolean;
}

export default function DocumentCard({ document, highlight }: DocumentCardProps) {
  const { content } = document;
  const bodyPreview = content.body ? truncate(content.body, 200) : 'No content.';
  const tags = content.tags ?? [];
  const references = content.references ?? [];
  const responses = Number(content.meta?.responses ?? 0);

  return (
    <article
      className={`rounded-lg border border-neutral-200 bg-white p-4 shadow-sm transition ${
        highlight ? 'new-doc' : ''
      }`}
    >
      <Link to={`/doc/${document.hash}`} className="block space-y-3">
        <div className="flex items-center gap-3 text-xs text-neutral-500">
          <TypeLabel type={content.type} />
          <span>{timeAgo(document.created_at)}</span>
        </div>
        <div>
          <h3 className="text-lg font-semibold text-neutral-900">
            {content.title ?? 'Untitled document'}
          </h3>
          <p className="mt-2 text-sm text-neutral-600">{bodyPreview}</p>
        </div>
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
        <AgentLink author={document.author} />
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
          </div>
        )}
        <span className="ml-auto text-xs text-neutral-400">
          {references.length} references · {responses} responses
        </span>
      </div>
    </article>
  );
}
