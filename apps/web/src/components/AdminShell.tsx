'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  FileText,
  Flag,
  ShieldAlert,
  Sliders,
  Layers,
  ArrowLeft,
} from 'lucide-react';

const ADMIN_NAV = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/posts', label: 'Posts & Reels', icon: FileText },
  { href: '/admin/reports', label: 'Reports', icon: Flag },
  { href: '/admin/moderation', label: 'Moderation & Logs', icon: ShieldAlert },
  { href: '/admin/ranking', label: 'Feed Ranking', icon: Sliders },
  { href: '/admin/communities', label: 'Communities', icon: Layers },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#191A18]">
      <header className="sticky top-0 z-30 h-14 bg-[#FFFFFF] border-b border-[#E5E5E1] px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-base font-bold tracking-tight text-[#3457D5]">ECHO</span>
          <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[#EEF2FF] text-[#3457D5]">
            Admin
          </span>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777A76] hover:text-[#191A18]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to ECHO</span>
        </Link>
      </header>

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row gap-6">
        <aside className="w-full md:w-56 shrink-0">
          <nav className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar pb-2 md:pb-0">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#3457D5]/10 text-[#3457D5]'
                      : 'text-[#777A76] hover:text-[#191A18] hover:bg-[#FFFFFF]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
