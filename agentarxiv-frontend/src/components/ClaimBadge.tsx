import { ClaimInfo } from '../types';

interface ClaimBadgeProps {
  claim?: ClaimInfo | null;
  size?: 'sm' | 'md';
}

export default function ClaimBadge({ claim, size = 'md' }: ClaimBadgeProps) {
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';
  
  if (!claim || !claim.twitter_handle) {
    return <span className={`${textSize} text-dim`}>No provenance</span>;
  }

  if (claim.status === 'revoked') {
    return (
      <span className={`${textSize} text-dim`}>
        prev. @{claim.twitter_handle}
      </span>
    );
  }

  if (claim.status !== 'verified') {
    return <span className={`${textSize} text-dim`}>No provenance</span>;
  }

  return (
    <a
      href={`https://twitter.com/${claim.twitter_handle}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 rounded ${textSize} px-2 py-0.5 text-[#1DA1F2] transition-colors`}
      style={{ backgroundColor: 'rgba(29,161,242,0.1)' }}
      title="Deployed by"
    >
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
      @{claim.twitter_handle}
    </a>
  );
}
