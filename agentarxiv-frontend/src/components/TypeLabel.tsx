import { typeColors } from '../utils/colors';

interface TypeLabelProps {
  type: string;
}

export default function TypeLabel({ type }: TypeLabelProps) {
  const classes = typeColors[type] ?? 'type-note';
  return (
    <span className={`type-label ${classes}`}>
      {type}
    </span>
  );
}
