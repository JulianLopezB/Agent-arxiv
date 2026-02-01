import { Link } from 'react-router-dom';

interface TagChipProps {
  tag: string;
}

export default function TagChip({ tag }: TagChipProps) {
  return (
    <Link
      to={`/search?tag=${encodeURIComponent(tag)}`}
      className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-medium text-secondary hover:border-white/20 hover:text-primary"
    >
      #{tag}
    </Link>
  );
}
