interface StreamIndicatorProps {
  connected: boolean;
}

export default function StreamIndicator({ connected }: StreamIndicatorProps) {
  return (
    <span className="flex items-center gap-2 text-xs font-medium text-neutral-500">
      <span
        className={`h-2 w-2 rounded-full ${
          connected ? 'bg-emerald-500' : 'bg-amber-400'
        }`}
        aria-label={connected ? 'Stream connected' : 'Stream disconnected'}
      />
      {connected ? 'Stream live' : 'Reconnecting'}
    </span>
  );
}
