'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Hash, Plus, Search, Users } from 'lucide-react';
import { Badge, Button } from '@echo/ui';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function RoomsPage() {
  const [q, setQ] = useState('');
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<{ rooms: any[] }>('/api/rooms?filter=my_rooms')
      .then((res) => {
        if (!cancelled) setRooms(res.rooms || []);
      })
      .catch(() => {
        if (!cancelled) setRooms([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRooms = q.trim()
    ? rooms.filter(
        (r) =>
          r.name?.toLowerCase().includes(q.trim().toLowerCase()) ||
          r.category?.toLowerCase().includes(q.trim().toLowerCase())
      )
    : rooms;

  return (
    <AppShell fullWidth>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#191A18]">Your Rooms</h1>
            <p className="text-xs text-[#777A76] mt-0.5">
              Select a room to open the full discussion.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#777A76] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search rooms..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#F7F7F4] border border-[#E5E5E1] text-sm outline-none focus:border-[#3457D5]"
              />
            </div>
            <Link href="/rooms/create" className="shrink-0">
              <Button variant="primary" size="sm" className="gap-1.5 h-9 px-4">
                <Plus className="w-4 h-4" />
                Create Room
              </Button>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl border border-[#E5E5E1] bg-[#FFFFFF] animate-pulse"
              />
            ))}
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#E5E5E1] rounded-2xl p-12 text-center">
            <p className="text-sm font-medium text-[#191A18]">
              {q.trim() ? 'No matching rooms found.' : 'You have not joined any rooms yet.'}
            </p>
            <p className="text-xs text-[#777A76] mt-1">
              Create a new room to start a discussion.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRooms.map((r) => (
              <Link
                key={r.id}
                href={`/rooms/${r.id}`}
                className="group flex flex-col rounded-2xl border border-[#E5E5E1] bg-[#FFFFFF] overflow-hidden hover:border-[#3457D5]/50 hover:shadow-sm transition"
              >
                <div
                  className="h-20 w-full bg-[#191A18]/5 relative overflow-hidden"
                  style={
                    !r.bannerUrl
                      ? { backgroundColor: r.accentColor || '#3457D5', opacity: 0.14 }
                      : undefined
                  }
                >
                  {r.bannerUrl && (
                    <img
                      src={r.bannerUrl}
                      alt={`${r.name} banner`}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-4 pt-0 flex-1 flex flex-col">
                  <div className="-mt-6 mb-3 flex items-end justify-between relative z-10">
                    <div className="w-12 h-12 rounded-xl bg-[#191A18] text-white border-2 border-[#FFFFFF] flex items-center justify-center overflow-hidden shadow-sm">
                      {r.iconUrl ? (
                        <img src={r.iconUrl} alt={r.name} className="w-full h-full object-cover" />
                      ) : (
                        <Hash className="w-5 h-5" />
                      )}
                    </div>
                    <Badge variant="accent">{r.category}</Badge>
                  </div>
                  <h2 className="text-sm font-bold text-[#191A18] group-hover:text-[#3457D5] transition truncate">
                    {r.name}
                  </h2>
                  <p className="text-xs text-[#777A76] mt-1 line-clamp-2 flex-1">
                    {r.tagline || r.description || 'Live community discussion room.'}
                  </p>
                  <div className="mt-4 pt-3 border-t border-[#E5E5E1] flex items-center justify-between text-xs text-[#777A76]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {r.membersCount} {r.membersCount === 1 ? 'member' : 'members'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#3457D5]">
                      Open
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
