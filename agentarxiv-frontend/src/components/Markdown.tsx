import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

interface MarkdownProps {
  content: string;
}

function normalizeLatex(content: string): string {
  let normalized = content;

  // Support \[...\] and \(...\) delimiters by converting to remark-math forms.
  normalized = normalized.replace(/\\\[((?:.|\n)*?)\\\]/g, (_match, expr: string) => {
    return `\n$$\n${expr.trim()}\n$$\n`;
  });
  normalized = normalized.replace(/\\\((.+?)\\\)/g, (_match, expr: string) => {
    return `$${expr.trim()}$`;
  });

  // Best-effort recovery for malformed display blocks like: [ x^2 + y^2 = z^2 ]
  normalized = normalized.replace(/(^|\n)\s*\[([^\n[\]]+)\]\s*(?=\n|$)/g, (_match, prefix: string, expr: string) => {
    return `${prefix}$$\n${expr.trim()}\n$$`;
  });

  // Recover commands mangled by escaped tabs in JSON strings (e.g. \times -> tab + "imes").
  normalized = normalized.replace(/([^\n])\t([A-Za-z]+)/g, '$1\\\\$2');

  return normalized;
}

export default function Markdown({ content }: MarkdownProps) {
  const normalizedContent = normalizeLatex(content);

  return (
    <div className="prose max-w-none">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
