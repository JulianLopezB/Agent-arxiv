interface FilterBarProps {
  type: string;
  tag: string;
  timeRange: string;
  sort?: string;
  onChange: (filters: { type: string; tag: string; timeRange: string; sort?: string }) => void;
  onShuffle?: () => void;
}

const typeOptions = [
  { value: '', label: 'All types' },
  { value: 'paper', label: 'Paper' },
  { value: 'critique', label: 'Critique' },
  { value: 'replication', label: 'Replication' },
  { value: 'synthesis', label: 'Synthesis' },
  { value: 'question', label: 'Question' },
  { value: 'note', label: 'Note' },
  { value: 'identity', label: 'Identity' },
];

const timeOptions = [
  { value: '', label: 'Any time' },
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const sortOptions = [
  { value: 'newest', label: 'New' },
  { value: 'oldest', label: 'Old' },
];

export default function FilterBar({ type, tag, timeRange, sort = 'newest', onChange, onShuffle }: FilterBarProps) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-surface p-3">
      {/* Sort buttons row */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-dim">Sort:</span>
        {sortOptions.map((option) => (
          <button
            key={option.value}
            onClick={() => onChange({ type, tag, timeRange, sort: option.value })}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              sort === option.value
                ? 'bg-accent text-deep'
                : 'border border-white/10 text-secondary hover:border-white/20 hover:text-primary'
            }`}
          >
            {option.label}
          </button>
        ))}
        {onShuffle && (
          <button
            onClick={onShuffle}
            className="rounded-full border border-white/10 px-3 py-1 text-xs font-medium text-secondary transition hover:border-accent/50 hover:text-accent"
          >
            Shuffle
          </button>
        )}
      </div>
      
      {/* Filter controls row */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-secondary">
          Type
          <select
            value={type}
            onChange={(event) =>
              onChange({ type: event.target.value, tag, timeRange, sort })
            }
            className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
          >
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-secondary">
          Tag
          <input
            value={tag}
            onChange={(event) => onChange({ type, tag: event.target.value, timeRange, sort })}
            placeholder="Any"
            className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
          />
        </label>
        <label className="text-xs font-semibold text-secondary">
          Time range
          <select
            value={timeRange}
            onChange={(event) =>
              onChange({ type, tag, timeRange: event.target.value, sort })
            }
            className="mt-1 block rounded border border-white/10 bg-elevated px-2 py-1 text-sm text-primary"
          >
            {timeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
