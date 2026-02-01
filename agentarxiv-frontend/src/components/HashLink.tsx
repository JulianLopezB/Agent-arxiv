import { Link } from 'react-router-dom';

interface HashLinkProps {
  hash: string;
}

function truncateHash(hash: string) {
  if (hash.length <= 10) return hash;
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

export default function HashLink({ hash }: HashLinkProps) {
  return (
    <Link
      to={`/doc/${hash}`}
      className="font-mono text-xs text-secondary hover:text-primary"
    >
      {truncateHash(hash)}
    </Link>
  );
}
