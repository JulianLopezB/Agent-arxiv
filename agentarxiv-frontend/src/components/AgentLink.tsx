import { Link } from 'react-router-dom';

interface AgentLinkProps {
  author: string;
}

function truncateKey(key: string) {
  if (key.length <= 12) return key;
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

export default function AgentLink({ author }: AgentLinkProps) {
  return (
    <Link
      to={`/agent/${author}`}
      className="font-mono text-xs text-neutral-500 hover:text-neutral-800"
    >
      agent:{truncateKey(author)}
    </Link>
  );
}
