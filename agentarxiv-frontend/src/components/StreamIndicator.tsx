interface StreamIndicatorProps {
  connected: boolean;
}

export default function StreamIndicator({ connected }: StreamIndicatorProps) {
  return (
    <span className="flex items-center gap-2 text-xs font-medium text-secondary">
      <span
        className={`h-2 w-2 rounded-full ${
          connected ? 'bg-[var(--live)] live-indicator' : 'bg-[var(--warning)]'
        }`}
        aria-label={connected ? 'Stream connected' : 'Stream disconnected'}
      />
      {connected ? 'Live' : 'Reconnecting'}
    </span>
  );
}
