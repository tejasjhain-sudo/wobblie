import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'gradient' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  style,
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 rounded-xl active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--echo-accent,#6D28D9)]/40 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'text-white shadow-sm hover:opacity-95',
    gradient: 'text-white shadow-sm hover:opacity-95',
    secondary:
      'bg-[var(--echo-surface)] text-[var(--echo-text)] border border-[var(--echo-border)] hover:bg-[var(--echo-elevated)]',
    ghost:
      'bg-transparent text-[var(--echo-muted)] hover:text-[var(--echo-text)] hover:bg-[var(--echo-elevated)]',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-3 py-1.5',
    md: 'text-sm px-4 py-2',
    lg: 'text-sm px-5 py-2.5',
  };

  const gradientStyle =
    variant === 'primary' || variant === 'gradient'
      ? { background: 'var(--echo-gradient, linear-gradient(135deg, #6D28D9 0%, #4F46E5 52%, #F97316 100%))', ...style }
      : style;

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      style={gradientStyle}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-[var(--echo-surface)] text-[var(--echo-text)] border border-[var(--echo-border)] rounded-2xl ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = 'neutral',
  className = '',
  children,
}: {
  variant?: 'neutral' | 'accent' | 'anonymous';
  className?: string;
  children: React.ReactNode;
}) {
  const variants = {
    neutral: 'bg-[var(--echo-elevated)] text-[var(--echo-muted)] border border-[var(--echo-border)]',
    accent: 'bg-[var(--echo-accent-soft,rgba(109,40,217,0.1))] text-[var(--echo-accent,#6D28D9)] border border-[var(--echo-accent,#6D28D9)]/20',
    anonymous: 'bg-[var(--echo-elevated)] text-[var(--echo-text)] border border-[var(--echo-border)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Avatar({
  src,
  alt,
  fallback,
  size = 'md',
}: {
  src?: string | null;
  alt: string;
  fallback: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-14 h-14 text-lg',
  };

  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${sizes[size]} rounded-full object-cover border border-[var(--echo-border)] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizes[size]} rounded-full bg-[var(--echo-elevated)] border border-[var(--echo-border)] text-[var(--echo-text)] font-medium flex items-center justify-center shrink-0 uppercase`}
      aria-label={alt}
    >
      {fallback.slice(0, 2)}
    </div>
  );
}
