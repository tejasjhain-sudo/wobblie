'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Avatar } from '@echo/ui';
import { apiFetch } from '@/lib/api';

interface MentionUser {
  username: string;
  avatarUrl?: string | null;
}

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  rows?: number;
}

export function MentionInput({
  value,
  onChange,
  onFocus,
  placeholder,
  className = '',
  multiline = false,
  rows = 2,
}: MentionInputProps) {
  const [suggestions, setSuggestions] = useState<MentionUser[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const cursor = el.selectionStart ?? value.length;
    const before = value.slice(0, cursor);
    const match = before.match(/(^|\s)@([a-zA-Z0-9_]{0,30})$/);

    if (!match) {
      setOpen(false);
      setMentionStart(null);
      return;
    }

    const query = match[2];
    const startIdx = cursor - query.length - 1;
    setMentionStart(startIdx);

    const timer = setTimeout(() => {
      apiFetch<{ users: MentionUser[] }>(
        `/api/users/search/mentions?q=${encodeURIComponent(query)}`
      )
        .then((d) => {
          setSuggestions(d.users || []);
          setActiveIndex(0);
          setOpen((d.users || []).length > 0);
        })
        .catch(() => setOpen(false));
    }, 150);

    return () => clearTimeout(timer);
  }, [value]);

  function selectUser(username: string) {
    const el = inputRef.current;
    const cursor = el?.selectionStart ?? value.length;
    if (mentionStart === null) return;
    const before = value.slice(0, mentionStart);
    const after = value.slice(cursor);
    const next = `${before}@${username} ${after}`;
    onChange(next);
    setOpen(false);
    setMentionStart(null);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectUser(suggestions[activeIndex].username);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative flex-1 w-full">
      {multiline ? (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={value}
          rows={rows}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
        />
      ) : (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={value}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
        />
      )}

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 bg-[var(--echo-surface)] border border-[var(--echo-border)] rounded-xl shadow-lg py-1 z-50 max-h-56 overflow-y-auto">
          {suggestions.map((u, idx) => (
            <button
              key={u.username}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                selectUser(u.username);
              }}
              className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-sm transition-colors ${
                idx === activeIndex ? 'bg-[var(--echo-accent-soft)] text-[var(--echo-accent)]' : 'hover:bg-[var(--echo-elevated)] text-[var(--echo-text)]'
              }`}
            >
              <Avatar src={u.avatarUrl} alt={u.username} fallback={u.username} size="sm" />
              <span className="font-medium">@{u.username}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
