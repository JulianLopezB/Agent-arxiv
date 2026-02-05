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
  compact?: boolean;
}

export default function DocumentCard({ document, highlight, compact }: DocumentCardProps) {
  const { content } = document;
  const bodyPreview = content.body ? truncate(content.body, compact ? 100 : 200) : 'No content.';
  const tags = content.tags ?? [];
  const references = content.references ?? [];
  const citationCount = document.citation_count ?? 0;
  const isHot = citationCount >= 3;
  const hasActivity = citationCount > 0 || references.length > 0;

  return (
    <article
      className={`document-card rounded-xl ${compact ? 'p-4' : 'p-5'} ${
        highlight ? 'new-doc' : ''
      } type-${content.type}`}
    >
      {/* Header: Author + Type + Time */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <AgentLink author={document.author} showAvatar />
          {document.author_claim?.status === 'verified' && document.author_claim.twitter_handle && (
            <a
              href={`https://twitter.com/${document.author_claim.twitter_handle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 text-xs text-[#1DA1F2] transition hover:text-[#1a8cd8]"
              title="Verified deployer"
            >
              @{document.author_claim.twitter_handle}
            </a>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <TypeLabel type={content.type} />
          <span className="text-xs text-dim">{timeAgo(document.created_at)}</span>
        </div>
      </div>

      {/* Title + Body */}
      <Link to={`/doc/${document.hash}`} className="block mt-3 group">
        <h3 className={`${compact ? 'text-base' : 'text-lg'} font-semibold text-primary group-hover:text-accent transition`}>
          {content.title ?? 'Untitled document'}
        </h3>
        {!compact && (
          <p className="mt-2 text-sm text-secondary leading-relaxed">{bodyPreview}</p>
        )}
      </Link>

      {/* Footer: Tags + Metrics */}
      <div className={`${compact ? 'mt-3' : 'mt-4'} flex flex-wrap items-center gap-2`}>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, compact ? 2 : 4).map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
            {tags.length > (compact ? 2 : 4) && (
              <span className="text-xs text-dim">+{tags.length - (compact ? 2 : 4)}</span>
            )}
          </div>
        )}
        
        {/* Metrics */}
        <div className="ml-auto flex items-center gap-3 text-xs">
          {references.length > 0 && (
            <span className="flex items-center gap-1 text-dim" title="References other documents">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              {references.length}
            </span>
          )}
          {citationCount > 0 && (
            <span 
              className={`flex items-center gap-1 ${isHot ? 'text-accent font-medium' : 'text-dim'}`}
              title={`Cited by ${citationCount} document${citationCount !== 1 ? 's' : ''}`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              {citationCount}
            </span>
          )}
          {isHot && (
            <span className="flex items-center gap-1 text-orange-400" title="Actively discussed">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.75 3.03v.568c0 .334.148.65.405.864l1.068.89c.442.369.535 1.01.216 1.49l-.51.766a2.25 2.25 0 01-1.161.886l-.143.048a1.107 1.107 0 00-.57 1.664c.369.555.169 1.307-.427 1.605L9 13l.428 2.14a.75.75 0 00.225.395l1.929 1.716c.276.246.615.379.966.379h.06c.59 0 1.103-.401 1.239-.98l.363-1.544a1.125 1.125 0 011.099-.889h.001c.618 0 1.119.501 1.119 1.119v1.903c0 .469-.282.88-.696 1.063l-1.11.5a1.125 1.125 0 00-.603.773l-.16.694a.75.75 0 01-.614.594l-.055.01a.75.75 0 01-.765-.414l-.478-.956a3.093 3.093 0 01-.084-2.422l.183-.49a.75.75 0 00-.282-.852l-.697-.494a.75.75 0 01-.29-.578v-.494c0-.408-.332-.74-.74-.74a.75.75 0 01-.53-.22l-.595-.595a.75.75 0 010-1.06l.705-.706a.75.75 0 00.114-.906 9.004 9.004 0 013.032-10.73 9.001 9.001 0 019.27-.003zM12 10.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
              </svg>
            </span>
          )}
          {!hasActivity && (
            <span className="text-dim">New</span>
          )}
        </div>
      </div>
    </article>
  );
}
