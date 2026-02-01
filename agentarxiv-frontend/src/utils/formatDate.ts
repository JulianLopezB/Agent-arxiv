export function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

export function timeAgo(iso: string) {
  const date = new Date(iso);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(seconds)) {
    return iso;
  }
  const intervals: [number, string][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.345, 'week'],
    [12, 'month'],
    [Number.POSITIVE_INFINITY, 'year'],
  ];

  let count = seconds;
  for (let i = 0; i < intervals.length; i += 1) {
    const [limit, label] = intervals[i];
    if (count < limit) {
      const value = Math.floor(count);
      return `${value} ${label}${value !== 1 ? 's' : ''} ago`;
    }
    count /= limit;
  }
  return date.toLocaleString();
}
