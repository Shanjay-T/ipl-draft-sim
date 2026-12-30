'use client';

import React, { useState } from 'react';
import { Check, Copy, Link2, LogOut, Play, Radio } from 'lucide-react';
import {
  isSupabaseConfigured,
  RoomMode,
  sanitizeRoomCode,
} from '@/lib/realtime/roomClient';
import { useGameStore } from '@/store/useGameStore';

export default function RoomLobby() {
  const {
    onlineRoom,
    pendingRoomCode,
    setPendingRoomCode,
    createOnlineRoom,
    joinOnlineRoom,
    startOnlineDraft,
    leaveOnlineRoom,
  } = useGameStore();

  const [hostName, setHostName] = useState('Player 1');
  const [roomMode, setRoomMode] = useState<RoomMode>('all_time');
  const [guestName, setGuestName] = useState('Player 2');
  const [joinCode, setJoinCode] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const effectiveJoinCode = pendingRoomCode
    ? sanitizeRoomCode(pendingRoomCode)
    : joinCode;

  const supabaseReady = isSupabaseConfigured();

  const handleCopy = async (type: 'code' | 'link') => {
    if (!onlineRoom || typeof window === 'undefined') return;
    const text =
      type === 'code'
        ? onlineRoom.code
        : `${window.location.origin}/room/${onlineRoom.code}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // ignore clipboard failures
    }
  };

  if (onlineRoom) {
    const { meta, role, connectionStatus } = onlineRoom;
    const hasGuest = Boolean(meta.guestName);
    const canStart = role === 'host' && hasGuest;

    return (
      <div className="min-h-[calc(100vh-3.5rem)] text-slate-100 px-4 sm:px-8 py-10">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                <Radio className="w-3 h-3 text-[#22e56b]" />
                <span>
                  WAITING ROOM ·{' '}
                  {meta.mode === 'all_time'
                    ? 'ALL-TIME 2008–2026'
                    : 'CURRENT SQUADS'}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">
                  {connectionStatus.toUpperCase()}
                </span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl tracking-wide text-white uppercase">
                PRIVATE DRAFT LOBBY
              </h1>
            </div>

            <button
              onClick={leaveOnlineRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0d1720] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold tracking-wider text-slate-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[1.5]" />
              LEAVE ROOM
            </button>
          </div>

          {!supabaseReady && (
            <div className="text-xs text-slate-400 border-l-2 border-white/20 pl-3 py-0.5">
              Local preview mode · Add Supabase keys for cross-device sync
            </div>
          )}

          {onlineRoom.error && (
            <div className="text-xs text-[#ef4444] border border-[#ef4444]/40 bg-[#ef4444]/[0.06] rounded-md px-3.5 py-2.5">
              {onlineRoom.error}
            </div>
          )}

          {/* Room Code + Copy Actions */}
          <div className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                ROOM CODE
              </div>
              <div className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.22em] text-white mt-1 tabular-nums">
                {meta.code}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => handleCopy('code')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#070d12] hover:bg-white/[0.04] border border-white/[0.08] text-[11px] font-bold tracking-wider text-slate-200 cursor-pointer transition-snappy"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22e56b]" />
                    <span className="text-[#22e56b]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400 stroke-[1.5]" />
                    COPY CODE
                  </>
                )}
              </button>

              <button
                onClick={() => handleCopy('link')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#070d12] hover:bg-white/[0.04] border border-white/[0.08] text-[11px] font-bold tracking-wider text-slate-200 cursor-pointer transition-snappy"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22e56b]" />
                    <span className="text-[#22e56b]">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-slate-400 stroke-[1.5]" />
                    COPY INVITE LINK
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2-Seat Status Strip matching Draft Room Dual-Turn Header */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-md border border-[#22e56b]/60 bg-[#22e56b]/[0.05] p-4">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                <span className="text-slate-400">
                  SEAT 1 · HOST {role === 'host' ? '(YOU)' : ''}
                </span>
                <span className="text-[#22e56b]">READY</span>
              </div>
              <div className="font-semibold text-base text-white mt-1.5">
                {meta.hostName}
              </div>
            </div>

            <div
              className={`rounded-md p-4 transition-snappy ${
                hasGuest
                  ? 'border border-[#22e56b]/60 bg-[#22e56b]/[0.05]'
                  : 'border border-dashed border-white/15 bg-[#0d1720]/50'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                <span className="text-slate-400">
                  SEAT 2 · GUEST {role === 'guest' ? '(YOU)' : ''}
                </span>
                <span className={hasGuest ? 'text-[#22e56b]' : 'text-slate-500'}>
                  {hasGuest ? 'READY' : 'OPEN'}
                </span>
              </div>
              <div
                className={`text-base mt-1.5 ${
                  hasGuest
                    ? 'font-semibold text-white'
                    : 'font-medium text-slate-500'
                }`}
              >
                {meta.guestName ?? 'Waiting for opponent...'}
              </div>
            </div>
          </div>

          {/* Start Draft Control */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
            <div className="text-xs text-slate-400">
              15 rounds per side · 30 total picks · Shared player lock
            </div>

            {role === 'host' ? (
              <button
                onClick={startOnlineDraft}
                disabled={!canStart}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md btn-tactile-emerald disabled:opacity-40 disabled:cursor-not-allowed font-display text-xl tracking-wider cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                START DRAFT
              </button>
            ) : (
              <div className="text-xs font-bold uppercase tracking-widest text-slate-300">
                Waiting for host to start...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] text-slate-100 px-4 sm:px-8 py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            MULTIPLAYER · 1V1 REALTIME DRAFT
          </div>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide text-white uppercase">
            ONLINE DRAFT ROOMS
          </h1>
          <p className="text-sm text-slate-400">
            Create a private room and share the 6-character code, or join an
            opponent&apos;s lobby.
          </p>
        </div>

        {!supabaseReady && (
          <div className="text-xs text-slate-400 border-l-2 border-white/20 pl-3 py-0.5">
            Local preview mode · Add Supabase keys for cross-device sync
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Left Card: Create Room */}
          <div className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg p-6 space-y-5">
            <div className="border-b border-white/[0.06] pb-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#22e56b]">
                HOST A MATCH
              </div>
              <h2 className="font-display text-2xl tracking-wide text-white uppercase mt-0.5">
                CREATE ROOM
              </h2>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  HOST NICKNAME
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="Enter your nickname"
                  className="w-full bg-[#070d12] border border-white/[0.08] rounded-md px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#22e56b]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  PLAYER POOL
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomMode('all_time')}
                    className={`px-3 py-2 rounded-md border text-xs font-bold cursor-pointer transition-snappy ${
                      roomMode === 'all_time'
                        ? 'border-[#22e56b] bg-[#22e56b]/15 text-[#22e56b]'
                        : 'border-white/[0.08] bg-[#070d12] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    All-Time 2008–2026
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomMode('current_squads')}
                    className={`px-3 py-2 rounded-md border text-xs font-bold cursor-pointer transition-snappy ${
                      roomMode === 'current_squads'
                        ? 'border-[#22e56b] bg-[#22e56b]/15 text-[#22e56b]'
                        : 'border-white/[0.08] bg-[#070d12] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    Current Squads
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => createOnlineRoom(hostName, roomMode)}
                className="w-full py-2.5 rounded-md btn-tactile-emerald font-display text-xl tracking-wider cursor-pointer"
              >
                CREATE ROOM
              </button>
            </div>
          </div>

          {/* Right Card: Join Room */}
          <div className="bg-[#0d1720]/85 border border-white/[0.08] rounded-lg p-6 space-y-5">
            <div className="border-b border-white/[0.06] pb-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                ENTER INVITE
              </div>
              <h2 className="font-display text-2xl tracking-wide text-white uppercase mt-0.5">
                JOIN ROOM
              </h2>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  GUEST NICKNAME
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter your nickname"
                  className="w-full bg-[#070d12] border border-white/[0.08] rounded-md px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#22e56b]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  6-CHARACTER ROOM CODE
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={effectiveJoinCode}
                  onChange={(e) => {
                    const clean = sanitizeRoomCode(e.target.value);
                    setJoinCode(clean);
                    if (pendingRoomCode) setPendingRoomCode(null);
                  }}
                  placeholder="PDVMN6"
                  className="w-full bg-[#070d12] border border-white/[0.08] rounded-md px-3.5 py-2.5 font-mono text-lg font-bold tracking-[0.25em] uppercase text-white placeholder-slate-600 focus:outline-none focus:border-[#22e56b]"
                />
              </div>

              <button
                type="button"
                disabled={effectiveJoinCode.length !== 6}
                onClick={() => joinOnlineRoom(guestName, effectiveJoinCode)}
                className="w-full py-2.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.12] font-display text-xl tracking-wider text-white cursor-pointer transition-snappy"
              >
                JOIN ROOM
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
