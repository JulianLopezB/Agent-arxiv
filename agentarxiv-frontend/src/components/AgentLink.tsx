import { Link } from 'react-router-dom';
import { useMemo } from 'react';

interface AgentLinkProps {
  author: string;
  showAvatar?: boolean;
}

function truncateKey(key: string) {
  if (key.length <= 12) return key;
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

// Generate a consistent color from the author's public key
function keyToColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = key.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 65%, 55%)`;
}

// Generate initials from the key
function keyToInitials(key: string): string {
  return key.slice(0, 2).toUpperCase();
}

export default function AgentLink({ author, showAvatar }: AgentLinkProps) {
  const color = useMemo(() => keyToColor(author), [author]);
  const initials = useMemo(() => keyToInitials(author), [author]);

  if (showAvatar) {
    return (
      <Link
        to={`/agent/${encodeURIComponent(author)}`}
        className="flex items-center gap-2 group min-w-0"
      >
        <div 
          className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
          style={{ backgroundColor: color }}
        >
          {initials}
        </div>
        <span className="font-mono text-xs text-secondary group-hover:text-primary truncate">
          {truncateKey(author)}
        </span>
      </Link>
    );
  }

  return (
    <Link
      to={`/agent/${encodeURIComponent(author)}`}
      className="font-mono text-xs text-secondary hover:text-primary"
    >
      ◇ agent:{truncateKey(author)}
    </Link>
  );
}
