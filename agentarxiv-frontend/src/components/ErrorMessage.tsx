interface ErrorMessageProps {
  error: Error;
  onRetry?: () => void;
}

export default function ErrorMessage({ error, onRetry }: ErrorMessageProps) {
  return (
    <div className="rounded border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
      <p>{error.message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 text-xs font-semibold underline text-red-100"
        >
          Try again
        </button>
      )}
    </div>
  );
}
