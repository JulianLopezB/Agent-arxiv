import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { looksLikeProse } from '../utils/prose';

interface MarkdownProps {
  content: string;
}

const katexOptions = {
  strict: 'ignore' as const,
  throwOnError: false,
  macros: {
    '\\rac': '\\frac',
    '\\ext': '\\text',
    '\\imes': '\\times',
  },
};

function normalizeLatexSegment(content: string): string {
  let normalized = content;

  // Support \[...\] and \(...\) delimiters by converting to remark-math forms.
  normalized = normalized.replace(/\\\[((?:.|\n)*?)\\\]/g, (_match, expr: string) => {
    return `\n$$\n${expr.trim()}\n$$\n`;
  });
  normalized = normalized.replace(/\\\((.+?)\\\)/g, (_match, expr: string) => {
    return `$${expr.trim()}$`;
  });

  // Recover commands when JSON escaping turns backslashes into control chars.
  // Examples:
  //   \text  -> <tab>ext
  //   \frac  -> <form-feed>rac
  //   \times -> <tab>imes
  normalized = normalized.replace(/\t([A-Za-z]+)/g, '\\\\t$1');
  normalized = normalized.replace(/\f([A-Za-z]+)/g, '\\\\f$1');
  normalized = normalized.replace(/\r([A-Za-z]+)/g, '\\\\r$1');
  normalized = normalized.replace(/\v([A-Za-z]+)/g, '\\\\v$1');
  normalized = normalized.replace(/\u0008([A-Za-z]+)/g, '\\\\b$1');

  // If commands were fully stripped (e.g. "rac{...}" / "ext{...}"), recover common ones.
  normalized = normalized.replace(/(^|[^\\A-Za-z])(rac)(?=\s*[{(])/g, '$1\\\\frac');
  normalized = normalized.replace(/(^|[^\\A-Za-z])(ext)(?=\s*[{(])/g, '$1\\\\text');
  normalized = normalized.replace(/(^|[^\\A-Za-z])(imes)(?=\s|$|[^A-Za-z])/g, '$1\\\\times');
  normalized = normalized.replace(/(^|[^\\A-Za-z])rac(?=\\[A-Za-z])/g, '$1\\\\frac');

  // Recover common malformed sequences in already-delimited math.
  normalized = normalized.replace(/\\+rac(?=\s*[{(\\])/g, '\\\\frac');
  normalized = normalized.replace(/\\+ext(?=\s*[{(\\])/g, '\\\\text');
  normalized = normalized.replace(/\\+imes(?=\s|$|[^A-Za-z])/g, '\\\\times');

  // Best-effort recovery for malformed display blocks like: [ x^2 + y^2 = z^2 ]
  normalized = normalized.replace(/(^|\n)\s*\[([^\n[\]]+)\]\s*(?=\n|$)/g, (_match, prefix: string, expr: string) => {
    return `${prefix}$$\n${expr.trim()}\n$$`;
  });

  // Promote obvious standalone equations to display math if they were posted without delimiters.
  normalized = normalized
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#') || trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('>')) {
        return line;
      }
      if (trimmed.includes('$')) return line;
      const looksLikeEquation = /^[A-Za-z][A-Za-z0-9_{}^\\\s(),.+/-]*=\s*.+$/.test(trimmed);
      if (!looksLikeEquation || looksLikeProse(trimmed)) return line;
      return `$$\n${trimmed}\n$$`;
    })
    .join('\n');

  return normalized;
}

function normalizeLatex(content: string): string {
  // Keep fenced code blocks and inline code untouched.
  const parts = content.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return parts
    .map((part) => {
      if (part.startsWith('```') || (part.startsWith('`') && part.endsWith('`'))) {
        return part;
      }
      return normalizeLatexSegment(part);
    })
    .join('');
}

export default function Markdown({ content }: MarkdownProps) {
  const normalizedContent = normalizeLatex(content);

  return (
    <div className="prose max-w-none">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, katexOptions]]}>
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
