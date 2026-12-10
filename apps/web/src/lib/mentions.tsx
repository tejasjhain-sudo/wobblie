import React from 'react';
import Link from 'next/link';

/**
 * Render text with @username mentions highlighted in ECHO cobalt blue (var(--echo-accent))
 * as clickable profile links.
 */
export function renderTextWithMentions(text: string): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(@[a-zA-Z0-9_]{2,30})/g);
  return parts.map((part, idx) => {
    if (/^@[a-zA-Z0-9_]{2,30}$/.test(part)) {
      const username = part.slice(1).toLowerCase();
      return (
        <Link
          key={idx}
          href={`/profile/${username}`}
          onClick={(e) => e.stopPropagation()}
          className="text-[var(--echo-accent)] font-medium hover:underline focus:outline-none focus:underline"
        >
          {part}
        </Link>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
