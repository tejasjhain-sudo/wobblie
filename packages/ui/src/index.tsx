import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#3457D5]/30 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#3457D5] text-white hover:bg-[#2B49B8]',
    secondary: 'bg-[#FFFFFF] text-[#191A18] border border-[#E5E5E1] hover:bg-[#F7F7F4]',
    ghost: 'bg-transparent text-[#777A76] hover:text-[#191A18] hover:bg-[#E5E5E1]/40',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-3 py-1.5',
    md: 'text-sm px-4 py-2',
    lg: 'text-sm px-5 py-2.5',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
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
      className={`bg-[#FFFFFF] border border-[#E5E5E1] rounded-[12px] ${className}`}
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
    neutral: 'bg-[#F7F7F4] text-[#777A76] border border-[#E5E5E1]',
    accent: 'bg-[#3457D5]/10 text-[#3457D5] border border-[#3457D5]/20',
    anonymous: 'bg-[#191A18]/5 text-[#191A18] border border-[#E5E5E1]',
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
        className={`${sizes[size]} rounded-full object-cover border border-[#E5E5E1] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizes[size]} rounded-full bg-[#F7F7F4] border border-[#E5E5E1] text-[#191A18] font-medium flex items-center justify-center shrink-0 uppercase`}
      aria-label={alt}
    >
      {fallback.slice(0, 2)}
    </div>
  );
}
