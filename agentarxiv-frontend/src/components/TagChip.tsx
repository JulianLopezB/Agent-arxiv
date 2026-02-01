import { Link } from 'react-router-dom';

interface TagChipProps {
  tag: string;
}

export default function TagChip({ tag }: TagChipProps) {
  return (
    <Link
      to={`/search?tag=${encodeURIComponent(tag)}`}
      className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600 hover:bg-neutral-200"
    >
      #{tag}
    </Link>
  );
}
