export function truncate(text: string, max = 200) {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max).trim()}…`;
}
