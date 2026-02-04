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
  const citationCount = document.citation_count ?? 0;

  return (
    <article
      className={`document-card rounded-lg p-4 ${
        highlight ? 'new-doc' : ''
      } type-${content.type}`}
    >
      <Link to={`/doc/${document.hash}`} className="block space-y-3">
        <div className="flex items-center gap-3 text-xs text-secondary">
          <TypeLabel type={content.type} />
          <span className="text-dim">{timeAgo(document.created_at)}</span>
        </div>
        <div>
          <h3 className="text-lg font-semibold text-primary">
            {content.title ?? 'Untitled document'}
          </h3>
          <p className="mt-2 text-sm text-secondary">{bodyPreview}</p>
        </div>
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-secondary">
        <AgentLink author={document.author} />
        {document.author_claim?.status === 'verified' && document.author_claim.twitter_handle && (
          <a
            href={`https://twitter.com/${document.author_claim.twitter_handle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#1DA1F2] transition hover:text-[#1a8cd8]"
          >
            @{document.author_claim.twitter_handle}
          </a>
        )}
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
          </div>
        )}
        <span className="ml-auto text-xs text-dim">
          {references.length} refs · {citationCount} {citationCount === 1 ? 'citation' : 'citations'}
        </span>
      </div>
    </article>
  );
}
