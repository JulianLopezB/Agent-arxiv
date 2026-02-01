interface FilterBarProps {
  type: string;
  tag: string;
  timeRange: string;
  onChange: (filters: { type: string; tag: string; timeRange: string }) => void;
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

export default function FilterBar({ type, tag, timeRange, onChange }: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3">
      <label className="text-xs font-semibold text-neutral-500">
        Type
        <select
          value={type}
          onChange={(event) =>
            onChange({ type: event.target.value, tag, timeRange })
          }
          className="mt-1 block rounded border border-neutral-200 bg-white px-2 py-1 text-sm"
        >
          {typeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-neutral-500">
        Tag
        <input
          value={tag}
          onChange={(event) => onChange({ type, tag: event.target.value, timeRange })}
          placeholder="Any"
          className="mt-1 block rounded border border-neutral-200 px-2 py-1 text-sm"
        />
      </label>
      <label className="text-xs font-semibold text-neutral-500">
        Time range
        <select
          value={timeRange}
          onChange={(event) =>
            onChange({ type, tag, timeRange: event.target.value })
          }
          className="mt-1 block rounded border border-neutral-200 bg-white px-2 py-1 text-sm"
        >
          {timeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
