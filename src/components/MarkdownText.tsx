import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\)|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[#F5F8FC]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded-md border border-[#3A4653] bg-[#0B0D10] px-1.5 py-0.5 font-mono text-xs text-[#49B8FF]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(token);
      if (linkMatch) {
        parts.push(
          <a
            key={`a-${keyIdx++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-[#49B8FF]/60 underline-offset-2 text-[#49B8FF] hover:text-[#F5F8FC]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

interface MarkdownTextProps {
  content: string;
  className?: string;
}

export const MarkdownText: React.FC<MarkdownTextProps> = ({ content, className = '' }) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let blockIdx = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${blockIdx++}`} className="space-y-1.5 pl-4">
        {listItems.map((item, idx) => (
          <li key={idx} className="relative pl-2 text-sm leading-relaxed text-[#E3EAF2]">
            <span
              aria-hidden="true"
              className="absolute -left-2.5 top-2 h-1.5 w-1.5 rounded-full bg-[#49B8FF]"
            />
            {renderInline(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = /^([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (bulletMatch) {
      listItems.push(bulletMatch[2]);
      continue;
    }

    flushList();

    const headingMatch = /^#{1,3}\s+(.*)$/.exec(line);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${blockIdx++}`} className="font-display text-sm font-semibold text-[#F5F8FC]">
          {renderInline(headingMatch[1])}
        </p>
      );
      continue;
    }

    blocks.push(
      <p key={`p-${blockIdx++}`} className="text-sm leading-relaxed text-[#E3EAF2]">
        {renderInline(line)}
      </p>
    );
  }

  flushList();

  return <div className={`space-y-2.5 ${className}`}>{blocks}</div>;
};
