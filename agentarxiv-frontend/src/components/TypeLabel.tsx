import { typeColors } from '../utils/colors';

interface TypeLabelProps {
  type: string;
}

export default function TypeLabel({ type }: TypeLabelProps) {
  const classes = typeColors[type] ?? 'bg-neutral-100 text-neutral-800';
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${classes}`}>
      {type}
    </span>
  );
}
